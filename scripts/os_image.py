"""Build and inspect a Debian installer carrying an offline OpenHealth release."""
import argparse
import hashlib
import json
import os
import platform
import re
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

# Also work from a separately verified, read-only medium under python3 -I -B.
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import offline
from offline import MIB, check, digest, regular, run

LOADER = {'arm64': 'bootaa64.efi', 'amd64': 'bootx64.efi'}
MACHINE = {'x86_64': 'amd64', 'amd64': 'amd64', 'aarch64': 'arm64', 'arm64': 'arm64'}
TOOLS = ('offline.py', 'release_bundle.py', 'signature.mjs', 'os_image.py')
FILES = (*offline.FILES, *offline.HANDOFF, 'release.json', 'release.json.sig')


def checked_file(path, expected):
    check(re.fullmatch('[a-f0-9]{64}', expected) and digest(path) == expected,
          'SHA-256 des gesamten Abbilds weicht ab.')


def xorriso(iso, *options):
    # No startup scripts, shell or physical drives. An existing regular file
    # is the only permitted input device. The sole output is a private file.
    return run('xorriso', '-no_rc', '-abort_on', 'FAILURE', '-return_with', 'SORRY', '32',
               '-indev', 'stdio:' + str(regular(iso).resolve()), *options,
               label='xorriso konnte das Abbild nicht verarbeiten.').decode()


def boot_report(text, arch):
    volume = re.search(r'^Volume Id\s*:\s*(.+)$', text, re.M)
    check(volume and re.search(r'\bDebian\b.*\b' + re.escape(arch) + r'\b', volume[1], re.I),
          'Debian-Version oder Architektur des Installationsmediums passt nicht.')
    loaders = re.findall(r"^'/efi/boot/([^/']+)'$", text.lower(), re.M)
    check(LOADER[arch] in loaders, 'Passende EFI-Startdatei fehlt.')
    entries = re.findall(r'^El Torito boot img\s*:\s*\d+\s+(\S+)\s+y\s+', text, re.M)
    check('UEFI' in entries and re.search(r'^El Torito catalog\s*:\s*[1-9]', text, re.M),
          'Startfähiger UEFI-Eintrag oder Bootkatalog fehlt.')
    system = re.search(r'^System area summary:\s*(.*)$', text, re.M)
    check(system and 'MBR' in system[1], 'Partitionstabelle des Hybridabbilds fehlt.')
    return {'volume': volume[1].strip(), 'arch': arch, 'boot': entries, 'gpt': 'GPT' in system[1]}


def inspect_boot(iso, arch):
    info = xorriso(iso, '-pvd_info', '-report_el_torito', 'plain', '-report_system_area', 'plain',
                   '-find', '/', '-type', 'f', '-exec', 'echo', '--')
    return boot_report(info, arch)


def image_archives(path, expected, arch):
    # Inspect the signed docker save archive in place. Never extract layers.
    with tarfile.open(path, 'r:') as tar:
        members = {}
        for file in tar:
            check(file.name not in members and len(members) < 50000, 'Doppelter oder überzähliger Image-Eintrag.')
            members[file.name] = file

        def content(name):
            item = members.get(name)
            check(item and item.isfile() and 0 < item.size <= 8*MIB, 'Image-Metadaten fehlen.')
            return tar.extractfile(item).read()

        seen = set()
        for item in json.loads(content('manifest.json')):
            raw = content(item['Config'])
            config = json.loads(raw)
            check(config['os'] == 'linux' and config['architecture'] == arch,
                  'Die Docker-Images passen nicht zur Zielarchitektur.')
            seen.add('sha256:' + hashlib.sha256(raw).hexdigest())
        check(seen == set(expected.values()), 'Image-Kennungen weichen vom signierten Paket ab.')


