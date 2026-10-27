const { requireAdmin } = require('../../admin/auth.js')
const state = require('../../admin/state.js')

module.exports = function (app) {

  // GET estado
  app.get('/admin/maintenance', requireAdmin, (req, res) => {
    res.json({ status: 200, ok: true, ...state.getMaintenance() })
  })

  // PUT activar/desactivar
  app.put('/admin/maintenance', requireAdmin, (req, res) => {
    const { enabled, message } = req.body || {}
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ status: 400, ok: false, error: 'enabled must be boolean' })
    }
    const m = state.setMaintenance(enabled, message)
    res.json({ status: 200, ok: true, ...m })
  })
}