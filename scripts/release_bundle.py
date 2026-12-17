"""Offline source handoff. No checkouts, package managers or network access on the reading side."""
import hashlib
import json
import re
import stat
import tarfile
import tempfile
import zipfile
from pathlib import Path

from offline import BUILDER, HANDOFF, MIB, RUNTIME, check, digest, manifest, private, publish, regular, signer, write_json

ROOT_FILES = ('.dockerignore', '.env.example', '.gitignore', 'Caddyfile', 'Dockerfile', 'LICENSE',
              'README.md', 'ROADMAP.md', 'SECURITY.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'CHANGELOG.md',
              'compose.yaml', 'compose.https.yaml', 'compose.ai.yaml', 'compose.ocr.yaml', 'compose.community.yaml', 'compose.offline-test.yaml', 'compose.hmv.yaml',
              'package.json', 'package-lock.json', 'tsconfig.json', 'tsconfig.server.json', 'tsconfig.tests.json', 'vite.config.ts')
EXTENSIONS = {
    '.github': ('.yml','.yaml'),
    'docs': ('.md','.json','.yaml','.yml','.ts'),
    'keycloak': ('.json','.css','.sh','.properties','.svg','.ftl','.png','.woff2','.js','.html','.ico'),
    'modules': ('.md','.json','.yaml','.yml'),
    'scripts': ('.py','.sh','.mjs','.ts','.service','.timer','.cron'),
    'server': ('.ts','.md','.json'),
    'shared': ('.ts','.json'),
    'web': ('.ts','.tsx','.js','.webmanifest','.html','.css','.svg','.woff2','.png','.ico')
}
SOURCES = (*ROOT_FILES,*EXTENSIONS)
REQUIRED = {*ROOT_FILES,*RUNTIME,'scripts/setup.sh','scripts/backup.example.json','scripts/build-inputs.mjs',
            'scripts/release_bundle.py','docs/wiederanlauf.md','docs/releasepaket.md','docs/wartung.md',
            'server/index.ts','modules/physiotherapy/manifest.json','web/index.html','keycloak/openhealth-realm.json'}
INPUTS = {'package.json','package-lock.json','LICENSE','tsconfig.json','tsconfig.server.json','tsconfig.tests.json',
          'vite.config.ts','docs/examples/umzug.json','docs/examples/modulprobe.ts','scripts/build-inputs.mjs'}
HEADINGS = ('Umfang','Änderungen','Migration','Rückweg','Bekannte Grenzen','Wartung')
LIMIT = 64*MIB


LAB_FILES = {'docs/dmp-prueffaelle.json', 'docs/dmp-schema-bericht.json', 'shared/dmp-sources.json'}


def allowed(name):
    if name in LAB_FILES:
        return True
    if name in ROOT_FILES or name in ('scripts/backup.example.json','docs/heilmittelverordnung.sha256'):
        return True
    path = Path(name)
    if path.suffix in ('.json','.yaml','.yml') and not (
        name.startswith(('docs/examples/','modules/','.github/workflows/','server/openapi-')) or
        name=='keycloak/openhealth-realm.json'
    ):
        return False
    return (len(path.parts)>1 and str(path)==name and path.suffix in EXTENSIONS.get(path.parts[0],())
            and all(re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*',part) and
                    part not in ('node_modules','__pycache__','backups','output') for part in path.parts[1:]))


def source_files(root):
    """Select only distribution paths. Never follow links to deployment material."""
    for name in ROOT_FILES:
        yield name, regular(root/name,8*MIB)
    for folder in EXTENSIONS:
        directory = root/folder
        check(not directory.is_symlink() and directory.is_dir(),'Quellverzeichnis fehlt oder ist verlinkt.')
        for path in sorted(directory.rglob('*')):
            check(not path.is_symlink(),'Verknüpfung im Quellverzeichnis.')
            name = path.relative_to(root).as_posix()
            if allowed(name) and path.is_file():
                yield name, regular(path,8*MIB)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def app_inputs(sources):
    return {name:sha(content) for name,content in sources.items() if name in INPUTS or
            name=='docs/examples/country-approval.json' or
            name.startswith(('server/','shared/','web/','modules/','docs/examples/country/'))}


