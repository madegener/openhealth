import { sendRequest, resetRetries } from './retry'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { AlertCircle, LoaderCircle, X, type LucideIcon } from 'lucide-react'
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
export const padDate = (day: string) => day.split('-').reverse().join('.')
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

export function saveFile(blob:Blob, filename:string) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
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

export function Avatar({name, size = 34}: {name: string, size?: number}) {
  const parts = name.replace(/^Dr\.\s*/i, '').split(/\s+/)
  const initials = parts.map(w => w[0]).slice(0, 2).join('').toUpperCase()
  const hue = [217, 267, 171, 26, 335, 195][(initials.charCodeAt(0) + initials.charCodeAt(1) || 0) % 6]
  return <span aria-hidden className="avatar" style={{width: size, height: size, fontSize: size * .34, background: 'hsl(' + hue + ' 76% 93%)', color: 'hsl(' + hue + ' 60% 35%)'}}>{initials}</span>
}

export function ErrorBox({message}: {message?: string}) {
  return message ? <div role="alert" className="error"><AlertCircle size={16}/>{message}</div> : null
}
export function Loading({error}: {error?: string}) {
  return <div className="loading" role="status">{error ? <ErrorBox message={error}/> : <><LoaderCircle size={20} className="spin"/>Wird geladen …</>}</div>
}
export function Empty({icon: Icon, children}: {icon: LucideIcon, children: ReactNode}) {
  return <div className="empty"><Icon size={28}/>{children}</div>
}

// Keep Tab inside an open overlay even at the boundary with browser chrome.
// Recompute the edges for steps, disabled fields, hidden panels and busy forms.
export function containTab(event:KeyboardEvent<HTMLElement>) {
  if(event.key!=='Tab' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return
  const fields=Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    'button,a[href],input,select,textarea,[tabindex],[contenteditable="true"]'
  )).filter(item=>item.tabIndex>=0 && !item.matches(':disabled') && !item.closest('[inert]') &&
    item.getClientRects().length && getComputedStyle(item).visibility==='visible')
  const first=fields[0],last=fields.at(-1)
  if(!first || document.activeElement===(event.shiftKey ? first : last)) {
    event.preventDefault()
    const target=event.shiftKey ? last : first
    target?.focus()
  }
}

export function Modal({title, onClose, children, className = ''}: {
  title: string, onClose: () => void, children: ReactNode, className?: string,
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading=useId()
  useLayoutEffect(() => {
    const node = ref.current!
    const trigger=document.activeElement
    node.showModal()
    node.querySelector<HTMLElement>('[data-focus]:not(:disabled)')?.focus()
    return () => {
      node.close()
      if (trigger instanceof HTMLElement && trigger.isConnected && trigger!==document.body) trigger.focus({preventScroll:true})
      // An action may have removed the launcher, e.g. after saving a new record.
      queueMicrotask(()=>{
        if(document.activeElement===document.body && !document.querySelector('dialog[open]')) {
          const main=document.querySelector<HTMLElement>('#workspace-content:not([inert])')
          const fallback=main ?? document.querySelector<HTMLElement>('#workspace-sidebar [aria-current]')
          fallback?.focus()
        }
      })
    }
  }, [])
  return <dialog aria-labelledby={heading} onKeyDown={containTab} className={'modal ' + className} ref={ref}
    onCancel={event => {event.preventDefault(); onClose()}}
    onClick={event => {if (event.target === event.currentTarget) onClose()}}>
    <div className="modal-body">
      <div className="modal-head"><h2 id={heading}>{title}</h2><button type="button" className="icon" aria-label="Schließen" onClick={onClose}><X/></button></div>
      {children}
    </div>
  </dialog>
}

export function Actions({onClose, action, label = 'Speichern', children}: {
  onClose: () => void, action: ReturnType<typeof useAction>, label?: string, children?: ReactNode,
}) {
  return <><ErrorBox message={action.error}/><footer className="actions">
    {children}<span className="grow"/>
    <button className="btn" type="button" onClick={onClose}>Abbrechen</button>
    <button className="btn primary" disabled={action.busy}>{action.busy && <LoaderCircle className="spin"/>}{label}</button>
  </footer></>
}

export function Popover({button, label, children, className = '', align = 'right'}: {
  button: ReactNode, label: string, children: (close: () => void) => ReactNode, className?: string, align?: 'right'|'left',
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const panel=useId()
  const keyboard=useRef(false)
  const dismiss=()=>{
    setOpen(false)
    ref.current?.querySelector('button')?.focus()
  }
  useLayoutEffect(()=>{
    if(open && keyboard.current) {
      ref.current?.querySelector<HTMLElement>('.pop-content :is(a[href],button:enabled,input:enabled)')?.focus()
    }
  },[open])
  useEffect(() => {
    if (!open) return
    const pointer = (e: PointerEvent) => {if (!ref.current?.contains(e.target as Node)) setOpen(false)}
    document.addEventListener('pointerdown', pointer)
    return () => {
      document.removeEventListener('pointerdown', pointer)
    }
  }, [open])
  return <div className="popover" ref={ref} onKeyDown={e=>{
    if(open && e.key==='Escape') {
      e.preventDefault()
      e.stopPropagation()
      dismiss()
    }
  }} onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }}>
    <button type="button" className={className} aria-label={label} aria-expanded={open}
      aria-controls={open ? panel : undefined} onClick={event=>{
        keyboard.current=event.detail===0
        setOpen(o=>!o)
      }}>{button}</button>
    {open && <div id={panel} className={'pop-content ' + align}>{children(dismiss)}</div>}
  </div>
}
