import { z } from 'zod'
import {appointmentTypes} from './types.js'
import {bookingStates} from './reservations.js'
import type {Amendment} from './archive.js'

// Public manifest contract. The browser only needs type imports. Extension
// authors can use moduleManifest.parse(...) to check their JSON offline.
const name = z.string().trim().min(1).max(100).regex(/^[^\0]+$/)
const id = z.string().regex(/^[a-z][a-z0-9-]{0,62}$/)
  .refine(key => !Object.hasOwn(Object.prototype, key) && key !== 'prototype')
const version = z.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/).max(32)
export function newerVersion(candidate:string, current:string) {
  const left=candidate.split('.').map(BigInt)
  const right=current.split('.').map(BigInt)
  const i=left.findIndex((part,index)=>part!==right[index])
  return i>=0 && left[i]>right[i]
}
const unique = (keys: string[]) => new Set(keys).size === keys.length
const uniqueIds = (items: { id: string }[]) => unique(items.map(item => item.id))

const fieldId = z.string().regex(/^[a-z][a-zA-Z0-9-]{0,62}$/)
  .refine(key => !Object.hasOwn(Object.prototype,key) && key!=='prototype')
const field = { id:fieldId, label: name, required: z.boolean() }
const moduleField = z.discriminatedUnion('type', [
  z.strictObject({ ...field, type: z.enum(['text', 'textarea', 'date']) }),
  z.strictObject({
    ...field, type: z.literal('number'), min: z.int().optional(), max: z.int().optional(),
    count: z.strictObject({ formId: id, fieldId }).optional(),
  }),
  z.strictObject({ ...field, type: z.literal('select'), options: z.array(name).min(1).max(50).refine(unique) }),
  z.strictObject({ ...field, type: z.literal('reference'), formId: id }),
])

const moduleForm = z.strictObject({
  id, name,
  output: z.discriminatedUnion('kind', [
    z.strictObject({kind:z.literal('csv'),quantity:fieldId,price:fieldId}),
    z.strictObject({kind:z.literal('mail'),to:fieldId,subject:fieldId,body:fieldId}),
  ]).optional(),
  fields: z.array(moduleField).min(1).max(50).refine(uniqueIds),
})

// A declarative series binds existing form fields to a fixed set of actions.
// The same preset is available to bundled and locally imported manifests.
const series = z.strictObject({
  appointmentType:z.enum(appointmentTypes),
  unit:name,
  overflow:z.literal('review'),
  evidence:z.literal('required'),
  requireReport:z.boolean(),
  templates:z.array(z.strictObject({name,notes:z.string().min(1).max(4000).regex(/^[^\0]+$/)}))
    .max(20).refine(items=>unique(items.map(t=>t.name))),
})

const sessionLink={appointment:'text?',appointmentRevision:'number?'}
type FormContract = Record<string,Record<string,string>>
const seriesContract:FormContract={
  series:{title:'text',prescribed:'date',treatment:'select',units:'number',number:'text?',issuer:'text?',goal:'textarea?'},
  session:{series:'@series',date:'date',notes:'textarea',exercises:'textarea?',goal:'textarea?',evidence:'select?',review:'textarea?',...sessionLink},
  plan:{series:'@series',date:'date',exercises:'textarea',frequency:'text?'},
  interim:{series:'@series',date:'date',notes:'textarea'},
  report:{series:'@series',date:'date',notes:'textarea'},
  proof:{series:'@series',session:'@session',notes:'textarea',...sessionLink},
  close:{series:'@series',kind:'select',reason:'textarea?',report:'@report?',checked:'number'},
}

const quotaContract:FormContract={
  applications:{name:'text',date:'date',stage:'select',notes:'textarea?'},
  decision:{application:'@applications',date:'date',stage:'select',notes:'textarea?'},
  quota:{name:'text',date:'date',units:'number',notes:'textarea?',application:'@applications?'},
  adjustment:{quota:'@quota',date:'date',delta:'number',reason:'textarea'},
  session:{date:'date',quota:'@quota',report:'textarea',next:'textarea?',units:'number?'},
  report:{quota:'@quota',date:'date',kind:'select',notes:'textarea'},
  close:{quota:'@quota',date:'date',kind:'select',report:'@report?',reason:'textarea?'},
}

