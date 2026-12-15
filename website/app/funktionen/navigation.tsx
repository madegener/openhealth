'use client'

import { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'

export function FeatureSummary({ title }: { title: string }) {
  return (
    <summary onClick={event => {
      // The preceding panel can collapse above the viewport as this one opens.
      const panel = event.currentTarget.parentElement
      requestAnimationFrame(() => {
        if (panel?.hasAttribute('open')) panel.scrollIntoView({ block: 'nearest' })
      })
    }}>
      {title}<ChevronDown size={20} aria-hidden />
    </summary>
  )
}

export default function FeatureNav({ children }: { children: React.ReactNode }) {
  const nav = useRef<HTMLElement>(null)

  useEffect(() => {
    const navigation = nav.current!
    const links = Array.from(navigation.querySelectorAll('a'))
    const sections = links.map(link => document.getElementById(link.hash.slice(1))!)
    let current: HTMLAnchorElement | undefined
    function update() {
      const threshold = navigation.offsetHeight + 20
      const next = links[sections.findLastIndex(section => section.getBoundingClientRect().top <= threshold)] ?? links[0]
      if (current === next) return
      current?.removeAttribute('aria-current')
      next.setAttribute('aria-current', 'location')
      current = next
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return <nav className="feature-nav" ref={nav} aria-label="Funktionsbereiche"><div className="wrap">{children}</div></nav>
}
