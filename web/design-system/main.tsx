import { useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight, BookOpen, Check, ChevronDown, CodeXml, Copy, ExternalLink, Github,
  LetterText, LoaderCircle, Menu, MousePointerClick, Palette, Plus, RotateCcw, TextCursorInput, Type, X,
} from 'lucide-react'
import { Button, LinkButton } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import logo from '../public/openhealth.svg'
import '@/tailwind.css'
import '@/styles.css'
import './catalog.css'

const docs = 'https://docs.openhealth.whatifthis.works/'
const source = 'https://github.com/whatifthisworks/openhealth/tree/main/web/src/components/ui'
const groups = {
  Components: { Button: MousePointerClick, LinkButton: ExternalLink, Input: TextCursorInput, Textarea: LetterText, Spinner: LoaderCircle },
  Foundations: { Colors: Palette, Typography: Type },
}
type Section = keyof typeof groups.Components | keyof typeof groups.Foundations

function Navigation() {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('button')
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll('main section'))
    function track() {
      const current = sections.filter(el => el.getBoundingClientRect().top <= 110).at(-1)
      const bottom = Math.ceil(window.innerHeight + scrollY) >= document.documentElement.scrollHeight
      setActive(bottom ? 'typography' : current?.id ?? 'button')
    }
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
    track()
    window.addEventListener('scroll', track, { passive: true })
    return () => window.removeEventListener('scroll', track)
  }, [])
  return <div className="ds-sidebar" onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      setOpen(false)
      document.getElementById('menu')?.focus()
    }
  }}>
    <div className="ds-brand">
      <a className="brand" href="#top" onClick={() => setOpen(false)}><img src={logo} alt="" width="31"/>OpenHealth</a>
      <Button variant="ghost" id="menu" aria-label="Navigation" aria-expanded={open} aria-controls="sections"
        onPress={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</Button>
    </div>
    <nav id="sections" aria-label="Design system" data-open={open} onClick={() => setOpen(false)}>
      {Object.entries(groups).map(([group, entries]) => <div key={group}>
        <h2>{group}</h2>
        {Object.entries(entries).map(([name, Icon]) =>
          <a key={name} href={'#' + name.toLowerCase()} aria-current={active === name.toLowerCase() ? 'location' : undefined}>
            <Icon aria-hidden/>{name}
          </a>)}
      </div>)}
      <div className="ds-links">
        <a href={docs}><BookOpen aria-hidden/>Documentation<ArrowUpRight aria-hidden/></a>
        <a href={source}><Github aria-hidden/>GitHub<ArrowUpRight aria-hidden/></a>
      </div>
    </nav>
  </div>
}

function Example({ name, description, code, children }: {
  name: Section, description: string, code: string, children: ReactNode
}) {
  const id = name.toLowerCase()
  const [expanded, setExpanded] = useState(false)
  const [result, setResult] = useState('')
  useEffect(() => {
    if (!result) return
    const timeout = setTimeout(() => setResult(''), 2200)
    return () => clearTimeout(timeout)
  }, [result])
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setResult('Copied')
    } catch {
      setExpanded(true)
      setResult('Select code below')
    }
  }
  return <section id={id} aria-labelledby={id + '-title'}>
    <h2 id={id + '-title'}><a href={'#' + id}>{name}</a></h2>
    <p>{description}</p>
    <div className="ds-panel">
      <div className="ds-sample">{children}</div>
      <div className="ds-tools">
        <Button variant="link" aria-expanded={expanded} aria-controls={id + '-code'} onPress={() => setExpanded(!expanded)}>
          <CodeXml size={16}/> {expanded ? 'Hide code' : 'Show code'} <ChevronDown size={14}/>
        </Button>
        <Button variant="link" onPress={copy} aria-label={'Copy ' + name + ' code'}>
          {result === 'Copied' ? <Check size={15}/> : <Copy size={15}/>}<span role="status">{result || 'Copy'}</span>
        </Button>
      </div>
      <pre id={id + '-code'} hidden={!expanded} tabIndex={0}><code>{code}</code></pre>
    </div>
  </section>
}

