"""Recovery drill on throwaway Docker volumes. Only called in a fresh test directory."""
import argparse
from datetime import datetime, timezone, timedelta
from urllib.error import HTTPError
import json
import os
import secrets
import re
import socket
import time
from uuid import uuid4
from pathlib import Path
from offline import BASE, EXTRA, Project, build, check, digest, run, write_json
from recovery import authorize, recover, roster
from snapshot import META, seconds
from release_probe import Probe
from exit_export import export_archive


def isolation(p):
    for name,item in p.containers().items():
        if name=='local-test-client':
            continue
        nets=item['NetworkSettings']['Networks']
        check(nets and all(run('docker','network','inspect','--format','{{.Internal}}',net)==b'true' for net in nets),
              'Isoliertes Netz erwartet.')
    print('Alle vier Dienste sind ausschließlich mit internen Testnetzen verbunden.')


def rotate(p,temp):
    p.call('stop','-t','90','app')
    key=temp/'next.key'
    key.write_text(secrets.token_hex(32))
    key.chmod(0o600)
    def step(*args):
        return json.loads(p.call('run','--rm','--no-deps','--pull','never','-T','app','node','dist/server/rotate.js',
                                 *args,data=key.read_bytes()))
    check(step('--pause-after=1')['status']=='paused','Geplante Pause fehlt.')
    check(step('--status')['status']=='paused','Zwischenstand fehlt.')
    check(step()['status']=='complete','Unterbrochene Rotation nicht fortgesetzt.')
    run('python3','-B','scripts/rotate-config.py','--project',p.name,'--root',p.root,
        '--profile',p.profile,'--key-file',key)
    p.call('up','-d','--wait','--no-build','--pull','never','app')
    print('Unterbrechung, Fortsetzung und Konfigurationswechsel geprüft.')


def broken_update(source,temp,tag,key):
    # A real failing migration in a disposable derivative, not a production
    # flag or mock of the migration result. No SQL is run on the source.
    fixture=temp/'fixture'
    fixture.mkdir()
    (fixture/'Dockerfile').write_text('FROM '+source.name+'''-app:latest
USER root
RUN echo 'migrations.push("CREATE TABLE failure_probe (id int); SELECT 1/0;")' >> dist/server/schema.js
USER node
''')
    run('docker','build','--network','none','--pull=false','-t',tag,fixture)
    build(source,temp/'candidate',key,tag)


def pilot_exercise(probe):
    # Synthetic test harness only. These invented attestations never leave
    # the disposable project or become approvals in an existing installation.
    probe_data=probe.api('/rehearsals',dict(synthetic=True,profile=dict(site='Labor',devices='Docker',
        lead='Testleitung',source='Labor',risks='Simulierter Prüfstand')))
    path='/rehearsals/'+probe_data['id']
    catalog=probe.api(path+'/report',dict(revision=1))
    date=probe.api('/pilots')['today']
    for point in catalog['checkpoints']:
        probe_data=probe.api(path,dict(revision=probe_data['revision'],kind='result',value=dict(
            id=point['id'],date=date,owner='Labor',result='passed',note='Simulierter Beleg')),method='PATCH')
    probe_data=probe.api(path,dict(revision=probe_data['revision'],kind='paper',value=dict(id=str(uuid4()),
        number='P-09',area='Labor',owner='Test A',reviewer='Test B',result='present',note='Test')),method='PATCH')
    check(not probe.api(path+'/report',dict(revision=probe_data['revision']))['blockers'],'Laborprofil unvollständig.')
    plan=dict(site='Labor',purpose='Ausfall simulieren',allowedData='Nur Testdaten',roles='Testleitung',
        team=[probe.user['id']],capacity=10,existingSystem='Labor',assignments=[
            dict(process=key,owner='IT',place='Testsystem') for key in ('patients','tasks','records')],
        support='Im Labor',fallback='Ersatzblatt',start=date,end=str((datetime.fromisoformat(date)+timedelta(days=7)).date()),
        backupMinutes=60,rehearsalId=probe_data['id'])
    planned=probe.api('/pilots',dict(synthetic=True,plan=plan))
    route='/pilots/'+planned['id']
    for key in ('privacy','support','records','operations','product','distribution','billing','review','devices','transfer','isolation'):
        planned=probe.api(route,dict(revision=planned['revision'],kind='register',value=dict(id=key,
            feature=key,purpose='Labor',source='Fiktiv',version='09',basis='Simulation',owner='Labor',
            reviewer='Prüfung',evidence='Simulierter Nachweis',date=date,next='Übungsende',decision='verified')),method='PATCH')
    probe.pilot=probe.api(route,dict(kind='start',decision='Simulation',revision=planned['revision'],
        backupAt=(datetime.now(timezone.utc)-timedelta(seconds=5)).isoformat().replace('+00:00','Z')),method='PATCH')
    check(probe.pilot['phase']=='active','Testpilot nicht aktiv.')
    print('Pilotsimulation mit synthetischer Generalprobe und elf Testnachweisen aktiv.')


