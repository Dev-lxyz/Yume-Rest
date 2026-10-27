const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const axios = require('axios')
const chalk = require('chalk')

const settingsPath = path.join(process.cwd(), 'src', 'settings.json')
const endpointsPath = path.join(process.cwd(), 'src', 'endpoints.json')
const usersPath = path.join(__dirname, 'users.json')

if (!fs.existsSync(usersPath)) {
  fs.writeFileSync(usersPath, JSON.stringify([], null, 2))
  console.log(chalk.green('✅ database/users.json creado automáticamente'))
}

// ** ** *** *** ** ** *** *** ***
// CONSTANTES
// ** ** *** *** ** ** *** *** ***
const MAX_ALLOWED_IPS = 4

// ** ** *** *** ** ** *** *** ***
// HELPERS BASE
// ** ** *** *** ** ** *** *** ***
function loadSettings() {
  try { return JSON.parse(fs.readFileSync(settingsPath, 'utf8')) } catch { return null }
}

function loadUsers() {
  try {
    const data = JSON.parse(fs.readFileSync(usersPath, 'utf8'))
    return Array.isArray(data) ? data : []
  } catch { return [] }
}

function saveUsers(users) {
  try { fs.writeFileSync(usersPath, JSON.stringify(users, null, 2)) }
  catch (err) { console.error(chalk.red('Error guardando users.json:'), err.message) }
}

function getClientIp(req) {
  return (
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    req.ip ||
    'unknown'
  )
}

function normalizeIp(ip) {
  return String(ip || '').replace(/^::ffff:/, '').trim()
}

// ** ** *** *** ** ** *** *** ***
// CACHE DE ENDPOINTS CONOCIDOS
// Solo pedir key si la ruta existe en endpoints.json
// ** ** *** *** ** ** *** *** ***
let _endpointPathsCache = null
let _endpointPathsCacheTime = 0
const ENDPOINT_CACHE_TTL = 5000 // 5s

