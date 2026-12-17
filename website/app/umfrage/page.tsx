import { pageMetadata } from '@/content/social'
import SurveyForm from './survey-form'
import styles from './survey.module.css'

export const metadata = pageMetadata('umfrage', {
  title: 'Umfrage zur Praxissoftware',
  description: 'Welche Funktionen braucht deine Praxis? Sag uns, ob du OpenHealth testen möchtest und wie du zu einer Genossenschaft stehst.',
})

export default function Survey() {
  return (
    <section className={styles.survey}>
      <div className={styles.intro}>
        <div className="eyebrow">OpenHealth-Umfrage · ca. 3 Minuten</div>
        <h1>Was braucht deine Praxis?</h1>
        <p>Deine Antworten helfen uns, die nächsten Funktionen auszuwählen und zu klären, ob wir OpenHealth gemeinsam als Genossenschaft tragen wollen.</p>
      </div>
      <noscript>Bitte aktiviere JavaScript, um an der Umfrage teilzunehmen.</noscript>
      <SurveyForm />
    </section>
  )
}