def pilot_return(probe):
    route='/pilots/'+probe.pilot['id']
    run=probe.api('/pilots')['run']
    check(run['phase']=='paused' and run['id']==probe.pilot['id'] and run['events'][:-1]==probe.pilot['events']
          and run['incidents'][-1]['kind']=='recovery','Pilot nach Ausfall nicht sicher angehalten.')
    try:
        probe.api('/patients',dict(firstName='Test',lastName='Sperre',birthDate='1990-01-01'))
    except HTTPError as error:
        check(error.code==423,'Andere Ursache für abgewiesenen Schreibzugriff.')
    else:
        raise RuntimeError('Aufnahme während der Unterbrechung möglich.')
    # Terminate with an explicit handover. The separate recovery drill then
    # covers the synthetic paper note, second import and archive.
    closed=probe.api(route,dict(kind='close',revision=run['revision'],decision='Laborlauf beenden',
        handover='Weiter mit Papierabgleich und Rückweg'),method='PATCH')
    reviewed=probe.api(route,dict(kind='attest',revision=closed['revision'],value=dict(
        id='differences',passed=False,owner='Testleitung',reviewer='Testvertretung',
        reference='Labor-Nachtrag 1',note='Ausfall wird noch abgeglichen',date=probe.api('/pilots')['today'])),method='PATCH')
    report=probe.api(route+'/report',dict(revision=reviewed['revision']))
    assessment=report['assessment']
    check(assessment['productionAllowed'] is False and assessment['observation']['unresolved'] and
          assessment['observation']['series']==0 and assessment['blockers'] and
          report['run']['events'][-1]['action']=='attest','Abschlussprüfung nach Ausfall fehlt.')
    check(report['testOnly'] and report['run']['phase']=='closed' and report['due'],'Abschluss ohne offene Nachweise.')
    print('Pilot nach Wiederanlauf angehalten. Schreibsperre, Vorfall und ausdrückliche Übergabe geprüft.')


