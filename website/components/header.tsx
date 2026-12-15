'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useRef, useState } from 'react'
import { Github, Menu, UsersRound, X } from 'lucide-react'
import { pages } from '@/content/navigation'

export function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/" className="brand" onClick={onClick} aria-label="OpenHealth – Startseite">
      <Image src="/openhealth.svg" width={36} height={36} alt="" />
      OpenHealth
    </Link>
  )
}

export default function Header({ githubUrl }: { githubUrl: string }) {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const path = usePathname()
  const close = () => setOpen(false)
  return (
    <header className="header" onKeyDown={e => {
      if (e.key === 'Escape' && open) { close(); toggle.current?.focus() }
    }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close() }}>
      <div className="wrap header-inner">
        <Brand onClick={close} />
        <nav id="hauptmenue" className={open ? 'navigation visible-menu' : 'navigation'} aria-label="Hauptnavigation">
          {pages.map(([href, label]) => (
            <Link href={href} key={href} onClick={close}
              aria-current={path === href || path + '/' === href ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <a className="github-link" href={githubUrl} onClick={close}
            aria-label="OpenHealth auf GitHub" title="OpenHealth auf GitHub">
            <Github size={20} aria-hidden /> <span>GitHub</span>
          </a>
          <Link className="btn btn-ink join" href="/projekt/#mitmachen" onClick={close}>
            <UsersRound size={17} /> Mitmachen
          </Link>
          <button type="button" className="menu-toggle" ref={toggle} aria-controls="hauptmenue" aria-expanded={open}
            aria-label={open ? 'Menü schließen' : 'Menü öffnen'} onClick={event => {
              if (!open && event.detail === 0) {
                requestAnimationFrame(() => document.querySelector<HTMLElement>('#hauptmenue a')?.focus())
              }
              setOpen(!open)
            }}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}
