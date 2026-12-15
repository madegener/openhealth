import type {RequestHandler} from 'express'
import {features,type Feature} from '../shared/features.js'
import {ApiError} from './helpers.js'

export function disabledFeatures() {
  const values=(process.env.OPENHEALTH_DISABLED_FEATURES ?? '').split(',').map(s=>s.trim()).filter(Boolean)
  if (values.some(value=>!features.includes(value as Feature))) throw new Error('Unbekannter Eintrag in OPENHEALTH_DISABLED_FEATURES.')
  return features.filter(id=>values.includes(id))
}
export function enabled(feature:Feature) {
  return !disabledFeatures().includes(feature)
}
export function requireFeature(feature:Feature):RequestHandler {
  return (_req,_res,next)=>{
    if(!enabled(feature)) throw new ApiError(404,'Erweiterung ist abgeschaltet.')
    next()
  }
}
