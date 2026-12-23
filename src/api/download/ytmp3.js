import axios from 'axios'

export default function (app) {

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  const MP3_API = process.env.MP3_API || 'http://170.205.28.210:26935/download/mp3'
  const EVOGB_API = 'https://api.evogb.org/dl/ytmp3'
  const EVOGB_KEY = 'Putostodos'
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

  async function fetchServer1(url) {
    const { data } = await client.get(MP3_API, { params: { url } })
    if (!data?.status || !data?.available) return null
    return {
      titulo: data.title || null,
      dl: data.download || null,
      size: data.size_label || null,
      formato: data.format || null,
      server: 1
    }
  }

  async function fetchEvogb(url) {
    const { data } = await client.get(EVOGB_API, {
      params: { url, key: EVOGB_KEY }
    })
    if (!data?.status || !data?.data) return null
    const d = data.data

    let size = d.size ? formatSize(d.size) : null
    if (!size && d.dl) {
      const bytes = await getRemoteSize(d.dl)
      if (bytes) size = formatSize(bytes)
    }

    let dl = d.dl || null
    if (dl) {
      const proxied = await proxyFile(dl)
      if (proxied) dl = proxied
    }

    return {
      titulo: d.title || null,
      dl,
      size,
      formato: d.format || null,
      server: 2
    }
  }

  app.get('/dl/ytmp3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) return res.status(400).json({ status: false, message: 'Falta el parametro ?url=' })

      const vid = extractVideoId(url)
      if (!vid) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const started = Date.now()

      let result = null

      try {
        result = await fetchServer1(url)
      } catch {}

      if (!result) {
        try {
          result = await fetchEvogb(url)
        } catch {}
      }

      if (!result) {
        return res.status(500).json({
          status: false,
          message: 'Los servidores fallaron'
        })
      }

      return res.json({
        status: true,
        data: {
          titulo: result.titulo,
          dl: result.dl,
          size: result.size,
          formato: result.formato,
          server: result.server
        },
        time_ms: Date.now() - started
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}