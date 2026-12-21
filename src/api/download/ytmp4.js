
import axios from 'axios'

export default function (app) {
  const API_MP4 = 'https://api.evogb.org/dl/ytmp4'
  const API_SAVETUBE = 'http://170.205.28.210:26935/dl/savetube'
  const API_CLOUD = 'https://nexus-cloud-3zf2.onrender.com/file'
  const KEY = 'Putostodos'
  const PLAYER_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8'

  const getId = url => {
    try {
      const u = new URL(url)

      return u.hostname === 'youtu.be'
        ? u.pathname.slice(1)
        : u.searchParams.get('v') || u.pathname.split('/').pop()
    } catch {
      return null
    }
  }

  const getMetadata = async videoId => {
    const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`

    const [oembedRes, playerRes] = await Promise.all([
      axios.get('https://www.youtube.com/oembed', {
        params: {
          url: youtubeUrl,
          format: 'json'
        },
        headers: {
          'User-Agent': 'Mozilla/5.0'
        },
        timeout: 10000
      }),

      axios.post(
        `https://www.youtube.com/youtubei/v1/player?key=${PLAYER_KEY}`,
        {
          context: {
            client: {
              hl: 'es',
              gl: 'PE',
              clientName: 'WEB',
              clientVersion: '2.20260101.00.00'
            },
            request: {
              useSsl: true
            }
          },
          videoId
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0',
            Origin: 'https://www.youtube.com',
            Referer: 'https://www.youtube.com/'
          },
          timeout: 10000
        }
      )
    ])

    const oembed = oembedRes.data
    const player = playerRes.data

    const seconds = Number(player?.videoDetails?.lengthSeconds || 0)

    return {
      title: oembed.title || player?.videoDetails?.title || null,
      author: oembed.author_name || player?.videoDetails?.author || null,
      author_url: oembed.author_url || null,
      thumbnail: oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: seconds
        ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
        : null,
      seconds
    }
  }

  const getSize = async link => {
    try {
      const r = await axios.head(link, {
        timeout: 15000,
        maxRedirects: 5,
        validateStatus: () => true
      })

      const len = parseInt(r.headers['content-length'] || '0', 10)

      return len > 0 ? len : null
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
          message: 'Falta ?url='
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
          message: 'Servidor inválido. Usa server=1 o server=2'
        })
      }

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`

      // Metadata única para ambos servidores
      const metadata = await getMetadata(videoId)

      let downloadUrl = null
      let size = null
      let quality = null
      let fileFormat = 'mp4'
      let filename = null
      let selectedServer = null

      if (String(server) === '1') {
        // SERVER 1: EVOGB + NEXUS CLOUD

        const r = await axios.get(API_MP4, {
          params: {
            url: youtubeUrl,
            key: KEY
          },
          timeout: 60000
        })

        const d = r.data?.data

        if (!r.data?.status || !d?.dl) {
          return res.status(500).json({
            status: false,
            message: 'Evogb no pudo obtener el MP4',
            response: r.data
          })
        }

        size = d.size || await getSize(d.dl)
        quality = d.quality || null
        fileFormat = d.format || 'mp4'

        // Solo el servidor 1 utiliza Nexus Cloud
        const cloud = await axios.get(API_CLOUD, {
          params: {
            url: d.dl,
            expire
          },
          timeout: 60000
        })

        if (!cloud.data?.status || !cloud.data?.data?.dl) {
          return res.status(500).json({
            status: false,
            message: 'No se pudo generar el enlace personalizado',
            response: cloud.data
          })
        }

        downloadUrl = cloud.data.data.dl
        selectedServer = 'server 1'

      } else {
        // SERVER 2: SAVETUBE
        // No utiliza Nexus Cloud porque ya devuelve tu enlace /stream

        const r = await axios.get(API_SAVETUBE, {
          params: {
            url: youtubeUrl,
            format
          },
          timeout: 60000
        })

        const d = r.data?.data

        if (!r.data?.status || !d?.dl) {
          return res.status(500).json({
            status: false,
            message: 'SaveTube no pudo obtener el MP4',
            response: r.data
          })
        }

        size = d.size || await getSize(d.downloadUrl)
        quality = d.quality || d.label || null
        fileFormat = d.format || d.extension || 'mp4'
        filename = d.filename || null

        // Enlace directo de tu convertidor
        downloadUrl = d.dl
        selectedServer = 'server 2'
      }

      return res.json({
        status: true,
        data: {
          server: selectedServer,
          id: videoId,
          url: youtubeUrl,
          title: metadata.title,
          author: metadata.author,
          author_url: metadata.author_url,
          thumbnail: metadata.thumbnail,
          duration: metadata.duration,
          size,
          quality,
          format: fileFormat,
          filename,
          dl: downloadUrl,
          time_ms: Date.now() - start
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        error: {
          message: err.message || 'Error al obtener el video',
          code: err.code || null,
          httpStatus: err.response?.status || null,
          response: err.response?.data || null
        }
      })
    }
  })
}
