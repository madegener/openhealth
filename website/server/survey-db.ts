import { createHash } from 'node:crypto'
import { closeSync, constants, fchmodSync, mkdirSync, openSync, realpathSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export function openDatabase() {
  const dir = process.env.OPENHEALTH_SURVEY_DIR || resolve('.data')
  if (!isAbsolute(dir)) throw new Error('OPENHEALTH_SURVEY_DIR muss ein absoluter Pfad sein.')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const location = realpathSync(dir)
  for (const root of ['public', '.next']) {
    const path = relative(resolve(root), location)
    if (path !== '..' && !path.startsWith('..' + sep)) throw new Error('Unsicherer Speicherort für die Umfrage.')
  }

  const file = join(location, 'umfrage.sqlite')
  const fd = openSync(file, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600)
  try {
    fchmodSync(fd, 0o600)
  } finally {
    closeSync(fd)
  }
  const db = new DatabaseSync(file)
  try {
    db.exec(`PRAGMA busy_timeout = 3000;
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS responses (
        receipt TEXT PRIMARY KEY, created INTEGER NOT NULL, version INTEGER NOT NULL, answers TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS response_time ON responses(created);
      CREATE TABLE IF NOT EXISTS admin_sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL)`)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

export function purgeExpired() {
  const db = openDatabase()
  try {
    db.prepare('DELETE FROM responses WHERE created <= ?').run(Date.now() - 180 * 86_400_000)
    db.prepare('DELETE FROM admin_sessions WHERE expires <= ?').run(Date.now())
  } finally {
    db.close()
  }
}

export function saveResponse(key: string, answers: object) {
  const json = JSON.stringify(answers)
  // Reuse the receipt when the browser retries after losing the response.
  const receipt = createHash('sha256').update(key).update(json).digest('hex').slice(0, 32)
  const db = openDatabase()
  try {
    db.prepare('INSERT INTO responses VALUES (?, ?, 1, ?) ON CONFLICT(receipt) DO NOTHING')
      .run(receipt, Date.now(), json)
    return receipt
  } finally {
    db.close()
  }
}
