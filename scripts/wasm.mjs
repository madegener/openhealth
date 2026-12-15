// SPDX-License-Identifier: AGPL-3.0-only
// SDK laboratory only. Accept one scalar function in a narrowly specified
// WebAssembly subset. No imports, WASI, start, globals, tables or memory.
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {closeSync,constants,fstatSync,openSync,readSync,writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'

// The *entire* module before the length of the code section is fixed.
// (module (func (export "run") (param i32) (result i32) ...))
const header=Buffer.from('0061736d01000000'+'01060160017f017f'+'03020100'+'0707010372756e0000'+'0a','hex')
const maximum=4096
const timeout=1500
class Failure extends Error {}
function check(ok,message='Das Modul passt nicht zum WASM-Testprofil.') {
  if(!ok) throw new Failure(message)
}

function validateShape(raw) {
  check(raw.subarray(0,header.length).equals(header))
  let offset=header.length
  // At most two bytes of unsigned LEB128 are needed within our 4 KiB cap.
  function length() {
    check(offset<raw.length)
    const low=raw[offset++]
    if(low<128) return low
    check(offset<raw.length && raw[offset]>0 && raw[offset]<128)
    return (low&127)+128*raw[offset++]
  }
  check(length()===raw.length-offset)
  check(length()===1)
  check(length()===raw.length-offset)
  check(length()===0) // No extra locals.
}

function read(path) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try {
    const file=fstatSync(fd)
    check(file.isFile() && file.size<=maximum,'Reguläre WASM-Datei bis 4096 Byte erforderlich.')
    const raw=Buffer.alloc(file.size+1)
    check(readSync(fd,raw)===file.size,'Datei hat sich während des Lesens geändert.')
    return raw.subarray(0,file.size)
  } finally {closeSync(fd)}
}

function i32(value) {
  const integer=Number(value)
  check(/^-?(0|[1-9]\d*)$/.test(value) && integer>=-2147483648 && integer<=2147483647,
    'Ganze Zahl im Bereich von i32 erforderlich.')
  return integer
}

// Constant child code. Both the numeric input and the module travel over
// stdin, never through an interpolated shell command or dynamic source.
const child=`
  const bytes=require('node:fs').readFileSync(0)
  const compiled=new WebAssembly.Module(bytes.subarray(4))
  if(WebAssembly.Module.imports(compiled).length) process.exit(1)
  const instance=new WebAssembly.Instance(compiled)
  process.stdout.write(String(instance.exports.run(bytes.readInt32LE(0))))
`

function run(raw,input) {
  const payload=Buffer.alloc(raw.length+4)
  payload.writeInt32LE(input)
  raw.copy(payload,4)
  const response=spawnSync(process.execPath,[
    '--permission','--no-warnings','--max-old-space-size=32','--stack-size=256','--eval',child,
  ],{input:payload,env:{},timeout,killSignal:'SIGKILL',maxBuffer:4096,encoding:'utf8'})
  check(response.error?.code!=='ETIMEDOUT','Zeitlimit der WASM-Probe überschritten.')
  check(!response.error && response.status===0,'WASM-Probe abgebrochen oder Modul ungültig.')
  return i32(response.stdout)
}

function main([command,...args]) {
  const example=command==='example'
  check(example || command==='run','Befehle example oder run. Siehe docs/community.md.')
  const names=example?['out']:['file','input','expect']
  const options=Object.fromEntries(names.map(k=>[k,{type:'string'}]))
  const {tokens,values}=parseArgs({args,options,tokens:true})
  check(tokens.length===names.length && names.every(k=>values[k]),'Option fehlt oder ist doppelt.')
  if(example) {
    // local.get 0, i32.const 1, i32.add, end
    const raw=Buffer.concat([header,Buffer.from('09010700200041016a0b','hex')])
    writeFileSync(values.out,raw,{flag:'wx',mode:0o600})
    return {example:'run(41) = 42'}
  }
  const input=i32(values.input)
  const expect=i32(values.expect)
  const raw=read(values.file)
  validateShape(raw)
  const result=run(raw,input)
  check(result===expect,'Ergebnis weicht vom Sollwert ab.')
  check(result===run(raw,input),'Wiederholungsprüfung fehlgeschlagen.')
  return {format:'openhealth-wasm-probe-v1',sha256:createHash('sha256').update(raw).digest('hex'),
    runs:2,input,result,timeoutMs:timeout,linearMemoryPages:0,imports:0}
}

try {console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}
catch(e) {
  console.error(e instanceof Failure?e.message:'Datei oder Optionen prüfen. Vorhandene Dateien bleiben unverändert.')
  process.exitCode=1
}
