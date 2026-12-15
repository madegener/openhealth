#!/usr/bin/env python3
"""Local operator command. The only HTTP feature is a counts-only inventory."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import zipfile

from offline import ENV, EXTRA, Project, check, run
from exit_reader import TABLES, check_destination, identifier, read_archive


def encode(obj):
    return (json.dumps(obj, ensure_ascii=False, separators=(',', ':'), allow_nan=False)+'\n').encode()


def line(stream):
    data = stream.readline(24*1024*1024)
    check(data.endswith(b'\n'), 'Unvollständige Übertragung.')
    return json.loads(data)


def package(stream, out):
    """Stream rows from one repeatable-read transaction. No plaintext staging
    of tables or documents outside the private destination filesystem."""
    info = line(stream)['begin']
    files = {}
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_STORED) as archive:
        for name in TABLES:
            head = line(stream)
            check(head['table'] == name and type(head['count']) is int and head['count'] >= 0,
                  'Falsche Tabellenfolge.')
            path = 'tables/'+name+'.jsonl'
            digest = hashlib.sha256()
            size = 0
            with archive.open(path, 'w', force_zip64=True) as f:
                for _ in range(head['count']):
                    data = encode(line(stream)['row'])
                    size += f.write(data)
                    digest.update(data)
            files[path] = dict(rows=head['count'], bytes=size, sha256=digest.hexdigest())
        check(line(stream)['originals'] == info['counts']['documents'], 'Dokumentzahl abweichend.')
        for _ in range(info['counts']['documents']):
            item = line(stream)
            name = ('quarantine/' if item['quarantine'] else 'originals/')+identifier(item['id'])+'.bin'
            check(name not in files, 'Doppelte Dokumentkennung.')
            data = base64.b64decode(item['content'], validate=True)
            files[name] = dict(bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
            archive.writestr(name, data)
        check(line(stream)['end'] == info['exportId'] and not stream.read(1), 'Unvollständiger Abschluss.')
        archive.writestr('manifest.json', encode(dict(info, files=files)))


def export_archive(project, owner, out):
    check_destination(out)
    check(run('docker', 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}').startswith(b'unix://'),
          'Lokaler Docker-Socket erforderlich.')
    # exec ensures we use the active project and its running image. Avoid the
    # container's log driver for this unencrypted output. Require a good exit
    # code even when a closing record has already arrived.
    cmd = project.cmd('exec', '-T', 'app', 'node', 'dist/server/exit.js', '--confirmed', identifier(owner))
    with tempfile.TemporaryDirectory(prefix='.exit-', dir=out.parent) as tmp:
        pending = Path(tmp)/'private.zip'
        with pending.open('xb') as f:
            os.fchmod(f.fileno(), 0o600)
            with sp.Popen(cmd, stdin=sp.DEVNULL, stdout=sp.PIPE, stderr=sp.DEVNULL, env=ENV) as child:
                try:
                    package(child.stdout, f)
                    check(child.wait(timeout=60) == 0, 'Datenstrom abgebrochen.')
                finally:
                    if child.poll() is None:
                        child.kill()
            f.flush()
            os.fsync(f.fileno())
        receipt = read_archive(pending)
        # A concurrent export or unrelated file at the target is never replaced.
        os.link(pending, out)
        directory = os.open(out.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
        return receipt


def main():
    parser = argparse.ArgumentParser(description='Vollständiger unverschlüsselter Praxisausstieg auf geschütztem lokalem Speicher.')
    parser.add_argument('--root', type=Path, default=Path.cwd())
    parser.add_argument('--project', required=True)
    parser.add_argument('--profile', required=True, choices=EXTRA)
    parser.add_argument('--env', default='.env')
    parser.add_argument('--owner', required=True, help='Lokale UUID der freigebenden Praxisleitung')
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--confirmed', action='store_true', required=True,
                        help='Freigabe, Zielschutz, private Entwürfe und Quarantäne geprüft')
    args = parser.parse_args()
    os.umask(0o077)
    try:
        p = Project(args.root, args.project, args.profile, args.env)
        receipt = export_archive(p, args.owner, args.out)
    except Exception:
        sys.exit('Kein bestätigter Ausstieg. Leitung, Projekt, laufende App, Integrität, freien Speicher und privaten Zielordner prüfen.')
    print(json.dumps(receipt, indent=2))


if __name__ == '__main__':
    main()
