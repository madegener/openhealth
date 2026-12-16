import { Workspace } from './App'
import { exampleId, guest, options, specialty } from './demo'
import './demo.css'

export function PublicDemo() {
  return <>
    <div className="environment test demo-bar">
      <span>Online-Demo · Nur lesen<span> · Fiktive Daten</span></span>
      <select aria-label="Fachbereich wechseln" value={specialty} onChange={event => {
        const url = new URL(location.href)
        url.searchParams.set('fachbereich', event.target.value)
        location.assign(url)
      }}>
        {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <Workspace user={guest} exampleId={exampleId}/>
  </>
}
