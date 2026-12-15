#!/usr/bin/env python3
"""Pull signed OpenHealth bundles into a separate host's append-only repository."""
import argparse
import ctypes
import fcntl
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
from contextlib import contextmanager, nullcontext
from pathlib import Path

from offline import EXTRA, FILES, HANDOFF, MIB, check, digest, durable, regular, release, uid
from snapshot import META, files, notification, seconds, signed_snapshot, utc

SNAPSHOT = re.compile(r'oh-[0-9]{8}T[0-9]{6}Z-[0-9a-f]{16}')
HASH = re.compile(r'[0-9a-f]{64}')
FAILURES = (RuntimeError, ValueError, TypeError, KeyError, OSError, subprocess.SubprocessError)


@contextmanager
def directory(path, parent=None):
    """Use a directory descriptor, even if an untrusted source renames the path."""
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
    try:
        yield fd
    finally:
        os.close(fd)


def read_artifact(parent, child, target, metadata, payload, reserve, existing=None):
    """Stage only expected files. For a known target, compare without writing any copies."""
    if existing is None:
        target.mkdir(mode=0o700)
    with directory(child, parent) as source:
        names = set(os.listdir(source))
        if payload==FILES and 'source.zip' in names:
            payload = (*FILES,*HANDOFF)
        limits = {metadata: 8*MIB, metadata+'.sig': 64, **{n: None for n in payload}}
        check(names == set(limits), 'Dateibestand unvollständig oder abweichend.')
        for name, maximum in limits.items():
            fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=source)
            with os.fdopen(fd, 'rb') as src:
                info = os.fstat(fd)
                check(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and 0 < info.st_size
                      and (not maximum or info.st_size <= maximum), 'Unerwartete Datei.')
                if existing is None:
                    check(shutil.disk_usage(target).free >= info.st_size + reserve, 'Speicherreserve unterschritten.')
                remaining = info.st_size
                h = hashlib.sha256()
                with ((target/name).open('xb') if existing is None else nullcontext()) as dest:
                    while remaining:
                        block = src.read(min(MIB, remaining))
                        check(block, 'Abgebrochene Übertragung.')
                        if dest:
                            dest.write(block)
                        else:
                            h.update(block)
                        remaining -= len(block)
                check(not src.read(1), 'Datei während der Übertragung gewachsen.')
                if existing is None:
                    (target/name).chmod(0o400)
                else:
                    expected = existing['files'][name] if name in payload else digest(target/name)
                    check(h.hexdigest() == expected, 'Eingang weicht von geprüftem Stand ab.')


def seal(folder, target):
    """Never use a replacing rename, even if an empty destination races us."""
    durable(folder)
    libc = ctypes.CDLL(None, use_errno=True)
    old, new = os.fsencode(folder), os.fsencode(target)
    if sys.platform.startswith('linux') and hasattr(libc, 'renameat2'):
        result = libc.renameat2(-100, old, -100, new, 1)  # AT_FDCWD, RENAME_NOREPLACE
    elif sys.platform == 'darwin' and hasattr(libc, 'renamex_np'):
        result = libc.renamex_np(old, new, 4)  # RENAME_EXCL
    else:
        raise RuntimeError('Exklusives Umbenennen wird nicht unterstützt.')
    if result:
        raise OSError(ctypes.get_errno(), 'Exklusives Ablegen fehlgeschlagen.')
    target.chmod(0o500)
    for path in (target, target.parent):
        with directory(path) as fd:
            os.fsync(fd)


def check_private(path):
    item = path.lstat()
    check(stat.S_ISDIR(item.st_mode) and item.st_uid == os.geteuid()
          and not (item.st_mode & 0o077), 'Privater Tresorordner erforderlich.')


def separate(args):
    uid(args.project)
    check(args.max_age_minutes > 0 and args.reserve_mib >= 0, 'Ungültige Grenzwerte.')
    inbox, vault = args.inbox, args.vault
    check(inbox.is_dir() and not inbox.is_symlink() and vault.is_dir() and not vault.is_symlink(),
          'Beide Speicherorte müssen vorhanden sein.')
    check_private(vault)
    a, b = inbox.resolve(), vault.resolve()
    check(not a.is_relative_to(b) and not b.is_relative_to(a), 'Getrennte Verzeichnisse erforderlich.')
    if not args.lab:
        check(a.stat().st_dev != b.stat().st_dev and not os.access(a, os.W_OK),
              'Eingang muss separat und schreibgeschützt sein.')
    for key in (args.release_key, args.verify_key):
        check(not key.resolve().is_relative_to(a) and not key.resolve().is_relative_to(b)
              and not (regular(key, 16384).stat().st_mode & 0o022), 'Vertrauensanker außerhalb der Archive erforderlich.')
    check(digest(args.release_key) != digest(args.verify_key), 'Getrennte Prüfschlüssel erforderlich.')


def checked_snapshot(args, folder, name):
    info = signed_snapshot(folder, args.verify_key, args.profile, name)
    check(info['project'] == args.project and HASH.fullmatch(info['release']) and seconds(info['snapshotAt']) >= 0,
          'Unpassendes Projekt, Paket oder Datum.')
    check(type(info['demo']) is bool and type(info['lab']) is bool, 'Unbekannter Modus.')
    if args.lab:
        check(info['demo'] or args.profile == 'offline-test', 'Laboroption nur mit Testdaten zulässig.')
    else:
        check(not info['demo'] and not info['lab'] and args.profile != 'offline-test', 'Laborstand im Praxistresor.')
    return info