// Keep installed quota manifests valid. The extended preset adds optional
// values to the same forms, so existing entries and grants remain usable.
const quotaReviewContract:FormContract={
  ...quotaContract,
  applications:{...quotaContract.applications,followUp:'date?'},
  decision:{...quotaContract.decision,followUp:'date?'},
  quota:{...quotaContract.quota,reviewOn:'date?'},
  session:{...quotaContract.session,duration:'number?',setting:'select?',goal:'textarea?',methods:'textarea?'},
}

const goalContract:FormContract={
  assessment:{title:'text',date:'date',owner:'text',request:'textarea',findings:'textarea',context:'textarea?'},
  goal:{title:'text',assessment:'@assessment',date:'date',kind:'select',reason:'textarea',criterion:'text',review:'date',previous:'@goal?'},
  session:{title:'text',goal:'@goal',date:'date',setting:'select',course:'textarea',transfer:'textarea'},
  evaluation:{outcome:'select',session:'@session',date:'date',comparison:'textarea',next:'textarea'},
  report:{kind:'select',evaluation:'@evaluation',date:'date',owner:'text',summary:'textarea',handover:'textarea'},
}

function validGoalSeries(forms:ModuleForm[]) {
  if (!validContract(forms,goalContract)) return false
  for (const form of forms) {
    const kinds=form.id==='goal' ? ['Erstziel','Folgeziel','Zieländerung']
      : form.id==='report' ? ['Zwischenbericht','Abschlussbericht','Abbruchbericht'] : undefined
    if (!kinds) continue
    const field=form.fields.find(f=>f.id==='kind')
    if (field?.type!=='select' || field.options.length!==kinds.length || kinds.some(k=>!field.options.includes(k))) return false
  }
  return true
}

const invoiceContract:FormContract={
  service:{code:'text',date:'date',scheme:'select',quantity:'number',amount:'number',notes:'textarea?'},
  draft:{root:'text',revision:'number',status:'select',data:'textarea',total:'number'},
  invoice:{draft:'@draft',number:'text',date:'date',due:'date',total:'number',data:'textarea'},
  cancellation:{invoice:'@invoice',number:'text',date:'date',total:'number',reason:'textarea'},
  payment:{invoice:'@invoice',date:'date',kind:'select',amount:'number',method:'select',reference:'text?',reason:'textarea?',corrects:'text?'},
}

function validContract(forms:ModuleForm[], contract:FormContract, outputForm?:string) {
  if(forms.length!==Object.keys(contract).length) return false
  for(const form of forms) {
    const shape=contract[form.id]
    if(!shape || (form.output && form.id!==outputForm) || form.fields.length!==Object.keys(shape).length) return false
    for(const field of form.fields) {
      const type=field.type==='reference'?'@'+field.formId:field.type
      if(shape[field.id]!==type+(field.required?'':'?')) return false
    }
  }
  return true
}

// Only service can use the original CSV output. Financial documents and
// postings have their own audited commands, never generic form submissions.
const invoiceOptions:Record<string,string[]>={
  scheme:['GOÄ','GOP','EBM','§ 302 SGB V','Sonstige'],
  status:['Entwurf','Verworfen'],
  kind:['Zahlung','Erstattung','Korrektur'],
  method:['Überweisung','Bar','Karte','Sonstige'],
}
function validInvoicing(forms:ModuleForm[]) {
  if (!validContract(forms,invoiceContract,'service')) return false
  const output=forms.find(f=>f.id==='service')?.output
  if (output?.kind!=='csv' || output.quantity!=='quantity' || output.price!=='amount') return false
  for (const form of forms) for (const field of form.fields) {
    if (field.type==='select') {
      const options=invoiceOptions[field.id]
      if (options.length!==field.options.length || options.some((value,i)=>value!==field.options[i])) return false
    }
    if (field.type==='number') {
      if (field.count) return false
      if (form.id==='service') {
        const quantity=field.id==='quantity'
        if (field.min!==(quantity?1:0) || field.max!==(quantity?999:10000000)) return false
      } else if (field.min!==undefined || field.max!==undefined) return false
    }
  }
  return true
}

function validSeries(forms:ModuleForm[]) {
  if(!validContract(forms,seriesContract)) return false
  for(const form of forms) {
    for(const field of form.fields) {
      if(field.type==='number' && field.id==='units' &&
        (field.min!==1 || field.max!==999 || field.count?.formId!=='session' || field.count.fieldId!=='series')) return false
      if(field.type==='select' && field.id==='evidence' && (field.options.length!==2 || field.options[0]!=='Bestätigt' || field.options[1]!=='Offen')) return false
      if(field.type==='select' && field.id==='kind' && (field.options.length!==2 || field.options[0]!=='Abgeschlossen' || field.options[1]!=='Abgebrochen')) return false
    }
  }
  return true
}

