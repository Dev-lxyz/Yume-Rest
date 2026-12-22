import db from './db.js'
import { randomUUID, randomBytes, createHash } from 'node:crypto'

const RESET_DURATION = 15 * 60 * 1000

const queries = {
  create: db.prepare(`
    INSERT INTO password_resets (
      id, user_id, token_hash, expires_at, used, created_at
    )
    VALUES (?, ?, ?, ?, 0, ?)
  `),

  findByHash: db.prepare(`
    SELECT
      id, user_id, token_hash, expires_at, used, created_at
    FROM password_resets
    WHERE token_hash = ?
  `),

  markUsed: db.prepare(`
    UPDATE password_resets
    SET used = 1
    WHERE id = ? AND used = 0
  `),

  deleteById: db.prepare(`
    DELETE FROM password_resets
    WHERE id = ?
  `),

  deleteByUser: db.prepare(`
    DELETE FROM password_resets
    WHERE user_id = ?
  `),

  deleteExpired: db.prepare(`
    DELETE FROM password_resets
    WHERE expires_at <= ? OR used = 1
  `)
}

function hashToken(token) {
  return createHash('sha256')
    .update(token)
    .digest('hex')
}

function createPasswordReset(userId, duration = RESET_DURATION) {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new Error('ID de usuario no válido')
  }

  if (!Number.isSafeInteger(duration) || duration <= 0) {
    throw new Error('Duración del token no válida')
  }

  const id = randomUUID()
  const token = randomBytes(48).toString('base64url')
  const tokenHash = hashToken(token)

  const now = Date.now()
  const expiresAt = now + duration

  const execute = db.transaction(() => {
    queries.deleteByUser.run(userId)

    queries.create.run(
      id,
      userId,
      tokenHash,
      expiresAt,
      now
    )
  })

  execute()

  return {
    id,
    user_id: userId,
    token,
    expires_at: expiresAt,
    created_at: now
  }
}

function validatePasswordReset(token) {
  if (typeof token !== 'string' || !token) {
    return null
  }

  const reset = queries.findByHash.get(hashToken(token))

  if (!reset) return null

  if (reset.used || reset.expires_at <= Date.now()) {
    queries.deleteById.run(reset.id)
    return null
  }

  return {
    id: reset.id,
    user_id: reset.user_id,
    expires_at: reset.expires_at,
    created_at: reset.created_at
  }
}

function usePasswordReset(token) {
  const reset = validatePasswordReset(token)

  if (!reset) {
    return false
  }

  const result = queries.markUsed.run(reset.id)

  return result.changes > 0
}

function deletePasswordReset(id) {
  if (typeof id !== 'string') return false

  const result = queries.deleteById.run(id)

  return result.changes > 0
}

function deleteUserPasswordResets(userId) {
  if (typeof userId !== 'string') return 0

  return queries.deleteByUser.run(userId).changes
}

function cleanExpiredPasswordResets() {
  return queries.deleteExpired.run(Date.now()).changes
}

export {
  createPasswordReset,
  validatePasswordReset,
  usePasswordReset,
  deletePasswordReset,
  deleteUserPasswordResets,
  cleanExpiredPasswordResets
}
