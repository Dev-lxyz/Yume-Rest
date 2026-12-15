// src/api/download/orbitx-mp4.js
const axios = require('axios')
const fs = require('node:fs')
const path = require('node:path')

const API_BASE = 'https://api.orbitxspace.com'
const API_KEY = 'Shadow'

const http = axios.create({
  timeout: 120000,
  validateStatus: () => true,
  maxContentLength: 1024 * 1024 * 1024,
  maxBodyLength: 1024 * 1024 * 1024,
  httpAgent: new (require('node:http').Agent)({ keepAlive: true, maxSockets: 32 }),
  httpsAgent: new (require('node:https').Agent)({ keepAlive: true, maxSockets: 32 }),
})

// Caché de opciones (no cobra) por url
const TTL = 60000
const cache = new Map()
const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + TTL }); if (cache.size > 500) cache.delete(cache.keys().next().value) }

function parseUrl(url) {
  try {
    const u = new URL(url)
    return u.hostname === 'youtu.be'
      ? u.pathname.slice(1)
      : u.searchParams.get('v') || u.pathname.split('/').pop()
  } catch { return null }
}

async function getOptions(url) {
  const ck = `opt:${url}`
  const c = cget(ck); if (c) return c

  const r = await http.post(`${API_BASE}/youtube-mp4`, { url }, {
    headers: { apikey: API_KEY, 'Content-Type': 'application/json' },
  })
  if (r.status < 200 || r.status >= 300) throw new Error(`PASO1 HTTP ${r.status}`)

  const d = r.data || {}
  let disponibles =
    d.result?.qualities ||
    d.result?.quality_list ||
    d.result?.formats?.map(f => f.quality) ||
    d.qualities || []
  if (typeof disponibles === 'string') disponibles = [disponibles]
  if (!disponibles.length) disponibles = ['144', '240', '360', '720', '1080', '1440', '4K']

  const out = {
    raw: d,
    title: d.result?.title || null,
    thumbnail: d.result?.thumbnail || null,
    qualities: disponibles.map(q => String(q).replace('p', '')),
  }
  cset(ck, out)
  return out
}

async function resolveVideo(url, quality) {
  const r = await http.post(`${API_BASE}/youtube-mp4/resolve`, {
    url,
    type: 'video',
    quality: String(quality).replace('p', ''),
  }, { headers: { apikey: API_KEY, 'Content-Type': 'application/json' } })

  if (r.status < 200 || r.status >= 300) throw new Error(`Resolve HTTP ${r.status}`)
  const data = r.data || {}
  if (!data.status) throw new Error(data.message || 'Resolve falló')

  const res = data.result || {}
  const mediaObj = res.media || {}
  let media = typeof mediaObj === 'string'
    ? mediaObj
    : mediaObj.dl_download || mediaObj.dl_inline || res.dl_download || res.dl_inline
  if (!media) throw new Error('Resolve no devolvió media')
  if (media.startsWith('/')) media = API_BASE + media

  return {
    media,
    title: res.title || null,
    raw: data,
  }
}

module.exports = function (app) {
  app.get('/dl/ytmp4', async (req, res) => {
    try {
      const { url, quality = '360' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const id = parseUrl(url)
      if (!id || !/^[\w-]{11}$/.test(id)) {
        return res.status(400).json({ status: false, message: 'URL inválida' })
      }

      const ytUrl = `https://www.youtube.com/watch?v=${id}`
      const q = String(quality).replace('p', '')

      // Paso 1: opciones (no cobra)
      const opt = await getOptions(ytUrl)
      if (!opt.qualities.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad ${q}p no disponible`,
          available: opt.qualities,
        })
      }

      // Paso 2: resolve (cobra 1)
      const r = await resolveVideo(ytUrl, q)

      return res.json({
        status: true,
        data: {
          server: 'orbitx',
          title: r.title || opt.title || null,
          thumbnail: opt.thumbnail || null,
          quality: q,
          format: 'mp4',
          available: opt.qualities,
          dl: r.media,
        },
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message || 'orbitx falló' })
    }
  })
}