function loadKnownEndpointPaths() {
  const now = Date.now()
  if (_endpointPathsCache && (now - _endpointPathsCacheTime) < ENDPOINT_CACHE_TTL) {
    return _endpointPathsCache
  }

  const paths = new Set()
  const paramPaths = [] // paths con :param

  try {
    const data = JSON.parse(fs.readFileSync(endpointsPath, 'utf8'))
    data.categories?.forEach(cat => {
      cat.items?.forEach(ep => {
        if (!ep.path) return
        const cleanPath = ep.path.split('?')[0]
        if (cleanPath.includes(':')) {
          // Convertir a regex
          const regex = new RegExp(
            '^' + cleanPath.replace(/:[^/]+/g, '[^/]+').replace(/\//g, '\\/') + '$'
          )
          paramPaths.push(regex)
        } else {
          paths.add(cleanPath)
        }
      })
    })
  } catch {
    // endpoints.json no existe o está mal → no bloquear nada
  }

  _endpointPathsCache = { paths, paramPaths }
  _endpointPathsCacheTime = now
  return _endpointPathsCache
}

function isKnownEndpoint(pathname) {
  if (!pathname) return false
  const { paths, paramPaths } = loadKnownEndpointPaths()
  if (paths.has(pathname)) return true
  for (const regex of paramPaths) {
    if (regex.test(pathname)) return true
  }
  return false
}

// Invalidar caché (para cuando admin modifica endpoints.json)
function invalidateEndpointsCache() {
  _endpointPathsCache = null
  _endpointPathsCacheTime = 0
}

// ** ** *** *** ** ** *** *** ***
// GEO CACHE
// ** ** *** *** ** ** *** *** ***
const geoCache = new Map()

async function lookupGeo(ip) {
  if (!ip || ip === 'unknown' || ip.startsWith('127.') || ip === '::1') {
    return { country: 'Local', country_code: 'XX', region: 'Local', city: 'Local', timezone: 'UTC', isp: 'Local', latitude: null, longitude: null }
  }
  if (geoCache.has(ip)) return geoCache.get(ip)
  try {
    const { data } = await axios.get(`https://ipapi.co/${ip}/json/`, { timeout: 4000 })
    const geo = {
      country: data.country_name || 'Unknown',
      country_code: data.country_code || 'XX',
      region: data.region || 'Unknown',
      city: data.city || 'Unknown',
      timezone: data.timezone || 'Unknown',
      isp: data.org || 'Unknown',
      latitude: data.latitude || null,
      longitude: data.longitude || null
    }
    geoCache.set(ip, geo)
    return geo
  } catch {
    const geo = { country: 'Unknown', country_code: 'XX', region: 'Unknown', city: 'Unknown', timezone: 'Unknown', isp: 'Unknown', latitude: null, longitude: null }
    geoCache.set(ip, geo)
    return geo
  }
}

// ** ** *** *** ** ** *** *** ***
// RATE LIMIT
// ** ** *** *** ** ** *** *** ***
const rateLimitMap = new Map()

function parseRateLimit(rateLimitString) {
  if (!rateLimitString || rateLimitString === 'unlimited') {
    return { maxRequests: Infinity, windowMs: 0 }
  }
  const match = rateLimitString.match(/^(\d+)\/(minute|hour|day)$/)
  if (!match) return { maxRequests: 1000, windowMs: 24 * 60 * 60 * 1000 }
  const [, maxRequests, unit] = match
  let windowMs
  switch (unit) {
    case 'minute': windowMs = 60 * 1000; break
    case 'hour':   windowMs = 60 * 60 * 1000; break
    case 'day':    windowMs = 24 * 60 * 60 * 1000; break
    default:       windowMs = 24 * 60 * 60 * 1000
  }
  return { maxRequests: parseInt(maxRequests), windowMs }
}

function checkRateLimit(user, userIp) {
  if (!user) return false
  const users = loadUsers()
  const index = users.findIndex(u => u.apikey === user.apikey)
  if (index === -1) return false

  const rateLimit = users[index].rateLimit || '1000/day'
  if (!users[index].stats) {
    users[index].stats = { limit: rateLimit, usos: 0, total: 0, solicitudes: '0/0', lastIp: null, lastActive: null }
  }

  const now = Date.now()
  const nowIso = new Date().toISOString()

  if (rateLimit === 'unlimited') {
    users[index].stats.limit = 'unlimited'
    users[index].stats.total = (users[index].stats.total || 0) + 1
    users[index].stats.usos = users[index].stats.total
    users[index].stats.solicitudes = 'unlimited'
    users[index].stats.lastIp = userIp
    users[index].stats.lastActive = nowIso
    saveUsers(users)
    return true
  }

  const { maxRequests, windowMs } = parseRateLimit(rateLimit)
  const windowIndex = Math.floor(now / windowMs)
  const mapKey = `${user.apikey}_${userIp}_${windowIndex}`

  if (!rateLimitMap.has(mapKey)) {
    rateLimitMap.set(mapKey, { count: 0, resetTime: (windowIndex + 1) * windowMs })
  }
  const limitData = rateLimitMap.get(mapKey)
  if (limitData.count >= maxRequests) return false

  limitData.count++
  users[index].stats.limit = maxRequests
  users[index].stats.usos = limitData.count
  users[index].stats.total = (users[index].stats.total || 0) + 1
  users[index].stats.solicitudes = `${limitData.count}/${maxRequests}`
  users[index].stats.lastIp = userIp
  users[index].stats.lastActive = nowIso
  saveUsers(users)
  return true
}

// ** ** *** *** ** ** *** *** ***
// API KEYS
// ** ** *** *** ** ** *** *** ***
function generateApiKey() {
  return 'YUME_' + crypto.randomBytes(8).toString('hex')
}

function validateCustomKey(key) {
  if (!key || typeof key !== 'string') return 'key required'
  const k = key.trim()
  if (k.length < 8 || k.length > 64) return 'key must be 8-64 characters'
  if (!/^[A-Za-z0-9_\-]+$/.test(k)) return 'key can only contain letters, numbers, _ and -'
  return null
}

function getUserByApiKey(key) {
  if (!key) return null
  return loadUsers().find(user => user.apikey === key)
}

function getUserByUsername(username) {
  if (!username) return null
  return loadUsers().find(u => u.username?.toLowerCase() === username.toLowerCase())
}

function setCustomApiKey(username, newKey) {
  const err = validateCustomKey(newKey)
  if (err) return { ok: false, error: err }

  const key = newKey.trim()
  const users = loadUsers()
  const index = users.findIndex(u => u.username?.toLowerCase() === username.toLowerCase())
  if (index === -1) return { ok: false, error: 'user not found' }

  const taken = users.find((u, i) => i !== index && u.apikey === key)
  if (taken) return { ok: false, error: 'key already in use by another user' }

  users[index].apikey = key
  users[index].updatedAt = new Date().toISOString()
  saveUsers(users)
  return { ok: true, apikey: key }
}

// ** ** *** *** ** ** *** *** ***
// IP WHITELIST
// ** ** *** *** ** ** *** *** ***
function isValidIp(ip) {
  if (!ip) return false
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
    return ip.split('.').every(n => parseInt(n) >= 0 && parseInt(n) <= 255)
  }
  if (/^[0-9a-fA-F:]+$/.test(ip) && ip.includes(':')) return true
  return false
}