def package(root, key, arch):
    check(arch in LOADER and not key.resolve().is_relative_to(root.resolve()),
          'Externer öffentlicher Prüfschlüssel und unterstützte Architektur erforderlich.')
    meta = offline.release(root, regular(key, 4096))
    check(meta['profile'] == 'local' and 'source' in meta,
          'Nur signierte lokale Pakete mit vollständiger Quellbeilage verwenden.')
    image_archives(root/'images.tar', meta['images'], arch)
    return meta


def tools(root):
    # The recovery verifier and setup script come from the verified release.
    # Older laboratory releases predate this optional image builder. In that
    # case the ISO checksum and an external copy bind the bootstrap separately.
    with zipfile.ZipFile(root/'source.zip') as archive:
        result = {name: archive.read('scripts/' + name) for name in TOOLS[:-1]}
        if 'scripts/os_image.py' in archive.namelist():
            result['os_image.py'] = archive.read('scripts/os_image.py')
            check(result['os_image.py'] == (HERE/'os_image.py').read_bytes(),
                  'Werkzeug und signierte Quellbeilage weichen ab.')
        else:
            result['os_image.py'] = (HERE/'os_image.py').read_bytes()
        return result


def contents(folder, key):
    check(folder.is_dir() and not folder.is_symlink() and
          not key.resolve().is_relative_to(folder.resolve()), 'Getrennten externen Prüfschlüssel angeben.')
    check({f.name for f in folder.iterdir()} == {'media.json', 'tools', 'release'},
          'Unerwartete Dateien in der OpenHealth-Beilage.')
    info = json.loads(regular(folder/'media.json', 16384).read_bytes())
    check(info['format'] == 1 and info['kind'] == 'openhealth-os' and
          re.fullmatch('[a-f0-9]{64}', info['debianSha256']), 'Ungültige Abbildbeschreibung.')
    root = folder/'release'
    meta = package(root, key, info['arch'])
    check(digest(root/'release.json') == info['releaseSha256'] and
          meta['contract']['version'] == info['version'], 'Falsches Release auf dem Medium.')
    runtime = folder/'tools'
    check(not runtime.is_symlink() and {f.name for f in runtime.iterdir()} == set(TOOLS) and
          all(regular(runtime/name, 8*MIB).read_bytes() == value for name, value in tools(root).items()),
          'Prüfwerkzeuge auf dem Medium weichen ab.')
    return info, meta


def verify(iso, sha256, key):
    checked_file(iso, sha256)
    expected = {'/openhealth/release/' + name for name in FILES} | {
        '/openhealth/tools/' + name for name in TOOLS} | {'/openhealth/media.json'}
    listing = xorriso(iso, '-find', '/openhealth', '-type', 'f', '-exec', 'echo', '--')
    check(set(listing.splitlines()) == {"'" + path + "'" for path in expected},
          'Unerwarteter Dateibestand auf dem Medium.')
    with tempfile.TemporaryDirectory(prefix='openhealth-check-') as name:
        target = Path(name)/'openhealth'
        # Restore only the fixed regular files. Never restore links or devices.
        args = ['-osirrox', 'on']
        for path in sorted(expected):
            dest = target/path.removeprefix('/openhealth/')
            dest.parent.mkdir(parents=True, exist_ok=True)
            args.extend(['-extract', path, str(dest)])
        xorriso(iso, *args)
        info, _ = contents(target, key)
        check(inspect_boot(iso, info['arch']) == info['bootRecord'],
              'Bootkatalog oder Systembereich weicht vom Debian-Medium ab.')
    checked_file(iso, sha256)
    return {**info, 'sha256': sha256}


