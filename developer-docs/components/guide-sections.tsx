'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react'

export function GuideSections() {
  const path = usePathname()
  const toolbar = useRef<HTMLDivElement>(null)
  const filter = useRef<HTMLSelectElement>(null)
  const [counts, setCounts] = useState<[string, number][]>([])
  const [expanded, setExpanded] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const article = toolbar.current!.closest('article')!
    const sections = article.querySelectorAll<HTMLDetailsElement>('details.guide-section')
    const items = article.querySelectorAll<HTMLElement>('[data-review]')
    const totals = new Map<string, number>()
    for (const item of items) {
      const key = item.dataset.review!
      totals.set(key, (totals.get(key) ?? 0) + 1)
    }
    setCounts([...totals])
    function sync() {
      setExpanded(Array.from(sections).every(section => section.hidden || section.open))
    }
    function applyFilter(value: string) {
      for (const item of items) item.hidden = !!value && item.dataset.review !== value
      for (const section of sections) {
        section.hidden = !!value && !section.querySelector('[data-review]:not([hidden])')
      }
      sync()
    }
    function reveal() {
      if (!location.hash) return
      let id
      try { id = decodeURIComponent(location.hash.slice(1)) } catch { return }
      const target = document.getElementById(id)
      const section = target?.closest('details')
      if (target && section && article.contains(section)) {
        if (filter.current && target.closest('[hidden]')) {
          filter.current.value = ''
          applyFilter('')
        }
        section.open = true
        target.scrollIntoView({ block: 'start' })
      }
    }
    const beforePrint = new Set<HTMLDetailsElement>()
    function expandPrint() {
      applyFilter('')
      for (const section of sections) if (!section.open) {
        beforePrint.add(section)
        section.open = true
      }
    }
    function restore() {
      for (const section of beforePrint) section.open = false
      beforePrint.clear()
      applyFilter(filter.current?.value ?? '')
    }
    setReady(sections.length > 0)
    const select = filter.current
    function choose() {
      applyFilter(select?.value ?? '')
    }
    select?.addEventListener('change', choose)
    article.addEventListener('toggle', sync, true)
    window.addEventListener('hashchange', reveal)
    window.addEventListener('beforeprint', expandPrint)
    window.addEventListener('afterprint', restore)
    reveal()
    sync()
    return () => {
      select?.removeEventListener('change', choose)
      article.removeEventListener('toggle', sync, true)
      window.removeEventListener('hashchange', reveal)
      window.removeEventListener('beforeprint', expandPrint)
      window.removeEventListener('afterprint', restore)
    }
  }, [path])

  return <div ref={toolbar} className="guide-tools" hidden={!ready}>
    <label hidden={!counts.length}>Prüfstand
      <select ref={filter}>
        <option value="">Alle Prüfpunkte ({counts.reduce((sum, [, count]) => sum + count, 0)})</option>
        {counts.map(([status, count]) => <option key={status} value={status}>{status} ({count})</option>)}
      </select>
    </label>
    <button type="button" onClick={() => {
      for (const section of toolbar.current!.closest('article')!.querySelectorAll<HTMLDetailsElement>('details.guide-section')) {
        if (!section.hidden) section.open = !expanded
      }
    }}>
      {expanded ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
      {expanded ? 'Alle zuklappen' : 'Alle aufklappen'}
    </button>
  </div>
}
