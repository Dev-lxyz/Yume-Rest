/*
 * YouTube Scraper (m.youtube.com)
 * Route : GET /download/ytscrape
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const { JSDOM } = require('jsdom')

  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36'

  const HEADERS = {
    'user-agent': UA,
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'accept-language': 'id,en;q=0.9',
    'sec-ch-ua': '"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"'
  }

  const client = axios.create({
    timeout: 30000,
    headers: HEADERS,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function extractId(url) {
    return url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  function decodeCipher(cipherStr) {
    if (!cipherStr) return null
    const params = new URLSearchParams(cipherStr)
    const urlBase = params.get('url')
    const signature = params.get('s') || params.get('sig')
    const sp = params.get('sp') || 'sig'

    if (!urlBase) return null

    let finalUrl = urlBase
    if (signature) finalUrl += `&${sp}=${signature}`
    return finalUrl
  }

  function extractJsonFromHtml(html, variableName) {
    const patterns = [
      new RegExp(`${variableName}\\s*=\\s*({.*?});`, 's'),
      new RegExp(`${variableName}\\s*=\\s*({.*?})[\\s<]`, 's'),
      new RegExp(`window\\[['"]${variableName}['"]\\]\\s*=\\s*({.*?});`, 's'),
      new RegExp(`window\\[['"]${variableName}['"]\\]\\s*=\\s*({.*?})[\\s<]`, 's')
    ]

    for (const regex of patterns) {
      const match = html.match(regex)
      if (match) {
        let jsonStr = match[1].trim()
        try {
          return JSON.parse(jsonStr)
        } catch (e) {
          try {
            const cleaned = jsonStr.replace(/;$/, '').trim()
            return JSON.parse(cleaned)
          } catch (e2) {
            continue
          }
        }
      }
    }
    return null
  }

  function parseMedias(streamingData = {}) {
    const formats = streamingData.formats || []
    const adaptiveFormats = streamingData.adaptiveFormats || []
    const all = [...formats, ...adaptiveFormats]

    return all.map(fmt => {
      const rawUrl = fmt.url || decodeCipher(fmt.signatureCipher || fmt.cipher || '')
      const mimeType = fmt.mimeType || ''
      const isAudio = mimeType.includes('audio')

      let ext = 'unknown'
      if (mimeType.includes('video/mp4') || mimeType.includes('audio/mp4')) ext = 'mp4'
      else if (mimeType.includes('webm')) ext = 'webm'
      else if (mimeType.includes('3gp')) ext = '3gp'

      return {
        itag: fmt.itag,
        type: isAudio ? 'audio' : 'video',
        ext,
        mimeType,
        quality: fmt.qualityLabel || fmt.audioQuality || fmt.quality,
        width: fmt.width || null,
        height: fmt.height || null,
        fps: fmt.fps || null,
        bitrate: fmt.bitrate || null,
        fileSize: fmt.contentLength ? parseInt(fmt.contentLength) : null,
        durationMs: fmt.approxDurationMs ? parseInt(fmt.approxDurationMs) : null,
        url: rawUrl,
        hasCipher: !!(fmt.signatureCipher || fmt.cipher)
      }
    })
  }

  async function scrapeYoutube(youtubeUrl) {
    const videoId = extractId(youtubeUrl)
    if (!videoId) throw new Error('URL de YouTube inválida')

    const mobileUrl = `https://m.youtube.com/watch?v=${videoId}`
    const res = await client.get(mobileUrl)
    const html = typeof res.data === 'string' ? res.data : String(res.data)

    if (html.includes('Our systems have detected unusual traffic')) {
      throw new Error('YouTube bloqueó la request (Bot Detection). Usa proxy o cookie válida.')
    }

    const player = extractJsonFromHtml(html, 'ytInitialPlayerResponse')
    if (!player) {
      throw new Error('ytInitialPlayerResponse no encontrado en el HTML')
    }

    const og = {}
    const dom = new JSDOM(html)
    dom.window.document.querySelectorAll('meta').forEach(meta => {
      const key = meta.getAttribute('property') || meta.getAttribute('name')
      if (key && (key.startsWith('og:') || key.startsWith('twitter:'))) {
        og[key] = meta.getAttribute('content')
      }
    })

    const details = player.videoDetails || {}
    const micro = player.microformat?.playerMicroformatRenderer || {}

    return {
      videoId: details.videoId,
      title: details.title || og['og:title'],
      author: {
        name: details.author,
        channelId: details.channelId,
        url: `https://www.youtube.com/channel/${details.channelId}`
      },
      description: details.shortDescription || micro.description?.simpleText || og['og:description'],
      viewCount: parseInt(details.viewCount || '0'),
      durationSeconds: parseInt(details.lengthSeconds || '0'),
      publishDate: micro.publishDate || null,
      uploadDate: micro.uploadDate || null,
      category: micro.category || null,
      thumbnails: details.thumbnail?.thumbnails || [],
      medias: parseMedias(player.streamingData),
      og
    }
  }

  // ============================
  //  GET /download/ytscrape
  // ============================
  app.get('/download/yt-direct', async (req, res) => {
    try {
      const { url, format, filter } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await scrapeYoutube(url)

      // ?format=audio|video  → filtra solo audio o solo video
      // ?filter=360p,720p    → filtra por calidad específica
      let medias = result.medias

      if (format === 'audio' || format === 'video') {
        medias = medias.filter(m => m.type === format)
      }

      if (filter) {
        const wanted = String(filter).split(',').map(s => s.trim().toLowerCase())
        medias = medias.filter(m => wanted.includes(String(m.quality || '').toLowerCase()))
      }

      res.json({
        status: true,
        data: {
          ...result,
          medias
        },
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