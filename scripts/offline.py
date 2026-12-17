"""Operations shared by the independent release builder and recovery host."""
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess as sp
import tarfile
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENV = {key:os.environ[key] for key in ('HOME','PATH','LANG','TMPDIR','XDG_RUNTIME_DIR','DOCKER_CONFIG') if key in os.environ}
MIB = 1024*1024
BASE = ('app','db','auth-db','keycloak')
EXTRA = {'local': (), 'https': ('https',), 'offline-test': ('local-test-client',)}
RUNTIME = ('scripts/ops.py','scripts/recovery.py','scripts/offline.py','scripts/snapshot.py',
           'scripts/exit_export.py','scripts/exit_reader.py','scripts/host.py','scripts/host_report.py','scripts/vault.py','scripts/signature.mjs',
           'scripts/rotate-config.py','scripts/keycloak-admin.mjs','scripts/alarm.py',
           'compose.yaml','compose.https.yaml','compose.offline-test.yaml','Caddyfile',
           'scripts/init-db.sh','keycloak/init-db.sh','keycloak/start.sh','keycloak/openhealth-realm.json')
FILES = ('runtime.tar','images.tar','package-lock.json','LICENSE')
HANDOFF = ('source.zip','components.json','CHANGELOG.md')
BUILDER = 'scripts/release_bundle.py'


def check(ok, message):
    if not ok:
        raise RuntimeError(message)


def run(*cmd, data=None, out=sp.PIPE, timeout=1800, label=None, cwd=None):
    result = sp.run(cmd, input=data, stdin=sp.DEVNULL if data is None else None, stdout=out,
                    stderr=sp.PIPE, cwd=cwd, timeout=timeout, env=ENV)
    check(result.returncode == 0, label or 'Schritt fehlgeschlagen: ' + str(cmd[0]))
    return result.stdout.strip() if result.stdout is not None else b''


def regular(file, limit=None):
    info=file.lstat()
    check(stat.S_ISREG(info.st_mode) and info.st_size>0 and (limit is None or info.st_size<=limit),
          'Datei fehlt, ist ein Link, leer oder zu groß: '+file.name)
    return file


def private(path):
    check(regular(path).stat().st_mode & 0o077 == 0,'Private Datei benötigt Modus 0600.')
    return path


def digest(path):
    h=hashlib.sha256()
    with regular(path).open('rb') as src:
        for chunk in iter(lambda:src.read(MIB),b''):
            h.update(chunk)
    return h.hexdigest()


def durable(folder):
    for path in [*folder.iterdir(),folder]:
        if not path.is_symlink() and (path.is_file() or path.is_dir()):
            fd=os.open(path,os.O_RDONLY)
            try:
                os.fsync(fd)
            finally:
                os.close(fd)


def write_json(path, value):
    with path.open('x') as out:
        json.dump(value,out,sort_keys=True,indent=2,ensure_ascii=False)
        out.write('\n')
        out.flush()
        os.fsync(out.fileno())


def signer(operation, key, file):
    if operation=='verify':
        regular(file,8*MIB)
        regular(Path(str(file)+'.sig'),64)
    run('node',HERE/'signature.mjs',operation,key,file,str(file)+'.sig',label='Signatur oder Signaturschlüssel ungültig.')


def manifest(root,name,key,names):
    check(not root.is_symlink() and root.is_dir(),'Kein reguläres Archivverzeichnis.')
    meta=root/name
    signer('verify',key,meta)
    values=json.loads(meta.read_bytes())
    expected=values['files']
    check(values['format']==1 and set(expected)==set(names),'Unerwartetes Archivformat.')
    check({f.name for f in root.iterdir()}=={name,name+'.sig',*names},'Dateibestand des Archivs abweichend.')
    check(all(digest(root/n)==v for n,v in expected.items()),'Prüfsumme stimmt nicht mit Signatur überein.')
    return values


