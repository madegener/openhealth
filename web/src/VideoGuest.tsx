// SPDX-License-Identifier: AGPL-3.0-only
import {useEffect, useState} from 'react'
import {Brand} from './common'
import {VideoRoom} from './VideoRoom'

export function VideoGuest() {
  const [token]=useState(()=>location.hash.slice('#video='.length))
  useEffect(()=>{
    document.title='Videosprechstunde · OpenHealth'
    history.replaceState(null,'','/')
  },[])
  return <main className="video-guest"><section className="video-stack">
    <Brand/>
    <h1>Videosprechstunde</h1>
    <p>Lokaler Videotest mit erfundenen Daten. Keine Aufzeichnung. Bild und Ton werden erst nach dem Einlass übertragen.</p>
    {/^[A-Za-z0-9_-]{43}$/.test(token) ? <VideoRoom guest={token}/> : <p role="alert">Diese Einladung ist ungültig.</p>}
  </section></main>
}
