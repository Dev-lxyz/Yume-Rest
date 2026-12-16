import fs from 'fs'
import path from 'path'
import chalk from 'chalk'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const dbPath = path.join(__dirname, 'database.json')

const initialDB = {
  total_requests: 0,
  users: {},
  ips: {},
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

const database = {
  load, save, get, reset, dbPath, initialDB,

  get data()      { return load() },
  get requests()  { return load().total_requests || 0 },
  get ips()       { return load().ips || {} },
  get users()     { return load().users || {} },
  get endpoints() { return load().endpoints || {} },

  increment,
  getRequests,
  getIpCount,
  getUniqueIps,
  getTopIps
}

export default database
export {
  load, save, get, reset, dbPath, initialDB,
  increment, getRequests, getIpCount, getUniqueIps, getTopIps
}