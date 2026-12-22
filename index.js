import express from 'express'
import chalk from 'chalk'
import fs from 'fs'
import cors from 'cors'
import path from 'path'
import os from 'node:os'
import axios from 'axios'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runMigrations } from './database/auth/migrations.js'
runMigrations()

import database from './database/db.js'
import {
  getUsersSummary,
  getAllUsers
} from './database/auth/users.js'

import { getEndpointHealth, getTopIpsSummary } from './src/handler.js'
import { runMigrations } from './database/auth/migrations.js'

import authRoutes from './src/auth/routes.js'
import apiKeysRoutes from './src/auth/api-keys.js'

import './clear.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// === NUEVA BASE DE DATOS AUTH ===
const authDatabase = runMigrations()

console.log(chalk.green('✓ Auth database initialized'))
console.log(chalk.gray(`✓ Migrations: ${authDatabase.migrations.length}`))

const app = express()
const PORT = process.env.PORT || 26301

const uploadDir = path.join(process.cwd(), 'files')

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true })
}

app.use('/files', express.static(uploadDir))

app.enable('trust proxy')
app.set('json spaces', 2)
app.use(express.json())
app.use(express.urlencoded({ extended: false }))
app.use(cors())

app.use('/', express.static(path.join(__dirname, 'public')))
app.use('/src', express.static(path.join(__dirname, 'src')))

const settingsPath = path.join(__dirname, './src/settings.json')
const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))

// === BASE DE DATOS DE ESTADÍSTICAS ===
const db = database.load()

function saveDB() {
  database.save()
}

let requestCount = db.total_requests || 0
const apiStartTime = Date.now()
const userRequests = db.users || {}
const endpointStats = db.endpoints || {}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400)
  seconds %= 86400
  const h = Math.floor(seconds / 3600)
  seconds %= 3600
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${d}D, ${h}H, ${m}M, ${s}S`
}

const geoCache = new Map()

async function getCountry(ip) {
  if (!ip || ip === 'unknown') return 'XX'
  if (geoCache.has(ip)) return geoCache.get(ip)

  try {
    const { data } = await axios.get(`https://ipapi.co/${ip}/json/`, {
      timeout: 3000
    })

    const code = data.country_code || 'XX'
    geoCache.set(ip, code)
    return code
  } catch {
    geoCache.set(ip, 'XX')
    return 'XX'
  }
}

