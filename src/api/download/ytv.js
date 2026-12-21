import axios from 'axios'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import https from 'node:https'

const CNV = 'https://cnv.cx/v2'
const FRAME = 'https://frame.y2meta-uk.com'
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

const VIDEO_QUALITIES = [1080, 720, 480, 360, 240, 144]
const AUDIO_BITRATES = [320, 256, 128]

const FILE_TTL = 60 * 1000
const TMP = path.join(process.cwd(), 'tmp_yt')
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true })

const fileCache = new Map()

function cleanupFile(filename) {
  const fp = path.join(TMP, filename)
  try {
    if (fs.existsSync(fp)) fs.unlinkSync(fp)
  } catch {}
  fileCache.delete(filename)
}

function scheduleCleanup(filename) {
  const existing = fileCache.get(filename)
  if (existing?.timer) clearTimeout(existing.timer)

  const timer = setTimeout(() => cleanupFile(filename), FILE_TTL)
  if (timer.unref) timer.unref()

  fileCache.set(filename, { timer, createdAt: Date.now() })
}

const httpClient = axios.create({
  timeout: 300000,
  validateStatus: () => true,
  maxContentLength: 2 * 1024 * 1024 * 1024,
  maxBodyLength: 2 * 1024 * 1024 * 1024,
  httpAgent: new http.Agent({ keepAlive: true, maxSockets: 32 }),
  httpsAgent: new https.Agent({ keepAlive: true, maxSockets: 32 }),
  headers: {
    'User-Agent': UA,
    'Referer': FRAME + '/',
    'Origin': FRAME
  }
})

const TTL = 60000
const cache = new Map()
const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + TTL }); if (cache.size > 500) cache.delete(cache.keys().next().value) }

function extractVideoId(url) {
  const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/)
  return m ? m[1] : null
}

function mimeOf(fmt) {
  const f = fmt.toLowerCase()
  if (f === 'mp3') return 'audio/mpeg'
  if (f === 'mp4') return 'video/mp4'
  return 'application/octet-stream'
}

async function getKey(vid) {
  const ck = `key:${vid}`
  const c = cget(ck); if (c) return c

  const r = await httpClient.get(`${CNV}/sanity/key?id=${vid}`)
  const key = r.data?.key
  if (!key) throw new Error('No se pudo obtener la key')

  cset(ck, key)
  return key
}

async function convert(vid, format, quality, bitrate, key) {
  const r = await httpClient.post(
    `${CNV}/converter`,
    new URLSearchParams({
      link: `https://youtu.be/${vid}`,
      format,
      videoQuality: String(quality),
      audioBitrate: String(bitrate),
      filenameStyle: 'pretty',
      vCodec: 'h264'
    }).toString(),
    {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        key
      }
    }
  )

  const data = r.data
  if (!data?.url) throw new Error(data?.message || 'La conversión falló')
  return data
}

async function downloadFile(url, dest) {
  const r = await httpClient.get(url, {
    responseType: 'stream',
    timeout: 0,
    headers: {
      'User-Agent': UA,
      'Referer': FRAME + '/',
      'Origin': FRAME
    }
  })

  if (r.status < 200 || r.status >= 300) {
    throw new Error(`Download HTTP ${r.status}`)
  }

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

  app.get('/dl/ytv', async (req, res) => {
    try {
      const { url, quality = '360' } = req.query

      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const vid = extractVideoId(url)
      if (!vid) return res.status(400).json({ status: false, message: 'URL inválida' })

      const q = parseInt(quality)
      if (!VIDEO_QUALITIES.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad ${quality} no disponible`,
          available: VIDEO_QUALITIES.map(v => `${v}p`)
        })
      }

      const key = await getKey(vid)
      const data = await convert(vid, 'mp4', q, 128, key)

      const filename = `${vid}_${q}p_${Date.now()}.mp4`
      const dest = path.join(TMP, filename)
      const size = await downloadFile(data.url, dest)

      scheduleCleanup(filename)

      return res.json({
        status: true,
        data: {
          title: data.filename || null,
          format: 'mp4',
          quality: `${q}p`,
          mimetype: mimeOf('mp4'),
          size,
          file: filename,
          dl: `${req.protocol}://${req.get('host')}/stream/${filename}`,
          expires_in: '1 minuto'
        }
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // ═══════════════ STREAM (range support) ═══════════════
  app.get('/stream/:file', (req, res) => {
    try {
      const file = path.basename(req.params.file)
      const fp = path.join(TMP, file)

      if (!fs.existsSync(fp)) {
        return res.status(404).json({ status: false, message: 'Archivo no encontrado o expirado' })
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

        if (isNaN(start) || isNaN(end) || start > end || start >= stat.size) {
          res.setHeader('Content-Range', `bytes */${stat.size}`)
          return res.status(416).end()
        }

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