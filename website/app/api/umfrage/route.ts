import { z } from 'zod'
import { survey } from '../../../content/survey.ts'
import { saveResponse } from '../../../server/survey-db.ts'

export const runtime = 'nodejs'

const requestSchema = z.strictObject({ key: z.uuidv4(), answers: survey })
const maxBytes = 16_384
let resetAt = 0
let remaining = 0

function reply(status: number, body = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function GET() {
  return reply(200, { survey: 1 })
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const site = process.env.OPENHEALTH_SITE_URL?.trim()
  const expected = site ? new URL(site).origin : new URL(request.url).protocol + '//' + request.headers.get('host')
  if (origin !== expected) return reply(403)
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(415)
  if (Date.now() >= resetAt) {
    resetAt = Date.now() + 60_000
    remaining = 120
  }
  if (remaining-- <= 0) return reply(429)
  if (!request.body) return reply(400)
  if (Number(request.headers.get('content-length')) > maxBytes) return reply(413)

  const reader = request.body.getReader()
  const bytes = new Uint8Array(maxBytes)
  let size = 0
  let payload: unknown
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (size + value.length > maxBytes) {
        await reader.cancel()
        return reply(413)
      }
      bytes.set(value, size)
      size += value.length
    }
    payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)))
  } catch {
    return reply(400)
  } finally {
    reader.releaseLock()
  }
  const parsed = requestSchema.safeParse(payload)
  if (!parsed.success) return reply(422)
  try {
    const { key, answers } = parsed.data
    return reply(201, { receipt: saveResponse(key, answers) })
  } catch {
    console.error('Speichern der Umfrageantwort fehlgeschlagen.')
    return reply(503)
  }
}
