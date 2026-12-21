/*import axios from 'axios'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import https from 'node:https'

const API_BASE = 'https://api.orbitxspace.com'
const API_KEY = 'Shadow'
const FORMATS = ['MP3', 'M4A', 'WEBM', 'AACC', 'FLAC', 'APUS', 'OGG', 'WAV']
const TMP = path.join(process.cwd(), 'tmp_aud')
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true })

const httpClient = axios.create({
  timeout: 300000,
  validateStatus: () => true,
  maxContentLength: 2 * 1024 * 1024 * 1024,
  maxBodyLength: 2 * 1024 * 1024 * 1024,
  httpAgent: new http.Agent({ keepAlive: true, maxSockets: 32 }),
  httpsAgent: new https.Agent({ keepAlive: true, maxSockets: 32 }),
})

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

function mimeOf(fmt) {
  const f = fmt.toLowerCase()
  if (f === 'mp3') return 'audio/mpeg'
  if (f === 'm4a') return 'audio/mp4'
  if (f === 'ogg') return 'audio/ogg'
  if (f === 'wav') return 'audio/wav'
  if (f === 'flac') return 'audio/flac'
  if (f === 'webm') return 'audio/webm'
  return `audio/${f}`
}

async function getOptions(url) {
  const ck = `opt:${url}`
  const c = cget(ck); if (c) return c

  const r = await httpClient.post(`${API_BASE}/youtube`, { url, type: 'audio' }, {
    headers: { apikey: API_KEY, 'Content-Type': 'application/json' },
  })
  if (r.status < 200 || r.status >= 300) throw new Error(`PASO1 HTTP ${r.status}`)

  const d = r.data || {}
  const out = {
    title: d.result?.title || null,
    thumbnail: d.result?.thumbnail || null,
    formats: FORMATS,
  }
  cset(ck, out)
  return out
}

async function resolveAudio(url, format) {
  const r = await httpClient.post(`${API_BASE}/youtube/resolve`, {
    url, type: 'audio', quality: format.toLowerCase(),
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

  return { media, title: res.title || null }
}

async function downloadFile(url, dest) {
  const r = await httpClient.get(url, {
    responseType: 'stream',
    headers: { apikey: API_KEY, 'User-Agent': 'Mozilla/5.0' },
  })
  if (r.status < 200 || r.status >= 300) throw new Error(`Download HTTP ${r.status}`)
  await new Promise((resolve, reject) => {
    const w = fs.createWriteStream(dest)
    r.data.pipe(w)
    w.on('finish', resolve)
    w.on('error', reject)
    r.data.on('error', reject)
  })
  const size = fs.statSync(dest).size
  if (!size) throw new Error('Archivo vacío')
  return size
}

export default function (app) {

  app.get('/dl/yta', async (req, res) => {
    try {
      const { url, format = 'MP3' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const id = parseUrl(url)
      if (!id || !/^[\w-]{11}$/.test(id)) return res.status(400).json({ status: false, message: 'URL inválida' })

      const ytUrl = `https://www.youtube.com/watch?v=${id}`
      const fmt = String(format).toUpperCase()
      if (!FORMATS.includes(fmt)) {
        return res.status(400).json({ status: false, message: `Formato ${fmt} no disponible`, available: FORMATS })
      }

      const opt = await getOptions(ytUrl)
      const r = await resolveAudio(ytUrl, fmt)

      const filename = `${id}_${fmt.toLowerCase()}_${Date.now()}.${fmt.toLowerCase()}`
      const dest = path.join(TMP, filename)
      const size = await downloadFile(r.media, dest)

      return res.json({
        status: true,
        data: {
          title: r.title || opt.title || null,
          thumbnail: opt.thumbnail || null,
          format: fmt.toLowerCase(),
          mimetype: mimeOf(fmt),
          size,
          file: filename,
          dl: `${req.protocol}://${req.get('host')}/stream/${filename}`,
        },
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message || 'orbitx falló' })
    }
  })

  app.get('/stream/:file', (req, res) => {
    try {
      const file = path.basename(req.params.file)
      const fp = path.join(TMP, file)
      if (!fs.existsSync(fp)) {
        return res.status(404).json({ status: false, message: 'Archivo no encontrado' })
      }

      const stat = fs.statSync(fp)
      const range = req.headers.range
      const ext = path.extname(file).slice(1).toLowerCase()
      const mime = mimeOf(ext) || 'application/octet-stream'

      res.setHeader('Content-Type', mime)
      res.setHeader('Accept-Ranges', 'bytes')
      res.setHeader('Content-Disposition', `inline; filename="${file}"`)

      if (range) {
        const parts = range.replace(/bytes=/, '').split('-')
        const start = parseInt(parts[0], 10)
        const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1
        res.status(206)
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`)
        res.setHeader('Content-Length', end - start + 1)
        fs.createReadStream(fp, { start, end }).pipe(res)
      } else {
        res.setHeader('Content-Length', stat.size)
        fs.createReadStream(fp).pipe(res)
      }
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}*/


import axios from 'axios'

export default function (app) {

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  const API_BASE = 'http://170.205.28.210:26935'

  const client = axios.create({
    timeout: 120000,
    validateStatus: () => true,
    headers: { 'User-Agent': UA }
  })

  const CACHE_TTL = 60 * 1000
  const cache = new Map()
  const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
  const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + CACHE_TTL }); if (cache.size > 300) cache.delete(cache.keys().next().value) }

  function extractVideoId(url) {
    const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/)
    return m ? m[1] : null
  }

  function resolveBase(req) {
    if (API_BASE) return API_BASE.replace(/\/+$/, '')
    return `${req.protocol}://${req.get('host')}`
  }

  async function fetchYourApi(videoId, format, baseUrl) {
    const ytUrl = `https://www.youtube.com/watch?v=${videoId}`
    const res = await client.get(`${baseUrl}/api/dl/youtube`, {
      params: { url: ytUrl, format }
    })
    return res.data
  }

  app.get('/dl/yta', async (req, res) => {
    try {
      const { url, format = 'mp3', bitrate } = req.query

      if (!url) return res.status(400).json({ status: false, message: 'Falta el paramtero ?url=' })

      const vid = extractVideoId(url)
      if (!vid) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const fmt = String(format).toLowerCase()
      const cacheKey = `yta:${vid}:${fmt}`

      const cached = cget(cacheKey)
      if (cached) {
        return res.json({ ...cached, cached: true })
      }

      const baseUrl = resolveBase(req)
      const data = await fetchYourApi(vid, fmt, baseUrl)

      if (!data?.status || !data?.data) {
        return res.status(500).json({
          status: false,
          message: data?.message || ''
        })
      }

      cset(cacheKey, data)

      return res.json({ ...data, cached: false })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}