import { crc32 } from 'node:zlib'

// A conservative local admission check, not an antivirus engine or a full
// decoder. Never execute, embed, or fetch anything referenced by an upload.
const formats = {
  'application/pdf': {magic: Buffer.from('%PDF-'),extension:/\.pdf$/i},
  'image/png': {magic: Buffer.from('89504e470d0a1a0a','hex'),extension:/\.png$/i},
  'image/jpeg': {magic: Buffer.from('ffd8ff','hex'),extension:/\.jpe?g$/i},
}

type Format = keyof typeof formats
export function documentMime(data:Buffer) {
  return (Object.keys(formats) as Format[]).find(type=>data.subarray(0,formats[type].magic.length).equals(formats[type].magic))
}

function dimensions(width:number,height:number) {
  return width>0 && height>0 && width<=10000 && height<=10000 && width*height<=20_000_000
}

function png(data:Buffer) {
  let image = false
  let offset = 8
  let chunks = 0
  while (offset+12<=data.length && ++chunks<=65536) {
    const length = data.readUInt32BE(offset)
    const end = offset+8+length
    if (end+4>data.length || crc32(data.subarray(offset+4,end))!==data.readUInt32BE(end)) return false
    const name = data.toString('latin1',offset+4,offset+8)
    if (offset===8) {
      if (name!=='IHDR' || length!==13 || !dimensions(data.readUInt32BE(16),data.readUInt32BE(20))) return false
    } else if (name==='IHDR' || name==='acTL') return false
    if (name==='IDAT' && length) image=true
    if (name==='IEND') return image && length===0 && end+4===data.length
    offset = end+4
  }
  return false
}

function jpeg(data:Buffer) {
  if (data.length<12 || data.readUInt16BE(data.length-2)!==0xffd9) return false
  let offset = 2
  let frame = false
  while (offset+4<data.length) {
    if (data[offset++]!==0xff) return false
    while (data[offset]===0xff) offset++
    if (offset+3>=data.length) return false
    const marker = data[offset++]
    const length = data.readUInt16BE(offset)
    if (length<2 || offset+length>data.length-2) return false
    if (marker>=0xc0 && marker<=0xc2) {
      if (frame || length<8 || !dimensions(data.readUInt16BE(offset+5),data.readUInt16BE(offset+3))) return false
      frame=true
    }
    if (marker===0xda) return frame && length>=6 && offset+length<data.length-2
    offset += length
  }
  return false
}

const badFile = 'Dateistruktur oder Bildgröße wird nicht unterstützt.'
export function checkDocument(data:Buffer,filename:string,mime:string):string|null {
  const format = documentMime(data)
  if (!format || mime!==format || !formats[format].extension.test(filename) ||
      /[\p{Cc}\p{Cf}/\\:]/u.test(filename)) return 'Dateiname, Endung und Dateityp passen nicht zusammen.'
  if (format==='image/png') return png(data) ? null : badFile
  if (format==='image/jpeg') return jpeg(data) ? null : badFile

  const text = data.toString('latin1')
  const xref = /startxref\s+(\d{1,10})\s+%%EOF\s*$/.exec(text.slice(-2048))
  if (!/^%PDF-(?:1\.[0-7]|2\.0)\s/.test(text) || !xref || !text.startsWith('xref',Number(xref[1])) ||
      !/\/Type\s*\/Page\b/.test(text) || !/\/Root\b/.test(text)) return badFile
  // Decode escaped PDF name bytes before looking for risky features. A
  // positive result always blocks release, even if an operator approves.
  const names = text.replace(/#([\da-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
  if (/\/(?:JavaScript|JS|Launch|EmbeddedFile|Filespec|OpenAction|AA|RichMedia|XFA|AcroForm|ObjStm|Encrypt|URI|GoToR)\b/i.test(names)) {
    return 'Das PDF enthält aktive, verschlüsselte oder nicht prüfbare Bestandteile.'
  }
  return null
}

// Show only simple literal text operators. Do not load PDF plug-ins, run
// object streams, follow links, or pass document data to an HTML parser.
export function pdfExcerpt(data:Buffer) {
  const text = data.toString('latin1',0,Math.min(data.length,1024*1024))
  const lines: string[] = []
  for (const match of text.matchAll(/\(([^()\\\x00-\x1f]{1,500})\)\s{0,16}Tj\b/g)) {
    lines.push(match[1])
    if (lines.length===40) break
  }
  return lines.join('\n')
}
