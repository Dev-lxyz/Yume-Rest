
module.exports = function (app) {
  const fs = require('node:fs')
  const path = require('node:path')
  const { pipeline } = require('node:stream/promises')
  const { Readable } = require('node:stream')

  const BASE_URL = 'https://www.omdown.site'
  const ACTION_RESOLVE = '70bdf567b035b52eef5ff3bc5200fe2a46704cd1e2'
  const ACTION_STATS = '00d321fb7b44573a9a7c1f02669fb9eb52a93b906c'
  const DEPLOYMENT_ID = '7_h0WIF01Ag40WT7Ho6MK'

  const ROUTER_TREE = JSON.stringify([
    '',
    {
      children: [
        ['locale', 'id', 'd', ['api']],
        { children: ['__PAGE__', {}, '$undefined', '$undefined', 4096] },
        '$undefined',
        '$undefined',
        4112
      ]
    },
    '$undefined',
    '$undefined',
    4112
  ])

  const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const PLATFORM_RULES = [
    [/(?:^|\.)shortdrama\.tiktok\.com$/i, 'PineDrama'],
    [/(?:^|\.)tiktok\.com$/i, 'TikTok'],
    [/(?:^|\.)(?:douyin\.com|iesdouyin\.com)$/i, 'Douyin'],
    [/(?:^|\.)(?:kuaishou\.com|kwai\.com)$/i, 'Kuaishou'],
    [/(?:^|\.)(?:snackvideo\.com|sck\.io)$/i, 'SnackVideo'],
    [/(?:^|\.)(?:xiaohongshu\.com|rednote\.com|xhslink\.com)$/i, 'RedNote'],
    [/(?:^|\.)(?:youtu\.be|youtube\.com)$/i, 'YouTube'],
    [/(?:^|\.)(?:instagram\.com|instagr\.am|ig\.me)$/i, 'Instagram'],
    [/(?:^|\.)(?:twitter\.com|x\.com|t\.co)$/i, 'X'],
    [/(?:^|\.)(?:facebook\.com|fb\.watch|fb\.com)$/i, 'Facebook'],
    [/(?:^|\.)threads\.(?:net|com)$/i, 'Threads'],
    [/(?:^|\.)(?:bsky\.app|bsky\.social)$/i, 'Bluesky'],
    [/(?:^|\.)(?:reddit\.com|redd\.it)$/i, 'Reddit'],
    [/(?:^|\.)capcut\.com$/i, 'CapCut'],
    [/(?:^|\.)snapchat\.com$/i, 'Snapchat'],
    [/(?:^|\.)twitch\.tv$/i, 'Twitch'],
    [/(?:^|\.)(?:bilibili\.com|bilibili\.tv|b23\.tv|bili\.im)$/i, 'Bilibili'],
    [/(?:^|\.)(?:dailymotion\.com|dai\.ly)$/i, 'Dailymotion'],
    [/(?:^|\.)lahelu\.com$/i, 'Lahelu'],
    [/(?:^|\.)(?:spotify\.com|spoti\.fi)$/i, 'Spotify'],
    [/(?:^|\.)soundcloud\.com$/i, 'SoundCloud'],
    [/(?:^|\.)(?:music\.apple\.com|apple\.co)$/i, 'Apple Music'],
    [/(?:^|\.)(?:pinterest\.(?:com|co\.[a-z]{2}|[a-z]{2,3})|pin\.it)$/i, 'Pinterest'],
    [/(?:^|\.)deviantart\.com$/i, 'DeviantArt'],
    [/(?:^|\.)pixiv\.net$/i, 'Pixiv'],
    [/(?:^|\.)mangadex\.org$/i, 'MangaDex'],
    [/(?:^|\.)imgur\.com$/i, 'Imgur']
  ]

  function detectPlatform(inputUrl) {
    try {
      const raw = inputUrl.trim()
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
      const parsed = new URL(normalized)

      for (const [pattern, name] of PLATFORM_RULES) {
        if (pattern.test(parsed.hostname)) return name
      }
    } catch {}

    return 'Auto'
  }

  async function initSession(options = {}) {
    const ua = options.userAgent || DEFAULT_USER_AGENT

    const res = await fetch(`${BASE_URL}/id`, {
      headers: {
        'User-Agent': ua,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7'
      },
      signal: AbortSignal.timeout(30000)
    })

    if (!res.ok) {
      throw new Error(`Failed to initialize session: HTTP ${res.status}`)
    }

    const rawCookies = res.headers.getSetCookie
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')]

    const jar = {}

    for (const c of rawCookies) {
      if (!c) continue

      const match = c.match(/^([^=;]+)=([^;]+)/)
      if (!match) continue

      const key = match[1].trim()
      const value = match[2].trim()
      const lower = key.toLowerCase()

      if (!['path', 'expires', 'max-age', 'domain', 'samesite', 'secure', 'httponly'].includes(lower)) {
        jar[key] = value
      }
    }

    if (!jar.om_sec) {
      throw new Error('Missing om_sec security cookie from session handshake')
    }

    const cookieHeader = Object.entries(jar)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ')

    return { cookieHeader, jar }
  }

  function parseFlightStream(text) {
    const chunks = {}
    let offset = 0

    while (offset < text.length) {
      const colonIdx = text.indexOf(':', offset)
      if (colonIdx === -1) break

      const id = text.slice(offset, colonIdx).trim()

      if (text[colonIdx + 1] === 'T') {
        const commaIdx = text.indexOf(',', colonIdx + 2)
        if (commaIdx === -1) break

        const hexLen = text.slice(colonIdx + 2, commaIdx)
        const len = parseInt(hexLen, 16)
        if (!Number.isFinite(len)) break

        const dataStart = commaIdx + 1
        chunks[id] = text.slice(dataStart, dataStart + len)
        offset = dataStart + len

        while (text[offset] === '\n' || text[offset] === '\r') offset++
      } else {
        const newlineIdx = text.indexOf('\n', colonIdx + 1)
        chunks[id] = newlineIdx === -1
          ? text.slice(colonIdx + 1)
          : text.slice(colonIdx + 1, newlineIdx)

        offset = newlineIdx === -1 ? text.length : newlineIdx + 1
      }
    }

    return chunks
  }

  async function postAction(action, body, options = {}) {
    const { cookieHeader } = await initSession(options)
    const ua = options.userAgent || DEFAULT_USER_AGENT

    const res = await fetch(`${BASE_URL}/id`, {
      method: 'POST',
      headers: {
        'User-Agent': ua,
        'Accept': 'text/x-component',
        'Next-Action': action,
        'Content-Type': 'text/plain;charset=UTF-8',
        'Cookie': cookieHeader,
        'Origin': BASE_URL,
        'Referer': `${BASE_URL}/id`,
        'Next-Router-State-Tree': encodeURIComponent(ROUTER_TREE),
        'x-deployment-id': DEPLOYMENT_ID,
        'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': '"Windows"',
        'sec-fetch-dest': 'empty',
        'sec-fetch-mode': 'cors',
        'sec-fetch-site': 'same-origin'
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000)
    })

    const text = await res.text()

    if (!res.ok) {
      throw new Error(`omdown HTTP ${res.status}: ${text.slice(0, 300)}`)
    }

    return { text, cookieHeader }
  }

  async function getStats() {
    const { text } = await postAction(ACTION_STATS, [])
    const chunks = parseFlightStream(text)
    const result = chunks['1'] || chunks['0'] || '{}'

    try {
      return JSON.parse(result)
    } catch {
      return {
        success: false,
        raw: text
      }
    }
  }

  async function resolveMedia(targetUrl, options = {}) {
    if (!targetUrl || typeof targetUrl !== 'string') {
      throw new Error('Media URL cannot be empty')
    }

    const cleanUrl = targetUrl.trim()
    const platform = options.platform || detectPlatform(cleanUrl)
    const locale = options.locale || 'id'

    const { text: rawFlight, cookieHeader } = await postAction(
      ACTION_RESOLVE,
      [cleanUrl, platform, locale],
      options
    )

    if (rawFlight.includes('"success":false')) {
      const errMatch = rawFlight.match(/"error":"((?:\\.|[^"\\])*)"/)
      throw new Error(errMatch ? JSON.parse(`"${errMatch[1]}"`) : 'Server returned resolution error')
    }

    const flightChunks = parseFlightStream(rawFlight)

    const extract = key => {
      const match = rawFlight.match(new RegExp(`"${key}":"((?:\\\\.|[^"\\\\])*)"`))
      if (!match) return ''
      try {
        return JSON.parse(`"${match[1]}"`)
      } catch {
        return match[1]
      }
    }

    const title = extract('title')
    const author = extract('author')
    const duration = extract('duration')
    const views = extract('views')
    const likes = extract('likes')
    const thumbMatch = rawFlight.match(/"thumbnailUrl":"((?:\\.|[^"\\])*)"/)

    let rawFormats = []
    const formatsMatch = rawFlight.match(/"formats":(\[.*?\]),"profile"/)

    if (formatsMatch) {
      try {
        rawFormats = JSON.parse(formatsMatch[1])
      } catch {}
    }

    const formats = rawFormats.map(fmt => {
      let streamPath = fmt.downloadUrl

      if (streamPath && streamPath.startsWith('$')) {
        const refId = streamPath.slice(1)
        streamPath = flightChunks[refId] || streamPath
      }

      const absoluteStreamUrl = streamPath && streamPath.startsWith('/')
        ? `${BASE_URL}${streamPath}`
        : streamPath

      return {
        id: fmt.id,
        label: fmt.label,
        description: fmt.description,
        kind: fmt.kind,
        quality: fmt.quality || null,
        ext: fmt.ext || (fmt.kind === 'audio' ? 'mp3' : 'mp4'),
        hasWatermark: Boolean(fmt.hasWatermark),
        jobKey: fmt.jobKey || null,
        downloadUrl: absoluteStreamUrl
      }
    })

    let coverUrl = thumbMatch ? JSON.parse(`"${thumbMatch[1]}"`) : null

    if (coverUrl && coverUrl.startsWith('$')) {
      coverUrl = flightChunks[coverUrl.slice(1)] || coverUrl
    }

    if (coverUrl && coverUrl.startsWith('/')) {
      coverUrl = `${BASE_URL}${coverUrl}`
    }

    return {
      success: true,
      platform,
      targetUrl: cleanUrl,
      title,
      author,
      duration,
      views,
      likes,
      coverUrl,
      formatsCount: formats.length,
      formats,
      _cookieHeader: cookieHeader
    }
  }

  async function downloadMedia(streamUrl, destPath, options = {}) {
    const ua = options.userAgent || DEFAULT_USER_AGENT
    const cookieHeader = options.cookieHeader || (await initSession(options)).cookieHeader

    const res = await fetch(streamUrl, {
      headers: {
        'User-Agent': ua,
        'Referer': `${BASE_URL}/id`,
        'Cookie': cookieHeader
      },
      signal: AbortSignal.timeout(120000)
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw new Error(`Media download failed: HTTP ${res.status} ${errText.trim().slice(0, 300)}`)
    }

    if (!res.body) throw new Error('Empty media response')

    fs.mkdirSync(path.dirname(destPath), { recursive: true })

    const dest = fs.createWriteStream(destPath)
    await pipeline(Readable.fromWeb(res.body), dest)

    return destPath
  }

  // RESOLVE MEDIA
  app.get('/download/aio', async (req, res) => {
    try {
      const url = req.query.url
      const platform = req.query.platform
      const locale = req.query.locale || 'id'

      if (!url) {
        return res.status(400).json({
          status: false,
          error: 'Missing url parameter'
        })
      }

      const data = await resolveMedia(url, { platform, locale })

      const { _cookieHeader, ...result } = data

      res.json({
        status: true,
        ...result
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  // GLOBAL STATS
  app.get('/download/aio/stats', async (req, res) => {
    try {
      const data = await getStats()

      res.json({
        status: true,
        data
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  // DOWNLOAD FILE
  app.get('/download/aio/file', async (req, res) => {
    let filePath

    try {
      const url = req.query.url
      const formatId = req.query.format

      if (!url) {
        return res.status(400).json({
          status: false,
          error: 'Missing url parameter'
        })
      }

      const media = await resolveMedia(url, {
        platform: req.query.platform,
        locale: req.query.locale || 'id'
      })

      let chosen = formatId
        ? media.formats.find(f => f.id === formatId)
        : null

      if (formatId && !chosen) {
        return res.status(404).json({
          status: false,
          error: `Format "${formatId}" not found`,
          formats: media.formats
        })
      }

      if (!chosen) {
        chosen =
          media.formats.find(f => f.kind === 'video' && f.downloadUrl) ||
          media.formats.find(f => f.kind === 'audio' && f.downloadUrl) ||
          media.formats.find(f => f.downloadUrl)
      }

      if (!chosen || !chosen.downloadUrl) {
        return res.status(404).json({
          status: false,
          error: 'No downloadable stream available'
        })
      }

      const safeTitle = (media.title || 'media')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 50)

      const ext = String(chosen.ext || 'mp4').replace(/[^a-zA-Z0-9]/g, '') || 'mp4'
      filePath = path.join(process.cwd(), 'tmp', `${safeTitle}_${Date.now()}.${ext}`)

      await downloadMedia(chosen.downloadUrl, filePath, {
        cookieHeader: media._cookieHeader
      })

      res.download(filePath, path.basename(filePath), err => {
        fs.promises.unlink(filePath).catch(() => {})
        if (err && !res.headersSent) {
          res.status(500).json({
            status: false,
            error: err.message
          })
        }
      })
    } catch (e) {
      if (filePath) fs.promises.unlink(filePath).catch(() => {})

      if (!res.headersSent) {
        res.status(500).json({
          status: false,
          error: e.message
        })
      }
    }
  })
}