def build(debian, sha256, arch, release, key, out):
    check(not out.exists() and not out.is_symlink(), 'Ziel bereits belegt.')
    check(out.suffix.lower() == '.iso' and out.parent.is_dir(), 'Neuen ISO-Dateinamen angeben.')
    checked_file(debian, sha256)
    boot = inspect_boot(debian, arch)
    check(not xorriso(debian, '-find', '/', '-name', 'openhealth', '-exec', 'echo', '--'),
          'Die Debian-Vorlage enthält bereits eine OpenHealth-Beilage.')
    meta = package(release, key, arch)
    info = dict(format=1, kind='openhealth-os', arch=arch, debianSha256=sha256,
                releaseSha256=digest(release/'release.json'), version=meta['contract']['version'], bootRecord=boot)
    with tempfile.TemporaryDirectory(dir=out.parent.resolve(), prefix='.oh-iso-') as temp:
        work = Path(temp)
        candidate = work/'candidate.iso'
        extra = work/'openhealth'
        (extra/'tools').mkdir(parents=True)
        for name, data in tools(release).items():
            (extra/'tools'/name).write_bytes(data)
        offline.write_json(extra/'media.json', info)
        options = ['-outdev', 'stdio:' + str(candidate), '-overwrite', 'off', '-map', str(extra), '/openhealth']
        for file in FILES:
            options.extend(['-map', str((release/file).resolve()), '/openhealth/release/' + file])
        xorriso(debian, *options, '-chown_r', '0', '/openhealth', '--', '-chgrp_r', '0', '/openhealth', '--',
                '-chmod_r', 'a+r', '/openhealth', '--',
                '-chmod', 'a+rx', '/openhealth', '/openhealth/tools', '/openhealth/release', '--',
                # Permit xorriso to relocate its own boot catalog in the new ISO.
                '-overwrite', 'on', '-boot_image', 'any', 'replay', '-commit', '-end')
        checked_file(debian, sha256)
        report = verify(candidate, digest(candidate), key)
        check(info == {k:v for k,v in report.items() if k != 'sha256'}, 'Beilage während der Erstellung verändert.')
        with candidate.open('rb') as image:
            os.fsync(image.fileno())
        # Atomic exclusive publication, including a concurrent second build.
        os.link(candidate, out)
    return report


def install(media, key, target):
    check(not target.exists() and not target.is_symlink() and target.parent.is_dir(),
          'Neues Ziel in einem bestehenden Verzeichnis angeben.')
    check(not key.resolve().is_relative_to(media.resolve()), 'Schlüssel getrennt vom Installationsmedium bereitstellen.')
    folder = media/'openhealth'
    info, meta = contents(folder, key)
    check(platform.system() == 'Linux' and MACHINE.get(platform.machine().lower()) == info['arch'],
          'Abbild und Linux-Zielrechner passen nicht zusammen.')
    run('docker', 'compose', 'version')
    run('openssl', 'version')
    root = folder/'release'
    with zipfile.ZipFile(root/'source.zip') as archive:
        setup = archive.read('scripts/setup.sh')
    target.mkdir(mode=0o700)
    offline.install(root, meta, target)
    script = target/'scripts/setup.sh'
    with script.open('xb') as f:
        f.write(setup)
    run('sh', str(script.resolve()), cwd=target)
    offline.private(target/'.env')
    return dict(version=info['version'], target=str(target.resolve()), started=False)


def main():
    parser = argparse.ArgumentParser(description='OpenHealth OS · lokales Installationsmedium')
    commands = parser.add_subparsers(dest='command', required=True)
    for command, paths in [('build', ['debian','release','out']), ('verify', ['iso']), ('install', ['media','target'])]:
        operation = commands.add_parser(command)
        for name in [*paths, 'key']:
            operation.add_argument('--' + name, required=True, type=Path)
        if command in ('build','verify'):
            operation.add_argument('--sha256', required=True)
        if command == 'build':
            operation.add_argument('--arch', choices=LOADER, required=True)
    options = vars(parser.parse_args())
    operation = {'build':build, 'verify':verify, 'install':install}[options.pop('command')]
    print(json.dumps(operation(**options), ensure_ascii=False, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, tarfile.TarError, zipfile.BadZipFile) as exc:
        sys.exit('Abgebrochen. ' + str(exc))
