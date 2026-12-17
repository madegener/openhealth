"""Docker lifecycle regression tests. No daemon or deployed databases required."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import offline
import release_check
from resilience_trial import cleanup_trial


class DockerCleanup(unittest.TestCase):
    prefix = 'oh-check-1234567890abcd'

    def test_interrupted_database_test(self):
        def fake(*cmd, **kwargs):
            if cmd[:2] == ('docker', 'run'):
                raise KeyboardInterrupt
            if cmd[:2] == ('docker', 'ps'):
                return 'abc'

        with patch('release_check.run', side_effect=fake) as run:
            with self.assertRaises(KeyboardInterrupt):
                release_check.database_tests()
            args = run.call_args_list[0].args
            self.assertIn('--rm', args)
            self.assertEqual(args[args.index('--tmpfs')+1], '/var/lib/postgresql/data:rw,size=2g')
            name = args[args.index('--name')+1]
            self.assertRegex(name, '^oh-release-[0-9a-f]{20}$')
            run.assert_called_with('docker', 'rm', '--force', '--volumes', name)

    def test_cleanup_is_scoped_and_reports_errors_after_attempting_all(self):
        projects = [offline.Project(Path.cwd(), self.prefix+'-'+stage, 'offline-test')
                    for stage in ('failed', 'restore')]
        tags = [self.prefix+'-failed-app:latest', self.prefix+'-restore-db:latest',
                self.prefix+'-bad:latest', self.prefix+'-source-app:latest']
        unrelated = ['openhealth-offline/app:old', 'oh-check-00000000000000-restore-app:latest',
                     self.prefix+'-restore-app:custom']
        def fake(*cmd, **kwargs):
            if 'ls' in cmd:
                return '\n'.join(tags+unrelated)
            return int(projects[0].name in cmd)

        cli = Mock(side_effect=fake)
        with self.assertRaisesRegex(RuntimeError, projects[0].name):
            cleanup_trial(self.prefix, projects, cli)
        for p in projects:
            cli.assert_any_call(*p.cmd('down','--volumes','--remove-orphans'),check=False)
        self.assertCountEqual([c.args[-1] for c in cli.call_args_list if 'rm' in c.args], tags)

    def test_refuse_foreign_project(self):
        cli = Mock()
        with self.assertRaises(RuntimeError):
            cleanup_trial(self.prefix, [offline.Project(Path.cwd(),'openhealth-demo','local')], cli)
        cli.assert_not_called()

    def test_only_trial_installs_use_temporary_tags(self):
        identity = 'sha256:'+'1'*64
        for project,tag in [(None, 'openhealth-offline/app:'+identity[7:]),
                            (self.prefix+'-restore', self.prefix+'-restore-app:latest')]:
            with tempfile.TemporaryDirectory() as path, patch('offline.extract'), \
                    patch('offline.shutil.copyfile'), patch('offline.run',return_value=b'{}') as run:
                root = Path(path)
                meta = {'profile':'offline-test','images':{'app':identity},'contract':{}}
                offline.install(root,meta,root,trial_project=project)
                run.assert_any_call('docker','image','tag',identity,tag)
                self.assertIn(tag, (root/'pinned.json').read_text())
        with self.assertRaises(RuntimeError):
            offline.install(root,dict(meta,profile='local'),root,trial_project=self.prefix+'-failed')
