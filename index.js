import express from 'express'
import chalk from 'chalk'
import fs from 'fs'
import cors from 'cors'
import path from 'path'
import os from 'node:os'
import axios from 'axios'
import { fileURLToPath, pathToFileURL } from 'node:url'

import database from './database/db.js'
import { getEndpointHealth, getTopIpsSummary } from './src/handler.js'
import auth from './database/users.js'
import { notifyRequest, isTelegramEnabled } from './src/telegram.js'

import './clear.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 26301

const uploadDir = path.join(process.cwd(), "files")

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir)
}

app.use("/files", express.static(uploadDir))

app.enable("trust proxy")
app.set("json spaces", 2)
app.use(express.json())
app.use(express.urlencoded({ extended: false }))
app.use(cors())

app.use('/', express.static(path.join(__dirname, 'public')))
app.use('/src', express.static(path.join(__dirname, 'src')))

const settingsPath = path.join(__dirname, './src/settings.json')
const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))

const db = database.load()
function saveDB() { database.save() }

let requestCount = db.total_requests || 0
const apiStartTime = Date.now()
const userRequests = db.users || {}
const endpointStats = db.endpoints || {}

const c = {
  pink:    chalk.hex('#FF6B9D'),
  pinkLt:  chalk.hex('#FFB6C1'),
  cyan:    chalk.hex('#00D9FF'),
  cyanLt:  chalk.hex('#7CE0FF'),
  green:   chalk.hex('#00FF9F'),
  greenLt: chalk.hex('#7CFFCC'),
  yellow:  chalk.hex('#FFD93D'),
  yellowLt:chalk.hex('#FFE98A'),
  orange:  chalk.hex('#FF9F45'),
  purple:  chalk.hex('#B084FF'),
  purpleLt:chalk.hex('#D4B8FF'),
  red:     chalk.hex('#FF5C5C'),
  white:   chalk.hex('#F1F5F9'),
  whiteLt: chalk.hex('#FFFFFF'),
  gray:    chalk.hex('#8B95A5'),
  grayLt:  chalk.hex('#B8C1CC'),
  dim:     chalk.hex('#5C6570'),
  bgBlue:  chalk.bgHex('#0F172A').hex('#7CE0FF'),
  bgPink:  chalk.bgHex('#FF6B9D').hex('#0F172A').bold,
}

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
    const { data } = await axios.get(`https://ipapi.co/${ip}/json/`, { timeout: 3000 })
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
      .map(a => ({ iface, ip4: a.address, mac: a.mac, internal: a.internal }))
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

console.log(c.pink('\n  ╭─────────────────────────────────╮'))
console.log(c.pink('  │  ') + c.whiteLt('❀  Iniciando API...') + c.pink('                │'))
console.log(c.pink('  ╰─────────────────────────────────╯\n'))

console.log(c.cyan('  ╭─────────────────────────────────╮'))
console.log(c.cyan('  │  ') + c.whiteLt('        NEXUS REST API') + c.cyan('          │'))
console.log(c.cyan('  ╰─────────────────────────────────╯\n'))

console.log(c.pinkLt(`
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
 ⡴⠋     ⠙⠓⠤⠄⣀⡀ ⢸⣷⣦⡤⠤⠖⠒⠒⠢⢤⡀             
⢸⠃     ⢀⢆⡀ ⠂⠒⠒⠒⠻⠦⣄⡀ ⠀⠢⠤⠤⢄⡹⣦⣀           
⡚      ⡸⠋     ⢀   ⠈⠳⡄     ⠈⠉⠳⣤⡀        
⢹     ⢠⠇      ⠻⠇    ⠙⡄       ⣾⣵⣄       
 ⣇    ⢸⡀             ⡇       ⠈ ⣿       
 ⠻⡄    ⢇            ⣠⣇         ⡿       
  ⣷    ⠈⡦⣀       ⣀⠠⠖⠋⠈⠳⣄      ⢠⡟       
  ⠹⡄    ⢸⠈⠉⠒⠒⠒⠊⠉⠁      ⠈⠳⣆⡀ ⢀⡴⠟        
   ⢥    ⢸⡆               ⠐⡿⠛⠉          
   ⢸⡄   ⢸⣧             ⢀  ⣧            
   ⠈⣷    ⡹⣿⡴⠋          ⠘  ⠛⢧⡀          
    ⣿⠄   ⣿⠋                 ⠱⣄         
    ⠭⠄  ⡰⠁                   ⠈⠻⡄       
    ⠸⡆ ⢰⠁                ⠠     ⠈⠻⡄       
     ⢻⣄⡎                         ⠢⡱⡄  ⠄
     ⠈⡿                        ⣀  ⠁⠙⡄  
     ⢸⠁         ⢀             ⢠⠃    ⠹⡄ 
    ⢀⡇           ⠑⢦⡀         ⢠⠏      ⠹ 
    ⢸              ⠈⠢⡀       ⡞        ⢳
    ⢸                ⠈⠢⡀ ⢹⡀ ⢀⡇        ⢸
    ⢸                  ⠹⡄ ⡇ ⢸        ⡀⢾
    ⠘⡆                  ⠘⡆⣇⣾⠏         ⡇
     ⢳                   ⢹⡏⠉         ⢀⡏
     ⠈⢧                   ⢳⡀        ⢀⡏
\n`))

