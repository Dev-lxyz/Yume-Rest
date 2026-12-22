import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  createApiKey,
  getUserApiKeys,
  getApiKeyById,
  updateApiKey,
  revokeApiKey,
  activateApiKey,
  deleteApiKey
} from '../../database/auth/api-keys.js'

import { authenticateSession } from './middleware.js'
import { validateApiKey, validateId } from './validators.js'

const router = express.Router()

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const SETTINGS_PATH = path.join(__dirname, '../settings.json')

router.use(authenticateSession)

// LEER CONFIGURACIÓN
function getSettings() {
  return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
}

// OBTENER API KEYS CONFIGURADAS
function getConfiguredApiKeys() {
  const settings = getSettings()
  const configured = settings.apiSettings?.apikey || {}

  return Object.entries(configured).map(([key, config]) => ({
    id: key,
    name: config.name || key,
    category: config.category || 'standard',
    rateLimit: config.rateLimit ?? '0/day',
    enabled: config.enabled === true,
    source: 'settings.json'
  }))
}

// CREAR API KEY PERSONAL
router.post('/', (req, res) => {
  try {
    const validation = validateApiKey(req.body)

    if (!validation.valid) {
      return res.status(400).json({
        status: false,
        message: 'Datos de API Key inválidos',
        errors: validation.errors
      })
    }

    const settings = getSettings()
    const maxKeys = settings.authSettings?.maxApiKeys ?? 20

    const keys = getUserApiKeys(req.user.id)

    if (keys.length >= maxKeys) {
      return res.status(400).json({
        status: false,
        message: 'Has alcanzado el límite de API Keys'
      })
    }

    const apiKey = createApiKey(req.user.id, {
      name: req.body.name.trim(),
      personality: req.body.personality?.trim() || 'default',
      permissions: validation.permissions
    })

    return res.status(201).json({
      status: true,
      message: 'API Key creada correctamente',
      apiKey,
      data: apiKey
    })
  } catch (error) {
    console.error('[AUTH API KEYS]', error)

    return res.status(500).json({
      status: false,
      message: 'No se pudo crear la API Key'
    })
  }
})

// LISTAR API KEYS
router.get('/', (req, res) => {
  try {
    const personal = getUserApiKeys(req.user.id)
    const configured = getConfiguredApiKeys()

    return res.json({
      status: true,
      total: personal.length + configured.length,
      personal,
      configured,
      data: {
        personal,
        configured
      }
    })
  } catch (error) {
    console.error('[AUTH API KEYS]', error)

    return res.status(500).json({
      status: false,
      message: 'No se pudieron obtener las API Keys'
    })
  }
})

// VER UNA API KEY PERSONAL
router.get('/:id', (req, res) => {
  const validation = validateId(req.params.id)

  if (!validation.valid) {
    return res.status(400).json({
      status: false,
      message: 'ID inválido'
    })
  }

  const apiKey = getApiKeyById(
    Number(req.params.id),
    req.user.id
  )

  if (!apiKey) {
    return res.status(404).json({
      status: false,
      message: 'API Key no encontrada'
    })
  }

  return res.json({
    status: true,
    apiKey,
    data: apiKey
  })
})

// EDITAR API KEY PERSONAL
router.patch('/:id', (req, res) => {
  const validationId = validateId(req.params.id)

  if (!validationId.valid) {
    return res.status(400).json({
      status: false,
      message: 'ID inválido'
    })
  }

  const validation = validateApiKey(req.body)

  if (!validation.valid) {
    return res.status(400).json({
      status: false,
      message: 'Datos inválidos',
      errors: validation.errors
    })
  }

  const id = Number(req.params.id)

  const existing = getApiKeyById(id, req.user.id)

  if (!existing) {
    return res.status(404).json({
      status: false,
      message: 'API Key no encontrada'
    })
  }

  const updated = updateApiKey(id, req.user.id, {
    name: req.body.name.trim(),
    personality: req.body.personality?.trim() || 'default',
    permissions: validation.permissions
  })

  return res.json({
    status: true,
    message: 'API Key actualizada correctamente',
    apiKey: updated,
    data: updated
  })
})

// REVOCAR API KEY PERSONAL
router.post('/:id/revoke', (req, res) => {
  if (!validateId(req.params.id).valid) {
    return res.status(400).json({
      status: false,
      message: 'ID inválido'
    })
  }

  const id = Number(req.params.id)
  const apiKey = getApiKeyById(id, req.user.id)

  if (!apiKey) {
    return res.status(404).json({
      status: false,
      message: 'API Key no encontrada'
    })
  }

  revokeApiKey(id, req.user.id)

  return res.json({
    status: true,
    message: 'API Key revocada correctamente'
  })
})

// ACTIVAR API KEY PERSONAL
router.post('/:id/activate', (req, res) => {
  if (!validateId(req.params.id).valid) {
    return res.status(400).json({
      status: false,
      message: 'ID inválido'
    })
  }

  const id = Number(req.params.id)
  const apiKey = getApiKeyById(id, req.user.id)

  if (!apiKey) {
    return res.status(404).json({
      status: false,
      message: 'API Key no encontrada'
    })
  }

  activateApiKey(id, req.user.id)

  return res.json({
    status: true,
    message: 'API Key activada correctamente'
  })
})

// ELIMINAR API KEY PERSONAL
router.delete('/:id', (req, res) => {
  if (!validateId(req.params.id).valid) {
    return res.status(400).json({
      status: false,
      message: 'ID inválido'
    })
  }

  const id = Number(req.params.id)
  const apiKey = getApiKeyById(id, req.user.id)

  if (!apiKey) {
    return res.status(404).json({
      status: false,
      message: 'API Key no encontrada'
    })
  }

  deleteApiKey(id, req.user.id)

  return res.json({
    status: true,
    message: 'API Key eliminada correctamente'
  })
})

export default router