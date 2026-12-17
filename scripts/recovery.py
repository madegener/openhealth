"""Fresh-volume recovery. No traffic is published until release checks finish."""
import json
import re
import shutil
import subprocess as sp
import tempfile
import time
from pathlib import Path
from host import EXPECTED, domains, public_endpoint, read_env, trust
from offline import (MIB, Project, check, digest, difference, install, private, regular,
                     release, run, signer, uid, write_json)
from snapshot import DUMPS, META, certificate, files, resume, seconds, signed_snapshot, stream, utc

# Opaque account identifiers and role/grant fingerprints only. Excludes names,
# passwords, credential material and the content of all patient records.
LOCAL = """
SELECT coalesce(json_agg(json_build_object(
    'id',u.id,'subject',u.oidc_sub,'admin',EXISTS(SELECT 1 FROM user_roles WHERE role_id='admin' AND user_id=u.id),
    'scope',encode(sha256(convert_to(jsonb_build_array(u.oidc_issuer,u.team_only,u.coverage_only,
       (SELECT jsonb_agg(jsonb_build_array(r.id,r.permissions) ORDER BY r.id) FROM access_roles r
          JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=u.id),
       (SELECT jsonb_agg(id ORDER BY id) FROM coverage_grants WHERE user_id=u.id AND revoked_at IS NULL),
       (SELECT jsonb_agg(id ORDER BY id) FROM treatment_access WHERE user_id=u.id AND revoked_at IS NULL)
    )::text,'UTF8')),'hex')) ORDER BY u.id),'[]') FROM users u WHERE u.active
"""
IDENTITIES = """
SELECT coalesce(json_agg(json_build_object('id',u.id,'realm',r.name,
    'scope',encode(sha256(convert_to(jsonb_build_array(
       (SELECT jsonb_agg(jsonb_build_array(id,type,created_date) ORDER BY id) FROM credential WHERE user_id=u.id),
       (SELECT jsonb_agg(role_id ORDER BY role_id) FROM user_role_mapping WHERE user_id=u.id)
    )::text,'UTF8')),'hex')) ORDER BY u.id),'[]')
FROM user_entity u JOIN realm r ON r.id=u.realm_id
WHERE u.enabled AND u.service_account_client_link IS NULL AND r.name IN ('openhealth','master')
"""


def roster(p):
    return {'format':1,'kind':'openhealth-roster','project':p.name,'observed':utc(),
            'accounts':json.loads(p.sql('db',LOCAL)),'identities':json.loads(p.sql('auth-db',IDENTITIES))}


def restrictions(current,approved,owner):
    # Only reduce rights. A removed privilege or enrollment change also
    # requires re-approval on the replacement host, never silent reactivation.
    check(all(i in approved['identities'] for i in current['identities'] if i['realm']=='master'),
          'Abweichung bei Master-Konten. Isoliert mit autorisierter Administration klären.')
    active={i['id'] for i in current['identities'] if i['realm']=='openhealth' and i in approved['identities']}
    valid=[u for u in current['accounts'] if u in approved['accounts'] and (not u['subject'] or u['subject'] in active)]
    check(any(u['admin'] and u['id']==owner and u['subject'] in active for u in valid),
          'Freigebende Leitung fehlt oder Rechte abweichend.')
    retained={u['subject'] for u in valid}
    return ([u['id'] for u in current['accounts'] if u not in valid],
            [u['id'] for u in current['identities'] if u['realm']=='openhealth' and u['id'] not in retained])


def authorize(source,record,owner,key,out):
    info=json.loads(regular(source/META,MIB).read_bytes())
    allowed=json.loads(private(record).read_bytes())
    check(allowed['kind']=='openhealth-roster' and allowed['project']==info['project'],'Falsches Projekt.')
    restrictions(allowed,allowed,owner)
    write_json(out,dict(format=1,kind='openhealth-clearance',owner=owner,reviewed=utc(),
                        snapshot=digest(source/META),roster=allowed))
    signer('sign',private(key),out)


def decision(path,pub,snapshot,project):
    signer('verify',pub,path)
    decision=json.loads(path.read_bytes())
    check(decision['format']==1 and decision['kind']=='openhealth-clearance' and decision['snapshot']==snapshot
          and decision['roster']['project']==project and 0<=seconds(decision['reviewed'])<=3600,
          'Freigabe veraltet, fehlt oder gehört zu einer anderen Sicherung.')
    return decision


