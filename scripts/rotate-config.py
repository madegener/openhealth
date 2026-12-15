"""Install a data key only after the offline database cutover was verified."""
import argparse
import fcntl
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from offline import EXTRA, Project, check, private, regular


def install(project, key_file):
    key = private(regular(key_file, 66)).read_bytes()
    check(re.fullmatch(rb'[A-Fa-f0-9]{64}(?:\r?\n)?', key), 'Schlüsseldatei prüfen.')
    target = private(regular(project.env, 1024*1024))
    with target.open('rb') as current:
        fcntl.flock(current, fcntl.LOCK_EX | fcntl.LOCK_NB)
        original = current.read()
        info = os.fstat(current.fileno())
        check(info.st_uid == os.geteuid() and info.st_nlink == 1, 'Eigentümer oder Verknüpfungen der Konfiguration prüfen.')
        line = re.compile(rb'(?m)^OPENHEALTH_DATA_KEY=([0-9a-fA-F]{64})(?=\r?$)')
        values = line.findall(original)
        check(len(values) == 1, 'Eindeutige Schlüsselzeile im Format des Einrichtungsprogramms erforderlich.')
        check(project.config()['app']['environment']['OPENHEALTH_DATA_KEY'] == values[0].decode(),
              'Compose verwendet eine abweichende Konfiguration.')
        status = json.loads(project.call('run','--rm','--no-deps','--pull','never','-T','app',
                                        'node','dist/server/rotate.js','--status',data=key))
        check(status.get('status') == 'complete', 'Schlüsselwechsel ist noch nicht abgeschlossen.')
        content = line.sub(b'OPENHEALTH_DATA_KEY='+key[:64], original)
        fd, name = tempfile.mkstemp(dir=target.parent, prefix='.env.rotation-')
        try:
            with os.fdopen(fd, 'wb') as out:
                out.write(content)
                out.flush()
                os.fsync(out.fileno())
            candidate = Project(project.root, project.name, project.profile, name).config()
            check(candidate['app']['environment']['OPENHEALTH_DATA_KEY'] == key[:64].decode(),
                  'Neue Konfiguration weicht ab.')
            check(os.path.samestat(info, target.lstat()) and target.read_bytes() == original,
                  'Die bisherige Konfiguration wurde zwischenzeitlich geändert.')
            os.replace(name, target)
            directory = os.open(target.parent, os.O_RDONLY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
        finally:
            Path(name).unlink(missing_ok=True)
    return {'status':'updated'}


def main():
    parser = argparse.ArgumentParser(description='Neuen Datenschlüssel nach geprüftem Abschluss in die Konfiguration übernehmen.')
    parser.add_argument('--root', type=Path, default=Path.cwd())
    parser.add_argument('--project', required=True)
    parser.add_argument('--env', default='.env')
    parser.add_argument('--profile', choices=EXTRA, default='local')
    parser.add_argument('--key-file', type=Path, required=True)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        project = Project(args.root, args.project, args.profile, args.env)
        print(json.dumps(install(project,args.key_file)))
    except Exception:
        print('Übernahme fehlgeschlagen. Status, Schlüsseldatei, Projekt und Zugriffsrechte der Konfiguration prüfen.', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
