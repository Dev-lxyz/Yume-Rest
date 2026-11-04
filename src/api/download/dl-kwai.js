/*
 * Kwai Downloader (HTML scraping + SnapAny fallback)
 * Base  : https://kwai.com
 * Route : GET /download/kwai
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const SNAPANY_API = 'https://api.snapany.com/v1/extract/post'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 10,
    transformResponse: [v => v]
  })

  // ═══════════════════════════════════════════════════════
  //  SNAPANY HEADERS
  // ═══════════════════════════════════════════════════════
  function snapanyHeaders() {
    const timestamp = Date.now()
    const timezone = 'Asia/Jakarta'
    const hash = crypto.createHash('sha256').update(`${timestamp}${timezone}snapany`).digest('hex')
    return {
      'accept': '*/*',
      'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8',
      'content-type': 'application/json',
      'origin': 'https://snapany.com',
      'referer': 'https://snapany.com/',
      'user-agent': UA,
      'g-timestamp': timestamp.toString(),
      'g-timezone': timezone,
      'g-footer': hash
    }
  }

  // ═══════════════════════════════════════════════════════
  //  FUENTE 1: SnapAny (funciona con Kwai)
  // ═══════════════════════════════════════════════════════
  async function viaSnapAny(url) {
    const res = await client.post(SNAPANY_API, { link: url }, {
      headers: snapanyHeaders()
    })
    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    if (!data?.medias?.length) return null

    const video = data.medias.find(m => m.media_type === 'video')
    const image = data.medias.find(m => m.media_type === 'image')
    const audio = data.medias.find(m => m.media_type === 'audio')

    const videos = []
    if (video?.formats) {
      for (const f of video.formats) {
        const u = f.video_url || f.video_proxy_url
        if (u) {
          videos.push({
            quality: f.quality_note || f.quality || 'default',
            url: u,
            size: f.video_size || null,
            has_audio: f.separate !== 1
          })
        }
      }
    }

    // Buscar audio separado en los formats de video si no hay media audio
    if (!audio && video?.formats) {
      for (const f of video.formats) {
        if (f.separate === 1 && f.audio_url) {
          // ya está dentro del mismo format
          break
        }
      }
    }

    return {
      title: data.text || null,
      thumbnail: video?.preview_url || image?.preview_url || null,
      duration: video?.duration || null,
      videos,
      audio: audio ? {
        url: audio.resource_url,
        duration: audio.duration
      } : null,
      images: image && Array.isArray(image.formats) ? image.formats.map(f => f.url).filter(Boolean) : [],
      sourceUrl: url
    }
  }

  // ═══════════════════════════════════════════════════════
  //  FUENTE 2: Scraping HTML (Apollo / NextData / regex)
  // ═══════════════════════════════════════════════════════
  async function viaHtml(url) {
    const res = await client.get(url, {
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8'
      }
    })

    const html = typeof res.data === 'string' ? res.data : String(res.data)

    if (html.includes('captcha') || html.includes('Cloudflare')) {
      throw new Error('Cloudflare detectado')
    }

    // Intento 1: __APOLLO_STATE__
    let match = html.match(/window\.__APOLLO_STATE__\s*=\s*({[\s\S]*?})\s*;?\s*<\/script>/)
    if (match) {
      try {
        const apollo = JSON.parse(match[1])
        const found = findVideoInApollo(apollo)
        if (found) return found
      } catch {}
    }

    // Intento 2: __NEXT_DATA__
    match = html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
    if (match) {
      try {
        const next = JSON.parse(match[1])
        const found = findVideoInNext(next)
        if (found) return found
      } catch {}
    }

    // Intento 3: regex de URLs de video CDN Kwai
    const videoRegex = /"(https?:\/\/[^"]*(?:kwai\.net|kwimgs\.com|ksapisrv\.com|kwai\.pro)[^"]*\.mp4[^"]*)"/g
    const found = new Set()
    let m
    while ((m = videoRegex.exec(html)) !== null) {
      found.add(m[1].replace(/\\u002F/gi, '/').replace(/\\\//g, '/'))
    }

    const title = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)?.[1]
      || html.match(/<meta\s+name="twitter:title"\s+content="([^"]+)"/i)?.[1]
      || null

    const thumb = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1] || null

    if (!found.size && !title) return null

    return {
      title,
      thumbnail: thumb,
      duration: null,
      videos: [...found].map((u, i) => ({
        quality: `original_${i + 1}`,
        url: u,
        size: null,
        has_audio: true
      })),
      audio: null,
      images: [],
      sourceUrl: url
    }
  }

  function findVideoInApollo(apollo) {
    if (!apollo || typeof apollo !== 'object') return null

    for (const key of Object.keys(apollo)) {
      const val = apollo[key]
      if (!val || typeof val !== 'object') continue

      const videoUrl =
        val.photoUrl ||
        val.videoUrl ||
        val.mainMvUrls?.[0]?.url ||
        val.manifest?.adaptationSet?.[0]?.representation?.[0]?.url

      if (videoUrl && /\.mp4|\.m3u8/i.test(videoUrl)) {
        return {
          title: val.caption || val.title || null,
          thumbnail: val.coverUrl || val.coverUrls?.[0]?.url || null,
          duration: val.duration ? Math.round(val.duration / 1000) : null,
          videos: [{
            quality: 'original',
            url: videoUrl,
            size: val.photoSize || null,
            has_audio: true
          }],
          audio: null,
          images: [],
          sourceUrl: null
        }
      }
    }
    return null
  }

  function findVideoInNext(node, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 8) return null

    if (node.photoUrl || node.videoUrl) {
      const u = node.photoUrl || node.videoUrl
      if (/\.mp4|\.m3u8/i.test(u)) {
        return {
          title: node.caption || node.title || null,
          thumbnail: node.coverUrl || null,
          duration: node.duration ? Math.round(node.duration / 1000) : null,
          videos: [{ quality: 'original', url: u, size: node.photoSize || null, has_audio: true }],
          audio: null,
          images: [],
          sourceUrl: null
        }
      }
    }

    for (const key of Object.keys(node)) {
      const found = findVideoInNext(node[key], depth + 1)
      if (found) return found
    }
    return null
  }

  // ═══════════════════════════════════════════════════════
  //  GET /download/kwai
  // ═══════════════════════════════════════════════════════
  app.get('/download/kwai', async (req, res) => {
    try {
      const { url, quality, direct } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!/kwai|kuaishou/i.test(url)) {
        return res.json({ status: false, message: '❀ URL de Kwai inválida' })
      }

      const started = Date.now()
      let data = null
      let via = null

      // 1. Intentar HTML (rápido)
      try {
        data = await viaHtml(url)
        if (data && data.videos.length) via = 'html'
        else data = null
      } catch {}

      // 2. Fallback SnapAny (más confiable)
      if (!data) {
        try {
          data = await viaSnapAny(url)
          if (data && data.videos.length) via = 'snapany'
          else data = null
        } catch {}
      }

      if (!data) {
        return res.json({
          status: false,
          message: '❌ No se pudo extraer el video',
          hint: 'Kwai cambió su estructura o el link es privado. Prueba con otro link.'
        })
      }

      // ═══════════════════════════════════════════
      //  MODO DIRECTO (?direct=1 o ?quality=)
      // ═══════════════════════════════════════════
      if (direct === '1' || quality) {
        let target = null

        if (quality) {
          target = data.videos.find(v => String(v.quality).toLowerCase().includes(String(quality).toLowerCase()))
        }
        if (!target) target = data.videos[0]

        if (!target?.url) {
          return res.json({ status: false, message: '❌ No hay URL para descargar' })
        }

        const dl = await axios.get(target.url, {
          responseType: 'stream',
          timeout: 0,
          maxRedirects: 10,
          validateStatus: () => true,
          headers: {
            'User-Agent': UA,
            'Referer': 'https://kwai.com/'
          }
        })

        if (dl.status >= 400) {
          return res.status(dl.status).json({ status: false, message: `❌ HTTP ${dl.status}` })
        }

        const filename = `kwai_${Date.now()}.mp4`
        res.setHeader('Content-Type', 'video/mp4')
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
        if (dl.headers['content-length']) res.setHeader('Content-Length', dl.headers['content-length'])
        res.setHeader('X-Quality', target.quality)
        res.setHeader('X-Source', via)

        dl.data.pipe(res)
        dl.data.on('error', () => { if (!res.writableEnded) res.end() })
        res.on('close', () => { try { dl.data.destroy() } catch {} })
        return
      }

      // ═══════════════════════════════════════════
      //  MODO JSON (default)
      // ═══════════════════════════════════════════
      res.json({
        status: true,
        via,
        data,
        hint: 'Usa ?direct=1 o ?quality=NOMBRE para descargar directo',
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}