import db from './db.js'
import { randomUUID, randomBytes, createHash } from 'node:crypto'

const DEFAULT_PERSONALITY = 'default'

// ESTO ES LO QUE FALTABA
db.exec(`
  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    key_hash TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    personality TEXT NOT NULL DEFAULT 'default',
    permissions TEXT NOT NULL DEFAULT '[]',
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    last_used_at INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )
`)

const queries = {
  create: db.prepare(`
    INSERT INTO api_keys (
      id, user_id, key_hash, name, personality,
      permissions, active, created_at, updated_at, last_used_at
    )
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)
  `),

  findByHash: db.prepare(`
    SELECT
      id, user_id, name, personality, permissions,
      active, created_at, updated_at, last_used_at
    FROM api_keys
    WHERE key_hash = ?
  `),

  findById: db.prepare(`
    SELECT
      id, user_id, name, personality, permissions,
      active, created_at, updated_at, last_used_at
    FROM api_keys
    WHERE id = ?
  `),

  listByUser: db.prepare(`
    SELECT
      id, name, personality, permissions,
      active, created_at, updated_at, last_used_at
    FROM api_keys
    WHERE user_id = ?
    ORDER BY created_at DESC
  `),

  update: db.prepare(`
    UPDATE api_keys
    SET name = ?, personality = ?, permissions = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `),

  updateActivity: db.prepare(`
    UPDATE api_keys
    SET last_used_at = ?
    WHERE id = ?
  `),

  setActive: db.prepare(`
    UPDATE api_keys
    SET active = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `),

  delete: db.prepare(`
    DELETE FROM api_keys
    WHERE id = ? AND user_id = ?
  `),

  deleteByUser: db.prepare(`
    DELETE FROM api_keys
    WHERE user_id = ?
  `)
}

function hashApiKey(key) {
  return createHash('sha256')
    .update(key)
    .digest('hex')
}

function validateName(name) {
  if (typeof name !== 'string') return null
  const value = name.trim()
  if (value.length < 2 || value.length > 40) {
    return null
  }
  return value
}

function validatePersonality(personality) {
  if (typeof personality !== 'string') return null
  const value = personality.trim()
  if (!/^[a-zA-Z0-9_.-]{2,40}$/.test(value)) {
    return null
  }
  return value
}

function validatePermissions(permissions) {
  if (!Array.isArray(permissions)) {
    throw new Error('Los permisos deben ser un array')
  }
  if (permissions.length > 100) {
    throw new Error('Demasiados permisos')
  }
  const clean = permissions.map(permission => {
    if (
      typeof permission !== 'string' ||
      !/^[a-zA-Z0-9_.:-]{1,60}$/.test(permission)
    ) {
      throw new Error('Permiso no válido')
    }
    return permission
  })
  return [...new Set(clean)]
}

function parsePermissions(value) {
  try {
    const permissions = JSON.parse(value)
    return Array.isArray(permissions) ? permissions : []
  } catch {
    return []
  }
}

function formatApiKey(key) {
  if (!key) return null
  return {
    ...key,
    permissions: parsePermissions(key.permissions),
    active: Boolean(key.active)
  }
}

function createApiKey(userId, {
  name,
  personality = DEFAULT_PERSONALITY,
  permissions = []
} = {}) {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new Error('ID de usuario no válido')
  }
  const cleanName = validateName(name)
  const cleanPersonality = validatePersonality(personality)
  const cleanPermissions = validatePermissions(permissions)
  if (!cleanName) {
    throw new Error('El nombre debe tener entre 2 y 40 caracteres')
  }
  if (!cleanPersonality) {
    throw new Error('La personalidad no es válida')
  }
  const id = randomUUID()
  const key = `nxl_${randomBytes(36).toString('base64url')}`
  const keyHash = hashApiKey(key)
  const now = Date.now()
  queries.create.run(
    id,
    userId,
    keyHash,
    cleanName,
    cleanPersonality,
    JSON.stringify(cleanPermissions),
    now,
    now
  )
  return {
    ...formatApiKey(queries.findById.get(id)),
    key
  }
}

function getApiKey(key) {
  if (typeof key !== 'string' || !key.startsWith('nxl_')) {
    return null
  }
  const result = queries.findByHash.get(hashApiKey(key))
  if (!result || result.active !== 1) {
    return null
  }
  return formatApiKey(result)
}

function validateApiKey(key) {
  const apiKey = getApiKey(key)
  if (!apiKey) return null
  queries.updateActivity.run(Date.now(), apiKey.id)
  return {
    ...apiKey,
    last_used_at: Date.now()
  }
}

function getApiKeyById(id, userId) {
  if (typeof id !== 'string' || typeof userId !== 'string') {
    return null
  }
  const result = queries.findById.get(id)
  if (!result || result.user_id !== userId) {
    return null
  }
  return formatApiKey(result)
}

function getUserApiKeys(userId) {
  if (typeof userId !== 'string') return []
  return queries.listByUser.all(userId).map(formatApiKey)
}

function updateApiKey(id, userId, {
  name,
  personality = DEFAULT_PERSONALITY,
  permissions = []
} = {}) {
  const current = getApiKeyById(id, userId)
  if (!current) {
    throw new Error('API Key no encontrada')
  }
  const cleanName = validateName(name)
  const cleanPersonality = validatePersonality(personality)
  const cleanPermissions = validatePermissions(permissions)
  if (!cleanName) {
    throw new Error('El nombre no es válido')
  }
  if (!cleanPersonality) {
    throw new Error('La personalidad no es válida')
  }
  queries.update.run(
    cleanName,
    cleanPersonality,
    JSON.stringify(cleanPermissions),
    Date.now(),
    id,
    userId
  )
  return getApiKeyById(id, userId)
}

function setApiKeyActive(id, userId, active) {
  if (typeof active !== 'boolean') {
    throw new Error('El estado debe ser booleano')
  }
  const result = queries.setActive.run(
    active ? 1 : 0,
    Date.now(),
    id,
    userId
  )
  if (!result.changes) {
    throw new Error('API Key no encontrada')
  }
  return getApiKeyById(id, userId)
}

function revokeApiKey(id, userId) {
  return setApiKeyActive(id, userId, false)
}

function activateApiKey(id, userId) {
  return setApiKeyActive(id, userId, true)
}

function deleteApiKey(id, userId) {
  if (typeof id !== 'string' || typeof userId !== 'string') {
    return false
  }
  const result = queries.delete.run(id, userId)
  return result.changes > 0
}

function deleteUserApiKeys(userId) {
  if (typeof userId !== 'string') return 0
  return queries.deleteByUser.run(userId).changes
}

export {
  createApiKey,
  getApiKey,
  validateApiKey,
  getApiKeyById,
  getUserApiKeys,
  updateApiKey,
  setApiKeyActive,
  revokeApiKey,
  activateApiKey,
  deleteApiKey,
  deleteUserApiKeys
}