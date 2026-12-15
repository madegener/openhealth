"""Coordinated backups. No recovery identities are needed on the source host."""
import fcntl
import json
import os
import secrets
import re
import ssl
import subprocess as sp
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from host import expiry, trust
from offline import (ENV, Project, check, digest, manifest, private, publish, put_once,
                     regular, release, run, runtime_files, signer, write_json)
import tarfile

DUMPS={'db':('openhealth','app.dump.age',['sessions','oidc_flows']),
       'auth-db':('keycloak','keycloak.dump.age',['offline_client_session','offline_user_session','jgroups_ping','cluster_event'])}
META='snapshot.json'


def utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z')


def seconds(timestamp):
    return (datetime.now(timezone.utc)-datetime.fromisoformat(timestamp.replace('Z','+00:00'))).total_seconds()


def stream(first,second):
    # Both exit statuses matter. A truncated dump can still be valid age ciphertext.
    with sp.Popen(first,env=ENV,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.DEVNULL) as reader:
        try:
            end=sp.run(second,env=ENV,stdin=reader.stdout,stdout=sp.DEVNULL,stderr=sp.DEVNULL,timeout=3600)
            reader.stdout.close()
            check(reader.wait(timeout=60)==0 and end.returncode==0,'Datenstrom unvollständig oder ungültig.')
        finally:
            reader.stdout.close()
            if reader.poll() is None:
                reader.kill()


def files(profile):
    return ['app.dump.age','keycloak.dump.age','config.age']+(['certificates.age'] if profile=='https' else [])


def signed_snapshot(path,key,profile,expected=None):
    value=manifest(path,META,key,files(profile))
    check(value['kind']=='openhealth-snapshot' and value['profile']==profile and
          (not expected or value['id']==expected),'Falsche Sicherung oder falsches Profil.')
    if profile=='https':
        check(re.fullmatch('[0-9a-f]{64}', value.get('caSha256','')), 'CA-Fingerabdruck fehlt.')
    return value


def certificate(p,expected=None):
    # Read from the same named volume as the tar operation. Never export the key.
    pem=p.call('run','--rm','--no-deps','--pull','never','-T','--entrypoint','sh','https','-ec',
               'cd /data/caddy/pki/authorities/local && test -s root.key && cat root.crt').decode('ascii')
    _,cert,fingerprint=trust(pem)
    expiry(cert)
    check(expected is None or expected==fingerprint,'CA im Ersatzsystem weicht von der Sicherung ab.')
    return fingerprint,ssl.DER_cert_to_PEM_cert(ssl.PEM_cert_to_DER_cert(pem))


def check_volumes(p,service,item):
    required={'db':('/var/lib/postgresql/data','pgdata'),'auth-db':('/var/lib/postgresql/data','authdata'),
              'https':('/data','certificates')}
    if service in required:
        dest,suffix=required[service]
        check(any(m['Destination']==dest and m['Type']=='volume' and m['Name']==p.name+'_'+suffix
                  for m in item['Mounts']),'Falsches Datenvolume: '+service)


def notification(alarm,status):
    # Never use a shell, put secrets or patient data in the status, or log stderr from external tools.
    if alarm:
        path=regular(Path(alarm))
        check(path.is_absolute() and path.stat().st_uid in (0,os.geteuid()) and not path.stat().st_mode & 0o022,
              'Alarmprogramm nicht vertrauenswürdig.')
        run(str(path),data=json.dumps(status).encode(),timeout=20,label='Lokaler Alarmkanal ausgefallen.')


def persist(state,status):
    name=state/('.status-'+secrets.token_hex(8))
    write_json(name,status)
    os.replace(name,state/'latest.json')


def recipient_keys(file):
    values={s.strip() for s in regular(file).read_text().splitlines() if s.strip() and not s.lstrip().startswith('#')}
    check(values and all(s.startswith('age1') and s.isalnum() and s==s.lower() for s in values),'Native age-Empfänger erforderlich.')
    run('age','-R',file,data=b'OpenHealth')
    return values


