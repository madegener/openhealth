"""No Docker state or live network required. TLS uses an in-process socket pair."""
import fcntl
import io
import json
import os
import socket
import ssl
import stat
import tempfile
import threading
import unittest
from contextlib import redirect_stdout, redirect_stderr
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

if __package__:
    from . import host
    from .host_report import Report, render, write_report
else:
    import host
    from host_report import Report, render, write_report


class HostTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.etc = self.directory/'demo.env'
        self.out = self.directory/'status'
        self.status = self.directory/'latest.json'
        self.args = host.arguments(['check', '--mode', 'test', '--env-file', str(self.etc), '--backup-status', str(self.status)])
        self.report = Report('test', self.args.project)
        now = datetime.now(timezone.utc)
        self.fresh = {'format': 1, 'project': self.args.project, 'attemptedAt': (now-timedelta(minutes=2)).isoformat(),
                      'lastSuccess': now.isoformat().replace('+00:00','Z'),
                      'snapshotAt': (now-timedelta(minutes=3)).isoformat(), 'snapshot': 'oh-1234', 'ok': True, 'replica': True}

    def write_env(self):
        self.etc.write_text('OIDC_ADMIN_SUB='+str(uuid4())+'\nSEED_DEMO=true\nADMIN_PASSWORD=fixture-secret\n')
        self.etc.chmod(0o600)

    def test_setup_delegates_to_real_script_and_never_replaces(self):
        self.args.action = 'init'
        runner = host.run

        def stub(*cmd, **kwargs):
            if cmd[0] == './scripts/setup.sh':
                return runner(*cmd, **kwargs)
            self.assertIn('docker', cmd)
            return ''

        output = io.StringIO()
        with patch.object(host, 'host_checks'), patch.object(host, 'run', side_effect=stub), redirect_stdout(output):
            self.assertEqual(host.initialize(self.args), 0)
            first = self.etc.read_bytes()
            conf = host.read_env(self.etc, 'test')
            self.assertEqual(conf['OPENHEALTH_PORT'], '5174')
            self.assertNotIn(conf['ADMIN_PASSWORD'], output.getvalue())
            self.assertNotIn(conf['OPENHEALTH_DATA_KEY'], output.getvalue())
            with redirect_stderr(io.StringIO()):
                self.assertEqual(host.initialize(self.args), 2)
            self.assertEqual(first, self.etc.read_bytes())
            with self.assertRaises(ValueError):
                host.read_env(self.etc, 'practice')
            self.etc.chmod(0o644)
            with self.assertRaises(ValueError):
                host.read_env(self.etc, 'test')

    def test_new_install_requires_fresh_project(self):
        with patch.object(host, 'run', return_value='existing-volume'):
            with self.assertRaises(ValueError):
                host.fresh(self.args)

    def test_network_must_be_unambiguous_and_private(self):
        values = {'APP_ORIGIN':'https://praxis.test','KEYCLOAK_ORIGIN':'https://login.test','HTTPS_BIND':'127.0.0.1'}
        self.assertEqual(host.domains(values), (['praxis.test', 'login.test'], '127.0.0.1'))
        for invalid in ({'HTTPS_BIND':'0.0.0.0'}, {'HTTPS_BIND':'8.8.8.8'}, {'APP_ORIGIN':'http://praxis.test'},
                        {'APP_ORIGIN':'https://127.0.0.1'}, {'APP_ORIGIN':'https://login.test'},
                        {'APP_ORIGIN':'https://praxis.test:443'}, {'KEYCLOAK_ACCESS':'maintenance'},
                        {'APP_ORIGIN':'https://praxis.test\nSEED_DEMO=true'}):
            with self.assertRaises(ValueError):
                host.domains({**values, **invalid})
        with patch.object(socket,'getaddrinfo',return_value=[(0,0,0,0,('127.0.0.1',)),(0,0,0,0,('10.0.0.1',))]):
            self.assertFalse(host.network(self.report, values))
            self.assertEqual(self.report.code, 2)

    def test_https_validates_local_ca_hostname_and_expiry(self):
        cert, key = self.directory/'ca.pem', self.directory/'ca.key'
        host.run('openssl','req','-x509','-newkey','rsa:2048','-sha256','-nodes','-days','1',
                 '-subj','/CN=praxis.test','-addext','subjectAltName=DNS:praxis.test',
                 '-addext','basicConstraints=critical,CA:TRUE','-keyout',key,'-out',cert)
        context, ca, digest = host.trust(cert.read_text())
        self.assertEqual(len(digest), 64)
        self.assertGreater(host.expiry(ca)[0], timedelta(hours=20))
        with self.assertRaises(ValueError):
            host.trust(cert.read_text()+key.read_text())
        with self.assertRaises(ValueError):
            host.expiry({**ca,'notAfter':'Jan  1 00:00:00 2000 GMT'})
        server = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        server.load_cert_chain(cert, key)

        def reply(sock):
            try:
                with server.wrap_socket(sock, server_side=True) as tls:
                    tls.recv(4096)
                    tls.sendall(b'HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: 11\r\n\r\n{"ok":true}')
            except ssl.SSLError:
                pass  # The client rejects the intentionally mismatched host.

        for name in ('praxis.test', 'falsch.test'):
            one, two = socket.socketpair()
            one.settimeout(4)
            two.settimeout(4)
            worker = threading.Thread(target=reply, args=(one,), daemon=True)
            worker.start()
            with patch.object(socket,'create_connection',return_value=two):
                if name == 'praxis.test':
                    result = host.public_endpoint('app',name,'127.0.0.1',context,443)
                    self.assertEqual(result['notAfter'], ca['notAfter'])
                else:
                    with self.assertRaises(ssl.SSLCertVerificationError):
                        host.public_endpoint('app',name,'127.0.0.1',context,443)
            worker.join(timeout=5)
            self.assertFalse(worker.is_alive())

    def test_backup_age_uses_snapshot_and_last_success_survives_failure(self):
        for changed in ({}, {'project':'different'}, {'replica':False}, {'ok':False},
                        {'snapshotAt':'2001-01-01T10:00:00Z'}, {'lastSuccess':'2101-01-01T10:00:00Z'},
                        {'lastSuccess':'2024-12-01T01:02:03'}, {'ok':1}, {'lastSuccess':None}):
            report = Report('test', self.args.project)
            self.status.write_text(json.dumps({**self.fresh, **changed}))
            self.status.chmod(0o600)
            host.backup(self.args, report)
            self.assertEqual(report.code, 2 if changed else 0, changed)
            if changed == {'ok':False}:
                self.assertIn('bestätigt',report.json())
        self.status.write_text('{"partial":')
        host.backup(self.args,self.report)
        self.assertEqual(self.report.code, 2)

    def test_maintenance_window_requires_lock_and_expires_after_five_minutes(self):
        path = self.directory/'running.lock'
        with path.open('w') as active:
            path.chmod(0o600)
            fcntl.flock(active, fcntl.LOCK_EX)
            os.utime(active.fileno())
            self.assertEqual(host.backup_window(self.status), 'brief')
            self.report.add('Dienst · Anwendung', 'error', 'aus')
            host.maintenance(self.report,'idle','brief')
            self.assertEqual(self.report.code,0)
            self.report.add('Dienst · Praxisdatenbank', 'error', 'aus')
            host.maintenance(self.report,'brief','brief')
            self.assertEqual(self.report.code,2)
            old = datetime.now(timezone.utc).timestamp()-301
            os.utime(active.fileno(), (old, old))
            self.assertEqual(host.backup_window(self.status),'expired')
            report = Report('test', self.args.project)
            host.maintenance(report,'expired','expired')
            self.assertEqual(report.code,2)
        self.assertEqual(host.backup_window(self.status),'idle')

    def test_stopped_and_missing_services_detected(self):
        with patch.object(host,'run',side_effect=['app\ndb\nauth-db\nkeycloak',
                                                  'app exited unhealthy\ndb running healthy\nauth-db running healthy']):
            host.services([], self.report)
        self.assertEqual([x['name'] for x in self.report.items if x['status']=='error'],
                         ['Dienst · Anwendung', 'Dienst · Keycloak'])

    def test_disk_queues_and_temporary_account(self):
        self.args.mode = 'practice'
        active = ['1',str(datetime.now(timezone.utc).timestamp())]
        values = {'OIDC_ADMIN_SUB': str(uuid4())}
        with patch.object(host,'sql',side_effect=[active, active, ['0.65','0','0','1','501','f'],['t'],['t','t','f']]), \
             patch.object(host,'run',return_value='volume 1000 500 500 50% /data'):
            host.databases(self.args, self.report, [], values)
        errors = [item['name'] for item in self.report.items if item['status'] in ('error','warning')]
        for failure in ('Speicher · Praxisdatenbank','Speicher · Kontendatenbank','PostgreSQL-Meldungen',
                        'Ereignisverarbeitung','Temporäre Konten','Einrichtung der Leitung'):
            self.assertIn(failure, errors)

    def test_html_is_private_escaped_and_cannot_replace_user_file(self):
        self.report.add('Aktion','info','<script>alert(1)</script>')
        self.assertIn('&lt;script&gt;',render(self.report))
        write_report(self.out,self.report)
        write_report(self.out,self.report)
        self.assertEqual(stat.S_IMODE(self.out.stat().st_mode), 0o700)
        self.assertEqual(stat.S_IMODE((self.out/'status.json').stat().st_mode), 0o600)
        (self.out/'index.html').write_text('private')
        with self.assertRaises(ValueError):
            write_report(self.out,self.report)
        self.assertEqual((self.out/'index.html').read_text(), 'private')
        with self.assertRaises(FileExistsError):
            host.publish(self.out/'index.html', b'unexpected')

    def test_alarm_reaches_independent_command_without_secrets_or_docker(self):
        self.write_env()
        hook = self.directory/'alarm'
        hook.write_text('#!/bin/sh\ntest -z "$ADMIN_PASSWORD" || exit 1\ncat > "$(dirname "$0")/received"\n')
        hook.chmod(0o700)
        args = ['monitor','--mode','test','--env-file',str(self.etc),'--output',str(self.out),'--alarm',str(hook)]
        report = io.StringIO()
        with patch.dict(os.environ, {'ADMIN_PASSWORD':'fixture-secret'}), \
             patch.object(host,'docker_root',side_effect=OSError('fixture-secret')), \
             patch.object(host,'encryption',return_value=False), patch.object(host,'run',side_effect=OSError()), \
             redirect_stdout(report), redirect_stderr(report):
            code = host.main(args)
        self.assertEqual(code,2)
        data = (self.directory/'received').read_text()
        self.assertEqual(json.loads(data)['status'],'error')
        self.assertNotIn('fixture-secret',report.getvalue()+data+(self.out/'index.html').read_text())
        self.assertIn('Docker',data)

    def test_failing_alarm_has_error_exit(self):
        args = ['check','--mode','test','--alarm','/missing-path/alert','--test-alarm','--json']
        report = io.StringIO()
        with patch.object(host,'validate_report'), redirect_stdout(report), redirect_stderr(io.StringIO()):
            self.assertEqual(host.main(args),2)
        self.assertIn('Alarmweg', report.getvalue())


if __name__ == '__main__':
    unittest.main()
