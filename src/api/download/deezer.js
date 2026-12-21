
const axios = require('axios')

module.exports = function (app) {
  const BASE_URL = 'https://deezdownloaders.com'
  const UA = 'Mozilla/5.0 (Linux; Android 16; SM-F966B Build) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    headers: {
      'User-Agent': UA
    }
  })

  const QUALITIES = ['MP3_128', 'MP3_320', 'FLAC']

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

  function clean(str) {
    return String(str || '').replace(/['"]/g, '').trim()
  }

  function normalizeInput(input) {
    if (!input) {
      throw new Error('Falta parametro ?url= o ?id=')
    }

    let str = String(input).trim()

    if (/^\d+$/.test(str)) {
      return `https://www.deezer.com/track/${str}`
    }

    if (!/^https?:\/\/(www\.)?deezer\.com\/.+/i.test(str)) {
      throw new Error('URL inválida: debe ser un link de deezer.com o un ID numérico')
    }

    return str.split('?')[0]
  }

  function parseResponse(data) {
    if (typeof data === 'string') {
      try {
        return JSON.parse(data)
      } catch {
        return data
      }
    }

    return data
  }

  function responseDetails(data) {
    if (typeof data === 'string') {
      return data.slice(0, 3000)
    }

    return data || null
  }

  function fail(step, message, status, response) {
    const error = new Error(message)
    error.step = step
    error.httpStatus = status || null
    error.responseData = responseDetails(response)
    throw error
  }

  async function getSession() {
    const home = await client.get(`${BASE_URL}/`)

    if (home.status !== 200) {
      fail(
        'GET /',
        `No se pudo abrir la página principal. HTTP ${home.status}`,
        home.status,
        home.data
      )
    }

    const html = String(home.data || '')
    const ticket = html.match(/PAGE_TICKET\s*=\s*"([^"]+)"/)?.[1]

    if (!ticket) {
      fail(
        'PAGE_TICKET',
        'No se encontró PAGE_TICKET en el HTML',
        home.status,
        html
      )
    }

    const cookies = home.headers['set-cookie'] || []
    const cookie = cookies.map(c => c.split(';')[0]).join('; ')

    await sleep(1500)

    return {
      'User-Agent': UA,
      'X-Page-Ticket': ticket,
      'Referer': `${BASE_URL}/`,
      'X-Requested-With': 'XMLHttpRequest',
      'Cookie': cookie
    }
  }

  async function getTrackInfo(deezerUrl, headers) {
    const res = await client.get(`${BASE_URL}/api/track.php`, {
      params: { url: deezerUrl },
      headers
    })

    const data = parseResponse(res.data)

    if (res.status !== 200) {
      fail(
        'GET /api/track.php',
        `Error HTTP ${res.status} al obtener información del track`,
        res.status,
        data
      )
    }

    if (!data || typeof data !== 'object' || !data.name) {
      fail(
        'GET /api/track.php',
        data?.reason || data?.message || 'La respuesta no contiene información del track',
        res.status,
        data
      )
    }

    return data
  }

  async function downloadTrack(deezerUrl, quality) {
    let step = 'SESSION'

    try {
      const headers = await getSession()

      step = 'TRACK INFO'
      const meta = await getTrackInfo(deezerUrl, headers)

      step = 'DOWNLOADER'

      const payload = new URLSearchParams({
        name: meta.name,
        artist: meta.artist,
        url: deezerUrl,
        token: 'none',
        zip_download: 'false',
        quality
      })

      const res = await client.post(
        `${BASE_URL}/api/downloader.php`,
        payload.toString(),
        {
          headers: {
            ...headers,
            'Content-Type': 'application/x-www-form-urlencoded',
            'Referer': `${BASE_URL}/track.php`,
            'Origin': BASE_URL
          }
        }
      )

      const data = parseResponse(res.data)

      if (res.status !== 200) {
        fail(
          'POST /api/downloader.php',
          `Downloader respondió HTTP ${res.status}`,
          res.status,
          data
        )
      }

      if (!data || typeof data !== 'object' || !data.success || !data.dlink) {
        fail(
          'POST /api/downloader.php',
          data?.reason || data?.message || 'No se generó el enlace de descarga',
          res.status,
          data
        )
      }

      return {
        title: meta.name,
        artist: meta.artist,
        album: meta.album,
        duration: meta.duration,
        releaseDate: meta.release_date || null,
        thumbnail: meta.thumb || null,
        trackPosition: meta.track_position || 1,
        quality,
        downloadUrl: data.dlink,
        sourceUrl: meta.url || deezerUrl,
        downloaderResponse: data
      }

    } catch (err) {
      if (err.step) throw err

      const error = new Error(err.message || 'Error desconocido')
      error.step = step
      error.code = err.code || null
      error.httpStatus = err.response?.status || null
      error.responseData = responseDetails(err.response?.data)

      throw error
    }
  }

  app.get('/dl/deezer', async (req, res) => {
    try {
      const { url, id, quality = 'MP3_128' } = req.query
      const input = url || id

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'Falta parametro ?url= o ?id=',
          example: '/dl/deezer?id=970942952&quality=MP3_128'
        })
      }

      if (!QUALITIES.includes(quality)) {
        return res.status(400).json({
          status: false,
          message: 'Quality inválida',
          received: quality,
          available: QUALITIES
        })
      }

      const deezerUrl = normalizeInput(input)
      const result = await downloadTrack(deezerUrl, quality)

      return res.json({
        status: true,
        data: result
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        error: {
          step: err.step || 'UNKNOWN',
          message: err.message,
          code: err.code || null,
          httpStatus: err.httpStatus || null,
          response: err.responseData || null
        }
      })
    }
  })
}