def paths(cfg):
    names=('root','env','store','replica','state','release','releaseKey','signKey','verifyKey','recipients','configRecipients')
    check(all(Path(cfg[k]).is_absolute() for k in names),'Absolute Pfade erforderlich.')
    return {k:Path(cfg[k]) for k in names}


def verify_running(p,meta,folder):
    cfg=p.config()
    containers=p.containers()
    check(meta['profile']==p.profile,'Falsches Betriebsprofil.')
    for service,item in containers.items():
        check_volumes(p,service,item)
        check(item['Image']==meta['images'][service] and item['State'].get('Health',{}).get('Status','healthy')=='healthy',
              'Nicht bereiter Dienst oder falscher Softwarestand: '+service)
        actual=dict(s.split('=',1) for s in item['Config']['Env'])
        check(all(actual.get(k)==str(v) for k,v in cfg[service].get('environment',{}).items()),
              'Konfiguration weicht vom laufenden Dienst ab: '+service)
        required={v['target']:Path(v['source']).resolve() for v in cfg[service].get('volumes',[]) if v['type']=='bind'}
        for mount in item['Mounts']:
            if mount['Type']=='bind':
                src=Path(mount['Source'].removeprefix('/host_mnt/').lstrip('/'))
                actual_src=Path('/').joinpath(src).resolve()
                check(not mount['RW'] and actual_src.is_relative_to(p.root) and
                      required.pop(mount['Destination'],None)==actual_src,'Fremder Bind-Mount.')
        check(not required,'Laufzeit-Mount fehlt.')
    with tarfile.open(folder/'runtime.tar','r:') as tar:
        check(sorted(tar.getnames())==runtime_files(p.root) and all(tar.extractfile(m).read()==regular(p.root/m.name).read_bytes()
              for m in tar),'Laufzeitdateien geändert. Neues Paket erforderlich.')
    check(p.sql('db',"SELECT to_regclass('public.openhealth_key_rotation') IS NULL")=='t','Schlüsselwechsel läuft.')
    check(p.sql('db','SELECT max(version) FROM schema_versions')==str(meta['contract']['schema']),'Datenbankschema abweichend.')
    return cfg['app']['environment']['SEED_DEMO']=='true'


def resume(p):
    p.call('up','-d','--wait','--wait-timeout','300','--pull','never','--no-build')
    p.containers()


@contextmanager
def outage(p,stopped):
    # The first stop drains app requests while its provider is still available.
    try:
        for service in (*p.services[4:],'app','keycloak'):
            p.call('stop','-t','5' if service=='local-test-client' else '90',service)
            cid=p.call('ps','-a','-q',service).decode()
            check(run('docker','inspect','--format','{{.State.Status}}:{{.State.ExitCode}}',cid)
                  in ((b'exited:0',b'exited:143',b'exited:137') if service=='local-test-client' else (b'exited:0',b'exited:143')),'Dienst wurde nicht sauber angehalten: '+service)
        for service in DUMPS:
            check(p.sql(service,"SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND backend_type='client backend'")=='0',
                  'Weitere Datenbankverbindung aktiv.')
        yield
    except BaseException:
        resume(p)
        raise
    else:
        if not stopped:
            resume(p)


def dump(p,tmp,recipients,config_recipients):
    for service,(name,out,exclude) in DUMPS.items():
        first=p.cmd('exec','-T',service,'pg_dump','-U',name,'-d',name,'-Fc','--no-owner','--no-acl',
                    *('--exclude-table-data=public.'+table for table in exclude))
        stream(first,['age','-R',recipients,'-o',tmp/out])
    run('age','-R',config_recipients,'-o',tmp/'config.age',private(p.env))
    if p.profile=='https':
        stream(p.cmd('run','--rm','--no-deps','--pull','never','-T','--entrypoint','tar','https','-C','/data','-cf','-','.'),
               ['age','-R',config_recipients,'-o',tmp/'certificates.age'])


