/*
┏━━━━━━━━━━┓
y2meta.rest
┗━━━━━━━━━━┛
Base: https://y2meta.rest/
*/
"use strict";

const https = require('https')
const http = require('http')
const zlib = require('zlib')
const crypto = require('crypto')
const vm = require('vm')

const CONFIG = {
  embedUrl: 'https://embed.dlsrv.online',
  checkUrl: 'https://check.dlsrv.online',
  apiKey: '30bb427100',
  oembedUrl: 'https://www.youtube.com/oembed',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36',
}

const EMBED_SEC_CH = '"Chromium";v="152", "Not?A_Brand";v="24", "Brave";v="152"'

// ─── Helper HTTP (http/https, gzip/deflate, json) ───
function request(method, url, { headers = {}, json } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url)
    const mod = u.protocol === 'https:' ? https : http
    const h = { 'User-Agent': CONFIG.userAgent, Accept: '*/*', ...headers }
    let bodyBuf = null
    if (json !== undefined) {
      bodyBuf = Buffer.from(typeof json === 'string' ? json : JSON.stringify(json))
      h['Content-Type'] = h['Content-Type'] || 'application/json'
      h['Content-Length'] = bodyBuf.length
    }
    const req = mod.request(u, { method, headers: h }, (res) => {
      const chunks = []
      let stream = res
      const enc = (res.headers['content-encoding'] || '').toLowerCase()
      if (enc === 'gzip') stream = res.pipe(zlib.createGunzip())
      else if (enc === 'deflate') stream = res.pipe(zlib.createInflate())
      stream.on('data', (c) => chunks.push(c))
      stream.on('end', () => resolve({ status: res.statusCode, headers: res.headers, buffer: Buffer.concat(chunks) }))
      stream.on('error', reject)
    })
    req.on('error', reject)
    if (bodyBuf) req.write(bodyBuf)
    req.end()
  })
}

async function requestJSON(method, url, opts = {}) {
  const r = await request(method, url, opts)
  let data = null
  try { data = JSON.parse(r.buffer.toString('utf8')) } catch (_) { data = r.buffer.toString('utf8') }
  r.data = data
  return r
}

// ─── Cap.js proof-of-work ───
function fnv1a(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0
  }
  return h >>> 0
}

function prng(seed, length) {
  let state = fnv1a(seed)
  const next = () => {
    state ^= (state << 13) >>> 0
    state = state >>> 0
    state ^= state >>> 17
    state = state >>> 0
    state ^= (state << 5) >>> 0
    state = state >>> 0
    return state
  }
  let result = ''
  while (result.length < length) {
    result += next().toString(16).padStart(8, '0')
  }
  return result.slice(0, length)
}

function solvePow(salt, target, maxAttempts = 400000000) {
  const targetBits = target.length * 4
  const fullBytes = (targetBits / 8) | 0
  const remainingBits = targetBits % 8
  const padded = target.length % 2 === 0 ? target : target + '0'
  const targetBytes = Buffer.from(padded, 'hex')
  const mask = remainingBits > 0 ? (0xff << (8 - remainingBits)) & 0xff : 0
  let nonce = 0
  while (nonce <= maxAttempts) {
    const digest = crypto.createHash('sha256').update(salt + String(nonce)).digest()
    const okFull = targetBytes.slice(0, fullBytes).equals(digest.slice(0, fullBytes))
    if (okFull) {
      if (remainingBits === 0 || (digest[fullBytes] & mask) === (targetBytes[fullBytes] & mask)) {
        return nonce
      }
    }
    nonce++
  }
  throw new Error(`No se pudo resolver el PoW para target ${target}`)
}

function solveAll(challengeResponse) {
  const { c, s, d } = challengeResponse.challenge
  const token = challengeResponse.token
  const solutions = []
  for (let i = 1; i <= c; i++) {
    const salt = prng(`${token}${i}`, s)
    const target = prng(`${token}${i}d`, d)
    solutions.push(solvePow(salt, target))
  }
  return solutions
}

function inflateRaw(b64) {
  return zlib.inflateRawSync(Buffer.from(b64, 'base64')).toString('utf8')
}

function solveInstrumentation(instrumentationB64) {
  const script = inflateRaw(instrumentationB64)

  const re = /var ([\w]+)=\d+;var ([\w]+)=\d+;var ([\w]+)=\d+;var ([\w]+)=\d+;/
  const m = re.exec(script)
  if (!m) throw new Error('No se encontro la seccion de instrumentation')

  const start = m.index
  const closeIdx = script.indexOf('})();', start)
  if (closeIdx === -1) throw new Error('No se encontro el cierre de instrumentation')

  const seg = script.slice(start, closeIdx + '})();'.length)
  const body = seg.slice(0, seg.length - '})();'.length)

  const makeEl = () => ({
    style: {},
    innerText: null,
    children: [],
    parentNode: null,
    appendChild(c) { this.children.push(c); c.parentNode = this },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1) },
    get lastElementChild() { return this.children.length ? this.children[this.children.length - 1] : null },
  })
  const document_ = { createElement: () => makeEl(), body: makeEl() }
  const navigator_ = { userAgent: 'M' }

  const wrapped = `(function(){ return (function(){ ${body} })(); })()`
  let state
  try {
    state = vm.runInNewContext(wrapped, { document: document_, navigator: navigator_, Math, parseInt, Error })
  } catch (e) {
    throw new Error(`Fallo el eval de instrumentation: ${String(e)}`)
  }

  const nonceMatch = /nonce:\s*"([0-9a-f]+)"/.exec(script)
  return { i: nonceMatch ? nonceMatch[1] : null, state }
}