function formatDate(iso) {
  if (!iso) return 'N/A'

  const d = new Date(iso)
  const pad = n => String(n).padStart(2, '0')

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function getSystemInfo() {
  const cpus = os.cpus() || []
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const nets = os.networkInterfaces()

  const networkList = Object.entries(nets).flatMap(([iface, addrs]) =>
    (addrs || [])
      .filter(a => a.family === 'IPv4' || a.family === 4)
      .map(a => ({
        iface,
        ip4: a.address,
        mac: a.mac,
        internal: a.internal
      }))
  )

  return {
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    type: os.type(),
    release: os.release(),
    uptime_os_seconds: os.uptime(),
    cpu_model: cpus[0]?.model || 'Unknown',
    cores: cpus.length,
    cpu_speed_mhz: cpus[0]?.speed || 'N/A',
    ram_total_gb: (totalMem / 1e9).toFixed(2),
    ram_used_gb: ((totalMem - freeMem) / 1e9).toFixed(2),
    ram_free_gb: (freeMem / 1e9).toFixed(2),
    load_avg: os.loadavg().map(n => n.toFixed(2)),
    network_interfaces: networkList
  }
}

console.log(chalk.magentaBright('\n❀ Iniciando API...\n'))
console.log(chalk.cyanBright('=============================='))
console.log(chalk.cyanBright("       NEXU'S LIGHT API       "))
console.log(chalk.cyanBright('==============================\n'))

console.log(chalk.hex('#FFB6C1')(`
             ⢀ ⡤⢤⣀⣤⣀⡀
       ⢀⣠⢾⠞⢩⣧⡨⠿⠿⢿⡝⠯⠛⠶⣄
     ⢀⣶⠟⠍⠁⢒⠿⡠⠖⠉⠉⢙⣷⠁  ⠈⠩⣲⣄
    ⢤⡿⣥⡖⣲⣿⣿⣞⣁⣀⠴⢚⣿⠛⣷⡈⣆ ⠱⡌⠉⢧
   ⢰⡿⢛⣶⣿⣿⣿⠋⣹⣟⣁⣴⣾⠃⢀⡏⠇⠸⡀ ⢱ ⢈⡇
   ⣿⡇⡘⣾⣿⣿⡇⣸⡯⠽⠟⢋⣉⠑⡞⠈⡼⢠⢧  ⡇⠈⢿
  ⠐⡿⢰⢁⡟ ⠉⣰⠙⡿⣷⣶⢦⡄⢰⠁⢰⠃⣸⡌ ⢸⠃⢀⢾
   ⣷⢸⢸⢧⡰⢼⣿⡀⠉⠁⠈   ⢧⢇⣸⣳⠁⡰⢃ ⣸⣿⡄
   ⢿⣿⡸⣼⡝⢦⠣⠁      ⠘⠙⠻⢥⠞⢁⠜⣰⣿⣿⡿
   ⠈⢿⢿⣼⣇⠘⣧⡀     ⠄    ⣼⣧⣾⡷⠛⢿⠓
    ⠸⠺⣿⣿⣇⣿⠙⢦⡀      ⢀⣼⡿⠋   ⠈
  ⢀⡤⠶⠶⠿⢿⣿⡇  ⠈⠓⠤⣤⡤⠖⠊⠉
\n`))

// === LÍMITE GLOBAL POR IP ===
app.use((req, res, next) => {
  const ip = req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    'unknown'

  const currentDate = new Date().toISOString().split('T')[0]

  if (!userRequests[ip]) userRequests[ip] = {}

  if (userRequests[ip].date !== currentDate) {
    userRequests[ip].date = currentDate
    userRequests[ip].count = 0
  }

  if (userRequests[ip].count >= parseInt(settings.apiSettings.limit)) {
    return res.status(429).json({
      status: 429,
      creator: settings.apiSettings.creator,
      message: 'Daily request limit reached'
    })
  }

  userRequests[ip].count++
  requestCount = database.increment(ip)

  next()
})

// === RUTAS AUTH ===
app.use('/api/auth', authRoutes)
app.use('/api/auth/keys', apiKeysRoutes)

// === ESTADÍSTICAS DE ENDPOINTS ===
app.use((req, res, next) => {
  const start = Date.now()

  res.on('finish', () => {
    const ms = Date.now() - start
    const status = res.statusCode
    const method = req.method
    const routePath = req.originalUrl
    const ip = req.headers['x-forwarded-for']?.split(',')[0] ||
      req.socket.remoteAddress ||
      'unknown'

    if (!endpointStats[routePath]) {
      endpointStats[routePath] = {
        count: 0,
        errors: 0,
        ms: 0,
        status: null,
        method: null,
        ip: null,
        timestamp: null
      }
    }

    endpointStats[routePath].count++
    endpointStats[routePath].ms = ms
    endpointStats[routePath].status = status
    endpointStats[routePath].method = method
    endpointStats[routePath].ip = ip
    endpointStats[routePath].timestamp = new Date().toISOString()

    if (status >= 400) endpointStats[routePath].errors++

    db.endpoints = endpointStats
    saveDB()

    const color =
      status >= 500 ? chalk.red :
      status >= 400 ? chalk.yellow :
      chalk.green

    console.log(
      color(` ${method} `) +
      chalk.white(routePath) + ' ' +
      color(status) +
      chalk.gray(` - ${ms}ms`)
    )
  })

  next()
})

// === CREATOR GLOBAL ===
app.use((req, res, next) => {
  const originalJson = res.json

  res.json = function (data) {
    if (data && typeof data === 'object') {
      return originalJson.call(this, {
        status: data.status,
        creator: settings.apiSettings.creator || 'xd',
        ...data
      })
    }

    return originalJson.call(this, data)
  }

  next()
})

// === CARGAR ENDPOINTS ===
let totalRoutes = 0
let totalEndpoints = 0

const apiFolder = path.join(__dirname, './src/api')

for (const folder of fs.readdirSync(apiFolder)) {
  const folderPath = path.join(apiFolder, folder)

  if (fs.statSync(folderPath).isDirectory()) {
    for (const file of fs.readdirSync(folderPath)) {
      if (path.extname(file) === '.js') {
        const mod = await import(
          pathToFileURL(path.join(folderPath, file)).href
        )

        mod.default(app)

        totalRoutes++
        totalEndpoints++

        console.log(
          chalk.bgBlue.white(`${chalk.bold.cyanBright('│')} `) +
          chalk.yellowBright('Loaded Route') +
          chalk.white(' : ') +
          chalk.bold.green(file)
        )
      }
    }
  }
}

console.log(chalk.bgGreen.black('╰===>> Load Complete! ✓ '))

const h = chalk.blueBright('╭────────────────────────────···')
const t = chalk.blueBright('╰────────────────────────────···')
const v = chalk.blueBright('│')

console.log('\n' + h)
console.log(v, chalk.cyan('🍜 API STATUS'))
console.log(v, `Routers     : ${totalRoutes}`)
console.log(v, `Endpoints   : ${Object.keys(endpointStats).length || totalEndpoints}`)
console.log(v, `Users       : ${getUsersSummary().total}`)
console.log(v, `Unique IPs  : ${database.getUniqueIps()}`)
console.log(v, `Requests    : ${database.requests}`)
console.log(v, `Link        : http://localhost:${PORT}`)
console.log(t + '\n')
console.log(chalk.yellow('> © Powered by 𝐼\'𝑛 𝑠ℎ𝑎𝑑𝑜𝑤'))

// === STATUS PAGE ===
app.get('/status-page', async (req, res) => {
  const start = Date.now()

  const ip = req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    'unknown'

  const uptimeSeconds = Math.floor((Date.now() - apiStartTime) / 1000)
  const uptimeFormatted = formatUptime(uptimeSeconds)

  let geo = {}

  try {
    geo = (await axios.get(`https://ipapi.co/${ip}/json/`)).data
  } catch {
    geo = { error: true }
  }

  const sys = getSystemInfo()
  const users = getUsersSummary()

  res.json({
    creator: settings.apiSettings.creator,
    uptime: uptimeFormatted,
    requests: database.requests,
    unique_ips: database.getUniqueIps(),
    my_requests: database.getIpCount(ip),
    routes_loaded: totalRoutes,
    daily_limit: settings.apiSettings.limit,
    users: users.total,
    date: new Date().toISOString(),
    latency: Date.now() - start + 'ms',
    version: settings.version,

    user: {
      ip,
      geo: {
        country: geo.country_name || 'Unknown',
        region: geo.region || 'Unknown',
        city: geo.city || 'Unknown',
        timezone: geo.timezone || 'Unknown',
        latitude: geo.latitude || null,
        longitude: geo.longitude || null,
        isp: geo.org || 'Unknown'
      }
    },

    system: {
      hostname: sys.hostname,
      platform: sys.platform,
      arch: sys.arch,
      os_type: sys.type,
      release: sys.release,
      uptime_os_seconds: sys.uptime_os_seconds,
      cpu_model: sys.cpu_model,
      cores: sys.cores,
      cpu_speed_mhz: sys.cpu_speed_mhz,
      ram_total_gb: sys.ram_total_gb,
      ram_used_gb: sys.ram_used_gb,
      ram_free_gb: sys.ram_free_gb,
      load_avg: sys.load_avg,
      network_interfaces: sys.network_interfaces
    }
  })
})

// === TOP ENDPOINTS ===
app.get('/top-endpoints', async (req, res) => {
  const start = Date.now()

  const limit = Math.min(parseInt(req.query.limit) || 10, 50)
  const ipsLimit = Math.min(parseInt(req.query.ips) || 5, 30)
  const usersLimit = Math.min(parseInt(req.query.users) || 5, 30)

  const tolerance = req.query.tolerance !== undefined
    ? Math.min(Math.max(parseFloat(req.query.tolerance) || 0, 0), 1)
    : 0

  const health = getEndpointHealth(endpointStats, { tolerance })
  const ipSummary = getTopIpsSummary(ipsLimit)

  const entries = Object.entries(endpointStats)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, limit)

  const top = await Promise.all(entries.map(async ([routePath, s]) => ({
    date: formatDate(s.timestamp),
    endpoint: routePath,
    method: s.method || 'N/A',
    status: s.status,
    response_time: `${s.ms} ms`,
    country: await getCountry(s.ip),
    requests: s.count,
    errors: s.errors
  })))

  res.status(health.status).json({
    status: health.status,
    healthy: health.healthy,
    message: health.message,
    total_endpoints: Object.keys(endpointStats).length,
    showing: top.length,
    total_requests: database.requests,
    total_errors: health.total_errors,
    endpoints_with_errors: health.endpoints_with_errors,
    error_ratio: `${health.error_ratio}%`,
    tolerance: `${(tolerance * 100).toFixed(0)}%`,
    latency: `${Date.now() - start}ms`,
    ips: ipSummary,
    users: getUsersSummary(),
    top_endpoints: top
  })
})

