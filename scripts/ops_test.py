"""Small real age/Ed25519 round trips. No Docker or live configuration."""
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from offline import (HERE, Project, digest, manifest, put_once, run, signer, write_json)
from recovery import authorize, decision, preflight, restrictions, validate_candidate, verify_copy
from snapshot import (META, backup, files, outage, recipient_keys, signed_snapshot, stream, utc)
from snapshot import check_volumes, certificate


class HttpsRecovery(unittest.TestCase):
    def test_pilot_pause_report_required_from_schema_12(self):
        project=Project(Path.cwd(),'oh-source','https')
        roster={'accounts':[dict(id='owner',subject='subject',admin=True)],
                'identities':[dict(id='subject',realm='openhealth')]}
        approval={'owner':'owner','roster':roster}
        with patch('recovery.roster',return_value=roster),patch.object(project,'app') as app:
            app.return_value={'blocked':0}
            self.assertEqual(preflight(project,approval,'snapshot',11),(0,0,None))
            for invalid in [None,'true',1]:
                app.return_value={'blocked':0,'pilotPaused':invalid}
                with self.assertRaisesRegex(RuntimeError,'Pilotbetriebs'):
                    preflight(project,approval,'snapshot',12)
            for paused in [True,False]:
                app.return_value={'blocked':0,'pilotPaused':paused}
                self.assertEqual(preflight(project,approval,'snapshot',12),(0,0,paused))

    def test_require_the_named_certificate_and_database_volumes(self):
        p=Project(Path.cwd(),'oh-source','https')
        for service,dest,name in [('https','/data','certificates'),('db','/var/lib/postgresql/data','pgdata'),
                                  ('auth-db','/var/lib/postgresql/data','authdata')]:
            mount=dict(Destination=dest,Type='volume',Name=p.name+'_'+name)
            check_volumes(p,service,dict(Mounts=[mount]))
            with self.assertRaises(RuntimeError):
                check_volumes(p,service,dict(Mounts=[dict(mount,Name='other_'+name)]))

    def test_changed_ca_does_not_pass(self):
        p=Project(Path.cwd(),'oh-source','https')
        with patch.object(p,'call',return_value=b'pem'),patch('snapshot.trust',return_value=(None,{},'a'*64)), \
             patch('snapshot.expiry'),self.assertRaisesRegex(RuntimeError,'CA im Ersatzsystem'):
            certificate(p,'b'*64)


class Alarm(unittest.TestCase):
    def test_journal_never_uses_user_supplied_message(self):
        from alarm import message
        self.assertNotIn('secret',message({'project':'openhealth','hint':'secret'}))
        with self.assertRaises(ValueError):
            message({'project':'oh\nnew'})


