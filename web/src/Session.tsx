import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, KeyRound } from 'lucide-react'
import { Button, LinkButton } from '@/components/ui/button'
import { api, Brand, err, ErrorBox, Loading } from './common'
import { openWorkspace, type Me, type Screen, type WorkspaceSession } from './workspaceSession'

function loginError(code: string | null) {
  switch (code) {
    case 'denied': return 'Dieses Konto hat keinen Zugang zu OpenHealth. Bitte wenden Sie sich an die Praxisleitung.'
    case 'expired': return 'Die Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.'
    case 'unavailable': return 'Keycloak ist derzeit nicht erreichbar. Bitte versuchen Sie es später erneut.'
    case 'invalid': return 'Die Anmeldung konnte nicht bestätigt werden. Bitte versuchen Sie es erneut.'
  }
}

export function SessionGate({children}: {children: (session: WorkspaceSession) => ReactNode}) {
  const [environment, setEnvironment] = useState<Me['environment']>()
  const [screen, show] = useState<Screen>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let dispose: (() => void) | undefined
    const query = new URLSearchParams(location.search)
    const error = loginError(query.get('authError'))
    if (query.has('authError')) history.replaceState(null, '', location.pathname)
    // Never restore a cached patient record after browser back/forward navigation.
    window.addEventListener('pagehide', event => {
      if (event.persisted) document.documentElement.hidden = true
    }, { signal })
    window.addEventListener('pageshow', event => {
      if (event.persisted) location.reload()
    }, { signal })
    api<Me>('/me', 'GET', undefined, AbortSignal.any([signal, AbortSignal.timeout(10000)])).then(session => {
      if (signal.aborted) return
      setEnvironment(session.environment)
      if (error || !session.user) return show({ error })
      dispose = openWorkspace(session, show)
    }).catch(e => {
      if (!signal.aborted) show({ error: e.name === 'TimeoutError' ? 'Der Praxisserver antwortet nicht.' : err(e), retry: () => location.reload() })
    })
    return () => { controller.abort(); dispose?.() }
  }, [])

  if (!screen) return <div className="center"><Brand/><Loading/></div>
  const marker = <span className={'environment '+(environment ?? 'unknown')}>
    {environment==='test'?'Testbetrieb · Nur Testdaten':environment==='practice'?'Praxiskonfiguration · 10.0 Alpha · Nur Testdaten':'Betriebsart unbekannt'}
  </span>
  if ('user' in screen) return <>{marker}{children(screen)}</>
  return <main className="auth">
    <svg className="auth-lines" aria-hidden="true" viewBox="0 0 1600 800" preserveAspectRatio="none">
      {Array.from({ length: 28 }, (_, i) =>
        <path key={i} d={`M-10 ${260 + i * 14} C350 ${-80 + i * 32} 495 ${880 - i * 11} 820 470 S1350 ${100 + i * 24} 1610 ${320 + i * 8}`}/>
      )}
    </svg>
    <section className="auth-panel" aria-labelledby="login-title">
      <Brand/>
      {marker}
      <h1 id="login-title">{screen.retry ? 'Verbindung unterbrochen' : screen.locked ? 'Arbeitsplatz gesperrt' : 'Willkommen'}</h1>
      {!screen.retry && <p>{screen.locked ? 'Melden Sie sich erneut an, um OpenHealth zu öffnen.' : 'Melden Sie sich mit Ihrem persönlichen Praxiskonto an.'}</p>}
      <ErrorBox message={screen.error}/>
      {screen.retry
        ? <Button onPress={screen.retry}>Erneut versuchen</Button>
        : <LinkButton href="/api/v1/auth/login">Mit Keycloak anmelden<ArrowRight/></LinkButton>}
      {!screen.retry && <small><KeyRound size={15}/>Zugang erhalten Sie von Ihrer Praxisleitung.</small>}
    </section>
  </main>
}
