import { randomBytes, createHash } from 'node:crypto'
import authConfig from './config.js'

export function normalizeUsername(username) {
  if (typeof username !== 'string') return null

  return username.trim().toLowerCase()
}

export function validateUsername(username) {
  if (typeof username !== 'string') return false

  const value = username.trim()

  if (value.length < authConfig.username.minLength) return false
  if (value.length > authConfig.username.maxLength) return false

  return authConfig.username.pattern.test(value)
}

export function validatePassword(password) {
  if (typeof password !== 'string') return false

  return (
    password.length >= authConfig.password.minLength &&
    password.length <= authConfig.password.maxLength
  )
}

export function generateRandomToken(length = 48) {
  return randomBytes(length).toString('base64url')
}

export function hashValue(value) {
  if (typeof value !== 'string') {
    throw new Error('El valor debe ser un texto')
  }

  return createHash('sha256').update(value).digest('hex')
}

export function isValidId(id) {
  return (
    (typeof id === 'number' && Number.isInteger(id) && id > 0) ||
    (typeof id === 'string' && /^\d+$/.test(id) && Number(id) > 0)
  )
}

export function parsePermissions(permissions) {
  if (Array.isArray(permissions)) {
    return [...new Set(
      permissions.filter(permission =>
        typeof permission === 'string' &&
        permission.trim().length > 0
      ).map(permission => permission.trim())
    )]
  }

  if (typeof permissions === 'string') {
    try {
      return parsePermissions(JSON.parse(permissions))
    } catch {
      return []
    }
  }

  return []
}

export function createAuthResponse(status, message, data = null) {
  return {
    status,
    message,
    ...(data !== null ? { data } : {})
  }
}

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for']

  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim()
  }

  return req.ip || req.socket?.remoteAddress || null
}

export function isValidApiKeyName(name) {
  return (
    typeof name === 'string' &&
    name.trim().length >= 1 &&
    name.trim().length <= 50
  )
}

export function sanitizeUser(user) {
  if (!user || typeof user !== 'object') return null

  const {
    password,
    password_hash,
    ...safeUser
  } = user

  return safeUser
}