def validate_sources(sources):
    # Older, signed source attachments did not ship the optional OCR service.
    required = REQUIRED - {'compose.ocr.yaml','compose.community.yaml','compose.hmv.yaml'}
    check(required<=sources.keys() and INPUTS<=sources.keys(),'Auslieferung unvollständig.')
    if 'modules/hmv/manifest.json' in sources:
        check({'compose.hmv.yaml','docs/heilmittelverordnung.sha256','scripts/hmv-data.py',
               'scripts/hmv_update.py','scripts/hmv_xml.py'} <= sources.keys(),
              'Heilmittelprofil, Import oder Prüfsummen fehlen.')
    if 'shared/dmp.ts' in sources:
        check(LAB_FILES | {'scripts/dmp_data.py', 'scripts/dmp-kit.mjs', 'scripts/dmp-roundtrip.mjs',
                           'scripts/dmp-browser.mjs', 'web/dmp.test.ts', 'web/src/DmpLab.tsx'} <= sources.keys(),
              'DMP-Labor oder geprüfte Nachweisdateien fehlen.')
    for content in sources.values():
        check(not re.search(rb'-----BEGIN [A-Z ]*PRIVATE KEY-----|AGE-SECRET-KEY-1[A-Z0-9]{50}',content),
              'Privates Schlüsselmaterial in den Quelldateien.')
    defaults = {'OPENHEALTH_PORT':'3000', 'KEYCLOAK_PORT':'8080', 'SEED_DEMO':'false',
                'OPENHEALTH_IDLE_SECONDS':'300', 'KC_BOOTSTRAP_ADMIN_USERNAME':'bootstrap'}
    for line in sources['.env.example'].decode().splitlines():
        if line.strip() and not line.lstrip().startswith('#'):
            key,sep,value = line.partition('=')
            check(sep and value==defaults.get(key,''), 'Konfigurationsvorlage enthält lokale Werte.')
    package = json.loads(sources['package.json'])
    if 'web/country-data.ts' in sources:
        profiles = {f'docs/examples/country/{country}-{version}.json'
                    for country in ('de','xz') for version in ('1.0.0','1.1.0','1.1.1')}
        check(profiles | {'docs/examples/country-approval.json','docs/examples/country/country.schema.json'}
              <= sources.keys(), 'Landesmodule unvollständig.')
    if not re.match(r'^(?:0\.|1\.[012]\.)',package['version']):
        check({'compose.ocr.yaml','scripts/ocr-container.sh','scripts/ocr-service.py'}<=sources.keys(),
              'OCR-Quellen unvollständig.')
    if not re.match(r'^(?:0\.|1\.[0-5]\.)',package['version']):
        check('compose.community.yaml' in sources, 'Community-Konfiguration fehlt.')
    lock = json.loads(sources['package-lock.json'])
    check(package['name']==lock['name']=='openhealth' and package['version']==lock['version']
          and all(package[k]==lock['packages'][''][k] for k in ('name','version','license','dependencies','devDependencies')),
          'Anwendung und Lockdatei passen nicht zusammen.')
    notes = sources['CHANGELOG.md'].decode().strip().split('\n## ')
    check(notes[0].partition('\n')[0]=='# OpenHealth '+package['version'] and
          tuple(chapter.partition('\n')[0] for chapter in notes[1:])==HEADINGS and
          all(chapter.partition('\n')[2].strip() for chapter in notes[1:]),
          'Versionshinweise fehlen oder passen nicht zum Paket.')
    return package,lock['packages']


def npm_integrity(packages,path):
    # npm ships bundled dependencies inside the declaring package's tarball.
    # Never present the tarball digest as a separate hash of the nested module.
    spec = packages[path]
    if spec.get('integrity'):
        return dict(integrity=spec['integrity'])
    owner,_,name = path.rpartition('/node_modules/')
    parent = packages.get(owner,{})
    bundled = parent.get('bundleDependencies')
    check(spec.get('inBundle') is True and owner and isinstance(bundled,list)
          and name in bundled and parent.get('integrity'),
          'npm-Integritätsnachweis fehlt für '+path)
    return dict(integrity=None,bundledIn=owner,bundleIntegrity=parent['integrity'])


