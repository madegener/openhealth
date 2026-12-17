import { Button, Toggle } from '@/components/ui/button'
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
      <Button variant="link" type="button" onPress={() => restart(false)}><RotateCcw size={14}/>Übung zurücksetzen</Button>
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
          <Toggle key={item} variant="outline" className={role === item ? 'filtered' : ''}
            isSelected={role === item} onPress={() => { switchTo(item); mark(false) }}>{item}</Toggle>)}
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
    {complete && <Button type="button" onPress={() => restart(true)}>
      {challenge ? 'Zweiten Fall wiederholen' : 'Ohne Hinweise üben'}
    </Button>}
    {desk && phase < 2 && <div className="academy-line academy-request">
      <b>{caller} · {waitlist ? 'Warteliste' : 'Buchungsanfrage'}</b>
      <Button variant="outline" type="button" aria-label={caller + ' bestätigen'} onPress={() => act('confirm', caller)}>Bestätigen</Button>
    </div>}
    <ul aria-label="Übungsgruppe">
      {seats.booked.map(person => <li key={person} className="academy-line">
        <span>{person}{!desk && !complete && <small> · Rückmeldung</small>}</span>
        {complete ? <small>Gebucht</small> : desk ?
          <Button variant="outline" type="button" aria-label={person + ' absagen'} onPress={() => act('cancel', person)}>Absagen</Button> :
          <Button variant="outline" type="button" aria-label={person + ' prüfen'} onPress={() => act('review', person)}>Prüfen</Button>}
      </li>)}
    </ul>
  </div>
}
