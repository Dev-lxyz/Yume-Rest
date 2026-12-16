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

// Obtener opciones (no cobra)
async function getOptions(url) {
  const ck = `opt:${url}`
  const c = cget(ck); if (c) return c
  const r = await http.post(`${API_BASE}/youtube`, { url, type: 'video' }, {
    headers: { apikey: API_KEY, 'Content-Type': 'application/json' },
  })
  if (r.status < 200 || r.status >= 300) throw new Error(`PASO1 HTTP ${r.status}`)
  const d = r.data || {}
  const res = d.result || {}
  const videoQ = (res.options?.video || []).map(x => String(x.quality))
  const audioF = (res.options?.audio || []).map(x => String(x.format))

  const out = {
    title: res.title || null,
    thumbnail: res.thumbnail || null,
    author: res.author?.name || null,
    default_video: res.defaults?.video_quality || '360',
    default_audio: res.defaults?.audio_format || 'mp3',
    qualities: videoQ.length ? videoQ : ['144', '240', '360', '720', '1080', '1440', '4k'],
    formats: audioF.length ? audioF : ['mp3', 'm4a', 'webm', 'aacc', 'flac', 'apus', 'ogg', 'wav'],
  }
  cset(ck, out)
  return out
}

// Resolve video (cobra 1)
async function resolveVideo(url, quality) {
  const r = await http.post(`${API_BASE}/youtube/resolve`, {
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

// Resolve audio (cobra 1)
async function resolveAudio(url, format) {
  const r = await http.post(`${API_BASE}/youtube/resolve`, {
    url, type: 'audio', quality: String(format).toLowerCase(),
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

// Descarga con apikey (para el modo direct=false)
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

  app.get('/dl/ytmp4', async (req, res) => {
    try {
      const { url, quality = '360', format, type = 'video', direct = 'false' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const id = parseUrl(url)
      if (!id || !/^[\w-]{11}$/.test(id)) {
        return res.status(400).json({ status: false, message: 'URL inválida' })
      }
      const ytUrl = `https://www.youtube.com/watch?v=${id}`
      const useDirect = String(direct).toLowerCase() === 'true'
      const isAudio = String(type).toLowerCase() === 'audio'

      const opt = await getOptions(ytUrl)

      // ============ AUDIO ============
      if (isAudio) {
        const fmt = String(format || opt.default_audio || 'mp3').toLowerCase()
        if (!opt.formats.includes(fmt)) {
          return res.status(400).json({
            status: false,
            message: `Formato ${fmt} no disponible`,
            available: opt.formats,
          })
        }

        const r = await resolveAudio(ytUrl, fmt)

        if (useDirect) {
          return res.json({
            status: true,
            data: {
              title: r.title || opt.title || null,
              thumbnail: opt.thumbnail || null,
              author: opt.author,
              format: fmt,
              quality: fmt,
              type: 'audio',
              direct: true,
              dl: `${req.protocol}://${req.get('host')}/stream/${encodeURIComponent(Buffer.from(r.media).toString('base64'))}`,
            },
          })
        }

        const filename = `${id}_${fmt}_${Date.now()}.${fmt}`
        const dest = path.join(TMP, filename)
        const size = await downloadFile(r.media, dest)

        return res.json({
          status: true,
          data: {
            title: r.title || opt.title || null,
            thumbnail: opt.thumbnail || null,
            author: opt.author,
            format: fmt,
            quality: fmt,
            type: 'audio',
            direct: false,
            size,
            size_formatted: fmtSize(size),
            file: filename,
            dl: `${req.protocol}://${req.get('host')}/stream/${filename}`,
          },
        })
      }

      // ============ VIDEO ============
      const q = String(quality).replace('p', '')
      if (!opt.qualities.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad ${q}p no disponible`,
          available: opt.qualities,
        })
      }

      const r = await resolveVideo(ytUrl, q)

      if (useDirect) {
        return res.json({
          status: true,
          data: {
            title: r.title || opt.title || null,
            thumbnail: opt.thumbnail || null,
            author: opt.author,
            quality: q,
            format: 'mp4',
            type: 'video',
            direct: true,
            dl: `${req.protocol}://${req.get('host')}/stream/${encodeURIComponent(Buffer.from(r.media).toString('base64'))}`,
          },
        })
      }

      const filename = `${id}_${q}p_${Date.now()}.mp4`
      const dest = path.join(TMP, filename)
      const size = await downloadFile(r.media, dest)

      return res.json({
        status: true,
        data: {
          title: r.title || opt.title || null,
          thumbnail: opt.thumbnail || null,
          author: opt.author,
          quality: q,
          format: 'mp4',
          type: 'video',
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

  // Stream unificado: archivo local O proxy con apikey (base64)
  app.get('/stream/:file', async (req, res) => {
    try {
      const file = path.basename(req.params.file)
      const fp = path.join(TMP, file)

      // 1) archivo local
      if (fs.existsSync(fp)) {
        const stat = fs.statSync(fp)
        const ext = path.extname(file).slice(1).toLowerCase()
        const mime = ext === 'mp3' ? 'audio/mpeg'
          : ext === 'm4a' ? 'audio/mp4'
          : ext === 'wav' ? 'audio/wav'
          : ext === 'ogg' ? 'audio/ogg'
          : ext === 'flac' ? 'audio/flac'
          : 'video/mp4'
        const range = req.headers.range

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
        return
      }

      // 2) base64 → proxy al link de orbitx con apikey
      let src
      try { src = Buffer.from(decodeURIComponent(file), 'base64').toString('utf8') } catch {}
      if (!src || !/^https?:\/\//i.test(src)) {
        return res.status(404).json({ status: false, message: 'Archivo no encontrado' })
      }

      const r = await http.get(src, {
        responseType: 'stream',
        headers: {
          apikey: API_KEY,
          'User-Agent': 'Mozilla/5.0',
          ...(req.headers.range ? { Range: req.headers.range } : {}),
        },
        maxRedirects: 5,
        validateStatus: () => true,
      })

      if (r.status < 200 || r.status >= 300) {
        r.data.destroy()
        return res.status(r.status).json({ status: false, message: `Orbitx respondió ${r.status}` })
      }

      const ct = r.headers['content-type'] || 'application/octet-stream'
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