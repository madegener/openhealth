"""Small signed laboratory release. No mounts, host installation or Docker calls."""
import hashlib
import io
import json
import shutil
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import offline
import os_image as image
import release_check


REPORT = """Volume Id    : Debian 13.8.0 arm64 n
El Torito catalog  : 1029  1
El Torito boot img :   1  UEFI  y   none  0x0000  0x00   7744        1030
System area summary: MBR cyl-align-all
'/EFI/boot/bootaa64.efi'
"""


class Media(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.work = Path(temp.name)
        root = cls.work/'src'
        root.mkdir()
        release_check.sources(root, True)
        cls.media = cls.work/'medium'
        folder = cls.media/'openhealth'
        (folder/'tools').mkdir(parents=True)
        cls.root = folder/'release'
        key = cls.work/'lab.key'
        cls.pub = cls.work/'lab.key.pub'
        offline.run('node', offline.HERE/'signature.mjs', 'keygen', key)
        project = offline.Project(root, 'oh-media', 'local')
        inputs = offline.run('node', 'scripts/build-inputs.mjs', cwd=root)
        version = json.loads((root/'package.json').read_bytes())['version']
        cls.contract = json.dumps({'version': version, 'schema': 17}).encode()
        raw = b'{"os":"linux","architecture":"arm64"}'
        cls.identity = 'sha256:' + hashlib.sha256(raw).hexdigest()
        run = offline.run

        def container(*cmd, **kw):
            if cmd[0] != 'docker':
                return run(*cmd, **kw)
            if cmd[1:3] == ('image', 'inspect'):
                return cls.identity.encode()
            if cmd[1:3] == ('image', 'save'):
                with tarfile.open(cmd[4], 'w') as archive:
                    for name, data in [('manifest.json', b'[{"Config":"config.json"}]'), ('config.json', raw)]:
                        info = tarfile.TarInfo(name)
                        info.size = len(data)
                        archive.addfile(info, io.BytesIO(data))
                return b''
            return cls.contract if cmd[-1] == 'contract' else inputs

        with patch.object(project, 'config', return_value={s:{} for s in project.services}), \
                patch('offline.run', side_effect=container):
            digest = offline.build(project, cls.root, key)
        for name, data in image.tools(cls.root).items():
            (folder/'tools'/name).write_bytes(data)
        offline.write_json(folder/'media.json', dict(kind='openhealth-os', format=1, arch='arm64', version=version,
            debianSha256='a'*64, releaseSha256=digest, bootRecord=image.boot_report(REPORT, 'arm64')))

    def test_boot_record(self):
        for report in [REPORT.replace('UEFI  y','UEFI  n'), REPORT.replace('MBR','other'),
                       REPORT.replace('bootaa64','bootx64'), REPORT.replace('catalog','other')]:
            with self.assertRaises(RuntimeError):
                image.boot_report(report, 'arm64')
        with self.assertRaises(RuntimeError):
            image.boot_report(REPORT, 'amd64')
        amd = REPORT.replace('arm64', 'amd64').replace('bootaa64', 'bootx64').replace('MBR', 'MBR GPT')
        self.assertTrue(image.boot_report(amd, 'amd64')['gpt'])

    def test_invalid_images_and_stage(self):
        with self.assertRaisesRegex(RuntimeError, 'Zielarchitektur'):
            image.package(self.root, self.pub, 'amd64')
        with self.assertRaisesRegex(RuntimeError, 'Kennungen'):
            image.image_archives(self.root/'images.tar', {'app':'sha256:' + '0'*64}, 'arm64')
        with patch('offline.release', return_value={'profile':'https','source':{}}), self.assertRaises(RuntimeError):
            image.package(self.root, self.pub, 'arm64')
        with patch.object(image, 'xorriso') as xorriso:
            with self.assertRaisesRegex(RuntimeError, 'SHA-256'):
                image.verify(self.pub, 'a'*64, self.pub)
            with self.assertRaisesRegex(RuntimeError, 'belegt'):
                image.build(self.pub, 'a'*64, 'arm64', self.root, self.pub, self.pub)
            xorriso.assert_not_called()

    def test_reject_modified_media_and_external_key_inside_medium(self):
        clone = self.work/'clone'
        shutil.copytree(self.media, clone)
        entry = clone/'openhealth/tools/os_image.py'
        original = entry.read_bytes()
        entry.write_bytes(b'changed')
        with self.assertRaisesRegex(RuntimeError, 'Prüfwerkzeuge'):
            image.contents(clone/'openhealth', self.pub)
        entry.write_bytes(original)
        (clone/'openhealth/release/images.tar').write_bytes(b'changed')
        with self.assertRaisesRegex(RuntimeError, 'Prüfsumme'):
            image.contents(clone/'openhealth', self.pub)
        foreign = self.work/'foreign'
        offline.run('node', offline.HERE/'signature.mjs', 'keygen', foreign)
        with self.assertRaisesRegex(RuntimeError, 'Signatur'):
            image.contents(self.media/'openhealth', self.work/'foreign.pub')
        with self.assertRaisesRegex(RuntimeError, 'getrennt'):
            image.install(clone, clone/'openhealth/release/LICENSE', self.work/'never')
        self.assertFalse((self.work/'never').exists())

    def test_install_exclusive_target_no_start_and_fresh_secrets(self):
        run = offline.run
        calls = []

        def simulate(*cmd, **kw):
            if cmd[0] != 'docker':
                return run(*cmd, **kw)
            calls.append(cmd)
            return self.contract if cmd[-1] == 'contract' else b''

        with patch('offline.run', side_effect=simulate), patch('os_image.run', side_effect=simulate), \
                patch('platform.system', return_value='Linux'), patch('platform.machine', return_value='aarch64'):
            first = self.work/'first'
            result = image.install(self.media, self.pub, first)
            self.assertFalse(result['started'])
            initial = offline.private(first/'.env').read_bytes()
            self.assertIn(b'SEED_DEMO=false', initial)
            self.assertEqual((first/'scripts/setup.sh').read_bytes(), (self.work/'src/scripts/setup.sh').read_bytes())
            with self.assertRaisesRegex(RuntimeError, 'Neues Ziel'):
                image.install(self.media, self.pub, first)
            self.assertEqual(initial, (first/'.env').read_bytes())
            second = self.work/'second'
            image.install(self.media, self.pub, second)
            self.assertNotEqual(initial, (second/'.env').read_bytes())
            links = json.loads((first/'pinned.json').read_bytes())['services']
            self.assertEqual(set(links), set(offline.BASE))
            self.assertTrue(all(v['pull_policy'] == 'never' for v in links.values()))
            self.assertFalse(any('up' in c for c in calls))


if __name__ == '__main__':
    unittest.main()
