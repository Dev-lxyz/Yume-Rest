
const axios = require('axios')

module.exports = function (app) {
  const API = 'https://api.evogb.org/dl/ytmp3'
  const KEY = 'Putostodos'

  app.get('/download/yta', async (req, res) => {
    try {
      const { url, expire = 60 } = req.query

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

      const download = await axios.get(API, {
        params: {
          url: `https://www.youtube.com/watch?v=${videoId}`,
          key: KEY
        },
        timeout: 60000
      })

      const audio = download.data.data

      if (!download.data.status || !audio?.dl) {
        throw new Error('No se pudo obtener el MP3')
      }

      const FILE = `${req.protocol}://${req.get('host')}/file/yt`

      const file = await axios.get(FILE, {
        params: {
          url: audio.dl,
          expire
        },
        timeout: 60000
      })

      if (!file.data.status || !file.data.data?.dl) {
        throw new Error('No se pudo generar el enlace personalizado')
      }

      return res.json({
        status: true,
        data: {
          title: audio.title,
          size: audio.size || null,
          icon: audio.thumbnail || null,
          dl: file.data.data.dl
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })
}
