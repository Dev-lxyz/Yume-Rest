/*
  Descarga audio (MP3) y video (MP4) de YouTube
  Calidades MP3: 96, 128, 256, 320 kbps
  Calidades MP4: 144, 240, 360, 720, 1080p
*/

const axios = require('axios')

const qualityvideo = ['144', '240', '360', '720', '1080']
const qualityaudio = ['96', '128', '256', '320']

function convertid(url) {
  const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|embed|watch|shorts)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[&?]|$)/
  const match = url.match(regex)
  return match ? match[1] : null
}

function mapaudioquality(bitrate) {
  if (bitrate == 320) return 0
  if (bitrate == 256) return 1
  if (bitrate == 128) return 4
  if (bitrate == 96) return 5
  return 4
}

async function request(url, data) {
  return axios.post(url, data, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10)',
      'Content-Type': 'application/json',
      origin: 'https://cnvmp3.com',
      referer: 'https://cnvmp3.com/v54'
    },
    timeout: 60000
  })
}

async function cnvmp3(yturl, quality, format = 'mp3') {
  const youtube_id = convertid(yturl)
  if (!youtube_id) throw new Error('URL de YouTube inválida')

  const formatValue = format === 'mp4' ? 0 : 1
  let finalQuality

  if (formatValue === 0) {
    if (!qualityvideo.includes(String(quality))) throw new Error(`Calidad MP4 inválida. Usa: ${qualityvideo.join(', ')}`)
    finalQuality = parseInt(quality)
  } else {
    if (!qualityaudio.includes(String(quality))) throw new Error(`Calidad MP3 inválida. Usa: ${qualityaudio.join(', ')}`)
    finalQuality = mapaudioquality(parseInt(quality))
  }

  const check = await request('https://cnvmp3.com/check_database.php',
    { youtube_id, quality: finalQuality, formatValue })

  if (check.data?.success) {
    return {
      title: check.data.data.title,
      download: check.data.data.server_path
    }
  }

  const yturlfull = `https://www.youtube.com/watch?v=${youtube_id}`

  const viddata = await request('https://cnvmp3.com/get_video_data.php',
    { url: yturlfull, token: '1234' })

  if (viddata.data.error) throw new Error(viddata.data.error)
  const title = viddata.data.title

  const download = await request('https://cnvmp3.com/download_video_ucep.php',
    { url: yturlfull, quality: finalQuality, title, formatValue })

  if (download.data.error) throw new Error(download.data.error)

  const finalLink = download.data.download_link

  await request('https://cnvmp3.com/insert_to_database.php',
    { youtube_id, server_path: finalLink, quality: finalQuality, title, formatValue }).catch(() => {})

  return { title, download: finalLink }
}

module.exports = function (app) {

  // GET /download/cnvmp3?url=...&format=mp3|mp4&quality=128
  app.get('/download/cnvmp3.php', async (req, res) => {
    try {
      const { url, format = 'mp3', quality } = req.query

      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!['mp3', 'mp4'].includes(format)) return res.json({ status: false, message: '🍡 format debe ser mp3 o mp4' })
      if (!convertid(url)) return res.json({ status: false, message: '🍡 URL de YouTube invalida' })

      const defaultQuality = format === 'mp4' ? '360' : '128'
      const finalQualityArg = format === 'mp4'
        ? (qualityvideo.includes(String(quality)) ? quality : defaultQuality)
        : (qualityaudio.includes(String(quality)) ? quality : defaultQuality)

      const result = await cnvmp3(url, finalQualityArg, format)

      if (!result?.download) return res.json({ status: false, message: 'No se obtuvo enlace de descarga' })

      res.json({
        status: true,
        data: {
          title: result.title || 'Sin titulo',
          format,
          quality: format === 'mp3' ? `${finalQualityArg} kbps` : `${finalQualityArg}p`,
          download: result.download
        }
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
