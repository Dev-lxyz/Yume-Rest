import db from './db.js'
import { randomUUID, randomBytes, createHash } from 'node:crypto'

const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000

// ESTO ES LO QUE FALTABA
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )
`)

const queries = {
  create: db.prepare(`
    INSERT INTO sessions (
      id, user_id, token_hash, expires_at, created_at, last_used_at
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `),

  findByToken: db.prepare(`
    SELECT
      sessions.id,
      sessions.user_id,
      sessions.expires_at,
      sessions.created_at,
      sessions.last_used_at,
      users.username,
      users.role,
      users.active
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
  `),

  updateActivity: db.prepare(`
    UPDATE sessions
    SET last_used_at = ?
    WHERE id = ?
  `),

  deleteById: db.prepare(`
    DELETE FROM sessions
    WHERE id = ?
  `),

  deleteByToken: db.prepare(`
    DELETE FROM sessions
    WHERE token_hash = ?
  `),

  deleteByUser: db.prepare(`
    DELETE FROM sessions
    WHERE user_id = ?
  `),

  deleteExpired: db.prepare(`
    DELETE FROM sessions
    WHERE expires_at <= ?
  `),

  listByUser: db.prepare(`
    SELECT id, expires_at, created_at, last_used_at
    FROM sessions
    WHERE user_id = ?
    ORDER BY created_at DESC
  `)
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function createSession(userId, duration = SESSION_DURATION) {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new Error('ID de usuario no válido')
  }

  if (!Number.isSafeInteger(duration) || duration <= 0) {
    throw new Error('Duración de sesión no válida')
  }

  const now = Date.now()
  const expiresAt = now + duration

  const id = randomUUID()
  const token = randomBytes(48).toString('base64url')
  const tokenHash = hashToken(token)

  queries.create.run(
    id,
    userId,
    tokenHash,
    expiresAt,
    now,
    now
  )

  return {
    id,
    token,
    user_id: userId,
    expires_at: expiresAt,
    created_at: now
  }
}

function getSession(token) {
  if (typeof token !== 'string' || !token) {
    return null
  }

  const session = queries.findByToken.get(hashToken(token))

  if (!session) return null

  if (session.expires_at <= Date.now() || session.active !== 1) {
    queries.deleteById.run(session.id)
    return null
  }

  return session
}

function validateSession(token) {
  const session = getSession(token)

  if (!session) return null

  const now = Date.now()

  queries.updateActivity.run(now, session.id)

  return {
    ...session,
    last_used_at: now
  }
}

function deleteSession(token) {
  if (typeof token !== 'string' || !token) {
    return false
  }

  const result = queries.deleteByToken.run(hashToken(token))

  return result.changes > 0
}

function deleteSessionById(id) {
  if (typeof id !== 'string') return false

  const result = queries.deleteById.run(id)

  return result.changes > 0
}

function deleteUserSessions(userId) {
  if (typeof userId !== 'string') return false

  const result = queries.deleteByUser.run(userId)

  return result.changes
}

function getUserSessions(userId) {
  if (typeof userId !== 'string') return []

  return queries.listByUser.all(userId)
}

function cleanExpiredSessions() {
  const result = queries.deleteExpired.run(Date.now())

  return result.changes
}

export {
  createSession,
  getSession,
  validateSession,
  deleteSession,
  deleteSessionById,
  deleteUserSessions,
  getUserSessions,
  cleanExpiredSessions
}