app.use((req, res, next) => {
  const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || 'unknown'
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
      message: "Daily request limit reached"
    })
  }

  userRequests[ip].count++
  requestCount = database.increment(ip)
  next()
})

app.use((req, res, next) => {
  const start = Date.now()

  res.on('finish', () => {
    const ms = Date.now() - start
    const status = res.statusCode
    const method = req.method
    const path = req.originalUrl
    const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || 'unknown'

    if (!endpointStats[path]) {
      endpointStats[path] = {
        count: 0, errors: 0, ms: 0, status: null,
        method: null, ip: null, timestamp: null
      }
    }

    endpointStats[path].count++
    endpointStats[path].ms = ms
    endpointStats[path].status = status
    endpointStats[path].method = method
    endpointStats[path].ip = ip
    endpointStats[path].timestamp = new Date().toISOString()

    if (status >= 400) endpointStats[path].errors++

    db.endpoints = endpointStats
    saveDB()

    const statusColor =
      status >= 500 ? c.red :
      status >= 400 ? c.yellow :
      status >= 300 ? c.cyanLt :
      status >= 200 ? c.green :
      c.gray

    const methodColor =
      method === 'GET' ? c.cyan :
      method === 'POST' ? c.green :
      method === 'PUT' ? c.yellow :
      method === 'DELETE' ? c.red :
      method === 'PATCH' ? c.orange :
      c.grayLt

    console.log(
      c.dim('  ') +
      methodColor(method.padEnd(6)) +
      c.grayLt(' ' + path) +
      c.dim('  ') +
      statusColor(String(status)) +
      c.dim('  ') +
      c.purpleLt(ms + 'ms')
    )

    // 👇 NUEVO: notificar a Telegram
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http'
    const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`
    const fullUrl = `${proto}://${host}${req.originalUrl}`

    notifyRequest({
      method,
      path,
      url: fullUrl,
      ip,
      status,
      ms
    })
  })

  next()
})

app.use((req, res, next) => {
  const originalJson = res.json
  res.json = function (data) {
    if (data && typeof data === 'object') {
      return originalJson.call(this, {
        status: data.status,
        creator: settings.apiSettings.creator || "xd",
        ...data
      })
    }
    return originalJson.call(this, data)
  }
  next()
})

let totalRoutes = 0
let totalEndpoints = 0
const apiFolder = path.join(__dirname, './src/api')

for (const folder of fs.readdirSync(apiFolder)) {
  const folderPath = path.join(apiFolder, folder)
  if (fs.statSync(folderPath).isDirectory()) {
    for (const file of fs.readdirSync(folderPath)) {
      if (path.extname(file) === '.js') {
        const mod = await import(pathToFileURL(path.join(folderPath, file)).href)
        mod.default(app)
        totalRoutes++
        totalEndpoints++
        console.log(
          c.pinkLt('  │ ') +
          c.cyanLt('❀ ') +
          c.yellowLt('Loaded Route') +
          c.dim('  →  ') +
          c.greenLt(file)
        )
      }
    }
  }
}


console.log(
  c.bgPink('  ✓ Load Complete  ') +
  c.dim('  ') +
  c.cyan(totalRoutes) + c.grayLt(' routers') +
  c.dim('  ·  ') +
  c.cyan(totalEndpoints) + c.grayLt(' endpoints')
)

const h = c.pink('  ╭──────────────────────────────────────╮')
const t = c.pink('  ╰──────────────────────────────────────╯')
const v = c.pink('  │ ')