function setAllowedIps(username, ips) {
  const users = loadUsers()
  const index = users.findIndex(u => u.username?.toLowerCase() === username.toLowerCase())
  if (index === -1) return { ok: false, error: 'user not found' }

  let list = Array.isArray(ips) ? ips : []
  list = list.map(ip => normalizeIp(ip)).filter(Boolean)

  const deduped = [...new Set(list)]

  if (deduped.length > MAX_ALLOWED_IPS) {
    return { ok: false, error: `maximum ${MAX_ALLOWED_IPS} IPs allowed` }
  }

  for (const ip of deduped) {
    if (!isValidIp(ip)) return { ok: false, error: `invalid IP: ${ip}` }
  }

  users[index].allowedIps = deduped
  users[index].updatedAt = new Date().toISOString()
  saveUsers(users)
  return { ok: true, allowedIps: deduped }
}

function addAllowedIp(username, ip) {
  const user = getUserByUsername(username)
  if (!user) return { ok: false, error: 'user not found' }
  const current = Array.isArray(user.allowedIps) ? user.allowedIps : []
  return setAllowedIps(username, [...current, ip])
}

function removeAllowedIp(username, ip) {
  const user = getUserByUsername(username)
  if (!user) return { ok: false, error: 'user not found' }
  const current = Array.isArray(user.allowedIps) ? user.allowedIps : []
  const target = normalizeIp(ip)
  return setAllowedIps(username, current.filter(x => x !== target))
}

function isIpAllowed(user, ip) {
  if (!user) return false
  const list = Array.isArray(user.allowedIps) ? user.allowedIps : []
  if (list.length === 0) return true
  return list.includes(normalizeIp(ip))
}

// ** ** *** *** ** ** *** *** ***
// MIDDLEWARE DE AUTENTICACIÓN
// ** ** *** *** ** ** *** *** ***
const PUBLIC_ROUTES = [
  '/', '/docs', '/status', '/status-page', '/top-endpoints',
  '/top-users',
  '/auth/login', '/auth/register', '/auth/logout',
  '/api/auth/register', '/api/auth/login',
  '/profile', '/public/favicon.ico', '/files', '/src'
]

function isPublicRoute(req) {
  return PUBLIC_ROUTES.some(route =>
    req.path === route || req.path.startsWith(route + '/')
  )
}

function validateApiKey(req, res, next) {
  const key = req.query.key || req.headers['x-api-key']

  if (!key) {
    return res.status(401).json({
      status: 401,
      error: 'API key required',
      message: 'Provide ?key= or x-api-key header'
    })
  }

  const user = getUserByApiKey(key)

  if (!user) {
    return res.status(403).json({
      status: 403,
      error: 'Invalid API key',
      message: 'API key not found'
    })
  }

  if (user.enabled === false) {
    return res.status(403).json({
      status: 403,
      error: 'API key disabled',
      message: 'This API key is disabled'
    })
  }

  const userIp = getClientIp(req)

  if (!isIpAllowed(user, userIp)) {
    return res.status(403).json({
      status: 403,
      error: 'IP not allowed',
      message: `This API key is restricted to ${user.allowedIps.length} IP(s)`,
      your_ip: userIp,
      allowed_ips: user.allowedIps
    })
  }

  if (!checkRateLimit(user, userIp)) {
    return res.status(429).json({
      status: 429,
      error: 'Rate limit exceeded',
      message: `Limit: ${user.rateLimit || '1000/day'}`
    })
  }

  req.user = getUserByApiKey(key)
  req.apiIp = userIp
  next()
}

/**
 * Middleware de apikey
 *
 * LÓGICA:
 * 1. Si `force=true` → SIEMPRE valida (para endpoints sensibles)
 * 2. Si `requireApikey=false` → pasa todo
 * 3. Si es ruta pública → pasa
 * 4. Si es /admin o /api/auth/* → pasa (tienen su propia auth interna)
 * 5. Si la ruta NO existe en endpoints.json → pasa (irá al 404)
 * 6. Si la ruta existe como endpoint → valida key
 */
