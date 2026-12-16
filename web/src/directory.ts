import { useEffect, useState } from 'react'
import type { PatientPage, PatientSummary } from '../../shared/types'
import { api, err } from './common'

// Keep search terms out of URLs and never associate a stale response with
// a newer query or another patient.
export function useDirectory(q:string, offset=0, limit=30, enabled=true, revision=0): {data?: PatientPage,error?: string} {
  const key = JSON.stringify([q,offset,limit,revision])
  const [result,set] = useState<{key:string,data?:PatientPage,error?:string}>()
  useEffect(()=>{
    if (!enabled) return
    const controller = new AbortController()
    const {signal} = controller
    const timer = window.setTimeout(()=>{
      api<PatientPage>('/patients/search','POST',{q,offset,limit},signal)
        .then(data=>{if (!signal.aborted) set({key,data})})
        .catch(e=>{if (!signal.aborted) set({key,error:err(e)})})
    },q ? 110 : 0)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[key,q,offset,limit,enabled])
  return enabled && result?.key===key ? result : {}
}

// Only resolve names referenced by the displayed calendar, tasks or audit log.
export function useLookup(ids:string[],revision:number|string=0): {data?:PatientSummary[],error?:string} {
  const key = [...new Set(ids)].sort().join(',')
  const [result,set] = useState<{key:string,data?:PatientSummary[],error?:string}>()
  useEffect(()=>{
    if (!key) return
    const controller=new AbortController()
    const {signal} = controller
    async function lookup() {
      const remaining=key.split(',')
      const data:PatientSummary[]=[]
      while(remaining.length && !signal.aborted) {
        const part = await api<PatientSummary[]>('/patients/lookup','POST',{ids:remaining.splice(0,200)},signal)
        data.push(...part)
      }
      if (!signal.aborted) set({key,data})
    }
    lookup().catch(e=>{if (!signal.aborted) set({key,error:err(e)})})
    return ()=>controller.abort()
  },[key,revision])
  return !key ? {data:[] as PatientSummary[],error:undefined} : result?.key===key ? result : {}
}
