module.exports = function (app) {

  const axios = require('axios')

  const RYZE_URL = 'https://ryzecodes.xyz/api/scrapers/65/run'
  const RYZE_KEY = 'ryzksi06'

  const CDN_URL = 'https://u.fare.ink/api/upload-url'
  const STORAGES = ['up1', 'b2']

  function randomStorage() {
    return STORAGES[Math.floor(Math.random() * STORAGES.length)]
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
          duration: result.lengthSeconds,
          format: fmt,
          quality: "360p",
          dl: {
            url: cdn.publicUrl,
            filename: cdn.filename,
            size: cdn.size ? `${(cdn.size / 1048576).toFixed(2)} MB` : null,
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
