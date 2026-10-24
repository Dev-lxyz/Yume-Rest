const axios = require('axios')

const API_BASE = 'https://apiii-xrina.my.id/download/aio2'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

async function fetchAio(url) {
  const { data } = await axios.get(API_BASE, {
    params: { url },
    timeout: 30000,
    headers: { 'user-agent': UA, accept: 'application/json' }
  })

  if (!data?.status || !data?.data?.success) {
    throw new Error(data?.message || 'No se pudo procesar el link')
  }
  return data.data.data
}

const pickAudio = (formats = []) =>
  formats
    .filter((f) => f.kind === 'audio')
    .sort((a, b) => (a.ext === 'mp3' ? -1 : b.ext === 'mp3' ? 1 : 0))

const pickVideos = (formats = []) =>
  formats
    .filter((f) => f.kind === 'video')
    .sort((a, b) => parseInt(b.quality) - parseInt(a.quality))

const pickImages = (formats = []) => formats.filter((f) => f.kind === 'image')

const sizeOf = (f) =>
  (f.description || '').split('·').pop().trim() || null

const metaOf = (d) => ({
  platform: d.platform,
  title: d.title,
  duration: d.durationLabel,
  author: d.author,
  author_avatar: d.authorAvatar,
  thumbnail: d.thumbnailUrl,
  preview: d.previewUrl,
  embed: d.embedUrl,
  stats: d.stats || null,
  source: d.rawUrl
})

const isYt = (u) =>
  /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(u)

module.exports = function (app) {
  /* -------------------- AUDIO -------------------- */
  app.get('/download/yta', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res.status(400).json({ status: false, message: 'Falta el parámetro url' })
      }
      if (!isYt(url)) {
        return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })
      }

      const data = await fetchAio(url)
      const audios = pickAudio(data.formats)
      const images = pickImages(data.formats)

      if (!audios.length) {
        return res.status(404).json({ status: false, message: 'No se encontró audio descargable' })
      }

      res.json({
        status: true,
        result: {
          ...metaOf(data),
          thumbnail_hd: images[0]?.downloadUrl ?? null,
          audio: audios.map((a) => ({
            id: a.id,
            label: a.label,
            quality: a.quality,
            ext: a.ext,
            size: sizeOf(a),
            url: a.downloadUrl
          }))
        }
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.response?.data || e.message
      })
    }
  })
}