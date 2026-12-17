'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react'

export function GuideSections() {
  const path = usePathname()
  const toolbar = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const article = toolbar.current!.closest('article')!
    const sections = article.querySelectorAll<HTMLDetailsElement>('details.guide-section')
    function sync() {
      setExpanded(Array.from(sections).every(section => section.open))
    }
    function reveal() {
      if (!location.hash) return
      let id
      try { id = decodeURIComponent(location.hash.slice(1)) } catch { return }
      const target = document.getElementById(id)
      const section = target?.closest('details')
      if (target && section && article.contains(section)) {
        section.open = true
        target.scrollIntoView({ block: 'start' })
      }
    }
    const beforePrint = new Set<HTMLDetailsElement>()
    function expandPrint() {
      for (const section of sections) if (!section.open) {
        beforePrint.add(section)
        section.open = true
      }
    }
    function restore() {
      for (const section of beforePrint) section.open = false
      beforePrint.clear()
    }
    setReady(sections.length > 0)
    article.addEventListener('toggle', sync, true)
    window.addEventListener('hashchange', reveal)
    window.addEventListener('beforeprint', expandPrint)
    window.addEventListener('afterprint', restore)
    reveal()
    sync()
    return () => {
      article.removeEventListener('toggle', sync, true)
      window.removeEventListener('hashchange', reveal)
      window.removeEventListener('beforeprint', expandPrint)
      window.removeEventListener('afterprint', restore)
    }
  }, [path])

  return <div ref={toolbar} className="guide-tools" hidden={!ready}>
    <button type="button" onClick={() => {
      for (const section of toolbar.current!.closest('article')!.querySelectorAll<HTMLDetailsElement>('details.guide-section')) {
        section.open = !expanded
      }
    }}>
      {expanded ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
      {expanded ? 'Alle zuklappen' : 'Alle aufklappen'}
    </button>
  </div>
}
