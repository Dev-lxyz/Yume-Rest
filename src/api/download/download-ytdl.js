module.exports = function (app) {
  const axios = require('axios')
  const { CookieJar } = require('tough-cookie')
  const { wrapper } = require('axios-cookiejar-support')
  const { createApiKeyMiddleware } = require('./../../lib/apikey.js')
  const cache = new Map()

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

  function makeClient() {
    const jar = new CookieJar()
    return wrapper(axios.create({
      jar,
      withCredentials: true,
      timeout: 20000,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.9'
      }
    }))
  }

  async function ytdown(url, format = 'mp4', quality = '') {

    const cacheKey = `${url}_${format}_${quality}`

    if (cache.has(cacheKey)) {
      return cache.get(cacheKey)
    }

    const client = makeClient()

    // Paso previo: visitar la home para que el servidor entregue cookies de sesion/cf
    await client.get('https://ytdown.to/', {
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }).catch(() => null) // si falla, seguimos igual e intentamos directo

    const { data } = await client.post(
      'https://app.ytdown.to/proxy.php',
      new URLSearchParams({ url }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': '*/*',
          'Origin': 'https://ytdown.to',
          'Referer': 'https://ytdown.to/'
        }
      }
    )

    const api = data.api

    if (api?.status === 'ERROR') {
      throw new Error(api.message)
    }

    const type = format === 'mp3' || format === 'm4a'
      ? 'audio'
      : 'video'

    let mediaList = api?.mediaItems?.filter(
      v => v.type.toLowerCase() === type
    )

    if (!mediaList || !mediaList.length) {
      throw new Error('Format not found')
    }

    if (quality) {

      mediaList = mediaList.filter(v => {
        const q = String(v.mediaQuality || '').toLowerCase()
        const s = String(v.mediaFileSize || '').toLowerCase()
        const e = String(v.mediaExtension || '').toLowerCase()

        return (
          q.includes(quality.toLowerCase()) ||
          s.includes(quality.toLowerCase()) ||
          e.includes(quality.toLowerCase())
        )
      })

      if (!mediaList.length) {
        throw new Error('Quality not found')
      }
    }

    const media = mediaList[0]

    let attempts = 0
    const maxAttempts = 60 // 60 * 1.5s = 90s tope, evita loop infinito si Cloudflare bloquea el polling

    while (true) {

      attempts++
      if (attempts > maxAttempts) {
        throw new Error('Timeout esperando el archivo (posible bloqueo de Cloudflare)')
      }

      const { data: res, status } = await client.get(media.mediaUrl, {
        headers: {
          'Accept': '*/*',
          'Referer': 'https://ytdown.to/'
        },
        validateStatus: () => true
      })

      if (status === 403) {
        throw new Error('Bloqueado por Cloudflare (403) al consultar el progreso')
      }

      if (res?.error === 'METADATA_NOT_FOUND') {
        throw new Error('Metadata not found')
      }

      if (
        res?.percent === 'Completed' &&
        res?.fileUrl !== 'In Processing...'
      ) {

        const qualities = api.mediaItems.map(v => ({
          type: v.type,
          quality: v.mediaQuality,
          ext: v.mediaExtension,
          size: v.mediaFileSize,
          duration: v.mediaDuration
        }))

        const result = {
          title: api.title,
          description: api.description,
          thumbnail: api.imagePreviewUrl,
          uploader: api.userInfo?.name,
          views: api.mediaStats?.viewsCount,
          duration: media.mediaDuration,
          quality: media.mediaQuality,
          ext: media.mediaExtension,
          size: media.mediaFileSize,
          availableQualities: qualities,
          download: res.fileUrl
        }

        cache.set(cacheKey, result)

        setTimeout(() => {
          cache.delete(cacheKey)
        }, 1000 * 60 * 30)

        return result
      }

      await new Promise(r => setTimeout(r, 1500))
    }
  }

  app.get('/download/ytdl/v2', createApiKeyMiddleware(), async (req, res) => {
    try {

      const {
        url,
        format = 'mp4',
        quality = ''
      } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "Missing parameter 'url'"
        })
      }

      if (!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) {
        return res.status(400).json({
          status: false,
          message: 'Invalid YouTube URL'
        })
      }

      if (!['mp3', 'mp4', 'm4a'].includes(format)) {
        return res.status(400).json({
          status: false,
          message: "Format only mp3, mp4 or m4a"
        })
      }

      const result = await ytdown(url, format, quality)

      res.json({
        status: true,
        format,
        quality,
        result
      })

    } catch (e) {

      const isCloudflareBlock = e.response?.status === 403 || /403|cloudflare/i.test(e.message)

      res.status(isCloudflareBlock ? 502 : 500).json({
        status: false,
        message: isCloudflareBlock
          ? 'El proveedor (ytdown.to) esta bloqueando las peticiones con Cloudflare. Puede requerir resolver el challenge con un navegador real.'
          : e.message
      })

    }
  })
}
