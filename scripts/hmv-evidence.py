"""Assemble internal proof files from one complete local Playwright recording."""
import argparse
import csv
from decimal import Decimal
import io
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen.canvas import Canvas
from hmv_evidence_checks import NAMES, archive_name, digest, verify_files

parser = argparse.ArgumentParser()
parser.add_argument('run', type=Path)
parser.add_argument('--system-id', help='Nur die drei zugeteilten Zeichen. Ohne Angabe bleibt der Name LOKAL.')
args = parser.parse_args()
folder = args.run.resolve()
index = json.loads((folder / 'index.json').read_text())
verify_files(folder, index)
package = folder / archive_name(args.system_id)
if any(path.exists() or path.is_symlink() for path in (package, package.with_suffix('.md'))):
    raise ValueError('Vorhandenes Paket bleibt erhalten. Einen neuen Lauf verwenden.')
video = folder / index['video']
ffmpeg = os.environ.get('FFMPEG', 'ffmpeg')
out = folder / ('Belege' if not args.system_id else 'Belege_'+args.system_id)
out.mkdir(mode=0o700)
report = ['# Interne Sichtprüfung · Muster 13', '',
          'Synthetischer Lauf am simulierten 16.12.2026 mit Chromium '+index['browser']+'.',
          'Alle Bewertungen bleiben bis zur persönlichen Sichtung offen. Keine Freigabe oder Übermittlung.',
          '', '| Datei | Seiten | Anweisung und Inhalt | Geprüft durch / Datum |',
          '| --- | --- | --- | --- |']
rows = list(csv.DictReader((folder / 'statistik.csv').open(encoding='utf-8-sig'), delimiter=';'))
if (len(rows), sum(int(i['Menge'] or 0) for i in rows),
        sum(Decimal((i['Euro'] or '0').replace(',', '.')) for i in rows)) != (19, 262, Decimal('11647.32')):
    raise ValueError('Statistik weicht von der Kontrollrechnung ab.')
for number in range(1, 9):
    prefix = f'{number:02}'
    pdf = PdfWriter()
    prints = 0
    for entry in index['files']:
        step = entry['step']
        if not step.startswith(prefix + '.'):
            continue
        report.append(f"| PF{prefix}.pdf | {len(pdf.pages)+1} | PF{step} · {entry['title']} | |")
        file = folder / entry['file']
        if file.suffix == '.pdf':
            pages = PdfReader(file).pages
            if len(pages) != 1 or 'TESTDRUCK' not in pages[0].extract_text():
                raise ValueError(file)
            box = pages[0].mediabox
            if (abs(float(box.width) - 419.53) > 0.1 or abs(float(box.height) - 595.28) > 0.1
                    or pages[0].rotation != 0):
                raise ValueError('A5-Format prüfen: '+file.name)
            pdf.add_page(pages[0])
            prints += 1
            continue
        buf = io.BytesIO()
        page = Canvas(buf, pagesize=(1134, 852))
        page.setFillColorRGB(.09, .18, .30)
        page.setFont('Helvetica-Bold', 15)
        page.drawString(12, 822, 'PF' + step + '    /    ' + entry['title'])
        page.setFont('Helvetica', 10)
        page.drawRightString(1120, 822, 'OpenHealth   |   Testpraxis   |   16.12.2026')
        page.drawImage(str(file), 12, 12, width=1110, height=790, preserveAspectRatio=True)
        page.showPage()
        page.save()
        pdf.add_page(PdfReader(buf).pages[0])
    target = out / ('PF' + prefix + '.pdf')
    pdf.write(target)
    print(target.name, len(PdfReader(target).pages), 'Seiten,', prints, 'Testdrucke', flush=True)
report.extend(['', '| Video | Dauer | Inhalt und Lesbarkeit geprüft durch / Datum |', '| --- | --- | --- |'])
for name, clip in index['clips'].items():
    target = out / (name + '.mp4')
    begin = max(0, clip['start'] - .3)
    duration = clip['end'] - begin + .15
    subprocess.run([ffmpeg, '-loglevel', 'error', '-y', '-ss', str(begin), '-t', str(duration), '-i', str(video),
                    '-t', str(duration * 2), '-vf', 'setpts=2*PTS', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17',
                    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(target)], check=True)
    probe = subprocess.run([ffmpeg, '-v', 'error', '-xerror', '-i', str(target),
                            '-map', '0:v:0', '-progress', 'pipe:1', '-f', 'null', '-'],
                           capture_output=True, text=True, check=True)
    elapsed = re.findall(r'(?m)^out_time_us=(\d+)', probe.stdout)
    seconds = int(elapsed[-1]) / 1e6 if elapsed else 0
    if target.stat().st_size < 5000 or abs(seconds-duration*2) > 0.5:
        raise ValueError(name)
    report.append(f'| {target.name} | {seconds:.1f} s | |')
    print(target.name, round(seconds, 1), 'Sekunden', flush=True)
verify_files(folder, index)
with TemporaryDirectory(dir=folder) as temp:
    candidate = Path(temp) / package.name
    with ZipFile(candidate, 'x') as archive:
        for name in sorted(NAMES):
            archive.write(out / name, name)
    with ZipFile(candidate) as archive:
        if (archive.namelist() != sorted(NAMES) or archive.testzip()
                or candidate.stat().st_size > 500_000_000):
            raise ValueError('ZIP prüfen.')
    os.link(candidate, package)
report.extend(['', '## SHA-256', '', '```text', digest(package)+'  '+package.name,
               *(digest(out / name)+'  '+name for name in sorted(NAMES)), '```', ''])
with package.with_suffix('.md').open('x', encoding='utf-8') as stream:
    stream.write('\n'.join(report))
print(package, package.stat().st_size, 'Bytes')