// Labels are configurable. The state machine relies on the exact choices,
// bounds and reference count of the original quota field.
const quotaOptions:Record<string,string[]>={
  applications:['In Vorbereitung','Eingereicht','Bewilligt','Abgelehnt'],
  decision:['Eingereicht','Bewilligt','Abgelehnt'],
  report:['Zwischenbericht','Abschlussbericht'],
  close:['Abgeschlossen','Abgebrochen'],
}

function validQuotaSeries(forms:ModuleForm[]) {
  if(!validContract(forms,quotaContract) && !validContract(forms,quotaReviewContract)) return false
  for(const form of forms) {
    for(const field of form.fields) {
      // Session settings are descriptive. Their choices come from each
      // module's own manifest, unlike states used by the shared ledger.
      if(field.type==='select' && field.id!=='setting') {
        const options=quotaOptions[form.id]
        if(options.length!==field.options.length || options.some((value,i)=>value!==field.options[i])) return false
      }
      if(field.type==='number') {
        if(field.min!==(field.id==='delta' ? -999 : 1) || field.max!==(field.id==='duration'?480:999)) return false
        if(form.id==='quota') {
          if(field.count?.formId!=='session' || field.count.fieldId!=='quota') return false
        } else if(field.count) return false
      }
    }
  }
  return true
}

// Booking fields are server-owned. Only the feedback form may be extended.
function reservationForms(forms:ModuleForm[]) {
  const [book,feedback]=forms
  if (forms.length!==2 || book.id!=='booking' || feedback.id!=='feedback' ||
      book.output || feedback.output || book.fields.length!==3 || feedback.fields.length<2) return false
  const [slot,capacity,status]=book.fields
  const [link,notes,...additional]=feedback.fields
  return slot.id==='slot' && slot.type==='text' && slot.required &&
    capacity.id==='capacity' && capacity.type==='number' && capacity.required && !capacity.count &&
    capacity.min===1 && capacity.max===100 &&
    status.id==='status' && status.type==='select' && status.required &&
    status.options.length===bookingStates.length && status.options.every((s,i)=>s===bookingStates[i]) &&
    link.id==='booking' && link.type==='reference' && link.formId==='booking' && link.required &&
    notes.id==='notes' && notes.type==='textarea' && notes.required &&
    additional.every(f=>!f.required && f.type==='text')
}

