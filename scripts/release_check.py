"""OH-03 and OH-06 release checks. No access to an existing installation."""
import argparse
import json
import os
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.error import URLError

from release_probe import require
from release_bundle import SOURCES, source_files
from resilience_trial import trial


ROOT = Path(__file__).resolve().parents[1]
# Ignore deployment settings, proxies, COMPOSE_* and TEST_DATABASE_URL.
ENV = {key: os.environ[key] for key in ('HOME', 'PATH', 'LANG', 'XDG_RUNTIME_DIR', 'DOCKER_CONFIG')
       if key in os.environ}


def run(*cmd, env=None, capture=False, cwd=None, check=True):
    result = subprocess.run(cmd, check=check, cwd=cwd, env={**ENV, **(env or {})},
                            stdout=subprocess.PIPE if capture else None, text=True)
    return result.stdout.strip() if capture else result.returncode


def sources(target, worktree):
    if worktree:
        print('Lokale Probe mit Arbeitskopie. Keine Freigabe eines Git-Commits.')
        for name,path in source_files(ROOT):
            (target/name).parent.mkdir(parents=True,exist_ok=True)
            shutil.copy(path,target/name)
    else:
        require(not run('git', 'status', '--porcelain', cwd=ROOT, capture=True),
                'Für die Freigabe ist ein sauberer Checkout erforderlich.')
        commit = run('git', 'rev-parse', '--verify', 'HEAD', cwd=ROOT, capture=True)
        print('Freigabeprüfung für Commit ' + commit)
        archive = target.parent / 'source.tar'
        run('git', 'archive', '--output', str(archive), commit, '--', *SOURCES, cwd=ROOT)
        run('tar', '-xf', str(archive), '-C', str(target))


def database_tests(rehearsal=False):
    password = secrets.token_hex(24)
    # Mount over the image's VOLUME so even an interrupted test leaves no PGDATA volume.
    db = 'oh-release-' + secrets.token_hex(10)
    try:
        run('docker', 'run', '--rm', '-d', '--name', db,
            '--tmpfs', '/var/lib/postgresql/data:rw,size=2g',
            '-e', 'POSTGRES_PASSWORD', '-p', '127.0.0.1::5432',
            'postgres:17-alpine', env={'POSTGRES_PASSWORD':password}, capture=True)
        for _ in range(60):
            if run('docker', 'exec', db, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'postgres', check=False) == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError('Testdatenbank ist nicht bereit.')
        endpoint = run('docker', 'port', db, '5432/tcp', capture=True)
        require(endpoint.startswith('127.0.0.1:'), 'Lokaler Testport fehlt.')
        test_env={'TEST_DATABASE_URL':f'postgresql://postgres:{password}@{endpoint}/postgres'}
        run('npm', 'run', 'test:release', env=test_env)
        run('node','--import','tsx','--test','scripts/module-rehearsal.mjs',env=test_env)
        if rehearsal:
            # Browser automation is an explicit opt-in on the operator's test machine.
            # Do not inherit application configuration or production database settings.
            for key in ('PLAYWRIGHT_MODULE','BROWSER_CHANNEL','PLAYWRIGHT_BROWSERS_PATH'):
                if os.environ.get(key):
                    test_env[key]=os.environ[key]
            require(Path(test_env.get('PLAYWRIGHT_MODULE','')).is_file(),
                    'PLAYWRIGHT_MODULE muss auf das lokale Playwright-Modul zeigen.')
            run('npm','run','test:browser',env=test_env)
            run('npm','run','benchmark:patients',env={**test_env,'PILOT_BROWSER':'1'})
            run('npm','run','benchmark:search',env=test_env)
    finally:
        # The client may have been interrupted after Docker created the container.
        if run('docker', 'ps', '-aq', '--filter', f'name=^/{db}$', capture=True):
            run('docker', 'rm', '--force', '--volumes', db)


def main():
    parser = argparse.ArgumentParser(description='OpenHealth Freigabeprüfung')
    parser.add_argument('--worktree', action='store_true', help='Lokale Probe mit uncommitteten Dateien')
    parser.add_argument('--rehearsal', action='store_true', help='Zusätzlich Browserabläufe und Lastprobe ausführen')
    args = parser.parse_args()
    for name in ('node', 'npm', 'docker', 'age', 'age-keygen', 'openssl'):
        require(shutil.which(name), 'Werkzeug fehlt: ' + name)
    host = run('docker', 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}', capture=True)
    require(host.startswith('unix://'), 'Für das Prüfverfahren wird ein lokaler Docker-Socket benötigt.')
    run('docker', 'compose', 'version')
    # mkdtemp keeps its parent private. Inside, container users other than
    # the host UID must be able to read the non-secret bind-mounted scripts.
    os.umask(0o022)
    with tempfile.TemporaryDirectory(prefix='openhealth-test-', dir='/tmp') as folder:
        temp = Path(folder).resolve()
        source = temp / 'source'
        source.mkdir()
        sources(source, args.worktree)
        os.chdir(source)
        try:
            run('npm', 'ci', '--prefer-offline', '--no-audit', '--no-fund')
            run('npm', 'run', 'build')
            run('npm','run','test:ops')
            database_tests(args.rehearsal)
            trial(temp)
        finally:
            os.chdir(ROOT)
    print('Alle lokalen Prüfungen bestanden.')


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, signal.default_int_handler)
    try:
        main()
    except (RuntimeError, URLError, subprocess.CalledProcessError) as err:
        # Never include cookies, Keycloak actions or authorization codes in the output.
        sys.exit('Freigabe abgebrochen. ' + str(err))