function Buttons() {
  const [action, setAction] = useState('')
  useEffect(() => {
    if (!action) return
    const timeout = setTimeout(() => setAction(''), 1600)
    return () => clearTimeout(timeout)
  }, [action])
  return <Example name="Button" description="Use a solid button for the main action. Give icon-only buttons an accessible name."
    code={`import { Button } from '@/components/ui/button'
import { Plus, RotateCcw } from 'lucide-react'

<Button onPress={addSlot}><Plus size={16}/>Add slot</Button>
<Button variant="outline" onPress={cancel}>Cancel</Button>
<Button variant="ghost" aria-label="Reset" onPress={reset}><RotateCcw/></Button>
<Button variant="link" onPress={showAll}>View all</Button>
<Button isDisabled>Save</Button>`}>
    {[
      ['Default', <Button onPress={() => setAction('Add slot')}><Plus size={16}/>Add slot</Button>],
      ['Outline', <Button variant="outline" onPress={() => setAction('Cancel')}>Cancel</Button>],
      ['Ghost', <Button variant="ghost" aria-label="Reset" onPress={() => setAction('Reset')}><RotateCcw/></Button>],
      ['Link', <Button variant="link" onPress={() => setAction('View all')}>View all</Button>],
      ['Disabled', <Button isDisabled>Save</Button>],
    ].map(([label, control]) => <div className="ds-variant" key={String(label)}>{control}<span>{label}</span></div>)}
    <span role="status" className="ds-pressed">{action && 'Pressed · ' + action}</span>
  </Example>
}

const tokens = ['primary', 'dark-blue', 'focus-ring', 'tint', 'field-text', 'charcoal', 'muted', 'border', 'line', 'subtle']
const theme = getComputedStyle(document.documentElement)

function Catalog() {
  return <div id="top" className="ds-layout">
    <a className="skip-content" href="#button">Skip to components</a>
    <Navigation/>
    <main>
      <header className="ds-heading">
        <div>
          <h1>Design system</h1>
          <p>Live components and design tokens for the OpenHealth practice app.</p>
          <div className="ds-stack">shadcn/ui <span>·</span> React Aria <span>·</span> Tailwind CSS 4</div>
        </div>
        <div className="ds-art" aria-hidden="true"><div><img src={logo} alt=""/></div></div>
      </header>
      <div className="ds-body">
        <Buttons/>
        <Example name="LinkButton" description="Use a link when the action takes someone to another page."
          code={`import { LinkButton } from '@/components/ui/button'
import { ArrowUpRight } from 'lucide-react'

<LinkButton href="${docs}">Documentation<ArrowUpRight size={16}/></LinkButton>
<LinkButton variant="outline" href="${source}">Source code</LinkButton>`}>
          <LinkButton href={docs}>Documentation<ArrowUpRight size={16}/></LinkButton>
          <LinkButton variant="outline" href={source}>Source code</LinkButton>
        </Example>
        <Example name="Input" description="Label each field and choose the native input type that matches the value."
          code={`import { Input } from '@/components/ui/input'

<label>Room<Input placeholder="e.g. Studio 2" autoComplete="off"/></label>
<label>Start time<Input type="time" defaultValue="09:30"/></label>`}>
          <label>Room<Input placeholder="e.g. Studio 2" autoComplete="off"/></label>
          <label>Start time<Input type="time" defaultValue="09:30"/></label>
        </Example>
        <Example name="Textarea" description="Allow multiple lines for longer notes. Use fictional examples only."
          code={`import { Textarea } from '@/components/ui/textarea'

<label>Equipment<Textarea rows={3} defaultValue="Two exercise mats and a balance ball."/></label>`}>
          <label>Equipment<Textarea rows={3} defaultValue="Two exercise mats and a balance ball."/></label>
        </Example>
        <Example name="Spinner" description="Pair the indicator with a text status. Animation stops when reduced motion is enabled."
          code={`import { Spinner } from '@/components/ui/spinner'
import { Button } from '@/components/ui/button'

<span role="status"><Spinner size={18}/> Loading slots…</span>
<Button isDisabled><Spinner size={16}/>Saving…</Button>`}>
          <span role="status" className="ds-loading"><Spinner size={18}/> Loading slots…</span>
          <Button isDisabled><Spinner size={16}/>Saving…</Button>
        </Example>
        <section id="colors">
          <h2><a href="#colors">Colors</a></h2>
          <p>Use the shared CSS variables to stay in sync with the app.</p>
          <div className="ds-colors">{tokens.map(token => <div key={token}>
            <div style={{background: 'var(--' + token + ')'}}/>
            <code>--{token}</code><span>{theme.getPropertyValue('--' + token).trim()}</span>
          </div>)}</div>
        </section>
        <section id="typography">
          <h2><a href="#typography">Typography</a></h2>
          <p>Inter is served locally. These samples inherit the app’s text styles.</p>
          <div className="ds-panel ds-type">
            <div><h2>Appointments</h2><code>h2</code></div>
            <div><h3>Morning schedule</h3><code>h3</code></div>
            <div><p>Room 2 is available.</p><code>body</code></div>
            <div><small>Updated a minute ago</small><code>small</code></div>
          </div>
        </section>
      </div>
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<Catalog/>)
