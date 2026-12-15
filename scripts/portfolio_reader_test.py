# SPDX-License-Identifier: AGPL-3.0-only
"""Black-box checks with ephemeral signers and no OpenHealth components."""
import base64
import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
import uuid


READER = Path(__file__).with_name('portfolio_reader.py')
SUBJECT = dict(name='Maja Testfall', birthDate='1996-06-05')
RECIPIENT = 'Praxis West'


def new_id():
    return str(uuid.uuid4())


def openssl(*command, data=b''):
    return subprocess.run(['openssl', *command], input=data, capture_output=True, check=True).stdout


def b64(data):
    return base64.b64encode(data).decode('ascii')


def copy(kind='report', **changes):
    document = dict(format='openhealth-copy-v1', synthetic=True, id=new_id(), series=new_id(),
                    version=1, kind=kind, subject=SUBJECT, source='Praxis Nord', author='Testteam',
                    title='Unterlage.txt', createdAt='2026-12-15T11:00:00.000Z', eventDate=None,
                    body='Eine Zeile\nZweite Zeile')
    return {**document, **changes}


class PortfolioReaderTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        private = tempfile.TemporaryDirectory()
        cls.addClassCleanup(private.cleanup)
        cls.first = Path(private.name) / 'one.pem'
        cls.second = Path(private.name) / 'two.pem'
        cls.weak = Path(private.name) / 'weak.pem'
        cls.keys = {}
        for key in [cls.first, cls.second, cls.weak]:
            openssl('genrsa', '-out', key, '1024' if key == cls.weak else '2048')
            cls.keys[key] = openssl('rsa', '-in', key, '-pubout', '-outform', 'DER')
        cls.trust = hashlib.sha256(cls.keys[cls.first]).hexdigest()

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.file = self.root / 'eingang.json'
        self.state = self.root / 'praxis.db'
        self.report = copy()
        self.plan = copy('plan', version=2, reason='Plan angepasst.')
        self.correction = copy('correction', corrects=self.report['id'], series=self.report['series'],
                               reason='Datum abgeglichen.', eventDate='2026-12-10', body='Datum berichtigt')

    def sign(self, document, key=None):
        key = key or self.first
        data = json.dumps(document, ensure_ascii=False).encode()
        signature = openssl('dgst', '-sha256', '-sign', key, data=data)
        return dict(key=b64(self.keys[key]), data=b64(data), signature=b64(signature))

    def delivery(self, *documents, **changes):
        return dict(dict(format='openhealth-delivery-v1', synthetic=True, id=new_id(), recipient=RECIPIENT,
                         channel='file', documents=[self.sign(doc) for doc in documents]), **changes)

    def save(self, data):
        self.file.write_text(json.dumps(data), encoding='utf-8')
        return hashlib.sha256(self.file.read_bytes()).hexdigest()

    def cli(self, *args, error=False):
        result = subprocess.run([sys.executable, '-B', READER, *args], capture_output=True, text=True)
        self.assertEqual(result.returncode, 1 if error else 0, (result.stderr, result.stdout))
        self.assertNotIn('Traceback', result.stderr)
        return result.stderr if error else result.stdout

    def receive(self, data, *selected, person='maja', trust=None, recipient=RECIPIENT,
                review=None, error=False, extra=()):
        args = ['receive', self.file, '--review', review or self.save(data), '--trust', trust or self.trust,
                '--state', self.state, '--recipient', recipient, *extra]
        if person:
            args.extend(['--person', person])
        for doc in selected:
            args.extend(['--accept', doc['id']])
        output = self.root / (new_id() + '.json')
        answer = self.cli(*args, '--receipt', output, error=error)
        if error:
            self.assertFalse(output.exists())
            return answer
        self.assertEqual(output.stat().st_mode & 0o077, 0)
        return json.loads(output.read_text(encoding='utf-8'))

    def show(self, ref='maja'):
        return self.cli('show', '--person', ref, '--state', self.state)

    def test_move_review_acknowledge_and_replay(self):
        delivery = self.delivery(self.report, self.plan)
        digest = self.save(delivery)
        preview = self.cli('preview', self.file)
        for marker in ('Zuordnung offen', '1985-11-25', '1996-06-05', self.trust, digest,
                       'Datum ungeklärt', 'Plan angepasst.', 'Zweite Zeile'):
            self.assertIn(marker, preview)
        self.assertFalse(self.state.exists())
        self.receive(delivery, self.report, person='namensgleich', error=True)
        self.receive(delivery, self.report, person=None, error=True)
        self.receive(delivery, copy(), error=True)
        self.assertFalse(self.state.exists())
        pending = self.receive(delivery, person=None)
        self.assertEqual([x['status'] for x in pending['documents']], ['pending', 'pending'])
        self.assertIn('0 Unterlagen', self.show())
        partial = self.receive(delivery, self.report)
        self.assertEqual([x['status'] for x in partial['documents']], ['accepted', 'pending'])
        self.assertNotIn('Testfall', str(partial))
        self.assertEqual(partial['revision'], 2)
        self.assertEqual(self.receive(delivery, self.report), partial)
        follow = self.delivery(self.correction)
        receipt = self.receive(follow, self.correction)
        self.assertEqual(receipt['documents'][0]['status'], 'accepted')
        self.assertEqual(self.receive(follow, self.correction), receipt)
        final = self.receive(delivery, self.plan)
        self.assertEqual([x['status'] for x in final['documents']], ['accepted', 'accepted'])
        self.assertEqual(final['revision'], 3)
        self.assertEqual(self.receive(delivery, person=None), final)
        self.receive(self.delivery(self.report, self.plan, self.correction), self.report)
        history = self.show()
        self.assertIn('2 Unterlagen · 1 Berichtigung', history)
        self.assertIn('Datum berichtigt', history)
        self.assertIn('0 Unterlagen', self.show('namensgleich'))
        self.assertEqual(self.state.stat().st_mode & 0o077, 0)

    def test_correction_waits_for_matching_accepted_original_and_review(self):
        update = self.delivery(self.correction)
        missing = self.receive(update, self.correction)
        self.assertEqual(missing['documents'][0]['status'], 'pending')
        self.assertIn('Original fehlt', str(missing))
        self.receive(self.delivery(self.report), self.report)
        self.assertNotIn('Datum berichtigt', self.show())
        self.assertEqual(self.receive(update, self.correction)['documents'][0]['status'], 'accepted')
        wrong = dict(self.correction, id=new_id(), series=new_id())
        self.assertEqual(self.receive(self.delivery(wrong), wrong)['documents'][0]['status'], 'pending')
        self.assertIn('1 Unterlage · 1 Berichtigung', self.show())

    def test_reversed_order_and_unresolved_person(self):
        reverse = self.delivery(self.correction, self.report)
        ready = self.receive(reverse, self.report, self.correction)
        self.assertEqual([x['status'] for x in ready['documents']], ['accepted', 'accepted'])
        unknown = copy(subject=dict(SUBJECT, birthDate='1970-01-01'))
        unknown_delivery = self.delivery(unknown)
        self.receive(unknown_delivery, unknown, error=True)
        self.assertIn('Zuordnung ungeklärt', str(self.receive(unknown_delivery, person=None)))
        self.receive(self.delivery(self.plan, unknown), self.plan, error=True)
        self.assertIn('1 Unterlage · 1 Berichtigung', self.show())

    def test_unknown_fields_listed_separately_and_malformed_rejected(self):
        unsupported = self.delivery(copy(fremd=True), copy('unknown', subject=dict(SUBJECT, extra=2)), neu=1)
        unsupported['documents'][0]['unexpected'] = True
        self.save(unsupported)
        message = self.cli('preview', self.file, error=True)
        for key in ('fremd', 'extra', 'neu', 'unexpected', 'unknown'):
            self.assertIn(key, message)
        self.receive(unsupported, error=True)
        self.file.write_bytes(b'{"a":1,"a":2}')
        self.assertIn('Doppelter', self.cli('preview', self.file, error=True))
        for invalid in [self.delivery(copy(body='Text\rÜberschrieben')), self.delivery(copy(version=True)),
                        self.delivery(copy(eventDate='2025-02-29')), self.delivery(copy(version=2)),
                        self.delivery(self.report, self.report), self.delivery(copy(synthetic=False)),
                        self.delivery(copy('correction', reason='Datum.')), self.delivery()]:
            self.receive(invalid, error=True)
        self.assertFalse(self.state.exists())

    def test_review_destination_signature_and_pin(self):
        delivery = self.delivery(self.report)
        self.save(delivery)
        self.receive(delivery, review='0' * 64, error=True)
        self.receive(delivery, recipient='Praxis Ost', error=True)
        self.receive(delivery, trust='0' * 64, error=True)
        self.receive(self.delivery(documents=[self.sign(self.report, self.weak)]), error=True)
        changed = dict(delivery['documents'][0], data=self.sign(self.plan)['data'])
        self.receive(self.delivery(documents=[changed]), error=True)
        self.assertFalse(self.state.exists())
        self.receive(delivery, self.report)
        replacement = self.delivery(documents=[self.sign(self.plan, self.second)])
        self.receive(replacement, self.plan, trust=hashlib.sha256(self.keys[self.second]).hexdigest(), error=True)
        self.receive(self.delivery(self.plan, id=delivery['id']), self.plan, error=True)
        self.receive(self.delivery(dict(self.report, body='Anderer Inhalt')), self.report, error=True)
        self.receive(self.delivery(dict(self.report, id=new_id())), error=True)
        self.assertIn('1 Unterlage · 0 Berichtigungen', self.show())

    def test_series_binding_and_reverification_on_open(self):
        self.receive(self.delivery(self.report), self.report)
        changes = dict(self.plan, series=self.report['series'])
        self.receive(self.delivery(changes), changes, error=True)
        second = copy(source='Andere Praxis')
        self.receive(self.delivery(second), second, error=True)
        with sqlite3.connect(self.state) as db:
            altered = self.sign(self.report)
            altered['data'] = self.sign(self.plan)['data']
            db.execute('UPDATE copies SET signed=?', (json.dumps(altered),))
        db.close()
        self.assertIn('Signatur', self.cli('show', '--person', 'maja', '--state', self.state, error=True))

    def test_paper_is_separate_and_never_automatically_accepted(self):
        message = self.delivery(self.report)
        digital = self.receive(message, self.report)
        paper_id = new_id()
        args = ['paper', '--state', self.state, '--recipient', RECIPIENT, '--document', self.report['id'],
                '--receipt', self.root/'paper.json', '--confirmation', self.root/'paper.txt']
        self.cli(*args, '--delivery', paper_id, error=True)
        self.cli(*args, '--delivery', digital['deliveryId'], '--paper-confirmed', error=True)
        self.cli(*args, '--delivery', paper_id, '--paper-confirmed')
        paper = json.loads((self.root/'paper.json').read_text(encoding='utf-8'))
        self.assertEqual(paper['channel'], 'paper')
        self.assertEqual(paper['documents'][0]['status'], 'pending')
        self.assertIn('Unterschrift', (self.root/'paper.txt').read_text(encoding='utf-8'))
        self.assertIn('1 Unterlage', self.show())
        printed = self.delivery(self.report, channel='paper')
        self.receive(printed, self.report, error=True)
        self.assertEqual(self.receive(printed, extra=['--paper-confirmed'])['channel'], 'paper')


if __name__ == '__main__':
    unittest.main()
