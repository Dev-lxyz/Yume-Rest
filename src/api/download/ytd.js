/*
 * YouTube Extractor v2 (Multi-Client Innertube + Web fallback)
 * Route : GET /download/ytextract2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const client = axios.create({
    timeout: 25000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  // ========== Utilidades ==========

  function resolveVideoID(rawInput) {
    let input = String(rawInput || '').trim()
    if (!input) throw new Error('URL vacía')

    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input

    if (!/^https?:\/\//i.test(input)) input = 'https://' + input

    let parsed
    try { parsed = new URL(input) } catch { throw new Error('invalid_url') }

    if (parsed.hostname === 'youtu.be') {
      const t = parsed.pathname.replace(/^\/+/, '')
      if (/^[a-zA-Z0-9_-]{11}$/.test(t)) return t
    }

    const v = parsed.searchParams.get('v')
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v

    for (const p of [/^\/(?:embed|shorts|v|live)\/([a-zA-Z0-9_-]{11})/, /^\/watch\/([a-zA-Z0-9_-]{11})/]) {
      const m = parsed.pathname.match(p)
      if (m) return m[1]
    }

    throw new Error('unable_to_extract_video_id')
  }

  function parseMime(rawMime) {
    const parts = String(rawMime || '').split(';')
    const container = (parts[0] || '').trim()
    let codec = ''
    if (parts.length > 1) codec = parts[1].trim().replace(/^codecs=/, '').replace(/^"|"$/g, '')
    return { container, codec }
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ========== Clientes Innertube ==========

  const CLIENTS = [
    {
      name: 'ANDROID_VR',
      body: {
        context: {
          client: {
            clientName: 'ANDROID_VR',
            clientVersion: '1.65.10',
            deviceMake: 'Oculus',
            deviceModel: 'Quest 3',
            androidSdkVersion: 32,
            userAgent: 'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12; GB) gzip',
            hl: 'en',
            gl: 'US',
            utcOffsetMinutes: 0
          }
        }
      }
    },
    {
      name: 'IOS',
      body: {
        context: {
          client: {
            clientName: 'IOS',
            clientVersion: '21.02.3',
            deviceMake: 'Apple',
            deviceModel: 'iPhone16,2',
            osName: 'iPhone',
            osVersion: '18.3.1.22D72',
            hl: 'en',
            gl: 'US',
            utcOffsetMinutes: 0
          }
        }
      }
    },
    {
      name: 'WEB_EMBEDDED_PLAYER',
      body: {
        context: {
          client: {
            clientName: 'WEB_EMBEDDED_PLAYER',
            clientVersion: '1.20250310.01.00',
            hl: 'en',
            gl: 'US',
            utcOffsetMinutes: 0
          },
          thirdParty: {
            embedUrl: 'https://www.youtube.com/'
          }
        }
      }
    },
    {
      name: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
      body: {
        context: {
          client: {
            clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
            clientVersion: '2.0',
            hl: 'en',
            gl: 'US',
            utcOffsetMinutes: 0
          },
          thirdParty: {
            embedUrl: 'https://www.youtube.com/'
          }
        }
      }
    }
  ]

  async function fetchInnertube(videoID) {
    for (const c of CLIENTS) {
      try {
        const body = {
          videoId: videoID,
          ...c.body
        }

        const res = await client.post(
          'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
          body,
          {
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': c.body.context.client.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              'Origin': 'https://www.youtube.com',
              'Referer': `https://www.youtube.com/watch?v=${videoID}`
            }
          }
        )

        const data = safeJson(res.data)
        if (!data) continue

        const status = data?.playabilityStatus?.status
        if (status === 'OK' && data?.streamingData) {
          return { data, client: c.name }
        }

        // Guardar último intento para devolver el error real si todos fallan
        if (status && status !== 'OK') {
          console.log(`[ytextract2] Cliente ${c.name} falló: ${status} - ${data?.playabilityStatus?.reason || ''}`)
        }
      } catch (e) {
        console.log(`[ytextract2] Cliente ${c.name} error: ${e.message}`)
      }
    }

    return null
  }

  // ========== Extracción ==========

  async function extract(rawInput) {
    const startTime = Date.now()

    let videoID
    try {
      videoID = resolveVideoID(rawInput)
    } catch (e) {
      return {
        success: false,
        error: { code: 'ID_RESOLUTION_ERROR', message: e.message },
        timestamp: startTime
      }
    }

    // Intentar todos los clientes Innertube en cascada
    const innertubeResult = await fetchInnertube(videoID)

    if (!innertubeResult) {
      // Fallback final: scraping web (solo metadata)
      try {
        const pageRes = await client.get(`https://www.youtube.com/watch?v=${videoID}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9'
          }
        })
        const html = typeof pageRes.data === 'string' ? pageRes.data : String(pageRes.data)
        const m = html.match(/ytInitialPlayerResponse\s*=\s*({.+?});/)
        if (!m) throw new Error('No player response')

        const webData = safeJson(m[1])
        if (!webData?.videoDetails) throw new Error('No videoDetails')

        const vd = webData.videoDetails || {}
        return {
          success: true,
          status_code: 200,
          data: buildPayload(videoID, vd, webData, [], [], 'WEB_FALLBACK_NO_STREAMS'),
          timestamp: startTime
        }
      } catch (_) {
        return {
          success: false,
          status_code: 403,
          error: {
            code: 'ALL_CLIENTS_FAILED',
            message: 'Todos los clientes Innertube fallaron. Intenta con cookies o proxy.'
          },
          timestamp: startTime
        }
      }
    }

    const { data, client: usedClient } = innertubeResult
    const vd = data.videoDetails || {}

    const audioStreams = []
    const videoStreams = []

    // Progressive formats (con audio)
    for (const fmt of (data.streamingData?.formats || [])) {
      const rawURL = fmt.url
      if (!rawURL) continue

      const mimeRaw = fmt.mimeType || ''
      const { container, codec } = parseMime(mimeRaw)
      const contentLen = parseInt(fmt.contentLength || '0') || 0
      const w = fmt.width || 0
      const h = fmt.height || 0
      const resolution = w > 0 && h > 0 ? `${w}x${h}` : ''

      videoStreams.push({
        itag: fmt.itag,
        quality: fmt.qualityLabel || null,
        resolution: resolution || null,
        fps: fmt.fps || null,
        mime_type: mimeRaw,
        container,
        codec,
        bitrate: fmt.bitrate || null,
        has_audio: true,
        content_length: contentLen || null,
        direct_url: rawURL
      })
    }

    // Adaptive formats (audio y video separados)
    for (const fmt of (data.streamingData?.adaptiveFormats || [])) {
      const rawURL = fmt.url
      if (!rawURL) continue

      const mimeRaw = fmt.mimeType || ''
      const { container, codec } = parseMime(mimeRaw)
      const contentLen = parseInt(fmt.contentLength || '0') || 0

      if (container.startsWith('audio/')) {
        audioStreams.push({
          itag: fmt.itag,
          mime_type: mimeRaw,
          container,
          codec,
          bitrate: fmt.bitrate || null,
          audio_quality: fmt.audioQuality || null,
          content_length: contentLen || null,
          direct_url: rawURL
        })
      } else if (container.startsWith('video/')) {
        const w = fmt.width || 0
        const h = fmt.height || 0
        const resolution = w > 0 && h > 0 ? `${w}x${h}` : ''

        videoStreams.push({
          itag: fmt.itag,
          quality: fmt.qualityLabel || null,
          resolution: resolution || null,
          fps: fmt.fps || null,
          mime_type: mimeRaw,
          container,
          codec,
          bitrate: fmt.bitrate || null,
          has_audio: false,
          content_length: contentLen || null,
          direct_url: rawURL
        })
      }
    }

    return {
      success: true,
      status_code: 200,
      data: buildPayload(videoID, vd, data, audioStreams, videoStreams, `OK (${usedClient})`),
      timestamp: startTime
    }
  }

  function buildPayload(videoID, vd, data, audioStreams, videoStreams, streamStatus) {
    const channelID = vd.channelId || null
    const lengthSeconds = parseInt(vd.lengthSeconds || '0') || 0
    const viewCount = parseInt(vd.viewCount || '0') || 0

    const thumbnails = []
    let bestThumb = ''
    let maxArea = 0

    for (const t of (vd.thumbnail?.thumbnails || [])) {
      const w = t.width || 0
      const h = t.height || 0
      thumbnails.push({ url: t.url, width: w, height: h })
      const area = w * h
      if (area > maxArea) { maxArea = area; bestThumb = t.url }
    }

    if (!bestThumb) bestThumb = `https://i.ytimg.com/vi/${videoID}/maxresdefault.jpg`

    return {
      video_id: videoID,
      title: vd.title || null,
      author: vd.author || null,
      channel_id: channelID,
      channel_url: channelID ? `https://www.youtube.com/channel/${channelID}` : null,
      canonical_url: `https://www.youtube.com/watch?v=${videoID}`,
      duration_seconds: lengthSeconds,
      view_count: viewCount,
      publish_date: data?.microformat?.playerMicroformatRenderer?.publishDate || null,
      is_live: vd.isLiveContent === true,
      description: vd.shortDescription || null,
      thumbnails,
      best_thumbnail: bestThumb,
      audio_streams: audioStreams,
      video_streams: videoStreams,
      total_streams: audioStreams.length + videoStreams.length,
      stream_status: streamStatus
    }
  }

  // ============================
  //  GET /download/ytextract2
  // ============================
  app.get('/download/ytextract', async (req, res) => {
    try {
      const { url, filter } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const result = await extract(url)

      if (!result.success) {
        return res.json({
          status: false,
          code: result.status_code || 400,
          error: result.error,
          timestamp: result.timestamp
        })
      }

      let data = result.data

      if (filter === 'audio') {
        data = { ...data, video_streams: [] }
      } else if (filter === 'video') {
        data = { ...data, audio_streams: [] }
      } else if (filter === 'progressive') {
        data = { ...data, video_streams: data.video_streams.filter(v => v.has_audio), audio_streams: [] }
      } else if (filter === 'adaptive') {
        data = { ...data, video_streams: data.video_streams.filter(v => !v.has_audio) }
      }

      res.json({ status: true, data, timestamp: result.timestamp })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}