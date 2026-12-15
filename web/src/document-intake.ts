import {maxDocumentBytes} from '../../shared/documents'

export const maxBatch=20
export interface LocalScan {
  file:File
  hash?:string
  duplicateOf?:number
  problem?:string
  text?:string
  image?:'image/jpeg'|'image/png'
}

// Only decode a raster image with a bounded frame. This local guard never
// replaces the server's structural check or the release decision.
function imageType(bytes:Uint8Array) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const safe=(w:number,h:number)=>w>0 && h>0 && w<=10000 && h<=10000 && w*h<=20_000_000
  if(bytes.length<24) return
  if(view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a &&
    view.getUint32(8)===13 && view.getUint32(12)===0x49484452 && safe(view.getUint32(16),view.getUint32(20))) return 'image/png'
  if(view.getUint16(0)!==0xffd8) return
  let offset=2
  while(offset+4<bytes.length && bytes[offset++]===0xff) {
    while(bytes[offset]===0xff) offset++
    if(offset+3>=bytes.length) return
    const marker=bytes[offset++]
    const len=view.getUint16(offset)
    if(len<2 || offset+len>bytes.length || marker===0xda) return
    if(marker>=0xc0 && marker<=0xc2 && len>=8 &&
      safe(view.getUint16(offset+5),view.getUint16(offset+3))) return 'image/jpeg'
    if(marker<0xe0 && ![0xdb,0xc4,0xdd].includes(marker)) return
    offset+=len
  }
}

async function inspect(file:File,seen:Map<string,number>,index:number):Promise<LocalScan> {
  if(!file.size || file.size>maxDocumentBytes) return {file,problem:'Leere Datei oder größer als 10 MiB.'}
  if(!file.name.trim() || file.name.length>180 || new TextEncoder().encode(file.name).length>256 ||
      /[\p{Cc}\p{Cf}/\\:]/u.test(file.name)) return {file,problem:'Bitte die Datei umbenennen.'}
  const buffer=await file.arrayBuffer()
  const digest=await crypto.subtle.digest('SHA-256',buffer)
  const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  const duplicateOf=seen.get(hash)
  if(duplicateOf!==undefined) return {file,hash,duplicateOf}
  const bytes=new Uint8Array(buffer)
  const image=imageType(bytes)
  if(image && (image==='image/png'?/\.png$/i:/\.jpe?g$/i).test(file.name)) {
    seen.set(hash,index)
    return {file,hash,image}
  }
  if(/\.pdf$/i.test(file.name) && new TextDecoder().decode(bytes.subarray(0,5))==='%PDF-') {
    // Literal text only. Never embed a PDF, run code or follow URLs.
    const source=new TextDecoder('latin1').decode(bytes.subarray(0,1024*1024))
    const lines:string[]=[]
    for(const match of source.matchAll(/\(([^()\\\x00-\x1f]{1,500})\)\s{0,16}Tj\b/g)) {
      lines.push(match[1].replace(/\p{Cf}/gu,''))
      if(lines.length>=40) break
    }
    seen.set(hash,index)
    return {file,hash,text:lines.join('\n')}
  }
  return {file,problem:'Dateityp, Endung oder Bildgröße wird nicht unterstützt.'}
}

export async function inspectBatch(files:File[]) {
  if(files.length>maxBatch) throw Error('Bitte höchstens '+maxBatch+' Dateien auswählen.')
  if(!globalThis.crypto?.subtle) throw Error('Für die lokale Prüfung ist HTTPS oder localhost erforderlich.')
  const seen=new Map<string,number>()
  const scans:LocalScan[]=[]
  for(const file of files) {
    try { scans.push(await inspect(file,seen,scans.length)) }
    catch { scans.push({file,problem:'Datei kann nicht gelesen werden.'}) }
  }
  return scans
}
