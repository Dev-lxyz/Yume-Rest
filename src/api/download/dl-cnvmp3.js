/**
 * YouTube Downloader (cnvmp3.com)
 * Base  : https://cnvmp3.com
 * Route : GET /download/cnvmp3
 *
 * Creator : @Nijuxi - Bōwie Stōhl
 * * Do not remove the creator's watermark, please respect the creator.
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 */

module.exports = function (app) {
  const axios = require('axios')

  const CREATOR = '@Nijuxi - Bōwie Stōhl'
  const BASE_URL = 'https://cnvmp3.com'

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'es-ES,es;q=0.9',
    'Origin': 'https://cnvmp3.com',
    'Referer': 'https://cnvmp3.com/v55',
    'Sec-Ch-Ua': '"Not_A Brand";v="8", "Chromium";v="120"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin'
  }

  const AUDIO_QUALITY_MAP = { 320: 0, 256: 1, 128: 4, 96: 5 }
  const VIDEO_QUALITY_MAP = { 360: 360, 480: 480, 720: 720 }

  const client = axios.create({
    timeout: 60000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  // ===== Helpers reemplazan YouFetch =====

  function extractVideoId(url) {
    return url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  function toSize(bytes) {
    if (!bytes || isNaN(bytes)) return null
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB'
    return Math.round(bytes / 1024) + ' KB'
  }

  // Valida que sea un MP4 (magic bytes ftyp)
  function checkMp4(buffer) {
    if (!buffer || buffer.length < 12) return false
    // Los primeros 4 bytes son size, los siguientes 4 son "ftyp"
    const sig = buffer.slice(4, 8).toString('ascii')
    return sig === 'ftyp'
  }

  // Obtener info del video con técnica de ytInitialPlayerResponse
  async function getInfo(url) {
    const videoId = extractVideoId(url)
    if (!videoId) throw new Error('Invalid YouTube URL')

    const mobileUrl = `https://m.youtube.com/watch?v=${videoId}`
    const res = await client.get(mobileUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36'
      }
    })
    const html = typeof res.data === 'string' ? res.data : String(res.data)

    const m = html.match(/ytInitialPlayerResponse\s*=\s*({.*?});/s)
    if (!m) throw new Error('No se pudo extraer info del video')

    let player
    try { player = JSON.parse(m[1]) } catch { throw new Error('JSON parse error') }

    const details = player.videoDetails || {}
    const durationSeconds = parseInt(details.lengthSeconds || '0')
    const minutes = Math.floor(durationSeconds / 60)
    const seconds = durationSeconds % 60

    return {
      title: details.title || 'Unknown',
      thumbnail: details.thumbnail?.thumbnails?.slice(-1)[0]?.url || null,
      duration: durationSeconds,
      duration_string: `${minutes}:${String(seconds).padStart(2, '0')}`,
      channel: details.author || 'Unknown'
    }
  }

  async function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ===== Core =====

  async function request(endpoint, data, retries = 3) {
    for (let i = 0; i < retries; i++) {
      try {
        const res = await client.post(`${BASE_URL}/${endpoint}`, data, { headers: HEADERS })
        return safeJson(res.data)
      } catch (error) {
        if (i === retries - 1) throw error
        await new Promise(r => setTimeout(r, 2000 * (i + 1)))
      }
    }
  }

  async function fetchAsBuffer(url) {
    const cleanUrl = url.replace(/&/g, '%26').replace(/#/g, '%23').replace(/\+/g, '%2B')
    const res = await axios.get(cleanUrl, {
      responseType: 'arraybuffer',
      timeout: 120000,
      headers: {
        'User-Agent': HEADERS['User-Agent'],
        Referer: 'https://cnvmp3.com/',
        Accept: 'video/mp4,video/*;q=0.9,*/*;q=0.8'
      }
    })
    return Buffer.from(res.data)
  }

  // ============================
  //  GET /download/cnvmp3
  // ============================
  app.get('/download/cnvmp3', async (req, res) => {
    try {
      const {
        url,
        type = 'video',
        quality = '360',
        force = '0',
        download = '0'
      } = req.query

      if (!url) {
        return res.json({
          creator: CREATOR,
          status: false,
          msg: '❀ Falta parametro ?url='
        })
      }

      const videoId = extractVideoId(url)
      if (!videoId) {
        return res.json({
          creator: CREATOR,
          status: false,
          msg: 'Invalid YouTube URL'
        })
      }

      const started = Date.now()

      // Info del video
      let info
      try {
        info = await getInfo(url)
      } catch (e) {
        return res.json({
          creator: CREATOR,
          status: false,
          msg: 'Error obteniendo info: ' + e.message
        })
      }

      const formatValue = type === 'audio' ? 1 : 0

      // Construir lista de calidades a intentar
      let qualitiesToTry
      if (type === 'audio') {
        const bitrate = parseInt(quality)
        const qValue = AUDIO_QUALITY_MAP[bitrate] || 4
        qualitiesToTry = [{ label: `${bitrate}kbps`, value: qValue }]
      } else {
        let reqQ = parseInt(quality)
        if (![360, 480, 720].includes(reqQ)) reqQ = 360

        let arr
        if (force === '1') arr = [reqQ]
        else if (reqQ === 720) arr = [720, 480, 360]
        else if (reqQ === 480) arr = [480, 720, 360]
        else arr = [360, 480, 720]

        qualitiesToTry = arr.map(q => ({ label: `${q}p`, value: VIDEO_QUALITY_MAP[q] }))
      }

      // Intentar cada calidad
      let result = null
      let lastError = null

      for (const q of qualitiesToTry) {
        try {
          // 1. Check cache
          const checkData = {
            youtube_id: videoId,
            quality: q.value,
            formatValue
          }

          let downloadUrl = null
          let fromCache = false

          try {
            const checkResult = await request('check_database.php', checkData)
            if (checkResult?.success && checkResult?.data?.server_path) {
              downloadUrl = checkResult.data.server_path
              fromCache = true
            }
          } catch (_) {}

          // 2. Si no está en cache, generar
          if (!downloadUrl) {
            const videoInfo = await request('get_video_data.php', { url: `https://www.youtube.com/watch?v=${videoId}`, token: '1234' })
            if (videoInfo?.error) throw new Error(videoInfo.error)

            const title = videoInfo?.title || info.title || 'Video'

            const dlResult = await request('download_video_ucep.php', {
              url: `https://www.youtube.com/watch?v=${videoId}`,
              quality: q.value,
              title,
              formatValue
            })

            if (dlResult?.error) {
              if (dlResult.errorType === 4) throw new Error('Video too long to download')
              throw new Error(dlResult.error)
            }

            downloadUrl = dlResult.download_link
            if (!downloadUrl) throw new Error('No download link devuelto')

            // Guardar en cache de cnvmp3
            try {
              await request('insert_to_database.php', {
                youtube_id: videoId,
                server_path: downloadUrl,
                quality: q.value,
                title,
                formatValue
              })
            } catch (_) {}
          }

          result = {
            quality: q.label,
            downloadUrl,
            fromCache
          }
          break

        } catch (e) {
          lastError = e
          if (force === '1') throw e
          continue
        }
      }

      if (!result) {
        return res.json({
          creator: CREATOR,
          status: false,
          msg: lastError?.message || `Failed to download with ${quality}${type === 'audio' ? 'kbps' : 'p'} quality`
        })
      }

      // Si el usuario quiere el archivo binario directamente
      if (download === '1') {
        try {
          const buffer = await fetchAsBuffer(result.downloadUrl)
          const ext = type === 'audio' ? '.mp3' : '.mp4'
          const filename = (info.title || 'video').replace(/[^\w\s\-.]/g, '_') + ext

          res.setHeader('Content-Type', type === 'audio' ? 'audio/mpeg' : 'video/mp4')
          res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
          res.setHeader('Content-Length', buffer.length)
          return res.send(buffer)
        } catch (e) {
          return res.json({
            creator: CREATOR,
            status: false,
            msg: 'Error descargando buffer: ' + e.message
          })
        }
      }

      // Respuesta JSON normal
      res.json({
        creator: CREATOR,
        status: true,
        title: info.title,
        thumbnail: info.thumbnail,
        duration: `${info.duration} ( ${info.duration_string} )`,
        channel: info.channel,
        data: {
          filename: info.title + (type === 'audio' ? '.mp3' : '.mp4'),
          extension: type === 'audio' ? '.mp3' : '.mp4',
          quality: result.quality,
          downloadUrl: result.downloadUrl,
          fromCache: result.fromCache
        },
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        creator: CREATOR,
        status: false,
        msg: err.message
      })
    }
  })

}