def verify_copy(source,profile,key,identity,config_identity,tmp):
    # Freeze all ciphertext under a private parent before verification. An
    # operator changing the original medium can no longer swap the input.
    check(not source.is_symlink() and source.is_dir(),'Ungültige Quelle.')
    check(digest(private(identity))!=digest(private(config_identity)),'Zwei getrennte Identitäten erforderlich.')
    check({n.name for n in source.iterdir()}==set(files(profile)+[META,META+'.sig']),'Unvollständige Sicherung.')
    for f in files(profile)+[META,META+'.sig']:
        shutil.copyfile(regular(source/f),tmp/f)
    meta=signed_snapshot(tmp,key,profile,source.name)
    check(re.fullmatch('[0-9a-f]{64}',meta['release']) and seconds(meta['snapshotAt'])>=0,
          'Unplausibler Softwarestand oder Sicherungszeitpunkt.')
    for f in files(profile):
        run('age','-d','-i',identity if f.endswith('.dump.age') else config_identity,tmp/f,
            out=sp.DEVNULL,label='Entschlüsselung fehlgeschlagen.')
    return meta


def ensure_empty(project):
    uid(project)
    for args in (['ps','-aq'],['volume','ls','-q'],['network','ls','-q']):
        check(not run('docker',*args,'--filter','label=com.docker.compose.project='+project),
              'Zielprojekt ist nicht leer. Eigenen neuen Namen verwenden.')
    for suffix in ('pgdata','authdata','certificates'):
        check(not run('docker','volume','ls','-q','--filter','name=^'+project+'_'+suffix+'$'),
              'Zielvolume existiert bereits.')


def restore_dumps(p,tmp,identity,config_identity):
    p.call('up','-d','--wait','--no-build','--pull','never','db','auth-db')
    for service in DUMPS:
        check(p.sql(service,"SELECT count(*) FROM pg_tables WHERE schemaname='public'")=='0','Zieldatenbank belegt.')
    for service,(name,f,_) in DUMPS.items():
        stream(['age','-d','-i',identity,tmp/f],
               p.cmd('exec','-T',service,'pg_restore','-U',name,'-d',name,'--no-owner','--no-acl',
                     '--single-transaction','--exit-on-error'))
    if p.profile=='https':
        stream(['age','-d','-i',config_identity,tmp/'certificates.age'],
               p.cmd('run','--rm','--no-deps','--pull','never','-T','--entrypoint','tar','https','-C','/data','-xf','-'))


def preflight(p,approval,snapshot,schema):
    p.app('prepare')
    disable,kc=restrictions(roster(p),approval['roster'],approval['owner'])
    result=p.app('apply',dict(disable=disable,owner=approval['owner'],snapshot=snapshot))
    check(result['blocked']==len(disable),'Sperrliste unvollständig.')
    pilot=result.get('pilotPaused')
    if schema>=12:
        check(type(pilot) is bool,'Status des Pilotbetriebs fehlt.')
    if kc:
        # Temporary Keycloak has no host ports, no proxy and no browser entry.
        # All account changes use the supported administrative interface.
        lockdown='quarantine.yaml'
        (p.root/lockdown).write_text('services:\n  keycloak:\n    restart: "no"\n    ports: !reset []\n')
        check(not json.loads(p.call('config','--format','json',extra=lockdown))['services']['keycloak'].get('ports'),
              'Nicht isolierter Kontendienst.')
        p.call('up','-d','--wait','--no-deps','--no-build','--pull','never','keycloak',extra=lockdown)
        check(p.app('disable',kc)['disabled']==len(kc),'Keycloak-Sperren unvollständig.')
        p.call('stop','-t','90','keycloak',extra=lockdown)
        p.call('rm','-f','keycloak',extra=lockdown)
    check(restrictions(roster(p),approval['roster'],approval['owner'])==([],[]),'Sperrprüfung fehlgeschlagen.')
    p.app('check')
    return len(disable),len(kc),pilot


