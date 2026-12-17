import { useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BadgeCheck, CircleAlert, CircleUserRound, ListFilter, PanelTop, Search, SquareCheck, SquareMenu, UserRoundSearch, UsersRound, Columns3, Hourglass,
  ArrowUpRight, BookOpen, Check, ChevronDown, CodeXml, Copy, ExternalLink, Github,
  LetterText, LoaderCircle, Menu, MousePointerClick, Palette, Plus, RotateCcw, TextCursorInput, Type, X,
} from 'lucide-react'
import { Button, LinkButton } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Empty } from '@/components/ui/empty'
import { Loading } from '@/components/ui/loading'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchInput } from '@/components/ui/search-input'
import RoomDetails from './examples/dialog'
import dialogCode from './examples/dialog?raw'
import RoomFilter from './examples/popover'
import popoverCode from './examples/popover?raw'
import CalendarView from './examples/toggle-group'
import toggleGroupCode from './examples/toggle-group?raw'
import logo from '../public/openhealth.svg'
import '@/tailwind.css'
import '@/styles.css'
import '@/calendar.css'
import { patterns, samples } from './patterns'
import { Label } from '@/components/ui/field'
import './catalog.css'

const docs = 'https://docs.openhealth.whatifthis.works/'
const source = 'https://github.com/whatifthisworks/openhealth/tree/main/web/src/components/ui'
const groups = {
  Components: { Button: MousePointerClick, LinkButton: ExternalLink, Input: TextCursorInput, Textarea: LetterText,
    SearchInput: Search, NativeSelect: ListFilter, Checkbox: SquareCheck, ToggleGroup: Columns3 },
  ...patterns,
  Overlays: { Dialog: PanelTop, Popover: SquareMenu },
  Feedback: { Avatar: CircleUserRound, Badge: BadgeCheck, Alert: CircleAlert, Empty: UserRoundSearch, Loading: Hourglass, Spinner: LoaderCircle },
  Foundations: { Colors: Palette, Typography: Type },
}
type Section = { [K in keyof typeof groups]: keyof typeof groups[K] }[keyof typeof groups]

function Navigation() {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('button')
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll('.ds-body > section'))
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
  useEffect(() => {
    const link = document.querySelector<HTMLElement>('#sections [aria-current]')
    const nav = link?.closest('nav')
    if (!link || !nav || !nav.clientHeight) return
    const box = link.getBoundingClientRect()
    const bounds = nav.getBoundingClientRect()
    if (box.top < bounds.top || box.bottom > bounds.bottom) nav.scrollTop += box.top - bounds.top - nav.clientHeight / 2
  }, [active, open])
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
          code={`import { Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

<Label>Room<Input placeholder="e.g. Studio 2" autoComplete="off"/></Label>
<Label>Start time<Input type="time" defaultValue="09:30"/></Label>`}>
          <Label>Room<Input placeholder="e.g. Studio 2" autoComplete="off"/></Label>
          <Label>Start time<Input type="time" defaultValue="09:30"/></Label>
        </Example>
        <Example name="Textarea" description="Allow multiple lines for longer notes. Use fictional examples only."
          code={`import { Label } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'

<Label>Equipment<Textarea rows={3} defaultValue="Two exercise mats and a balance ball."/></Label>`}>
          <Label>Equipment<Textarea rows={3} defaultValue="Two exercise mats and a balance ball."/></Label>
        </Example>
        <Example name="SearchInput" description="Give search a clear accessible name. Try typing a room name, then clear the field."
          code={`import { SearchInput } from '@/components/ui/search-input'

<SearchInput aria-label="Search rooms" placeholder="Search rooms…"/>`}>
          <SearchInput aria-label="Search rooms" placeholder="Search rooms…"/>
        </Example>
        <Example name="NativeSelect" description="Use a native list for short, fixed choices and the device’s own mobile picker."
          code={`import { Label } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'

<Label>Location
  <NativeSelect defaultValue="north">
    <option value="north">North</option>
    <option value="south">South</option>
  </NativeSelect>
</Label>`}>
          <Label>Location<NativeSelect defaultValue="north">
            <option value="north">North</option><option value="south">South</option>
          </NativeSelect></Label>
        </Example>
        <Example name="Checkbox" description="Toggle each appointment type independently. Press Space to change the focused option."
          code={`import { Checkbox } from '@/components/ui/checkbox'

<Checkbox className="blue" defaultSelected>Consultation</Checkbox>
<Checkbox className="green">Follow-up</Checkbox>
<Checkbox className="violet" isDisabled>Therapy</Checkbox>`}>
          <Checkbox className="blue" defaultSelected>Consultation</Checkbox>
          <Checkbox className="green">Follow-up</Checkbox>
          <Checkbox className="violet" isDisabled>Therapy</Checkbox>
        </Example>
        <Example name="ToggleGroup" description="Choose one calendar view. Use the arrow keys to move between options." code={toggleGroupCode}>
          <CalendarView/>
        </Example>
        {samples.map(({ Component, ...example }) =>
          <Example key={example.name} {...example}><Component/></Example>)}
        <Example name="Dialog" description="Keep focus inside a task. Press Escape to close the dialog and return to the button." code={dialogCode}>
          <RoomDetails/>
        </Example>
        <Example name="Popover" description="Keep quick choices next to their trigger. Choose a room or press Escape to go back." code={popoverCode}>
          <RoomFilter/>
        </Example>
        <Example name="Avatar" description="Show initials alongside a name. The name supplies the accessible text."
          code={`import { Avatar } from '@/components/ui/avatar'

<span className="name"><Avatar name="Mia Winter" size={24}/>Mia Winter</span>
<span className="name"><Avatar name="Noah Lind"/>Noah Lind</span>
<span className="name"><Avatar name="Dr. Ada Berg" size={50}/>Dr. Ada Berg</span>`}>
          <span className="name"><Avatar name="Mia Winter" size={24}/>Mia Winter</span>
          <span className="name"><Avatar name="Noah Lind"/>Noah Lind</span>
          <span className="name"><Avatar name="Dr. Ada Berg" size={50}/>Dr. Ada Berg</span>
        </Example>
        <Example name="Badge" description="Keep the status readable without relying on color."
          code={`import { Badge } from '@/components/ui/badge'

<Badge>Draft</Badge>
<Badge variant="blue">Booked</Badge>
<Badge variant="green">Completed</Badge>
<Badge variant="orange">Pending</Badge>
<Badge variant="red">Cancelled</Badge>`}>
          <Badge>Draft</Badge><Badge variant="blue">Booked</Badge><Badge variant="green">Completed</Badge>
          <Badge variant="orange">Pending</Badge><Badge variant="red">Cancelled</Badge>
        </Example>
        <Example name="Alert" description="Explain what went wrong and what the user can do next."
          code={`import { Alert } from '@/components/ui/alert'

<Alert>This slot is already booked. Choose another time.</Alert>`}>
          <Alert>This slot is already booked. Choose another time.</Alert>
        </Example>
        <Example name="Empty" description="Explain why a list has no entries and suggest a next step."
          code={`import { UsersRound } from 'lucide-react'
import { Empty } from '@/components/ui/empty'

<Empty icon={UsersRound}>No matching names. Try a shorter search.</Empty>`}>
          <Empty icon={UsersRound}>No matching names. Try a shorter search.</Empty>
        </Example>
        <Example name="Loading" description="Use a status message while a section loads."
          code={`import { Loading } from '@/components/ui/loading'

<Loading>Loading appointments…</Loading>`}>
          <Loading>Loading appointments…</Loading>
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
