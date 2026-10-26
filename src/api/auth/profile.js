const {
  createApiKeyMiddleware,
  updateProfile,
  regenerateApiKey,
  changePassword,
  getClientIp,
  getUserPublic,
  setCustomApiKey,
  setAllowedIps,
  addAllowedIp,
  removeAllowedIp,
  MAX_ALLOWED_IPS
} = require('../../../database/users.js')

module.exports = function (app) {

  const requireKey = createApiKeyMiddleware({ force: true })

  // ** ** *** *** ** ** *** *** ***
  // GET /api/auth/me
  // ** ** *** *** ** ** *** *** ***
  app.get('/api/auth/me', requireKey, (req, res) => {
    res.json({
      status: 200,
      ok: true,
      ip: getClientIp(req),
      max_allowed_ips: MAX_ALLOWED_IPS,
      user: getUserPublic(req.user)
    })
  })

  // ** ** *** *** ** ** *** *** ***
  // PUT /api/auth/me
  // ** ** *** *** ** ** *** *** ***
  app.put('/api/auth/me', requireKey, (req, res) => {
    const { avatar, banner, email, rateLimit, enabled } = req.body || {}
    const updated = updateProfile(req.user.username, { avatar, banner, email, rateLimit, enabled })
    if (!updated) return res.status(400).json({ status: 400, ok: false, error: 'Update failed' })
    res.json({ status: 200, ok: true, message: 'Profile updated', user: getUserPublic(updated) })
  })

  // ** ** *** *** ** ** *** *** ***
  // POST /api/auth/regenerate-key
  // ** ** *** *** ** ** *** *** ***
  app.post('/api/auth/regenerate-key', requireKey, (req, res) => {
    const newKey = regenerateApiKey(req.user.username)
    if (!newKey) return res.status(400).json({ status: 400, ok: false, error: 'Failed to regenerate key' })
    res.json({ status: 200, ok: true, message: 'API key regenerated', apikey: newKey })
  })

  // ** ** *** *** ** ** *** *** ***
  // POST /api/auth/set-custom-key 🆕
  // ** ** *** *** ** ** *** *** ***
  app.post('/api/auth/set-custom-key', requireKey, (req, res) => {
    const { newKey } = req.body || {}
    const result = setCustomApiKey(req.user.username, newKey)
    if (!result.ok) {
      return res.status(400).json({ status: 400, ok: false, error: result.error })
    }
    res.json({
      status: 200,
      ok: true,
      message: 'Custom API key set',
      apikey: result.apikey
    })
  })

  // ** ** *** *** ** ** *** *** ***
  // PUT /api/auth/allowed-ips 🆕 (reemplaza todo)
  // ** ** *** *** ** ** *** *** ***
  app.put('/api/auth/allowed-ips', requireKey, (req, res) => {
    const { ips } = req.body || {}
    const result = setAllowedIps(req.user.username, ips)
    if (!result.ok) {
      return res.status(400).json({ status: 400, ok: false, error: result.error })
    }
    res.json({ status: 200, ok: true, allowedIps: result.allowedIps })
  })

  // ** ** *** *** ** ** *** *** ***
  // POST /api/auth/allowed-ips/add 🆕
  // ** ** *** *** ** ** *** *** ***
  app.post('/api/auth/allowed-ips/add', requireKey, (req, res) => {
    const { ip } = req.body || {}
    if (!ip) return res.status(400).json({ status: 400, ok: false, error: 'ip required' })
    const result = addAllowedIp(req.user.username, ip)
    if (!result.ok) {
      return res.status(400).json({ status: 400, ok: false, error: result.error })
    }
    res.json({ status: 200, ok: true, allowedIps: result.allowedIps })
  })

  // ** ** *** *** ** ** *** *** ***
  // POST /api/auth/allowed-ips/remove 🆕
  // ** ** *** *** ** ** *** *** ***
  app.post('/api/auth/allowed-ips/remove', requireKey, (req, res) => {
    const { ip } = req.body || {}
    if (!ip) return res.status(400).json({ status: 400, ok: false, error: 'ip required' })
    const result = removeAllowedIp(req.user.username, ip)
    if (!result.ok) {
      return res.status(400).json({ status: 400, ok: false, error: result.error })
    }
    res.json({ status: 200, ok: true, allowedIps: result.allowedIps })
  })

  // ** ** *** *** ** ** *** *** ***
  // POST /api/auth/change-password
  // ** ** *** *** ** ** *** *** ***
  app.post('/api/auth/change-password', requireKey, (req, res) => {
    const { oldPassword, newPassword } = req.body || {}
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ status: 400, ok: false, error: 'newPassword must be at least 6 characters' })
    }
    if (req.user.password !== oldPassword) {
      return res.status(401).json({ status: 401, ok: false, error: 'Invalid current password' })
    }
    const ok = changePassword(req.user.username, newPassword)
    if (!ok) return res.status(400).json({ status: 400, ok: false, error: 'Change password failed' })
    res.json({ status: 200, ok: true, message: 'Password updated' })
  })

  // ** ** *** *** ** ** *** *** ***
  // GET /api/auth/history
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