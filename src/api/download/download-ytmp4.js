/*
 * Created by : febry.is-a.dev
 * GitHub     : vandebry10-star
 * Date       : 13-07-2026
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const seedHex = 'C5D58EF67A7584E4A29F6C35BBC4EB12'
  const keyBytes = Buffer.from(seedHex, 'hex')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

  async function getYt360p(youtubeUrl) {
    const started = Date.now()

    // 1. Obtener CDN
    const cdnRes = await axios.get('https://media.savetube.vip/api/random-cdn', {
      timeout: 15000,
      headers: { 'User-Agent': UA }
    })
    const cdn = cdnRes.data?.cdn
    if (!cdn) throw new Error('No se pudo obtener CDN')

    // 2. Solicitar info del video
    const infoRes = await axios.post(
      `https://${cdn}/v2/info`,
      { url: youtubeUrl },
      {
        timeout: 20000,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': UA,
          'Origin': 'https://yt-mp4.net',
          'Referer': 'https://yt-mp4.net/'
        }
      }
    )

    const infoJson = infoRes.data
    if (!infoJson?.status || !infoJson?.data) {
      throw new Error(infoJson?.message || 'Error al obtener información del video')
    }

    // 3. Desencriptar AES-128-CBC
    const rawBuffer = Buffer.from(infoJson.data, 'base64')
    const iv = rawBuffer.subarray(0, 16)
    const cipherText = rawBuffer.subarray(16)

    const decipher = crypto.createDecipheriv('aes-128-cbc', keyBytes, iv)
    let decrypted = decipher.update(cipherText, null, 'utf8')
    decrypted += decipher.final('utf8')

    const videoData = JSON.parse(decrypted)

    // 4. Buscar SOLO 360p
    let download = null

    for (const v of videoData.video_formats || []) {
      const qKey = v.quality || v.height
      if (qKey === '360' || qKey === 360 || qKey === '360p') {
        let url = v.url
        if (url) url = url + `&title=${encodeURIComponent(videoData.titleSlug)}`

        download = {
          quality: '360p',
          resolution: `${v.width || 640}x${v.height || 360}`,
          label: v.label || 'MP4 video',
          url
        }
        break
      }
    }

    // Fallback: la calidad más baja disponible
    if (!download) {
      const availableQualities = (videoData.video_formats || [])
        .map(v => parseInt(v.quality || v.height || 0))
        .filter(q => q > 0)
        .sort((a, b) => a - b)

      if (availableQualities.length > 0) {
        const lowest = availableQualities[0]
        for (const v of videoData.video_formats || []) {
          if (parseInt(v.quality || v.height) === lowest) {
            let url = v.url
            if (url) url = url + `&title=${encodeURIComponent(videoData.titleSlug)}`

            download = {
              quality: `${lowest}p`,
              resolution: `${v.width || 640}x${v.height || lowest}`,
              label: v.label || `MP4 video ${lowest}p`,
              url
            }
            break
          }
        }
      }
    }

    return {
      title: videoData.title,
      duration: videoData.durationLabel,
      thumbnail: videoData.thumbnail,
      download,
      time_ms: Date.now() - started
    }
  }

  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const data = await getYt360p(url)

      if (!data.video360 || !data.video360.url) {
        return res.json({
          status: false,
          message: 'No se encontró enlace de descarga.',
          data
        })
      }

      res.json({
        status: true,
        data
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}