module.exports = function (app) {

  const crypto = require('crypto')

  const SEED_HEX = 'C5D58EF67A7584E4A29F6C35BBC4EB12'
  const KEY_BYTES = Buffer.from(SEED_HEX, 'hex')

  async function getYt360p(youtubeUrl) {
    // 1. Obtener CDN
    const cdnRes = await fetch('https://media.savetube.vip/api/random-cdn')
    const { cdn } = await cdnRes.json()

    // 2. Info del video
    const infoRes = await fetch(`https://${cdn}/v2/info`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Origin': 'https://yt-mp4.net',
        'Referer': 'https://yt-mp4.net/'
      },
      body: JSON.stringify({ url: youtubeUrl })
    })

    const infoJson = await infoRes.json()

    if (!infoJson.status || !infoJson.data) {
      throw new Error(infoJson.message || 'Error al obtener información del video')
    }

    // 3. Desencriptar AES-128-CBC
    const rawBuffer = Buffer.from(infoJson.data, 'base64')
    const iv = rawBuffer.subarray(0, 16)
    const cipherText = rawBuffer.subarray(16)

    const decipher = crypto.createDecipheriv('aes-128-cbc', KEY_BYTES, iv)
    let decrypted = decipher.update(cipherText, null, 'utf8')
    decrypted += decipher.final('utf8')

    const videoData = JSON.parse(decrypted)

    // 4. Buscar 360p o la calidad más baja
    let video360 = null

    for (const v of videoData.video_formats || []) {
      const qKey = v.quality || v.height
      if (qKey === '360' || qKey === 360 || qKey === '360p') {
        let url = v.url
        if (url) url = url + `&title=${encodeURIComponent(videoData.titleSlug)}`
        video360 = {
          quality: '360p',
          resolution: `${v.width || 640}x${v.height || 360}`,
          label: v.label || 'MP4 video',
          url
        }
        break
      }
    }

    if (!video360) {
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
            video360 = {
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
      title    : videoData.title,
      duration : videoData.durationLabel,
      thumbnail: videoData.thumbnail,
      dl    : video360
    }
  }

  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '🎋 Falta parametro ?url='
        })
      }

      const result = await getYt360p(url)

      if (!result.video?.url) {
        return res.json({
          status: false,
          message: 'No se encontró enlace de video disponible'
        })
      }

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}
