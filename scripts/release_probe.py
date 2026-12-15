"""HTTP test of a disposable OpenHealth realm. Only called by release_check.py."""
import hashlib
import hmac
import json
import secrets
import time
from html.parser import HTMLParser
from http.cookiejar import CookieJar, DefaultCookiePolicy
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, HTTPCookieProcessor, ProxyHandler, Request, build_opener
from uuid import uuid4


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


class Forms(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.forms = {}
        self.current = None
        self.feed(content.decode())

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == 'form':
            self.current = {}
            self.forms[fields.get('id')] = (fields.get('action'), self.current)
        if tag == 'input' and self.current is not None and fields.get('name'):
            self.current[fields['name']] = fields.get('value', '')

    def handle_endtag(self, tag):
        if tag == 'form':
            self.current = None


class LocalRedirects(HTTPRedirectHandler):
    def __init__(self, app, realm):
        self.app, self.realm, self.callback = app, realm, False

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        require(newurl.startswith((self.app + '/', self.realm + '/')), 'Fremde Weiterleitung im Anmeldetest')
        if newurl.startswith(self.app + '/api/v1/auth/callback?'):
            self.callback = True
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def otp(secret):
    # The fresh test realm uses a 30 s time step and six digits.
    counter = int(time.time()) // 30
    digest = hmac.digest(secret.encode(), counter.to_bytes(8, 'big'), 'sha1')
    offset = digest[-1] & 15
    value = int.from_bytes(digest[offset:offset+4], 'big') & 0x7fffffff
    return f'{value % 1000000:06}'


class Probe:
    def __init__(self, app_port, keycloak_port):
        self.app = f'http://127.0.0.1:{app_port}'
        self.idp = f'http://127.0.0.1:{keycloak_port}'
        self.realm = self.idp + '/realms/openhealth'
        self.password = secrets.token_hex(24)
        self.marker = secrets.token_hex(10)
        self.secret = None
        self.last_otp = None

    def next_otp(self):
        # A fast restart can finish inside the previous 30-second step.
        # Do not submit a consumed code or change the realm replay policy.
        while time.time() % 30 >= 27 or otp(self.secret) == self.last_otp:
            time.sleep(0.25)
        self.last_otp = otp(self.secret)
        return self.last_otp

    def login(self, initial=None):
        # Keycloak sets Secure cookies on trusted loopback HTTP. This private
        # jar can only access the two local test ports. Never use system proxies.
        cookies = CookieJar(DefaultCookiePolicy(secure_protocols=('http', 'https')))
        redirects = LocalRedirects(self.app, self.realm)
        self.client = build_opener(ProxyHandler({}), redirects, HTTPCookieProcessor(cookies))
        with self.client.open(self.app + '/api/v1/auth/login', timeout=20) as response:
            require(response.url.startswith(self.realm + '/protocol/openid-connect/auth?'), 'Kein OIDC-Start')
            forms = Forms(response.read()).forms
        steps = set()
        for _ in range(5):
            if 'kc-form-login' in forms:
                form = 'kc-form-login'
                fields = dict(username='admin@openhealth.local', password=initial or self.password)
            elif 'kc-totp-settings-form' in forms and initial:
                form = 'kc-totp-settings-form'
                self.secret = forms[form][1]['totpSecret']
                fields = dict(totp=self.next_otp(), totpSecret=self.secret, userLabel='Prüfgerät')
            elif 'kc-passwd-update-form' in forms and initial:
                form = 'kc-passwd-update-form'
                fields = {'password-new': self.password, 'password-confirm': self.password}
            elif 'kc-otp-login-form' in forms and not initial:
                form = 'kc-otp-login-form'
                fields = dict(otp=self.next_otp())
            else:
                raise RuntimeError('Unerwartetes Keycloak-Formular')
            require(form not in steps, 'Anmeldung abgelehnt bei ' + form)
            steps.add(form)
            target = forms[form][0]
            require(target.startswith(self.realm + '/login-actions/'), 'Unerwartetes Formularziel')
            req = Request(target, urlencode(fields).encode(), headers={'Origin': self.idp})
            with self.client.open(req, timeout=20) as response:
                if response.url == self.app + '/':
                    break
                forms = Forms(response.read()).forms
        expected = {'kc-totp-settings-form', 'kc-passwd-update-form'} if initial else {'kc-otp-login-form'}
        require(redirects.callback and steps == expected | {'kc-form-login'}, 'MFA oder OIDC-Callback fehlt')
        self.session = None
        profile = self.api('/me')
        require(profile['user'] and 'admin' in profile['user']['roles'], 'Berechtigtes Testkonto fehlt')
        self.session = profile['sessionId']
        self.user = profile['user']
        print('Keycloak mit zweitem Faktor, OIDC-Callback und /me erfolgreich.')

    def api(self, path, body=None, method=None, key=None):
        headers = {}
        if self.session:
            headers['X-OpenHealth-Session'] = self.session
        if body is not None:
            headers.update({'Origin': self.app, 'Idempotency-Key': key or str(uuid4())})
            if isinstance(body, bytes):
                headers.update({'Content-Type': 'application/octet-stream', 'X-OpenHealth-Filename': 'Probe.png'})
            else:
                headers['Content-Type'] = 'application/json'
                body = json.dumps(body).encode()
        endpoint = self.app + '/api/v1' + path
        with self.client.open(Request(endpoint, body, headers, method=method), timeout=20) as response:
            require(response.url == endpoint, 'Unerwartete API-Weiterleitung')
            data = response.read()
            if response.headers.get_content_type() == 'application/octet-stream':
                return data
            return json.loads(data) if data else None

    def prepare(self):
        self.api('/modules/physiotherapy/install', {})
        self.api('/modules/physiotherapy/activate', {})
        self.api('/workflows/new', dict(name='Wiederanlauf', title='Abgleich', event='patient.created',
                                        active=True, delay=1, assignee=None), method='PUT')
        data = dict(firstName='Test', lastName='Wiederanlauf', birthDate='2001-02-03', address=self.marker)
        key = str(uuid4())
        patient = self.api('/patients', data, key=key)
        require(self.api('/patients', data, key=key) == patient, 'Doppelte Patientenanlage nach Wiederholung')
        self.pid = patient['id']
        self.path = '/patients/' + self.pid
        module = '/modules/physiotherapy'
        self.module = module + self.path + '/entries'
        self.series_path = module + self.path + '/series'
        self.worklist = module + '/worklist'
        self.api(self.path + '/entries', dict(title='Probe', content=self.marker))
        # A fixed historical series keeps the worklist stable across midnight.
        order = self.api(self.series_path, dict(title=self.marker, prescribed='2025-03-03',
                                                treatment='Krankengymnastik', units=6))
        self.series_id = order['id']
        slot = dict(userId=self.user['id'], patientId=self.pid, seriesId=self.series_id, type='Behandlung',
                    start='09:00', end='09:30', date='2025-03-03', notes=self.marker)
        appointments = self.api('/appointments/repeat', dict(slot, count=6, intervalWeeks=1))
        first, second = appointments[:2]
        require(len(appointments)==6 and first['date']=='2025-03-03', 'Terminfolge abweichend')
        self.api('/appointments/' + second['id'] + '/cancel', dict(revision=second['revision'], reason=self.marker))
        replacement = self.api('/appointments', dict(slot, date=second['date'], replacesId=second['id']))
        self.first, self.cancelled, self.replacement = first['id'], second['id'], replacement['id']
        def entry(form, **values):
            return self.api(self.module, dict(formId=form, values=dict(series=self.series_id, **values)))['id']
        for appt in (first, replacement, *appointments[2:]):
            note = entry('session',appointment=appt['id'], appointmentRevision=appt['revision'],
                         date=appt['date'], notes=self.marker, evidence='Bestätigt')
            if appt is first:
                self.note = note
                self.api(self.path+'/amendments', dict(moduleId='physiotherapy',entryId=note,
                         kind='addendum',reason='Prüfung',content=self.marker))
        entry('plan',date=first['date'],exercises=self.marker)
        entry('interim',date='2025-03-24',notes=self.marker)
        report = entry('report',date='2025-04-15',notes=self.marker)
        entry('close',checked=6,kind='Abgeschlossen',report=report)
        self.blocked_user = self.api('/users',dict(name='Sperrprobe',email='sperrprobe@example.invalid',
                                                   roles=['reception'],provision=True))['id']
        # A tiny, synthetic PNG. Check the original bytes as well as file metadata.
        self.png = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c02'
                                 '0000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082')
        incoming = self.api(self.path + '/documents', self.png)
        require(incoming['state'] == 'pending', 'Quarantäne nach Upload fehlt')
        self.api(self.path + '/documents/' + incoming['id'] + '/review',
                 dict(revision=incoming['revision'], decision='release', source='Testgerät', confirmed=True))
        self.expected = self.snapshot()

    def snapshot(self):
        paths = ('/roles', '/tasks', self.path + '/entries', self.path + '/appointments',
                 self.module, self.series_path, self.worklist, self.path+'/amendments?moduleId=physiotherapy', self.path + '/documents', '/patients', self.path)
        state = {path: self.api(path) for path in paths}
        require(len(state['/patients']) == 1 and state[self.path]['address'] == self.marker, 'Stammdaten abweichend')
        require(len(state['/tasks']) == 1 and state['/tasks'][0]['patientId'] == self.pid, 'Abweichende Folgeaufgaben')
        require(state[self.path + '/entries'][0]['content'] == self.marker, 'Akteneintrag abweichend')
        # The cancelled appointment and its replacement share the same slot.
        series = state[self.series_path]
        for rows in (state[self.path + '/appointments'], series['appointments'], state[self.module], series['entries']):
            rows.sort(key=lambda row: row['id'])
        require(series['clinical'] and series['entries'] == state[self.module] and
                series['appointments'] == state[self.path + '/appointments'], 'Serienansicht abweichend')
        slots = {row['id']: row for row in series['appointments']}
        require(len(series['appointments']) == 7 and set(slots) >= {self.first, self.cancelled, self.replacement} and
                all(s['seriesId'] == self.series_id and s['notes'] == self.marker for s in slots.values()),
                'Serientermine abweichend')
        require(slots[self.first]['locked'] and slots[self.first]['status'] == 'completed', 'Terminbestätigung fehlt')
        require(slots[self.cancelled]['cancelledAt'] and slots[self.cancelled]['cancellationReason'] == self.marker and
                slots[self.replacement]['replacesId'] == self.cancelled and slots[self.replacement]['status'] == 'completed',
                'Absage oder Ersatztermin abweichend')
        entries = {row['id']: row['values'] for row in series['entries']}
        require(len(series['entries']) == 11 and entries[self.series_id]['title'] == self.marker, 'Verordnung abweichend')
        note = entries[self.note]
        require(note['series'] == self.series_id and note['appointment'] == self.first and
                note['evidence'] == 'Bestätigt' and note['notes'] == self.marker, 'Sitzungsnachweis abweichend')
        require(state[self.path+'/amendments?moduleId=physiotherapy'][0]['content']==self.marker,'Nachtrag fehlt')
        item, = state[self.worklist]
        require(item['patient']['id'] == self.pid and item['seriesId'] == self.series_id and item['status'] == 'Abgeschlossen'
                and item['units'] == 6 and item['confirmed'] == 6 and item['planned'] == 0
                and item['missing'] == item['extra'] == 0, 'Arbeitsliste abweichend')
        document = state[self.path + '/documents'][0]
        require(document['filename'] == 'Probe.png', 'Dokumentname abweichend')
        require(document['state'] == 'released' and document['source'] == 'Testgerät' and
                document['sha256'] == hashlib.sha256(self.png).hexdigest(), 'Dokumentprüfung abweichend')
        data = self.api(self.path + '/documents/' + document['id'])
        require(data == self.png, 'Dokument abweichend')
        state['filehash'] = hashlib.sha256(data).hexdigest()
        verification = self.api('/audit/check', {})
        require(verification['ok'] and int(verification['checked']) > 0, 'Ereigniskette hat eine Abweichung.')
        print('Integrität der Ereigniskette geprüft.')
        state['user'] = self.user
        return state

    def verify(self):
        # Before logging in again, try the old browser's credentials.
        require(self.api('/me')['user'] is None, 'Alte Sitzung nach Wiederanlauf noch gültig')
        self.login()
        require(self.snapshot() == self.expected, 'Abweichung zwischen Quelle und Wiederaufbau')
        print('Alte Sitzung ungültig. Konto, Rechte, Person, Akte, Originaldatei, Aufgabe und Behandlungsserie '
              'mit Nachweis, Absage, Ersatz und Arbeitsliste stimmen überein.')
