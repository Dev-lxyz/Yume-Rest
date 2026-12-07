/**
 * SaveTube (save-tube.com) — YouTube / Shorts / MP3 / MP4
 * Route: GET /dl/savetube?url=...&format=mp3|128|144|240|360|480|720|1080
 *
 * Flujo real (descubierto del JS):
 *   1. GET  https://media.savetube.vip/api/random-cdn       → { cdn }
 *   2. POST https://{cdn}/v2/info  { url }                  → { data: { key, title, thumbnail, duration, video_formats, audio_formats } }
 *   3. POST https://{cdn}/download { downloadType, quality, key } → { data: { downloadUrl } }
 */
const axios = require('axios')

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  const CDN_ENDPOINT = 'https://media.savetube.vip/api/random-cdn'
  const TIMEOUT = 30000

  function isYouTubeUrl(url) {
    try {
      const u = new URL(url)
      const h = u.hostname.toLowerCase().replace(/^www\./, '')
      return h === 'youtube.com' || h === 'youtu.be' || h === 'm.youtube.com' || h === 'music.youtube.com'
    } catch {
      return false
    }
  }

  async function getCdn() {
    const r = await axios.get(CDN_ENDPOINT, {
      headers: { 'user-agent': UA },
      timeout: TIMEOUT,
      validateStatus: () => true
    })
    const cdn = r.data?.cdn
    if (!cdn) throw new Error('No se pudo obtener el CDN de SaveTube')
    return cdn
  }

  async function getInfo(url) {
    const cdn = await getCdn()
    const r = await axios.post(`https://${cdn}/v2/info`, { url }, {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        origin: 'https://save-tube.com',
        referer: 'https://save-tube.com/'
      },
      timeout: TIMEOUT,
      validateStatus: () => true
    })
    if (r.status !== 200 || !r.data || r.data.statusCode) {
      throw new Error(r.data?.message || r.data?.error || `SaveTube /v2/info respondió HTTP ${r.status}`)
    }
    return { cdn, info: r.data }
  }

  async function getDownloadUrl(cdn, { downloadType, quality, key }) {
    const r = await axios.post(`https://${cdn}/download`, { downloadType, quality, key }, {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        origin: 'https://save-tube.com',
        referer: 'https://save-tube.com/'
      },
      timeout: TIMEOUT,
      validateStatus: () => true
    })
    const url = r.data?.data?.downloadUrl
    if (!url) {
      throw new Error(r.data?.message || `SaveTube /download no devolvió downloadUrl (HTTP ${r.status})`)
    }
    return url
  }

  // ============================================================
  // ⬇️ GET /dl/savetube?url=...&format=mp3|720|1080...
  // ============================================================
  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      if (!isYouTubeUrl(url)) {
        return res.status(400).json({
          status: false,
          message: 'URL de YouTube inválida'
        })
      }

      const fmt = String(format).toLowerCase().replace('p', '')
      const isAudio = fmt === 'mp3' || fmt === '128' || fmt === 'audio'

      const { cdn, info } = await getInfo(url)
      const data = info.data || info

      if (!data.key) {
        throw new Error('SaveTube no devolvió la key de descarga')
      }

      let quality, downloadType

      if (isAudio) {
        downloadType = 'audio'
        quality = '128'

        // Si el server expone audio_formats, verificamos que exista
        const audioFormats = data.audio_formats || []
        if (audioFormats.length) {
          const found = audioFormats.find(f => f.quality === quality || f.quality == 128)
          if (found) quality = String(found.quality)
        }
      } else {
        downloadType = 'video'
        const wanted = fmt === '4k' ? '1080' : fmt

        // Buscar la calidad exacta en video_formats
        const videoFormats = data.video_formats || []
        const available = videoFormats.map(f => String(f.quality))

        if (available.length) {
          if (available.includes(wanted)) {
            quality = wanted
          } else {
            // Elegir la más cercana ≤ wanted, si no existe la mayor
            const nums = available.map(Number).filter(n => !isNaN(n)).sort((a, b) => b - a)
            const target = Number(wanted) || 720
            quality = String(nums.find(n => n <= target) || nums[0] || target)
          }
        } else {
          quality = wanted
        }
      }

      const dl = await getDownloadUrl(cdn, { downloadType, quality, key: data.key })

      return res.json({
        status: true,
        data: {
          title: data.title || null,
          thumbnail: data.thumbnail || null,
          duration: data.duration || null,
          quality,
          type: downloadType,
          format: downloadType === 'audio' ? 'mp3' : `mp4 (${quality}p)`,
          size: data[downloadType === 'audio' ? 'audio_formats' : 'video_formats']
            ?.find(f => String(f.quality) === quality)?.size || null,
          dl
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo descargar con SaveTube'
      })
    }
  })

  // ============================================================
  // ℹ️ GET /dl/savetube/info?url=...
  //    Devuelve todas las calidades disponibles (audio + video)
  // ============================================================
  app.get('/dl/savetube/info', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      if (!isYouTubeUrl(url)) {
        return res.status(400).json({
          status: false,
          message: 'URL de YouTube inválida'
        })
      }

      const { info } = await getInfo(url)
      const data = info.data || info

      return res.json({
        status: true,
        data: {
          title: data.title || null,
          thumbnail: data.thumbnail || null,
          duration: data.duration || null,
          key: data.key || null,
          audio: (data.audio_formats || []).map(f => ({
            quality: f.quality,
            label: f.label || `${f.quality}kbps`,
            size: f.size || null,
            ext: f.ext || 'mp3'
          })),
          video: (data.video_formats || []).map(f => ({
            quality: f.quality,
            label: f.label || `${f.quality}p`,
            size: f.size || null,
            ext: f.ext || 'mp4'
          }))
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo obtener info de SaveTube'
      })
    }
  })
}