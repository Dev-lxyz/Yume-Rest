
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

  function clean(str) {
    return String(str || '').replace(/['"]/g, '').trim()
  }

  function normalizeInput(input) {
    if (!input) throw new Error('Falta parametro ?url= o ?id=')

    let str = String(input).trim()

    if (/^\d+$/.test(str)) {
      return `https://www.deezer.com/track/${str}`
    }

    if (!/^https?:\/\/(www\.)?deezer\.com\/.+/i.test(str)) {
      throw new Error('URL inválida: debe ser un link de deezer.com o un ID numérico')
    }

    return str.split('?')[0]
  }

  async function getSession() {
    const home = await client.get(`${BASE_URL}/`, {
      headers: { 'User-Agent': UA }
    })

    const html = typeof home.data === 'string'
      ? home.data
      : String(home.data || '')

    const ticket = html.match(/PAGE_TICKET\s*=\s*"([^"]+)"/)?.[1]

    if (!ticket) {
      throw new Error('No se pudo obtener PAGE_TICKET')
    }

    const cookies = home.headers['set-cookie'] || []
    const cookie = cookies.map(c => c.split(';')[0]).join('; ')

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

    const data = res.data

    if (res.status !== 200 || !data || !data.name) {
      throw new Error(data?.reason || data?.message || `Track no encontrado (HTTP ${res.status})`)
    }

    return {
      name: data.name,
      artist: data.artist,
      album: data.album,
      duration: data.duration,
      releaseDate: data.release_date || null,
      thumbnail: data.thumb || null,
      trackPosition: data.track_position || 1,
      url: data.url || deezerUrl
    }
  }

  async function downloadTrack(deezerUrl, quality = 'MP3_128') {
    const headers = await getSession()
    const track = await getTrackInfo(deezerUrl, headers)

    const payload = new URLSearchParams({
      name: clean(track.name),
      artist: clean(track.artist),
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
          'Referer': `${BASE_URL}/track.php`,
          'Origin': BASE_URL,
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
        }
      }
    )

    const data = res.data

    if (res.status !== 200 || !data?.success || !data?.dlink) {
      throw new Error(data?.reason || data?.message || `No se pudo generar el enlace (HTTP ${res.status})`)
    }

    return {
      title: track.name,
      artist: track.artist,
      album: track.album,
      duration: track.duration,
      releaseDate: track.releaseDate,
      thumbnail: track.thumbnail,
      trackPosition: track.trackPosition,
      quality,
      downloadUrl: data.dlink,
      sourceUrl: track.url
    }
  }

  app.get('/dl/deezer', async (req, res) => {
    try {
      const { url, id, quality = 'MP3_128' } = req.query
      const input = url || id

      if (!input) {
        return res.json({
          status: false,
          message: 'Falta parametro ?url= o ?id='
        })
      }

      if (!QUALITIES.includes(quality)) {
        return res.json({
          status: false,
          message: `Quality inválida. Usa: ${QUALITIES.join(', ')}`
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
        message: err.message
      })
    }
  })
}
