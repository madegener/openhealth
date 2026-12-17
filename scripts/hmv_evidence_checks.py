"""Format checks for local KBV HMV evidence. No network or third-party modules."""
from hashlib import sha256
from itertools import groupby
from math import isfinite
import re

CLIPS = ('PF01_1', 'PF01_4', 'PF01_7', 'PF01_8', 'PF03_2', 'PF05', 'PF06_1', 'PF06_2')
STEPS = [f'{case:02}.{step}' for case, count in enumerate([9, 1, 3, 1, 1, 4, 1, 3], 1)
         for step in range(1, count + 1)]
# PF01.7 is one instruction with five consecutive orders.
STEPS[6:7] = [f'01.7.{i}' for i in range(1, 6)]
PRINTS = {s for s in STEPS if s not in {'01.4', '01.6', '01.8', '06.3', '06.4'} and not s.startswith('08.')}
NAMES = {f'PF{i:02}.pdf' for i in range(1, 9)} | {clip+'.mp4' for clip in CLIPS}


def validate_index(index):
    if (index.get('complete') is not True or index.get('profile') != 'prf'
            or index.get('testDate') != '2026-12-16' or index.get('video') != 'record.webm'):
        raise ValueError('Nur vollständige Aufzeichnung des festen Prüfprofils zulässig.')
    if set(index['clips']) != set(CLIPS):
        raise ValueError('Videoliste unvollständig.')
    last = 0
    for name in CLIPS:
        clip = index['clips'][name]
        start, end = clip['start'], clip['end']
        if not (isfinite(end) and last <= start < end):
            raise ValueError('Zeitbereich oder Reihenfolge prüfen: '+name)
        last = end
    groups = [(step, list(rows)) for step, rows in groupby(index['files'], key=lambda row: row['step'])]
    if [step for step, _ in groups] != STEPS:
        raise ValueError('PF01–08 einschließlich aller fünf Wiederholungen von PF01.7 erforderlich.')
    for step, rows in groups:
        n = len(rows) - int(step in PRINTS)
        expected = [f'{step}-{i+1}.png' for i in range(n)]
        if step in PRINTS:
            expected.append(step+'.pdf')
        if n < 1 or [row['file'] for row in rows] != expected:
            raise ValueError('Bildfolge vor dem zugehörigen Testdruck prüfen: '+step)


def digest(path):
    checksum = sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            checksum.update(chunk)
    return checksum.hexdigest()


def verify_files(folder, index):
    validate_index(index)
    names = {row['file'] for row in index['files']} | {'record.webm', 'statistik.csv'}
    if names != set(index['hashes']):
        raise ValueError('Prüfsummenliste unvollständig.')
    for name in names:
        path = folder / name
        if not path.is_file() or path.is_symlink() or digest(path) != index['hashes'][name]:
            raise ValueError('Beleg nicht verfügbar oder verändert: '+name)


def archive_name(system_id):
    if system_id is None:
        return 'Zert_495_LOKAL.zip'
    if not re.fullmatch('[A-Za-z0-9]{3}', system_id):
        raise ValueError('Die drei Zeichen der zugeteilten System-ID prüfen.')
    return f'Zert_495_{system_id}.zip'
