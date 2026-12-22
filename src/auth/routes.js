import express from 'express'

import {
  createUser,
  getUserByUsername,
  getUserById,
  updateUser,
  updateUserPassword
} from '../../database/auth/users.js'

import { createApiKey } from '../../database/auth/api-keys.js'
import {
  createSession,
  deleteSession,
  deleteUserSessions
} from '../../database/auth/sessions.js'

import {
  hashPassword,
  verifyPassword
} from './password.js'

import {
  authenticateSession
} from './middleware.js'

import {
  validateRegister,
  validateLogin,
  validatePasswordChange
} from './validators.js'

import {
  sanitizeUser
} from './helpers.js'

const router = express.Router()


// REGISTRO
router.post('/register', async (req, res, next) => {
  try {
    const validation = validateRegister(req.body)

    if (!validation.valid) {
      return res.status(400).json({
        status: false,
        message: 'Revisa los datos ingresados.',
        errors: validation.errors
      })
    }

    const username = req.body.username.trim()

    if (getUserByUsername(username)) {
      return res.status(409).json({
        status: false,
        message: 'Este nombre de usuario ya está registrado.'
      })
    }

    const password = await hashPassword(req.body.password)

    const user = createUser({
      username,
      password
    })

    const apiKey = createApiKey(user.id, {
      name: 'Mi primera API Key',
      personality: 'default',
      permissions: []
    })

    const session = createSession(user.id)
    const safeUser = sanitizeUser(user)

    return res.status(201).json({
      status: true,
      message: '¡Tu cuenta fue creada correctamente!',
      data: {
        user: safeUser,
        apiKey: {
          id: apiKey.id,
          name: apiKey.name,
          personality: apiKey.personality,
          key: apiKey.key
        },
        session: {
          token: session.token,
          expires_at: session.expires_at
        }
      }
    })
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({
        status: false,
        message: 'Este nombre de usuario ya está registrado.'
      })
    }

    next(error)
  }
})


// LOGIN
router.post('/login', async (req, res, next) => {
  try {
    const validation = validateLogin(req.body)

    if (!validation.valid) {
      return res.status(400).json({
        status: false,
        message: 'Datos de inicio de sesión inválidos',
        errors: validation.errors
      })
    }

    const user = getUserByUsername(req.body.username.trim())

    if (!user || !user.active) {
      return res.status(401).json({
        status: false,
        message: 'Usuario o contraseña incorrectos'
      })
    }

    const validPassword = await verifyPassword(
      req.body.password,
      user.password
    )

    if (!validPassword) {
      return res.status(401).json({
        status: false,
        message: 'Usuario o contraseña incorrectos'
      })
    }

    const session = createSession(user.id)
    const safeUser = sanitizeUser(user)

    return res.json({
      status: true,
      message: 'Inicio de sesión correcto',
      data: {
        session: {
          token: session.token,
          expires_at: session.expires_at
        },
        user: safeUser
      },
      session: {
        token: session.token,
        expires_at: session.expires_at
      },
      user: safeUser
    })
  } catch (error) {
    next(error)
  }
})

// SESIÓN ACTUAL
router.get('/me', authenticateSession, (req, res) => {
  const user = sanitizeUser(req.user)

  res.json({
    status: true,
    user,
    data: {
      user
    }
  })
})

// LOGOUT
router.post('/logout', authenticateSession, (req, res) => {
  deleteSession(req.sessionToken)

  res.json({
    status: true,
    message: 'Sesión cerrada correctamente'
  })
})

// CERRAR TODAS LAS SESIONES
router.post('/logout-all', authenticateSession, (req, res) => {
  deleteUserSessions(req.user.id)

  res.json({
    status: true,
    message: 'Todas las sesiones fueron cerradas'
  })
})

// ACTUALIZAR PERFIL
router.patch('/profile', authenticateSession, (req, res, next) => {
  try {
    const { username } = req.body

    if (
      typeof username !== 'string' ||
      username.trim().length < 3 ||
      username.trim().length > 30 ||
      !/^[a-zA-Z0-9_.-]+$/.test(username.trim())
    ) {
      return res.status(400).json({
        status: false,
        message: 'Nombre de usuario inválido'
      })
    }

    const existingUser = getUserByUsername(username.trim())

    if (existingUser && existingUser.id !== req.user.id) {
      return res.status(409).json({
        status: false,
        message: 'Ese nombre de usuario ya está en uso'
      })
    }

    const updated = updateUser(req.user.id, {
      username: username.trim()
    })

    const user = sanitizeUser(updated)

    res.json({
      status: true,
      message: 'Perfil actualizado correctamente',
      user,
      data: {
        user
      }
    })
  } catch (error) {
    next(error)
  }
})

// CAMBIAR CONTRASEÑA
router.patch('/password', authenticateSession, async (req, res, next) => {
  try {
    const validation = validatePasswordChange(req.body)

    if (!validation.valid) {
      return res.status(400).json({
        status: false,
        message: 'Datos de contraseña inválidos',
        errors: validation.errors
      })
    }

    const user = getUserById(req.user.id)

    if (!user) {
      return res.status(404).json({
        status: false,
        message: 'Usuario no encontrado'
      })
    }

    const validPassword = await verifyPassword(
      req.body.currentPassword,
      user.password
    )

    if (!validPassword) {
      return res.status(401).json({
        status: false,
        message: 'La contraseña actual es incorrecta'
      })
    }

    const newPassword = await hashPassword(req.body.newPassword)

    updateUserPassword(req.user.id, newPassword)
    deleteUserSessions(req.user.id)

    res.json({
      status: true,
      message: 'Contraseña actualizada. Inicia sesión nuevamente.'
    })
  } catch (error) {
    next(error)
  }
})

export default router