def locked_backup(cfg,ps,p,hold=False):
    for path in (ps['store'],ps['replica']):
        check(path.is_dir() and not path.is_symlink(),'Sicherungsziel nicht eingehängt.')
    a,b=ps['store'].resolve(),ps['replica'].resolve()
    check(not a.is_relative_to(b) and not b.is_relative_to(a),'Getrennte Sicherungsziele erforderlich.')
    lab=cfg.get('lab') is True
    if not lab:
        check(a.stat().st_dev!=b.stat().st_dev and b.stat().st_dev!=p.root.stat().st_dev,
              'Die zweite Kopie benötigt ein anderes Dateisystem.')
        check(cfg.get('alarm') and Path(cfg['alarm']).is_absolute(),'Lokaler Alarm fehlt.')
    check(not recipient_keys(ps['recipients']).intersection(recipient_keys(ps['configRecipients'])),
          'Getrennte Empfänger für Daten und Konfiguration erforderlich.')
    check(digest(ps['verifyKey'])!=digest(ps['releaseKey']),'Getrennte Signaturschlüssel erforderlich.')
    with tempfile.TemporaryDirectory(dir=ps['state']) as test:
        challenge=Path(test)/'nonce'
        challenge.write_bytes(secrets.token_bytes(32))
        signer('sign',private(ps['signKey']),challenge)
        signer('verify',ps['verifyKey'],challenge)
    software=release(ps['release'],ps['releaseKey'])
    build=digest(ps['release']/'release.json')
    # Copy the large, immutable software package before the outage, once per release.
    for location in (a,b):
        put_once(ps['release'],location/'packages'/build,lambda path:release(path,ps['releaseKey'],build))
    test=verify_running(p,software,ps['release'])
    check(not lab or test or p.profile=='offline-test','Laboroption außerhalb eines Testsystems.')
    snapshot='oh-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(8)
    with tempfile.TemporaryDirectory(dir=a,prefix='.pending-') as name:
        tmp=Path(name)/'new'
        tmp.mkdir()
        with outage(p,hold):
            when=utc()
            ca=certificate(p)[0] if p.profile=='https' else None
            dump(p,tmp,ps['recipients'],ps['configRecipients'])
            info=dict(format=1,kind='openhealth-snapshot',id=snapshot,snapshotAt=when,project=p.name,
                      release=build,profile=p.profile,demo=test,lab=lab,
                      files={n:digest(tmp/n) for n in files(p.profile)})
            if ca:
                info['caSha256']=ca
            write_json(tmp/META,info)
            signer('sign',private(ps['signKey']),tmp/META)
            def validate(path):
                check(signed_snapshot(path,ps['verifyKey'],p.profile,snapshot)==info,'Kopie stimmt nicht überein.')
            validate(tmp)
            for file in tmp.iterdir():
                file.chmod(0o400)
            publish(tmp,a/snapshot)
            put_once(a/snapshot,b/snapshot,validate)
            validate(b/snapshot)
    return info


def backup(cfg,hold=False):
    ps=paths(cfg)
    p=Project(ps['root'],cfg['project'],cfg['profile'],ps['env'])
    state=ps['state']
    state.mkdir(parents=True,exist_ok=True)
    with (state/'running.lock').open('a') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            os.utime(lock.fileno())
        except BlockingIOError:
            notification(cfg.get('alarm'),dict(project=p.name,ok=False,reason='overlap'))
            raise RuntimeError('Sicherung läuft bereits.')
        status=dict(format=1,project=p.name,ok=False,attemptedAt=utc())
        try:
            if (state/'latest.json').exists():
                old=json.loads(regular(state/'latest.json',16384).read_bytes())
                if old.get('project')==p.name:
                    status.update({k:old[k] for k in ('lastSuccess','snapshotAt','snapshot','replica') if k in old})
            info=locked_backup(cfg,ps,p,hold)
            status.update(ok=True,snapshotAt=info['snapshotAt'],snapshot=info['id'],lastSuccess=utc(),replica=True,lab=info['lab'])
            persist(state,status)
            return info
        except BaseException:
            status['ok']=False
            try:
                persist(state,status)
            finally:
                notification(cfg.get('alarm'),status)
            raise
