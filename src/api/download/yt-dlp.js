const axios = require('axios')

const API = 'https://api.rifkyshre.biz.id'
const ROUTE = '/scrape/youtube-ytdlp'

async function youtubeDownload(url) {
  try {
    const res = await axios.post(
      `${API}${ROUTE}`,
      { url },
      {
        timeout: 30000,
        validateStatus: () => true,
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://code.rifkyshre.biz.id',
          Referer: 'https://code.rifkyshre.biz.id/',
        },
      },
    )
    const body = res.data
    if (!body?.status) {
      return {
        Status: false,
        Code: body?.code ?? res.status,
        Input: url,
        Result: null,
        Error: body?.error ?? 'Unknown error',
      }
    }
    return { Status: true, Code: body.code, Input: url, Result: body.data }
  } catch (e) {
    return {
      Status: false,
      Code: e.response?.status ?? 500,
      Input: url,
      Result: null,
      Error: e.message ?? String(e),
    }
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

  // GET /download/ytdlp?url=...
  app.get('/download/yt-dlp', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const result = await youtubeDownload(url)

      if (!result.Status) {
        return res.json({ status: false, message: result.Error, code: result.Code })
      }

      setCache(url, result.Result)

      res.json({ status: true, data: result.Result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
