const email = 'robert@polyxo.de'

export function ProjectEmail() {
  return <a className="text-[var(--blue)] underline underline-offset-4" href={`mailto:${email}`}>{email}</a>
}

export function ProjectContact() {
  return (
    <address className="text-lg leading-relaxed not-italic">
      <strong>Robert Gühne</strong> (privat)<br />
      c/o Polyxo Studios GmbH<br />
      Reudnitzer Straße 1<br />
      04103 Leipzig
      <div className="mt-3"><ProjectEmail /></div>
    </address>
  )
}
