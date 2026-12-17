"""Scheduled HMV master data import. Only public HTTPS resources, no patient input."""
import argparse
import fcntl
import hashlib
import io
import json
import os
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
from zipfile import ZipFile

import hmv_xml as xml

KBV = 'https://update.kbv.de/ita-update/Stammdateien/KBV_Stammdateien/'
BLANK = 'https://www.gkv-datenaustausch.de/leistungserbringer/aerzte/aerzte.jsp'
PRICES = 'https://www.gkv-heilmittel.de/fuer_heilmittelerbringer/heilmittelpreise/heilmittelpreise.jsp'
PATTERNS = {
    KBV: r'/ita-update/Stammdateien/KBV_Stammdateien/kbv_stammdateien\.(20\d\d)\.([1-4])\.(\d+)\.jar',
    BLANK: r'/media/dokumente/leistungserbringer_1/aerzte/technische_anlagen___aktuell/SDHMBV_[\d.]+_GKV-SV_tf(20\d\d)q([1-4])_nr(\d+)\.zip',
    PRICES: r'/media/dokumente/heilmittelpreisstammdatei/Hoechstpreise-Alle-Heilmittelbereiche-Stand_(\d\d)-(\d\d)-(\d\d)(?:~(\d+))?\.zip',
}
INTERFACES = {'SDKT': ('KTS', '1.05'), 'SDHM': ('SDHM', '2.10'), 'SDHMA': ('SDHMA', '1.30'),
              'SDICD': ('ICD', '2.4'), 'SDHMBV': ('SDHMBV', '1.0')}
PINNED = {
    'kbv_stammdateien.2027.1.4.jar': 'aba0174a45f97800a0d2d585d831bff52f06301a596ed714901a8ca959ddc33c',
    'SDHMBV_1.0_GKV-SV_tf2026q1_nr1.zip': '3be77a8f5ddc1f56c5af1d067442872eb3ee95d98a18a89fbca4bab212ce8ddf',
    'Hoechstpreise-Alle-Heilmittelbereiche-Stand_01-01-27.zip': '3fdad4e36dc2c5b391a9fcc1b557817e2305b9d9935d3d3516bd83511bc40f5a',
    'Hoechstpreise-Alle-Heilmittelbereiche-Stand_01-07-26~1.zip': '1b75df9e92d683754991fce1eaa9510b1add1755c97da0f688e903ce3e1d3b5c',
}
MIB = 1024 * 1024
DAY = timedelta(days=1)


def ensure(ok, message):
    if not ok:
        raise ValueError(message)


def iso(value):
    day = date.fromisoformat(value)
    ensure(day.isoformat() == value, 'Ungültiges Datumsformat')
    return day


def quarter(year, number):
    start = date(year, 1 + (number - 1) * 3, 1)
    return start, date(year + number // 4, 1 + number % 4 * 3, 1) - DAY


def digest(body):
    return hashlib.sha256(body).hexdigest()


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':'), sort_keys=True, allow_nan=False).encode()


