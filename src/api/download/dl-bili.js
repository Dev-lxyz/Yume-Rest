/*
 * Bilibili.tv Extractor
 * Base  : https://www.bilibili.tv
 * Route : GET /download/bilibili2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const HEADERS = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Sec-Ch-Ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-site'
  }

  const client = axios.create({
    timeout: 25000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: HEADERS
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function qualityToLabel(q) {
    const map = {
      120: '4K',
      116: '1080p 60fps',
      112: '1080p+ (High Bitrate)',
      80: '1080p',
      64: '720p',
      32: '480p',
      16: '360p',
      6: '240p',
      5: '144p'
    }
    return map[q] || `${q}p`
  }

  function resolveTarget(rawInput) {
    const clean = String(rawInput || '').trim()
    if (!clean) return { type: 'ogv', id: '30652676' }

    // Solo dígitos
    if (/^\d+$/.test(clean)) {
      return clean.length >= 12 ? { type: 'ugc', id: clean } : { type: 'ogv', id: clean }
    }

    try {
      const parsed = new URL(clean)
      const path = parsed.pathname

      const playMatch = path.match(/\/play\/\d+\/(\d+)/)
      if (playMatch) return { type: 'ogv', id: playMatch[1] }

      const videoMatch = path.match(/\/video\/(\d+)/)
      if (videoMatch) return { type: 'ugc', id: videoMatch[1] }

      const seasonMatch = path.match(/\/play\/(\d+)/)
      if (seasonMatch) return { type: 'season', id: seasonMatch[1] }
    } catch {}

    return { type: 'ugc', id: clean }
  }

  async function fetchHTML(targetURL) {
    const res = await client.get(targetURL, {
      headers: { ...HEADERS, Referer: targetURL, Origin: 'https://www.bilibili.tv' }
    })
    return typeof res.data === 'string' ? res.data : String(res.data)
  }

  function parsePageMeta(html) {
    try {
      const $ = cheerio.load(html)

      let title = $('meta[property="og:title"]').attr('content') || $('title').text() || ''
      title = title.replace(/\s*-\s*Bstation\s*$/i, '').replace(/\s*HD\s*\|\s*bilibili\s*$/i, '').trim()

      const thumbnail = $('meta[property="og:image"]').attr('content') || ''
      let desc = $('meta[property="og:description"]').attr('content') || ''

      const schemaRaw = $('script[type="application/ld+json"]').text()
      let pubDate = ''

      if (schemaRaw) {
        const schema = safeJson(schemaRaw)
        if (schema) {
          const first = Array.isArray(schema) ? schema[0] : schema
          pubDate = first?.uploadDate || ''
          if (!desc) desc = first?.description || ''
        }
      }

      return { title, thumbnail, desc, pubDate }
    } catch {
      return { title: '', thumbnail: '', desc: '', pubDate: '' }
    }
  }

  function extractFirstEpFromSeason(html) {
    const idx = html.indexOf('window.__initialState=')
    if (idx === -1) return ''

    const endIdx = html.indexOf('</script>', idx)
    if (endIdx === -1) return ''

    const script = html.slice(idx, idx + endIdx)

    const epMatch = script.match(/"episode_id"\s*:\s*"(\d+)"/)
    if (epMatch) return epMatch[1]

    const callMatch = script.trim().match(/\}\) \((.*?)\)$/) || script.trim().match(/\}\)\((.*?)\)$/)
    if (callMatch) {
      const digits = [...callMatch[1].matchAll(/"(\d{7,8})"/g)].map(m => m[1])
      if (digits.length > 1) return digits[1]
    }

    return ''
  }

  async function fetchPlayURL(type, targetID) {
    const params = new URLSearchParams({
      platform: 'web',
      device: 'wap',
      qn: '112',
      tf: '0',
      type: '0',
      s_locale: 'id_ID'
    })

    let referer = 'https://www.bilibili.tv/'
    if (type === 'ogv') {
      params.set('ep_id', targetID)
      referer = `https://www.bilibili.tv/id/play/${targetID}`
    } else {
      params.set('aid', targetID)
      referer = `https://www.bilibili.tv/id/video/${targetID}`
    }

    const url = `https://api.biliintl.com/intl/gateway/web/playurl?${params.toString()}`

    const res = await client.get(url, {
      headers: { ...HEADERS, Referer: referer, Origin: 'https://www.bilibili.tv' }
    })

    return safeJson(res.data) || {}
  }

  // ============================
  //  GET /download/bilibili2
  // ============================
  app.get('/download/bilibili2', async (req, res) => {
    try {
      const { url, id, type } = req.query
      const input = url || id

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= o ?id='
        })
      }

      const started = Date.now()

      // Sesión inicial (para cookies)
      try {
        await client.get('https://www.bilibili.tv/id', { headers: HEADERS })
      } catch {}

      let targetType, targetID
      if (type === 'ogv' || type === 'ugc') {
        targetType = type
        targetID = String(input)
      } else {
        const r = resolveTarget(input)
        targetType = r.type
        targetID = r.id
      }

      let title = ''
      let thumbnail = ''
      let description = ''
      let pubDate = ''
      let seasonTitle = ''
      let episodeName = ''

      // Resolver season → primer episodio
      if (targetType === 'season') {
        const seasonURL = `https://www.bilibili.tv/id/play/${targetID}`
        const html = await fetchHTML(seasonURL)
        const meta = parsePageMeta(html)
        title = meta.title
        thumbnail = meta.thumbnail
        description = meta.desc
        pubDate = meta.pubDate
        seasonTitle = title

        const epID = extractFirstEpFromSeason(html)
        if (epID) {
          targetID = epID
          targetType = 'ogv'
        }
      } else if (targetType === 'ogv') {
        const playURL = `https://www.bilibili.tv/id/play/${targetID}`
        try {
          const html = await fetchHTML(playURL)
          const meta = parsePageMeta(html)
          title = meta.title
          thumbnail = meta.thumbnail
          description = meta.desc
          pubDate = meta.pubDate
        } catch {}
      } else {
        const videoURL = `https://www.bilibili.tv/id/video/${targetID}`
        try {
          const html = await fetchHTML(videoURL)
          const meta = parsePageMeta(html)
          title = meta.title
          thumbnail = meta.thumbnail
          description = meta.desc
          pubDate = meta.pubDate
        } catch {}
      }

      // Play URL API
      const playData = await fetchPlayURL(targetType, targetID)

      const code = playData?.code
      if (code !== 0) {
        return res.json({
          status: false,
          message: playData?.message || `Bilibili API code: ${code}`,
          code
        })
      }

      const playurl = playData?.data?.playurl || {}
      const durationMs = playurl.duration || 0
      const durationSec = Math.floor(durationMs / 1000)

      // Audio streams
      const audioStreams = []
      for (const a of (playurl.audio_resource || [])) {
        const rawURL = a.url
        if (!rawURL) continue
        audioStreams.push({
          id: a.id || null,
          quality: a.quality || null,
          bandwidth: a.bandwidth || null,
          codecs: a.codecs || null,
          direct_url: rawURL
        })
      }

      // Video streams
      const videoStreams = []
      for (const v of (playurl.video || [])) {
        const res_ = v.video_resource || v
        const rawURL = res_.url
        if (!rawURL) continue

        const q = res_.quality
        videoStreams.push({
          quality: q,
          quality_label: qualityToLabel(q),
          width: res_.width || null,
          height: res_.height || null,
          codecs: res_.codecs || null,
          frame_rate: res_.frame_rate || null,
          bandwidth: res_.bandwidth || null,
          direct_url: rawURL
        })
      }

      const canonicalURL = targetType === 'ogv'
        ? `https://www.bilibili.tv/id/play/${targetID}`
        : `https://www.bilibili.tv/id/video/${targetID}`

      if (!title) title = `Bilibili Media ${targetID}`

      res.json({
        status: true,
        data: {
          id: targetID,
          type: targetType,
          title,
          season_title: seasonTitle || null,
          episode: episodeName || null,
          thumbnail: thumbnail || null,
          duration_seconds: durationSec,
          description: description || null,
          publish_date: pubDate || null,
          canonical_url: canonicalURL,
          audio_streams: audioStreams,
          video_streams: videoStreams,
          total_streams: audioStreams.length + videoStreams.length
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