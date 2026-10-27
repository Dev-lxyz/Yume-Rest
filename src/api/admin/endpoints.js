const fs = require('fs')
const path = require('path')
const { requireAdmin } = require('../../admin/auth.js')
const state = require('../../admin/state.js')
const auth = require('../../../database/users.js')

// ** ** *** *** ** ** *** *** ***
// RESOLVER ARCHIVO (soporta singular y plural)
// ** ** *** *** ** ** *** *** ***
function resolveEndpointsFile() {
  const candidates = [
    path.join(process.cwd(), 'src', 'endpoint.json'),
    path.join(process.cwd(), 'src', 'endpoints.json')
  ]
  for (const f of candidates) {
    if (fs.existsSync(f)) return f
  }
  return candidates[0] // default para escritura
}

function loadEndpoints() {
  const file = resolveEndpointsFile()
  try {
    if (!fs.existsSync(file)) {
      console.warn('[admin/endpoints] archivo no encontrado:', file)
      return { categories: [] }
    }
    const raw = fs.readFileSync(file, 'utf8')
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object') return { categories: [] }
    if (!Array.isArray(data.categories)) data.categories = []
    return data
  } catch (err) {
    console.error('[admin/endpoints] load error:', err.message)
    return { categories: [] }
  }
}

function saveEndpoints(data) {
  const file = resolveEndpointsFile()
  fs.writeFileSync(file, JSON.stringify(data, null, 2))
  try { auth.invalidateEndpointsCache?.() } catch {}
}

module.exports = function (app) {

  // ** ** *** *** ** ** *** *** ***
  // LISTAR
  // ** ** *** *** ** ** *** *** ***
  app.get('/admin/endpoints', requireAdmin, (req, res) => {
    try {
      const data = loadEndpoints()
      const s = state.get() || { disabled_endpoints: {} }
      const disabled = s.disabled_endpoints || {}

      const list = []
      data.categories.forEach((cat, ci) => {
        if (!cat || typeof cat !== 'object') return
        const items = Array.isArray(cat.items) ? cat.items : []
        items.forEach((ep, ei) => {
          if (!ep || !ep.path) return
          list.push({
            category: cat.name || `Categoría ${ci + 1}`,
            categoryIndex: ci,
            index: ei,
            path: ep.path,
            name: ep.name || '',
            method: (ep.method || 'GET').toUpperCase(),
            status: ep.status !== false,
            disabledByAdmin: !!disabled[ep.path]
          })
        })
      })

      res.json({
        status: 200,
        ok: true,
        file: path.basename(resolveEndpointsFile()),
        total: list.length,
        endpoints: list
      })
    } catch (err) {
      console.error('[admin/endpoints GET]', err)
      res.status(500).json({
        status: 500, ok: false,
        error: 'Failed to load endpoints',
        message: err.message
      })
    }
  })

  // ** ** *** *** ** ** *** *** ***
  // TOGGLE ENDPOINT
  // ** ** *** *** ** ** *** *** ***
  app.put('/admin/endpoints/toggle', requireAdmin, (req, res) => {
    try {
      const { categoryIndex, index, enabled } = req.body || {}
      if (typeof categoryIndex !== 'number' || typeof index !== 'number' || typeof enabled !== 'boolean') {
        return res.status(400).json({ status: 400, ok: false, error: 'categoryIndex, index, enabled required' })
      }
      const data = loadEndpoints()
      const cat = data.categories[categoryIndex]
      if (!cat || !Array.isArray(cat.items) || !cat.items[index]) {
        return res.status(404).json({ status: 404, ok: false, error: 'endpoint not found' })
      }
      if (enabled) delete cat.items[index].status
      else cat.items[index].status = false
      saveEndpoints(data)
      res.json({ status: 200, ok: true, enabled, path: cat.items[index].path })
    } catch (err) {
      console.error('[admin/endpoints toggle]', err)
      res.status(500).json({ status: 500, ok: false, error: err.message })
    }
  })

  // ** ** *** *** ** ** *** *** ***
  // TOGGLE CATEGORÍA
  // ** ** *** *** ** ** *** *** ***
  app.put('/admin/endpoints/category-toggle', requireAdmin, (req, res) => {
    try {
      const { categoryIndex, enabled } = req.body || {}
      if (typeof categoryIndex !== 'number' || typeof enabled !== 'boolean') {
        return res.status(400).json({ status: 400, ok: false, error: 'categoryIndex, enabled required' })
      }
      const data = loadEndpoints()
      const cat = data.categories[categoryIndex]
      if (!cat) return res.status(404).json({ status: 404, ok: false, error: 'category not found' })
      if (enabled) delete cat.status
      else cat.status = false
      saveEndpoints(data)
      res.json({ status: 200, ok: true, enabled, name: cat.name })
    } catch (err) {
      console.error('[admin/endpoints cat-toggle]', err)
      res.status(500).json({ status: 500, ok: false, error: err.message })
    }
  })

  // ** ** *** *** ** ** *** *** ***
  // BLOQUEO GLOBAL (admin-state)
  // ** ** *** *** ** ** *** *** ***
  app.put('/admin/endpoints/block', requireAdmin, (req, res) => {
    try {
      const { path: p, blocked } = req.body || {}
      if (!p || typeof blocked !== 'boolean') {
        return res.status(400).json({ status: 400, ok: false, error: 'path and blocked required' })
      }
      state.setEndpointDisabled(p, blocked)
      res.json({ status: 200, ok: true, path: p, blocked })
    } catch (err) {
      console.error('[admin/endpoints block]', err)
      res.status(500).json({ status: 500, ok: false, error: err.message })
    }
  })
}