def protected(path):
    for entry in [path, *path.iterdir()]:
        check(not entry.is_symlink() and (entry.lstat().st_mode & 0o277) == 0,
              'Ablage nicht schreibgeschützt.')


def package(args, inbox, stage, key):
    target = args.vault/'packages'/key
    existing = None
    if target.exists() or target.is_symlink():
        check_private(target)
        protected(target)
        existing = release(target, args.release_key, key)
    with directory('packages', inbox) as packages:
        read_artifact(packages, key, target if existing else stage, 'release.json', FILES, args.reserve_mib*MIB, existing)
    expected = existing or release(stage, args.release_key, key)
    check(expected['profile'] == args.profile, 'Unpassendes Paketprofil.')
    if existing is None:
        seal(stage, target)


def transfer(args, inbox, name, cached):
    target = args.vault/name
    existing = None
    if target.exists() or target.is_symlink():
        check_private(target)
        protected(target)
        existing = checked_snapshot(args, target, name)
    with tempfile.TemporaryDirectory(dir=args.vault, prefix='.transfer-') as scratch:
        stage = Path(scratch)/'snapshot'
        read_artifact(inbox, name, target if existing else stage, META, files(args.profile), args.reserve_mib*MIB, existing)
        info = existing or checked_snapshot(args, stage, name)
        key = info['release']
        if key not in cached:
            package(args, inbox, Path(scratch)/'package', key)
            cached.add(key)
        if existing is None:
            seal(stage, target)
        return info, existing is None


def pull(args):
    separate(args)
    checked = added = failures = 0
    newest = ''
    cached = set()
    with directory(args.vault) as vault, directory(args.inbox) as inbox:
        fcntl.flock(vault, fcntl.LOCK_EX | fcntl.LOCK_NB)
        packages = args.vault/'packages'
        packages.mkdir(mode=0o700, exist_ok=True)
        check_private(packages)
        names = {name for name in os.listdir(inbox) if name.startswith('oh-')}
        retained = {name for name in os.listdir(vault) if name.startswith('oh-')}
        selected = set(names)
        if args.incremental:
            latest = max((name for name in names if SNAPSHOT.fullmatch(name)), default=None)
            selected = {name for name in names if name not in retained or name == latest or not SNAPSHOT.fullmatch(name)}
        for name in sorted(selected, reverse=True):
            try:
                check(SNAPSHOT.fullmatch(name), 'Ungültige Kennung.')
                info, created = transfer(args, inbox, name, cached)
                if not newest or seconds(info['snapshotAt']) < seconds(newest):
                    newest = info['snapshotAt']
                checked += 1
                added += int(created)
            except FAILURES:
                # A corrupt source item must not prevent a later, healthy transfer.
                failures += 1
        # Older generations deliberately removed from the inbox remain protected.
        # Audit them locally too. Never repair by overwriting a divergent copy.
        for name in (set() if args.incremental else retained-names):
            try:
                check(SNAPSHOT.fullmatch(name), 'Ungültige Kennung.')
                check_private(args.vault/name)
                protected(args.vault/name)
                key = checked_snapshot(args, args.vault/name, name)['release']
                if key not in cached:
                    check_private(packages/key)
                    protected(packages/key)
                    meta = release(packages/key, args.release_key, key)
                    check(meta['profile'] == args.profile, 'Unpassendes Paketprofil.')
                    cached.add(key)
            except FAILURES:
                failures += 1
    fresh = bool(newest and 0 <= seconds(newest) <= args.max_age_minutes*60)
    return dict(format=1, project=args.project, ok=fresh and not failures, checkedAt=utc(),
                snapshotAt=newest or None, fresh=fresh, checked=checked, added=added, errors=failures, lab=args.lab, incremental=args.incremental)


def arguments(argv=None):
    parser = argparse.ArgumentParser(description='Signierte Kopien auf dem getrennten Tresorhost abholen und prüfen.')
    for option in ('inbox','vault','release-key','verify-key'):
        parser.add_argument('--'+option, required=True, type=Path)
    parser.add_argument('--project', required=True)
    parser.add_argument('--profile', required=True, choices=EXTRA)
    parser.add_argument('--max-age-minutes', type=int, default=60, help='Zielwert für das Alter des jüngsten Eingangs')
    parser.add_argument('--reserve-mib', type=int, default=1024, help='Mindestens verbleibender Platz je Übernahme')
    parser.add_argument('--alarm', type=Path, help='Absoluter Pfad zu einem lokalen Meldeprogramm')
    parser.add_argument('--incremental', action='store_true', help='Nur neue und die jüngste Generation samt Paket prüfen')
    parser.add_argument('--lab', action='store_true', help='Nur für Demo oder offline-test auf einem Testsystem')
    return parser.parse_args(argv)


def main(argv=None):
    args = arguments(argv)
    try:
        result = pull(args)
    except FAILURES:
        result = dict(format=1, project=args.project, checkedAt=utc(), ok=False, errors=1)
    if not result['ok']:
        if args.alarm:
            try:
                check(args.alarm.is_absolute() and not args.alarm.resolve().is_relative_to(args.inbox.resolve())
                      and not (regular(args.alarm).stat().st_mode & 0o022), 'Ungeeigneter Meldeweg.')
                notification(args.alarm, result)
            except FAILURES:
                print('Lokaler Alarmweg fehlgeschlagen.', file=sys.stderr)
        print('Tresorprüfung fehlgeschlagen. Eingänge, Alter, Schlüssel, Rechte und Speicherplatz prüfen.', file=sys.stderr)
    print(json.dumps(result, sort_keys=True))
    return 0 if result['ok'] else 2


if __name__ == '__main__':
    os.umask(0o077)
    sys.exit(main())
