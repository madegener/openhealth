'use client'

import { useEffect, useRef } from 'react'
import styles from './entwickler.module.css'

export default function ExampleList({ children }: { children: React.ReactNode }) {
  const section = useRef<HTMLElement>(null)

  useEffect(() => {
    // Client-side navigation can skip the browser's native reveal of a fragment inside <details>.
    function reveal() {
      const target = document.getElementById(location.hash.slice(1))
      const example = target?.closest('details')
      if (!target || !example || example.open || !section.current?.contains(example)) return
      example.open = true
      target.scrollIntoView({ block: 'start' })
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [])

  return <section ref={section} className={styles.examples}>{children}</section>
}
