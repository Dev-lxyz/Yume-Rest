const {
  createApiKeyMiddleware,
  updateProfile,
  regenerateApiKey,
  changePassword,
  getClientIp,
  getUserPublic
} = require('../../../database/users.js')

module.exports = function (app) {

  // Forzar apikey en estos endpoints (aunque requireApikey sea false global)
  const requireKey = createApiKeyMiddleware({ force: true })

  // ** ** *** *** ** ** *** *** ***
  // GET /api/auth/me — perfil actual
  // ** ** *** *** ** ** *** *** ***
  app.get('/api/auth/me', requireKey, (req, res) => {
    res.json({
      status: 200,
      ok: true,
      ip: getClientIp(req),
      user: getUserPublic(req.user)
    })
  })

  // ** ** *** *** ** ** *** *** ***
  // PUT /api/auth/me — actualizar perfil
  // ** ** *** *** ** ** *** *** ***
  app.put('/api/auth/me', requireKey, (req, res) => {
    const { avatar, banner, email, rateLimit, enabled } = req.body || {}

    const updated = updateProfile(req.user.username, {
      avatar,
      banner,
      email,
      rateLimit,
      enabled
    })

    if (!updated) {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'Update failed'
      })
    }

    res.json({
      status: 200,
      ok: true,
      message: 'Profile updated',
      user: getUserPublic(updated)
    })
  })

  // ** ** *** *** ** ** *** *** ***
  // POST /api/auth/regenerate-key
  // ** ** *** *** ** ** *** *** ***
  app.post('/api/auth/regenerate-key', requireKey, (req, res) => {
    const newKey = regenerateApiKey(req.user.username)

    if (!newKey) {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'Failed to regenerate key'
      })
    }

    res.json({
      status: 200,
      ok: true,
      message: 'API key regenerated',
      apikey: newKey
    })
  })

  // ** ** *** *** ** ** *** *** ***
  // POST /api/auth/change-password
  // ** ** *** *** ** ** *** *** ***
  app.post('/api/auth/change-password', requireKey, (req, res) => {
    const { oldPassword, newPassword } = req.body || {}

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'newPassword must be at least 6 characters'
      })
    }

    // Verificar contraseña actual
    if (req.user.password !== oldPassword) {
      return res.status(401).json({
        status: 401,
        ok: false,
        error: 'Invalid current password'
      })
    }

    const ok = changePassword(req.user.username, newPassword)

    if (!ok) {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'Change password failed'
      })
    }

    res.json({
      status: 200,
      ok: true,
      message: 'Password updated'
    })
  })

  // ** ** *** *** ** ** *** *** ***
  // GET /api/auth/history — historial de logins
  // ** ** *** *** ** ** *** *** ***
  app.get('/api/auth/history', requireKey, (req, res) => {
    res.json({
      status: 200,
      ok: true,
      username: req.user.username,
      loginHistory: req.user.loginHistory || [],
      stats: req.user.stats
    })
  })
}