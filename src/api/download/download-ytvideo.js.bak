module.exports = function (app) {

  const axios = require('axios')

  const CDN_URL = 'https://u.fare.ink/api/upload-url'
  const STORAGES = ['up1', 'b2']

  function randomStorage() {
    return STORAGES[Math.floor(Math.random() * STORAGES.length)]
  }

  function formatDuration(seconds) {
    const s = parseInt(seconds) || 0
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = s % 60

    const parts = []
    if (h > 0) parts.push(`${h} hora${h > 1 ? 's' : ''}`)
    if (m > 0) parts.push(`${m} minuto${m > 1 ? 's' : ''}`)
    if (sec > 0 || parts.length === 0) parts.push(`${sec} segundo${sec !== 1 ? 's' : ''}`)

    return parts.join(', ')
  }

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

  async function uploadToCdn(fileUrl, storage) {
    const { data } = await axios.post(CDN_URL, {
      url: fileUrl,
      storage
    }, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 60000
    })

    if (!data.success) throw new Error('CDN upload failed')
    return data.file
  }

  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { url, format = 'mp4', storage } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      const fmt = (format || 'mp4').toLowerCase()

      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({
          status: false,
          error: "Parametro ?format= invalido, usa 'mp4' o 'mp3'"
        })
      }

      const result = await ytmp4is(url, fmt)

      if (!result.download) {
        throw new Error('No se obtuvo URL de descarga')
      }

      const selectedStorage = storage || randomStorage()
      const cdn = await uploadToCdn(result.download, selectedStorage)

      res.json({
        status: true,
        data: {
          title   : result.title,
          type    : result.type,
          duration: result.duration ? formatDuration(result.duration) : null,
          quality : result.quality || null,
          size    : cdn.size ? `${(cdn.size / 1048576).toFixed(2)} MB` : null,
          dl      : {
            url    : cdn.publicUrl,
            storage: cdn.storage
          }
        }
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.response?.data?.error || err.message
      })
    }
  })

}
