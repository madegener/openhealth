import {z} from 'zod'
import {copyable} from '../shared/form-builder.js'
import {moduleManifest,type ModuleManifest} from '../shared/modules.js'
import {triggers,type Trigger} from '../shared/practice.js'
import {profileLimit} from '../shared/profiles.js'

export const name=z.string().trim().min(1).max(100).regex(/^[^\0]+$/)
export const digest=z.string().regex(/^[a-f0-9]{64}$/)
const formsOnly=(m:ModuleManifest)=>copyable({...m,installed:true,active:false}) && Buffer.byteLength(JSON.stringify(m))<=128*1024
const component=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('module'),id:z.string().regex(/^[a-z][a-z0-9-]{0,62}$/),
    version:z.string().max(32).regex(/^\d+\.\d+\.\d+$/),sha256:digest}),
  z.strictObject({kind:z.literal('form'),manifest:moduleManifest.refine(formsOnly)}),
  z.strictObject({kind:z.literal('template'),name,text:z.string().min(1).max(8000).regex(/^[^\0]+$/)}),
  z.strictObject({kind:z.literal('rule'),name,title:name,delay:z.int().min(0).max(365),active:z.literal(false),
    event:z.enum(Object.keys(triggers) as [Trigger,...Trigger[]])}),
])
export const profile=z.strictObject({format:z.literal('openhealth-profile'),version:z.literal(1),items:z.array(component).min(1).max(100)})
  .refine(p=>Buffer.byteLength(JSON.stringify(p))<=profileLimit,'Profil auf 192 KiB begrenzen.')
