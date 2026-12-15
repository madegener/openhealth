import { z } from 'zod'
import type { ModuleEntry, ModuleForm } from '../../shared/modules.js'
import { ApiError } from '../helpers.js'

type Values = ModuleEntry['values']
function cell(value:string|number|undefined) {
  let text=String(value ?? '')
  if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+@-]/.test(text)) text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
}

export function asCsv(form:ModuleForm, rows:Values[]) {
  const format = form.output
  if (format?.kind!=='csv') throw new ApiError(400,'Keine Tabellenausgabe konfiguriert.')
  const title = [...form.fields.map(f=>f.label), 'Gesamtbetrag in Cent']
  let total=0
  const lines=rows.map(data=>{
    const cents=Number(data[format.quantity])*Number(data[format.price])
    total+=cents
    if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(total)) throw new ApiError(400,'Ungültiger Betrag.')
    return [...form.fields.map(f=>data[f.id]), cents]
  })
  const footer=['Summe',...Array(form.fields.length-1).fill(''),total]
  return '\uFEFF'+[title,...lines,footer].map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n'
}

// Produce a local, unsent RFC 5322 draft. This code has no network access.
export function asDraft(form:ModuleForm, data:Values) {
  const config=form.output
  if (config?.kind!=='mail') throw new ApiError(400,'Kein Nachrichtenentwurf konfiguriert.')
  const to = z.email().max(254).parse(data[config.to])
  const subject = z.string().regex(/^[^\x00-\x1f\x7f]+$/).max(200).parse(data[config.subject])
  const words:string[]=[]
  let part=''
  for (const char of subject) {
    if (Buffer.byteLength(part+char)>39) {words.push(part); part=''}
    part+=char
  }
  words.push(part)
  const encoded = words.map(word=>'=?UTF-8?B?'+Buffer.from(word).toString('base64')+'?=').join('\r\n ')
  const body = Buffer.from(z.string().parse(data[config.body]).replace(/\r?\n/g,'\r\n')).toString('base64')
  return ['X-Unsent: 1','To: '+to,'Subject: '+encoded,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64','',...(body.match(/.{1,76}/g) ?? []),''].join('\r\n')
}
