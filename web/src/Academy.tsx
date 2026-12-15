import { useState } from 'react'
import { CheckCircle2, GraduationCap, RotateCcw } from 'lucide-react'
import {
  attempt, defaultLesson, startExercise, type AcademyAction, type AcademyLesson, type AcademyRole,
} from '../../shared/academy'
import './academy.css'

type Props = { capacity: number, waitlist?: boolean, lesson?: AcademyLesson }

export function Academy({ capacity, waitlist = true, lesson = defaultLesson() }: Props) {
  return <Lesson key={JSON.stringify([capacity, waitlist, lesson])} capacity={capacity} waitlist={waitlist} lesson={lesson}/>
}

// Keep the exercise in component memory. No draft, real patient selector,
// request or browser storage survives closing the workshop.
function Lesson({ capacity, waitlist, lesson }: Required<Props>) {
  const [current, set] = useState(() => startExercise({ capacity, waitlist }, lesson))
  const [role, switchTo] = useState<AcademyRole>('Empfang')
  const [error, mark] = useState(false)
  const { phase, cancelled, caller, seats, challenge, mistakes } = current
  const complete = phase === 3
  const desk = role === 'Empfang'
  function restart(next: boolean) {
    set(startExercise({ capacity, waitlist }, lesson, next))
    switchTo('Empfang')
    mark(false)
  }
  function act(action: AcademyAction, person: string) {
    const updated = attempt(current, role, action, person)
    mark(updated.mistakes !== mistakes)
    set(updated)
  }
  const hints = [
    'Wähle am Empfang die Absage von ' + cancelled + '.',
    waitlist ? 'Bestätige am Empfang das vereinbarte Nachrücken von ' + caller + '.' :
      'Bestätige am Empfang die neue Buchung für ' + caller + '.',
    'Wechsle zur Behandlung und prüfe die Rückmeldung von ' + caller + '.',
  ]
  return <div className="oh-academy">
    <div className="academy-line">
      <h3><GraduationCap size={19}/> OpenHealth Academy</h3>
      <button type="button" className="link" onClick={() => restart(false)}><RotateCcw size={14}/>Übung zurücksetzen</button>
    </div>
    <small>Nur erfundene Daten · Die Übung bleibt in diesem Fenster.</small>
    <div className="academy-case">
      <b>{challenge ? 'Zweiter Fall · Ohne Hinweise' : 'Erster Fall · Mit Anleitung'}</b>
      <p>{current.goal}</p>
      <p>{cancelled} hat abgesagt. {caller} hat am Telefon zugesagt und nach der Stunde eine persönliche Rückmeldung hinterlegt.</p>
    </div>
    <div className="academy-line">
      <div role="group" aria-label="Rolle im Übungsfall">
        {(['Empfang', 'Behandlung'] as const).map(item =>
          <button type="button" key={item} className={'btn' + (role === item ? ' filtered' : '')}
            aria-pressed={role === item} onClick={() => { switchTo(item); mark(false) }}>{item}</button>)}
      </div>
      <span>{seats.booked.length} von {capacity} belegt · {waitlist ? seats.waiting.length + ' auf der Warteliste' : 'Ohne Warteliste'}</span>
    </div>
    <div role="status" className="academy-status">
      {complete ? <>
        <b><CheckCircle2 size={17}/>Lernziel erreicht</b>
        <p>{cancelled} abgemeldet · {caller} bestätigt · Rückmeldung geprüft · Fehlversuche {mistakes}</p>
        {!desk && <p><strong>{caller}</strong> · {current.feedback}</p>}
      </> : <>
        {!challenge && <p>Schritt {phase + 1} von 3 · {hints[phase]}</p>}
        {error && <p className="danger">Das passt nicht zum Fall. Bitte erneut versuchen. Fehlversuche {mistakes}</p>}
      </>}
    </div>
    {complete && <button type="button" className="btn primary" onClick={() => restart(true)}>
      {challenge ? 'Zweiten Fall wiederholen' : 'Ohne Hinweise üben'}
    </button>}
    {desk && phase < 2 && <div className="academy-line academy-request">
      <b>{caller} · {waitlist ? 'Warteliste' : 'Buchungsanfrage'}</b>
      <button type="button" className="btn" aria-label={caller + ' bestätigen'} onClick={() => act('confirm', caller)}>Bestätigen</button>
    </div>}
    <ul aria-label="Übungsgruppe">
      {seats.booked.map(person => <li key={person} className="academy-line">
        <span>{person}{!desk && !complete && <small> · Rückmeldung</small>}</span>
        {complete ? <small>Gebucht</small> : desk ?
          <button type="button" className="btn" aria-label={person + ' absagen'} onClick={() => act('cancel', person)}>Absagen</button> :
          <button type="button" className="btn" aria-label={person + ' prüfen'} onClick={() => act('review', person)}>Prüfen</button>}
      </li>)}
    </ul>
  </div>
}