def rehearsal(probe,project,temp):
    # Reconcile a synthetic downtime entry after restoring the old data key.
    run_before=probe.api('/rehearsals?id='+probe.rehearsal['id'])['run']
    check(run_before==probe.rehearsal,'Protokoll der Generalprobe fehlt nach Wiederanlauf.')
    sheet=json.loads((temp/'sheet.json').read_bytes())
    original=probe.api(probe.path+'/entries')[0]
    note=dict(entryId=original['id'],kind='addendum',reason='Ausfallübung',content=sheet['content'])
    key=sheet['id']
    change=probe.api(probe.path+'/amendments',note,key=key)
    check(probe.api(probe.path+'/amendments',note,key=key)==change and
          sum(r['content']==sheet['content'] for r in probe.api(probe.path+'/amendments'))==1,
          'Papiernachtrag nicht eindeutig.')
    path='/rehearsals/'+run_before['id']
    row=dict(id=key,number='B-01',area='Dokumentation',owner='Test A',reviewer='Test B',result='entered',note=key)
    updated=probe.api(path,dict(revision=run_before['revision'],kind='paper',value=row),method='PATCH')
    report=probe.api(path+'/report',dict(revision=updated['revision']))
    check(report['run']['paper']==[row] and report['testOnly'] and report['blockers'],
          'Abgleich oder Teststatus abweichend.')
    print('Papiernachtrag genau einmal abgeglichen. Offene Prüfpunkte bleiben sichtbar.')

    data=probe.api('/imports/example')
    source=next(r for r in data['records'] if r['kind']=='document')
    for n in (1,2):
        before=probe.api('/exit')
        review=probe.api('/imports/preview',dict(data=data))
        check(probe.api('/exit')==before,'Vorschau verändert fachliche Daten.')
        statuses=[row['status'] for row in review['items']]
        check(statuses.count('ready' if n==1 else 'existing')==8 and statuses.count('duplicate')==1
              and statuses.count('error')==1,'Unerwartete Zuordnung der Testquelle.')
        result=probe.api('/imports/commit',dict(data=data,token=review['token'],confirmed=True))
        check(all(r['after']==r['before']+r['added'] and r['source']==r['added']+r['deferred']+r['existing']
                  for r in result['counts']), 'Unerklärte Zähldifferenz.')
        attachment=next(i for i in result['items'] if i['kind']=='document')
        check(attachment['verifiedSha256']==source['sha256'],'Importiertes Dokument verändert.')
        if n==2:
            check(probe.api('/exit')==before,'Doppelter Import erzeugt weitere Daten.')
    print('Datenumzug und Wiederholung geprüft. Acht Zuordnungen, eine Dublette und ein fehlerhafter Datensatz.')

    target=temp/'ausstieg.zip'
    inventory=probe.api('/exit')
    receipt=export_archive(project,probe.user['id'],target)
    check(all(receipt[k]==v for k,v in inventory.items()),'Bestand vor Ausstieg und Beleg weichen ab.')
    def read(*args):
        return json.loads(run('python3','-I','-B','scripts/exit_reader.py',target,'--sha256',receipt['sha256'],*args))
    chart=read('--patient',probe.pid)
    check(len(chart['appointments'])==7 and len(chart['module_entries'])==11 and
          chart['patients'][0]['details']['address']==probe.marker and
          chart['chart_documents'][0]['sha256']==probe.expected['filehash'],'Unabhängig gelesener Fall abweichend.')
    imported=read('--patient',attachment['patientId'])
    check(imported['chart_documents'][0]['sha256']==source['sha256'] and len(imported['module_entries'])==2
          and len(imported['appointments'])==1,'Unabhängig gelesene Übernahme abweichend.')
    check(any(entry['id']==run_before['id'] and entry['protocol']['paper']==[row]
              for entry in read('--table','rehearsal_runs')),'Abgleich nicht im Ausstieg enthalten.')
    pilot=read('--table','pilot_runs')[0]
    check(pilot['phase']=='closed' and pilot['protocol']['incidents'][-1]['kind']=='recovery' and
          pilot['protocol']['observation']['unresolved'] and
          pilot['protocol']['events'][-1]['detail']['value']['reference']=='Labor-Nachtrag 1',
          'Pilotvorfall nicht im Ausstieg enthalten.')
    check(probe.api('/audit/check', {})['ok'],'Protokollkette nach dem Ausstieg inkonsistent.')
    print('Vollausstieg unabhängig gelesen. Originale, Akten, Modulbezüge und Prüfprotokoll stimmen überein.')


def support_package(probe,temp,snap,report):
    from host_report import Report
    from maintenance import summary
    from snapshot import signed_snapshot
    checked=signed_snapshot(snap,temp/'backup.key.pub','offline-test')
    host=Report('test',checked['project'])
    host.add('Dienst · '+probe.marker,'warning','MARKER-KEY')
    latest=json.loads((temp/'state'/'latest.json').read_bytes())
    data=summary(host.data,latest,report,snap,temp/'backup.key.pub')
    check(data['restore']['snapshotAt']==checked['snapshotAt'] and data['lastRunOk'],'Wartungsnachweise fehlen.')
    state=probe.api('/maintenance')
    state['plan']['details']['devices']=probe.marker
    state['report']=data
    current=probe.api('/maintenance',state)
    args=dict(revision=current['revision'],recipient='partner')
    review=probe.api('/maintenance/preview',args)
    result=probe.api('/maintenance/export',dict(**args,token=review['token'],until=review['until'],confirmed=True))
    check(result==review['packet'] and result['restoreChecked'] and result['warnings']==['services'] and
          probe.marker not in json.dumps(result) and 'MARKER' not in json.dumps(result),'Supportausgabe abweichend.')
    print('Wartungsansicht mit signierter Sicherung und realem Wiederanlauf geprüft. Diagnose ohne Markierungen.')


