import type { User } from '../../shared/types'
import { api, ApiError, setSessionId } from './common'

type Account = { user: User, accountUrl: string, adminUrl?: string, catalogRevision?: string, environment?: 'test'|'practice' }
type Session = Account & { sessionId: string, idleSeconds: number, idleUntil: string, expiresAt: string, serverNow?: string }
export type Me = Session | { user: null, environment?: Account['environment'] }
export type WorkspaceSession = Account & { lock: () => void, logout: () => void, switchUser: () => void }
type LoginState = { locked?: boolean, error?: string, retry?: () => void }
export type Screen = WorkspaceSession | LoginState | undefined

export function openWorkspace(session: Session, show: (screen: Screen) => void) {
  const { sessionId, user, accountUrl, adminUrl, catalogRevision } = session
  let workspace: WorkspaceSession = { user, accountUrl, adminUrl, catalogRevision, environment:session.environment,
    lock: () => end('lock'), logout: () => end('logout'), switchUser: () => end('switch') }
  // The backend caps the session at the first grant expiry. Compensate for
  // workstation clock drift, including when browser activity extends idle time.
  const offset = session.serverNow ? Date.now() - Date.parse(session.serverNow) : 0
  const expiresAt = Date.parse(session.expiresAt) + offset
  const scoped = user.coverageOnly || user.teamOnly
  const checkEvery = scoped ? 5000 : 60000
  const idleMs = session.idleSeconds * 1000
  let deadline = Math.min(expiresAt, Date.parse(session.idleUntil) + offset, Date.now() + idleMs)
  if (!sessionId || !(deadline > Date.now())) {
    show({ locked: true })
    return
  }

  const channel = new BroadcastChannel('openhealth-session')
  const controller = new AbortController()
  const { signal } = controller
  let idleTimer: number
  let pollTimer: number
  let checking = false
  let visibilityEpoch = 0
  let covered = false
  let lastActivitySent = 0

  function dispose() {
    controller.abort()
    document.documentElement?.classList.remove('coverage-await')
    channel.close()
    clearTimeout(idleTimer)
    clearTimeout(pollTimer)
    setSessionId()
  }

  function expire() {
    channel.postMessage({ type: 'closed', sessionId })
    dispose()
    show({ locked: true })
  }

  function end(action: 'lock' | 'logout' | 'switch') {
    if (signal.aborted) return
    channel.postMessage({ type: 'closed', sessionId })
    dispose()
    return confirmEnd(action)
  }

  // Always bind retries to the original workspace, even if another tab has since signed in.
  async function confirmEnd(action: 'lock' | 'logout' | 'switch') {
    show(undefined)
    try {
      const result = await api<{logoutUrl: string}>('/' + (action === 'switch' ? 'lock' : action), 'POST', undefined, AbortSignal.timeout(10000), sessionId)
      if (action === 'switch') return location.replace('/api/v1/auth/login')
      if (action === 'logout') return location.replace(result.logoutUrl)
      show({ locked: true })
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) show({ locked: true })
      else show({
        error: 'Der Praxisserver hat die Abmeldung nicht bestätigt. Die Sitzung kann noch aktiv sein. Bitte versuchen Sie es erneut, bevor Sie den Arbeitsplatz verlassen.',
        retry: () => confirmEnd(action),
      })
    }
  }

  function scheduleLock(next: number) {
    deadline = Math.min(expiresAt, Date.now() + idleMs, Math.max(deadline, next))
    clearTimeout(idleTimer)
    idleTimer = window.setTimeout(() => end('lock'), deadline - Date.now())
  }

  // Only actual interactions in a visible tab may extend the session.
  async function activity(event: Event) {
    if (!event.isTrusted || document.hidden) return
    const now = Date.now()
    if (now >= deadline) return end('lock')
    if (now - lastActivitySent < 30000) return
    lastActivitySent = now
    try {
      await api('/activity', 'POST', undefined, signal)
      if (signal.aborted) return
      scheduleLock(now + idleMs)
      channel.postMessage({ type: 'activity', sessionId, deadline })
    } catch {
      // A failed heartbeat never extends the lock timer. A 401 triggers sessionexpired.
    }
  }

  async function verify() {
    if (document.hidden) {
      // A suspended tab may miss the broadcast from a different workstation session.
      // Keep all roles covered until a fresh check for this visibility cycle finishes.
      visibilityEpoch++
      covered = true
      document.documentElement?.classList.add('coverage-await')
      return
    }
    if (checking) return
    if (Date.now() >= deadline) return end('lock')
    clearTimeout(pollTimer)
    checking = true
    const epoch = visibilityEpoch
    try {
      const current = await api<Me>('/me', 'GET', undefined, AbortSignal.any([signal, AbortSignal.timeout(10000)]))
      if (signal.aborted) return
      if (!current.user || current.sessionId !== sessionId || current.user.id !== user.id) return expire()
      if (epoch !== visibilityEpoch || document.hidden) return
      covered = false
      document.documentElement?.classList.remove('coverage-await')
      if (current.catalogRevision !== workspace.catalogRevision || current.environment !== workspace.environment ||
          JSON.stringify(current.user) !== JSON.stringify(workspace.user)) {
        workspace = { ...workspace, user: current.user, catalogRevision: current.catalogRevision, adminUrl: current.adminUrl, environment:current.environment }
        show(workspace)
      }
      scheduleLock(Date.parse(current.idleUntil) + offset)
      pollTimer = window.setTimeout(verify, checkEvery)
    } catch {
      if ((scoped || covered) && !signal.aborted) return end('lock')
      // The local lock timer remains in force even if the practice server is offline.
      if (!signal.aborted) pollTimer = window.setTimeout(verify, 10000)
    } finally {
      checking = false
      if (!signal.aborted && epoch !== visibilityEpoch && !document.hidden) void verify()
    }
  }

  channel.onmessage = ({ data }) => {
    const same = data.sessionId === sessionId
    if ((data.type === 'opened' && !same) || (data.type === 'closed' && same)) {
      dispose()
      show({ locked: true })
    } else if (same && data.type === 'activity' && Number.isFinite(data.deadline) && data.deadline > deadline) {
      scheduleLock(data.deadline)
      lastActivitySent = Math.max(lastActivitySent, deadline - idleMs)
    }
  }
  window.addEventListener('sessionexpired', expire, { signal })
  window.addEventListener('focus', verify, { signal })
  document.addEventListener('visibilitychange', verify, { signal })
  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
    window.addEventListener(event, activity, { signal, passive: true, capture: true })
  }
  pollTimer = window.setTimeout(verify, checkEvery)
  scheduleLock(deadline)
  setSessionId(sessionId)
  channel.postMessage({ type: 'opened', sessionId })
  if (document.hidden) void verify()
  show(workspace)
  return dispose
}
