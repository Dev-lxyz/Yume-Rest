import axios from 'axios'

export default function (app) {

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  const EVOGB_API = 'https://api.evogb.org/dl/ytmp4'
  const EVOGB_KEY = 'Putostodos'
  const SAVETUBE_BASE = process.env.SAVETUBE_BASE || 'http://170.205.28.210:26935'
  const FILE_BASE = process.env.FILE_BASE || 'http://170.205.28.210:26935'

  const client = axios.create({
    timeout: 120000,
    validateStatus: () => true,
    headers: { 'User-Agent': UA }
  })

  function extractVideoId(url) {
    const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/)
    return m ? m[1] : null
  }

  function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return null
    const b = Number(bytes)
    if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB'
    if (b >= 1048576) return (b / 1048576).toFixed(2) + ' MB'
    if (b >= 1024) return (b / 1024).toFixed(2) + ' KB'
    return b + ' B'
  }

  function makeFilename(title, quality, format) {
    const base = String(title || 'video')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'video'
    const q = String(quality || '').replace(/[^\w]/g, '')
    const ext = String(format || 'mp4').toLowerCase()
    return `${base}_${q}_video.${ext}`
  }

  async function getRemoteSize(url) {
    try {
      const res = await client.head(url, {
        headers: { 'User-Agent': UA },
        timeout: 15000
      })
      const len = Number(res.headers['content-length'] || 0)
      return len > 0 ? len : null
    } catch {
      return null
    }
  }

  async function proxyFile(url) {
    try {
      const { data } = await client.get(`${FILE_BASE}/file`, {
        params: { url }
      })
      if (data?.status && data?.data?.dl) return data.data.dl
      return null
    } catch {
      return null
    }
  }

  async function fetchSavetube(url, format) {
    const { data } = await client.get(`${SAVETUBE_BASE}/dl/savetube`, {
      params: { url, format }
    })
    if (!data?.status || !data?.data) return null
    const d = data.data
    return {
      titulo: d.title || null,
      duracion: d.duration || null,
      thumbnail: d.thumbnail || null,
      calidad: d.quality || null,
      dl: d.dl || null,
      filename: d.filename || null,
      size: formatSize(d.size),
      server: 1
    }
  }

  async function fetchEvogb(url) {
    const { data } = await client.get(EVOGB_API, {
      params: { url, key: EVOGB_KEY }
    })
    if (!data?.status || !data?.data) return null
    const d = data.data

    let size = formatSize(d.size)
    if (!size && d.dl) {
      const bytes = await getRemoteSize(d.dl)
      if (bytes) size = formatSize(bytes)
    }

    let filename = d.filename || null
    if (!filename && d.title) {
      filename = makeFilename(d.title, d.quality, d.format)
    }

    let dl = d.dl || null
    if (dl) {
      const proxied = await proxyFile(dl)
      if (proxied) dl = proxied
    }

    return {
      titulo: d.title || null,
      duracion: d.duration || null,
      thumbnail: d.thumbnail || null,
      calidad: d.quality || null,
      dl,
      filename,
      size,
      server: 2
    }
  }

  app.get('/dl/ytmp4', async (req, res) => {
    try {
      const { url, format = '720' } = req.query

      if (!url) return res.status(400).json({ status: false, message: 'Falta el paramtero ?url=' })

      const vid = extractVideoId(url)
      if (!vid) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const started = Date.now()

      let result = null

      try {
        result = await fetchSavetube(url, format)
      } catch {}

      if (!result) {
        try {
          result = await fetchEvogb(url)
        } catch {}
      }

      if (!result) {
        return res.status(500).json({
          status: false,
          message: 'los servidores fallaron'
        })
      }

      return res.json({
        status: true,
        data: {
          titulo: result.titulo,
          duracion: result.duracion,
          thumbnail: result.thumbnail,
          calidad: result.calidad,
          dl: result.dl,
          filename: result.filename,
          size: result.size,
          server: result.server
        },
        time_ms: Date.now() - started
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}