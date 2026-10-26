/*
 * YouTube 360p Downloader (savetube.vip)
 * Base  : https://media.savetube.vip
 * Route : GET /download/yt360-v2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const SEED_HEX = 'C5D58EF67A7584E4A29F6C35BBC4EB12'
  const KEY_BYTES = Buffer.from(SEED_HEX, 'hex')
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
  })

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  async function get360p(youtubeUrl) {
    // 1. CDN random
    const cdnRes = await client.get('https://media.savetube.vip/api/random-cdn')
    const cdnData = safeJson(cdnRes.data)
    const cdn = cdnData?.cdn
    if (!cdn) throw new Error('No se pudo obtener CDN')

    // 2. Info del video
    const infoRes = await client.post(`https://${cdn}/v2/info`, { url: youtubeUrl }, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        'Origin': 'https://yt-mp4.net',
        'Referer': 'https://yt-mp4.net/'
      }
    })

    const infoJson = safeJson(infoRes.data)
    if (!infoJson?.status || !infoJson?.data) {
      throw new Error(infoJson?.message || 'Error al obtener info del video')
    }

    // 3. Desencriptar AES-128-CBC
    const rawBuffer = Buffer.from(infoJson.data, 'base64')
    const iv = rawBuffer.subarray(0, 16)
    const cipherText = rawBuffer.subarray(16)

    const decipher = crypto.createDecipheriv('aes-128-cbc', KEY_BYTES, iv)
    let decrypted = decipher.update(cipherText, null, 'utf8')
    decrypted += decipher.final('utf8')

    const videoData = JSON.parse(decrypted)

    // 4. Buscar 360p
    let video360 = null

    for (const v of (videoData.video_formats || [])) {
      const q = v.quality || v.height
      if (q === '360' || q === 360 || q === '360p') {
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

    // Fallback: la más baja
    if (!video360) {
      const qualities = (videoData.video_formats || [])
        .map(v => parseInt(v.quality || v.height || 0))
        .filter(q => q > 0)
        .sort((a, b) => a - b)

      if (qualities.length) {
        const lowest = qualities[0]
        for (const v of (videoData.video_formats || [])) {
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
      title: videoData.title,
      duration: videoData.durationLabel,
      thumbnail: videoData.thumbnail,
      video: video360
    }
  }

  // ============================
  //  GET /download/yt360-v2
  // ============================
  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))[A-Za-z0-9_-]{11}/.test(url)) {
        return res.json({ status: false, message: '❀ URL de YouTube inválida' })
      }

      const cached = getCache(url)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await get360p(url)

      if (!data.video || !data.video.url) {
        return res.json({ status: false, message: 'No se encontró enlace de video' })
      }

      setCache(url, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}