def validate_candidate(old,new,candidate,accept,rights):
    diff=difference(old,new)
    check(accept==candidate,'Paketfingerabdruck nicht ausdrücklich bestätigt.')
    check(not (diff['changedPermissions'] or diff['removedPermissions']) or rights==candidate,
          'Zusätzliche, geänderte oder entfallende Rechte benötigen gesonderte Zustimmung.')
    return diff


def verify_https(p,meta):
    values=read_env(p.env,'test' if meta['demo'] else 'practice')
    values.setdefault('HTTPS_BIND','127.0.0.1')
    hosts,address=domains(values)
    context,_,_=trust((p.root/'openhealth-ca.crt').read_text('ascii'))
    # Compose marks Caddy running before it accepts TLS connections.
    for attempt in range(10):
        try:
            for name,host in zip(('app','keycloak'),hosts):
                public_endpoint(name,host,address,context,443)
            return
        except EXPECTED:
            if attempt==9:
                raise RuntimeError('HTTPS oder Keycloak-Aussteller weicht nach Wiederanlauf ab.') from None
            time.sleep(1)


def recover(args, *, trial=False):
    started=time.monotonic()
    keys=[args.verify_key,args.release_key,args.approval_key]
    check(len(set(map(digest,keys)))==3,'Getrennte Vertrauensanker für Sicherung, Software und Freigabe erforderlich.')
    check(not args.into.exists() and not args.into.is_symlink(),'Zielverzeichnis ist belegt.')
    with tempfile.TemporaryDirectory(prefix='openhealth-recovery-') as name:
        tmp=Path(name)
        meta=verify_copy(args.snapshot,args.profile,args.verify_key,args.identity,args.config_identity,tmp)
        snapshot=digest(tmp/META)
        check(args.confirm==snapshot,'Fingerabdruck der Sicherung nicht bestätigt.')
        check(meta['project']!=args.project,'Anderen Namen für das Ersatzsystem verwenden.')
        approval=decision(args.approval,args.approval_key,snapshot,meta['project'])
        old=args.snapshot.parent/'packages'/meta['release']
        software=release(old,args.release_key,meta['release'])
        selected=old
        if args.candidate:
            selected=args.candidate
            new=release(selected,args.release_key)
            validate_candidate(software,new,digest(selected/'release.json'),args.accept,args.accept_rights)
            software=new
        # Work only on verified private copies, including the Docker archive.
        target=tmp/'release'
        shutil.copytree(selected,target,symlinks=True)
        check(release(target,args.release_key)==software,'Offline-Paket während der Prüfung geändert.')
        ensure_empty(args.project)
        args.into.mkdir(mode=0o700,parents=True)
        install(target,software,args.into,trial_project=args.project if trial else None)
        run('age','-d','-i',args.config_identity,'-o',args.into/'.env',tmp/'config.age')
        (args.into/'.env').chmod(0o600)
        p=Project(args.into,args.project,args.profile)
        cfg=p.config()
        check((cfg['app']['environment']['SEED_DEMO']=='true')==meta['demo'],'Betriebsart abweichend.')
        check(set(cfg)==set(p.services),'Unpassendes Profil.')
        # This command never overwrites or removes old volumes, even on failure.
        try:
            restore_dumps(p,tmp,args.identity,args.config_identity)
            if p.profile=='https':
                _,pem=certificate(p,meta['caSha256'])
                with (p.root/'openhealth-ca.crt').open('x') as ca:
                    ca.write(pem)
            blocked,kc,pilot=preflight(p,approval,snapshot,software['contract']['schema'])
            check(seconds(approval['reviewed'])<=3600,'Freigabe während Wiederanlauf abgelaufen.')
            resume(p)
            if p.profile=='https':
                verify_https(p,meta)
            p.app('check')
        except BaseException:
            p.call('stop','-t','90')
            raise
        report=dict(project=p.name,snapshot=snapshot,software=digest(selected/'release.json'),snapshotAt=meta['snapshotAt'],
                    ageAtStartSeconds=round(seconds(meta['snapshotAt'])-(time.monotonic()-started),1),
                    elapsedSeconds=round(time.monotonic()-started,1),blocked=blocked,blockedIdentities=kc,
                    reviewed=approval['reviewed'],restoredAt=utc(),profile=p.profile,pilotPaused=pilot)
        write_json(p.root/'restore-report.json',report)
        return report
