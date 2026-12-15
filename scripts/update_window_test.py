"""Real detached Ed25519 signatures. Never load an image, deploy, or start Docker."""
import json
import shutil
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import update_window as window
from offline import BASE, FILES, HERE, digest, run, signer, write_json
from snapshot import META, files, utc


def shifted(seconds):
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).strftime('%Y-%m-%dT%H:%M:%SZ')


class StartWindow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name).resolve()
        for key in window.ANCHORS:
            run('node', HERE / 'signature.mjs', 'keygen', cls.root / key)
        cls.snapshot = cls.root / 'oh-example'
        cls.candidate = cls.root / 'candidate'
        cls.snapshot.mkdir()
        cls.previous = cls.package(cls.root / 'previous', '0.8', ['read'])
        (cls.root / 'packages').mkdir()
        (cls.root / 'previous').rename(cls.root / 'packages' / cls.previous)
        cls.accept = cls.package(cls.candidate, '0.9', ['read', 'write'])
        cls.removal = cls.package(cls.root / 'removal', '0.9', [])
        cls.unchanged = cls.package(cls.root / 'unchanged', '0.9', ['read'])
        for name in files('local'):
            (cls.snapshot / name).write_bytes(b'synthetic')
        cls.confirm = cls.signed(cls.snapshot / META, 'verify_key', dict(
            format=1, kind='openhealth-snapshot', profile='local', snapshotAt=utc(),
            project='source', id=cls.snapshot.name, release=cls.previous,
            files={f: digest(cls.snapshot / f) for f in files('local')}))
        cls.approval = cls.root / 'clearance'
        cls.signed(cls.approval, 'approval_key', dict(
            format=1, kind='openhealth-clearance', reviewed=utc(), snapshot=cls.confirm,
            owner='synthetic', roster=dict(project='source')))
        for name in ('identity', 'config'):
            identity = cls.root / name
            identity.write_text(name)
            identity.chmod(0o600)

    @classmethod
    def signed(cls, path, key, data):
        write_json(path, data)
        signer('sign', cls.root / key, path)
        return digest(path)

    @classmethod
    def package(cls, folder, version, rights):
        folder.mkdir()
        for name in FILES:
            (folder / name).write_bytes(b'synthetic')
        return cls.signed(folder / 'release.json', 'release_key', dict(
            format=1, kind='openhealth-release', profile='local',
            files={f: digest(folder / f) for f in FILES},
            images={name: 'sha256:' + 'a' * 64 for name in BASE},
            contract=dict(api=1, schema=12, version=version, modules=[],
                          permissions=[dict(id=name, requires=[]) for name in rights])))

    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=self.root)
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.into = self.folder / 'replacement'
        self.plan = self.folder / 'window.json'
        self.options = dict(profile='local', project='replacement', into=self.into, window=self.plan,
                            snapshot=self.snapshot, candidate=self.candidate, approval=self.approval)
        for key in window.ANCHORS:
            self.options[key] = self.root / (key + '.pub')
        self.actions = dict(check={}, run=dict(identity=self.root / 'identity', config_identity=self.root / 'config'),
                            approve=dict(start=shifted(0), end=shifted(1400), key=self.root / 'window_key',
                                         confirm=self.confirm, accept=self.accept, accept_rights=self.accept))
        mock = patch.object(window.ops, 'execute', return_value=dict(
            project='replacement', snapshot=self.confirm, software=self.accept))
        self.restore = mock.start()
        self.addCleanup(mock.stop)

    def call(self, operation, **changes):
        argv = [operation]
        if operation == 'run':
            argv.append('--isolated-host')
        for key, value in {**self.options, **self.actions[operation], **changes}.items():
            if value is not None:
                argv.extend(['--' + key.replace('_', '-'), str(value)])
        return window.execute(window.arguments(argv))

    def test_check_and_restore_once(self):
        approval = self.call('approve')
        self.assertEqual(self.call('check')['status'], 'ready')
        self.restore.assert_not_called()
        self.assertFalse(self.into.exists())
        self.assertEqual(self.call('run')['window'], approval['window'])
        forwarded = self.restore.call_args.args[0]
        self.assertEqual(forwarded.operation, 'restore')
        self.assertEqual(forwarded.into, self.into)
        self.assertEqual(forwarded.confirm, self.confirm)
        self.assertEqual(forwarded.accept_rights, self.accept)
        self.assertNotEqual(forwarded.candidate, self.candidate)
        with self.assertRaisesRegex(RuntimeError, 'verbraucht'):
            self.call('run')
        self.restore.assert_called_once()

    def test_failure_consumes_admission_and_no_automatic_fallback(self):
        self.call('approve')
        self.restore.side_effect = RuntimeError('Abbruch Wiederanlauf')
        with self.assertRaisesRegex(RuntimeError, 'Abbruch Wiederanlauf'):
            self.call('run')
        with self.assertRaisesRegex(RuntimeError, 'verbraucht'):
            self.call('run')
        self.restore.assert_called_once()

    def test_unapproved_or_wrong_rights_and_digest(self):
        for changes in (dict(accept_rights=None), dict(accept_rights=self.previous), dict(accept=self.previous),
                        dict(confirm=self.previous), dict(project='source'),
                        dict(candidate=self.root / 'removal', accept=self.removal, accept_rights=None),
                        dict(candidate=self.root / 'unchanged', accept=self.unchanged, accept_rights=self.unchanged)):
            with self.subTest(**changes), self.assertRaises(RuntimeError):
                self.call('approve', **changes)
        self.assertFalse(self.plan.exists())
        self.call('approve', candidate=self.root / 'unchanged', accept=self.unchanged, accept_rights=None)
        self.assertIsNone(self.call('check', candidate=self.root / 'unchanged')['accept_rights'])

    def test_replacement_inputs_and_target_are_bound(self):
        self.call('approve')
        other = self.folder / 'other'
        self.signed(other, 'approval_key', dict(json.loads(self.approval.read_bytes()), owner='other'))
        for changes in (dict(project='other'), dict(into=self.folder / 'other-target'),
                        dict(approval=other), dict(candidate=self.root / 'removal'),
                        dict(config_identity=self.root / 'identity')):
            with self.subTest(**changes), self.assertRaises(RuntimeError):
                self.call('run', **changes)
        self.into.symlink_to(self.folder / 'missing')
        with self.assertRaisesRegex(RuntimeError, 'belegt'):
            self.call('run')
        self.restore.assert_not_called()

    def test_invalid_key_window_and_payload(self):
        with self.assertRaisesRegex(RuntimeError, 'Vertrauensanker'):
            self.call('approve', window_key=self.root / 'approval_key.pub')
        with self.assertRaisesRegex(RuntimeError, 'Signatur'):
            self.call('approve', key=self.root / 'release_key')
        self.call('approve')
        copy = Path(shutil.copytree(self.candidate, self.folder / 'copy'))
        (copy / 'images.tar').write_bytes(b'different')
        with self.assertRaisesRegex(RuntimeError, 'Prüfsumme'):
            self.call('run', candidate=copy)
        self.plan.write_bytes(self.plan.read_bytes().replace(b'replacement', b'other'))
        with self.assertRaisesRegex(RuntimeError, 'Signatur'):
            self.call('run')
        self.restore.assert_not_called()

    def test_bounds_and_early_timer(self):
        for changes in (dict(end=shifted(3700)), dict(start=shifted(1600)), dict(start=shifted(-100))):
            with self.subTest(**changes), self.assertRaises(RuntimeError):
                self.call('approve', **changes)
        self.call('approve', start=shifted(120))
        self.assertEqual(self.call('check')['status'], 'waiting')
        with patch.object(window, 'copy_package') as copy, self.assertRaisesRegex(RuntimeError, 'noch nicht'):
            self.call('run')
        copy.assert_not_called()
        self.restore.assert_not_called()
        self.assertFalse(list(self.folder.glob('*.used')))
        plan = dict(start=shifted(120), end=shifted(180))
        self.assertEqual(window.timing(plan, utc(), window.instant(plan['start'])), 'ready')
        with self.assertRaisesRegex(RuntimeError, 'abgelaufen'):
            window.timing(plan, utc(), window.instant(plan['end']))

    def test_competing_reservation_does_not_replace_receipt(self):
        marker = window.target(self.into, '0' * 64)
        window.reserve(marker, '0' * 64)
        before = marker.read_bytes()
        with self.assertRaises(FileExistsError):
            window.reserve(marker, '1' * 64)
        self.assertEqual(marker.read_bytes(), before)
