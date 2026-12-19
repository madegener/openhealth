import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Blocks, Braces, ClipboardList, Download, FlaskConical, GitPullRequest, Globe, Hospital, House, Layers, MonitorPlay, Network, PanelsTopLeft, Terminal } from 'lucide-react'
import { CodeBlock, Pre } from 'fumadocs-ui/components/codeblock'
import release from '@/.generated/release.json'

const paths = [
  { icon: MonitorPlay, href: '/start/demo/', title: 'Run the demo', detail: 'Start OpenHealth with Docker Compose and check the database connection.' },
  { icon: Blocks, href: '/modules/quickstart/', title: 'Build your first module', detail: 'Create two linked forms and test them offline with the module SDK.' },
  { icon: Braces, href: '/api/reference/', title: 'Explore REST API v1', detail: 'Find an endpoint, check permissions and inspect request and response schemas.' },
]

export function Notice({ german = false }: { german?: boolean }) {
  return <div className="notice"><FlaskConical size={16} aria-hidden />{german ? 'Prototyp · Nur synthetische Daten' : 'Prototype · Use synthetic data only'}</div>
}

export function Kit() {
  return <div className="kit not-prose">
    <a download href={'/downloads/' + release.archive}><Download size={18} /> Download SDK {release.version} <small>ZIP</small></a>
    <div>SHA-256 <code>{release.sha256}</code></div>
  </div>
}

export function Home() {
  return <>
    <section className="hero">
      <div>
        <div className="release"><span>v{release.version}</span> Schema {release.schema}</div>
        <h1>Develop with <span>OpenHealth</span></h1>
        <p>OpenHealth is a self-hosted prototype for managing a healthcare practice. Run it locally, build a module or explore the API.</p>
        <Notice />
      </div>
      <img src="/layers.svg" loading="lazy" width="428" height="320" alt="" />
    </section>
    <section className="paths" aria-label="Get started">
      {paths.map(({ icon: Icon, href, title, detail }) =>
        <Link key={href} href={href} prefetch={false}>
          <div><span><Icon size={23} /></span><ArrowUpRight size={19} /></div>
          <h2>{title}</h2><p>{detail}</p>
        </Link>)}
    </section>
    <section className="further">
      <div>
        <h2>Check your local demo</h2>
        <p>With the demo running, send a health check from a terminal.</p>
        <CodeBlock className="console" title={<span><Terminal size={15} /> Terminal</span>}>
          <Pre><code><span>curl</span> http://127.0.0.1:5174/api/v1/health</code></Pre>
        </CodeBlock>
        <p>Expected response <code>{'{"ok":true}'}</code></p>
      </div>
      <div>
        <h2>Go deeper</h2>
        <Link href="/requirements/"><ClipboardList />Review product requirements<ArrowRight /></Link>
        <Link href="/tech-stack/"><Layers />Explore the tech stack<ArrowRight /></Link>
        <Link href="/interfaces/"><Blocks />Download medical interface packages<ArrowRight /></Link>
        <Link href="/germany/" lang="de"><FlaskConical />Zertifizierung in Deutschland<ArrowRight /></Link>
        <Link href="/modules/country-profiles/"><Globe />Compare two country profiles<ArrowRight /></Link>
        <Link href="/modules/discharge/"><Hospital />Rehearse a discharge handover<ArrowRight /></Link>
        <Link href="/api/household/"><House />Rehearse an appointment change<ArrowRight /></Link>
        <Link href="/api/network/"><Braces />Test an appointment question<ArrowRight /></Link>
        <Link href="/architecture/"><Network />Follow a request<ArrowRight /></Link>
        <Link href="/start/development/"><Terminal />Set up local development<ArrowRight /></Link>
        <a href="https://designsystem.openhealth.whatifthis.works/"><PanelsTopLeft />Explore the design system<ArrowUpRight /></a>
        <Link href="/contributing/"><GitPullRequest />Contribute to the core<ArrowRight /></Link>
      </div>
    </section>
  </>
}
