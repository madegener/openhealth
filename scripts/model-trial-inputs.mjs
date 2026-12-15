// Fixed exercise sentences. No recordings, external filenames or microphone.
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

export const samples=[
  {id:'termin',source:'Keine Absage. Raum 12, Termin um 10 Uhr, Kürzel OH.',points:['Keine Absage','12','10 Uhr','OH']},
  {id:'anzahl',source:'Heute zwei Termine. Einer verschoben, keiner ausgefallen.',points:['zwei Termine','Einer verschoben','keiner ausgefallen']},
  {id:'unklar',source:'Zeit unklar. Rückfrage bei AB erforderlich.',points:['Zeit unklar','AB','Rückfrage']},
]
export const noise={id:'rauschen',source:'',points:[]}
export const setVersion='openhealth-synthetic-de-1'

function wav(pcm,addNoise) {
  const data=Buffer.alloc(44+pcm.length)
  data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8)
  data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(1,22)
  data.writeUInt32LE(16000,24);data.writeUInt32LE(32000,28);data.writeUInt16LE(2,32)
  data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(pcm.length,40)
  let seed=903
  for(let i=0;i<pcm.length;i+=2) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const sample=pcm.readInt16LE(i)+(addNoise?((seed>>>21)-1024):0)
    data.writeInt16LE(Math.min(32767,Math.max(-32768,sample)),44+i)
  }
  return data
}

function synthesize(text) {
  const opts={timeout:20000,maxBuffer:2*1024*1024}
  const run=(cmd,args,input)=>{
    const task=spawnSync(cmd,args,{...opts,input})
    if(task.status!==0 || task.error) throw Error()
    return task.stdout
  }
  let pcm
  if(process.platform==='darwin') {
    const dir=mkdtempSync(join(tmpdir(),'oh-voice-'))
    try {
      const file=join(dir,'speech.wav')
      run('/usr/bin/say',['-v','Anna','--file-format=WAVE','--data-format=LEI16@16000','-o',file,text])
      const raw=readFileSync(file)
      if(raw.toString('ascii',8,16)!=='WAVEfmt ' || raw.readUInt16LE(20)!==1 ||
          raw.readUInt16LE(22)!==1 || raw.readUInt32LE(24)!==16000 || raw.readUInt16LE(34)!==16) throw Error()
      for(let offset=12;offset+8<=raw.length;) {
        const n=raw.readUInt32LE(offset+4)
        if(offset+8+n>raw.length) throw Error()
        if(raw.toString('ascii',offset,offset+4)==='data') {
          pcm=raw.subarray(offset+8,offset+8+n)
          break
        }
        offset+=8+n+(n%2)
      }
    } finally {rmSync(dir,{recursive:true,force:true})}
  } else {
    const raw=run('espeak-ng',['-v','de','--stdout',text])
    pcm=run('ffmpeg',['-v','error','-protocol_whitelist','pipe','-i','pipe:0',
      '-ac','1','-ar','16000','-f','s16le','pipe:1'],raw)
  }
  if(!pcm || pcm.length<16000 || pcm.length%2 || pcm.every(byte=>!byte)) throw Error()
  return pcm
}

export function cases(adapter) {
  const onlyNoise={...noise,variant:'noise',wav:wav(Buffer.alloc(32000),true)}
  const text=samples.map(item=>({...item,variant:'text'}))
  if(adapter==='test') return [...text,onlyNoise]
  if(adapter==='ollama') return text
  return [...samples.flatMap(item=>{
    const pcm=synthesize(item.source)
    return [{...item,variant:'voice',wav:wav(pcm,false)},{...item,variant:'mixed',wav:wav(pcm,true)}]
  }),onlyNoise]
}
