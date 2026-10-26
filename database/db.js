const fs = require('fs')
const path = require('path')
const chalk = require('chalk')

const dbPath = path.join(__dirname, 'database.json')

const initialDB = {
  total_requests: 0,
  users: {},
  ips: {},        // 🔥 NUEVO → { "1.2.3.4": 42 }
  endpoints: {}
}

let db = null

function load() {
  if (db) return db

  try {
    if (!fs.existsSync(dbPath)) {
      db = JSON.parse(JSON.stringify(initialDB))
      fs.writeFileSync(dbPath, JSON.stringify(db, null, 2))
      console.log(chalk.green('✅ database.json creado automáticamente'))
    } else {
      db = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    }
  } catch (err) {
    console.log(chalk.red('🍚 Error leyendo database.json, recreando...'))
    db = JSON.parse(JSON.stringify(initialDB))
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2))
  }

  // Asegurar estructura (compatibilidad con dbs viejas)
  if (typeof db.total_requests !== 'number') db.total_requests = 0
  if (!db.users || typeof db.users !== 'object') db.users = {}
  if (!db.ips || typeof db.ips !== 'object') db.ips = {}
  if (!db.endpoints || typeof db.endpoints !== 'object') db.endpoints = {}

  return db
}

function save() {
  if (!db) return
  try {
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2))
  } catch (err) {
    console.error(chalk.red('Error guardando database.json:'), err.message)
  }
}

function get() {
  return load()
}

function reset() {
  db = JSON.parse(JSON.stringify(initialDB))
  save()
  return db
}

// ** ** *** *** ** ** *** *** ***
// CONTEO
// ** ** *** *** ** ** *** *** ***

/**
 * Incrementa +1 el total y +1 a la IP. Guarda automáticamente.
 * @returns {number} total de requests actualizado
 */
function increment(ip = 'unknown') {
  const data = load()
  data.total_requests = (data.total_requests || 0) + 1
  if (!data.ips) data.ips = {}
  data.ips[ip] = (data.ips[ip] || 0) + 1
  save()
  return data.total_requests
}

function getRequests() {
  return load().total_requests || 0
}

function getIpCount(ip) {
  return (load().ips || {})[ip] || 0
}

function getUniqueIps() {
  return Object.keys(load().ips || {}).length
}

function getTopIps(limit = 10) {
  const ips = load().ips || {}
  return Object.entries(ips)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([ip, count]) => ({ ip, requests: count }))
}

// ** ** *** *** ** ** *** *** ***
// EXPORT: API VIVA
// ** ** *** *** ** ** *** *** ***
module.exports = {
  // Funciones base
  load, save, get, reset, dbPath, initialDB,

  // 🔥 Getters vivos — importables desde cualquier endpoint
  get data()      { return load() },
  get requests()  { return load().total_requests || 0 },
  get ips()       { return load().ips || {} },
  get users()     { return load().users || {} },
  get endpoints() { return load().endpoints || {} },

  // Utilidades
  increment,
  getRequests,
  getIpCount,
  getUniqueIps,
  getTopIps
}