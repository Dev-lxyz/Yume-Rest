module.exports = function (app) {

  const axios = require('axios')

  const RYZE_URL = 'https://ryzecodes.xyz/api/scrapers/65/run'
  const RYZE_KEY = 'ryzksi06'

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

  async function ryzeYtdl(url, format = 'video') {
    const { data } = await axios.post(RYZE_URL, {
      input: { url, format }
    }, {
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': RYZE_KEY
      },
      timeout: 30000
    })

    if (!data.success || !data.result?.status) {
      throw new Error(data.result?.error || data.error || 'No se pudo procesar el enlace')
    }

    return data.result
  }

  async function uploadToCdn(fileUrl, storage) {
    const { data } = await axios.post(CDN_URL, {
      url: fileUrl,
      storage
    }, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 60000
    })

    if (!data.success) {
      throw new Error('CDN upload failed')
    }

    return data.file
  }

  app.get('/download/mp4', async (req, res) => {
    try {
      const { url, format = 'video', storage } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      const fmt = (format || 'video').toLowerCase()

      if (!['video', 'audio'].includes(fmt)) {
        return res.json({
          status: false,
          error: "Parametro ?format= invalido, usa 'video' o 'audio'"
        })
      }

      const result = await ryzeYtdl(url, fmt)

      const mediaUrl = fmt === 'audio'
        ? (result.audioUrl || result.videoUrl)
        : (result.videoUrl || result.audioUrl)

      if (!mediaUrl) {
        throw new Error('No se obtuvo URL de media para subir al CDN')
      }

      const selectedStorage = storage || randomStorage()
      const cdn = await uploadToCdn(mediaUrl, selectedStorage)

      res.json({
        status: true,
        data: {
          title: result.title,
          author: result.author,
          duration: formatDuration(result.lengthSeconds),
          format: fmt,
          quality: "360p",
          size: cdn.size ? `${(cdn.size / 1048576).toFixed(2)} MB` : null,
          dl: {
            url: cdn.publicUrl,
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
