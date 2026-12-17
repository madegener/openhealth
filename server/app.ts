import {marketplaceRouter} from './marketplace.js'
import {maintenanceRouter} from './maintenance.js'
import {devicesRouter} from './devices.js'
import {kimRouter} from './kim.js'
import {videoRouters} from './video.js'
import {planningRouter} from './planning.js'
import {patientAppRouter} from './patient-app.js'
import {searchRouter} from './search.js'
import { pilotRouter } from './pilot-control.js'
import { importRouter } from './import.js'
import { exitRouter } from './exit.js'
import {exerciseRouter,publicExercisesRouter} from './exercises.js'
import {handoverRouter} from './handover.js'
import {portfolioIssuerRouter} from './portfolio-issuer.js'
import {homeNetworkRouter} from './home-network.js'
import {visitsRouter} from './visits.js'
import {portalRouters} from './portal.js'
import { disabledFeatures,requireFeature } from './features.js'
import { todayRouter } from './today.js'
import { deskRouter } from './desk.js'
import { rehearsalRouter } from './rehearsal.js'
import { archiveRouter } from './archive.js'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import cookieParser from 'cookie-parser'
import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { accountRouter } from './accounts.js'
import { authRouter, backchannelLogout } from './auth.js'
import { coverageRouter } from './coverage.js'
import type { IdentityProvider } from './keycloak.js'
import { exchangeRouter } from './exchange.js'
import { practiceRouter } from './practice.js'
import { clinicalRouter } from './clinical.js'
import { appointmentRouter } from './appointments.js'
import { ApiError, checkReadSession } from './helpers.js'
import { createModuleRouter } from './modules/index.js'
import { profileRouter } from './profiles.js'
import { tabletRouters } from './tablet.js'
import { patientRouter } from './patients.js'

const securityHeaders: RequestHandler = (_req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  })
  next()
}

const guardApi = (appOrigin: string): RequestHandler => (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (!['GET', 'HEAD'].includes(req.method)) {
    const origin = req.get('origin')
    if (req.get('sec-fetch-site') === 'cross-site' || (origin && origin !== appOrigin)) {
      throw new ApiError(403, 'Anfrage von einer anderen Herkunft abgelehnt.')
    }
    const upload = req.method === 'POST' && req.is('application/octet-stream') &&
      /^\/patients\/[a-f0-9-]+\/(documents|ai\/transcribe)$/i.test(req.path)
    if (!upload && (Number(req.get('content-length')) > 0 || req.get('transfer-encoding')) && !req.is('application/json')) {
      throw new ApiError(415, 'Es wird ein JSON-Dokument erwartet.')
    }
  }
  next()
}

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: error.message, current: error.current })
  } else if (error instanceof z.ZodError) {
    const issue = error.issues[0]
    const message = issue?.code === 'custom' ? issue.message
      : 'Bitte prüfen Sie die Eingaben und Pflichtfelder.'
    res.status(400).json({ error: message })
  } else if (error.code === '23505') {
    res.status(409).json({ error: error.constraint === 'users_email_key'
      ? 'Diese E-Mail-Adresse ist bereits vergeben.' : error.constraint === 'users_oidc_identity_key'
        ? 'Diese Keycloak-ID ist bereits einem anderen Konto zugeordnet.' : 'Dieser Eintrag ist bereits vorhanden.' })
  } else if (error.type === 'entity.too.large') {
    res.status(413).json({ error: 'Die Anfrage ist zu groß.' })
  } else if (error.status === 400 || error.status === 415 || error.code === '22021') {
    res.status(400).json({ error: 'Ungültige Anfrage.' })
  } else {
    // Driver and validation messages can include patient data, never log them.
    console.error('Interner Fehler', error.code ?? error.name)
    res.status(500).json({ error: 'Interner Fehler. Bitte versuchen Sie es erneut.' })
  }
}

export function createApp(pool: Pool, provider: IdentityProvider) {
  disabledFeatures()
  const app = express()
  app.disable('x-powered-by')
  app.use(securityHeaders)
  const api = express.Router()
  api.post('/auth/backchannel-logout', express.urlencoded({ extended: false, limit: '16kb' }), backchannelLogout(pool, provider))
  api.use(guardApi(provider.appOrigin), express.json({ limit: '256kb' }), cookieParser())
  api.get('/health', async (_req, res) => {
    await pool.query('SELECT 1')
    res.json({ ok: true })
  })
  const {tablet,staff}=tabletRouters(pool)
  api.use('/tablet', tablet)
  const portal=portalRouters(pool)
  api.use('/portal',requireFeature('portal'),portal.portal)
  api.use(publicExercisesRouter(pool))
  api.use(patientAppRouter(pool))
  const video=videoRouters(pool)
  api.use(video.guest)
  api.use(authRouter(pool, provider))
  api.use(pilotRouter(pool))
  api.use(coverageRouter(pool))
  api.use(video.staff)
  api.use(planningRouter(pool))
  api.use(devicesRouter(pool))
  api.use(kimRouter(pool))
  api.use(maintenanceRouter(pool))
  api.use(marketplaceRouter(pool))
  api.use(staff)
  api.use(visitsRouter(pool))
  api.use(handoverRouter(pool))
  api.use(portfolioIssuerRouter(pool))
  api.use(homeNetworkRouter(pool))
  api.use(exerciseRouter(pool))
  api.use('/portal-staff',requireFeature('portal'),portal.staff)
  api.use(accountRouter(pool, provider))
  api.use(exchangeRouter(pool))
  api.use(practiceRouter(pool))
  api.use('/profiles',profileRouter(pool))
  api.use(importRouter(pool))
  api.use(exitRouter(pool))
  api.use(deskRouter(pool))
  api.use(todayRouter(pool))
  api.use(rehearsalRouter(pool))
  api.use(searchRouter(pool))
  api.use(clinicalRouter(pool))
  api.use(archiveRouter(pool))
  api.use('/patients', patientRouter(pool))
  api.use(appointmentRouter(pool))
  api.use('/modules', createModuleRouter(pool))
  app.use('/api/v1', api)
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpunkt nicht gefunden.' }))

  const client = resolve('dist/client')
  if (existsSync(resolve(client, 'index.html'))) {
    for(const file of ['unterlagen.html','begleitung.html','anzeige.html','entlassung.html','uebersicht.html','landesmodule.html']){
      app.get('/'+file,(_req,res)=>res.download(resolve(client,file)))
    }
    app.use(express.static(client))
    app.get('/{*path}', (_req, res) => res.sendFile(resolve(client, 'index.html')))
  }
  // Conflict details can include a full patient, appointment or matching
  // identities. By now the failed transaction has released its locks.
  const guardConflict: ErrorRequestHandler = async (error,req,_res,next)=>{
    if (error instanceof ApiError && error.current!==undefined) await checkReadSession(pool,req)
    next(error)
  }
  app.use(guardConflict,handleError)
  return app
}
