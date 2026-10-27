const { requireAdmin } = require('../../admin/auth.js')
const users = require('../../../database/users.js')

module.exports = function (app) {

  // Listar todos
  app.get('/admin/users', requireAdmin, (req, res) => {
    const all = users.loadUsers()
    const safe = all.map(u => {
      const pub = users.getUserPublic(u)
      return {
        username: pub.username,
        email: pub.email,
        enabled: pub.enabled !== false,
        rateLimit: pub.rateLimit,
        apikey: pub.apikey ? pub.apikey.slice(0, 12) + '••••' : null,
        apikeyFull: pub.apikey,
        avatar: pub.avatar,
        createdAt: pub.createdAt,
        lastLogin: pub.lastLogin,
        stats: pub.stats,
        allowedIps: pub.allowedIps || [],
        registerInfo: {
          country: pub.registerInfo?.country,
          city: pub.registerInfo?.city,
          ip: pub.registerInfo?.ip
        }
      }
    })
    res.json({ status: 200, ok: true, total: safe.length, users: safe })
  })

  // Detalle
  app.get('/admin/users/:username', requireAdmin, (req, res) => {
    const u = users.getUserByUsername(req.params.username)
    if (!u) return res.status(404).json({ status: 404, ok: false, error: 'user not found' })
    res.json({ status: 200, ok: true, user: users.getUserPublic(u) })
  })

  // Borrar
  app.delete('/admin/users/:username', requireAdmin, (req, res) => {
    const list = users.loadUsers()
    const idx = list.findIndex(u => u.username?.toLowerCase() === req.params.username.toLowerCase())
    if (idx === -1) return res.status(404).json({ status: 404, ok: false, error: 'user not found' })
    const removed = list.splice(idx, 1)[0]
    users.saveUsers(list)
    res.json({ status: 200, ok: true, message: 'user deleted', username: removed.username })
  })

  // Cambiar password
  app.put('/admin/users/:username/password', requireAdmin, (req, res) => {
    const { newPassword } = req.body || {}
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ status: 400, ok: false, error: 'newPassword must be at least 6 chars' })
    }
    const ok = users.changePassword(req.params.username, newPassword)
    if (!ok) return res.status(404).json({ status: 404, ok: false, error: 'user not found' })
    res.json({ status: 200, ok: true, message: 'password updated' })
  })

  // Toggle enabled
  app.put('/admin/users/:username/toggle', requireAdmin, (req, res) => {
    const { enabled } = req.body || {}
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ status: 400, ok: false, error: 'enabled must be boolean' })
    }
    const list = users.loadUsers()
    const idx = list.findIndex(u => u.username?.toLowerCase() === req.params.username.toLowerCase())
    if (idx === -1) return res.status(404).json({ status: 404, ok: false, error: 'user not found' })
    list[idx].enabled = enabled
    list[idx].updatedAt = new Date().toISOString()
    users.saveUsers(list)
    res.json({ status: 200, ok: true, enabled })
  })

  // Cambiar rate limit
  app.put('/admin/users/:username/rate-limit', requireAdmin, (req, res) => {
    const { rateLimit } = req.body || {}
    if (!rateLimit) return res.status(400).json({ status: 400, ok: false, error: 'rateLimit required' })
    const list = users.loadUsers()
    const idx = list.findIndex(u => u.username?.toLowerCase() === req.params.username.toLowerCase())
    if (idx === -1) return res.status(404).json({ status: 404, ok: false, error: 'user not found' })
    list[idx].rateLimit = rateLimit
    if (list[idx].stats) list[idx].stats.limit = rateLimit
    list[idx].updatedAt = new Date().toISOString()
    users.saveUsers(list)
    res.json({ status: 200, ok: true, rateLimit })
  })

  // Regenerar apikey
  app.post('/admin/users/:username/regenerate-key', requireAdmin, (req, res) => {
    const newKey = users.regenerateApiKey(req.params.username)
    if (!newKey) return res.status(404).json({ status: 404, ok: false, error: 'user not found' })
    res.json({ status: 200, ok: true, apikey: newKey })
  })

  // Reset stats
  app.put('/admin/users/:username/reset-stats', requireAdmin, (req, res) => {
    const list = users.loadUsers()
    const idx = list.findIndex(u => u.username?.toLowerCase() === req.params.username.toLowerCase())
    if (idx === -1) return res.status(404).json({ status: 404, ok: false, error: 'user not found' })
    list[idx].stats = {
      limit: list[idx].rateLimit,
      usos: 0, total: 0, solicitudes: '0/0',
      lastIp: null, lastActive: null
    }
    users.saveUsers(list)
    res.json({ status: 200, ok: true, message: 'stats reset' })
  })
}