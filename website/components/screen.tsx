'use client'

import { useRef, useState } from 'react'
import { Expand, X, ZoomIn, ZoomOut } from 'lucide-react'

export default function Screen({ name, alt, priority = false, focus, note }: {
  name: string; alt: string; priority?: boolean; focus?: [number, number]; note?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(false)
  const source = '/screens/' + name + '.png'

  function changeZoom(next: boolean) {
    setZoom(next)
    requestAnimationFrame(() => {
      const area = viewport.current
      if (!area) return
      area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2
      area.scrollTop = (area.scrollHeight - area.clientHeight) * ((focus?.[1] ?? 50) / 100)
    })
  }

  return (
    <>
      <button className="screen" aria-label={'Vergrößern – ' + alt}
        onClick={event => {
          const image = event.currentTarget.querySelector('img')!
          dialog.current?.showModal()
          changeZoom(window.innerWidth < 760 && image.naturalWidth > image.naturalHeight)
        }}>
        <img src={source} alt={alt} loading={priority ? 'eager' : 'lazy'} key={name} />
        {focus && <span className="marker" aria-hidden style={{left: focus[0] + '%', top: focus[1] + '%'}} />}
        <span className="expand-icon" aria-hidden><Expand size={18} /></span>
      </button>
      <dialog ref={dialog} className="viewer" aria-label="Bildschirmaufnahme" onClick={e => {
        if (e.target === e.currentTarget) dialog.current?.close()
      }}>
        <div className="viewer-inner">
          <div className="flex items-center gap-3">
            <p className="grow">{note ?? alt}</p>
            <button type="button" aria-label={zoom ? 'Einpassen' : 'Hineinzoomen'} onClick={() => changeZoom(!zoom)}>
              {zoom ? <ZoomOut /> : <ZoomIn />}
            </button>
            <button type="button" aria-label="Schließen" onClick={() => dialog.current?.close()}><X /></button>
          </div>
          <div ref={viewport} className={zoom ? 'zoomed' : ''}>
            <img src={source} alt={alt} loading="lazy" />
          </div>
        </div>
      </dialog>
    </>
  )
}
