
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

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`
      let result
      let primaryError

      try {
        const r = await axios.get(API_SAVETUBE, {
          params: {
            url: youtubeUrl,
            format
          },
          timeout: TIMEOUT
        })

        if (!r.data?.status || !r.data?.data?.dl) {
          throw new Error(r.data?.message || 'SaveTube no pudo descargar el video')
        }

        const d = r.data.data

        result = {
          server: 'server 2',
          title: d.title || null,
          author: d.author || d.author_name || null,
          duration: d.duration || null,
          thumbnail: d.thumbnail || d.thumbnail_url || null,
          quality: d.quality || d.label || null,
          format: d.format || d.extension || 'mp4',
          size: d.size || await getSize(d.downloadUrl || d.dl),
          filename: d.filename || null,
          dl: d.dl
        }
      } catch (error) {
        primaryError = error

        const r = await axios.get(API_MP4, {
          params: {
            url: youtubeUrl,
            key: KEY
          },
          timeout: TIMEOUT
        })

        if (!r.data?.status || !r.data?.data?.dl) {
          throw new Error(r.data?.message || 'Evogb no pudo descargar el video')
        }

        const d = r.data.data

        const cloud = await axios.get(API_CLOUD, {
          params: {
            url: d.dl,
            expire
          },
          timeout: TIMEOUT
        })

        if (!cloud.data?.status || !cloud.data?.data?.dl) {
          throw new Error(cloud.data?.message || 'Nexus Cloud no pudo generar el enlace')
        }

        result = {
          server: 'server 1',
          title: d.title || null,
          author: d.author || d.author_name || null,
          duration: d.duration || null,
          thumbnail: d.thumbnail || d.thumbnail_url || null,
          quality: d.quality || null,
          format: d.format || 'mp4',
          size: d.size || await getSize(d.dl),
          filename: d.filename || null,
          dl: cloud.data.data.dl
        }
      }

      return res.json({
        status: true,
        data: {
          id: videoId,
          ...result,
          time_ms: Date.now() - start
        }
      })

    } catch (error) {
      return res.status(500).json({
        status: false,
        message: 'Fallaron los dos servidores',
        errors: [
          {
            server: '1',
            message: error.primaryError?.message || null
          },
          {
            server: '2',
            message: error.message,
            code: error.code || null,
            httpStatus: error.response?.status || null
          }
        ],
        time_ms: Date.now() - start
      })
    }
  })
}
