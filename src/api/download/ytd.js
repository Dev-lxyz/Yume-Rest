/*
 * YouTube Extractor (Innertube + Web fallback)
 * Route : GET /download/ytextract
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 25000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  // ========== Helpers ==========

  function resolveVideoID(rawInput) {
    let input = String(rawInput || '').trim()
    if (!input || input === 'youtube.com' || input === 'https://youtube.com' || input === 'https://www.youtube.com') {
      return 'dQw4w9WgXcQ'
    }

    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input

    if (!/^https?:\/\//i.test(input)) input = 'https://' + input

    let parsed
    try { parsed = new URL(input) } catch { throw new Error('invalid_url') }

    if (parsed.host === 'youtu.be') {
      const trimmed = parsed.pathname.replace(/^\/+/, '')
      if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed
    }

    const vParam = parsed.searchParams.get('v')
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam

    const patterns = [
      /^\/(?:embed|shorts|v|live)\/([a-zA-Z0-9_-]{11})/,
      /^\/watch\/([a-zA-Z0-9_-]{11})/
    ]

    for (const p of patterns) {
      const m = parsed.pathname.match(p)
      if (m) return m[1]
    }

    throw new Error('unable_to_extract_video_id: ' + rawInput)
  }

  function parseMime(rawMime) {
    const parts = String(rawMime || '').split(';')
    const container = (parts[0] || '').trim()
    let codec = ''
    if (parts.length > 1) {
      codec = parts[1].trim().replace(/^codecs=/, '').replace(/^"|"$/g, '')
    }
    return { container, codec }
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ========== Fetchers ==========

  async function fetchInnertube(videoID) {
    const endpoint = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false'

    const body = {
      videoId: videoID,
      context: {
        client: {
          clientName: 'ANDROID_VR',
          clientVersion: '1.56.21',
          deviceMake: 'Oculus',
          deviceModel: 'Quest 3',
          hl: 'en',
          gl: 'US'
        }
      }
    }

    const res = await client.post(endpoint, body, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        'Origin': 'https://www.youtube.com',
        'Referer': `https://www.youtube.com/watch?v=${videoID}`
      }
    })

    return safeJson(res.data) || {}
  }

  async function fetchWebHTML(videoID) {
    const pageURL = `https://www.youtube.com/watch?v=${videoID}`
    const res = await client.get(pageURL, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.9'
      }
    })

    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const m = html.match(/ytInitialPlayerResponse\s*=\s*({.+?});/)
    if (!m) throw new Error('initial_player_response_not_found')

    const parsed = safeJson(m[1])
    if (!parsed) throw new Error('initial_player_response_parse_failed')
    return parsed
  }

  // ========== Extract ==========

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

    let innertubeData = {}
    try { innertubeData = await fetchInnertube(videoID) } catch (_) {}

    let finalNode = null
    let streamStatus = 'UNAVAILABLE'
    const audioStreams = []
    const videoStreams = []

    if (innertubeData?.playabilityStatus?.status === 'OK') {
      finalNode = innertubeData
      streamStatus = 'OK'

      // Progressive formats (con audio)
      for (const fmt of (innertubeData.streamingData?.formats || [])) {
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
      for (const fmt of (innertubeData.streamingData?.adaptiveFormats || [])) {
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
    } else {
      // Fallback: web HTML
      try {
        const webData = await fetchWebHTML(videoID)
        if (webData?.videoDetails) {
          finalNode = webData
          streamStatus = 'BOT_CHECK_LOGIN_REQUIRED'
        } else {
          throw new Error('no videoDetails')
        }
      } catch (_) {
        const reason = innertubeData?.playabilityStatus?.reason || 'unable to retrieve video details or player state'
        return {
          success: false,
          status_code: 403,
          error: { code: 'PLAYABILITY_FAILED', message: reason },
          timestamp: startTime
        }
      }
    }

    const vd = finalNode?.videoDetails || {}
    const title = vd.title || null
    const author = vd.author || null
    const channelID = vd.channelId || null
    const channelURL = channelID ? `https://www.youtube.com/channel/${channelID}` : null
    const canonicalURL = `https://www.youtube.com/watch?v=${videoID}`
    const lengthSeconds = parseInt(vd.lengthSeconds || '0') || 0
    const viewCount = parseInt(vd.viewCount || '0') || 0
    const description = vd.shortDescription || null
    const isLive = vd.isLiveContent === true
    const publishDate = finalNode?.microformat?.playerMicroformatRenderer?.publishDate || null

    const thumbnails = []
    let bestThumbURL = ''
    let maxArea = 0

    for (const t of (vd.thumbnail?.thumbnails || [])) {
      const u = t.url
      const w = t.width || 0
      const h = t.height || 0
      thumbnails.push({ url: u, width: w, height: h })
      const area = w * h
      if (area > maxArea) {
        maxArea = area
        bestThumbURL = u
      }
    }

    if (!bestThumbURL) {
      bestThumbURL = `https://i.ytimg.com/vi/${videoID}/maxresdefault.jpg`
    }

    const payload = {
      video_id: videoID,
      title,
      author,
      channel_id: channelID,
      channel_url: channelURL,
      canonical_url: canonicalURL,
      duration_seconds: lengthSeconds,
      view_count: viewCount,
      publish_date: publishDate,
      is_live: isLive,
      description,
      thumbnails,
      best_thumbnail: bestThumbURL,
      audio_streams: audioStreams,
      video_streams: videoStreams,
      total_streams: audioStreams.length + videoStreams.length,
      stream_status: streamStatus
    }

    return {
      success: true,
      status_code: 200,
      data: payload,
      timestamp: startTime
    }
  }

  // ============================
  //  GET /download/ytextract
  // ============================
  app.get('/download/ytextract', async (req, res) => {
    try {
      const { url, filter } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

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

      // ?filter=audio|video|progressivo|adaptive|all
      if (filter === 'audio') {
        data = { ...data, video_streams: [] }
      } else if (filter === 'video') {
        data = { ...data, audio_streams: [] }
      } else if (filter === 'progressive') {
        data = {
          ...data,
          video_streams: data.video_streams.filter(v => v.has_audio),
          audio_streams: []
        }
      } else if (filter === 'adaptive') {
        data = {
          ...data,
          video_streams: data.video_streams.filter(v => !v.has_audio)
        }
      }

      res.json({
        status: true,
        data,
        timestamp: result.timestamp
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}