import { FormActions } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { sendRequest, resetRetries } from './retry'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { Patient, User } from '../../shared/types'
import { asDate } from '../../shared/dates'

export const roles = { admin: 'Praxisleitung', technical:'Technik', custom:'Individuell', reception: 'Empfang', practitioner: 'Behandlung' }
export const statusLabels = { planned: 'Geplant', arrived: 'Eingetroffen', completed: 'Abgeschlossen' }
export const fullName = (patient?: Pick<Patient,'firstName'|'lastName'>) => patient ? [patient.firstName, patient.lastName].join(' ') : 'Unbekannt'
export const canTreat = (user: User) => user.active && (user.canTreat ?? user.permissions?.includes('core.records.write') ?? false)
export const formatDay = (day: string, format: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) =>
  asDate(day).toLocaleDateString('de-DE', { timeZone: 'UTC', ...format })
export const formatTimestamp = (ts: string) => new Date(ts).toLocaleString('de-DE', {
  timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short',
})
export {padDate,saveFile} from './local-file'
export const err = (error: unknown) => error instanceof Error ? error.message : 'Unbekannter Fehler'

// A public binding to the workspace loaded by /me. The credential stays in an HttpOnly cookie.
let sessionId: string | undefined
export function setSessionId(id?: string) {
  if (sessionId !== id) resetRetries()
  sessionId = id
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly current?:unknown) { super(message) }
}

export async function api<T>(url: string, method = 'GET', body?: unknown, signal?: AbortSignal, id = sessionId): Promise<T> {
  // The standalone demo never sends searches or other input to a server.
  if (import.meta.env?.MODE === 'public-demo') {
    const { readDemo } = await import('./demo')
    signal?.throwIfAborted()
    return readDemo<T>(url, method, body)
  }
  const headers = new Headers()
  if (method !== 'GET') headers.set('Content-Type', 'application/json')
  if (url !== '/me') {
    if (!id) throw new Error('Bitte melden Sie sich erneut an.')
    headers.set('X-OpenHealth-Session', id)
  }
  return sendRequest(url,{
    method, signal, headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store', redirect: 'error',
    keepalive: url === '/lock' || url === '/logout',
  },()=>id===sessionId,async res=>{
    if (res.status === 401 && id && id === sessionId) window.dispatchEvent(new Event('sessionexpired'))
    if (res.status === 204) return undefined as T
    const data = await res.json().catch(() => { throw new ApiError('Keine gültige Antwort vom Praxisserver.', res.status) })
    if (!res.ok) throw new ApiError(data.error ?? 'Die Anfrage ist fehlgeschlagen.', res.status, data.current)
    return data as T
  })
}

export async function fileApi(url: string, file?: File, payload?:object, signal?:AbortSignal) {
  const id = sessionId
  if (!id) throw new Error('Bitte neu anmelden.')
  return sendRequest(url,{
    method: file || payload ? 'POST' : 'GET', cache:'no-store', redirect:'error',
    headers: {'X-OpenHealth-Session':id, ...(file && {'Content-Type':'application/octet-stream', 'X-OpenHealth-Filename':encodeURIComponent(file.name)}),
      ...(payload && {'Content-Type':'application/json'})},
    body: payload ? JSON.stringify(payload) : file,
    signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(125000)]) : AbortSignal.timeout(125000),
  },()=>id===sessionId,async response=>{
    if (id !== sessionId) throw new Error('Die Sitzung wurde gewechselt.')
    if (response.status === 401) window.dispatchEvent(new Event('sessionexpired'))
    if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || 'Dateiübertragung fehlgeschlagen.')
    return response
  })
}

export async function downloadFile(url:string, payload?:object) {
  if (import.meta.env?.MODE === 'public-demo') {
    if (payload) throw new Error('Die Online-Demo ist schreibgeschützt.')
    return api<Blob>(url)
  }
  const id = sessionId
  const blob = await (await fileApi(url,undefined,payload)).blob()
  if (!id || id !== sessionId) throw new Error('Die Sitzung wurde gewechselt.')
  return blob
}

// Never display results from an old query while navigating between patient records.
export function useQuery<T>(url: string | null, revision: string | number = 0): { data?: T, error?: string } {
  const [result, setResult] = useState<{key: string, data?: T, error?: string}>()
  const key = url ?? ''
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    api<T>(url, 'GET', undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({key, data})
    }).catch(e => {
      if (!controller.signal.aborted) setResult({key, error: err(e)})
    })
    return () => controller.abort()
  }, [key, url, revision])
  return result?.key === key ? result : {}
}

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() }
    catch (e) { setError(err(e)) }
    finally { setBusy(false) }
  }
  function submit(action: (fields: FormData) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      void run(() => action(fields))
    }
  }
  return { busy, error, run, submit, clear:()=>setError('') }
}

export function Brand() {
  return <div className="brand"><img src="/openhealth.svg" alt="" width="31" height="31" />OpenHealth</div>
}

export { Avatar } from '@/components/ui/avatar'
export { Dialog as Modal, containTab } from '@/components/ui/dialog'
export { Empty } from '@/components/ui/empty'
export { Loading } from '@/components/ui/loading'
export { Popover } from '@/components/ui/popover'

export function ErrorBox({message}: {message?: string}) {
  return message ? <Alert>{message}</Alert> : null
}

export function Actions({onClose, action, label = 'Speichern', children}: {
  onClose: () => void, action: ReturnType<typeof useAction>, label?: string, children?: ReactNode,
}) {
  return <><ErrorBox message={action.error}/><FormActions>
    {children}<span className="grow"/>
    <Button variant="outline" type="button" onPress={onClose}>Abbrechen</Button>
    <Button type="submit" isDisabled={action.busy}>{action.busy && <Spinner size={20}/>}{label}</Button>
  </FormActions></>
}