export const moduleManifest = z.strictObject({
  id: id.refine(value => value !== 'core', 'Reservierter Modulname'), name, version,
  author: name,
  // Author-supplied declarations, never a trusted source or a test verdict.
  publication: z.strictObject({
    source:name,
    license:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.+-]{0,99}$/),
    changes:z.array(z.strictObject({
      version,summary:z.string().trim().min(1).max(500).regex(/^[^\0]+$/),
    })).min(1).max(50),
  }).optional(),
  description: z.string().trim().min(1).max(500).regex(/^[^\0]+$/),
  kind: z.enum(['declarative', 'wasm', 'container']),
  apiVersion: z.int().positive(),
  permissions: z.array(z.enum(['entries:read', 'entries:write'])).max(2).refine(unique),
  dependencies: z.array(z.strictObject({ id, version })).max(30).refine(uniqueIds),
  explicitAccess:z.literal(true).optional(),
  reservations:z.strictObject({capacity:z.int().min(1).max(100),waitlist:z.boolean()}).optional(),
  goalSeries:z.literal(true).optional(),
  series:series.optional(),
  quotaSeries:z.strictObject({unit:name}).optional(),
  invoicing:z.strictObject({currency:z.literal('EUR')}).optional(),
  forms: z.array(moduleForm).max(20).refine(uniqueIds),
}).superRefine((manifest, ctx) => {
  const reject = (message: string) => ctx.addIssue({ code: 'custom', message })
  if (manifest.publication) {
    const {changes}=manifest.publication
    // Refinements may also see partially invalid version strings.
    if (changes[0]?.version!==manifest.version || changes.some((change,i)=>
      i>0 && version.safeParse(change.version).success && version.safeParse(changes[i-1].version).success &&
      !newerVersion(changes[i-1].version,change.version))) {
      reject('Änderungen in absteigender Reihenfolge ab der aktuellen Modulversion angeben.')
    }
  }
  if (manifest.dependencies.some(dep => dep.id === manifest.id)) reject('Abhängigkeit vom eigenen Modul')
  if (manifest.kind === 'declarative' && manifest.forms.length === 0) reject('Formular fehlt')
  if (manifest.explicitAccess && (manifest.kind!=='declarative' || manifest.series ||
      manifest.quotaSeries || manifest.invoicing || !manifest.permissions.includes('entries:read'))) {
    reject('Explizite Formularrechte benötigen ein deklaratives Modul mit Lesezugriff ohne Terminserie, Kontingent oder Abrechnung.')
  }
  if (manifest.goalSeries && (!manifest.explicitAccess || !validGoalSeries(manifest.forms))) {
    reject('Der Zielverlauf benötigt explizite Formularrechte und die fünf vorgesehenen Formulare.')
  }
  if (manifest.reservations && (!manifest.explicitAccess || !manifest.publication || manifest.dependencies.length ||
      !manifest.permissions.includes('entries:write') || !reservationForms(manifest.forms))) {
    reject('Platzvergabe benötigt ein veröffentlichtes, eigenständiges Modul mit expliziten Rechten, Anmeldung und Rückmeldung.')
  }
  if (manifest.series && !validSeries(manifest.forms)) reject('Die Formulare passen nicht zum Serienvertrag.')
  if (manifest.quotaSeries && (manifest.series || !validQuotaSeries(manifest.forms))) {
    reject('Die Kontingentserie benötigt ihre eigenen Formulare und kann nicht mit einer Terminserie kombiniert werden.')
  }
  if (manifest.invoicing && (manifest.kind!=='declarative' || manifest.series || manifest.quotaSeries ||
      !manifest.permissions.includes('entries:read') || !manifest.permissions.includes('entries:write') ||
      !validInvoicing(manifest.forms))) {
    reject('Die Privatabrechnung benötigt ihre eigenen Formulare sowie Lese- und Schreibrechte.')
  }
  const known = new Set<string>()
  for (const form of manifest.forms) {
    const output = form.output
    if (output) {
      const expected = output.kind==='mail' ? [output.to,output.subject,output.body] : [output.quantity,output.price]
      for (const key of expected) {
        const match = form.fields.find(f => f.id===key)
        if (!match?.required || (output.kind==='mail' ? !['text','textarea'].includes(match.type) : match.type!=='number')) {
          reject('Ungültiger Verweis in der Formularausgabe')
        }
      }
    }
    for (const item of form.fields) {
      if (item.type === 'reference' && !known.has(item.formId) &&
          !(manifest.goalSeries && form.id==='goal' && item.id==='previous' && item.formId==='goal' && !item.required)) {
        reject('Verweis auf unbekanntes oder späteres Formular')
      }
      if (item.type === 'number' && item.min !== undefined && item.max !== undefined && item.max < item.min) {
        reject('Ungültiger Zahlenbereich')
      }
      if (item.type === 'number' && item.count) {
        const { formId, fieldId } = item.count
        const source = manifest.forms.find(other => other.id === formId)
        const link = source?.fields.find(other => other.id === fieldId)
        if (link?.type !== 'reference' || link.formId !== form.id || !item.min || item.min < 1) {
          reject('Der Zähler benötigt eine positive Gesamtzahl und einen Verweis auf dieses Formular.')
        }
      }
    }
    known.add(form.id)
  }
})

export type ModuleManifest = z.infer<typeof moduleManifest>
export type ModuleField = z.infer<typeof moduleField>
export type ModuleForm = z.infer<typeof moduleForm>
export interface ModuleInspection {
  origin: 'bundled' | 'offline' | 'pinned'
  communityVerifiedAtImport?: boolean
  sha256: string
  publication?: ModuleManifest['publication']
  blocked?: string
}
export interface ModuleInfo extends ModuleManifest {
  inspection?: ModuleInspection
  upgrade?: ModuleManifest
  installed: boolean
  active: boolean
  unsupportedReason?: string
}

export interface NewModuleEntry {
  formId: string
  values: Record<string, string | number>
}

export interface ModuleEntry extends NewModuleEntry {
  id: string
  moduleId: string
  patientId: string
  authorId: string
  authorName: string
  createdAt: string
}

export interface ArchivedModule {
  manifest: ModuleManifest
  entries: ModuleEntry[]
  amendments: Amendment[]
}

export interface ModuleEvent {
  action: 'module.installed' | 'module.imported' | 'module.community' | 'module.activated' | 'module.deactivated' | 'module.upgraded'
  createdAt: string
  userName: string
  entityId: string
}

export { formPermission } from './permissions.js'
