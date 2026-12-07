// Desarrollado por Ander

const fetch = require('node-fetch')
const crypto = require('crypto')

const SONGFINDER_API = 'https://songfinder.gg/api/recognize/url'

const SF_HEADERS = {
  accept: '*/*',
  'accept-language': 'es-419,es;q=0.9,es-ES;q=0.8,en;q=0.7',
  'content-type': 'application/json',
  origin: 'https://songfinder.gg',
  referer: 'https://songfinder.gg/',
  'sec-ch-ua': '"Not;A=Brand";v="8", "Chromium";v="150", "Microsoft Edge";v="150"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0'
}

function makeToken() {
  return crypto.randomBytes(24).toString('base64url')
}

async function recognizeUrl(audioUrl, startTime = 0) {
  const res = await fetch(SONGFINDER_API, {
    method: 'POST',
    headers: SF_HEADERS,
    body: JSON.stringify({ url: audioUrl, startTime, recaptchaToken: makeToken() })
  })

  const texto = await res.text()
  let json = null
  try { json = JSON.parse(texto) } catch {}

  if (!res.ok) throw new Error(`SongFinder respondió HTTP ${res.status}`)
  if (!json?.success || !json?.track) {
    throw new Error(json?.message || json?.error || 'No se encontró coincidencia')
  }

  const t = json.track
  return {
    title: t.title || '',
    artist: t.artist || '',
    album: t.album || '',
    releaseDate: t.releaseDate || '',
    genre: t.genre || '',
    label: t.label || '',
    coverArt: t.coverArt || '',
    isrc: t.isrc || ''
  }
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // GET /recognize/song?url=...&startTime=0
  app.get('/tools/whatmusic', async (req, res) => {
    try {
      const { url, startTime = 0 } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const key = `${url}|${startTime}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await recognizeUrl(url, parseInt(startTime, 10) || 0)

      setCache(key, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
