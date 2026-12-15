import { createRoot } from 'react-dom/client'
import { App, Workspace } from './App'

const root=createRoot(document.getElementById('root')!)
if (import.meta.env.MODE === 'public-demo') {
  document.title = 'OpenHealth · Online-Demo'
  void import('./demo').then(({guest}) => root.render(<>
    <span className="environment test">Online-Demo · Nur lesen · Beispieldaten</span>
    <Workspace user={guest}/>
  </>))
} else if (/^\/patienten-app\/?$/.test(location.pathname)) {
  void import('./PatientApp').then(({PatientApp})=>root.render(<PatientApp/>))
} else if (/^\/terminportal\/?$/.test(location.pathname)) {
  void import('./Portal').then(({Portal})=>root.render(<Portal/>))
} else if (/^\/uebungen\/?$/.test(location.pathname)) {
  void import('./ExercisesPortal').then(({ExercisesPortal})=>root.render(<ExercisesPortal/>))
} else if (/^\/aufnahme\/?$/.test(location.pathname)) {
  void import('./Tablet').then(({Tablet})=>root.render(<Tablet/>))
} else root.render(<App/>)
