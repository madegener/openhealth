import json
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from host_report import Report
from maintenance import summary
from offline import run, signer, write_json, digest
from snapshot import files, META


class MaintenanceTest(unittest.TestCase):
    def setUp(self):
        host=Report('test','MARKER-Projekt')
        host.add('Speicher · MARKER-NAME','warning','MARKER-INHALT')
        host.add('MARKER-KEY','error','MARKER-PFAD')
        self.host=json.loads(host.json())
        self.latest=dict(format=1,project=host.data['project'],ok=False,lastSuccess='2025-02-02T10:06:00Z',
                         snapshotAt='2025-02-02T10:05:00Z',replica=True)

    def test_file_projection(self):
        result=summary(self.host,self.latest)
        self.assertNotIn('MARKER',json.dumps(result))
        self.assertFalse(result['lastRunOk'])
        self.assertEqual(result['warnings'],['storage'])
        self.assertEqual(result['errors'],['other'])
        self.assertIsNone(result['restore'])
        self.assertEqual(result['backupAt'],self.latest['snapshotAt'])
        with self.assertRaises(RuntimeError):
            summary(self.host,dict(self.latest,project='unrelated'))

    def test_restore_with_independent_snapshot_check(self):
        with TemporaryDirectory() as d:
            root=Path(d)
            key=root/'test.key'
            run('node',Path(__file__).parent/'signature.mjs','keygen',key)
            folder=root/'backup'
            folder.mkdir()
            hashes={}
            for name in files('local'):
                (folder/name).write_bytes(b'MARKER')
                hashes[name]=digest(folder/name)
            taken='2025-01-18T10:00:00Z'
            write_json(folder/META,dict(kind='openhealth-snapshot',format=1,profile='local',files=hashes,
                                         project=self.host['project'],snapshotAt=taken))
            signer('sign',key,folder/META)
            restore=dict(profile='local',snapshotAt=taken,restoredAt='2025-01-18T10:02:30Z',elapsedSeconds=30.1,
                         ageAtStartSeconds=120,snapshot=digest(folder/META),project='MARKER-Ersatz')
            def inspect():
                return summary(self.host,self.latest,restore,folder,root/'test.key.pub')
            result=inspect()
            self.assertNotIn('MARKER',json.dumps(result))
            self.assertEqual(result['restore']['elapsedSeconds'],31)
            self.assertLess(result['restore']['snapshotAt'],result['backupAt'])
            restore['snapshot']='f'*64
            with self.assertRaises(RuntimeError):
                inspect()
            restore['snapshot']=digest(folder/META)
            (folder/'app.dump.age').write_bytes(b'changed')
            with self.assertRaises(RuntimeError):
                inspect()
