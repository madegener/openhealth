import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CirclePlay, GitBranch } from 'lucide-react'

export function TourLink() {
  return <Link className="btn btn-blue" href="/rundgang/"><CirclePlay size={21} /> Rundgang starten</Link>
}

export function RepoLink() {
  const url = process.env.OPENHEALTH_REPOSITORY_URL
  if (!url || !url.startsWith('https://')) return null
  return <a className="btn btn-white" href={url}><GitBranch size={18} /> Zum Repository <ArrowUpRight size={16} /></a>
}

export function Intro({ kicker, title, children, actions }: {
  kicker: string; title: string; children: React.ReactNode; actions?: React.ReactNode
}) {
  return (
    <div className="intro">
      <div className="wrap">
        <div className="eyebrow">{kicker}</div>
        <h1>{title}</h1>
        <p className="lead">{children}</p>
        {actions}
      </div>
    </div>
  )
}

export function Invitation() {
  return (
    <section id="mitgestalten" className="invitation">
      <div className="wrap text-center">
        <h2>Gestalte OpenHealth mit.</h2>
        <p>Ein Beispiel aus dem Praxisalltag, eine Korrektur im Handbuch oder ein neues Modul – jeder Beitrag hilft.</p>
        <Link className="btn btn-ink" href="/projekt/#mitmachen">So kannst du mitmachen <ArrowRight size={18} /></Link>
      </div>
    </section>
  )
}
