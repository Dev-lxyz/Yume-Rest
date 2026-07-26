const BASE = 'https://p.savenow.to'
const APIKEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222'
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:152.0) Gecko/20100101 Firefox/152.0',
  Accept: '*/*',
  'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://y2down.cc/',
  Origin: 'https://y2down.cc',
}

async function download(url, format = '360') {
  const params = new URLSearchParams({ format, url, apikey: APIKEY })
  const initRes = await fetch(`${BASE}/api/v2/download?${params}`, { headers: HEADERS })
  const initData = await initRes.json()

  if (!initData.success) throw new Error(JSON.stringify(initData))

  const progressUrl = `${BASE}/api/progress?id=${initData.id}`

  const maxAttempts = 60 // ~60s de espera máxima
  let attempts = 0

  while (attempts < maxAttempts) {
    await new Promise((r) => setTimeout(r, 1000))
    const progRes = await fetch(progressUrl, { headers: HEADERS })
    const progData = await progRes.json()

    if (progData.success && progData.download_url) {
      return progData.download_url
    }
    if (progData.success === false) {
      throw new Error(JSON.stringify(progData))
    }
    attempts++
  }

  throw new Error('Timeout esperando el resultado de la descarga.')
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

  // GET /download/savenow?url=...&format=360
  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { url, format = '360' } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const key = `${url}|${format}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const downloadUrl = await download(url, format)

      const result = { download_url: downloadUrl, format }
      setCache(key, result)

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
