#!/usr/bin/env python3
"""OpenHealth operations. Never run against implicit Compose defaults."""
import argparse
import json
import os
import signal
import subprocess as sp
import sys
import tempfile
from pathlib import Path
from offline import (EXTRA, MIB, Project, build, check, difference, digest, private,
                     regular, release, run, write_json)
from recovery import authorize, recover, roster, verify_copy
from release_bundle import build_source, inspect_source
from snapshot import META, backup


def arguments():
    parser=argparse.ArgumentParser(description='OpenHealth · Sicherung, Wiederanlauf und Offline-Updates')
    cmd=parser.add_subparsers(dest='operation',required=True)
    def sub(name,help,paths=(),extra=()):
        op=cmd.add_parser(name,help=help)
        for arg in paths:
            op.add_argument('--'+arg,type=Path,required=True)
        for arg in extra:
            op.add_argument('--'+arg,required=True)
        return op
    def profile(op):
        op.add_argument('--profile',required=True,choices=EXTRA)
    def project(op):
        profile(op)
        op.add_argument('--project',required=True)
        op.add_argument('--root',type=Path,default=Path.cwd())
        op.add_argument('--env',default='.env')
    sub('keygen','Privaten Signaturschlüssel und zugehörige .pub-Datei erstellen',['key'])
    source=sub('source','Quellen, Komponenten und Versionshinweise signieren',['out','key'])
    source.add_argument('--root',type=Path,default=Path.cwd())
    sub('inspect-source','Quellpaket ohne Docker und Internet prüfen',['package','release-key'])
    pack=sub('package','Lokale Docker-Images und Laufzeitdateien signieren',['out','key'])
    project(pack)
    pack.add_argument('--app-image',help='Lokal vorhandenes App-Image des neuen Stands')
    inspect=sub('inspect','Signiertes Paket und Rechteänderungen prüfen',['package','release-key'])
    inspect.add_argument('--previous',type=Path)
    save=sub('backup','Abgestimmte Sicherung und getrennte Kopie erstellen',['config'])
    save.add_argument('--hold',action='store_true',help='Nach Erfolg für den Wechsel gestoppt lassen')
    project(sub('roster','Aktive Zugänge und Rechtefingerabdrücke für getrennten Abgleich exportieren',['out']))
    confirm=sub('authorize','Kontenliste für genau eine Sicherung bestätigen',['roster','snapshot','key','out'],['owner'])
    confirm.add_argument('--checked',required=True,action='store_true',help='Spätere Sperren, Geräte und Rollen wurden abgeglichen')
    for task in ('verify','restore'):
        restore=task=='restore'
        op=sub(task,'In neues Verzeichnis und leere Volumes einspielen' if restore else 'Signaturen, Paket und alle age-Dateien prüfen',
               ['snapshot','identity','config-identity','verify-key','release-key']+
               (['into','approval','approval-key'] if restore else []),['project','confirm'] if restore else [])
        profile(op)
        if restore:
            op.add_argument('--candidate',type=Path,help='Signiertes App-Update separat einspielen')
            op.add_argument('--accept',help='SHA-256 von release.json des neuen Pakets')
            op.add_argument('--accept-rights',help='Geänderte Rechte mit demselben Fingerabdruck gesondert bestätigen')
    return parser.parse_args()


def execute(args):
    op=args.operation
    if op=='keygen':
        run('node',Path(__file__).with_name('signature.mjs'),'keygen',args.key)
        return {'publicKey':str(args.key)+'.pub'}
    if op=='authorize':
        authorize(args.snapshot,args.roster,args.owner,args.key,args.out)
        return {'clearance':str(args.out)}
    if op=='source':
        return build_source(args.root,args.out,args.key)
    if op=='inspect-source':
        return inspect_source(args.package,args.release_key)
    if op=='inspect':
        info=release(args.package,args.release_key)
        diff=difference(release(args.previous,args.release_key),info) if args.previous else info['contract']
        return {'sha256':digest(args.package/'release.json'),'review':diff,'source':info.get('source')}
    if op=='verify':
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)
            meta=verify_copy(args.snapshot,args.profile,args.verify_key,args.identity,args.config_identity,path)
            release(args.snapshot.parent/'packages'/meta['release'],args.release_key,meta['release'])
            return {**meta,'sha256':digest(path/META)}
    check(run('docker','context','inspect','--format','{{.Endpoints.docker.Host}}').startswith(b'unix://'),
          'Lokaler Docker-Socket erforderlich.')
    if op=='restore':
        return recover(args)
    if op=='backup':
        return backup(json.loads(private(args.config).read_bytes()),args.hold)
    p=Project(args.root,args.project,args.profile,args.env)
    if op=='roster':
        write_json(args.out,roster(p))
        return {'roster':str(args.out)}
    return {'sha256':build(p,args.out,args.key,args.app_image)}


if __name__=='__main__':
    os.umask(0o077)
    signal.signal(signal.SIGTERM,signal.default_int_handler)
    try:
        print(json.dumps(execute(arguments()),indent=2,ensure_ascii=False))
    except RuntimeError as err:
        sys.exit('Abbruch. '+str(err))
    except (OSError,ValueError,TypeError,KeyError,sp.SubprocessError,KeyboardInterrupt) as err:
        sys.exit('Abbruch. Pfade, Rechte und Eingabedateien prüfen. '+type(err).__name__)