def inventory(sources,images):
    package,packages = validate_sources(sources)
    modules = []
    npm = []
    for path,spec in sorted(packages.items()):
        if not path:
            continue
        name = path.rsplit('node_modules/',1)[-1]
        direct = path=='node_modules/'+name and name in (package['dependencies'] | package['devDependencies'])
        npm.append(dict(path=path,name=spec.get('name',name),version=spec['version'],direct=direct,
                        development=spec.get('dev',False),optional=spec.get('optional',False),
                        license=spec.get('license'),**npm_integrity(packages,path)))
    for path,data in sorted(sources.items()):
        if re.fullmatch('modules/[^/]+/manifest.json',path):
            spec = json.loads(data)
            modules.append(dict(path=path,id=spec['id'],version=spec['version'],sha256=sha(data)))
    # Separate declared tags (including optional profiles) from the IDs actually shipped.
    declarations = {name:re.findall(r'^(?:FROM | +image: )([^\s]+)',data.decode(),re.MULTILINE)
                    for name,data in sorted(sources.items()) if name=='Dockerfile' or name.startswith('compose.')}
    return dict(format=1,kind='openhealth-components',application={k:package[k] for k in ('name','version','license','engines')},
                files=len(sources),npm=npm,modules=modules,declaredImages=declarations,packagedImages=images)


def summary(report,folder):
    return dict(version=report['application']['version'],sha256=digest(folder/'source.zip'),
                files=report['files'],modules=len(report['modules']),npm=len(report['npm']))


def prepare(root,target,images=None,inputs=None):
    sources = {}
    total = 0
    with zipfile.ZipFile(target/'source.zip','x') as out:
        for name,path in source_files(root):
            data = path.read_bytes()
            total += len(data)
            check(total<=LIMIT and len(sources)<2000,'Quellstand zu groß.')
            sources[name] = data
            file = zipfile.ZipInfo(name)
            file.create_system = 3
            mode = 0o755 if path.stat().st_mode & 0o111 else 0o644
            file.external_attr = (stat.S_IFREG | mode)<<16
            out.writestr(file,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    if images is not None:
        check(inputs==app_inputs(sources),'App-Image und Quellstand weichen ab. Neu bauen.')
    report = inventory(sources,images or {})
    write_json(target/'components.json',report)
    (target/'CHANGELOG.md').write_bytes(sources['CHANGELOG.md'])
    return summary(report,target)


def verify(folder,expected,images=None):
    """Only read signed files, never extract or run code from the handoff."""
    sources = {}
    total = 0
    try:
        with zipfile.ZipFile(regular(folder/'source.zip',LIMIT+MIB)) as archive:
            for item in archive.infolist():
                total += item.file_size
                check(allowed(item.filename) and stat.S_ISREG(item.external_attr>>16) and
                      item.filename not in sources and item.compress_type==zipfile.ZIP_DEFLATED and
                      0<item.file_size<=8*MIB and total<=LIMIT and len(sources)<2000,'Ungültige Quellbeilage.')
                sources[item.filename] = archive.read(item)
    except zipfile.BadZipFile as err:
        raise RuntimeError('Quellarchiv beschädigt.') from err
    report = inventory(sources,images or {})
    check(json.loads(regular(folder/'components.json',8*MIB).read_bytes())==report and
          sources['CHANGELOG.md']==regular(folder/'CHANGELOG.md',8*MIB).read_bytes() and
          summary(report,folder)==expected,'Quellen, Versionshinweise und Komponentenliste weichen ab.')
    if images is not None:
        check(all(sources[name]==regular(folder/name,8*MIB).read_bytes() for name in ('LICENSE','package-lock.json')),
              'Lizenz oder Abhängigkeiten abweichend.')
        remaining = {*RUNTIME,BUILDER,*(s for s in sources if s.startswith('keycloak/theme/openhealth/') or s=='scripts/maintenance.py')}
        try:
            with tarfile.open(folder/'runtime.tar','r:') as runtime:
                for item in runtime:
                    check(item.isfile() and item.name in remaining and item.size==len(sources[item.name])
                          and runtime.extractfile(item).read()==sources[item.name],'Laufzeit und Quellstand weichen ab.')
                    remaining.remove(item.name)
                check(not remaining,'Laufzeit unvollständig.')
        except tarfile.TarError as err:
            raise RuntimeError('Laufzeitarchiv beschädigt.') from err


def inspect_source(folder,key):
    info = manifest(folder,'source.json',key,HANDOFF)
    check(info['kind']=='openhealth-source','Kein OpenHealth-Quellpaket.')
    verify(folder,info['source'])
    return dict(sha256=digest(folder/'source.json'),source=info['source'])


def build_source(root,output,key):
    output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent,prefix='.source-') as name:
        target = Path(name)/'new'
        target.mkdir()
        source = prepare(root,target)
        meta = target/'source.json'
        write_json(meta,dict(format=1,kind='openhealth-source',source=source,
                             files={f:digest(target/f) for f in HANDOFF}))
        signer('sign',private(key),meta)
        result = inspect_source(target,Path(str(key)+'.pub'))
        publish(target,output)
        return result
