const axios = require('axios')

const BASE = 'https://p.savenow.to'
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.5',
  Referer: 'https://y2down.cc/',
  Origin: 'https://y2down.cc'
}

const VIDEO_FORMATS = ['4k', '1440', '1080', '720', '480', '320', '240', '144']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const isYt = (u) => /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(u)

const formatBytes = (b) => {
  if (!b || b <= 0) return null
  const u = ['B', 'KB', 'MB', 'GB']
  let i = 0
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++ }
  return `${b.toFixed(2)} ${u[i]}`
}

const getSize = async (url) => {
  try {
    const { headers } = await axios.head(url, { timeout: 15000, maxRedirects: 5, headers: HEADERS })
    const len = parseInt(headers['content-length'] || '0', 10)
    if (len) return formatBytes(len)
  } catch {}
  try {
    const { headers } = await axios.get(url, {
      headers: { ...HEADERS, Range: 'bytes=0-0' },
      timeout: 15000,
      maxRedirects: 5
    })
    const total = parseInt((headers['content-range'] || '').split('/')[1], 10)
    if (total) return formatBytes(total)
  } catch {}
  return null
}

async function requestDownload(url, format) {
  const { data } = await axios.get(`${BASE}/ajax/download.php`, {
    params: { copyright: '0', format, url, api: 'dfcb6d76f2f6a9894gjkege8a4ab232222' },
    headers: HEADERS,
    timeout: 30000
  })
  if (!data?.progress_url) return null
  return { progress_url: data.progress_url, title: data.info?.title || null, image: data.info?.image || null }
}

async function pollProgress(progressUrl, maxAttempts = 60, delay = 2000) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const { data } = await axios.get(progressUrl, { headers: HEADERS, timeout: 30000 })
      const dl = (data.download_url || '').trim()
      if (dl) return dl
      if (data.error || (data.success === 0 && (data.text || '').toLowerCase().includes('error'))) return null
      await sleep(delay)
    } catch {
      await sleep(delay)
    }
  }
  return null
}

async function run(url, format) {
  const prog = await requestDownload(url, format)
  if (!prog) throw new Error('No se pudo iniciar la conversión')
  const dlUrl = await pollProgress(prog.progress_url)
  if (!dlUrl) throw new Error('Timeout esperando el enlace de descarga')
  const size = await getSize(dlUrl)
  return {
    title: prog.title,
    image: prog.image,
    format,
    size,
    download_url: dlUrl
  }
}

module.exports = function (app) {
  app.get('/download/ytv', async (req, res) => {
    const { url, quality } = req.query

    if (!url) return res.status(400).json({ status: false, message: 'Falta el parámetro ?url=' })
    if (!isYt(url)) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

    if (!quality) {
      return res.status(400).json({
        status: false,
        message: 'El parámetro quality es obligatorio para video',
        valid_formats: VIDEO_FORMATS
      })
    }

    const q = String(quality).toLowerCase()
    if (!VIDEO_FORMATS.includes(q)) {
      return res.status(400).json({
        status: false,
        message: `Calidad de video inválida: "${quality}"`,
        valid_formats: VIDEO_FORMATS
      })
    }

    try {
      const data = await run(url, q)
      res.json({ status: true, data })
    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}