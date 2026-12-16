import axios from 'axios'

export default function (app) {
  const API = 'https://api.evogb.org/dl/ytmp3'
  const KEY = 'Putostodos'

  app.get('/dl/ytmp3', async (req, res) => {
    try {
      const { url, expire = 10 } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const videoId = (() => {
        try {
          const u = new URL(url)
          return u.hostname === 'youtu.be'
            ? u.pathname.slice(1)
            : u.searchParams.get('v') || u.pathname.split('/').pop()
        } catch {
          return null
        }
      })()

      if (!videoId || !/^[\w-]{11}$/.test(videoId)) {
        return res.status(400).json({
          status: false,
          message: 'URL de YouTube inválida'
        })
      }

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`
      const BASE = `${req.protocol}://${req.get('host')}`

      const download = await Promise.any([
        (async () => {
          const r = await axios.get(API, {
            params: {
              url: youtubeUrl,
              key: KEY
            },
            timeout: 60000
          })

          const d = r.data?.data

          if (!r.data?.status || !d?.dl) {
            throw new Error('Evogb no pudo obtener el MP3')
          }

          return {
            server: 'server 1',
            title: d.title,
            size: d.size || null,
            icon: d.thumbnail || null,
            duration: Number(d.duration) || 0,
            dl: d.dl
          }
        })(),

        (async () => {
          const r = await axios.get(`http://164.152.123.74:26935/dl/savetube`, {
            params: {
              url: youtubeUrl,
              type: 'audio'
            },
            timeout: 60000
          })

          const d = r.data?.data

          if (!r.data?.status || !d?.dl) {
            throw new Error('SaveTube no pudo obtener el MP3')
          }

          return {
            server: 'server 2',
            title: d.title,
            size: d.size || null,
            icon: d.thumbnail || null,
            duration: Number(d.duration) || 0,
            dl: d.dl
          }
        })()
      ])

      const file = await axios.get(`https://nexus-cloud-3zf2.onrender.com/file`, {
        params: {
          url: download.dl,
          expire,
          direct: false
        },
        timeout: 60000
      })

      if (!file.data?.status || !file.data?.data?.dl) {
        throw new Error('No se pudo generar el enlace personalizado')
      }

      return res.json({
        status: true,
        data: {
          server: download.server,
          title: download.title,
          size: download.size,
          icon: download.icon,
          duration: download.duration,
          dl: file.data.data.dl
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'Ambos servicios fallaron'
      })
    }
  })
}