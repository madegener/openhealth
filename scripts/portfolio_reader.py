#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Independent offline receiver for synthetic openhealth-delivery-v1 files.

Python 3.9+, standard library and the OpenSSL command-line tools.
No portal, patient application, module, account or remote service required.
"""
import argparse
import base64
from contextlib import closing
from datetime import date, datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import unicodedata
import uuid


PEOPLE = {
    'maja': {'name': 'Maja Testfall', 'birthDate': '1996-06-05'},
    'namensgleich': {'name': 'Maja Testfall', 'birthDate': '1985-11-25'},
}
KINDS = {'appointment': 'Termin', 'report': 'Bericht', 'plan': 'Übungsplan', 'correction': 'Berichtigung'}
MAX_BYTES = 16 * 1024 * 1024
DB_ID = 0x4F485036


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2, allow_nan=False) + '\n'


def decode(blob):
    def unique(pairs):
        result = dict(pairs)
        require(len(result) == len(pairs), 'Doppelter JSON-Schlüssel.')
        return result

    def reject(_):
        raise ValueError('Ungültiger Zahlenwert.')

    return json.loads(blob.decode('utf-8'), object_pairs_hook=unique, parse_constant=reject)


def identifier(value):
    require(isinstance(value, str), 'Kennung fehlt.')
    parsed = uuid.UUID(value)
    require(str(parsed) == value and (parsed.version in range(1, 9) or parsed.int in (0, 2**128 - 1)),
            'Ungültige Kennung.')
    return value


def text(value, limit=200, multiline=False):
    require(isinstance(value, str) and value.strip() and len(value.encode('utf-16-le')) <= 2 * limit,
            'Ungültiger Text oder Länge.')
    line = re.sub(r'\r?\n', ' ', value) if multiline else value
    require(all(unicodedata.category(c) not in {'Cc', 'Cs', 'Zp', 'Zl'} for c in line) and not
            re.search('[\u202a-\u202e\u2066-\u2069]', line), 'Steuerzeichen im Text.')
    return value


def day(value):
    require(isinstance(value, str) and date.fromisoformat(value).isoformat() == value,
            'Datum im Format JJJJ-MM-TT erwartet.')


def fields(item, path, required, unknown, optional=''):
    require(isinstance(item, dict), path + ' muss ein Objekt sein.')
    keys = set(required.split())
    for key in sorted(set(item) - keys - set(optional.split())):
        unknown.append(f'{path}.{ascii(key)}')
    missing = keys - item.keys()
    require(not missing, path + ' fehlt ' + ', '.join(sorted(missing)))


def binary(value, maximum):
    require(isinstance(value, str) and 0 < len(value) <= maximum, 'Ungültige Base64-Länge.')
    raw = base64.b64decode(value, validate=True)
    require(base64.b64encode(raw).decode() == value, 'Nicht eindeutige Base64-Kodierung.')
    return raw


def openssl(*command, data):
    result = subprocess.run(['openssl', *command], input=data, capture_output=True, timeout=10)
    require(not result.returncode, 'Signatur oder öffentlicher Schlüssel ungültig.')
    return result.stdout


def verify(signed, folder):
    key = binary(signed['key'], 1200)
    data = binary(signed['data'], 135000)
    signature = binary(signed['signature'], 800)
    fingerprint = digest(key)
    pub = folder / fingerprint
    if not pub.exists():
        args = ('rsa', '-pubin', '-inform', 'DER')
        require(openssl(*args, '-pubout', '-outform', 'DER', data=key) == key,
                'RSA-Schlüssel im SPKI-Format erwartet.')
        details = openssl(*args, '-text', '-noout', data=key)
        bits = re.search(rb'\((\d+) bit', details)
        require(bits and 2048 <= int(bits[1]) <= 4096, 'RSA-Schlüssellänge nicht unterstützt.')
        pub.write_bytes(openssl(*args, '-pubout', data=key))
    sigfile = folder / 'signature'
    sigfile.write_bytes(signature)
    openssl('dgst', '-sha256', '-verify', str(pub), '-signature', str(sigfile),
            '-sigopt', 'rsa_padding_mode:pkcs1', data=data)
    return decode(data), fingerprint


def validate(doc, path, unknown):
    fields(doc, path, 'format synthetic id series version kind subject source author title createdAt eventDate body',
           unknown, 'corrects reason')
    require(doc['format'] == 'openhealth-copy-v1' and doc['synthetic'] is True, 'Nur synthetische Kopien v1.')
    identifier(doc['id'])
    identifier(doc['series'])
    require(type(doc['version']) is int and 1 <= doc['version'] <= 99999, 'Fassung ungültig.')
    kind = doc['kind']
    if not isinstance(kind, str) or kind not in KINDS:
        unknown.append(f'{path}.kind = {ascii(kind)}')
    fields(doc['subject'], path + '.subject', 'name birthDate', unknown)
    text(doc['subject']['name'])
    day(doc['subject']['birthDate'])
    for name in ('author', 'source', 'title'):
        text(doc[name])
    text(doc['body'], 16000, multiline=True)
    if 'reason' in doc or doc['version'] > 1 or kind == 'correction':
        text(doc.get('reason'), 1000)
    if kind == 'correction':
        require(identifier(doc.get('corrects')) != doc['id'], 'Berichtigung verweist auf sich selbst.')
    else:
        require('corrects' not in doc, 'Nur eine Berichtigung darf auf ein Original verweisen.')
    if doc['eventDate'] is not None:
        day(doc['eventDate'])
    stamp = doc['createdAt']
    require(isinstance(stamp, str) and
            re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.[0-9]+)?)?Z', stamp), 'UTC-Zeit erwartet.')
    datetime.fromisoformat(stamp[:-1].split('.')[0] + '+00:00')


def read(path):
    require(path.is_file(), 'Reguläre Datei erwartet.')
    with path.open('rb') as stream:
        blob = stream.read(MAX_BYTES + 1)
    require(len(blob) <= MAX_BYTES, 'Lieferung zu groß.')
    delivery = decode(blob)
    unknown, items = [], []
    fields(delivery, 'Lieferung', 'format synthetic id recipient channel documents', unknown)
    require(delivery['format'] == 'openhealth-delivery-v1' and delivery['synthetic'] is True,
            'Nur synthetische Lieferungen v1.')
    identifier(delivery['id'])
    text(delivery['recipient'])
    require(delivery['channel'] in ('file', 'paper'), 'Unbekannter Übermittlungsweg.')
    docs = delivery['documents']
    require(isinstance(docs, list) and 1 <= len(docs) <= 30, '1 bis 30 Unterlagen erwartet.')
    with tempfile.TemporaryDirectory() as folder:
        for i, signed in enumerate(docs):
            path = f'Unterlage {i + 1}'
            fields(signed, path, 'key data signature', unknown)
            doc, fingerprint = verify(signed, Path(folder))
            validate(doc, path, unknown)
            items.append((doc, fingerprint))
    require(not unknown, '\n'.join('Nicht unterstützt · ' + key for key in unknown))
    require(len({doc['id'] for doc, _ in items}) == len(docs), 'Doppelte Unterlage in einer Lieferung.')
    return delivery, items, digest(blob)


def describe(doc):
    print(f"\n{KINDS[doc['kind']]} · {doc['title']} · Fassung {doc['version']} · {doc['id']}")
    print(f"Quelle {doc['source']} · Verfasser {doc['author']} · erstellt {doc['createdAt']}")
    print(f"Reihe {doc['series']} · Datum {doc['eventDate'] or 'ungeklärt'}")
    if 'corrects' in doc:
        print('Berichtigt ' + doc['corrects'])
    if 'reason' in doc:
        print('Grund · ' + doc['reason'])
    for line in doc['body'].splitlines():
        print('│ ' + line)


def preview(delivery, items, review):
    print(f"Testlieferung {delivery['id']} · {delivery['recipient']} · {delivery['channel']}")
    for doc, fingerprint in items:
        describe(doc)
        print('Signatur geprüft · Herkunft separat abgleichen · ' + fingerprint)
        subject = doc['subject']
        print(f"Zuordnung offen · {subject['name']} · {subject['birthDate']}")
        for ref, person in PEOPLE.items():
            if person['name'] == subject['name']:
                print(f"  {ref} · {person['birthDate']} · " +
                      ('persönlich prüfen' if person == subject else 'Geburtsdatum weicht ab'))
        if subject not in PEOPLE.values():
            print('  Keine passende Testperson vorhanden.')
    print('\nSHA-256 der geprüften Datei · ' + review)


def initialize(db, recipient):
    db.execute('PRAGMA trusted_schema = OFF')
    db.execute('BEGIN IMMEDIATE')
    app_id = db.execute('PRAGMA application_id').fetchone()[0]
    if app_id == 0:
        require(not db.execute('SELECT 1 FROM sqlite_master').fetchone(), 'Fremde Datenbank.')
        db.execute(f'PRAGMA application_id = {DB_ID}')
        db.execute('CREATE TABLE practice(recipient TEXT NOT NULL)')
        db.execute('INSERT INTO practice VALUES (?)', (recipient,))
        db.execute('CREATE TABLE issuers(source TEXT PRIMARY KEY, fingerprint TEXT UNIQUE NOT NULL)')
        db.execute('CREATE TABLE series(id TEXT PRIMARY KEY, source TEXT, subject TEXT, kind TEXT)')
        db.execute('''CREATE TABLE copies(id TEXT PRIMARY KEY, source TEXT, series TEXT, version INTEGER,
                     original TEXT, signed TEXT, person TEXT)''')
        db.execute('''CREATE UNIQUE INDEX one_original ON copies(series, version)
                      WHERE original IS NULL''')
        db.execute('CREATE TABLE deliveries(id TEXT PRIMARY KEY, digest TEXT, receipt TEXT)')
    else:
        require(app_id == DB_ID, 'Unbekannter Praxisbestand.')
        require(db.execute('SELECT recipient FROM practice').fetchone() == (recipient,),
                'Empfänger gehört zu einer anderen Praxis.')


def register(db, doc, fingerprint, signed):
    # Pin a source after the first explicit, independent trust decision.
    db.execute('INSERT OR IGNORE INTO issuers VALUES (?, ?)', (doc['source'], fingerprint))
    require(db.execute('SELECT fingerprint FROM issuers WHERE source=?', (doc['source'],)).fetchone()
            == (fingerprint,), 'Zuordnung von Quelle und Schlüssel hat sich geändert.')
    raw = encode(signed)
    row = db.execute('SELECT signed FROM copies WHERE id=?', (doc['id'],)).fetchone()
    if row:
        require(row[0] == raw, 'Abweichender Inhalt mit bereits bekannter Kennung.')
        return
    if 'corrects' not in doc:
        # A correction without an original cannot define the owner of the series.
        binding = (doc['source'], encode(doc['subject']), doc['kind'])
        db.execute('INSERT OR IGNORE INTO series VALUES (?, ?, ?, ?)', (doc['series'], *binding))
        require(db.execute('SELECT source, subject, kind FROM series WHERE id=?', (doc['series'],)).fetchone()
                == binding, 'Reihe bereits für andere Quelle, Person oder Art verwendet.')
        require(not db.execute('SELECT 1 FROM copies WHERE series=? AND version=? AND original IS NULL',
                               (doc['series'], doc['version'])).fetchone(), 'Fassung bereits anders belegt.')
    db.execute('INSERT INTO copies VALUES (?, ?, ?, ?, ?, ?, NULL)',
               (doc['id'], doc['source'], doc['series'], doc['version'], doc.get('corrects'), raw))


def original_matches(db, doc, person):
    return db.execute('''SELECT 1 FROM copies WHERE id=? AND source=? AND series=? AND version=?
                         AND original IS NULL AND person=?''',
                      (doc['corrects'], doc['source'], doc['series'], doc['version'], person)).fetchone()


def decide(db, items, person, selected):
    # All originals go first, regardless of the ordering in the delivery.
    for doc, _ in sorted(items, key=lambda pair: pair[0]['kind'] == 'correction'):
        if doc['id'] not in selected:
            continue
        if 'corrects' in doc and not original_matches(db, doc, person):
            continue
        db.execute('UPDATE copies SET person=? WHERE id=? AND person IS NULL', (person, doc['id']))
    statuses = []
    for doc, _ in items:
        assigned, = db.execute('SELECT person FROM copies WHERE id=?', (doc['id'],)).fetchone()
        if assigned:
            note = 'Berichtigung zugeordnet.' if 'corrects' in doc else 'Übernommen.'
        elif doc['subject'] not in PEOPLE.values():
            note = 'Persönliche Zuordnung ungeklärt.'
        elif 'corrects' in doc and not any(original_matches(db, doc, p)
                                          for p in PEOPLE if PEOPLE[p] == doc['subject']):
            note = 'Passendes übernommenes Original fehlt. Zuordnung offen.'
        else:
            note = 'Eingegangen. Prüfung offen.'
        statuses.append({'id': doc['id'], 'status': 'accepted' if assigned else 'pending', 'note': note})
    return statuses


def receipt_for(db, delivery, items, args):
    digest_id = digest(encode(delivery).encode())
    prior = db.execute('SELECT digest, receipt FROM deliveries WHERE id=?', (delivery['id'],)).fetchone()
    require(not prior or prior[0] == digest_id, 'Zustellungskennung bereits anders belegt.')
    if items:
        for (doc, fingerprint), signed in zip(items, delivery['documents']):
            register(db, doc, fingerprint, signed)
        statuses = decide(db, items, args.person, args.accept)
    else:
        statuses = [{'id': ref, 'status': 'pending', 'note': 'Auf Papier eingegangen. Prüfung offen.'}
                    for ref in args.document]
    old = json.loads(prior[1]) if prior else None
    if old and statuses == old['documents']:
        return old
    receipt = {
        'format': 'openhealth-receipt-v1', 'synthetic': True, 'deliveryId': delivery['id'],
        'recipient': args.recipient, 'channel': delivery['channel'], 'documents': statuses,
        'issuedAt': datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z'),
        'revision': old['revision'] + 1 if old else 1,
    }
    db.execute('INSERT OR REPLACE INTO deliveries VALUES (?, ?, ?)', (delivery['id'], digest_id, encode(receipt)))
    return receipt


def write(path, content):
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        staged = Path(folder) / 'neu'
        staged.write_text(content, encoding='utf-8')
        os.link(staged, path)


def receive(args):
    text(args.recipient)
    if args.command == 'paper':
        require(1 <= len(args.document) <= 30 and len(set(args.document)) == len(args.document),
                '1 bis 30 unterschiedliche Kennungen erwartet.')
        delivery = {'channel': 'paper', 'id': args.delivery, 'recipient': args.recipient, 'printed': args.document}
        items = []
    else:
        delivery, items, review = read(args.file)
        require(review == args.review, 'Datei seit der Vorschau geändert. Erneut prüfen.')
        require(delivery['recipient'] == args.recipient, 'Falscher Empfänger.')
        require(all(fp in args.trust for _, fp in items), 'Fingerabdruck der Quelle nicht bestätigt.')
        require(not args.accept or args.person, 'Persönlichen Abgleich bestätigen.')
        require(set(args.accept) <= {d['id'] for d, _ in items}, 'Unbekannte Auswahl.')
        require(all(d['subject'] == items[0][0]['subject'] for d, _ in items), 'Verschiedene Personen.')
        if args.person:
            require(PEOPLE[args.person] == items[0][0]['subject'], 'Persönliche Zuordnung stimmt nicht überein.')
    require(args.paper_confirmed == (delivery['channel'] == 'paper'), 'Papierweg gesondert bestätigen.')
    outputs = [args.receipt] + ([args.confirmation] if args.command == 'paper' else [])
    for path in outputs:
        require(path.parent.is_dir() and not path.exists() and not path.is_symlink(),
                'Freien Dateinamen für jeden Beleg wählen.')
    require(len({path.resolve() for path in [*outputs, args.state]}) == len(outputs) + 1,
            'Dateipfade müssen verschieden sein.')
    require(not args.state.is_symlink(), 'Eigene lokale Praxisdatei angeben.')
    with closing(sqlite3.connect(args.state)) as db, db:
        initialize(db, args.recipient)
        receipt = receipt_for(db, delivery, items, args)
    # If writing fails after commit, a retry returns the saved receipt.
    write(args.receipt, encode(receipt))
    if args.command == 'paper':
        lines = ['Empfang auf Papier · Testfall', '', args.recipient, 'Übergabe ' + args.delivery,
                 'Ausgestellt ' + receipt['issuedAt'], '', 'Eingegangene Unterlagen zur Prüfung',
                 *['- ' + ref for ref in args.document], '', 'Die fachliche Übernahme bleibt offen.',
                 '', 'Datum und Unterschrift ________________________________', '']
        write(args.confirmation, '\n'.join(lines))
    print(f"Empfangsbeleg · Stand {receipt['revision']} · {len(receipt['documents'])} eingegangen")
    for item in receipt['documents']:
        print(item['id'], item['note'])


def show(args):
    docs = []
    uri = args.state.resolve().as_uri() + '?mode=ro'
    with closing(sqlite3.connect(uri, uri=True)) as db, tempfile.TemporaryDirectory() as folder:
        db.execute('PRAGMA trusted_schema = OFF')
        require(db.execute('PRAGMA application_id').fetchone()[0] == DB_ID, 'Unbekannter Praxisbestand.')
        for ref, content in db.execute('SELECT id, signed FROM copies WHERE person=? ORDER BY rowid',
                                       (args.person,)):
            signed = decode(content.encode())
            unknown = []
            fields(signed, ref, 'key data signature', unknown)
            doc, fingerprint = verify(signed, Path(folder))
            validate(doc, ref, unknown)
            require(not unknown and doc['id'] == ref and doc['subject'] == PEOPLE[args.person] and
                    db.execute('SELECT fingerprint FROM issuers WHERE source=?', (doc['source'],)).fetchone()
                    == (fingerprint,), 'Gespeicherte Zuordnung stimmt nicht mehr.')
            docs.append(doc)
    person = PEOPLE[args.person]
    originals = [doc for doc in docs if 'corrects' not in doc]
    corrections = len(docs) - len(originals)
    print(f"{person['name']} · {person['birthDate']} · {len(originals)} "
          f"{'Unterlage' if len(originals) == 1 else 'Unterlagen'} · {corrections} "
          f"{'Berichtigung' if corrections == 1 else 'Berichtigungen'}")
    for original in originals:
        describe(original)
        for correction in docs:
            if correction.get('corrects') == original['id']:
                describe(correction)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Offline-Empfang · ausschließlich synthetische Testunterlagen')
    commands = parser.add_subparsers(dest='command', required=True)
    preview_cmd = commands.add_parser('preview', help='Inhalt, Zuordnung und Fingerabdrücke prüfen')
    preview_cmd.add_argument('file', type=Path)
    receive_cmd = commands.add_parser('receive', help='Eingang bestätigen, einzeln übernehmen')
    receive_cmd.add_argument('file', type=Path)
    receive_cmd.add_argument('--review', required=True, help='SHA-256 der geprüften Datei')
    receive_cmd.add_argument('--trust', action='append', required=True, help='Extern bestätigter Fingerabdruck')
    receive_cmd.add_argument('--person', choices=PEOPLE, help='Persönlich abgeglichene Testperson')
    receive_cmd.add_argument('--accept', type=identifier, action='append', default=[], help='Geprüfte Unterlage')
    paper = commands.add_parser('paper', help='Nur Papierempfang bestätigen, ohne digitale Lieferung')
    paper.add_argument('--delivery', type=identifier, required=True)
    paper.add_argument('--document', type=identifier, action='append', required=True)
    paper.add_argument('--confirmation', type=Path, required=True)
    for cmd in (receive_cmd, paper):
        cmd.add_argument('--recipient', required=True)
        cmd.add_argument('--paper-confirmed', action='store_true')
        cmd.add_argument('--receipt', type=Path, required=True)
    display = commands.add_parser('show', help='Übernommene Unterlagen mit Berichtigungen lesen')
    display.add_argument('--person', choices=PEOPLE, required=True)
    for cmd in (receive_cmd, paper, display):
        cmd.add_argument('--state', type=Path, required=True)
    args = parser.parse_args(argv)
    if args.command == 'preview':
        preview(*read(args.file))
    elif args.command == 'show':
        show(args)
    else:
        receive(args)


if __name__ == '__main__':
    os.umask(0o077)
    try:
        main()
    except (OSError, sqlite3.Error, ValueError, RecursionError, subprocess.SubprocessError) as error:
        print('Prüfung abgebrochen ·', error, file=sys.stderr)
        sys.exit(1)
