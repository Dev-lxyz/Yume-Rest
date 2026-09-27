const axios = require('axios')
const { CookieJar } = require('tough-cookie')
const { wrapper } = require('axios-cookiejar-support')

const CONFIG = {
  baseUrl: 'https://downr.org',
  mintEndpoint: '/.netlify/functions/analytics',
  downloadEndpoint: '/.netlify/functions/bbc',
  userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'
}

async function downloadVideo(targetUrl) {
 
  const jar = new CookieJar()
  const client = wrapper(axios.create({
    jar,
    withCredentials: true,
    headers: {
      'User-Agent': CONFIG.userAgent,
      'Accept': '*/*'
    }
  }))

  const mintRes = await client.get(`${CONFIG.baseUrl}${CONFIG.mintEndpoint}`, {
    timeout: 15000
  })

  if (mintRes.status !== 200) {
    throw new Error(`Fallo al mintear la sesion. Status: ${mintRes.status}`)
  }

  const payload = { url: targetUrl }

  const res = await client.post(
    `${CONFIG.baseUrl}${CONFIG.downloadEndpoint}`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        'Origin': CONFIG.baseUrl,
        'Referer': `${CONFIG.baseUrl}/`
      },
      timeout: 60000
    }
  )

  if (!res.data || !res.data.url) {
    if (typeof res.data === 'string' && res.data.includes('retry')) {
      throw new Error('user_retry_required: la cookie de sesion no se propago a tiempo, intenta de nuevo')
    }
    throw new Error('No se encontraron datos del video en la respuesta')
  }

  return res.data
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

  // GET /download/aio/v2?url=...
  app.get('/download/aio/v2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await downloadVideo(url)

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      if (err.response?.status === 403 && err.response.data === 'user_retry_required') {
        return res.json({ status: false, message: 'Sesion no confirmada por el servidor, intenta de nuevo (user_retry_required)' })
      }
      res.json({ status: false, message: err.message })
    }
  })
}
