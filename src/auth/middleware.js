import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { validateSession } from '../../database/auth/sessions.js'
import { validateApiKey } from '../../database/auth/api-keys.js'
import { getUserById } from '../../database/auth/users.js'
import { extractToken } from './tokens.js'
import { getUserPermissions } from './permissions.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const SETTINGS_PATH = path.join(__dirname, '../settings.json')

const keyRequests = new Map()

function getSettings() {
  return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
}

function getConfiguredApiKey(key) {
  const settings = getSettings()
  const configured = settings.apiSettings?.apikey || {}

  if (!Object.hasOwn(configured, key)) return null

  const config = configured[key]

  return {
    id: key,
    name: config.name || key,
    category: config.category || 'standard',
    rateLimit: config.rateLimit || 'unlimited',
    personality: config.personality || 'default',
    permissions: config.permissions || [],
    source: 'settings.json',
    active: config.enabled === true
  }
}

function checkRateLimit(apiKey) {
  const limit = String(apiKey.rateLimit || 'unlimited').toLowerCase()

  if (limit === 'unlimited') return null

  const match = limit.match(/^(\d+)\/(day|hour|minute)$/)

  if (!match) return null

  const maximum = Number(match[1])
  const unit = match[2]

  const durations = {
    day: 86400000,
    hour: 3600000,
    minute: 60000
  }

  const duration = durations[unit]
  const now = Date.now()
  const bucket = Math.floor(now / duration)
  const id = `${apiKey.source}:${apiKey.id}:${bucket}`

  const count = keyRequests.get(id) || 0

  if (count >= maximum) {
    return {
      limit: maximum,
      remaining: 0,
      reset: Math.ceil((bucket + 1) * duration / 1000)
    }
  }

  keyRequests.set(id, count + 1)

  return {
    limit: maximum,
    remaining: maximum - count - 1,
    reset: Math.ceil((bucket + 1) * duration / 1000)
  }
}

function apiKeyError(res, code, message, extra = {}) {
  return res.status(code).json({
    status: false,
    code,
    message,
    ...extra
  })
}

export async function authenticateSession(req, res, next) {
  try {
    const token = extractToken(req) ||
      req.cookies?.nexu_session

    if (!token) {
      return res.status(401).json({
        status: false,
        code: 401,
        message: 'Sesión no proporcionada'
      })
    }

    const session = validateSession(token)

    if (!session) {
      return res.status(401).json({
        status: false,
        code: 401,
        message: 'Sesión inválida o expirada'
      })
    }

    const user = getUserById(session.user_id)

    if (!user || !user.active) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: 'Usuario no disponible'
      })
    }

    delete user.password

    req.user = {
      ...user,
      permissions: getUserPermissions(user)
    }

    req.session = session
    req.sessionToken = token

    next()
  } catch (error) {
    next(error)
  }
}

export async function authenticateApiKey(req, res, next) {
  try {
    const key = req.headers['x-api-key'] ||
      req.query.key ||
      extractToken(req)

    if (!key || typeof key !== 'string') {
      return apiKeyError(
        res,
        401,
        'Por favor, ingresa tu ApiKey para acceder a este endpoint.'
      )
    }

    // === API KEYS CONFIGURADAS ===
    const configuredKey = getConfiguredApiKey(key)

    if (configuredKey) {
      if (!configuredKey.active) {
        return apiKeyError(
          res,
          403,
          'Esta API Key está desactivada.'
        )
      }

      const rate = checkRateLimit(configuredKey)

      if (rate && rate.remaining === 0) {
        return apiKeyError(
          res,
          429,
          'Has alcanzado el límite de solicitudes de esta API Key.',
          {
            limit: rate.limit,
            remaining: 0,
            reset: rate.reset
          }
        )
      }

      req.user = {
        id: null,
        username: configuredKey.name,
        role: configuredKey.category,
        active: true,
        permissions: configuredKey.permissions
      }

      req.apiKey = configuredKey
      req.permissions = configuredKey.permissions

      if (rate) req.rateLimit = rate

      return next()
    }

    // === API KEYS PERSONALES ===
    const apiKey = validateApiKey(key)

    if (!apiKey) {
      return apiKeyError(
        res,
        401,
        'API Key no encontrada. Por favor, regístrate para obtener una.'
      )
    }

    const user = getUserById(apiKey.user_id)

    if (!user || !user.active) {
      return apiKeyError(
        res,
        403,
        'Tu cuenta no está disponible o ha sido desactivada.'
      )
    }

    delete user.password

    req.user = user
    req.apiKey = apiKey
    req.permissions = apiKey.permissions || []

    next()
  } catch (error) {
    next(error)
  }
}

export async function authenticate(req, res, next) {
  if (
    req.headers['x-api-key'] ||
    req.query.key ||
    extractToken(req)
  ) {
    return authenticateApiKey(req, res, next)
  }

  return authenticateSession(req, res, next)
}

export function optionalAuth(req, res, next) {
  const token = extractToken(req) ||
    req.cookies?.nexu_session

  if (!token) return next()

  try {
    const session = validateSession(token)

    if (session) {
      const user = getUserById(session.user_id)

      if (user && user.active) {
        delete user.password

        req.user = {
          ...user,
          permissions: getUserPermissions(user)
        }

        req.session = session
        req.sessionToken = token
      }
    }

    next()
  } catch (error) {
    next(error)
  }
}