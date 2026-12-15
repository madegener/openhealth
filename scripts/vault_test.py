"""Small signed fixtures, no real data, no Docker or decryption keys."""
import shutil
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import offline
import snapshot
import vault


class VaultTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        home = self.home = Path(directory.name)
        repo = self.repo = home/'vault'
        inbox = self.inbox = home/'inbox'
        for folder in (inbox, repo):
            folder.mkdir(mode=0o700)
        self.software = home/'software'
        self.snapshot = home/'snapshot'
        for private in (self.software, self.snapshot):
            offline.run('node', offline.HERE/'signature.mjs', 'keygen', private)
        self.args = vault.arguments(['--inbox',str(inbox),'--vault',str(repo),'--profile','https',
            '--project','openhealth-demo','--release-key',str(home/'software.pub'),
            '--verify-key',str(home/'snapshot.pub'),'--lab','--reserve-mib','0'])
        build = inbox/'package'
        build.mkdir()
        for filename in offline.FILES:
            (build/filename).write_bytes(filename.encode())
        release = dict(format=1, kind='openhealth-release', profile='https', contract={'version':'0.9.0-alpha.1'},
                       images={s:'sha256:'+'1'*64 for s in offline.BASE+offline.EXTRA['https']},
                       files={name:offline.digest(build/name) for name in offline.FILES})
        offline.write_json(build/'release.json', release)
        offline.signer('sign', self.software, build/'release.json')
        self.release = offline.digest(build/'release.json')
        self.package = inbox/'packages'/self.release
        self.package.parent.mkdir()
        build.rename(self.package)
        self.first = self.create('1')

    def create(self, tag, age=snapshot.utc, payload=b'example'):
        path = self.inbox/('oh-20261215T000000Z-'+tag*16)
        path.mkdir()
        for name in snapshot.files('https'):
            (path/name).write_bytes(payload+name.encode())
        data = dict(format=1, kind='openhealth-snapshot', profile='https', id=path.name, release=self.release,
                    snapshotAt=age(), project='openhealth-demo', demo=True, lab=True, caSha256='a'*64,
                    files={name:offline.digest(path/name) for name in snapshot.files('https')})
        offline.write_json(path/snapshot.META, data)
        offline.signer('sign', self.snapshot, path/snapshot.META)
        return path

    def test_pulls_complete_snapshots_deduplicates_and_retains(self):
        second = self.create('2')
        result = vault.pull(self.args)
        self.assertTrue(result['ok'])
        self.assertEqual(result['added'], 2)
        self.assertEqual(len(list((self.repo/'packages').iterdir())),1)
        data = self.repo/self.first.name/'app.dump.age'
        self.assertEqual(data.read_bytes(), (self.first/'app.dump.age').read_bytes())
        self.assertEqual(stat.S_IMODE(data.stat().st_mode),0o400)
        self.assertEqual(stat.S_IMODE(data.parent.stat().st_mode),0o500)
        self.first.rename(self.home/'removed')
        result = vault.pull(self.args)
        self.assertTrue(result['ok'])
        self.assertEqual((result['added'],result['checked']),(0,1))
        self.assertTrue(data.is_file())
        self.assertTrue((self.repo/second.name/'config.age').is_file())

    def test_incremental_rechecks_latest_and_full_audit_catches_old_damage(self):
        second = self.create('2')
        self.assertTrue(vault.pull(self.args)['ok'])
        (self.first/'app.dump.age').write_bytes(b'damaged')
        self.args.incremental = True
        status = vault.pull(self.args)
        self.assertTrue(status['ok'])
        self.assertEqual(status['checked'],1)
        self.args.incremental = False
        self.assertFalse(vault.pull(self.args)['ok'])
        self.args.incremental = True
        (second/'app.dump.age').write_bytes(b'changed')
        self.assertFalse(vault.pull(self.args)['ok'])

    def test_refuses_collision_even_with_new_valid_signature(self):
        self.assertTrue(vault.pull(self.args)['ok'])
        target = self.repo/self.first.name/'config.age'
        old = target.read_bytes()
        self.first.rename(self.home/'previous')
        self.create('1', payload=b'other')
        self.assertFalse(vault.pull(self.args)['ok'])
        self.assertEqual(target.read_bytes(), old)

    def test_tampering_does_not_prevent_later_valid_snapshot(self):
        (self.first/'app.dump.age').write_bytes(b'unexpected')
        second = self.create('2')
        result = vault.pull(self.args)
        self.assertFalse(result['ok'])
        self.assertEqual((result['added'],result['errors']), (1,1))
        self.assertTrue((self.repo/second.name).exists())
        self.assertFalse((self.repo/self.first.name).exists())

    def test_wrong_trust_anchor_or_incomplete_https_set(self):
        self.args.verify_key, self.args.release_key = self.args.release_key, self.args.verify_key
        self.assertFalse(vault.pull(self.args)['ok'])
        self.args.verify_key, self.args.release_key = self.args.release_key, self.args.verify_key
        (self.first/'certificates.age').unlink()
        self.assertFalse(vault.pull(self.args)['ok'])
        self.assertFalse((self.repo/self.first.name).exists())

    def test_never_follows_input_links_or_replaces_even_an_empty_target(self):
        secret = self.first/'config.age'
        saved = self.home/'source'
        secret.rename(saved)
        secret.symlink_to(saved)
        self.assertFalse(vault.pull(self.args)['ok'])
        secret.unlink()
        saved.rename(secret)
        (self.repo/self.first.name).mkdir()
        self.assertFalse(vault.pull(self.args)['ok'])
        candidate = self.home/'candidate'
        candidate.mkdir()
        with self.assertRaises(OSError):
            vault.seal(candidate,self.repo/self.first.name)
        self.assertTrue(candidate.exists())

    def test_detects_software_corruption_and_refuses_same_device_or_nested_target(self):
        (self.package/'images.tar').write_bytes(b'changed')
        self.assertFalse(vault.pull(self.args)['ok'])
        self.assertFalse((self.repo/self.first.name).exists())
        self.args.lab = False
        with self.assertRaises(RuntimeError):
            vault.pull(self.args)
        self.args.lab = True
        self.args.vault = self.inbox/'inside'
        self.args.vault.mkdir(mode=0o700)
        with self.assertRaises(RuntimeError):
            vault.pull(self.args)

    def test_previous_target_damage_is_reported_without_replacement(self):
        self.assertTrue(vault.pull(self.args)['ok'])
        target = self.repo/self.first.name/'keycloak.dump.age'
        target.chmod(0o600)
        target.write_bytes(b'changed')
        target.chmod(0o400)
        self.assertFalse(vault.pull(self.args)['ok'])
        self.assertEqual(target.read_bytes(), b'changed')

    def test_missing_input_or_stale_snapshot_reports_error(self):
        self.first.rename(self.home/'old')
        self.assertFalse(vault.pull(self.args)['ok'])
        self.create('2',age=lambda:'2020-01-01T10:00:00Z')
        result = vault.pull(self.args)
        self.assertFalse(result['ok'])
        self.assertEqual(result['added'],1)
        self.assertFalse(result['fresh'])

    def test_insufficient_space_never_publishes_partial_target(self):
        with patch.object(shutil,'disk_usage',return_value=type('Disk',(),{'free':0})()):
            self.assertFalse(vault.pull(self.args)['ok'])
        self.assertFalse((self.repo/self.first.name).exists())


if __name__ == '__main__':
    unittest.main()