function createApiKeyMiddleware(options = {}) {
  const { force = false } = options

  return (req, res, next) => {
    // Ya autenticado (auth global previa o force interno)
    if (req.user) return next()

    // Modo forzado
    if (force) {
      return validateApiKey(req, res, next)
    }

    // Settings
    const settings = loadSettings()
    if (!settings || !settings.apiSettings) return next()
    if (settings.apiSettings.requireApikey === false) return next()

    // Rutas públicas
    if (isPublicRoute(req)) return next()

    // Admin y auth tienen su propia lógica
    const p = req.path || ''
    if (p === '/admin' || p.startsWith('/admin/')) return next()
    if (p.startsWith('/api/auth/')) return next()

    // 🔑 CLAVE: si la ruta NO es un endpoint conocido → dejar pasar al 404
    if (!isKnownEndpoint(p)) return next()

    // Ruta de endpoint real → validar key
    return validateApiKey(req, res, next)
  }
}

// ** ** *** *** ** ** *** *** ***
// VALIDACIÓN / CRUD
// ** ** *** *** ** ** *** *** ***
function validateRegistration({ username, password, email }) {
  if (!username || username.length < 3 || username.length > 20) return 'username must be 3-20 characters'
  if (!/^[a-zA-Z0-9_]+$/.test(username)) return 'username can only contain letters, numbers and underscores'
  if (!password || password.length < 6) return 'password must be at least 6 characters'
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'invalid email format'
  return null
}

async function createUser({ username, password, email = null, rateLimit = '1000/day', apikey = null, avatar = null, banner = null, enabled = true, registerInfo = {} }) {
  const validationError = validateRegistration({ username, password, email })
  if (validationError) return { ok: false, error: validationError }

  const users = loadUsers()
  if (users.find(u => u.username?.toLowerCase() === username.toLowerCase())) {
    return { ok: false, error: 'username already exists' }
  }
  if (email && users.find(u => u.email?.toLowerCase() === email.toLowerCase())) {
    return { ok: false, error: 'email already exists' }
  }

  const ip = registerInfo.ip || 'unknown'
  const geo = registerInfo.geo || await lookupGeo(ip)
  const nowIso = new Date().toISOString()

  const user = {
    username, password, email,
    apikey: apikey || generateApiKey(),
    rateLimit, avatar, banner, enabled,
    createdAt: nowIso,
    updatedAt: nowIso,
    registerInfo: {
      ip,
      ipForwarded: registerInfo.ipForwarded || ip,
      userAgent: registerInfo.userAgent || 'unknown',
      referer: registerInfo.referer || null,
      language: registerInfo.language || null,
      platform: registerInfo.platform || null,
      country: geo.country,
      country_code: geo.country_code,
      region: geo.region,
      city: geo.city,
      timezone: geo.timezone,
      isp: geo.isp,
      latitude: geo.latitude,
      longitude: geo.longitude,
      registeredAt: nowIso
    },
    stats: { limit: rateLimit, usos: 0, total: 0, solicitudes: '0/0', lastIp: null, lastActive: null },
    loginHistory: [],
    allowedIps: []
  }

  users.push(user)
  saveUsers(users)
  return { ok: true, user }
}

function loginUser(username, password) {
  if (!username || !password) return { ok: false, error: 'username and password required' }
  const users = loadUsers()
  const index = users.findIndex(u => u.username?.toLowerCase() === username.toLowerCase())
  if (index === -1) return { ok: false, error: 'invalid credentials' }
  if (users[index].password !== password) return { ok: false, error: 'invalid credentials' }
  if (users[index].enabled === false) return { ok: false, error: 'account disabled' }
  return { ok: true, user: users[index], index }
}

async function saveLogin(username, ip, userAgent) {
  const users = loadUsers()
  const index = users.findIndex(u => u.username?.toLowerCase() === username.toLowerCase())
  if (index === -1) return false

  if (!Array.isArray(users[index].loginHistory)) users[index].loginHistory = []
  const geo = await lookupGeo(ip)
  const entry = {
    ip,
    userAgent: userAgent || 'unknown',
    country: geo.country,
    country_code: geo.country_code,
    region: geo.region,
    city: geo.city,
    isp: geo.isp,
    date: new Date().toISOString()
  }
  users[index].loginHistory.unshift(entry)
  users[index].loginHistory = users[index].loginHistory.slice(0, 10)
  if (!users[index].stats) users[index].stats = {}
  users[index].stats.lastIp = ip
  users[index].stats.lastActive = entry.date
  saveUsers(users)
  return entry
}

function changePassword(username, newPassword) {
  const users = loadUsers()
  const index = users.findIndex(u => u.username?.toLowerCase() === username.toLowerCase())
  if (index === -1) return false
  users[index].password = newPassword
  users[index].updatedAt = new Date().toISOString()
  saveUsers(users)
  return true
}

