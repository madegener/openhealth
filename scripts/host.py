#!/usr/bin/env python3
"""OpenHealth · lokale Einrichtung und Zustandsprüfung ohne Webserver."""
import argparse
import fcntl
import hashlib
import http.client
import ipaddress
import json
import os
import re
import shlex
import shutil
import socket
import ssl
import stat
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

if __package__:
    from .host_report import ENV, MODES, Report, emit
else:
    from host_report import ENV, MODES, Report, emit


ROOT = Path(__file__).resolve().parents[1]
GIB = 2 ** 30
NETWORKS = [ipaddress.ip_network(cidr) for cidr in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')]
BASE = ('app', 'keycloak', 'db', 'auth-db')
LABELS = {'app': 'Anwendung', 'keycloak': 'Keycloak', 'db': 'Praxisdatenbank',
          'auth-db': 'Kontendatenbank', 'https': 'HTTPS-Proxy'}
EXPECTED = (OSError, ValueError, KeyError, TypeError, IndexError, subprocess.SubprocessError, http.client.HTTPException)


def run(*cmd, env=None, data=None, timeout=6):
    # Neither stdout nor stderr from failed commands are fit for a public log.
    result = subprocess.run(cmd, check=True, input=data, capture_output=True,
                            env={**ENV, **(env or {})}, text=True, timeout=timeout, cwd=ROOT)
    return result.stdout.strip()


def private_file(path):
    st = path.lstat()
    if not stat.S_ISREG(st.st_mode) or st.st_mode & 0o077 or st.st_uid not in (os.geteuid(), 0) or st.st_size > 65536:
        raise ValueError('Keine private Datei')
    return path.read_text(encoding='utf-8')


def read_env(path, mode):
    values = {}
    for raw in private_file(path).splitlines():
        if not raw.strip() or raw.lstrip().startswith('#'):
            continue
        name, sep, value = raw.partition('=')
        if not sep or name in values or not re.fullmatch('[A-Z][A-Z_0-9]*', name) or name.startswith(('DOCKER_', 'COMPOSE_')):
            raise ValueError('Einträge nicht eindeutig')
        values[name] = value
    if values['SEED_DEMO'] != ('true' if mode == 'test' else 'false'):
        raise ValueError('Betriebsart')
    UUID(values['OIDC_ADMIN_SUB'])
    return values


def compose(args, tls):
    files = [args.root/'compose.yaml']
    if tls:
        files.append(args.root/'compose.https.yaml')
    for extra in args.compose:
        path = extra.resolve(strict=True)
        if path not in files:
            files.append(path)
    applied = args.root/'pinned.json'
    if applied.is_file() and applied not in files:
        files.append(applied)
    return ['docker', 'compose', '--project-directory', str(args.root),
            '--project-name', args.project, '--env-file', str(args.env_file),
            *(arg for path in files for arg in ('-f', str(path)))]


def docker_root():
    context = run('docker', 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}')
    if not context.startswith('unix://'):
        raise ValueError('Nur lokale Docker-Sockets')
    compose_version = run('docker', 'compose', 'version', '--short')
    if int(compose_version.lstrip('v').split('.')[0]) < 2:
        raise ValueError('Compose v2 oder höher erforderlich')
    data = Path(run('docker', 'info', '--format', '{{.DockerRootDir}}'))
    if not data.is_absolute():
        raise ValueError('Docker')
    return data


def encryption(path):
    if sys.platform == 'darwin' and path.stat().st_dev == Path('/Users').stat().st_dev:
        return run('fdesetup', 'status').splitlines()[0] == 'FileVault is On.'
    if sys.platform.startswith('linux'):
        source = run('findmnt', '-n', '-o', 'SOURCE', '--target', str(path)).split('[')[0]
        if source.startswith('/dev/'):
            # Only claim automatic detection for a simple, unambiguous chain.
            types = run('lsblk', '-sno', 'TYPE', '--list', source).splitlines()
            return types.count('disk') == 1 and 'crypt' in types
    return False


def space(report, name, available, threshold):
    size = f'{available/GIB:.1f} GiB frei'.replace('.', ',')
    report.test('Speicher · '+name, available >= threshold*GIB, size, size+f' · Grenze {threshold} GiB unterschritten.')


def host_checks(args, report):
    try:
        # macOS runs Docker volumes in a VM. Their location and encryption
        # must be checked separately. Volume free space is checked in SQL services.
        data = docker_root()
        report.add('Docker', 'ok', 'Lokaler Dienst und Compose erreichbar.')
    except EXPECTED:
        data = None
        report.add('Docker', 'error', 'Lokalen Docker-Dienst, Kontext und Compose prüfen.')
    paths = [('Konfiguration', args.env_file.parent)]
    if data and sys.platform.startswith('linux'):
        paths.append(('Docker', data))
    elif data:
        report.add('Docker-Speicher', 'info' if args.mode == 'test' else 'warning',
                   'Verschlüsselung und Speicher der Docker-VM vor Ort nachweisen.')
    if args.backup_status:
        paths.append(('Sicherungsstatus', args.backup_status.parent))
    paths.extend(('Ziel '+str(i), path) for i, path in enumerate(args.storage, 1))
    for label, path in paths:
        try:
            space(report, label, shutil.disk_usage(path).free, args.min_free_gib)
        except EXPECTED:
            report.add('Speicher · '+label, 'error', 'Pfad und Einbindung prüfen.')
        try:
            protected = encryption(path)
        except EXPECTED:
            protected = False
        report.test('Verschlüsselung · '+label, protected, 'Verschlüsselung des Host-Datenträgers erkannt.',
                    'Verschlüsselung nicht nachgewiesen. Datenträger vor Ort prüfen.',
                    'info' if args.mode == 'test' else 'warning')
    try:
        synced = run('timedatectl', 'show', '-p', 'NTPSynchronized', '--value') == 'yes'
    except EXPECTED:
        synced = False
    report.test('Zeitabgleich', synced, 'Host meldet Zeitsynchronisation.', 'Synchronisation nicht nachgewiesen. Zeitquelle prüfen.',
                'info' if args.mode == 'test' else 'warning')
    return bool(data)


def domains(values):
    address = ipaddress.IPv4Address(values['HTTPS_BIND'])
    if str(address) != '127.0.0.1' and not any(address in net for net in NETWORKS):
        raise ValueError('Private Adresse erforderlich')
    hosts = []
    for key in ('APP_ORIGIN', 'KEYCLOAK_ORIGIN'):
        value = values[key]
        host = value.removeprefix('https://')
        parts = host.split('.')
        if value == host or len(host) > 253 or len(parts) < 2 or not parts[-1].isalpha() or not all(
                re.fullmatch('[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', item) for item in parts):
            raise ValueError('DNS-Name erwartet')
        hosts.append(host)
    if hosts[0] == hosts[1] or values.get('KEYCLOAK_ACCESS', 'public') != 'public':
        raise ValueError('Getrennte DNS-Namen und öffentlicher Anmeldeweg erforderlich')
    return hosts, str(address)


def resolve(host, address):
    found = {row[4][0] for row in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    return found == {address}


def network(report, values):
    hosts, address = domains(values)
    ok = True
    for name, host in zip(('Anwendung', 'Keycloak'), hosts):
        try:
            match = resolve(host, address)
        except OSError:
            match = False
        report.test('DNS · '+name, match, 'Eindeutige Zuordnung zur Bindeadresse.', 'DNS und HTTPS_BIND stimmen nicht überein.')
        ok = ok and match
    return ok


def trust(pem):
    if pem.count('-----BEGIN ') != 1 or '-----BEGIN CERTIFICATE-----' not in pem:
        raise ValueError('Ein einzelnes CA-Zertifikat erforderlich')
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.load_verify_locations(cadata=pem)
    certs = context.get_ca_certs()
    if len(certs) != 1:
        raise ValueError('CA nicht erkannt')
    return context, certs[0], hashlib.sha256(context.get_ca_certs(binary_form=True)[0]).hexdigest()


def expiry(cert):
    now = datetime.now(timezone.utc)
    if ssl.cert_time_to_seconds(cert['notBefore']) > now.timestamp():
        raise ValueError('Noch nicht gültig')
    end = datetime.fromtimestamp(ssl.cert_time_to_seconds(cert['notAfter']), timezone.utc)
    if end <= now:
        raise ValueError('Abgelaufen')
    return end-now, end.strftime('%d.%m.%Y um %H:%M UTC')


def public_endpoint(name, host, address, context, port):
    # Pin the TCP connection to the configured local IP. Authenticate the
    # DNS name with TLS. No redirect, HTTP proxy or credentials.
    conn = http.client.HTTPConnection(host, port, timeout=5)
    try:
        conn.sock = socket.create_connection((address, port), timeout=5)
        certificate = None
        if context:
            conn.sock = context.wrap_socket(conn.sock, server_hostname=host)
            certificate = conn.sock.getpeercert()
        app = name == 'app'
        conn.request('GET', '/api/v1/health' if app else '/realms/openhealth/.well-known/openid-configuration')
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError('Endpunkt')
        body = json.loads(response.read(65536))
        origin = 'https://'+host if context else f'http://{host}:{port}'
        if not isinstance(body, dict) or (body.get('ok') is not True if app else body.get('issuer') != origin+'/realms/openhealth'):
            raise ValueError('Unpassende Antwort')
        return certificate
    finally:
        conn.close()


def endpoints(args, report, values):
    tls = bool(values.get('APP_ORIGIN') or values.get('KEYCLOAK_ORIGIN')) or args.mode == 'practice'
    context = None
    if tls:
        try:
            hosts, address = domains(values)
            if not network(report, values):
                return
        except EXPECTED:
            report.add('HTTPS', 'error', 'Öffentliche Adressen, Bindung und Keycloak-Zugriffsmodus prüfen.')
            return
        try:
            context, cert, _ = trust(args.ca_file.read_text('ascii'))
            left, when = expiry(cert)
            report.test('Lokale CA', left > timedelta(days=30), 'Gültig bis '+when, 'Erneuern bis '+when, 'warning')
        except EXPECTED:
            report.add('Lokale CA', 'error', 'Ein gültiges, unabhängig geprüftes CA-Zertifikat bereitstellen.')
            return
    else:
        hosts, address = ['127.0.0.1']*2, '127.0.0.1'
        report.add('HTTP', 'info', 'Test auf Loopback. Keine Prüfung von DNS und Zertifikaten.')
    for service, host, port_key in zip(('app', 'keycloak'), hosts, ('OPENHEALTH_PORT', 'KEYCLOAK_PORT')):
        name = LABELS[service]
        try:
            port = 443 if tls else int(values[port_key])
            if not 1 <= port <= 65535:
                raise ValueError('Port')
            cert = public_endpoint(service, host, address, context, port)
            report.add('Endpunkt · '+name, 'ok', 'Erwartete Antwort erhalten.')
            if cert:
                left, when = expiry(cert)
                report.test('Zertifikat · '+name, left > timedelta(hours=args.cert_warning_hours),
                            'Gültig bis '+when, 'Erneuerung prüfen. Gültig bis '+when, 'warning')
        except EXPECTED:
            report.add('Endpunkt · '+name, 'error', 'Abruf oder Prüfung fehlgeschlagen. Dienst und Zertifikat prüfen.')


def utc(value):
    # Explicit timezone required. A clock mismatch must not turn stale backups green.
    if not isinstance(value, str):
        raise ValueError('Zeitstempel')
    when = datetime.fromisoformat(value.removesuffix('Z')+('+00:00' if value.endswith('Z') else ''))
    if not when.tzinfo:
        raise ValueError('Zeitzone fehlt')
    return when.astimezone(timezone.utc)


def backup(args, report):
    if not args.backup_status:
        report.add('Sicherung', 'error', 'Kein Statuspfad festgelegt. Zeitplan und --backup-status prüfen.')
        return
    try:
        data = json.loads(private_file(args.backup_status))
        if (not isinstance(data, dict) or type(data.get('format')) is not int or data['format'] != 1
                or data['project'] != args.project or type(data.get('ok')) is not bool):
            raise ValueError('Status passt nicht zum Projekt')
        now = datetime.now(timezone.utc)
        attempt = utc(data['attemptedAt'])
        if attempt > now:
            raise ValueError('Zeit prüfen')
        report.test('Sicherungslauf', data['ok'], 'Letzter Lauf erfolgreich.',
                    'Letzter Versuch fehlgeschlagen. Zeitplan und Protokoll prüfen.')
        if not data.get('lastSuccess'):
            report.add('Sicherungsstand', 'error', 'Keine erfolgreiche Sicherung dokumentiert.')
            return
        success, snapshot = utc(data['lastSuccess']), utc(data['snapshotAt'])
        if snapshot > success or success > now or not data.get('snapshot'):
            raise ValueError('Unplausibler Stand')
        age = now-snapshot
        detail = f"Stand {snapshot:%d.%m.%Y %H:%M UTC} · vor {int(age.total_seconds()/60)} Min. · bestätigt {success:%H:%M UTC}"
        report.test('Sicherungsstand', age <= timedelta(minutes=args.max_backup_minutes), detail,
                    detail+f' · älter als {args.max_backup_minutes} Min.')
        if data.get('lab') is True:
            report.add('Laborablage', 'info' if args.mode == 'test' else 'error',
                       'Testkopie ohne Nachweis eines getrennten Datenträgers.')
        report.test('Zweitkopie', data.get('replica') is True, 'Laut Sicherungsprotokoll erstellt.',
                    'Keine Zweitkopie bestätigt. Getrenntes Ziel prüfen.')
    except EXPECTED:
        report.add('Sicherungsstand', 'error', 'Status fehlt oder ist unplausibel. Datei, Rechte, Projekt und Uhrzeit prüfen.')


def services(command, report):
    expected = set(BASE)
    try:
        extra = run(*command, 'config', '--services').splitlines()
        expected.update(item for item in extra if re.fullmatch('[a-zA-Z0-9._-]{1,63}', item))
        rows = run(*command, 'ps', '-a', '--format', '{{.Service}} {{.State}} {{.Health}}').splitlines()
    except EXPECTED:
        rows = []
    for service in sorted(expected):
        states = [row.split() for row in rows if row.split() and row.split()[0] == service]
        ok = len(states) == 1 and states[0][1:] == (['running'] if service == 'https' else ['running', 'healthy'])
        report.test('Dienst · '+LABELS.get(service, service), ok, 'Läuft.' if service == 'https' else 'Läuft und ist bereit.',
                    'Dienst fehlt, ist gestoppt oder meldet keine Bereitschaft.')


def sql(command, service, query):
    user = 'openhealth' if service == 'db' else 'keycloak'
    # Never fetch names, notes, tokens, credentials or per-account data.
    script = "BEGIN READ ONLY; SET LOCAL statement_timeout='3s';\n"+query+";\nROLLBACK;"
    return run(*command, 'exec', '-T', service, 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', user, '-d', user,
               data=script).split('|')


def databases(args, report, command, values):
    for service in ('db', 'auth-db'):
        try:
            ok, seconds = sql(command, service, "SELECT 1,extract(epoch from clock_timestamp())")
            drift = abs(float(seconds)-datetime.now(timezone.utc).timestamp())
            report.test('SQL · '+LABELS[service], ok == '1' and drift < 15,
                        'Leseabfrage erfolgreich. Zeitversatz unter 15 Sekunden.', 'SQL und Uhrzeit prüfen.')
        except EXPECTED:
            report.add('SQL · '+LABELS[service], 'error', 'Keine unabhängige Leseabfrage möglich.')
        try:
            df = run(*command, 'exec', '-T', service, 'df', '-Pk', '/var/lib/postgresql/data')
            space(report, LABELS[service], int(df.splitlines()[-1].split()[3])*1024, args.min_free_gib)
        except EXPECTED:
            report.add('Speicher · '+LABELS[service], 'error', 'Datenvolume nicht prüfbar.')
    try:
        usage, tasks, pending, subscribers, lag, ahead = sql(command, 'db', """
          SELECT pg_notification_queue_usage(),
             (SELECT COUNT(*) FROM workflow_tasks WHERE NOT done),
             (SELECT COUNT(*) FROM chart_documents WHERE review_state IN ('pending','blocked')),
             COUNT(e.consumer), COALESCE(max(h.position-e.position),0), COALESCE(bool_or(e.position>h.position),false)
          FROM audit_head h LEFT JOIN event_consumers e ON true GROUP BY h.singleton""")
        load = float(usage)*100
        report.test('PostgreSQL-Meldungen', load < 50, f'{load:.1f} % belegt.', f'{load:.1f} % belegt. Empfänger prüfen.', 'warning')
        detail = f'{int(subscribers)} Empfänger · maximal {int(lag)} ausstehende Ereignisse.'
        report.test('Ereignisverarbeitung', int(lag) <= args.max_lag and ahead == 'f', detail,
                    detail+' Verarbeitungsstand prüfen.')
        report.add('Arbeitsvorrat', 'info', f'{int(tasks)} offene Aufgaben · {int(pending)} Dokumente in Prüfung oder gesperrt.')
    except EXPECTED:
        report.add('Warteschlangen', 'error', 'Datenbank und Schema prüfen.')
    # The identifier is a validated UUID from the private setup file.
    subject = str(UUID(values['OIDC_ADMIN_SUB']))
    initial = args.action == 'check'
    try:
        condition = f"AND u.oidc_sub='{subject}'" if initial else ''
        role, = sql(command, 'db', f"""
          SELECT EXISTS (SELECT 1 FROM users u JOIN user_roles r ON u.id=r.user_id
            WHERE r.role_id='admin' AND u.active AND u.oidc_sub IS NOT NULL {condition})""")
        report.test('Erste Praxisleitung' if initial else 'Praxisleitung', role == 't',
                    'Aktiv und mit Identität verknüpft.', 'Rolle, Freigabe und Identitätszuordnung prüfen.')
    except EXPECTED:
        report.add('Praxisleitung', 'error', 'Rollenprüfung fehlgeschlagen.')
    try:
        required, bootstrap, mfa = sql(command, 'auth-db', f"""
          SELECT EXISTS (
            SELECT 1 FROM realm r JOIN authentication_execution e ON e.flow_id=r.browser_flow
            JOIN authentication_flow f ON f.id=e.auth_flow_id
            WHERE r.name='openhealth' AND e.realm_id=r.id AND e.requirement=0
              AND f.alias IN ('OpenHealth Second Factor','OpenHealth Second Factor v2')),
          EXISTS (
            SELECT 1 FROM realm r JOIN user_entity u ON r.id=u.realm_id JOIN user_attribute a ON a.user_id=u.id
            WHERE r.name='master' AND a.name='is_temporary_admin' AND a.value='true'),
          EXISTS (
            SELECT 1 FROM realm r JOIN user_entity u ON u.realm_id=r.id
            JOIN credential c ON c.user_id=u.id WHERE r.name='openhealth' AND u.id='{subject}'
              AND u.enabled AND c.type IN ('otp','webauthn')
              AND NOT EXISTS (SELECT 1 FROM user_required_action a WHERE a.user_id=u.id))""")
        if args.mode == 'practice':
            report.test('Zweiter Faktor', required == 't', 'Vorgesehener zweiter Schritt ist verpflichtend.',
                        'Anmeldeablauf prüfen. Eine Demo darf nicht umgewidmet werden.')
            report.test('Temporäre Konten', bootstrap == 'f', 'Kein temporäres Masterkonto erkannt.',
                        'Zweiten Verwaltungsweg testen und temporäres Konto entfernen.')
            if initial:
                report.test('Einrichtung der Leitung', mfa == 't', 'Zweiter Faktor hinterlegt und kein Einrichtungsschritt offen.',
                            'Erstanmeldung der Praxisleitung persönlich abschließen.')
        else:
            report.test('Testanmeldung', required == 'f', 'Testprofil mit vereinfachter Anmeldung.',
                        'Realm und Testkonfiguration passen nicht zusammen.')
    except EXPECTED:
        report.add('Anmeldeprofil', 'error', 'Keycloak-Schema und Zugänge prüfen.')


def backup_window(status):
    # The backup coordinator touches the file once on lock acquisition.
    # An idle marker, future timestamp or stale lock never silences failures.
    if not status:
        return 'idle'
    try:
        fd = os.open(status.parent/'running.lock', os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
    except FileNotFoundError:
        return 'idle'
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid not in (os.geteuid(), 0) or info.st_mode & 0o022:
            raise ValueError('Ungültige Sperrdatei')
        try:
            fcntl.flock(fd, fcntl.LOCK_SH | fcntl.LOCK_NB)
        except BlockingIOError:
            age = datetime.now(timezone.utc).timestamp()-info.st_mtime
            return 'brief' if 0 <= age < 300 else 'expired'
        return 'idle'
    finally:
        os.close(fd)


def maintenance(report, before, after):
    if 'expired' in (before, after):
        report.add('Sicherungsfenster', 'error', 'Sperre seit mindestens fünf Minuten aktiv oder Zeitangabe unklar.')
    elif 'brief' in (before, after):
        expected = {'Dienst · '+LABELS.get(name, name) for name in ('app','keycloak','https','local-test-client')}
        expected.update('Endpunkt · '+LABELS[name] for name in ('app','keycloak'))
        for item in report.items:
            if item['name'] in expected and item['status'] == 'error':
                item.update(status='info', detail='Während der Sicherung nicht erreichbar. Erneute Prüfung nach dem Start.')
        report.add('Sicherungsfenster', 'info', 'Geplante Unterbrechung für höchstens fünf Minuten berücksichtigt.')
    if after != 'idle':
        report.add('SQL-Prüfung', 'info', 'Während der Sicherung ausgesetzt. Nächste Messung kontrollieren.')


def validate_report(args, report):
    available = host_checks(args, report)
    backup(args, report)
    try:
        values = read_env(args.env_file, args.mode)
        report.add('Konfiguration', 'ok', 'Private Einstellungsdatei passt zur gewählten Betriebsart.')
    except EXPECTED:
        report.add('Konfiguration', 'error', 'Betriebsart, einfache Einträge und private Dateirechte prüfen.')
        return
    before = backup_window(args.backup_status)
    endpoints(args, report, values)
    if available:
        command = compose(args, bool(values.get('APP_ORIGIN')))
        services(command, report)
    after = backup_window(args.backup_status)
    maintenance(report, before, after)
    if available and after == 'idle':
        databases(args, report, command, values)


def fresh(args):
    # A new .env must never be associated with an existing persisted Realm.
    for resource in ('volume', 'network', 'container'):
        ids = run('docker', resource, 'ls', '-q', *(['-a'] if resource == 'container' else []),
                  '--filter', 'label=com.docker.compose.project='+args.project)
        if ids:
            raise ValueError('Vorhandenes Projekt')
    for suffix in ('pgdata', 'authdata', 'certificates'):
        if run('docker', 'volume', 'ls', '-q', '--filter', 'name=^'+args.project+'_'+suffix+'$'):
            raise ValueError('Vorhandenes Volume')


def publish(path, data):
    # Atomically publish without overwriting existing files or symlinks.
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        target = Path(temp)/'file'
        target.write_bytes(data)
        target.chmod(0o600)
        os.link(target, path)


def initialize(args):
    report = Report(args.mode, args.project)
    if (args.root/'pinned.json').exists():
        print('Vorbereitete Offline-Umgebung erkannt. Zuordnung getrennt prüfen.', file=sys.stderr)
        return 2
    if args.env_file.exists() or args.env_file.is_symlink():
        print('Konfiguration existiert bereits. Zum Prüfen check verwenden.', file=sys.stderr)
        return 2
    host_checks(args, report)
    tls = args.mode == 'practice' or args.app_domain or args.login_domain
    if tls:
        if sys.stdin.isatty():
            args.app_domain = args.app_domain or input('DNS-Name der Anwendung > ').strip()
            args.login_domain = args.login_domain or input('DNS-Name der Anmeldung > ').strip()
        extra = {'APP_ORIGIN': 'https://'+(args.app_domain or ''), 'KEYCLOAK_ORIGIN': 'https://'+(args.login_domain or ''),
                 'HTTPS_BIND': args.bind, 'KEYCLOAK_ACCESS': 'public'}
        try:
            if args.mode == 'test' and args.bind != '127.0.0.1':
                raise ValueError('Test nur lokal')
            network(report, extra)
        except EXPECTED:
            report.add('Netzwerk', 'error', 'Zwei unterschiedliche DNS-Namen und private Bindeadresse erforderlich.')
    else:
        extra = {}
    report.text()
    if report.code == 2:
        print('Einrichtung angehalten. Keine Konfiguration geschrieben.', file=sys.stderr)
        return 2
    if report.code:
        print('Vor dem Betrieb die markierten Prüfungen separat nachweisen.', file=sys.stderr)
    fresh(args)
    trial = args.mode == 'test'
    command = compose(args, tls)
    with tempfile.TemporaryDirectory(dir=args.env_file.parent) as temp:
        staging = Path(temp)/'new.env'
        run('./scripts/setup.sh', '--output', staging, *(['--demo'] if trial else []),
            env={'OPENHEALTH_PORT': '5174' if trial else '3000', 'KEYCLOAK_PORT': '8182' if trial else '8080'})
        with staging.open('a', encoding='utf-8') as out:
            for name, value in extra.items():
                out.write(f'{name}={value}\n')
        read_env(staging, args.mode)
        preview = command.copy()
        preview[preview.index('--env-file')+1] = str(staging)
        run(*preview, 'config', '--quiet')
        publish(args.env_file, staging.read_bytes())
    print('1. Neue Konfiguration geschützt sichern. Datenschlüssel getrennt verwahren.')
    print('2. Erst nach Prüfung im vorgesehenen Netz starten.')
    print(shlex.join(command+['up', '-d', '--build', '--wait']))
    if tls:
        print('3. Mit certificate das öffentliche CA-Zertifikat exportieren, Fingerabdruck unabhängig vergleichen und Vertrauen einrichten.')
    print('4. admin@openhealth.local mit ADMIN_PASSWORD aus der neuen Konfiguration persönlich anmelden.')
    if not trial:
        print('   Kennwort wechseln, zweiten Faktor einrichten, zweiten Verwaltungsweg testen und temporäre Konten entfernen.')
    print('5. Sicherungszeitplan und Alarmweg einrichten. Einrichtung mit check prüfen.')
    return report.code


def certificate(args):
    values = read_env(args.env_file, args.mode)
    domains(values)
    docker_root()
    pem = run(*compose(args, True), 'exec', '-T', 'https', 'cat', '/data/caddy/pki/authorities/local/root.crt')
    _, cert, digest = trust(pem)
    _, when = expiry(cert)
    # Export strictly DER -> PEM, so no additional input or annotations are copied.
    raw = ssl.PEM_cert_to_DER_cert(pem)
    publish(args.ca_file, ssl.DER_cert_to_PEM_cert(raw).encode('ascii'))
    print('Öffentliches Zertifikat gespeichert. Gültig bis', when)
    print('SHA-256', digest)
    print('Fingerabdruck unabhängig vergleichen, bevor Vertrauen eingerichtet wird.')
    return 0


def positive(value):
    number = int(value)
    if not 1 <= number <= 1000000:
        raise argparse.ArgumentTypeError('Zahl zwischen 1 und 1000000 erforderlich.')
    return number


def arguments(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, epilog='Anleitung in docs/betrieb.md')
    parser.add_argument('action', choices=['init','certificate','check','monitor'],
                        help='Konfiguration neu anlegen, CA exportieren, Einrichtung prüfen oder eine Messung ausführen')
    parser.add_argument('--mode', choices=MODES, required=True, help='test mit Demodaten, practice mit vollständigen Prüfungen')
    parser.add_argument('--project', help='Compose-Projekt, Vorgabe openhealth-demo bzw. openhealth')
    parser.add_argument('--root', type=Path, default=ROOT, help='Arbeitsverzeichnis der Installation, auch für wiederhergestellte Laufzeiten')
    parser.add_argument('--env-file', type=Path, help='Geprüfte private Konfiguration, Vorgabe .env.demo bzw. .env')
    parser.add_argument('--compose', action='append', type=Path, default=[], help='Weitere Compose-Datei, mehrfach möglich')
    parser.add_argument('--app-domain', help='init mit lokaler HTTPS-Domain der Anwendung')
    parser.add_argument('--login-domain', help='init mit lokaler HTTPS-Domain der Anmeldung')
    parser.add_argument('--bind', default='127.0.0.1', help='init mit fester privater IPv4-Adresse für Caddy')
    parser.add_argument('--ca-file', type=Path, help='Öffentliches CA-Zertifikat im PEM-Format')
    parser.add_argument('--backup-status', type=Path, help='Private latest.json der Sicherung')
    parser.add_argument('--storage', action='append', type=Path, default=[], help='Weiteres Speicherziel prüfen, mehrfach möglich')
    parser.add_argument('--min-free-gib', type=positive, default=5, help='Mindestreserve pro Volume, Vorgabe 5 GiB')
    parser.add_argument('--max-backup-minutes', type=positive, default=60, help='Maximales Alter des Sicherungsstands, Vorgabe 60 Minuten')
    parser.add_argument('--max-lag', type=positive, default=500, help='Maximaler Rückstand pro Ereignisempfänger, Vorgabe 500')
    parser.add_argument('--cert-warning-hours', type=positive, default=2, help='Warnung vor Ende der Zertifikatslaufzeit, Vorgabe 2 Stunden')
    parser.add_argument('--output', type=Path, help='Privater Zielordner für lokale HTML- und JSON-Anzeige')
    parser.add_argument('--json', action='store_true', help='Status auch auf der Konsole als JSON')
    parser.add_argument('--alarm', type=Path, help='Lokales Meldeprogramm, absoluter Pfad. Erhält JSON per Standardeingabe.')
    parser.add_argument('--test-alarm', action='store_true', help='Zusätzlichen Probealarm erzeugen, Rückgabewert 2')
    args = parser.parse_args(argv)
    args.root = args.root.resolve()
    trial = args.mode == 'test'
    args.project = args.project or ('openhealth-demo' if trial else 'openhealth')
    if not re.fullmatch('[a-z0-9][a-z0-9_-]{0,62}', args.project):
        parser.error('Ungültiger Projektname.')
    args.env_file = (args.env_file or args.root/('.env.demo' if trial else '.env')).absolute()
    args.ca_file = args.ca_file or args.root/'openhealth-ca.crt'
    if args.action == 'monitor' and not args.output:
        args.output = ROOT/'output'/'monitor'/args.project
    return args


def main(argv=None):
    args = arguments(argv)
    if args.action in ('init', 'certificate'):
        try:
            return initialize(args) if args.action == 'init' else certificate(args)
        except EXPECTED:
            print('Abbruch. Projekt, Konfiguration, Dienst und Dateirechte prüfen. Bestehende Dateien bleiben erhalten.', file=sys.stderr)
            return 2
    report = Report(args.mode, args.project)
    try:
        validate_report(args, report)
    except Exception:
        # Never expose credential material from stack traces or child commands.
        report.add('Prüflauf', 'error', 'Messung unvollständig. System und Konfiguration prüfen.')
    if args.test_alarm:
        report.add('Probealarm', 'error', 'Test des lokalen Meldewegs.')
    return emit(args, report)


if __name__ == '__main__':
    sys.exit(main())
