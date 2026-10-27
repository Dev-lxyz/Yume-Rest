const fs = require('fs')
const path = require('path')
const os = require('os')
const { requireAdmin } = require('../../admin/auth.js')
const users = require('../../../database/users.js')
const state = require('../../admin/state.js')

// Igual que en endpoints.js
function resolveEndpointsFile() {
  const candidates = [
    path.join(process.cwd(), 'src', 'endpoint.json'),
    path.join(process.cwd(), 'src', 'endpoints.json')
  ]
  for (const f of candidates) {
    if (fs.existsSync(f)) return f
  }
  return null
}

function getSystemInfo() {
  const cpus = os.cpus() || []
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  return {
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    type: os.type(),
    release: os.release(),
    uptime_os_seconds: os.uptime(),
    cpu_model: cpus[0]?.model || 'Unknown',
    cores: cpus.length,
    ram_total_gb: +(totalMem / 1e9).toFixed(2),
    ram_used_gb: +((totalMem - freeMem) / 1e9).toFixed(2),
    ram_free_gb: +(freeMem / 1e9).toFixed(2),
    load_avg: os.loadavg().map(n => +n.toFixed(2))
  }
}

module.exports = function (app) {

  app.get('/admin/info', requireAdmin, (req, res) => {
    try {
      const summary = users.getUsersSummary()

      let totalEndpoints = 0, totalCategories = 0
      const endpointsFile = resolveEndpointsFile()

      if (endpointsFile) {
        try {
          const data = JSON.parse(fs.readFileSync(endpointsFile, 'utf8'))
          if (Array.isArray(data.categories)) {
            totalCategories = data.categories.length
            data.categories.forEach(c => {
              if (Array.isArray(c.items)) totalEndpoints += c.items.length
            })
          }
        } catch (err) {
          console.error('[admin/info] endpoints parse error:', err.message)
        }
      }

      const s = state.get() || { maintenance: {}, disabled_endpoints: {} }

      let version = '1.0.0'
      try {
        const settingsPath = path.join(process.cwd(), 'src', 'settings.json')
        version = JSON.parse(fs.readFileSync(settingsPath, 'utf8')).version || '1.0.0'
      } catch {}

      res.json({
        status: 200,
        ok: true,
        version,
        endpoints_file: endpointsFile ? path.basename(endpointsFile) : null,
        maintenance: s.maintenance || { enabled: false, message: '', since: null },
        blocked_endpoints: Object.keys(s.disabled_endpoints || {}).length,
        users: summary,
        endpoints: {
          total: totalEndpoints,
          categories: totalCategories
        },
        system: getSystemInfo(),
        date: new Date().toISOString()
      })
    } catch (err) {
      console.error('[admin/info]', err)
      res.status(500).json({
        status: 500, ok: false,
        error: 'Failed to load info',
        message: err.message
      })
    }
  })
}