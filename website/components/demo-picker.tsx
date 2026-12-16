'use client'

import { useId, useRef } from 'react'
import { ArrowRight, CirclePlay, Dumbbell, MessagesSquare, Stethoscope, X } from 'lucide-react'
import styles from './demo-picker.module.css'

const practices = [
  { id: 'physiotherapie', name: 'Physiotherapie', icon: Dumbbell, example: 'Heilmittelverordnung und Übungsplan' },
  { id: 'psychotherapie', name: 'Psychotherapie', icon: MessagesSquare, example: 'Sitzungsprotokoll und Schlaftagebuch' },
  { id: 'hausarztpraxis', name: 'Hausarztpraxis', icon: Stethoscope, example: 'Laborbefund und Blutdruckprotokoll' },
]

export default function DemoPicker({ url, primary }: { url: string, primary?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  return <>
    <button type="button" className={primary ? 'btn btn-blue' : styles.footerLink}
      aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      {primary && <CirclePlay size={21} aria-hidden />}Online-Demo
    </button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={title}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
      <div className={styles.inner}>
        <button type="button" className={styles.close} aria-label="Schließen" onClick={() => dialog.current?.close()}>
          <X size={21} aria-hidden />
        </button>
        <div className={styles.kicker}>Online-Demo</div>
        <h2 id={title}>Fachbereich wählen</h2>
        <div className={styles.options}>
          {practices.map(({id, name, icon: Icon, example}) => {
            const href = new URL(url)
            href.searchParams.set('fachbereich', id)
            return <a key={id} href={href.toString()}>
              <span className={styles[id]}><Icon size={24} aria-hidden /></span>
              <span><strong>{name}</strong><small>{example}</small></span>
              <ArrowRight size={20} aria-hidden />
            </a>
          })}
        </div>
        <div className={styles.hint}>Ohne Anmeldung im Lesemodus. Alle Daten sind erfunden.</div>
      </div>
    </dialog>
  </>
}
