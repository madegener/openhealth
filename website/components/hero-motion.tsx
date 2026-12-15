'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

export default function HeroMotion({ children }: { children: ReactNode }) {
  const scene = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(scene.current!)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={scene} className="landscape" aria-hidden="true" data-paused={!visible}>
      {children}
    </div>
  )
}
