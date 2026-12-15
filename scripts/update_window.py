#!/usr/bin/env python3
"""Signed, one-shot admission to ops.py restore on an isolated replacement host."""
import argparse
import base64
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess as sp
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

import ops
from offline import FILES, HANDOFF, MIB, check, digest, private, regular, release, signer, uid, write_json
from recovery import decision, validate_candidate
from snapshot import META, seconds, signed_snapshot, utc

PROFILES = ('local', 'offline-test')
ANCHORS = ('verify_key', 'release_key', 'approval_key', 'window_key')


def arguments(argv=None):
    cli = argparse.ArgumentParser(description='Signiertes Startfenster für ein isoliertes Ersatzziel',
                                  allow_abbrev=False)
    commands = cli.add_subparsers(dest='operation', required=True)
    for name in ('approve', 'check', 'run'):
        cmd = commands.add_parser(name, allow_abbrev=False)
        for arg in (*ANCHORS, 'window', 'snapshot', 'approval', 'candidate', 'into'):
            cmd.add_argument('--' + arg.replace('_', '-'), type=Path, required=True)
        cmd.add_argument('--profile', required=True, choices=PROFILES)
        cmd.add_argument('--project', required=True)
        if name == 'approve':
            cmd.add_argument('--key', required=True, type=Path)
            for arg in ('start', 'end', 'confirm', 'accept'):
                cmd.add_argument('--' + arg, required=True)
            cmd.add_argument('--accept-rights')
        elif name == 'run':
            cmd.add_argument('--identity', type=Path, required=True)
            cmd.add_argument('--config-identity', type=Path, required=True)
            cmd.add_argument('--isolated-host', action='store_true', required=True,
                             help='Ersatzgerät vom Praxisnetz getrennt und exklusiv reserviert')
    return cli.parse_args(argv)


def instant(value):
    parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    check(parsed.strftime('%Y-%m-%dT%H:%M:%SZ') == value and parsed.tzinfo == timezone.utc,
          'Zeit als UTC mit Sekunden und Z angeben.')
    return parsed


def timing(plan, reviewed, now):
    start, end = instant(plan['start']), instant(plan['end'])
    check(instant(reviewed) <= start < end <= instant(reviewed) + timedelta(hours=1),
          'Fenster muss innerhalb der einstündigen Kontenfreigabe liegen.')
    check(now < end, 'Wartungsfenster abgelaufen.')
    return 'ready' if now >= start else 'waiting'


def copy_input(path, target, limit, signed=False):
    shutil.copyfile(regular(path, limit), target)
    if signed:
        shutil.copyfile(regular(Path(str(path) + '.sig'), 64), Path(str(target) + '.sig'))
    return target


def freeze(args, tmp):
    # Keep verification and restore on identical public keys and account clearance.
    a = argparse.Namespace(**vars(args))
    anchors = {}
    for name in ANCHORS:
        path = copy_input(getattr(a, name), tmp / name, 4096)
        setattr(a, name, path)
        lines = path.read_bytes().splitlines()
        check(lines[0] == b'-----BEGIN PUBLIC KEY-----' and lines[-1] == b'-----END PUBLIC KEY-----',
              'Öffentlichen Ed25519-Schlüssel im PEM-Format angeben.')
        der = base64.b64decode(b''.join(lines[1:-1]), validate=True)
        check(len(der) == 44 and der[:12].hex() == '302a300506032b6570032100', 'Ungültiger Ed25519-Schlüssel.')
        anchors[name] = hashlib.sha256(der).hexdigest()
    check(len(set(anchors.values())) == 4, 'Vier getrennte Vertrauensanker erforderlich.')
    a.approval = copy_input(a.approval, tmp / 'approval', 8 * MIB, signed=True)
    if a.operation != 'approve':
        a.window = copy_input(a.window, tmp / 'window', 16384, signed=True)
    return a, anchors


def copy_package(source, target):
    check(not source.is_symlink() and source.is_dir(), 'Unzulässiges Kandidatenverzeichnis.')
    names = {*FILES, 'release.json', 'release.json.sig'}
    if (source / 'source.zip').exists():
        names.update(HANDOFF)
    check({f.name for f in source.iterdir()} == names, 'Abweichender Dateibestand des Kandidaten.')
    target.mkdir(mode=0o700)
    for name in names:
        copy_input(source / name, target / name, None)
    return target


def review(a, anchors, accepted):
    check(a.profile in PROFILES, 'Nur Profile mit lokal gebundenen Ports.')
    check(a.into.is_absolute() and '..' not in a.into.parts and a.into.name, 'Absolutes neues Ziel angeben.')
    meta = signed_snapshot(a.snapshot, a.verify_key, a.profile, a.snapshot.name)
    snapshot = digest(a.snapshot / META)
    check(snapshot == accepted['confirm'], 'Fingerabdruck der Sicherung nicht bestätigt.')
    check(uid(a.project) != meta['project'], 'Neues Compose-Projekt erforderlich.')
    check(re.fullmatch('[a-f0-9]{64}', meta['release']) and seconds(meta['snapshotAt']) >= 0,
          'Ungültiger Sicherungsstand.')
    clearance = decision(a.approval, a.approval_key, snapshot, meta['project'])
    previous = release(a.snapshot.parent / 'packages' / meta['release'], a.release_key, meta['release'])
    candidate = release(a.candidate, a.release_key)
    fingerprint = digest(a.candidate / 'release.json')
    check(fingerprint != meta['release'] and previous['profile'] == a.profile, 'Unpassender Updatekandidat.')
    rights = accepted['accept_rights']
    diff = validate_candidate(previous, candidate, fingerprint, accepted['accept'], rights)
    changed = bool(diff['changedPermissions'] or diff['removedPermissions'])
    check(rights == (fingerprint if changed else None),
          'Rechteänderungen genau bei Bedarf mit --accept-rights und Paketfingerabdruck bestätigen.')
    return dict(kind='openhealth-update-window', format=1, start=accepted['start'], end=accepted['end'],
                anchors=anchors, confirm=snapshot, previous=meta['release'], accept=fingerprint,
                accept_rights=rights, approval=digest(a.approval), project=a.project,
                reviewed=clearance['reviewed'], profile=a.profile, into=str(a.into))


