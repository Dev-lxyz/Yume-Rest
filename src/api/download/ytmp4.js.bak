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

function fmtSize(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let i = -1, v = n
  do { v /= 1024; i++ } while (v >= 1024 && i < units.length - 1)
  return `${v.toFixed(i >= 2 ? 2 : 1)} ${units[i]}`
}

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

async function ensureExists(fp) {
  for (let i = 0; i < 10; i++) {
    if (fs.existsSync(fp)) return true
    await new Promise(r => setTimeout(r, 200))
  }
  return false
}

module.exports = function (app) {

  app.get('/dl/ytmp4', async (req, res) => {
    try {
      const { url, quality = '360', direct = 'false' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const id = parseUrl(url)
      if (!id || !/^[\w-]{11}$/.test(id)) {
        return res.status(400).json({ status: false, message: 'URL inválida' })
      }
      const ytUrl = `https://www.youtube.com/watch?v=${id}`
      const q = String(quality).replace('p', '')
      const useDirect = String(direct).toLowerCase() === 'true'

      const opt = await getOptions(ytUrl)
      if (!opt.qualities.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad ${q}p no disponible`,
          available: opt.qualities,
        })
      }

      const r = await resolveVideo(ytUrl, q)

      // direct=true → link proxeado (nuestro /stream/:file con proxy interno)
      if (useDirect) {
        return res.json({
          status: true,
          data: {
            title: r.title || opt.title || null,
            thumbnail: opt.thumbnail || null,
            quality: q,
            format: 'mp4',
            direct: true,
            dl: `${req.protocol}://${req.get('host')}/stream/${encodeURIComponent(Buffer.from(r.media).toString('base64'))}`,
          },
        })
      }

      // direct=false → descarga local y devuelve link local
      const filename = `${id}_${q}p_${Date.now()}.mp4`
      const dest = path.join(TMP, filename)
      const size = await downloadFile(r.media, dest)

      const ok = await ensureExists(dest)
      if (!ok) throw new Error('Archivo no quedó en disco')

      return res.json({
        status: true,
        data: {
          title: r.title || opt.title || null,
          thumbnail: opt.thumbnail || null,
          quality: q,
          format: 'mp4',
          direct: false,
          size,
          size_formatted: fmtSize(size),
          file: filename,
          dl: `${req.protocol}://${req.get('host')}/stream/${filename}`,
        },
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message || 'orbitx falló' })
    }
  })

  // Stream unificado: sirve archivo local O proxy con apikey según el param
  app.get('/stream/:file', async (req, res) => {
    try {
      const file = path.basename(req.params.file)
      const fp = path.join(TMP, file)

      // 1) archivo local (descargado con direct=false)
      if (fs.existsSync(fp)) {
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
        return
      }

      // 2) si no existe, intentar decodificar base64 (link directo proxeado)
      let src
      try { src = Buffer.from(decodeURIComponent(file), 'base64').toString('utf8') } catch {}
      if (!src || !/^https?:\/\//i.test(src)) {
        return res.status(404).json({ status: false, message: 'Archivo no encontrado' })
      }

      // 3) proxy al link de orbitx agregando apikey
      const r = await http.get(src, {
        responseType: 'stream',
        headers: { apikey: API_KEY, 'User-Agent': 'Mozilla/5.0', ...(req.headers.range ? { Range: req.headers.range } : {}) },
        maxRedirects: 5,
        validateStatus: () => true,
      })

      if (r.status < 200 || r.status >= 300) {
        r.data.destroy()
        return res.status(r.status).json({ status: false, message: `Orbitx respondió ${r.status}` })
      }

      const ct = r.headers['content-type'] || 'video/mp4'
      const cl = r.headers['content-length']
      const cr = r.headers['content-range']
      const cd = r.headers['content-disposition']

      res.setHeader('Content-Type', ct)
      if (cl) res.setHeader('Content-Length', cl)
      if (cr) res.setHeader('Content-Range', cr)
      if (cd) res.setHeader('Content-Disposition', cd)
      res.setHeader('Accept-Ranges', 'bytes')
      res.status(r.status === 206 ? 206 : 200)

      r.data.pipe(res)
      r.data.on('error', () => res.destroy())
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}