def atomic(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(content)
        tmp.flush()
        os.fsync(tmp.fileno())
    Path(tmp.name).chmod(0o644)
    os.replace(tmp.name, path)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(url, headers, limit):
    # No redirects or URLs supplied by a client. Only fetch links accepted by discover().
    try:
        with build_opener(NoRedirect).open(Request(url, headers=headers), timeout=90) as response:
            ensure(response.status == 200 and int(response.headers.get('Content-Length', 0)) <= limit,
                   'Unerwartete Antwort oder zu große Datei')
            body = response.read(limit + 1)
            ensure(0 < len(body) <= limit, 'Leere oder zu große Datei')
            validators = {send: response.headers[key] for key, send in
                          [('ETag', 'If-None-Match'), ('Last-Modified', 'If-Modified-Since')]
                          if response.headers.get(key)}
            return body, validators
    except HTTPError as exc:
        if exc.code == 304 and headers:
            return None, headers
        raise


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == 'a' and dict(attrs).get('href'):
            self.links.append(dict(attrs)['href'])


def discover(base, html):
    parser = Links()
    parser.feed(html.decode('utf-8', errors='replace'))
    found = {}
    for href in parser.links:
        url = urljoin(base, href)
        parts = urlsplit(url)
        if (parts.scheme, parts.netloc) != ('https', urlsplit(base).netloc) or parts.query or parts.fragment:
            continue
        match = re.fullmatch(PATTERNS[base], parts.path)
        if not match:
            continue
        if base == PRICES:
            day, month, year, rev = map(int, match.groups('0'))
            start = date(2000 + year, month, day)
        else:
            year, number, rev = map(int, match.groups())
            start = quarter(year, number)[0]
        ensure(start not in found or rev != found[start][0] or found[start][1] == url,
               'Mehrdeutige Downloadversion für ' + str(start))
        if start not in found or rev > found[start][0]:
            found[start] = (rev, url)
    ensure(found, 'Keine unterstützten Downloads auf ' + base)
    return found


def member(archive, name, maximum):
    ensure(0 < archive.getinfo(name).file_size <= maximum, 'Unzulässige Archivgröße')
    with archive.open(name) as stream:
        data = stream.read(maximum + 1)
    ensure(len(data) <= maximum, 'Zu großer Archiveintrag')
    return data


def xml_file(raw):
    with ZipFile(io.BytesIO(raw)) as z:
        names = [name for name in z.namelist() if name.lower().endswith('.xml')]
        ensure(len(names) == 1, 'Keine eindeutige XML-Datei')
        body = member(z, names[0], 50 * MIB)
    ensure(b'\0' not in body and b'<!DOCTYPE' not in body and b'<!ENTITY' not in body, 'Unzulässiges XML')
    return xml.parse(body)


def header(root, kind):
    get = lambda key: xml.val(root, 'header/' + key)
    version = get('interface/version')
    ensure((get('document_type_cd'), version) == INTERFACES[kind],
           'Unbekannter Dokumenttyp oder Schnittstellenstand für ' + kind)
    period = get('service_tmr')
    begin, end = period.split('..')
    ensure(iso(begin) <= (iso(end) if end else date.max), 'Widersprüchliche Gültigkeit für ' + kind)
    issued = get('origination_dttm')
    iso(issued[:10])
    return {'from': begin, 'until': end, 'version': ' · '.join([version, period, issued])}


def validate_carriers(index):
    ensure(len(index['iks']) >= 1000 and all(re.fullmatch(r'[0-9]{9}', ik) for ik in index['iks']),
           'Unvollständige Kostenträgerkennungen')
    for plan in index['plans'].values():
        ensure(plan['valid'], 'Kostenträger ohne Gültigkeitsangabe')
    entries = list(index['plans'].values()) + list(index['iks'].values())
    entries.extend(area for plan in index['plans'].values() for area in plan['areas'].values())
    for entry in entries:
        if entry['valid']:
            begin, end = entry['valid'].split('..')
            ensure((iso(begin) if begin else date.min) <= (iso(end) if end else date.max),
                   'Ungültiger Kostenträgerzeitraum')


def common_period(start, periods):
    _, last = quarter(start.year, (start.month - 1)//3 + 1)
    valid = max([start] + [iso(v['from']) for v in periods.values()])
    until = min([last] + [iso(v['until']) for v in periods.values() if v['until']])
    ensure(valid <= until, 'KBV-Dateien haben keinen gemeinsamen Zeitraum im Lieferquartal')
    return str(valid), str(until)


def kbv_archive(raw, start):
    # The installer contains embedded ZIP files. Read only the four XML datasets.
    with ZipFile(io.BytesIO(raw)) as installer:
        pack = member(installer, 'resources/packs/pack-KBV-Stammdateien', 420 * MIB)
    tables = {}
    periods = {}
    fields = {'SDHM': ('groups', xml.groups), 'SDHMA': ('needs', xml.needs),
              'SDICD': ('icd', xml.icd), 'SDKT': ('carriers', xml.carrier_index)}
    for match in re.finditer(rb'PK\x03\x04', pack):
        offset = match.start()
        name = pack[offset + 30:offset + 120].split(b'_', 1)[0].upper()
        kind = {b'KTS': 'SDKT', b'ICD': 'SDICD', b'SDHM': 'SDHM', b'SDHMA': 'SDHMA'}.get(name)
        if not kind:
            continue
        ensure(kind not in periods, 'Doppelter Datensatz ' + kind)
        end = pack.index(b'PK\x05\x06', offset) + 22
        root = xml_file(pack[offset:end])
        periods[kind] = header(root, kind)
        if kind == 'SDHM':
            ensure([xml.val(chapter).split('.')[0] for chapter in root.iter('kapitel')] == ['I','II','III','IV','V'],
                   'Unbekannte Kapitel der SDHM')
        field, convert = fields[kind]
        tables[field] = convert(root)
        if kind == 'SDICD':
            ensure(len(tables[field]) == sum(1 for _ in root.iter('diagnose')), 'Doppelte ICD-Codes')
        del root
    ensure(set(periods) == set(fields), 'Unvollständiges KBV-Paket')
    valid, until = common_period(start, periods)
    groups = tables['groups']
    ids = {g['id'] for g in groups}
    ensure(len(groups) >= 40 and len(ids) == len(groups) and all(ids) and
           all(g['primary'] and g['name'] for g in groups), 'Fehlende oder doppelte Diagnosegruppen')
    ensure(len(tables['icd']) >= 10000 and all(k and v for k, v in tables['icd'].items()), 'ICD-Datei unvollständig')
    validate_carriers(tables['carriers'])
    ensure(tables['needs'] and all(n['groups'] and set(n['groups']) <= ids and n['kind'] in ('LHM', 'BVB')
                                   for n in tables['needs']), 'Ungültige SDHMA-Zuordnung')
    for g in groups:
        ensure(all(m['name'] for k in ('primary','extra','combo') for m in g[k]), 'Heilmittel ohne Bezeichnung')
        ensure(all(f['unit'] in ('einheiten_pro_woche','einheiten_pro_tag','wochen_zwischen_einheiten') and
                   f['low'] > 0 and (f['high'] is None or f['high'] >= f['low']) for f in g['frequencies']),
               'Ungültiger Frequenzbereich')
    return dict(tables=tables, periods=periods, start=valid, end=until)


def blank_archive(raw):
    root = xml_file(raw)
    period = header(root, 'SDHMBV')
    rows = xml.blank(root)
    ensure(rows and all(b['group'] or b['first'] for b in rows), 'Ungültige Blanko-Indikationen')
    return dict(blank=rows, periods={'SDHMBV': period}, start=period['from'], end=period['until'])


def price_archive(raw, published):
    root = xml_file(raw)
    ensure(root.tag == 'HMPRoot' and root.get('HMP_Version') == '3.0' and
           root.get('Schema_Version') == '3.2', 'Unbekanntes HMP-Format')
    start = max(published, iso(root.attrib['HMP_Gueltig_ab']))
    rows = []
    for row in root.findall('HMP'):
        pos = row.findtext('HMP4')
        ensure(re.fullmatch(r'[A-Z0-9]\d{4}', pos or ''), 'Ungültige Preisposition')
        begin = iso(row.findtext('Gueltig_ab'))
        end = iso(row.findtext('Gueltig_bis') or '9999-12-31')
        price = Decimal(row.findtext('Hoechstpreis')) * 100
        ensure(begin <= end and price.is_finite() and 0 <= price <= 999999 and price == int(price),
               'Ungültiger Preis oder Zeitraum')
        rows.append([pos, str(begin), str(end), int(price)])
    ensure(rows, 'Leere HMP-Datei')
    end = root.get('HMP_Gueltig_bis', '')
    ensure(not end or start <= iso(end), 'Ungültiges HMP-Enddatum')
    return dict(start=str(start), end=end, rows=rows)


def rates_at(rows, day):
    rates = {}
    for pos, begin, end, cents in rows:
        if begin <= day:
            previous = rates.get(pos)
            ensure(not previous or previous[0] != begin or previous[1:] == (cents, end),
                   'Widersprüchliche Preise für ' + pos)
            if not previous or previous[0] < begin:
                rates[pos] = (begin, cents, end)
    # Check expiry after selecting the new rate so an old open row cannot reappear.
    return {pos: cents for pos, (_, cents, end) in rates.items() if day <= end}


def source(root, base, start, revision, url, previous, fetch):
    old = previous.get(url, {})
    cached = root / 'cache' / (old.get('hash', '') + '.json')
    usable = (cached.is_file() and digest(cached.read_bytes()) == old.get('hash')
              and old.get('sha256') == PINNED.get(url.rsplit('/', 1)[-1], old.get('sha256')))
    raw, validators = fetch(url, old.get('headers', {}) if usable else {}, (280 if base == KBV else 20) * MIB)
    if raw is None:
        ensure(usable, 'Kein geprüfter Cache für 304')
        return old
    checksum = digest(raw)
    name = url.rsplit('/', 1)[-1]
    ensure(checksum == PINNED.get(name, checksum) == old.get('sha256', checksum),
           'Geänderter Inhalt unter bekanntem Namen ' + name)
    if usable:
        return {**old, 'headers': validators}
    if base == KBV:
        parsed = kbv_archive(raw, start)
    elif base == BLANK:
        parsed = blank_archive(raw)
    else:
        parsed = price_archive(raw, start)
    data = encode(parsed)
    key = digest(data)
    atomic(root / 'cache' / (key + '.json'), data)
    return dict(base=base, nominal=str(start), revision=revision, headers=validators, sha256=checksum, hash=key)


def refresh(root, records, fetch):
    feeds = {base: discover(base, fetch(base, {}, 2 * MIB)[0]) for base in PATTERNS}
    # Keep previously downloaded quarters even after their directory entries disappear.
    first = min(list(feeds[KBV]) + [iso(r['nominal']) for r in records.values() if r['base'] == KBV])
    cutoff = max((d for d in feeds[PRICES] if d <= first), default=first)
    for base, links in feeds.items():
        for start, (revision, url) in sorted(links.items()):
            if base == PRICES and start < cutoff:
                continue
            records[url] = source(root, base, start, revision, url, records, fetch)


def timeline(root, records, base):
    # A revision effective in mid-quarter only replaces the preceding snapshot
    # from that day onwards. Never revive a superseded revision after expiry.
    batches = {}
    for url, meta in records.items():
        if meta['base'] == base:
            revisions = batches.setdefault(meta['nominal'], {})
            ensure(meta['revision'] not in revisions, 'Mehrdeutige Revision für ' + meta['nominal'])
            revisions[meta['revision']] = (url, meta)
    for nominal, revisions in sorted(batches.items()):
        until = date.max
        parts = []
        for _, (url, meta) in sorted(revisions.items(), reverse=True):
            raw = (root / 'cache' / (meta['hash'] + '.json')).read_bytes()
            ensure(digest(raw) == meta['hash'], 'Defekter Zwischenspeicher')
            item = dict(json.loads(raw), url=url, sha256=meta['sha256'], nominal=nominal)
            if iso(item['start']) > until:
                continue
            if until < date.max and (not item.get('end') or iso(item['end']) > until):
                item['end'] = str(until)
            parts.append(item)
            until = iso(item['start']) - DAY
            if until < iso(nominal) and base in (KBV, PRICES):
                break
        yield from reversed(parts)


def active(files, day):
    match = max((f for f in files if f['start'] <= day), key=lambda f: (f['start'], f['nominal']), default=None)
    # A successor supersedes its predecessor even if the latter has no end date.
    if match and (not match.get('end') or day <= match['end']):
        return match


def intervals(kbv, blanks, tariffs):
    first, after = iso(kbv['start']), iso(kbv['end']) + DAY
    cuts = {first, after}
    for item in blanks + tariffs:
        cuts.add(iso(item['start']))
        if item.get('end') and iso(item['end']) < after:
            cuts.add(iso(item['end']) + DAY)
        for _, begin, end, _ in item.get('rows', []):
            cuts.add(iso(begin))
            if iso(end) < after:
                cuts.add(iso(end) + DAY)
    cuts = sorted(d for d in cuts if first <= d <= after)
    for begin, stop in zip(cuts, cuts[1:]):
        day = str(begin)
        blank, tariff = active(blanks, day), active(tariffs, day)
        if not blank or not tariff:
            continue
        prices = rates_at(tariff['rows'], day)
        groups = kbv['tables']['groups']
        ids = {g['id'] for g in groups}
        ensure(all(not b['group'] or b['group'] in ids for b in blank['blank']), 'Unbekannte Blanko-Diagnosegruppe')
        required = {pos for g in groups for k in ('primary', 'extra', 'combo') for m in g[k] for pos in m['positions']}
        missing = required - prices.keys()
        if missing or not prices:
            # A bounded row can leave part of the quarter uncovered. Never extend its price.
            known = {row[0] for row in tariff['rows']}
            ensure(missing <= known, 'Unbekannte Preispositionen am ' + day)
            continue
        periods = {**kbv['periods'], **blank['periods']}
        versions = {k: v['version'] for k, v in periods.items()}
        versions.update(HMP=tariff['url'].rsplit('_', 1)[-1], KBV=kbv['url'].rsplit('/', 1)[-1])
        hashes = {f['url']: f['sha256'] for f in (kbv, blank, tariff)}
        profile = f"GKV · Q{(begin.month - 1)//3 + 1}/{begin.year}"
        yield dict(**kbv['tables'], blank=blank['blank'], prices=prices, versions=versions, hashes=hashes,
                   profile=profile, validFrom=day, validUntil=str(stop - DAY), periods=periods,
                   tariff=digest(encode([tariff['sha256'], prices])),
                   priceSource='GKV-Spitzenverband · ' + iso(tariff['start']).strftime('%d.%m.%Y'))


def publish(root, records, checked):
    blanks = list(timeline(root, records, BLANK))
    tariffs = list(timeline(root, records, PRICES))
    releases = []
    for package in timeline(root, records, KBV):
        for catalog in intervals(package, blanks, tariffs):
            raw = encode(catalog)
            key = digest(raw)
            target = root / 'catalogs' / (key + '.json')
            if not target.is_file() or digest(target.read_bytes()) != key:
                atomic(target, raw)
            ensure(not releases or releases[-1]['until'] < catalog['validFrom'], 'Überlappende Katalogstände')
            releases.append({'from': catalog['validFrom'], 'until': catalog['validUntil'], 'hash': key})
    ensure(releases, 'Kein gemeinsamer Gültigkeitszeitraum')
    atomic(root / 'cache.json', encode(records))
    # Sole commit point for readers. An interrupted update leaves all old snapshots usable.
    atomic(root / 'index.json', encode(dict(format=1, checkedAt=checked, releases=releases)))
    return releases


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def sync(root, fetch=request):
    root.mkdir(exist_ok=True, parents=True)
    with (root / 'update.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        attempt = timestamp()
        try:
            path = root / 'cache.json'
            records = json.loads(path.read_bytes()) if path.exists() else {}
            refresh(root, records, fetch)
            releases = publish(root, records, timestamp())
        except Exception:
            atomic(root / 'status.json', encode(dict(ok=False, lastAttempt=attempt)))
            raise
        atomic(root / 'status.json', encode(dict(ok=True, lastAttempt=attempt)))
        return releases


def main():
    parser = argparse.ArgumentParser(description='KBV- und GKV-Heilmittelstammdaten aktualisieren')
    parser.add_argument('--out', type=Path, default=Path('tmp/hmv/updates'))
    parser.add_argument('--watch', action='store_true', help='Täglich prüfen, bei Fehler nach einer Stunde erneut')
    args = parser.parse_args()
    while True:
        try:
            releases = sync(args.out)
            print(timestamp(), 'Gültige Stände:', ', '.join(r['from'] + ' bis ' + r['until'] for r in releases), flush=True)
            wait = 86400
        except Exception as exc:
            print(timestamp(), 'Aktualisierung fehlgeschlagen:', exc, file=sys.stderr, flush=True)
            if not args.watch:
                return 1
            wait = 3600
        if not args.watch:
            return 0
        time.sleep(wait)


if __name__ == '__main__':
    sys.exit(main())
