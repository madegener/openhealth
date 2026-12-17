import { pageMetadata } from '@/content/social'
import SurveyForm from './survey-form'
import styles from './survey.module.css'

export const metadata = pageMetadata('umfrage', {
  title: 'Umfrage zum Projekt',
  description: 'Was wünschst du dir von OpenHealth? Teile deine Ideen zu offener Praxissoftware, zur Mitarbeit und zu einer möglichen Genossenschaft.',
})

export default function Survey() {
  return (
    <section className={styles.survey}>
      <div className={styles.intro}>
        <div className={styles.title}>
          <div className="eyebrow">OpenHealth-Umfrage · ca. 3 Minuten</div>
          <h1>Was wünschst du dir von OpenHealth?</h1>
        </div>
        <p>Arbeitest du in einer Praxis, entwickelst du Software oder bist du einfach neugierig? Hilf uns zu entscheiden, was wir zuerst angehen und ob eine Genossenschaft zu OpenHealth passt.</p>
      </div>
      <noscript>Bitte aktiviere JavaScript, um an der Umfrage teilzunehmen.</noscript>
      <SurveyForm />
    </section>
  )
}
