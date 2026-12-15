const axios = require('axios')
const { setTimeout: sleep } = require('node:timers/promises')

const BASE = (process.env.YOTOMP3_BASE_URL || 'https://yotomp3.com').replace(/\/+$/, '')
const UA =
  process.env.YOTOMP3_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
const DELAY_MS = Number(process.env.DELAY_MS || 3000)

// ---------- CACHÉ (TTL 60s) ----------
const CACHE_TTL = 60 * 1000
const cache = new Map()

function cget(k) {
  const e = cache.get(k)
  if (!e) return null
  if (Date.now() > e.exp) { cache.delete(k); return null }
  return e.value
}
function cset(k, v) {
  cache.set(k, { value: v, exp: Date.now() + CACHE_TTL })
  if (cache.size > 500) {
    const oldest = cache.keys().next().value
    cache.delete(oldest)
  }
}

// ---------- HTTP ----------
const http = axios.create({
  timeout: 60000,
  validateStatus: () => true,
  httpAgent: new (require('node:http').Agent)({ keepAlive: true, maxSockets: 64 }),
  httpsAgent: new (require('node:https').Agent)({ keepAlive: true, maxSockets: 64 }),
})

// ---------- SESIÓN (cookies + visit ticket) ----------
function cookieHeader(cookies) {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ')
}

function storeCookies(cookies, res) {
  const lines =
    typeof res.headers['set-cookie'] !== 'undefined'
      ? [].concat(res.headers['set-cookie'])
      : []
  for (const line of lines) {
    const pair = line.split(';')[0]
    const i = pair.indexOf('=')
    if (i > 0) cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim())
  }
}

function extractVisitTicket(html) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0]
    if (!/\bname\s*=\s*["']visit["']/i.test(tag)) continue
    const content = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)
    if (content) return content[1]
  }
  return null
}

async function req(session, method, path, { json, body } = {}) {
  const headers = {
    accept: '*/*',
    origin: session.baseUrl,
    referer: session.baseUrl + '/',
    'user-agent': session.userAgent,
    cookie: cookieHeader(session.cookies),
  }
  if (json !== undefined) headers['content-type'] = 'application/json'

  const r = await http({
    url: session.baseUrl + path,
    method,
    headers,
    data: json !== undefined ? JSON.stringify(json) : body,
  })

  storeCookies(session.cookies, r)

  const text = typeof r.data === 'string' ? r.data : JSON.stringify(r.data)
  let data = null
  try { data = typeof r.data === 'object' ? r.data : JSON.parse(text) } catch {}

  return { status: r.status, text, data }
}

async function openVisit(session) {
  const page = await req(session, 'GET', '/')
  if (page.status !== 200) {
    throw new Error(`GET / -> HTTP ${page.status}: ${page.text.slice(0, 300)}`)
  }
  const ticket = extractVisitTicket(page.text)
  if (!ticket) throw new Error('Estructura cambió: <meta name="visit"> no encontrado')

  const visit = await req(session, 'POST', '/visit', { json: { ticket } })
  if (visit.status !== 204 && visit.status !== 200) {
    throw new Error(`POST /visit -> HTTP ${visit.status}: ${visit.text.slice(0, 300)}`)
  }
}

async function newSession() {
  const s = {
    baseUrl: BASE,
    userAgent: UA,
    cookies: new Map(),
  }
  await openVisit(s)
  return s
}

async function postConverter(session, path, payload) {
  let out = await req(session, 'POST', path, { json: payload })
  if (out.status === 403) {
    await openVisit(session)
    await sleep(DELAY_MS)
    out = await req(session, 'POST', path, { json: payload })
  }
  if (out.status < 200 || out.status >= 300) {
    throw new Error(`${path} -> HTTP ${out.status}: ${out.text.slice(0, 500)}`)
  }
  return out
}

async function convertOne(youtubeUrl) {
  const session = await newSession()
  const payload = { youtube_input: youtubeUrl }

  await postConverter(session, '/download', payload)
  await sleep(DELAY_MS)

  const { data } = await postConverter(session, '/convert', payload)
  if (!data || data.status !== 'conversion_completed' || !data.filename) {
    throw new Error(`/convert no completado: ${JSON.stringify(data)}`)
  }

  return `${session.baseUrl}/download-file/${data.filename}`
}

// ---------- ENDPOINT ----------
module.exports = function (app) {
  app.get('/dl/ytmp3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url=',
        })
      }

      const videoId = (() => {
        try {
          const u = new URL(url)
          return u.hostname === 'youtu.be'
            ? u.pathname.slice(1)
            : u.searchParams.get('v') || u.pathname.split('/').pop()
        } catch {
          return null
        }
      })()

      if (!videoId || !/^[\w-]{11}$/.test(videoId)) {
        return res.status(400).json({
          status: false,
          message: 'URL de YouTube inválida',
        })
      }

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`

      // Caché de respuesta final
      const ck = `res:${youtubeUrl}`
      const cached = cget(ck)
      if (cached) return res.json(cached)

      const dl = await convertOne(youtubeUrl)

      const payload = {
        status: true,
        data: {
          duration: 0,
          quality: '192kbps',
          format: 'audio',
          dl,
        },
      }

      cset(ck, payload)
      return res.json(payload)
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'yotomp3 falló',
      })
    }
  })
}