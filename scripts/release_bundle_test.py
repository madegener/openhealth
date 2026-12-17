"""Small signed source and offline package fixtures, with no Docker daemon or operator keys."""
import json
from pathlib import Path
import secrets
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import offline
import release_bundle as bundle
import release_check


class ReleaseBundle(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.work = Path(folder.name)
        self.root = self.work/'src'
        self.root.mkdir()
        release_check.sources(self.root,True)
        self.out = self.work/'package'
        self.key = self.work/'key'
        self.pub = self.work/'key.pub'
        offline.run('node',offline.HERE/'signature.mjs','keygen',self.key)

    def test_bundled_dependency_identifies_the_archive_with_the_digest(self):
        root = 'node_modules/@example/parent'
        child = root+'/node_modules/@example/child'
        packages = {root:{'integrity':'sha512-test','bundleDependencies':['@example/child']},
                    child:{'inBundle':True}}
        self.assertEqual(bundle.npm_integrity(packages,child),
                         dict(integrity=None,bundledIn=root,bundleIntegrity='sha512-test'))
        self.assertEqual(bundle.npm_integrity(packages,root),dict(integrity='sha512-test'))
        for parent,dependency in [
                (packages[root],{}),
                (dict(integrity='sha512-test',bundleDependencies=['other']),packages[child]),
                (dict(bundleDependencies=['@example/child']),packages[child])]:
            with self.assertRaisesRegex(RuntimeError,'npm-Integritätsnachweis'):
                bundle.npm_integrity({root:parent,child:dependency},child)
        with self.assertRaisesRegex(RuntimeError,'npm-Integritätsnachweis'):
            bundle.npm_integrity({root:{'inBundle':True}},root)

    def test_signed_handoff_round_trip_and_exact_contents(self):
        marker = secrets.token_bytes(32)
        for name in ('.env','.env.demo','scripts/private.key','docs/roster.json.age','docs/roster.json',
                     'scripts/backup.json','server/patients.json','web/.env.local','shared/laborprofile.json'):
            (self.root/name).write_bytes(marker)
        result = bundle.build_source(self.root,self.out,self.key)
        self.assertEqual(result,bundle.inspect_source(self.out,self.pub))
        report = json.loads((self.out/'components.json').read_bytes())
        lock = json.loads((self.root/'package-lock.json').read_bytes())
        self.assertEqual(len(report['npm']),len(lock['packages'])-1)
        for component in report['npm']:
            spec = lock['packages'][component['path']]
            if component['integrity'] is None:
                self.assertTrue(spec['inBundle'])
                parent = lock['packages'][component['bundledIn']]
                self.assertIn(component['name'],parent['bundleDependencies'])
                self.assertEqual(component['bundleIntegrity'],parent['integrity'])
            else:
                self.assertEqual(component['integrity'],spec['integrity'])
        self.assertEqual(report['packagedImages'],{})
        self.assertEqual(result['source']['version'],lock['version'])
        self.assertEqual(result['source']['npm'],len(report['npm']))
        self.assertTrue(any(c['name']=='typescript' and c['direct'] and c['development'] for c in report['npm']))
        self.assertTrue(any(not c['direct'] for c in report['npm']))
        with zipfile.ZipFile(self.out/'source.zip') as archive:
            files = archive.namelist()
            self.assertTrue(bundle.LAB_FILES <= set(files))
            self.assertTrue({'docs/wiederanlauf.md','CONTRIBUTING.md','scripts/ops.py','scripts/setup.sh',
                             'server/index.ts','.env.example','web/index.html','LICENSE',
                             'compose.hmv.yaml','docs/heilmittelverordnung.sha256'}<=set(files))
            self.assertTrue(archive.getinfo('scripts/setup.sh').external_attr >> 16 & 0o111)
            self.assertTrue(all(marker not in archive.read(name) for name in files))
        copy = self.work/'repeat'
        self.assertEqual(result,bundle.build_source(self.root,copy,self.key))
        with self.assertRaises(RuntimeError):
            bundle.build_source(self.root,self.out,self.key)

    def test_lab_needs_manifests_and_test_sources(self):
        sources = dict(bundle.source_files(self.root))
        for missing in bundle.LAB_FILES | {'scripts/dmp_data.py', 'scripts/dmp-roundtrip.mjs'}:
            with self.subTest(missing=missing), self.assertRaisesRegex(RuntimeError, 'DMP-Labor'):
                bundle.validate_sources({k: v for k, v in sources.items() if k != missing})

    def test_hmv_module_needs_import_and_integrity_files(self):
        sources = dict(bundle.source_files(self.root))
        for missing in ['docs/heilmittelverordnung.sha256', 'compose.hmv.yaml', 'scripts/hmv_update.py']:
            with self.subTest(missing=missing), self.assertRaisesRegex(RuntimeError, 'Heilmittelprofil'):
                bundle.validate_sources({k: v for k, v in sources.items() if k != missing})

    def test_signed_handoff_rejects_tampering_and_wrong_anchor(self):
        result = bundle.build_source(self.root,self.out,self.key)
        offline.run('node',offline.HERE/'signature.mjs','keygen',self.work/'other')
        with self.assertRaises(RuntimeError):
            bundle.inspect_source(self.out,self.work/'other.pub')
        for name in (*offline.HANDOFF,'source.json','source.json.sig'):
            item = self.out/name
            original = item.read_bytes()
            item.write_bytes(original[:-1])
            with self.assertRaises(RuntimeError):
                bundle.inspect_source(self.out,self.pub)
            item.write_bytes(original)
        self.assertEqual(result,bundle.inspect_source(self.out,self.pub))
        (self.out/'extra').write_text('unexpected')
        with self.assertRaises(RuntimeError):
            bundle.inspect_source(self.out,self.pub)

    def test_resigned_but_incomplete_components_are_rejected(self):
        bundle.build_source(self.root,self.out,self.key)
        component = self.out/'components.json'
        data = json.loads(component.read_bytes())
        data['npm'].pop()
        component.write_text(json.dumps(data))
        meta = self.out/'source.json'
        info = json.loads(meta.read_bytes())
        info['files']['components.json'] = offline.digest(component)
        meta.write_text(json.dumps(info))
        (self.out/'source.json.sig').unlink()
        offline.signer('sign',self.key,meta)
        with self.assertRaisesRegex(RuntimeError,'Komponentenliste'):
            bundle.inspect_source(self.out,self.pub)

    def test_invalid_material_never_publishes(self):
        for name,data in [('CHANGELOG.md',b'wrong'),('.env.example',b'APP_DB_PASSWORD=secret'),
                          ('docs/wartung.md',b'-----BEGIN '+b'PRIVATE KEY-----')]:
            path = self.root/name
            old = path.read_bytes()
            path.write_bytes(data)
            with self.assertRaises(RuntimeError):
                bundle.build_source(self.root,self.out,self.key)
            self.assertFalse(self.out.exists())
            path.write_bytes(old)
        (self.root/'docs'/'linked.md').symlink_to(self.key)
        with self.assertRaises(RuntimeError):
            bundle.build_source(self.root,self.out,self.key)
        self.assertFalse(self.out.exists())

    def test_country_examples_are_part_of_the_application(self):
        sources = {n:p.read_bytes() for n,p in bundle.source_files(self.root)}
        inputs = bundle.app_inputs(sources)
        for name in ('docs/examples/country/de-1.0.0.json','docs/examples/country/xz-1.1.1.json',
                     'docs/examples/country-approval.json'):
            self.assertIn(name,inputs)
            incomplete = sources.copy()
            del incomplete[name]
            with self.assertRaisesRegex(RuntimeError,'Landesmodule'):
                bundle.validate_sources(incomplete)

    def test_full_package_checks_app_inputs_and_installs_verifier(self):
        project = offline.Project(self.root,'oh-source','local')
        computed = offline.run('node','scripts/build-inputs.mjs',cwd=self.root)
        inputs = json.loads(computed)
        version = json.loads((self.root/'package.json').read_bytes())['version']
        run = offline.run

        def simulated_docker(*cmd,**options):
            if cmd[0]!='docker':
                return run(*cmd,**options)
            if cmd[1:3]==('image','inspect'):
                return b'sha256:'+b'1'*64
            if cmd[1:3]==('image','save'):
                return cmd[4].write_bytes(b'image fixture')
            if cmd[-1]=='contract':
                return json.dumps(dict(version=version,schema=13)).encode()
            self.assertEqual(cmd[-1],'inputs.json')
            return json.dumps(inputs).encode()

        with patch.object(project,'config',return_value={k:{} for k in project.services}), \
             patch('offline.run',side_effect=simulated_docker):
            offline.build(project,self.out,self.key)
            inputs['server/index.ts']='0'*64
            with self.assertRaisesRegex(RuntimeError,'App-Image'):
                offline.build(project,self.work/'rejected',self.key)
        release = offline.release(self.out,self.pub)
        self.assertEqual(release['source']['version'],version)
        restored = self.work/'restored'
        restored.mkdir()
        offline.extract(self.out/'runtime.tar',restored)
        self.assertEqual(offline.runtime_files(restored),offline.runtime_files(self.root))
        result = json.loads(run('python3','-B','scripts/ops.py','inspect','--package',self.out,
                                '--release-key',self.pub,cwd=restored))
        self.assertEqual(result['source'],release['source'])
        (self.out/'source.zip').unlink()
        with self.assertRaises(RuntimeError):
            offline.release(self.out,self.pub)
