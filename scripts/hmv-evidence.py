"""Assemble internal proof files from one complete local Playwright recording."""
import argparse
import csv
from decimal import Decimal
import io
import json
import os
from pathlib import Path
import subprocess
from zipfile import ZipFile
from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen.canvas import Canvas

parser = argparse.ArgumentParser()
parser.add_argument('run', type=Path)
args = parser.parse_args()
folder = args.run.resolve()
index = json.loads((folder / 'index.json').read_text())
video = folder / index['video']
ffmpeg = os.environ.get('FFMPEG', 'ffmpeg')
out = folder / 'Belege'
out.mkdir(exist_ok=True)
required = {'PF01_1', 'PF01_4', 'PF01_7', 'PF01_8', 'PF03_2', 'PF05', 'PF06_1', 'PF06_2'}
if required != set(index['clips']) or not video.is_file():
    raise ValueError('Keine vollständige Videoaufzeichnung.')
rows = list(csv.DictReader((folder / 'statistik.csv').open(encoding='utf-8-sig'), delimiter=';'))
if (len(rows), sum(int(i['Menge'] or 0) for i in rows),
        sum(Decimal((i['Euro'] or '0').replace(',', '.')) for i in rows)) != (19, 262, Decimal('11647.32')):
    raise ValueError('Statistik weicht von der Kontrollrechnung ab.')
counts = [10, 1, 3, 1, 1, 2, 1, 0]
steps = [9, 1, 3, 1, 1, 4, 1, 3]
for number in range(1, 9):
    prefix = f'{number:02}'
    pdf = PdfWriter()
    prints = 0
    seen = set()
    for entry in index['files']:
        step = entry['step']
        if not step.startswith(prefix + '.'):
            continue
        seen.add(int(step.split('.')[1]))
        file = folder / entry['file']
        if file.suffix == '.pdf':
            pages = PdfReader(file).pages
            if len(pages) != 1 or 'TESTDRUCK' not in pages[0].extract_text():
                raise ValueError(file)
            if abs(float(pages[0].mediabox.width) - 419.53) > 0.1:
                raise ValueError('Format')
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
    if prints != counts[number-1] or seen != set(range(1, steps[number-1]+1)):
        raise ValueError(f'PF{number} unvollständig')
    target = out / ('PF' + prefix + '.pdf')
    pdf.write(target)
    print(target.name, len(PdfReader(target).pages), 'Seiten,', prints, 'Testdrucke', flush=True)
for name, clip in index['clips'].items():
    target = out / (name + '.mp4')
    begin = max(0, clip['start'] - .3)
    duration = clip['end'] - begin + .15
    subprocess.run([ffmpeg, '-loglevel', 'error', '-y', '-ss', str(begin), '-t', str(duration), '-i', str(video),
                    '-t', str(duration * 2), '-vf', 'setpts=2*PTS', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17',
                    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(target)], check=True)
    subprocess.run([ffmpeg, '-v', 'error', '-xerror', '-i', str(target), '-f', 'null', '-'], check=True)
    if target.stat().st_size < 5000:
        raise ValueError(name)
    print(target.name, round(duration * 2, 1), 'Sekunden', flush=True)
package = folder / 'Zert_495_LOKAL.zip'
with ZipFile(package, 'w') as archive:
    for file in sorted(out.iterdir()):
        if file.suffix in ('.pdf', '.mp4'):
            archive.write(file, file.name)
with ZipFile(package) as archive:
    if len(archive.namelist()) != 16 or archive.testzip() or package.stat().st_size >= 500_000_000:
        raise ValueError('ZIP prüfen.')
print(package, package.stat().st_size, 'Bytes')
