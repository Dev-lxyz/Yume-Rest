const axios = require('axios')

module.exports = function (app) {
  const BASE_URL = 'https://p.savenow.to'
  const API_KEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222'
  const REFERER = 'https://en.loader.to/'

  const FORMATS = [
    'mp3', 'm4a', 'webm', 'aac',
    'flac', 'opus', 'ogg', 'wav',
    '144', '240', '360', '480',
    '720', '1080', '1440', '4k'
  ]

  const HEADERS = {
    accept: '*/*',
    'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'cache-control': 'no-cache',
    pragma: 'no-cache',
    referer: REFERER
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms))

  function isYouTubeUrl(url) {
    try {
      const p = new URL(url)
      const host = p.hostname.toLowerCase()
      return (
        ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be'].includes(host) &&
        ['http:', 'https:'].includes(p.protocol)
      )
    } catch {
      return false
    }
  }

  async function apiGet(url) {
    const r = await axios.get(url, {
      headers: HEADERS,
      timeout: 60000,
      validateStatus: () => true
    })
    if (!r.data || typeof r.data !== 'object') {
      throw new Error(`Respuesta inválida de savenow (HTTP ${r.status})`)
    }
    if (r.status < 200 || r.status >= 300) {
      throw new Error(r.data.error || `HTTP ${r.status}`)
    }
    return r.data
  }

  async function getDownload(url, format = 'mp4') {
    if (!isYouTubeUrl(url)) throw new Error('URL de YouTube inválida')

    const fmt = String(format).toLowerCase()
    if (!FORMATS.includes(fmt)) {
      throw new Error(`Formato no soportado. Opciones: ${FORMATS.join(', ')}`)
    }

    const params = new URLSearchParams({
      format: fmt,
      url,
      apikey: API_KEY,
      add_info: '1'
    })

    const data = await apiGet(`${BASE_URL}/api/v2/download?${params}`)

    if (!data.success) {
      throw new Error(data.error || 'No se pudo iniciar la descarga')
    }

    if (data.url || data.download_url) {
      return createResult(data, data, fmt)
    }

    if (!data.id) {
      throw new Error('No se recibió ID del proceso')
    }

    return pollDownload(data, fmt)
  }

  async function pollDownload(initial, format) {
    for (let i = 1; i <= 60; i++) {
      const params = new URLSearchParams({
        id: initial.id,
        _: Date.now().toString()
      })

      const data = await apiGet(`${BASE_URL}/api/progress?${params}`)

      if (data.download_url || data.url) {
        return createResult(initial, data, format)
      }

      if (data.error || /fail|error|gagal/i.test(data.text || '')) {
        throw new Error(data.text || data.error || 'La descarga falló')
      }

      await sleep(1500)
    }

    throw new Error('Timeout esperando la descarga. Intenta de nuevo.')
  }

  function createResult(initial, data, format) {
    return {
      title: initial.info?.title || 'YouTube Content',
      thumbnail: initial.info?.image || null,
      format,
      filename: data.filename || null,
      dl: data.download_url || data.url || initial.download_url || initial.url,
      expires_in: data.expires_in || null
    }
  }

  // ⬇️ /dl/ytmp3?url=...&format=mp3
  app.get('/dl/ytmp3', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      if (!isYouTubeUrl(url)) {
        return res.status(400).json({
          status: false,
          message: 'URL de YouTube inválida'
        })
      }

      const data = await getDownload(url, format)

      return res.json({
        status: true,
        data
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo descargar'
      })
    }
  })

  // ℹ️ /dl/savenow/formats
  app.get('/dl/savenow/formats', (_req, res) => {
    res.json({
      status: true,
      data: {
        formats: FORMATS,
        audio: ['mp3', 'm4a', 'aac', 'flac', 'opus', 'ogg', 'wav'],
        video: ['144', '240', '360', '480', '720', '1080', '1440', '4k', 'webm']
      }
    })
  })
}