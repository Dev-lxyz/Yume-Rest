module.exports = function (app) {
  const fetch = require('node-fetch')

  // ─── Cache 50 minutos ───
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

  function formatDate(dateStr) {
    if (!dateStr || dateStr.length !== 8) return 'Desconocida'
    const year = dateStr.substring(0, 4)
    const month = dateStr.substring(4, 6)
    const day = dateStr.substring(6, 8)
    return `${day}/${month}/${year}`
  }

  function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  function formatViews(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
    return num
  }

  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el paramteo ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ ...cached, cached: true })

      const data = await (await fetch(`https://api.delirius.store/download/ytmp3?url=${url}`)).json()
      if (!data.status) return res.json({ status: false, message: 'Error al descargar' })

      const fileData = await (await fetch(`https://school-anime.onrender.com/upload/youtube?url=${encodeURIComponent(data.data.download)}&expire=10`)).json()

      const result = {
        status: data.status,
        data: {
          title:     data.data.title,
          channel:   data.data.author,
          duration:  formatDuration(data.data.duration || 0),
          views:     formatViews(data.data.views),
          likes:     formatViews(data.data.likes),
          thumbnail: data.data.image,
          format:    data.data.format,
          size:      fileData.data.size_mb,
          download:  fileData.data.dl
        }
      }

      setCache(url, result)

      res.json(result)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
/*
const axios = require('axios')

module.exports = function (app) {

  function convertid(url) {
    const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|embed|watch|shorts)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    const match = url.match(regex)
    return match ? match[1] : null
  }

  async function resolveid(input) {
    const direct = convertid(input)
    if (direct) return direct

    const { data } = await axios.get(
      `https://test.flvto.online/search/?q=${encodeURIComponent(input)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 10)',
          origin: 'https://v5.ytmp4.is',
          referer: 'https://v5.ytmp4.is/'
        },
        timeout: 10000
      }
    )

    if (!data.items || !data.items.length)
      throw new Error('No results found')

    return data.items[0].id
  }

  async function ytmp4is(input, format = 'mp4') {
    const youtube_id = await resolveid(input)
    if (!youtube_id) throw new Error('Invalid yt url or query')

    const { data } = await axios.post(
      'https://ht.flvto.online/converter',
      { id: youtube_id, fileType: format },
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 10)',
          'Content-Type': 'application/json',
          origin: 'https://ht.flvto.online',
          referer: `https://ht.flvto.online/button?url=https://www.youtube.com/watch?v=${youtube_id}&fileType=${format}`
        },
        timeout: 15000
      }
    )

    if (format === 'mp3') {
      return {
        title: data.title,
        type: 'mp3',
        filesize: data.filesize,
        duration: data.duration,
        download: data.link
      }
    }

    if (format === 'mp4') {
      if (!Array.isArray(data.formats) || !data.formats.length)
        throw new Error('No formats found')

      const sorted = data.formats.sort((a, b) => b.height - a.height)
      const selected =
        sorted.find(v => v.qualityLabel === '720p') ||
        sorted[0]

      return {
        title: data.title,
        type: 'mp4',
        quality: selected.qualityLabel,
        download: selected.url
      }
    }
  }

  // 🎬 Endpoint
  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query
      if (!url)
        return res.status(400).json({
          status: false,
          error: 'URL o texto requerido'
        })

      if (!['mp3', 'mp4'].includes(format))
        return res.status(400).json({
          status: false,
          error: 'Formato inválido (mp3/mp4)'
        })

      const result = await ytmp4is(url, format)

      res.json({
        status: true,
        result
      })

    } catch (err) {
      res.status(500).json({
        status: false,
        error: err.message
      })
    }
  })

}
*/