function regenerateApiKey(username, newKey) {
  const users = loadUsers()
  const index = users.findIndex(u => u.username?.toLowerCase() === username.toLowerCase())
  if (index === -1) return false
  users[index].apikey = newKey || generateApiKey()
  users[index].updatedAt = new Date().toISOString()
  saveUsers(users)
  return users[index].apikey
}

function updateProfile(username, profileData = {}) {
  const users = loadUsers()
  const index = users.findIndex(u => u.username?.toLowerCase() === username.toLowerCase())
  if (index === -1) return false

  if (profileData.avatar !== undefined) users[index].avatar = profileData.avatar
  if (profileData.banner !== undefined) users[index].banner = profileData.banner
  if (profileData.apikey) users[index].apikey = profileData.apikey
  if (profileData.rateLimit) users[index].rateLimit = profileData.rateLimit
  if (profileData.enabled !== undefined) users[index].enabled = profileData.enabled
  if (profileData.email !== undefined) users[index].email = profileData.email

  users[index].updatedAt = new Date().toISOString()
  saveUsers(users)
  return users[index]
}

function getUserPublic(user) {
  if (!user) return null
  const { password, ...safe } = user
  return safe
}

// ** ** *** *** ** ** *** *** ***
// STATS
// ** ** *** *** ** ** *** *** ***
function getTopUsers(limit = 5) {
  return loadUsers()
    .filter(u => u.stats && (u.stats.total || 0) > 0)
    .sort((a, b) => (b.stats.total || 0) - (a.stats.total || 0))
    .slice(0, limit)
    .map(u => ({
      username: u.username,
      requests: u.stats.total || 0,
      usos: u.stats.usos || 0,
      limit: u.stats.limit,
      solicitudes: u.stats.solicitudes,
      lastIp: u.stats.lastIp,
      lastActive: u.stats.lastActive,
      enabled: u.enabled !== false
    }))
}

function getTopUsersDetailed(limit = 10, orderBy = 'total') {
  const users = loadUsers()
  const field = orderBy === 'usos' ? 'usos' : 'total'

  return users
    .filter(u => u.stats && (u.stats.total || 0) > 0)
    .sort((a, b) => (b.stats[field] || 0) - (a.stats[field] || 0))
    .slice(0, limit)
    .map((u, i) => ({
      rank: i + 1,
      username: u.username,
      email: u.email || null,
      avatar: u.avatar || null,
      enabled: u.enabled !== false,
      rateLimit: u.rateLimit || '1000/day',
      requests: u.stats.total || 0,
      usos: u.stats.usos || 0,
      limit: u.stats.limit || u.rateLimit || 'unlimited',
      solicitudes: u.stats.solicitudes || '0/0',
      lastIp: u.stats.lastIp || null,
      lastActive: u.stats.lastActive || null,
      createdAt: u.createdAt || null,
      country: u.registerInfo?.country || 'Unknown',
      country_code: u.registerInfo?.country_code || 'XX',
      city: u.registerInfo?.city || 'Unknown',
      isp: u.registerInfo?.isp || 'Unknown',
      allowedIps: Array.isArray(u.allowedIps) ? u.allowedIps.length : 0
    }))
}

function getUsersSummary() {
  const users = loadUsers()
  return {
    total: users.length,
    enabled: users.filter(u => u.enabled !== false).length,
    disabled: users.filter(u => u.enabled === false).length,
    total_requests: users.reduce((acc, u) => acc + (u.stats?.total || 0), 0)
  }
}

// ** ** *** *** ** ** *** *** ***
// EXPORTS
// ** ** *** *** ** ** *** *** ***
module.exports = {
  // Middleware
  validateApiKey,
  createApiKeyMiddleware,

  // CRUD
  createUser,
  loginUser,
  saveLogin,
  changePassword,
  regenerateApiKey,
  updateProfile,
  generateApiKey,
  validateRegistration,
  getUserPublic,

  // Custom key
  setCustomApiKey,
  validateCustomKey,

  // IP whitelist
  setAllowedIps,
  addAllowedIp,
  removeAllowedIp,
  isIpAllowed,
  isValidIp,
  normalizeIp,
  MAX_ALLOWED_IPS,

  // Endpoints conocidos (para saber si pedir key o no)
  isKnownEndpoint,
  invalidateEndpointsCache,

  // Getters
  loadUsers,
  saveUsers,
  getUserByApiKey,
  getUserByUsername,
  getClientIp,
  parseRateLimit,
  isPublicRoute,
  lookupGeo,

  // Stats
  getTopUsers,
  getTopUsersDetailed,
  getUsersSummary,

  // Path
  usersPath
}