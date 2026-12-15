import { ProjectContact } from '@/components/project-contact'
import { Intro } from '@/components/shared'
import { pageMetadata } from '@/content/social'

export const metadata = pageMetadata('impressum', {
  title: 'Impressum',
  description: 'Name, Anschrift und E-Mail-Adresse des Betreibers von OpenHealth, einem persönlichen Projekt zu Versuchszwecken.',
})

export default function Impressum() {
  return (
    <>
      <Intro kicker="OpenHealth" title="Impressum">
        OpenHealth ist ein persönliches Projekt zu Versuchszwecken.
      </Intro>
      <div className="wrap guides">
        <section className="guide border-b border-[var(--rule)]">
          <h2>Kontakt</h2>
          <ProjectContact />
        </section>
      </div>
    </>
  )
}
