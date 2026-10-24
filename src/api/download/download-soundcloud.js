const axios = require('axios')

const BASE_API_URL = 'https://api-v2.soundcloud.com'

const HEADERS = {
  Origin: 'https://soundcloud.com',
  Referer: 'https://soundcloud.com/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
}

// Fallback por si SoundCloud cambia sus scripts otra vez
const FALLBACK_CLIENT_ID = 'iFagfuAuwkp6GbI6M6rA7UMw4LOdqC95'

// Caché en memoria para no scrapear en cada request
let cachedClientId = null
let cacheExpiry = 0

async function getClientID() {
  if (cachedClientId && Date.now() < cacheExpiry) {
    return cachedClientId
  }

  try {
    const { data: html } = await axios.get('https://soundcloud.com', {
      headers: HEADERS,
      timeout: 15000
    })

    // Extrae todas las URLs de scripts del HTML
    const scriptUrls = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m =>
      new URL(m[1], 'https://soundcloud.com').href
    )

    // Acepta client_id:"..." y client_id=...
    const clientIdRegex = /client_id\s*[:=]\s*["']?([a-zA-Z0-9]{32})/i

    for (const url of scriptUrls) {
      try {
        const { data: js } = await axios.get(url, {
          headers: HEADERS,
          timeout: 15000
        })

        const match = js.match(clientIdRegex)
        if (match) {
          cachedClientId = match[1]
          cacheExpiry = Date.now() + 48 * 60 * 60 * 1000 // 48 h
          return cachedClientId
        }
      } catch {
        continue
      }
    }
  } catch (e) {
    console.warn('No se pudo extraer el client_id, usando fallback:', e.message)
  }

  cachedClientId = FALLBACK_CLIENT_ID
  cacheExpiry = Date.now() + 48 * 60 * 60 * 1000
  return cachedClientId
}

async function resolveTrack(url, client_id) {
  const res = await axios.get(`${BASE_API_URL}/resolve`, {
    headers: HEADERS,
    params: { url, client_id }
  })
  return res.data
}

async function resolveStreamUrl(transcodingUrl, trackAuthorization, client_id) {
  const res = await axios.get(transcodingUrl, {
    headers: HEADERS,
    params: {
      client_id,
      track_authorization: trackAuthorization
    }
  })
  return res.data.url
}

module.exports = function (app) {
  app.get('/download/soundcloud', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro url'
        })
      }

      if (!/soundcloud\.com/i.test(url)) {
        return res.status(400).json({
          status: false,
          error: 'URL de SoundCloud inválida'
        })
      }

      const client_id = await getClientID()

      const track = await resolveTrack(url, client_id)

      const transcoding = track.media?.transcodings?.find(
        t => t.format.protocol === 'progressive'
      )

      if (!transcoding) {
        return res.status(404).json({
          status: false,
          message: 'No se encontró audio descargable'
        })
      }

      const streamUrl = await resolveStreamUrl(
        transcoding.url,
        track.track_authorization,
        client_id
      )

      res.json({
        status: true,
        result: {
          id: track.id,
          title: track.title,
          author: track.user?.username,
          author_url: track.user?.permalink_url,
          duration: track.duration,
          artwork: track.artwork_url
            ? track.artwork_url.replace('-large', '-t500x500')
            : null,
          permalink: track.permalink_url,
          download_url: streamUrl
        }
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.response?.data || e.message
      })
    }
  })
}