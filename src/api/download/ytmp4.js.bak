
import axios from 'axios'

export default function (app) {
  const API_MP4 = 'https://api.evogb.org/dl/ytmp4'
  const API_SAVETUBE = 'http://170.205.28.210:26935/dl/savetube'
  const API_CLOUD = 'https://nexus-cloud-3zf2.onrender.com/file'
  const KEY = 'Putostodos'
  const TIMEOUT = 120000

  const getId = url => {
    try {
      const u = new URL(url)
      if (u.hostname.includes('youtu.be')) return u.pathname.slice(1)
      return u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop()
    } catch {
      return null
    }
  }

  const getSize = async url => {
    try {
      const r = await axios.head(url, { timeout: TIMEOUT })
      const size = Number(r.headers['content-length'])
      if (!size) return null

      return size >= 1024 ** 3
        ? `${(size / 1024 ** 3).toFixed(2)} GB`
        : size >= 1024 ** 2
          ? `${(size / 1024 ** 2).toFixed(2)} MB`
          : `${(size / 1024).toFixed(2)} KB`
    } catch {
      return null
    }
  }

  app.get('/dl/ytmp4', async (req, res) => {
    const start = Date.now()

    try {
      const {
        url,
        server = '1',
        expire = 10,
        format = '720p'
      } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro url'
        })
      }

      const videoId = getId(url)

      if (!videoId || !/^[\w-]{11}$/.test(videoId)) {
        return res.status(400).json({
          status: false,
          message: 'URL de YouTube inválida'
        })
      }

      if (!['1', '2'].includes(String(server))) {
        return res.status(400).json({
          status: false,
          message: 'Servidor inválido. Usa 1 o 2'
        })
      }

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`

      let d
      let downloadUrl
      let size = null
      let quality = null
      let fileFormat = 'mp4'
      let filename = null

      if (String(server) === '1') {
        const r = await axios.get(API_MP4, {
          params: { url: youtubeUrl, key: KEY },
          timeout: TIMEOUT
        })

        if (!r.data?.status || !r.data?.data?.dl) {
          throw new Error(r.data?.message || 'El servidor 1 no pudo descargar el video')
        }

        d = r.data.data

        quality = d.quality || null
        fileFormat = d.format || 'mp4'
        size = d.size || await getSize(d.dl)
        filename = d.filename || null

        const cloud = await axios.get(API_CLOUD, {
          params: { url: d.dl, expire },
          timeout: TIMEOUT
        })

        if (!cloud.data?.status || !cloud.data?.data?.dl) {
          throw new Error(cloud.data?.message || 'Nexus Cloud no pudo generar el enlace')
        }

        downloadUrl = cloud.data.data.dl
      } else {
        const r = await axios.get(API_SAVETUBE, {
          params: { url: youtubeUrl, format },
          timeout: TIMEOUT
        })

        if (!r.data?.status || !r.data?.data?.dl) {
          throw new Error(r.data?.message || 'El servidor 2 no pudo descargar el video')
        }

        d = r.data.data

        quality = d.quality || d.label || null
        fileFormat = d.format || d.extension || 'mp4'
        size = d.size || await getSize(d.downloadUrl || d.dl)
        filename = d.filename || null
        downloadUrl = d.dl
      }

      return res.json({
        status: true,
        data: {
          server: `server ${server}`,
          id: videoId,
          title: d.title || null,
          author: d.author || d.author_name || null,
          duration: d.duration || null,
          thumbnail: d.thumbnail || d.thumbnail_url || null,
          quality,
          format: fileFormat,
          size,
          filename,
          dl: downloadUrl,
          time_ms: Date.now() - start
        }
      })
    } catch (error) {
      return res.status(500).json({
        status: false,
        message: error.message,
        code: error.code || null,
        httpStatus: error.response?.status || null,
        response: error.response?.data || null,
        time_ms: Date.now() - start
      })
    }
  })
}
