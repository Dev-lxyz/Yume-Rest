const fs = require('fs')
const path = require('path')

const settingsPath = path.join(process.cwd(), 'src', 'settings.json')

function loadSettings() {
  try { return JSON.parse(fs.readFileSync(settingsPath, 'utf8')) } catch { return null }
}

function getAdminPassword() {
  const s = loadSettings()
  return s?.apiSettings?.count || 'admin'
}

function requireAdmin(req, res, next) {
  const token = req.query.admin || req.headers['x-admin-token']
  if (!token) {
    return res.status(401).json({
      status: 401,
      ok: false,
      error: 'Admin token required',
      message: 'Provide ?admin= or x-admin-token header'
    })
  }
  if (token !== getAdminPassword()) {
    return res.status(403).json({
      status: 403,
      ok: false,
      error: 'Invalid admin token'
    })
  }
  req.isAdmin = true
  next()
}

module.exports = { requireAdmin, getAdminPassword }