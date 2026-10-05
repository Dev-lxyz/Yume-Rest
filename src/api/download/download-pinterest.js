/*
 * Pinterest Downloader
 * Route : GET /download/pinterest
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1'
  const UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 20000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ─── Múltiples patrones para video (Pinterest cambia seguido) ───
  function extractVideo(html) {
    const patterns = [
      /"contentUrl"\s*:\s*"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+\.mp4)"/,
      /"url"\s*:\s*"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+\.mp4)"/,
      /"videoUrl"\s*:\s*"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+)"/,
      /"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+\.mp4)"/,
      /"contentUrl"\s*:\s*"(https:\/\/[^"]+\.mp4)"/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return m[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/')
    }
    return null
  }

  // ─── Múltiples patrones para imagen ───
  function extractImage(html) {
    const patterns = [
      /"imageSpec_736x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/736x\/[^"]+)"/,
      /"imageSpec_564x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/564x\/[^"]+)"/,
      /"imageSpec_474x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/474x\/[^"]+)"/,
      /"orig"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/,
      /"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/,
      /"(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/,
      /"(https:\/\/i\.pinimg\.com\/[^"\s]+\.(?:jpg|jpeg|png|webp))"/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return m[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/')
    }
    return null
  }

  function extractTitle(html) {
    const patterns = [
      /<meta\s+property="og:title"\s+content="([^"]+)"/i,
      /<meta\s+name="twitter:title"\s+content="([^"]+)"/i,
      /"name"\s*:\s*"([^"]+)"/,
      /<title>([^<]+)<\/title>/i
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return decodeHtml(m[1])
    }
    return null
  }

  function extractAuthor(html) {
    const patterns = [
      /"fullName"\s*:\s*"([^"]+)"[^}]*?"username"\s*:\s*"([^"]+)"/,
      /"username"\s*:\s*"([^"]+)"/,
      /<meta\s+property="og:site_name"\s+content="([^"]+)"/i
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return { name: decodeHtml(m[1]), username: m[2] ? decodeHtml(m[2]) : null }
    }
    return { name: null, username: null }
  }

  function extractThumbnail(html) {
    const patterns = [
      /<meta\s+property="og:image"\s+content="([^"]+)"/i,
      /"imageSpec_236x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/236x\/[^"]+)"/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return m[1].replace(/\\u002F/g, '/')
    }
    return null
  }

  function decodeHtml(s) {
    return String(s || '')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\\u002F/g, '/')
      .replace(/\\\//g, '/')
      .trim()
  }

  // ─── Resolver pin.it y obtener HTML ───
  async function fetchPinterest(url) {
    // Intento 1: mobile UA
    let res = await client.get(url, {
      headers: {
        'User-Agent': UA_MOBILE,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    })

    let html = typeof res.data === 'string' ? res.data : String(res.data)

    // Si no encontramos nada, reintenta con desktop UA
    if (!extractVideo(html) && !extractImage(html)) {
      res = await client.get(url, {
        headers: {
          'User-Agent': UA_DESKTOP,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      })
      html = typeof res.data === 'string' ? res.data : String(res.data)
    }

    return { html, finalUrl: res.request?.res?.responseUrl || url }
  }

  async function pinterestDl(url) {
    if (!/pin\.it|pinterest\.[a-z.]+/i.test(url)) {
      throw new Error('URL debe ser de Pinterest o pin.it')
    }

    const { html, finalUrl } = await fetchPinterest(url)

    const video = extractVideo(html)
    const image = extractImage(html)

    if (!video && !image) {
      throw new Error('No se encontró media en el pin')
    }

    const author = extractAuthor(html)

    return {
      type: video ? 'video' : 'image',
      title: extractTitle(html) || '-',
      author: author.name || '-',
      username: author.username || '-',
      media: video || image,
      thumbnail: extractThumbnail(html) || image || null,
      pinterest_url: finalUrl
    }
  }

  // ============================
  //  GET /download/pinterest
  // ============================
  app.get('/download/pinterest', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await pinterestDl(url)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.json({
        status: false,
        message: e.message
      })
    }
  })
}