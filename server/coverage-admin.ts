import type { Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import type { User } from '../shared/types.js'
import { administrativeActor, actorSql } from './access.js'
import { ApiError, identifier } from './helpers.js'
import { writeOnce } from './operations.js'

export function requireOwner(user: User) {
  if (user.coverageOnly || user.teamOnly || !user.roles?.includes('admin')) {
    throw new ApiError(403, 'Nur die Praxisleitung kann Patientenzugriffe verwalten.')
  }
}

export async function changeScope<T>(pool: Pool, req: Request, mutation: (db: PoolClient, user: User) => Promise<T>) {
  const id = identifier.parse(req.params.userId)
  return writeOnce(req,pool,async db => {
    const actor = await administrativeActor(db,req,'core.users.manage')
    requireOwner(actor)
    const { rows: [user] } = await db.query<User>(
      'SELECT ' + actorSql + ' FROM users u WHERE u.id = $1 FOR UPDATE OF u', [id])
    if (!user) throw new ApiError(404,'Teammitglied nicht gefunden.')
    if (user.id === actor.id || user.roles?.includes('admin')) {
      throw new ApiError(409,'Konten der Praxisleitung können nicht auf bestimmte Patienten beschränkt werden.')
    }
    const result = await mutation(db,user)
    // The row lock also serializes concurrent OIDC callbacks.
    await db.query('DELETE FROM sessions WHERE user_id = $1', [id])
    return result
  })
}
