const axios = require('axios')

module.exports = function (app) {
  const API_MP4 = 'https://api.evogb.org/dl/ytmp4'
  const KEY = 'Putostodos'

  const getId = (url) => {
    try {
      const u = new URL(url)
      return u.hostname === 'youtu.be'
        ? u.pathname.slice(1)
        : u.searchParams.get('v') || u.pathname.split('/').pop()
    } catch { return null }
  }

  const getSize = async (link) => {
    try {
      const r = await axios.head(link, { timeout: 15000, validateStatus: () => true })
      const len = parseInt(r.headers['content-length'] || '0', 10)
      return len > 0 ? len : null
    } catch { return null }
  }

  app.get('/dl/ytmp4', async (req, res) => {
    try {
      const { url, expire = 10 } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const videoId = getId(url)
      if (!videoId || !/^[\w-]{11}$/.test(videoId)) {
        return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })
      }

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`

      const r = await axios.get(API_MP4, {
        params: { url: youtubeUrl, key: KEY },
        timeout: 60000,
      })

      const d = r.data?.data
      if (!r.data?.status || !d?.dl) {
        return res.status(500).json({ status: false, message: 'Evogb no pudo obtener el MP4' })
      }

      const size = d.size || (await getSize(d.dl))

      const file = await axios.get('https://nexus-cloud-3zf2.onrender.com/file', {
        params: { url: d.dl, expire },
        timeout: 60000,
      })

      if (!file.data?.status || !file.data?.data?.dl) {
        return res.status(500).json({ status: false, message: 'No se pudo generar el enlace personalizado' })
      }

      return res.json({
        status: true,
        data: {
          server: 'server 1',
          title: d.title,
          size,
          icon: d.thumbnail || null,
          duration: Number(d.duration) || 0,
          quality: d.quality || null,
          format: d.format || 'mp4',
          dl: file.data.data.dl,
        },
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message || 'Falló Evogb' })
    }
  })
}