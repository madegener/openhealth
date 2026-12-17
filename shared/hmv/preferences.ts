import {z} from 'zod'
import {fresh,orderSchema,type Catalog,type Order} from './model.js'

const preferenceSchema=z.object({
  area:z.int().min(-1).max(4).catch(-1),visit:z.boolean().nullable().catch(null),
  report:z.boolean().catch(false),prices:z.boolean().catch(true),rates:orderSchema.shape.prices.catch({}),
  tariff:z.string().optional()
})
export type Defaults=z.infer<typeof preferenceSchema>
export function preferences(raw:string|null,data:Catalog) {
  let stored:unknown
  try {stored=JSON.parse(raw||'{}')} catch {stored={}}
  const parsed=preferenceSchema.safeParse(stored)
  const prefs=parsed.success?parsed.data:preferenceSchema.parse({})
  const tariff=data.tariff??data.priceSource??data.profile
  const ask=!!Object.keys(prefs.rates).length&&prefs.tariff!==tariff
  const rates=Object.fromEntries(Object.entries(prefs.rates).filter(([id])=>Object.hasOwn(data.prices,id)))
  return {prefs:{...prefs,rates,tariff},ask}
}
export function fromDefaults(date:string,prefs:Defaults):Order {
  return {...fresh(date),area:prefs.area,visit:prefs.visit,report:prefs.report,prices:prefs.rates}
}
