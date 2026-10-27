const fs = require('fs')
const path = require('path')
const { requireAdmin } = require('../../admin/auth.js')
const state = require('../../admin/state.js')

const endpointsFile = path.join(process.cwd(), 'src', 'endpoints.json')

function loadEndpoints() {
  try { return JSON.parse(fs.readFileSync(endpointsFile, 'utf8')) } catch { return null }
}
function saveEndpoints(data) {
  fs.writeFileSync(endpointsFile, JSON.stringify(data, null, 2))
}

module.exports = function (app) {

  // Listar con estado
  app.get('/admin/endpoints', requireAdmin, (req, res) => {
    const data = loadEndpoints()
    if (!data || !data.categories) {
      return res.status(500).json({ status: 500, ok: false, error: 'endpoints.json not available' })
    }
    const s = state.get()
    const list = []
    data.categories.forEach((cat, ci) => {
      cat.items.forEach((ep, ei) => {
        list.push({
          category: cat.name,
          categoryIndex: ci,
          index: ei,
          path: ep.path,
          name: ep.name,
          method: (ep.method || 'GET').toUpperCase(),
          status: ep.status !== false,
          disabledByAdmin: !!s.disabled_endpoints[ep.path]
        })
      })
    })
    res.json({ status: 200, ok: true, total: list.length, endpoints: list })
  })

  // Toggle endpoint
  app.put('/admin/endpoints/toggle', requireAdmin, (req, res) => {
    const { categoryIndex, index, enabled } = req.body || {}
    if (typeof categoryIndex !== 'number' || typeof index !== 'number' || typeof enabled !== 'boolean') {
      return res.status(400).json({
        status: 400, ok: false,
        error: 'categoryIndex(number), index(number), enabled(boolean) required'
      })
    }
    const data = loadEndpoints()
    if (!data || !data.categories[categoryIndex] || !data.categories[categoryIndex].items[index]) {
      return res.status(404).json({ status: 404, ok: false, error: 'endpoint not found' })
    }
    if (enabled) delete data.categories[categoryIndex].items[index].status
    else data.categories[categoryIndex].items[index].status = false
    saveEndpoints(data)
    res.json({ status: 200, ok: true, enabled, path: data.categories[categoryIndex].items[index].path })
  })

  // Toggle categoría completa
  app.put('/admin/endpoints/category-toggle', requireAdmin, (req, res) => {
    const { categoryIndex, enabled } = req.body || {}
    if (typeof categoryIndex !== 'number' || typeof enabled !== 'boolean') {
      return res.status(400).json({ status: 400, ok: false, error: 'categoryIndex(number), enabled(boolean) required' })
    }
    const data = loadEndpoints()
    if (!data || !data.categories[categoryIndex]) {
      return res.status(404).json({ status: 404, ok: false, error: 'category not found' })
    }
    if (enabled) delete data.categories[categoryIndex].status
    else data.categories[categoryIndex].status = false
    saveEndpoints(data)
    res.json({ status: 200, ok: true, enabled, name: data.categories[categoryIndex].name })
  })

  // Bloqueo global por path (admin-state.json)
  app.put('/admin/endpoints/block', requireAdmin, (req, res) => {
    const { path: p, blocked } = req.body || {}
    if (!p || typeof blocked !== 'boolean') {
      return res.status(400).json({ status: 400, ok: false, error: 'path(string) and blocked(boolean) required' })
    }
    state.setEndpointDisabled(p, blocked)
    res.json({ status: 200, ok: true, path: p, blocked })
  })
}