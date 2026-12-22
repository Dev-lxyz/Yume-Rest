import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { validateSession } from '../../database/auth/sessions.js'
import {
  getApiKey,
  validateApiKey
} from '../../database/auth/api-keys.js'
import { getUserById } from '../../database/auth/users.js'
import { extractToken } from './tokens.js'
import { getUserPermissions } from './permissions.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const SETTINGS_PATH = path.join(__dirname, '../settings.json')

function getSettings() {
  return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
}

function getConfiguredApiKey(key) {
  const settings = getSettings()
  const configured = settings.apiSettings?.apikey || {}
  const config = configured[key]

  if (!config || config.enabled !== true) return null

  return {
    id: key,
    name: config.name || key,
    category: config.category || 'standard',
    rateLimit: config.rateLimit ?? '0/day',
    personality: config.personality || 'default',
    permissions: config.permissions || [],
    source: 'settings.json',
    active: true
  }
}

export async function authenticateSession(req, res, next) {
  try {
    const token = extractToken(req) ||
      req.cookies?.nexu_session

    if (!token) {
      return res.status(401).json({
        status: false,
        message: 'Sesión no proporcionada'
      })
    }

    const session = validateSession(token)

    if (!session) {
      return res.status(401).json({
        status: false,
        message: 'Sesión inválida o expirada'
      })
    }

    const user = getUserById(session.user_id)

    if (!user || !user.active) {
      return res.status(401).json({
        status: false,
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
      extractToken(req)

    if (!key) {
      return res.status(401).json({
        status: false,
        message: 'API Key no proporcionada'
      })
    }

    // API KEYS CONFIGURADAS
    const configuredKey = getConfiguredApiKey(key)

    if (configuredKey) {
      req.user = {
        id: null,
        username: configuredKey.name,
        role: configuredKey.category,
        active: true,
        permissions: configuredKey.permissions
      }

      req.apiKey = configuredKey
      req.permissions = configuredKey.permissions

      return next()
    }

    // API KEYS PERSONALES
    const apiKey = validateApiKey(key)

    if (!apiKey) {
      return res.status(401).json({
        status: false,
        message: 'API Key inválida o revocada'
      })
    }

    const user = getUserById(apiKey.user_id)

    if (!user || !user.active) {
      return res.status(401).json({
        status: false,
        message: 'Usuario no disponible'
      })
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
  if (req.headers['x-api-key']) {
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