def cleanup_trial(prefix,projects,cli):
    # Only ever remove resources of this randomly named rehearsal.
    check(re.fullmatch(r'oh-check-[0-9a-f]{14}',prefix),'Ungültige Testkennung.')
    names={prefix+'-'+stage for stage in ('source','failed','restore')}
    check(all(p.name in names and p.profile=='offline-test' for p in projects),
          'Fremdes Compose-Projekt in der Testbereinigung.')
    errors=[]
    for p in projects:
        if cli(*p.cmd('down','--volumes','--remove-orphans'),check=False):
            errors.append(p.name)
    # Include partial installs where tagging succeeded before pinned.json was written.
    owned={prefix+'-bad:latest',prefix+'-source-app:latest'}
    for stage in ('failed','restore'):
        owned.update(f'{prefix}-{stage}-{service}:latest' for service in (*BASE,*EXTRA['offline-test']))
    images=cli('docker','image','ls','--format','{{.Repository}}:{{.Tag}}',capture=True)
    for tag in sorted(owned.intersection(images.splitlines())):
        if cli('docker','image','rm',tag,check=False):
            errors.append(tag)
    check(not errors,'Docker-Testbereinigung unvollständig: '+', '.join(errors))


def trial(temp):
    root=Path.cwd()
    check(root==temp/'source' and not (root/'.env').exists(),'Ausschließlich in neuer Testkopie ausführen.')
    with socket.socket() as a,socket.socket() as b:
        a.bind(('127.0.0.1',0))
        b.bind(('127.0.0.1',0))
        app,kc=a.getsockname()[1],b.getsockname()[1]
    from release_check import run as cli
    cli('./scripts/setup.sh',env={'OPENHEALTH_PORT':str(app),'KEYCLOAK_PORT':str(kc)})
    probe=Probe(app,kc)
    prefix='oh-check-'+secrets.token_hex(7)
    profile='offline-test'
    source=Project(root,prefix+'-source',profile)
    tag=prefix+'-bad:latest'
    for name in ('software','backup','approve'):
        run('node','scripts/signature.mjs','keygen',temp/(name+'.key'))
    for name in ('dump','config'):
        run('age-keygen','-o',temp/(name+'.identity'))
        run('age-keygen','-y','-o',temp/(name+'.recipients'),temp/(name+'.identity'))
    for name in ('store','replica','state','vault'):
        (temp/name).mkdir(mode=0o700)
    cfg=dict(root=str(root),env=str(source.env),project=source.name,profile=profile,lab=True,
             **{k:str(temp/k) for k in ('store','replica','state','release')},
             **{k:str(temp/v) for k,v in dict(releaseKey='software.key.pub',verifyKey='backup.key.pub',
                  signKey='backup.key',recipients='dump.recipients',configRecipients='config.recipients').items()})
    config=dict(line.split('=',1) for line in source.env.read_text().splitlines())
    check(config['SEED_DEMO']=='false','Unerwartete Demokonfiguration.')
    original_umask=os.umask(0o077)
    projects=[]
    try:
        projects.append(source)
        print('Isoliertes Compose-Projekt '+source.name)
        source.call('build','app')
        source.call('up','-d','--wait','--wait-timeout','300','--no-build')
        isolation(source)
        probe.login(config['ADMIN_PASSWORD'])
        probe.prepare()
        probe.rehearsal=probe.api('/rehearsals',dict(synthetic=True,profile=dict(site='Labor',devices='Docker',
            lead='Testleitung',source='Lernpraxis-Nord',risks='Standortprüfung offen')))
        pilot_exercise(probe)
        build(source,temp/'release',temp/'software.key')
        broken_update(source,temp,tag,temp/'software.key')
        print('Signiertes Offline-Paket und fehlerhafte Testmigration vorbereitet.')
        write_json(temp/'backup.json',cfg)
        info=json.loads(run('python3','-B','scripts/ops.py','backup','--config',temp/'backup.json'))
        print('Gemeinsamer Sicherungsstand, getrennter Eingang und erfolgreicher Neustart geprüft.')
        # The account is disabled AFTER the saved state. Do not query the
        # destroyed project for this information in the recovery phase.
        probe.login()
        blocked=probe.api('/users/'+probe.blocked_user,dict(active=False),method='PATCH')
        check(not blocked['active'],'Nachträgliche Kontosperre fehlgeschlagen.')
        rotate(source,temp)
        probe.verify()
        current=roster(source)
        check(not any(u['id']==probe.blocked_user for u in current['accounts']),'Sperre unwirksam.')
        write_json(temp/'active.json',current)
        print('Vollständiger Fall mit sechs Einheiten nach dem Schlüsselwechsel geprüft.')
        run('python3','-B','scripts/vault.py','--project',source.name,'--profile',profile,'--inbox',temp/'replica',
            '--vault',temp/'vault','--release-key',temp/'software.key.pub','--verify-key',temp/'backup.key.pub','--lab')
        # A corrupt generation must not replace the independently stored copy.
        bad=temp/'replica'/info['id']/'app.dump.age'
        bad.chmod(0o600)
        bad.write_bytes(b'broken')
        snap=temp/'vault'/info['id']
        check(digest(snap/bad.name)==info['files'][bad.name],'Unabhängige Kopie verändert.')
        lost=seconds(info['snapshotAt'])
        source.call('down','--volumes','--rmi','local')
        projects.remove(source)
        write_json(temp/'sheet.json',dict(id=str(uuid4()),content='Testnachtrag B-01'))
        print(f'Verlustfenster bei Ausfall {lost:.1f} Sekunden. Quelldatenbanken entfernt.')
        authorize(snap,temp/'active.json',probe.user['id'],temp/'approve.key',temp/'approval')
        args=argparse.Namespace(snapshot=snap,profile=profile,verify_key=temp/'backup.key.pub',
                                identity=temp/'dump.identity',config_identity=temp/'config.identity',
                                release_key=temp/'software.key.pub',approval=temp/'approval',
                                approval_key=temp/'approve.key.pub',confirm=digest(snap/META),
                                accept=digest(temp/'candidate'/'release.json'),accept_rights=None)
        start=time.monotonic()
        for attempt in ('failed','restore'):
            args.candidate=temp/'candidate' if attempt=='failed' else None
            args.into=temp/attempt
            args.project=prefix+'-'+attempt
            if args.candidate:
                try:
                    recover(args,trial=True)
                except RuntimeError as err:
                    check(str(err)=='Compose-Schritt fehlgeschlagen: run','Fehler vor Migrationsprobe.')
                else:
                    raise RuntimeError('Fehlerhafte Migration akzeptiert.')
                failed=Project(args.into,args.project,profile)
                projects.append(failed)
                check(not failed.call('ps','-q'),'Fehlerhafter Stand läuft.')
                failed.call('up','-d','--wait','--no-build','--pull','never','db')
                check(failed.sql('db',"SELECT to_regclass('public.failure_probe') IS NULL AND (SELECT max(version) FROM schema_versions)=18")=='t',
                      'Migration nicht zurückgerollt.')
                failed.call('stop','db')
                print('Fehlerhafte Migration abgewiesen. Altes Schema erhalten. Keine Freigabe.')
            else:
                report=recover(args,trial=True)
                restored=Project(args.into,args.project,profile)
                projects.append(restored)
                check(report['blocked']==1 and report['blockedIdentities']==1,'Fehlender Abgleich späterer Sperren.')
                isolation(restored)
                probe.verify()
                users=probe.api('/users')
                check(any(u['id']==probe.blocked_user and not u['active'] for u in users),'Gesperrtes Konto reaktiviert.')
                print('Spätere Sperre in Praxis und Keycloak geprüft, früherer Datenschlüssel wieder lesbar.')
                print(f'Wiederaufbau ab Updateversuch einschließlich Rückweg und Anmeldung in {time.monotonic()-start:.1f} Sekunden.')
                print('Wiederaufbau des alten Pakets bis Betriebsbereitschaft',report['elapsedSeconds'],'Sekunden.')
                check(report['pilotPaused'] is True,'Pilotstatus fehlt im Wiederanlaufbericht.')
                pilot_return(probe)
                support_package(probe,temp,snap,report)
                rehearsal(probe,restored,temp)
    finally:
        # Only private, randomly named test projects, even if recovery failed.
        for stage in ('failed','restore'):
            target=temp/stage
            if (target/'.env').exists() and (target/'pinned.json').exists() and not any(p.root==target for p in projects):
                projects.append(Project(target,prefix+'-'+stage,profile))
        os.umask(original_umask)
        try:
            cleanup_trial(prefix,projects,cli)
        finally:
            for directory in (temp/'vault').glob('*'):
                if directory.is_dir():
                    directory.chmod(0o700)
                    if directory.name=='packages':
                        for child in directory.iterdir():
                            child.chmod(0o700)
