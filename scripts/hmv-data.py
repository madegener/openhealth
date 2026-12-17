"""Build the isolated KBV test catalogue from pinned, locally licensed source files."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import io
import re
from decimal import Decimal
from datetime import date
import hmv_xml
from hmv_xml import parse, val
from zipfile import ZipFile

parser = argparse.ArgumentParser()
parser.add_argument('--source', type=Path, default=Path('tmp/hmv/sources'))
parser.add_argument('--out', type=Path, default=Path('tmp/hmv'))
parser.add_argument('--compare', type=date.fromisoformat, help='Regulären Stand separat prüfen, keine Aktivierung')
parser.add_argument('--offline', action='store_true')
args = parser.parse_args()
args.source.mkdir(parents=True, exist_ok=True)
args.out.mkdir(parents=True, exist_ok=True)
links = {
    "heilmittel-2025.pdf": "https://www.g-ba.de/downloads/62-492-3865/HeilM-RL_2025-05-15_iK-2025-08-05.pdf",
    "heilmittel-2027.pdf": "https://www.g-ba.de/downloads/62-492-4270/HeilM-RL_2026-08-20_iK-2027-01-01.pdf",
    "diagnosen.pdf": "https://www.kbv.de/documents/praxis/verordnungen/heilmittel/heilmittel-diagnoseliste.pdf"
}
hashes = dict(zip(links, ['6e65437019c17eae23b0a2e80c85e68d46698013a0bfa7167d7ec4d8f933d204',
                          'b0caca281aeedcda8601d83da5a9f429e6a57ab8cc903e4267fa5969a358581f',
                          '42019af65109589a80b749a5582ecf183a7439932d0904651f676f1b9a76efc3']))
for line in Path('docs/heilmittelverordnung.sha256').read_text().splitlines():
    sha, name = line.split()
    hashes[name] = sha
    links[name] = ('https://update.kbv.de/ita-update/Abrechnung/Pruefverfahren/' if name.endswith('.zip')
                   else 'https://update.kbv.de/ita-update/Verordnungen/Heilmittel/') + name

links.update({
    'rahmen.pdf': 'https://www.kbv.de/documents/infothek/rechtsquellen/weitere-vertraege/praxen/verordnungen/rahmenvorgaben-wirtschaftlichkeitspruefungen.pdf',
    '74E16101.sdkt.prf.zip': 'https://update.kbv.de/ita-update/Abrechnung/Pruefverfahren/74E16101.sdkt.prf.zip'
})
hashes.update({'rahmen.pdf': 'c0e74b6b4f52cb78a7d0a476a013bb594545c8fe8ea47912f4411b8ca831d314',
               '74E16101.sdkt.prf.zip': '64d631dac8d8caec725ede2a6b3526f7f3cbf157aa0416e3331b62cade62ad1b'})

if args.compare:
    # Never execute the installer. Read only the pinned archive members.
    price_name = '01-01-27.zip' if args.compare >= date(2027, 1, 1) else '01-07-26~1.zip'
    links = {
        'kbv.jar': 'https://update.kbv.de/ita-update/Stammdateien/KBV_Stammdateien/kbv_stammdateien.2027.1.4.jar',
        'blank.zip': 'https://www.gkv-datenaustausch.de/media/dokumente/leistungserbringer_1/aerzte/technische_anlagen___aktuell/SDHMBV_1.0_GKV-SV_tf2026q1_nr1.zip',
        price_name: 'https://www.gkv-heilmittel.de/media/dokumente/heilmittelpreisstammdatei/Hoechstpreise-Alle-Heilmittelbereiche-Stand_' + price_name
    }
    hashes = {'kbv.jar': 'aba0174a45f97800a0d2d585d831bff52f06301a596ed714901a8ca959ddc33c',
              'blank.zip': '3be77a8f5ddc1f56c5af1d067442872eb3ee95d98a18a89fbca4bab212ce8ddf',
              '01-01-27.zip': '3fdad4e36dc2c5b391a9fcc1b557817e2305b9d9935d3d3516bd83511bc40f5a',
              '01-07-26~1.zip': '1b75df9e92d683754991fce1eaa9510b1add1755c97da0f688e903ce3e1d3b5c'}
    hashes = {k: hashes[k] for k in links}
for name, url in links.items():
    path = args.source / name
    if not path.exists() and not args.offline:
        subprocess.run(['curl', '--fail', '--location', '--retry', '2', url, '-o', str(path)], check=True)
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != hashes[name]:
        raise SystemExit(f'{path} fehlt oder weicht von der freigegebenen Prüffassung ab.')
    if name.endswith('.pdf') and path.resolve() != (args.out / name).resolve():
        (args.out / name).write_bytes(path.read_bytes())


versions = {}
archives = {}
if args.compare:
    with ZipFile(args.source / 'kbv.jar') as installer:
        pack = installer.read('resources/packs/pack-KBV-Stammdateien')
    for match in re.finditer(rb'PK\x03\x04', pack):
        offset = match.start()
        member = pack[offset + 30:offset + 120]
        for kind, prefix in [('sdkt', b'kts_1.05_'), ('sdhm', b'sdhm_2.10_'), ('sdhma', b'sdhma_1.30_'), ('sdicd', b'icd_2.4_')]:
            if member.startswith(prefix):
                end = pack.index(b'PK\x05\x06', offset) + 22
                archives[kind] = io.BytesIO(pack[offset:end])
    archives['sdhmbv'] = args.source / 'blank.zip'
    del pack


def load(kind):
    source = archives[kind] if args.compare else args.source / next(n for n in hashes if n.endswith('.' + kind + '.prf.zip'))
    with ZipFile(source) as archive:
        root = parse(archive.read(next(n for n in archive.namelist() if n.lower().endswith(('.xml', '.sdkt.prf')))))
    versions[kind.upper()] = (val(root, 'header/interface/version') + ' · ' +
                              val(root, 'header/service_tmr') + ' · ' + val(root, 'header/origination_dttm'))
    if args.compare:
        begin, end = val(root, 'header/service_tmr').split('..')
        if not begin <= str(args.compare) <= (end or '9999-12-31'):
            raise SystemExit(f'{kind} am {args.compare} nicht gültig. Stand {begin} bis {end or "offen"}. Kein Ersatz durch Prüfdaten.')
    return root


carriers = hmv_xml.carrier_index(load("sdkt"))
groups = hmv_xml.groups(load("sdhm"))
blank = hmv_xml.blank(load("sdhmbv"))
needs = hmv_xml.needs(load("sdhma"))
icd = hmv_xml.icd(load("sdicd"))
if args.compare:
    with ZipFile(args.source / price_name) as archive:
        price_xml = parse(archive.read(next(n for n in archive.namelist() if n.endswith('.xml'))))
    rates = {}
    for entry in price_xml.findall('HMP'):
        pos = entry.findtext('HMP4')
        start = entry.findtext('Gueltig_ab')
        end = entry.findtext('Gueltig_bis') or '9999-12-31'
        if start <= str(args.compare) <= end and (pos not in rates or rates[pos][0] < start):
            rates[pos] = (start, int(Decimal(entry.findtext('Hoechstpreis')) * 100))
    prices = {pos: price for pos, (_, price) in rates.items()}
    versions['HMP'] = price_name
    if any(p not in prices for g in groups for kind in ('primary', 'extra', 'combo') for m in g[kind] for p in m['positions']):
        raise SystemExit('Preisposition fehlt.')
    report = dict(profile='GKV-Test Januar 2027', date=str(args.compare), hashes=hashes, versions=versions,
                  carriers=carriers, validFrom='2027-01-01', validUntil='2027-01-31',
                  priceSource='GKV-Spitzenverband · 01.01.2027',
                  groups=groups, needs=needs, blank=blank, icd=icd, prices=prices)
    if len(groups) < 40 or len(icd) < 10000 or not needs or not blank or not prices:
        raise SystemExit('Unvollständiger Vergleichsbestand.')
    if str(args.compare) != '2027-01-01':
        raise SystemExit('Dieser Import unterstützt den Stand 01.01.2027.')
    output = args.out / ('vergleich-' + str(args.compare) + '.json')
    output.write_text(json.dumps(report, ensure_ascii=False), encoding='utf-8')
    print(output, len(groups), 'Gruppen,', len(icd), 'ICD-Codes,', len(prices), 'Positionen')
    raise SystemExit(0)

cards = []
with ZipFile(args.source / 'VSD_5.2.0_Testfaelle_V2.3.zip') as archive:
    for folder in ['XML_22', 'XML_05']:
        card = {e.tag: e.text for name in archive.namelist() if name.startswith(folder + '/') and name.endswith('.xml')
                for e in parse(archive.read(name)).iter() if not len(e) and e.text}
        date = card['Geburtsdatum']
        for name in archive.namelist():
            if name.startswith(folder + '/') and name.endswith('.xml'):
                doc = parse(archive.read(name))
                for kind, prefix in [('PostfachAdresse', 'Postfach'), ('StrassenAdresse', '')]:
                    for e in doc.findall('.//' + kind + '//*'):
                        if not len(e) and e.text and e.tag != 'Postfach':
                            card[prefix + e.tag] = e.text
        cards.append(dict(card, birth=date[:4] + '-' + date[4:6] + '-' + date[6:]))
prices = dict(X1302=606, A5003=5555, X0501=2121, X0507=3939, X0902=2424, X0710=3333, X0708=4141,
              X0106=1515, X4102=3939, X4205=3030, X1201=2525, X8002=2020, X2001=5050, X3102=3737,
              X3103=5555, X4301=505, X1530=909, X1531=1010, X1501=1111)
if len(groups) != 40 or len(icd) < 10000 or not needs or not blank or not all(g['primary'] for g in groups):
    raise SystemExit('Prüfstammdaten unvollständig.')
data = dict(profile='KBV-Prüfpaket 2.5', carriers=carriers, priceSource='KBV-Prüfpaket 2.5 · 14.10.2026', versions=versions, hashes=hashes, groups=groups,
            needs=needs, blank=blank, icd=icd, cards=cards, prices=prices)
payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
temp = args.out / 'catalog.tmp'
temp.write_bytes(payload)
temp.replace(args.out / 'catalog.json')
print(len(icd), 'ICD-Codes,', len(groups), 'Gruppen. SHA256', hashlib.sha256(payload).hexdigest())
# Use the existing synthetic import preview. Never inject patients into a live database.
patients = [dict(kind='patient', key='VSD' + str(i+1), firstName=c['Vorname'], lastName=c['Nachname'],
                 birthDate=c['birth'], insurance=c['Name']) for i, c in enumerate(cards)]
(args.out / 'testpersonen.json').write_text(json.dumps({
    'format': 'openhealth-lab/1', 'source': 'HMV-Pruefpraxis', 'synthetic': True, 'records': patients
}, ensure_ascii=False, indent=2), encoding='utf-8')