console.log('\n' + h)
console.log(v + c.pinkLt('🍜 ') + c.whiteLt.bold('API STATUS') + c.pink('                          │'))
console.log(v + c.grayLt('Routers     ') + c.dim(': ') + c.cyan(totalRoutes) + c.pink('                      │'))
console.log(v + c.grayLt('Endpoints   ') + c.dim(': ') + c.cyan(Object.keys(endpointStats).length || totalEndpoints) + c.pink('                      │'))
console.log(v + c.grayLt('Users       ') + c.dim(': ') + c.green(auth.getUsersSummary().total) + c.pink('                      │'))
console.log(v + c.grayLt('Unique IPs  ') + c.dim(': ') + c.yellow(database.getUniqueIps()) + c.pink('                      │'))
console.log(v + c.grayLt('Requests    ') + c.dim(': ') + c.orange(database.requests) + c.pink('                      │'))
console.log(v + c.grayLt('Telegram    ') + c.dim(': ') + (isTelegramEnabled() ? c.green('ON') : c.red('OFF')) + c.pink('                    │'))
console.log(v + c.grayLt('Link        ') + c.dim(': ') + c.cyanLt(`http://localhost:${PORT}`) + c.pink('              │'))
console.log(t + '\n')

app.get('/status-page', async (req, res) => {
  const start = Date.now()
  const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || 'unknown'

  const uptimeSeconds = Math.floor((Date.now() - apiStartTime) / 1000)
  const uptimeFormatted = formatUptime(uptimeSeconds)

  let geo = {}
  try { geo = (await axios.get(`https://ipapi.co/${ip}/json/`)).data } catch { geo = { error: true } }

  const sys = getSystemInfo()

  res.json({
    creator: settings.apiSettings.creator,
    uptime: uptimeFormatted,
    requests: database.requests,
    unique_ips: database.getUniqueIps(),
    my_requests: database.getIpCount(ip),
    routes_loaded: totalRoutes,
    daily_limit: settings.apiSettings.limit,
    users: auth.getUsersSummary().total,
    date: new Date().toISOString(),
    latency: Date.now() - start + "ms",
    version: settings.version,
    user: {
      ip: ip,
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
  const userSummary = auth.getUsersSummary()
  const topUsers = auth.getTopUsers(usersLimit)

  const entries = Object.entries(endpointStats)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, limit)

  const top = await Promise.all(entries.map(async ([path, s]) => ({
    date: formatDate(s.timestamp),
    endpoint: path,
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
    users: {
      summary: userSummary,
      top_users: topUsers
    },
    top_endpoints: top
  })
})

app.get('/top-users', async (req, res) => {
  const start = Date.now()
  const limit = Math.min(parseInt(req.query.limit) || 10, 50)
  const orderBy = req.query.order === 'usos' ? 'usos' : 'total'

  const summary = auth.getUsersSummary()
  const topUsers = auth.getTopUsersDetailed(limit, orderBy)

  res.json({
    status: 200,
    total_users: summary.total,
    enabled: summary.enabled,
    disabled: summary.disabled,
    total_requests: summary.total_requests,
    showing: topUsers.length,
    ordered_by: orderBy === 'usos' ? 'usos_hoy' : 'requests_total',
    latency: `${Date.now() - start}ms`,
    top_users: topUsers
  })
})

app.get('/public/favicon.ico', (req, res) => res.status(204))
app.get('/', (req, res) => { res.sendFile(path.join(__dirname, 'public', 'index.html')) })
app.get('/docs', (req, res) => { res.sendFile(path.join(__dirname, 'public', 'dash', 'docs.html')) })
app.get('/status', (req, res) => { res.sendFile(path.join(__dirname, 'public', 'status.html')) })

app.get('/profile', (req, res) => { res.sendFile(path.join(__dirname, 'public', 'auth', 'profile.html')) })
app.get('/auth/login', (req, res) => { res.sendFile(path.join(__dirname, 'public', 'auth', 'login.html')) })
app.get('/auth/register', (req, res) => { res.sendFile(path.join(__dirname, 'public', 'auth', 'register.html')) })

app.use((req, res) => { res.status(404).sendFile(path.join(__dirname, 'public', 'code', '404.html')) })
app.use((err, req, res, next) => {
  console.error(err.stack)
  res.status(500).sendFile(path.join(__dirname, 'public', 'code', '500.html'))
})

app.listen(PORT, () => {
  console.log(
    c.bgPink('  Server running on port ') +
    c.whiteLt.bold(PORT) +
    c.bgPink('  ')
  )
})

export default app