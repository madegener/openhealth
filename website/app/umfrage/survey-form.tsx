'use client'

import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, ArrowRight, Check, CircleCheck, Send } from 'lucide-react'
import { ProjectEmail } from '@/components/project-contact'
import { choices, contributions, development, features, perspectives, practice, questions, survey, type Answers } from '@/content/survey'
import styles from './survey.module.css'

const steps = ['Über dich', 'Wünsche', 'Mitmachen']
const endpoint = '/api/umfrage/'
const initial: Answers = {
  perspectives: [], goal: '', developer: '', contributions: [],
  role: '', software: '', cost: '', pain: '', barrier: '', features: [], extra: '',
  need: '', testing: '', services: '', cooperative: '', comment: '',
  contact: false, email: '', consent: false,
}

export default function SurveyForm() {
  const [step, setStep] = useState(0)
  const [receipt, setReceipt] = useState('')
  const [failed, setFailed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const submissionKey = useRef('')
  const { register, watch, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<Answers>({
    resolver: zodResolver(survey), defaultValues: initial,
  })
  const background = watch('perspectives') ?? []
  const inPractice = background.includes(practice)
  const develops = background.includes(development)
  const selected = watch('features')
  const count = selected.length + Number(!!watch('extra').trim())
  const contact = watch('contact')
  const last = step === steps.length - 1

  function focusHeading() {
    requestAnimationFrame(() => heading.current?.focus())
  }
  function move(to: number) {
    setFailed(false)
    setStep(to)
    focusHeading()
  }
  const submit = handleSubmit(async data => {
    setFailed(false)
    try {
      submissionKey.current ||= crypto.randomUUID()
      const result = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: submissionKey.current, answers: data }),
        signal: AbortSignal.timeout(15000), redirect: 'error',
      })
      const body = await result.json()
      if (!result.ok || !body.receipt) throw new Error()
      setReceipt(body.receipt)
      focusHeading()
    } catch {
      setFailed(true)
    }
  })

  function textField(name: 'role' | 'software' | 'pain' | 'barrier' | 'comment' | 'extra' | 'goal' | 'developer', placeholder: string) {
    const long = !['role', 'software', 'extra'].includes(name)
    return <label className={styles.field}>
      {questions[name]}
      {long ? <textarea {...register(name)} rows={2} maxLength={600} placeholder={placeholder} /> :
        <input {...register(name)} maxLength={120} placeholder={placeholder} />}
    </label>
  }

  function multiple(name: 'perspectives' | 'contributions', hint: string) {
    const options = name === 'perspectives' ? perspectives : contributions
    return <fieldset>
      <legend>{questions[name]}</legend>
      <p className={styles.hint}>{hint}</p>
      <div className={styles.options}>
        {options.map(value => <label key={value}>
          <input type="checkbox" value={value} {...register(name)} />{value}
        </label>)}
      </div>
    </fieldset>
  }

  function dropdown(name: keyof typeof choices) {
    return <label className={styles.field}>
      {questions[name]}
      <select {...register(name)}>
        <option value="">Keine Angabe</option>
        {choices[name].map(value => <option key={value}>{value}</option>)}
      </select>
    </label>
  }

  return <div className={styles.card}>
    {receipt ? <div className={styles.fields}>
      <CircleCheck size={44} color="var(--blue)" />
      <h2 tabIndex={-1} ref={heading}>Danke für deine Antworten!</h2>
      <p>Wir haben deine Rückmeldung gespeichert. Bewahre diesen Code auf, falls du sie später löschen lassen möchtest.</p>
      <code>{receipt}</code>
      <a className="text-link" href="/projekt/#mitmachen">Weitere Möglichkeiten zum Mitmachen <ArrowRight /></a>
    </div> : <>
      <ol className={styles.steps} aria-label="Fortschritt">
        {steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined}>
          <span>{index < step ? <Check size={16} aria-label="Erledigt" /> : index + 1}</span>{label}
        </li>)}
      </ol>
      <h2 tabIndex={-1} ref={heading}>{['Dein Hintergrund', 'Deine Wünsche', 'Wie möchtest du mitmachen?'][step]}</h2>
      <form method="post" noValidate onSubmit={event => {
        event.preventDefault()
        if (isSubmitting) return
        if (!last) move(step + 1)
        else void submit(event)
      }}>
        <fieldset disabled={isSubmitting}>
          <div className={styles.fields} hidden={step !== 0}>
            {multiple('perspectives', 'Mehrfachauswahl möglich. Deine Auswahl bestimmt, welche Fragen du siehst.')}
            <p className={styles.fine}>Du kannst Fragen überspringen und ohne E-Mail-Adresse teilnehmen. Bitte nenne keine Namen, Patienten- oder Gesundheitsdaten.</p>
            {textField('role', 'z. B. Empfang oder IT')}
            {inPractice && <>
              {textField('software', 'Produktname oder „keine“')}
              {dropdown('cost')}
              {textField('pain', 'Was kostet dich besonders viel Zeit?')}
            </>}
          </div>
          <div className={styles.fields} hidden={step !== 1}>
            {textField('goal', 'Welches Problem würdest du als Erstes lösen?')}
            {develops && textField('developer', 'z. B. ein lokales Testsystem, eine API-Doku oder erste kleine Aufgaben')}
            {inPractice && textField('barrier', 'z. B. Datenübernahme, Schulung oder Kosten')}
            {inPractice && <fieldset>
              <legend>{questions.features}</legend>
              <p className={styles.hint} aria-live="polite">{count} von 5 ausgewählt · Weniger sind auch möglich.</p>
              <div className={styles.options}>
                {features.map(value => <label key={value}>
                  <input type="checkbox" value={value} {...register('features')}
                    disabled={count >= 5 && !selected.includes(value)} />{value}
                </label>)}
              </div>
              {selected.length < 5 && textField('extra', 'Eigene Funktion ergänzen')}
              {errors.features && <p role="alert">{errors.features.message}</p>}
            </fieldset>}
            {dropdown('need')}
          </div>
          <div className={styles.fields} hidden={step !== 2}>
            {multiple('contributions', 'Mehrfachauswahl möglich. Du kannst auch einfach deine Meinung teilen.')}
            {dropdown('testing')}
            {inPractice && dropdown('services')}
            <fieldset>
              <legend>{questions.cooperative}</legend>
              <p className={styles.hint}>Die Idee ist, dass Mitglieder die Entwicklung gemeinsam finanzieren und über Prioritäten mitentscheiden. Deine Antwort ist unverbindlich.</p>
              <div className={styles.radios}>
                {['', ...choices.cooperative].map(value => <label key={value}>
                  <input type="radio" {...register('cooperative')} value={value} />{value || 'Keine Angabe'}
                </label>)}
              </div>
            </fieldset>
            {textField('comment', 'Zum Beispiel eine andere Idee zur Finanzierung')}
            {errors.comment && <p role="alert">{errors.comment.message}</p>}
            <label className={styles.check}>
              <input type="checkbox" {...register('contact', { onChange: event => {
                if (!event.target.checked) setValue('email', '', { shouldValidate: true })
              } })} />
              Ich möchte für Rückfragen, Mitarbeit, Tests oder ein Gespräch zur Genossenschaft per E-Mail kontaktiert werden (freiwillig).
            </label>
            {contact && <label className={styles.field}>E-Mail-Adresse
              <input type="email" autoComplete="email" maxLength={254} {...register('email')} aria-invalid={!!errors.email} />
              {errors.email && <span role="alert">{errors.email.message}</span>}
            </label>}
            <label className={styles.check}>
              <input type="checkbox" {...register('consent')} required />
              Ich bin damit einverstanden, dass OpenHealth meine Antworten zur Planung des Projekts speichert und auswertet.
            </label>
            {errors.consent && <p role="alert">{errors.consent.message}</p>}
            <p className={styles.fine}>Einwilligungen kannst du jederzeit widerrufen. <a href="/datenschutz/#umfrage" target="_blank" rel="noopener">Datenschutz zur Umfrage</a></p>
            {failed && <p role="alert">Der Eingang konnte nicht bestätigt werden. Deine Angaben sind noch hier. Bitte versuche es erneut oder schreibe an <ProjectEmail />.</p>}
          </div>
          <div className={styles.actions}>
            {step > 0 && <button className="btn btn-white" type="button" onClick={() => move(step - 1)}><ArrowLeft size={18} /> Zurück</button>}
            <button type="submit" className="btn btn-blue">
              {!last ? <>Weiter <ArrowRight size={18} /></> :
                isSubmitting ? 'Wird gesendet …' : <>Absenden <Send size={17} /></>}
            </button>
          </div>
        </fieldset>
      </form>
    </>}
  </div>
}
