
const axios = require('axios')

module.exports = function (app) {
  const API = 'https://api.evogb.org/dl/ytmp3'
  const KEY = 'Putostodos'
  const PLAYER_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8'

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

      const [player, download] = await Promise.all([
        axios.post(`https://www.youtube.com/youtubei/v1/player?key=${PLAYER_KEY}`, {
          videoId,
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: '2.20240111.09.00'
            }
          }
        }, {
          timeout: 20000,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0'
          }
        }),

        axios.get(API, {
          params: {
            url: `https://www.youtube.com/watch?v=${videoId}`,
            key: KEY
          },
          timeout: 60000
        })
      ])

      const d = player.data.videoDetails || {}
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

      const f = file.data.data

      return res.json({
        status: true,
        data: {
          id: f.id,
          title: d.title || audio.title,
          thumbnail: d.thumbnail?.thumbnails?.at(-1)?.url || audio.thumbnail,
          author: d.author || null,
          channelId: d.channelId || null,
          duration: Number(d.lengthSeconds || audio.duration) || 0,
          views: Number(d.viewCount) || 0,
          likes: null,
          likes_public: false,
          quality: audio.quality || '128kbps',
          size: audio.size || null,
          type: 'audio',
          format: 'mp3',
          dl: f.dl,
          info: f.info,
          mode: f.mode,
          status: f.status,
          expire_at: f.expire_at,
          expire_minutes: f.expire_minutes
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
