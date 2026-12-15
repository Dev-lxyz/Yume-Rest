// src/api/download/orbitx-mp4.js
const axios = require('axios')
const fs = require('node:fs')
const path = require('node:path')

const API_BASE = 'https://api.orbitxspace.com'
const API_KEY = 'Shadow'
const TMP = path.join(process.cwd(), 'tmp_vid')
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true })

const http = axios.create({
  timeout: 300000,
  validateStatus: () => true,
  maxContentLength: 2 * 1024 * 1024 * 1024,
  maxBodyLength: 2 * 1024 * 1024 * 1024,
  httpAgent: new (require('node:http').Agent)({ keepAlive: true, maxSockets: 32 }),
  httpsAgent: new (require('node:https').Agent)({ keepAlive: true, maxSockets: 32 }),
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

async function getOptions(url) {
  const ck = `opt:${url}`
  const c = cget(ck); if (c) return c

  const r = await http.post(`${API_BASE}/youtube-mp4`, { url }, {
    headers: { apikey: API_KEY, 'Content-Type': 'application/json' },
  })
  if (r.status < 200 || r.status >= 300) throw new Error(`PASO1 HTTP ${r.status}`)

  const d = r.data || {}
  let q = d.result?.qualities || d.result?.quality_list ||
          d.result?.formats?.map(f => f.quality) || d.qualities || []
  if (typeof q === 'string') q = [q]
  if (!q.length) q = ['144', '240', '360', '720', '1080', '1440', '4K']

  const out = {
    title: d.result?.title || null,
    thumbnail: d.result?.thumbnail || null,
    qualities: q.map(x => String(x).replace('p', '')),
  }
  cset(ck, out)
  return out
}

async function resolveVideo(url, quality) {
  const r = await http.post(`${API_BASE}/youtube-mp4/resolve`, {
    url, type: 'video', quality: String(quality).replace('p', ''),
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
  const r = await http.get(url, {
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

module.exports = function (app) {

  // Endpoint que devuelve metadata + dl (sin descargar)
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

      const opt = await getOptions(ytUrl)
      if (!opt.qualities.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad ${q}p no disponible`,
          available: opt.qualities,
        })
      }

      const r = await resolveVideo(ytUrl, q)
      return res.json({
        status: true,
        data: {
          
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

  // Endpoint que descarga y devuelve un link local /stream/:file
  app.get('/stream/mp4', async (req, res) => {
    try {
      const { url, quality = '360' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const id = parseUrl(url)
      if (!id || !/^[\w-]{11}$/.test(id)) {
        return res.status(400).json({ status: false, message: 'URL inválida' })
      }
      const ytUrl = `https://www.youtube.com/watch?v=${id}`
      const q = String(quality).replace('p', '')

      const opt = await getOptions(ytUrl)
      if (!opt.qualities.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad ${q}p no disponible`,
          available: opt.qualities,
        })
      }

      const r = await resolveVideo(ytUrl, q)

      const title = String(r.title || opt.title || 'video')
        .replace(/[^\w\s-]/g, '').trim().slice(0, 50) || 'video'
      const filename = `${id}_${q}p_${Date.now()}.mp4`
      const dest = path.join(TMP, filename)

      const size = await downloadFile(r.media, dest)

      return res.json({
        status: true,
        data: {
          title: r.title || opt.title || null,
          thumbnail: opt.thumbnail || null,
          quality: q,
          format: 'mp4',
          size,
          file: filename,
          dl: `${req.protocol}://${req.get('host')}/stream/${filename}`,
        },
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message || 'orbitx falló' })
    }
  })

  // Stream del archivo descargado (range support)
  app.get('/stream/:file', (req, res) => {
    try {
      const file = path.basename(req.params.file)
      const fp = path.join(TMP, file)
      if (!fs.existsSync(fp)) {
        return res.status(404).json({ status: false, message: 'Archivo no encontrado' })
      }

      const stat = fs.statSync(fp)
      const range = req.headers.range

      res.setHeader('Content-Type', 'video/mp4')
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
}