/*
# Name : YouTube Downloader (Fast banget jir)
# Url : https://www.clipto.com
*/
const axios = require('axios')

async function getYoutubeInfo(youtubeUrl) {
  const response = await axios.post(
    'https://www.clipto.com/api/youtube',
    { url: youtubeUrl },
    {
      headers: {
        'Accept': 'application/json, text/plain, */*',
        'Content-Type': 'application/json'
      }
    }
  )

  return response.data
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

  // GET /download/clipto?url=...
  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await getYoutubeInfo(url)

      if (!data.medias?.length) {
        return res.json({ status: false, message: 'No se encontraron formatos disponibles' })
      }

      const videos = data.medias.filter(m => m.type === 'video')
      const audios = data.medias.filter(m => m.type === 'audio')

      const result = {
        title: data.title,
        duration: data.duration,
        thumbnail: data.thumbnail,
        video: videos
       // audio: audios
      }

      setCache(url, result)

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, message: err.response?.data || err.message })
    }
  })
}