class Operations(unittest.TestCase):
    def setUp(self):
        work=tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root=Path(work.name).resolve()
        self.snap=self.root/'oh-example'
        self.snap.mkdir()
        self.key=self.root/'key'
        self.pub=self.root/'key.pub'
        run('node',HERE/'signature.mjs','keygen',self.key)
        self.ids=[]
        for i in range(2):
            key=self.root/f'id{i}'
            run('age-keygen','-o',key)
            run('age-keygen','-y','-o',self.root/f'public{i}',key)
            self.ids.append(key)
        for f in files('local'):
            run('age','-R',self.root/('public1' if f=='config.age' else 'public0'),
                '-o',self.snap/f,data=os.urandom(128))
        self.info=dict(format=1,kind='openhealth-snapshot',id=self.snap.name,project='oh-source',
                       release='d'*64,profile='local',snapshotAt=utc(),demo=True,lab=True,
                       files={f:digest(self.snap/f) for f in files('local')})
        write_json(self.snap/META,self.info)
        signer('sign',self.key,self.snap/META)

    def verify(self,ids=None):
        with tempfile.TemporaryDirectory(dir=self.root) as folder:
            return verify_copy(self.snap,'local',self.pub,*(ids or self.ids),Path(folder))

    def test_only_matching_pair_and_two_identities_pass(self):
        self.assertEqual(self.verify(),self.info)
        self.assertTrue(recipient_keys(self.root/'public0').isdisjoint(recipient_keys(self.root/'public1')))
        with self.assertRaises(RuntimeError):
            self.verify(list(reversed(self.ids)))
        with self.assertRaises(RuntimeError):
            self.verify(self.ids[:1]*2)

    def test_modified_mixed_or_missing_material_leaves_previous_copy(self):
        good=self.root/'vault'
        validate=lambda path:signed_snapshot(path,self.pub,'local',self.snap.name)
        put_once(self.snap,good,validate)
        for name in ['config.age','app.dump.age','keycloak.dump.age',META,META+'.sig']:
            path=self.snap/name
            data=path.read_bytes()
            for replacement in [None,data[:-1],(self.snap/'config.age').read_bytes()+b'x']:
                if replacement is None:
                    path.unlink()
                else:
                    path.write_bytes(replacement)
                with self.assertRaises((RuntimeError,OSError)):
                    self.verify()
                path.write_bytes(data)
        shutil.copyfile(self.snap/'app.dump.age',self.snap/'keycloak.dump.age')
        with self.assertRaises(RuntimeError):
            self.verify()
        put_once(self.snap,good,validate)
        self.assertEqual(validate(good),self.info)

    def test_failed_producer_does_not_count_as_success(self):
        with self.assertRaises(RuntimeError):
            stream(['sh','-c','printf partial; exit 1'],['age','-R',self.root/'public0'])
        with self.assertRaises(RuntimeError):
            stream(['echo','test'],['false'])

    def test_restored_accounts_can_only_lose_permissions(self):
        owner={'id':'a','subject':'key','admin':True,'scope':'scope'}
        user={'id':'b','subject':'second','admin':False,'scope':'former'}
        local={'id':'c','subject':None,'admin':False,'scope':'former'}
        allowed={'format':1,'kind':'openhealth-roster','project':'oh-source','accounts':[owner,dict(user,scope='changed')],
                 'identities':[{'id':'key','realm':'openhealth'},{'id':'second','realm':'openhealth'}]}
        before=dict(allowed,accounts=[owner,user,local])
        self.assertEqual(restrictions(before,allowed,'a'),(['b','c'],['second']))
        with self.assertRaises(RuntimeError):
            restrictions(before,allowed,'b')
        with self.assertRaises(RuntimeError):
            restrictions(dict(before,identities=[*before['identities'],{'id':'master','realm':'master'}]),allowed,'a')
        file=self.root/'roster'
        write_json(file,allowed)
        file.chmod(0o600)
        result=self.root/'review'
        authorize(self.snap,file,'a',self.key,result)
        self.assertEqual(decision(result,self.pub,digest(self.snap/META),'oh-source')['owner'],'a')
        with self.assertRaises(RuntimeError):
            decision(result,self.pub,'e'*64,'oh-source')
        with patch('recovery.seconds',return_value=3601), self.assertRaises(RuntimeError):
            decision(result,self.pub,digest(self.snap/META),'oh-source')

    def test_update_needs_explicit_consent_to_expanded_permissions(self):
        contract=dict(version='0.5.0',schema=10,api=1,modules=[],permissions=[{'id':'read','requires':[]}])
        old=dict(contract=contract,profile='local',images={'app':'a','db':'b'},files={'package-lock.json':'x'})
        new=dict(old,contract=dict(contract,permissions=[{'id':'read','requires':['x']}]))
        with self.assertRaises(RuntimeError):
            validate_candidate(old,new,'b','b',None)
        with self.assertRaises(RuntimeError):
            validate_candidate(old,new,'b','a','b')
        self.assertEqual(len(validate_candidate(old,new,'b','b','b')['changedPermissions']),1)
        removed=dict(old,contract=dict(contract,permissions=[]))
        with self.assertRaises(RuntimeError):
            validate_candidate(old,removed,'b','b',None)
        self.assertEqual(validate_candidate(old,removed,'b','b','b')['removedPermissions'],['read'])
        guarded=dict(old,contract=dict(contract,permissions=[dict(contract['permissions'][0],explicitAccess=True)]))
        with self.assertRaises(RuntimeError):
            validate_candidate(old,guarded,'b','b',None)
        with self.assertRaises(RuntimeError):
            validate_candidate(old,dict(new,contract=dict(contract,schema=9)),'b','b','b')

    def test_unavailable_replica_preserves_last_good_status_and_alerts(self):
        cfg={k:str(self.root/k) for k in ('root','env','store','replica','state','release','releaseKey',
                                           'signKey','verifyKey','recipients','configRecipients')}
        cfg.update(project='oh-source',profile='local',alarm=str(self.root/'alarm'))
        file=Path(cfg['state'])/'latest.json'
        file.parent.mkdir()
        write_json(file,dict(project='oh-source',snapshot='oh-last',snapshotAt=utc(),lastSuccess=utc(),ok=True,replica=True))
        with patch('snapshot.notification') as alert,patch('snapshot.outage') as stopped:
            with self.assertRaisesRegex(RuntimeError,'Sicherungsziel'):
                backup(cfg)
            stopped.assert_not_called()
            alert.assert_called_once()
        saved=json.loads(file.read_bytes())
        self.assertFalse(saved['ok'])
        self.assertEqual(saved['snapshot'],'oh-last')

    def test_failed_backup_always_restarts_previously_running_services(self):
        p=Project(self.root,'oh-source','local')
        with patch.object(p,'call',return_value=b'cid'),patch.object(p,'sql',return_value='0'), \
             patch('snapshot.run',return_value=b'exited:0'),patch('snapshot.resume') as resume:
            with self.assertRaises(ValueError),outage(p,True):
                raise ValueError()
            resume.assert_called_once_with(p)
