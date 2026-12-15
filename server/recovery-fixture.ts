import type {TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {Pool} from 'pg'
import {reconcile} from './recovery.js'
import {migrate} from './migrate.js'
import type {testProvider} from './test-provider.js'

// Optional local exercise. Both private clusters are created here. No connection
// parameters, credentials or snapshots are taken from the workstation.
type Cluster={socket:string, url:string, env:NodeJS.ProcessEnv}
export type Lab={source:Cluster, target:Cluster}
export function cluster(t:TestContext):Cluster {
  const socket=mkdtempSync('/tmp/oh-profile-')
  const data=join(socket,'pg')
  const env={PATH:process.env.PATH,LC_ALL:'C',PGHOST:socket,PGPORT:'5432',PGUSER:'lab',PGDATABASE:'postgres'}
  const run=(program:string,...args:string[])=>execFileSync(program,args,{env,stdio:'pipe'})
  run('initdb','-U','lab','-A','trust','--encoding=UTF8','-D',data)
  // Only a private Unix socket, never a TCP listener.
  run('pg_ctl','-D',data,'-l',join(socket,'log'),'-o',"-h '' -p 5432 -k "+socket,'-w','start')
  t.after(()=>{
    run('pg_ctl','-D',data,'-m','fast','-w','stop')
    rmSync(socket,{recursive:true,force:true})
  })
  return {socket,env,url:'postgresql://lab@localhost:5432/postgres?host='+encodeURIComponent(socket)}
}

export async function restorePractice(lab:Lab,site:{pool:Pool,identity:typeof testProvider,director:{id:string}},
  check:(pool:Pool)=>Promise<void>,disable:string[]=[]) {
  const {rows:[row]}=await site.pool.query('SELECT current_schema() AS name')
  const schema:string=row.name
  assert.match(schema,/^test_[0-9a-f]{32}$/)
  assert.notEqual(lab.source.socket,lab.target.socket)
  const dump=execFileSync('pg_dump',['--format=custom','--schema='+schema],{env:lab.source.env,maxBuffer:32*1024*1024})
  const snapshot=createHash('sha256').update(dump).digest('hex')
  execFileSync('pg_restore',['--dbname=postgres','--exit-on-error','--single-transaction','--no-owner','--no-privileges'],
    {env:lab.target.env,input:dump})
  const pool=new Pool({host:lab.target.socket,port:5432,user:'lab',database:'postgres',options:'-c search_path='+schema})
  try {
    assert.equal((await pool.query('SELECT current_schema() AS name')).rows[0].name,schema)
    assert.equal((await pool.query("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'test_%'")).rowCount,1)
    await migrate(pool,site.identity,false)
    const sessions=async()=>Number((await pool.query('SELECT count(*) FROM sessions')).rows[0].count)
    assert.ok(await sessions()>0)
    const result=await reconcile(pool,{owner:site.director.id,disable,snapshot})
    assert.ok(Number(result.checked)>0)
    assert.equal(await sessions(),0)
    await check(pool)
  } finally {await pool.end()}
}

export async function withLab(t:TestContext,exercise:(sub:TestContext,lab:Lab)=>Promise<void>) {
  const lab={source:cluster(t),target:cluster(t)}
  await t.test('Getrennt sichern, in einer leeren Instanz wiederherstellen und erneut lesen',async sub=>{
    const prior=process.env.TEST_DATABASE_URL
    process.env.TEST_DATABASE_URL=lab.source.url
    try {
      await exercise(sub,lab)
    } finally {
      if (prior===undefined) delete process.env.TEST_DATABASE_URL
      else process.env.TEST_DATABASE_URL=prior
    }
  })
}
