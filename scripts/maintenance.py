"""Reduce local host, backup and recovery reports to a data-minimal import."""
import argparse
import hashlib
import json
import math
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from offline import check, digest, regular
from snapshot import META, signed_snapshot

GROUPS = {'Speicher': 'storage', 'Docker-Speicher': 'storage', 'Verschlüsselung': 'storage',
          'Zeitabgleich': 'clock', 'Dienst': 'services', 'Docker': 'services', 'Endpunkt': 'services',
          'Zertifikat': 'network', 'DNS': 'network', 'Lokale CA': 'network', 'HTTPS': 'network',
          'Sicherung': 'backup', 'Sicherungsstand': 'backup', 'Sicherungslauf': 'backup',
          'Zweitkopie': 'backup', 'Laborablage': 'backup'}


def date(value):
    parsed = datetime.fromisoformat(value.replace('Z','+00:00')).astimezone(timezone.utc)
    check(datetime.fromisoformat(value.replace('Z','+00:00')).tzinfo is not None and
          parsed.year >= 2000 and parsed <= datetime.now(timezone.utc), 'Zeitangabe unplausibel.')
    return parsed.isoformat(timespec='seconds').replace('+00:00','Z')


def read(path):
    return json.loads(regular(path, 256*1024).read_bytes())


def summary(host, latest, restored=None, snapshot=None, verify_key=None):
    check(host['format']==latest['format']==1 and host['mode'] in ('test','practice')
          and host['project']==latest['project'] and type(latest['ok']) is bool
          and 0 < len(host['checks']) <= 1000, 'Unpassender Betriebsbericht.')
    warnings, errors = set(), set()
    for item in host['checks']:
        status=item['status']
        check(status in ('ok','info','warning','error'), 'Unbekannter Prüfstatus.')
        if status in ('warning','error'):
            group=GROUPS.get(item['name'].partition(' · ')[0], 'other')
            (warnings if status=='warning' else errors).add(group)
    saved=date(latest['snapshotAt']) if latest.get('lastSuccess') else None
    check(not latest['ok'] or saved, 'Sicherungszeit fehlt.')
    project=hashlib.sha256((host['mode']+'\0'+host['project']).encode('utf-8')).hexdigest()
    result=dict(format='openhealth-maintenance/1',mode=host['mode'],project=project,checkedAt=date(host['checkedAt']),
                warnings=sorted(warnings-errors),errors=sorted(errors),lastRunOk=latest['ok'],
                backupAt=saved,replica=bool(saved and latest.get('replica') is True),restore=None)
    if restored is not None:
        check(snapshot and verify_key and restored['profile'] in ('local','https','offline-test'),
              'Sicherung und unabhängiger Prüfschlüssel erforderlich.')
        meta=signed_snapshot(snapshot,verify_key,restored['profile'])
        check(restored['snapshot']==digest(snapshot/META) and meta['project']==host['project']
              and meta['snapshotAt']==restored['snapshotAt'], 'Sicherung und Wiederanlauf passen nicht zusammen.')
        duration,age=restored['elapsedSeconds'],restored['ageAtStartSeconds']
        check(all(type(v) in (float,int) and math.isfinite(v) and v>=0 for v in (duration,age)),
              'Ungültige Zeitmessung.')
        taken,done=date(meta['snapshotAt']),date(restored['restoredAt'])
        check(taken<=done, 'Zeitfolge unplausibel.')
        result['restore']=dict(snapshotAt=taken,restoredAt=done,elapsedSeconds=math.ceil(duration),
                               ageAtStartSeconds=math.ceil(age))
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('host','latest','out','restore','snapshot','verify-key'):
        parser.add_argument('--'+name, type=Path, required=name in ('host','latest','out'))
    args=parser.parse_args()
    if len({bool(args.restore),bool(args.snapshot),bool(args.verify_key)})!=1:
        parser.error('Für den Wiederanlauf alle drei Nachweise angeben.')
    try:
        data=summary(read(args.host),read(args.latest),read(args.restore) if args.restore else None,
                     args.snapshot,args.verify_key)
        with os.fdopen(os.open(args.out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as stream:
            json.dump(data,stream,indent=2,allow_nan=False)
    except (OSError,ValueError,TypeError,KeyError,AttributeError,RuntimeError,subprocess.SubprocessError):
        parser.exit(1,'Abbruch. Berichte, Projekt, Signatur und neues Ausgabeziel prüfen.\n')


if __name__=='__main__':
    main()
