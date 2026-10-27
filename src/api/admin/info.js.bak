const fs = require('fs')
const path = require('path')
const os = require('os')
const { requireAdmin } = require('../../admin/auth.js')
const users = require('../../../database/users.js')
const state = require('../../admin/state.js')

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
    const summary = users.getUsersSummary()
    const endpointsFile = path.join(process.cwd(), 'src', 'endpoints.json')
    let totalEndpoints = 0, totalCategories = 0
    try {
      const data = JSON.parse(fs.readFileSync(endpointsFile, 'utf8'))
      totalCategories = data.categories?.length || 0
      data.categories?.forEach(c => { totalEndpoints += c.items?.length || 0 })
    } catch {}

    const s = state.get()
    res.json({
      status: 200,
      ok: true,
      version: require(path.join(process.cwd(), 'src', 'settings.json')).version || '1.0.0',
      maintenance: s.maintenance,
      blocked_endpoints: Object.keys(s.disabled_endpoints).length,
      users: summary,
      endpoints: {
        total: totalEndpoints,
        categories: totalCategories
      },
      system: getSystemInfo(),
      date: new Date().toISOString()
    })
  })
}