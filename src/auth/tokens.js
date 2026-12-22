import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'

const TOKEN_LENGTH = 48

export function generateToken() {
  return randomBytes(TOKEN_LENGTH).toString('base64url')
}

export function hashToken(token) {
  if (typeof token !== 'string' || !token) {
    throw new Error('Token no válido')
  }

  return createHash('sha256')
    .update(token)
    .digest('hex')
}

export function compareToken(token, hashedToken) {
  if (
    typeof token !== 'string' ||
    typeof hashedToken !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(hashedToken)
  ) {
    return false
  }

  const hash = Buffer.from(hashToken(token), 'hex')
  const storedHash = Buffer.from(hashedToken, 'hex')

  return timingSafeEqual(hash, storedHash)
}

export function extractToken(req) {
  const authorization = req.headers.authorization

  if (typeof authorization !== 'string') {
    return null
  }

  const match = authorization.match(/^Bearer\s+([a-zA-Z0-9_-]+)$/i)

  return match ? match[1] : null
}

export function createTokenExpiration(duration = 7 * 24 * 60 * 60 * 1000) {
  if (!Number.isSafeInteger(duration) || duration <= 0) {
    throw new Error('Duración de token no válida')
  }

  return Date.now() + duration
}

export function isTokenExpired(expiresAt) {
  return !Number.isFinite(expiresAt) || expiresAt <= Date.now()
}