def publish(temp, target):
    check(not target.exists() and not target.is_symlink(),'Ziel bereits belegt.')
    durable(temp)
    temp.rename(target)
    fd=os.open(target.parent,os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def put_once(source,target,validate):
    """Versioned artifacts are never replaced, even if a previous copy is broken."""
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists() or target.is_symlink():
        validate(target)
        return
    with tempfile.TemporaryDirectory(dir=target.parent,prefix='.transfer-') as name:
        temp=Path(name)/'new'
        shutil.copytree(source,temp,symlinks=True)
        validate(temp)
        for f in temp.iterdir():
            f.chmod(0o400)
        publish(temp,target)


def uid(value):
    check(bool(re.fullmatch('[a-z0-9][a-z0-9_-]{1,61}',value)),'Ungültiger Projektname.')
    return value


class Project:
    def __init__(self,root,project,profile,env_file='.env'):
        self.root=Path(root).resolve()
        self.env=self.root/env_file
        self.name=uid(project)
        self.profile=profile
        self.services=BASE+EXTRA[profile]
        self.files=['compose.yaml']
        if profile!='local':
            self.files.append('compose.'+profile+'.yaml')
        if (self.root/'pinned.json').exists():
            self.files.append('pinned.json')

    def cmd(self,*args,extra=None):
        files=self.files+([extra] if extra else [])
        return ['docker','compose','--project-directory',str(self.root),'-p',self.name,'--env-file',str(self.env),
                *(arg for path in files for arg in ('-f',str(self.root/path))),*args]

    def call(self,*args,extra=None,**kw):
        return run(*self.cmd(*args,extra=extra),label='Compose-Schritt fehlgeschlagen: '+args[0],**kw)

    def config(self):
        return json.loads(self.call('config','--format','json'))['services']

    def sql(self,service,sql):
        db='openhealth' if service=='db' else 'keycloak'
        return self.call('exec','-T',service,'psql','-XAtq','-v','ON_ERROR_STOP=1','-U',db,'-d',db,data=sql.encode()).decode()

    def app(self,mode,data=None):
        return json.loads(self.call('run','--rm','--no-deps','--pull','never','-T','app','node','dist/server/recovery.js',mode,
                                   data=json.dumps(data).encode() if data is not None else None))

    def containers(self):
        ids=self.call('ps','-q').decode().splitlines()
        check(ids,'Dienste sind nicht gestartet.')
        values=json.loads(run('docker','inspect',*ids))
        check(len(values)==len(self.services),'Unerwartete Anzahl an Diensten.')
        by_name={v['Config']['Labels']['com.docker.compose.service']:v for v in values}
        check(set(by_name)==set(self.services),'Dienst oder Profil fehlt.')
        return by_name


def runtime_files(root):
    theme=root/'keycloak'/'theme'/'openhealth'
    # Pre-1.0 installations contain only the original runtime set.
    additions=[name for name in (BUILDER,'scripts/maintenance.py') if (root/name).is_file()]
    return sorted([*RUNTIME,*additions,*(str(f.relative_to(root)) for f in theme.rglob('*') if f.is_file() and
                            f.suffix in ('.ftl','.css','.properties','.svg','.png','.woff2','.js','.html','.ico'))])


def extract(runtime,target):
    # No links, devices, duplicate paths or traversal, including on Python 3.10.
    with tarfile.open(runtime,'r:') as tar:
        seen=set()
        for m in tar:
            check(m.isfile() and m.size<8*MIB and m.name not in seen and len(seen)<500 and
                  (m.name in (*RUNTIME,BUILDER,'scripts/maintenance.py') or re.fullmatch(r'keycloak/theme/openhealth/[A-Za-z0-9/_.-]+',m.name))
                  and '..' not in m.name and str(Path(m.name))==m.name,'Ungültige Laufzeitdatei.')
            seen.add(m.name)
            dest=target/m.name
            dest.parent.mkdir(parents=True,exist_ok=True)
            with dest.open('xb') as f:
                shutil.copyfileobj(tar.extractfile(m),f)
            dest.chmod(0o755 if m.name.endswith('.sh') or m.name=='scripts/alarm.py' else 0o644)
            directory=dest.parent
            while directory!=target:
                directory.chmod(0o755)
                directory=directory.parent
        check(set(RUNTIME)<=seen,'Unvollständige Laufzeit.')


def build(project,output,key,app_image=None):
    from release_bundle import prepare,verify
    cfg=project.config()
    check(set(cfg)==set(project.services),'Nur Kernprofile sind paketierbar.')
    refs={s:(app_image if s=='app' and app_image else spec.get('image',project.name+'-'+s))
          for s,spec in cfg.items()}
    images={s:run('docker','image','inspect','--format','{{.Id}}',ref).decode() for s,ref in refs.items()}
    contract=json.loads(run('docker','run','--rm','--network','none','--pull','never',images['app'],
                            'node','dist/server/recovery.js','contract'))
    inputs=json.loads(run('docker','run','--rm','--network','none','--pull','never',images['app'],
                          'cat','inputs.json',label='App-Quellnachweis fehlt. Image mit aktuellem Dockerfile bauen.'))
    output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent,prefix='.package-') as folder:
        tmp=Path(folder)/'new'
        tmp.mkdir()
        source=prepare(project.root,tmp,images,inputs)
        check(source['version']==contract['version'],'App-Vertrag und Quellstand weichen ab.')
        with tarfile.open(tmp/'runtime.tar','w') as archive:
            for name in runtime_files(project.root):
                archive.add(regular(project.root/name),arcname=name,recursive=False)
        for name in ('package-lock.json','LICENSE'):
            shutil.copyfile(project.root/name,tmp/name)
        verify(tmp,source,images)
        # IDs instead of mutable image names, preserving local tags on the replacement host.
        run('docker','image','save','-o',tmp/'images.tar',*sorted(set(images.values())))
        meta=tmp/'release.json'
        write_json(meta,dict(format=1,kind='openhealth-release',contract=contract,profile=project.profile,images=images,
                             source=source,files={f:digest(tmp/f) for f in (*FILES,*HANDOFF)}))
        signer('sign',private(key),meta)
        signer('verify',Path(str(key)+'.pub'),meta)
        publish(tmp,output)
    return digest(output/'release.json')


