/*
✎ Name : aio
✎ URL : https://mediadownloader.web.id
*/

const axios = require('axios')

async function mediaDownloader(targetUrl) {
  if (!targetUrl) {
    throw new Error('URL de destino es obligatoria')
  }
  const endpoint = 'https://mediadownloader.web.id/api/download'

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Content-Type': 'application/json',
    'Referer': 'https://mediadownloader.web.id/',
    'Origin': 'https://mediadownloader.web.id',
    'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin'
  }

  const payload = { url: targetUrl }

  try {
    const response = await axios.post(endpoint, payload, { headers, timeout: 30000 })

    const resData = response.data

    if (!resData || !resData.success || !resData.result) {
      throw new Error('Respuesta del servidor vacia o invalida')
    }

    const res = resData.result
    const mediaItems = []

    if (Array.isArray(res.downloads)) {
      res.downloads.forEach((dl) => {
        mediaItems.push({
          label: dl.label || 'Media',
          url: dl.url,
          quality: dl.quality || 'Default',
          type: dl.type || 'media',
          ext: dl.ext || 'mp4'
        })
      })
    }

    return {
      title: res.title || res.description || 'Sin titulo',
      platform: res.platform || 'Unknown',
      owner: res.owner || null,
      duration: res.duration || null,
      thumbnail: res.thumbnail || null,
      totalMedia: mediaItems.length,
      medias: mediaItems
    }

  } catch (error) {
    if (error.response) {
      const status = error.response.status
      const serverMessage = error.response.data?.message || error.response.data?.error || error.response.statusText
      throw new Error(`Error del servidor (${status}): ${serverMessage}`)
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor')
    } else {
      throw new Error(`Error de scraping: ${error.message}`)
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

  // GET /download/aio/v2?url=...
  app.get('/download/aio/v2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await mediaDownloader(url)

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
