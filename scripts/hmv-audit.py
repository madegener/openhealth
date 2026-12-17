"""Check the inventory against the local KBV catalogue and optional node:test results."""
import argparse
import hashlib
import os
from pathlib import Path
import re
from pypdf import PdfReader

parser = argparse.ArgumentParser()
parser.add_argument('--results', type=Path, help='Log von npm run test:hmv:catalog (spec oder TAP)')
args = parser.parse_args()
source = Path(os.getenv('HMV_DATA_DIR') or 'tmp/hmv') / 'EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf'
pins = {name: sha for sha, name in (line.split() for line in Path('docs/heilmittelverordnung.sha256').read_text().splitlines())}
if hashlib.sha256(source.read_bytes()).hexdigest() != pins[source.name]:
    raise SystemExit('Abweichender Anforderungskatalog. Vor Verwendung fachlich prüfen.')

# The sample IDs on page 4 are not mandatory requirements.
headings = []
for number, page in enumerate(PdfReader(source).pages[4:], 5):
    for identifier in re.findall(r'(?m)^\s*(P[123]-\d\d)\s+', page.extract_text()):
        headings.append((identifier, number))
ids = [identifier for identifier, _ in headings]
if len(ids) != 39 or len(set(ids)) != 39:
    raise SystemExit(f'Unerwartete Funktionsliste im PDF: {headings}')

for path in ['docs/heilmittelverordnung-pruefmatrix.md', 'docs/heilmittelverordnung-abnahme.md']:
    rows = re.findall(r'(?m)^\| (P[123]-\d\d) \| (\d+)', Path(path).read_text())
    if [(identifier, int(page)) for identifier, page in rows] != headings:
        raise SystemExit(f'{path} stimmt nicht mit Reihenfolge und Anfangsseiten im PDF überein.')
tests = Path('server/modules/hmv-catalog.test.ts').read_text()
if re.findall(r"(?m)^\s*test\('(P[123]-\d\d) ·", tests) != ids:
    raise SystemExit('Testliste unvollständig, doppelt oder in anderer Reihenfolge.')

if args.results:
    log = re.sub(r'\x1b\[[\d;]*m', '', args.results.read_text())
    passed = re.findall(r'(?m)^(?:✔|ok \d+)\s+(P[123]-\d\d) ·', log)
    summary = dict(re.findall(r'(?m)^[ℹ#] (tests|pass|fail|cancelled|skipped|todo) (\d+)', log))
    if (sorted(passed) != sorted(ids) or summary.get('pass') != '40' or summary.get('tests') != '40'
            or any(summary.get(name) != '0' for name in ['fail', 'cancelled', 'skipped', 'todo'])
            or not re.search(r'(?m)^(?:✔|ok \d+)\s+Januarprofil ·', log)):
        raise SystemExit('Ergebnis fehlt oder enthält keine vollständige erfolgreiche Katalogprüfung.')
for identifier, page in headings:
    print(identifier, '· S.', page, '·', 'Test bestanden' if args.results else 'Test zugeordnet')
print('39 eindeutige Pflichtfunktionen. Der Abgleich ersetzt keine fachliche Abnahme.')
