import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { openDatabase } from './survey-db.ts'
import type { Answers } from '../content/survey.ts'

export const adminPath = '/admin/umfrage/'
export const cookieName = 'oh-survey-session'
export const lifetime = 60 * 60

function password() {
  const value = process.env.OPENHEALTH_SURVEY_ADMIN_PASSWORD
  return value && value.trim().length >= 16 ? value : null
}

export function configured() {
  return password() !== null
}

function digest(secret: string, token: string) {
  return createHmac('sha256', secret).update(token).digest('hex')
}

let failures = 0
let resetAt = 0

export function login(input: string) {
  const secret = password()
  if (!secret) return { error: 'gesperrt' } as const
  if (Date.now() >= resetAt) {
    failures = 0
    resetAt = Date.now() + 60_000
  }
  if (failures >= 10) return { error: 'pause' } as const
  const hash = (value: string) => createHash('sha256').update(value).digest()
  if (!timingSafeEqual(hash(secret), hash(input))) {
    failures++
    return { error: 'passwort' } as const
  }
  const token = randomBytes(32).toString('hex')
  const db = openDatabase()
  try {
    db.prepare('INSERT INTO admin_sessions VALUES (?, ?)').run(digest(secret, token), Date.now() + lifetime * 1000)
    return { token }
  } finally {
    db.close()
  }
}

export function logout(token?: string) {
  const secret = password()
  if (!secret || !token) return
  const db = openDatabase()
  try {
    db.prepare('DELETE FROM admin_sessions WHERE digest = ?').run(digest(secret, token))
  } finally {
    db.close()
  }
}

export type Entry = Answers & { created: number }

// Both the dashboard and the downloads authorize here, before reading any answers.
export function readEntries(token?: string): Entry[] | null {
  const secret = password()
  if (!secret || !token || !/^[a-f0-9]{64}$/.test(token)) return null
  const db = openDatabase()
  try {
    const valid = db.prepare('SELECT 1 FROM admin_sessions WHERE digest = ? AND expires > ?')
      .get(digest(secret, token), Date.now())
    if (!valid) return null
    const entries: Entry[] = []
    const query = db.prepare('SELECT created, answers FROM responses WHERE created > ? ORDER BY created DESC, rowid DESC')
    for (const row of query.iterate(Date.now() - 180 * 86_400_000)) {
      const data: Answers = JSON.parse(String(row.answers))
      if (data.consent !== true) continue
      entries.push({ ...data, created: Number(row.created), email: data.contact === true ? data.email : '' })
    }
    return entries
  } finally {
    db.close()
  }
}