def release(root,key,expected=None):
    from release_bundle import verify
    extended=(root/'source.zip').exists()
    meta=manifest(root,'release.json',key,(*FILES,*HANDOFF) if extended else FILES)
    check(meta['kind']=='openhealth-release' and (not expected or digest(root/'release.json')==expected),
          'Unpassender Softwarestand.')
    check(set(meta['images'])==set(BASE+EXTRA[meta['profile']]) and all(
        re.fullmatch('sha256:[0-9a-f]{64}',v) for v in meta['images'].values()),'Ungültige Image-Kennungen.')
    if extended:
        check(meta['source']['version']==meta['contract']['version'],'Versionsangaben uneinheitlich.')
        verify(root,meta['source'],meta['images'])
    else:
        check('source' not in meta and meta['contract']['version'].startswith('0.'),'Quellbeilage fehlt.')
    return meta


def install(root,meta,target,*,trial_project=None):
    if trial_project is not None:
        check(meta['profile']=='offline-test' and
              re.fullmatch(r'oh-check-[0-9a-f]{14}-(failed|restore)',trial_project),
              'Ungültiges Testprojekt für temporäre Image-Tags.')
    extract(root/'runtime.tar',target)
    for name in ('package-lock.json','LICENSE'):
        shutil.copyfile(root/name,target/name)
    run('docker','image','load','-i',root/'images.tar',out=sp.DEVNULL)
    services={}
    for service,identity in meta['images'].items():
        # A rehearsal must not create or remove tags owned by an actual recovery.
        tag=(trial_project+'-'+service+':latest' if trial_project is not None
             else 'openhealth-offline/'+service+':'+identity[7:])
        run('docker','image','tag',identity,tag)
        services[service]={'image':tag,'pull_policy':'never'}
    write_json(target/'pinned.json',{'services':services})
    check(json.loads(run('docker','run','--rm','--pull','never','--network','none',meta['images']['app'],
                         'node','dist/server/recovery.js','contract'))==meta['contract'],'Softwarevertrag stimmt nicht.')


def difference(before,after):
    a,b=before['contract'],after['contract']
    check(before['profile']==after['profile'] and a['api']==b['api'] and a['schema']<=b['schema'],
          'Inkompatibles Profil, API oder Schema.')
    for service,identity in before['images'].items():
        if service!='app':
            check(after['images'][service]==identity,'Datenbank-, Proxy- und Keycloak-Upgrades benötigen eine eigene Migration.')
    previous={p['id']:p for p in a['permissions']}
    return dict(previous=a['version'],candidate=b['version'],schema=[a['schema'],b['schema']],
                changedPermissions=[p for p in b['permissions'] if previous.get(p['id'])!=p],
                removedPermissions=sorted(set(previous)-{p['id'] for p in b['permissions']}),
                modules=b['modules'],dependenciesChanged=before['files']['package-lock.json']!=after['files']['package-lock.json'])