async function fetchChallenge() {
  const r = await requestJSON('POST', `${CONFIG.checkUrl}/${CONFIG.apiKey}/challenge`, {
    headers: { 'Accept-Language': 'en-US,en;q=0.9', 'Content-Length': '0' },
  })
  if (![200, 202].includes(r.status)) throw new Error(`Challenge fallo: ${r.status}`)
  return r.data
}

async function redeem(token, solutions, instr) {
  const r = await requestJSON('POST', `${CONFIG.checkUrl}/${CONFIG.apiKey}/redeem`, {
    headers: { Origin: CONFIG.embedUrl, Referer: `${CONFIG.embedUrl}/` },
    json: { token, solutions, instr },
  })
  if (r.status !== 200 || !r.data?.success) {
    throw new Error(`Redeem fallo: ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`)
  }
  return r.data.token
}

async function solveCap() {
  const challenge = await fetchChallenge()
  const solutions = solveAll(challenge)
  let instr
  if (challenge.instrumentation) {
    const sig = solveInstrumentation(challenge.instrumentation)
    instr = { i: sig.i, state: sig.state, ts: Date.now() }
  }
  return redeem(challenge.token, solutions, instr)
}

function embedHeaders(extra = {}) {
  return {
    Accept: '*/*',
    'Accept-Encoding': 'gzip, deflate',
    'Accept-Language': 'en-US,en;q=0.9',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    Origin: CONFIG.embedUrl,
    Referer: `${CONFIG.embedUrl}/v1/full`,
    'Sec-CH-UA': EMBED_SEC_CH,
    'Sec-CH-UA-Mobile': '?0',
    'Sec-CH-UA-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-GPC': '1',
    ...extra,
  }
}

async function verify(capToken) {
  const r = await requestJSON('POST', `${CONFIG.embedUrl}/api/verify`, {
    headers: embedHeaders(),
    json: { capToken },
  })
  if (r.status !== 200 || !r.data?.token) throw new Error(`Verify fallo: ${r.status}`)
  return r.data.token
}

async function touch(sessionToken, videoId) {
  const r = await requestJSON('POST', `${CONFIG.embedUrl}/api/session/touch`, {
    headers: embedHeaders({ Authorization: `Bearer ${sessionToken}` }),
    json: { videoId },
  })
  if (r.status !== 200) throw new Error(`Touch fallo: ${r.status}`)
}

async function downloadUrl(sessionToken, videoId, format, quality) {
  const r = await requestJSON('POST', `${CONFIG.embedUrl}/api/download/${format}`, {
    headers: embedHeaders({ Authorization: `Bearer ${sessionToken}` }),
    json: { videoId, format, quality },
  })
  if (r.status !== 200) {
    if (r.status === 401) throw new Error('Sesion invalida (401)')
    throw new Error(`Download ${format} fallo: ${r.status}`)
  }
  if (r.data.error) throw new Error(r.data.error)
  if (!r.data.url) throw new Error('No hay URL de descarga en la respuesta')
  return r.data
}

async function getMetadata(videoId) {
  try {
    const url = `${CONFIG.oembedUrl}?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
    const r = await requestJSON('GET', url)
    if (r.status === 200 && r.data?.title) {
      return {
        id: videoId,
        title: r.data.title,
        author: r.data.author_name,
        author_url: r.data.author_url,
        thumbnail: r.data.thumbnail_url,
        provider: r.data.provider_name,
      }
    }
  } catch (_) {}
  return {
    id: videoId,
    title: null,
    author: null,
    author_url: null,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    provider: 'YouTube',
  }
}

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/

function extractVideoId(input) {
  const s = input.trim()
  if (YT_ID_RE.test(s)) return s
  try {
    const u = new URL(s.includes('://') ? s : `https://${s}`)
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, '')
    if (/youtube\.com$/.test(host) || host === 'youtu.be') {
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v')
        if (v && YT_ID_RE.test(v)) return v
      } else {
        const p = u.pathname.split('/').filter(Boolean)
        if (/^(watch|embed|shorts|v|live)$/.test(p[0] || '') && p[1]) {
          if (YT_ID_RE.test(p[1])) return p[1]
        } else if (p[0] && YT_ID_RE.test(p[0])) {
          return p[0]
        }
        if (host === 'youtu.be' && p[0] && YT_ID_RE.test(p[0])) return p[0]
      }
    }
  } catch (_) {}
  throw new Error(`No se pudo extraer un ID valido de YouTube de: ${input}`)
}

async function ytdl(url, format, quality) {
  const videoId = extractVideoId(url)
  const metadata = await getMetadata(videoId)

  const defaults = { mp3: '128', mp4: '720' }
  const finalQuality = quality || defaults[format]

  const capToken = await solveCap()
  const sessionToken = await verify(capToken)
  await touch(sessionToken, videoId)
  const dl = await downloadUrl(sessionToken, videoId, format, finalQuality)

  return {
    ...metadata,
    format,
    quality: finalQuality,
    duration: dl.duration || null,
    filename: dl.filename || null,
    download_url: dl.url
  }
}

module.exports = function (app) {

  // GET /download/y2meta?url=...&format=mp3|mp4&quality=128
  app.get('/download/y2meta', async (req, res) => {
    try {
      const { url, format = 'mp3', quality } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!['mp3', 'mp4'].includes(format)) return res.json({ status: false, message: '🍡 format debe ser mp3 o mp4' })

      const data = await ytdl(url, format, quality)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /download/y2meta/info?url=...  (solo metadata, sin resolver PoW ni descarga)
  app.get('/download/y2meta/info', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const videoId = extractVideoId(url)
      const metadata = await getMetadata(videoId)

      res.json({ status: true, data: metadata })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
