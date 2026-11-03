/*
 * YouTube Downloader (d.ymcdn.org)
 * Base  : https://d.ymcdn.org
 * Route : GET /download/ytdl3
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Linux; Android 16; NX729J) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.7271.123 Mobile Safari/537.36'
  const REGEX_YT = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5,
    headers: {
      'User-Agent': UA,
      'Referer': 'https://id.ytmp3.mobi/'
    }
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

  // ═══════════════════════════════════════════
  //  YTDL
  // ═══════════════════════════════════════════
  async function ytdl(url, format = 'mp3') {
    const match = String(url).match(REGEX_YT)
    if (!match) throw new Error('URL de YouTube inválida')
    const videoId = match[1]

    const fmt = String(format).toLowerCase()
    if (!['mp3', 'mp4'].includes(fmt)) {
      throw new Error('Format debe ser mp3 o mp4')
    }

    // 1. Init
    const initRes = await client.get('https://d.ymcdn.org/api/v1/init', {
      params: { p: 'y', 23: '1llum1n471', _: Math.random() }
    })
    const init = safeJson(initRes.data)
    if (!init?.convertURL) throw new Error('No se pudo iniciar el servidor')

    // 2. Convert
    const convRes = await client.get(init.convertURL, {
      params: { v: videoId, f: fmt, _: Math.random() }
    })
    const convert = safeJson(convRes.data)
    if (!convert) throw new Error('Respuesta de conversión inválida')
    if (!convert.downloadURL) throw new Error('No se devolvió URL de descarga')
    if (!convert.progressURL) {
      // Si no hay progressURL, ya está listo
      return {
        title: convert.title || null,
        format: fmt,
        download_url: convert.downloadURL,
        videoId
      }
    }

    // 3. Polling progreso
    let progress = 0
    let title = convert.title || ''
    let attempts = 0
    const maxAttempts = 20

    while (progress < 3 && attempts < maxAttempts) {
      try {
        const { data } = await client.get(convert.progressURL)
        const status = safeJson(data)
        if (!status) { attempts++; continue }
        if (status.error > 0) throw new Error(`Error del servidor: ${status.error}`)
        progress = status.progress || 0
        if (status.title) title = status.title
        if (progress < 3) {
          attempts++
          await new Promise(r => setTimeout(r, 250))
        }
      } catch (e) {
        if (e.message.includes('Error del servidor')) throw e
        attempts++
        await new Promise(r => setTimeout(r, 250))
      }
    }

    if (attempts >= maxAttempts) throw new Error('Tiempo agotado')

    return {
      title,
      format: fmt,
      download_url: convert.downloadURL,
      videoId
    }
  }

  // ============================
  //  GET /download/ytdl3
  // ============================
  app.get('/download/youtube', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const fmt = String(format).toLowerCase()
      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({
          status: false,
          message: '❀ format debe ser mp3 o mp4'
        })
      }

      const cacheKey = `${url}::${fmt}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      const started = Date.now()
      const data = await ytdl(url, fmt)

      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}