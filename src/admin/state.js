const fs = require('fs')
const path = require('path')

const statePath = path.join(process.cwd(), 'src', 'admin-state.json')

const DEFAULT = {
  maintenance: {
    enabled: false,
    message: 'Servicio en mantenimiento. Vuelve pronto.',
    since: null
  },
  disabled_endpoints: {},
  updatedAt: null
}

let state = null

function load() {
  if (state) return state
  try {
    if (!fs.existsSync(statePath)) {
      state = JSON.parse(JSON.stringify(DEFAULT))
      save()
      return state
    }
    state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
  } catch {
    state = JSON.parse(JSON.stringify(DEFAULT))
    save()
  }
  if (!state.maintenance) state.maintenance = { ...DEFAULT.maintenance }
  if (!state.disabled_endpoints) state.disabled_endpoints = {}
  return state
}

function save() {
  if (!state) return
  state.updatedAt = new Date().toISOString()
  try { fs.writeFileSync(statePath, JSON.stringify(state, null, 2)) } catch {}
}

function get() { return load() }

function isEndpointDisabled(pathname) {
  return !!load().disabled_endpoints[pathname]
}

function setEndpointDisabled(pathname, disabled) {
  const s = load()
  if (disabled) s.disabled_endpoints[pathname] = true
  else delete s.disabled_endpoints[pathname]
  save()
  return !disabled
}

function setMaintenance(enabled, message) {
  const s = load()
  s.maintenance.enabled = !!enabled
  if (message) s.maintenance.message = message
  s.maintenance.since = enabled ? new Date().toISOString() : null
  save()
  return s.maintenance
}

function getMaintenance() {
  return load().maintenance
}

module.exports = {
  load,
  save,
  get,
  isEndpointDisabled,
  setEndpointDisabled,
  setMaintenance,
  getMaintenance,
  statePath
}