def target(into, plan_hash):
    folder = into.parent
    info = folder.stat()
    check(folder.resolve(strict=True) == folder and info.st_uid == os.geteuid() and info.st_mode & 0o077 == 0,
          'Ziel benötigt ein eigenes, privates Elternverzeichnis ohne Links.')
    check(not os.path.lexists(into), 'Zielverzeichnis ist belegt.')
    marker = folder / ('.openhealth-window-' + plan_hash + '.used')
    check(not os.path.lexists(marker), 'Wartungsfenster bereits verbraucht.')
    return marker


def reserve(marker, plan_hash):
    # O_EXCL via write_json. Keep the receipt even on cancellation or power loss.
    write_json(marker, dict(window=plan_hash, reservedAt=utc()))
    fd = os.open(marker.parent, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def execute(args):
    with tempfile.TemporaryDirectory(prefix='openhealth-window-') as name:
        tmp = Path(name)
        a, anchors = freeze(args, tmp)
        if a.operation == 'approve':
            plan = review(a, anchors, vars(a))
            timing(plan, plan['reviewed'], datetime.now(timezone.utc))
            check(not os.path.lexists(str(a.window) + '.sig'), 'Fenstersignatur ist belegt.')
            # Sign and verify in private storage before publishing the two files.
            staged = tmp / 'window'
            write_json(staged, plan)
            signer('sign', private(a.key), staged)
            signer('verify', a.window_key, staged)
            write_json(a.window, plan)
            with Path(str(a.window) + '.sig').open('xb') as out:
                out.write((tmp / 'window.sig').read_bytes())
            return dict(status='approved', window=digest(staged), **plan)

        signer('verify', a.window_key, a.window)
        plan = json.loads(a.window.read_bytes())
        check(plan['kind'] == 'openhealth-update-window' and plan['format'] == 1 and
              plan['anchors'] == anchors, 'Falsche Freigabe oder abweichende Vertrauensanker.')
        reviewed = plan['reviewed']
        state = timing(plan, reviewed, datetime.now(timezone.utc))
        fingerprint = digest(a.window)
        marker = target(a.into, fingerprint)
        if a.operation == 'run':
            check(state == 'ready', 'Wartungsfenster noch nicht geöffnet.')
            check(a.isolated_host, 'Isoliertes Ersatzgerät bestätigen.')
            a.candidate = copy_package(a.candidate, tmp / 'candidate')
        expected = review(a, anchors, plan)
        check(plan == expected, 'Eingaben weichen vom signierten Wartungsfenster ab.')
        state = timing(plan, reviewed, datetime.now(timezone.utc))
        if a.operation == 'check':
            return dict(status=state, window=fingerprint, **plan)
        check(a.operation == 'run' and state == 'ready', 'Wartungsfenster noch nicht geöffnet.')
        check(digest(private(a.identity)) != digest(private(a.config_identity)), 'Zwei age-Identitäten erforderlich.')
        reserve(marker, fingerprint)
        check(timing(plan, reviewed, datetime.now(timezone.utc)) == 'ready', 'Startzeit ungültig.')
        report = ops.execute(argparse.Namespace(operation='restore', snapshot=a.snapshot, profile=a.profile,
            project=a.project, into=a.into, approval=a.approval, candidate=a.candidate,
            verify_key=a.verify_key, release_key=a.release_key, approval_key=a.approval_key,
            identity=a.identity, config_identity=a.config_identity, confirm=plan['confirm'],
            accept=plan['accept'], accept_rights=plan['accept_rights']))
        check(report['software'] == plan['accept'] and report['snapshot'] == plan['confirm']
              and report['project'] == a.project, 'Wiederanlaufbericht abweichend. Ersatzgerät isoliert lassen.')
        return dict(status='restored-isolated', window=fingerprint, restore=report)


if __name__ == '__main__':
    os.umask(0o077)
    signal.signal(signal.SIGTERM, signal.default_int_handler)
    try:
        print(json.dumps(execute(arguments()), indent=2, ensure_ascii=False))
    except RuntimeError as err:
        sys.exit('Abbruch. ' + str(err))
    except (OSError, ValueError, TypeError, KeyError, AttributeError, IndexError, OverflowError,
            sp.SubprocessError, KeyboardInterrupt) as err:
        sys.exit('Abbruch. Eingabedateien, Rechte und Einmalbeleg prüfen. ' + type(err).__name__)