// === TOP USERS ===
app.get('/top-users', (req, res) => {
  const start = Date.now()
  const limit = Math.min(parseInt(req.query.limit) || 10, 50)

  const users = getAllUsers()
  const summary = getUsersSummary()

  res.json({
    status: 200,
    total_users: summary.total,
    showing: Math.min(users.length, limit),
    latency: `${Date.now() - start}ms`,
    top_users: users.slice(0, limit).map(user => ({
      id: user.id,
      username: user.username,
      role: user.role,
      active: user.active,
      created_at: user.created_at
    }))
  })
})

// === PÁGINAS ===
app.get('/public/favicon.ico', (req, res) => res.status(204))

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
})

app.get('/docs', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dash', 'docs.html'))
})

app.get('/status', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'status.html'))
})

app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'auth', 'profile.html'))
})

app.get('/auth/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'auth', 'login.html'))
})

app.get('/auth/register', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'auth', 'register.html'))
})

// === 404 ===
app.use((req, res) => {
  res.status(404).sendFile(
    path.join(__dirname, 'public', 'code', '404.html')
  )
})

// === ERROR HANDLER ===
app.use((err, req, res, next) => {
  console.error(err.stack)

  res.status(500).sendFile(
    path.join(__dirname, 'public', 'code', '500.html')
  )
})

app.listen(PORT, () => {
  console.log(chalk.bgGreen.black(` Server running on port ${PORT} `))
})

export default app