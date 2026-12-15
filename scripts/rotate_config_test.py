"""Private configuration handoff after a verified offline key rotation."""
import json
import runpy
import secrets
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from offline import Project

install = runpy.run_path(str(Path(__file__).with_name('rotate-config.py')))['install']


class RotationConfigTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        (self.root/'pinned.json').write_text('{}')
        self.project = Project(self.root, 'test-copy', 'offline-test')
        self.key = self.root/'new.key'
        self.old = secrets.token_hex(32)
        self.new = secrets.token_hex(32)
        self.original = 'OTHER=1\r\nOPENHEALTH_DATA_KEY='+self.old+'\r\nLAST=2'
        self.project.env.write_bytes(self.original.encode())
        self.project.env.chmod(0o600)
        self.key.write_text(self.new+'\n')
        self.key.chmod(0o600)
        self.status = 'complete'

        def simulated(p, *args, data=None):
            self.assertIn(str(self.root/'pinned.json'), p.cmd(*args))
            if args[0] == 'config':
                value = p.env.read_text().split('OPENHEALTH_DATA_KEY=')[1].splitlines()[0]
                return json.dumps({'services':{'app':{'environment':{'OPENHEALTH_DATA_KEY':value}}}}).encode()
            self.assertEqual(args[-2:], ('dist/server/rotate.js','--status'))
            self.assertNotIn(self.new, str(args))
            self.assertEqual(data, self.key.read_bytes())
            return json.dumps({'status':self.status}).encode()
        context = patch.object(Project, 'call', simulated)
        context.start()
        self.addCleanup(context.stop)

    def test_only_key_changes_and_permissions_remain_private(self):
        self.assertEqual(install(self.project,self.key), {'status':'updated'})
        self.assertEqual(self.project.env.read_bytes(), self.original.replace(self.old,self.new).encode())
        self.assertEqual(stat.S_IMODE(self.project.env.stat().st_mode), 0o600)
        self.assertEqual(list(self.root.glob('.env.rotation-*')), [])

    def test_incomplete_or_insecure_fails_without_replacing_config(self):
        for status in ('ready','paused','unknown'):
            self.status = status
            with self.assertRaises(RuntimeError):
                install(self.project,self.key)
        self.status = 'complete'
        self.key.chmod(0o644)
        with self.assertRaises(RuntimeError):
            install(self.project,self.key)
        self.key.chmod(0o600)
        self.key.write_text(self.new+'\nOTHER=1\n')
        with self.assertRaises(RuntimeError):
            install(self.project,self.key)
        self.assertEqual(self.project.env.read_bytes(), self.original.encode())

    def test_rename_error_cleans_private_candidate(self):
        with patch('os.replace', side_effect=OSError()), self.assertRaises(OSError):
            install(self.project,self.key)
        self.assertEqual(self.project.env.read_bytes(), self.original.encode())
        self.assertEqual(list(self.root.glob('.env.rotation-*')), [])
