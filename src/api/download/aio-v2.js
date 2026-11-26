const fs = require('fs')
const path = require('path')
const { Readable } = require('stream')
const { finished } = require('stream/promises')

module.exports = function (app) {
  const BASE_URL = 'https://www.omdown.site'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  const FALLBACK_ACTION_ID = '708399a12b89c0c44316117a83426033874649eaec'
  const NEXT_ROUTER_STATE_TREE = '%5B%22%22%2C%7B%22children%22%3A%5B%5B%22locale%22%2C%22id%22%2C%22d%22%2Cnull%5D%2C%7B%22children%22%3A%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%2C4096%5D%7D%2Cnull%2Cnull%2C4112%5D%7D%2Cnull%2Cnull%2C4112%5D'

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

  class OmDownloader {
    constructor() {
      this.cookies = null
      this.actionId = null
      this.expires = 0
    }

    detectPlatform(input) {
      try {
        const u = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`)
        for (const [pattern, name] of PLATFORM_RULES) {
          if (pattern.test(u.hostname)) return name
        }
      } catch {}
      return 'TikTok'
    }

    async initSession(force = false) {
      if (!force && this.cookies && this.actionId && Date.now() < this.expires) {
        return { cookies: this.cookies, actionId: this.actionId }
      }

      const res = await fetch(`${BASE_URL}/id`, {
        headers: { 'User-Agent': UA }
      })

      if (!res.ok) throw new Error(`Session error: ${res.status}`)

      const setCookies = res.headers.getSetCookie
        ? res.headers.getSetCookie()
        : (res.headers.get('set-cookie') || '').split(',')

      const cookieMap = new Map()

      for (const header of setCookies) {
        const match = header.match(/^\s*([a-zA-Z0-9_-]+)=([^;]+)/)
        if (match) cookieMap.set(match[1], match[2])
      }

      this.cookies = [...cookieMap.entries()]
        .map(([k, v]) => `${k}=${v}`)
        .join('; ')

      this.expires = Date.now() + 4 * 60 * 60 * 1000

      const html = await res.text()
      const scripts = [...html.matchAll(/src=["'](\/_next\/static\/chunks\/[^"']+\.js)["']/g)]
        .map(m => `${BASE_URL}${m[1]}`)

      let discovered = null

      for (const script of scripts) {
        try {
          const r = await fetch(script, { headers: { 'User-Agent': UA } })
          if (!r.ok) continue

          const js = await r.text()
          if (!js.includes('resolveMediaAction')) continue

          const match = js.match(/createServerReference\)?\(["']([a-f0-9]{32,64})["'][^)]*["']resolveMediaAction["']/i)
            || js.match(/["']([a-f0-9]{32,64})["'][^"']{0,60}resolveMediaAction/i)

          if (match) {
            discovered = match[1]
            break
          }
        } catch {}
      }

      this.actionId = discovered || FALLBACK_ACTION_ID
      return { cookies: this.cookies, actionId: this.actionId }
    }

    parseFlightStream(raw) {
      const chunks = new Map()
      let pos = 0

      while (pos < raw.length) {
        while (pos < raw.length && (raw[pos] === '\r' || raw[pos] === '\n')) pos++
        if (pos >= raw.length) break

        const colon = raw.indexOf(':', pos)
        if (colon === -1) break

        const id = raw.slice(pos, colon)
        const next = raw[colon + 1]

        if (next === 'T') {
          const comma = raw.indexOf(',', colon + 1)
          if (comma !== -1) {
            const len = parseInt(raw.slice(colon + 2, comma), 16)
            const value = raw.slice(comma + 1, comma + 1 + len)
            chunks.set(id, value)
            pos = comma + 1 + len
            continue
          }
        }

        const nl = raw.indexOf('\n', colon + 1)
        const end = nl === -1 ? raw.length : nl
        const content = raw.slice(colon + 1, end).trim()

        try {
          chunks.set(id, JSON.parse(content))
        } catch {
          chunks.set(id, content)
        }

        pos = end + 1
      }

      return chunks
    }

    resolveReferences(value, chunks) {
      if (value === '$undefined') return null

      if (typeof value === 'string' && value.startsWith('$')) {
        const id = value.slice(1)
        if (chunks.has(id)) return this.resolveReferences(chunks.get(id), chunks)
      }

      if (Array.isArray(value)) return value.map(v => this.resolveReferences(v, chunks))

      if (value && typeof value === 'object') {
        const result = {}
        for (const [k, v] of Object.entries(value)) {
          result[k] = this.resolveReferences(v, chunks)
        }
        return result
      }

      return value
    }

    async resolve(mediaUrl, options = {}) {
      if (!mediaUrl || typeof mediaUrl !== 'string') {
        throw new Error('URL inválida')
      }

      const platform = options.platform || this.detectPlatform(mediaUrl)
      const locale = options.locale || 'id'
      const { cookies, actionId } = await this.initSession()

      const res = await fetch(`${BASE_URL}/${locale}`, {
        method: 'POST',
        headers: {
          'User-Agent': UA,
          'Accept': 'text/x-component',
          'Content-Type': 'text/plain;charset=UTF-8',
          'Next-Action': actionId,
          'Next-Router-State-Tree': NEXT_ROUTER_STATE_TREE,
          'Origin': BASE_URL,
          'Referer': `${BASE_URL}/${locale}`,
          'Cookie': cookies,
          'Sec-Fetch-Dest': 'empty',
          'Sec-Fetch-Mode': 'cors',
          'Sec-Fetch-Site': 'same-origin'
        },
        body: JSON.stringify([mediaUrl.trim(), platform, locale])
      })

      if (!res.ok) throw new Error(`OmDown HTTP ${res.status}`)

      const raw = await res.text()
      const chunks = this.parseFlightStream(raw)
      const payload = chunks.get('1')

      if (!payload) throw new Error('Respuesta inválida de OmDown')
      if (payload.success === false) throw new Error(payload.error || 'Error al resolver')

      const data = this.resolveReferences(payload.data, chunks)

      const absolute = url => {
        if (!url || typeof url !== 'string') return url
        if (/^https?:\/\//i.test(url)) return url
        return `${BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
      }

      if (data.thumbnailUrl) data.thumbnailUrl = absolute(data.thumbnailUrl)
      if (data.authorAvatar) data.authorAvatar = absolute(data.authorAvatar)
      if (data.previewUrl) data.previewUrl = absolute(data.previewUrl)

      if (data.music?.playUrl) data.music.playUrl = absolute(data.music.playUrl)

      if (Array.isArray(data.formats)) {
        data.formats = data.formats.map(fmt => {
          let dl = fmt.downloadUrl

          if (dl && dl !== 'all-playlist' && dl !== 'all-slides') {
            dl = absolute(dl)
            if (!dl.includes('download=1')) {
              dl += (dl.includes('?') ? '&' : '?') + 'download=1'
            }
          }

          return {
            ...fmt,
            dl: typeof dl === 'string' && dl.startsWith('http') ? dl : null,
            downloadUrl: dl
          }
        })
      }

      if (Array.isArray(data.slides)) {
        data.slides = data.slides.map(slide => ({
          ...slide,
          imageUrl: absolute(slide.imageUrl),
          thumbnailUrl: absolute(slide.thumbnailUrl),
          downloadUrl: absolute(slide.downloadUrl)
        }))
      }

      return {
        success: true,
        platform: data.platform || platform,
        title: data.title || null,
        author: data.author || null,
        authorAvatar: data.authorAvatar || null,
        durationLabel: data.durationLabel || null,
        thumbnailUrl: data.thumbnailUrl || null,
        previewUrl: data.previewUrl || null,
        rawUrl: data.rawUrl || mediaUrl,
        isCarousel: Boolean(data.isCarousel),
        stats: data.stats || null,
        music: data.music || null,
        slides: data.slides || null,
        formats: data.formats || [],
        sessionCookies: cookies
      }
    }
  }

  const downloader = new OmDownloader()

  app.get('/dl/aio/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const data = await downloader.resolve(url)

      return res.json({
        status: true,
        result: data
      })
    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}