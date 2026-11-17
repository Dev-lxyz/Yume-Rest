module.exports = function (app) {
  const axios = require('axios')
  const { writeFileSync, mkdirSync } = require('node:fs')
  const { join } = require('node:path')

  const Y2MATE_HOME            = 'https://y2mate.gs'
  const Y2MATE_API_KEY         = 'y2mate_e71867d801cecbcb99e2dc040cc04cd29f1f47e02db58780712f017526a9795b'
  const Y2MATE_ENDPOINT        = 'etacloud.org'
  const Y2MATE_FALLBACK_WORKER = 'https://fancy-sea-5d3d.holy-breeze-fec5.workers.dev'

  const TUBEAPI_HOME        = 'https://tubeapi.org'
  const TUBEAPI_API_KEY     = '66d0abdc85f3b52ac9df11d95ebce90a'
  const TUBEAPI_INIT_WORKER = 'https://royal-forest-deb8.holy-breeze-fec5.workers.dev'

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': Y2MATE_HOME + '/',
    'Origin': Y2MATE_HOME,
    'Sec-Ch-Ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'cross-site'
  }

  const TIMEOUT_MS        = 30000
  const MAX_RETRIES       = 3
  const RETRY_DELAY_MS    = 1500
  const POLL_INTERVAL_MS  = 4000
  const POLL_MAX_ATTEMPTS = 30

  const CACHE_TTL = 5 * 60 * 1000
  const cache     = new Map()

  const OUTPUT_DIR = join(process.cwd(), 'outputs')
  mkdirSync(OUTPUT_DIR, { recursive: true })

  function saveOutput(name, data) {
    const ts = new Date().toISOString().replace(/[:.]/g, '-')
    const file = join(OUTPUT_DIR, `${name}-${ts}.json`)
    try {
      writeFileSync(file, JSON.stringify(data, null, 2))
      return file
    } catch {
      return null
    }
  }

  const _sleep    = (ms) => new Promise((r) => setTimeout(r, ms))
  const b64encode = (s)  => Buffer.from(s, 'utf8').toString('base64')

  async function fetchJson(url, opts = {}) {
    const headers = { ...HEADERS }
    if (opts.referer !== undefined) headers.Referer = opts.referer
    if (opts.origin  !== undefined) headers.Origin  = opts.origin
    if (opts.headers) Object.assign(headers, opts.headers)

    let lastErr
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await axios.get(url, {
          headers,
          timeout: TIMEOUT_MS,
          params: opts.params,
          maxRedirects: 5,
          validateStatus: () => true,
          responseType: opts.responseType || 'json'
        })
        return { status: res.status, data: res.data, headers: res.headers }
      } catch (err) {
        lastErr = err
        if (attempt === MAX_RETRIES) break
        await _sleep(RETRY_DELAY_MS * attempt)
      }
    }
    throw new Error(`Gagal fetch ${url} setelah ${MAX_RETRIES}x: ${lastErr?.message}`)
  }

  function extractVideoId(input) {
    if (!input) return null
    const s = String(input).trim()
    if (/^[a-zA-Z0-9-_]{11}$/.test(s)) return s
    const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/|v\/)|[?&]v=)([a-zA-Z0-9-_]{11})/)
    return m ? m[1] : null
  }

  function normalizeFormat(f) {
    if (!f) return 'mp3'
    const v = String(f).toLowerCase().trim()
    return (v === 'mp3' || v === 'mp4') ? v : null
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return 'unknown'
    const units = ['B', 'KB', 'MB', 'GB']
    let i = 0, n = bytes
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++ }
    return `${n.toFixed(1)} ${units[i]}`
  }

  function detectMagic(buf) {
    if (!buf || buf.length < 4) return null
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33)
      return { type: 'mp3', magic: 'ID3', description: 'MP3 audio (ID3v2 tag)' }
    if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      return { type: 'mp3', magic: 'FFFA/FFFB', description: 'MP3 audio (MPEG frame sync)' }
    if (buf.length >= 8 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
      const brand = buf.slice(8, 12).toString('ascii')
      return { type: 'mp4', magic: 'ftyp', description: `MP4 video (ftyp brand: ${brand})` }
    }
    return { type: 'unknown', magic: buf.slice(0, 8).toString('hex'), description: 'unknown format' }
  }

  async function auth() {
    const r = await fetchJson(`https://eta.${Y2MATE_ENDPOINT}/api/v1/auth`, {
      params: { api_key: Y2MATE_API_KEY, _: Date.now() }
    })
    if (r.status !== 200) throw new Error(`y2mate auth HTTP ${r.status}`)
    if (r.data?.error > 0) throw new Error(`y2mate auth error ${r.data.error}`)
    if (!r.data?.key)      throw new Error('y2mate auth: no key')
    return { geo: r.data.geo, key: r.data.key }
  }

  async function initY2mate(bearerKey) {
    const r = await fetchJson(`https://eta.${Y2MATE_ENDPOINT}/api/v1/init`, {
      params: { _: Date.now() },
      headers: { Authorization: `Bearer ${bearerKey}` }
    })
    if (r.status !== 200) throw new Error(`y2mate init HTTP ${r.status}`)
    if (r.data?.error > 0) throw new Error(`y2mate init error ${r.data.error}`)
    if (!r.data?.convertURL) throw new Error('y2mate init: no convertURL')
    return { convertURL: r.data.convertURL }
  }

  async function convert(convertURL, videoId, format) {
    const sep = convertURL.includes('?') ? '&' : '?'
    const url = `${convertURL}${sep}v=${videoId}&f=${format}&_=${Date.now()}`
    const r = await fetchJson(url)
    if (r.status === 429) throw new Error('y2mate convert: rate-limited (429)')
    if (r.status !== 200) throw new Error(`y2mate convert HTTP ${r.status}`)
    const d = r.data
    if (d?.error > 0) throw new Error(`y2mate convert error ${d.error}`)

    if (d.redirect === 1 && d.redirectURL) return convert(d.redirectURL, videoId, format)
    if (d.status === 'download' && d.downloadURL)
      return { done: true, downloadURL: d.downloadURL, title: d.title }
    if (d.status === 'progress' && d.progressURL)
      return { done: false, progressURL: d.progressURL, downloadURL: d.downloadURL, title: d.title }

    throw new Error(`y2mate convert: unknown response ${JSON.stringify(d).slice(0, 200)}`)
  }

  async function pollProgress(progressURL, downloadURL) {
    const sep = progressURL.includes('?') ? '&' : '?'
    let lastProgress = -1

    for (let i = 1; i <= POLL_MAX_ATTEMPTS; i++) {
      const r = await fetchJson(`${progressURL}${sep}_=${Date.now()}`)
      if (r.status === 429) throw new Error('y2mate progress: rate-limited (429)')
      if (r.status !== 200) throw new Error(`y2mate progress HTTP ${r.status}`)
      const d = r.data
      if (d?.error > 0) throw new Error(`y2mate progress error ${d.error}`)

      if (d.progress != null && d.progress !== lastProgress) lastProgress = d.progress
      if (d.progress >= 3) return { downloadURL, title: d.title }

      await _sleep(POLL_INTERVAL_MS)
    }
    throw new Error(`y2mate progress: timeout após ${POLL_MAX_ATTEMPTS} polls`)
  }

  async function fallbackConvert(videoId, format) {
    const url = `${Y2MATE_FALLBACK_WORKER}/?m=i&k=${Y2MATE_API_KEY}&v=${videoId}&f=${format}&_=${Date.now()}`
    const r = await fetchJson(url)
    if (r.status !== 200) throw new Error(`y2mate fallback HTTP ${r.status}`)
    if (r.data?.error > 0) throw new Error(`y2mate fallback error ${r.data.error}`)
    const d = r.data
    if (d.status === 'download' && d.downloadURL)
      return { done: true, downloadURL: d.downloadURL, title: d.title }
    if (d.status === 'progress' && d.progressURL)
      return { done: false, progressURL: d.progressURL, downloadURL: d.downloadURL, title: d.title }
    throw new Error('y2mate fallback: unknown response')
  }

  async function scrapeY2mateDirect(videoId, format) {
    try {
      const { key } = await auth()
      const { convertURL } = await initY2mate(key)
      const r = await convert(convertURL, videoId, format)
      if (r.done) return { provider: 'y2mate-direct', downloadURL: r.downloadURL, title: r.title }
      const p = await pollProgress(r.progressURL, r.downloadURL)
      return { provider: 'y2mate-direct', downloadURL: p.downloadURL, title: p.title || r.title }
    } catch (err) {
      const r = await fallbackConvert(videoId, format)
      if (r.done) return { provider: 'y2mate-fallback', downloadURL: r.downloadURL, title: r.title }
      const p = await pollProgress(r.progressURL, r.downloadURL)
      return { provider: 'y2mate-fallback', downloadURL: p.downloadURL, title: p.title || r.title }
    }
  }

  async function initTubeapi(videoId, format) {
    const r = await fetchJson(TUBEAPI_INIT_WORKER + '/', {
      params: { v: videoId, f: format, e: 'i', api_key: TUBEAPI_API_KEY, _: Date.now() },
      referer: TUBEAPI_HOME + '/', origin: TUBEAPI_HOME
    })
    if (r.status !== 200) throw new Error(`tubeapi init HTTP ${r.status}`)
    if (!r.data?.statusUrl) throw new Error('tubeapi init: no statusUrl')
    return {
      statusUrl: r.data.statusUrl,
      title: r.data.title || '',
      duration: r.data.duration || 0,
      domain: r.data.domain || ''
    }
  }

  async function pollStatus(statusUrl, title) {
    const uB64 = b64encode(statusUrl)
    let lastProgress = -1
    let lastTitle = title

    for (let i = 1; i <= POLL_MAX_ATTEMPTS; i++) {
      const r = await fetchJson(TUBEAPI_INIT_WORKER + '/', {
        params: { u: uB64, e: 'p', api_key: TUBEAPI_API_KEY, _: Date.now() },
        referer: TUBEAPI_HOME + '/', origin: TUBEAPI_HOME
      })
      if (r.status !== 200) throw new Error(`tubeapi poll HTTP ${r.status}`)
      const d = r.data
      if (d?.status === 'fail') throw new Error('tubeapi poll fail')

      if (d.progress != null && d.progress !== lastProgress) {
        lastProgress = d.progress
        if (d.title) lastTitle = d.title
      }
      if (d.status === 'completed' && d.downloadUrl) {
        return { downloadUrl: d.downloadUrl, title: lastTitle, duration: d.duration }
      }
      await _sleep(POLL_INTERVAL_MS)
    }
    throw new Error(`tubeapi poll: timeout após ${POLL_MAX_ATTEMPTS} polls`)
  }

  async function scrapeTubeapi(videoId, format) {
    const initResp = await initTubeapi(videoId, format)
    const poll = await pollStatus(initResp.statusUrl, initResp.title)
    return {
      provider: 'tubeapi',
      downloadUrl: poll.downloadUrl,
      title: poll.title || initResp.title,
      duration: poll.duration || initResp.duration,
      domain: initResp.domain
    }
  }

  async function resolveDownloadUrl(downloadUrl) {
    const headers = { ...HEADERS }
    delete headers.Origin

    let finalUrl    = downloadUrl
    let fileSize    = 0
    let mimeType    = ''
    let filename    = ''
    let sampleMagic = null

    let currentUrl = downloadUrl
    for (let hop = 0; hop < 10; hop++) {
      let res
      try {
        res = await axios.head(currentUrl, {
          headers, timeout: TIMEOUT_MS, maxRedirects: 0, validateStatus: () => true
        })
      } catch {
        res = await axios.get(currentUrl, {
          headers: { ...headers, Range: 'bytes=0-102399' },
          timeout: TIMEOUT_MS, maxRedirects: 0, validateStatus: () => true,
          responseType: 'arraybuffer'
        })
        if (res.status === 200 || res.status === 206) {
          fileSize = parseInt(res.headers['content-length'] || res.data?.length || 0, 10)
          mimeType = res.headers['content-type'] || ''
          const cd = res.headers['content-disposition'] || ''
          const fn = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i)
          if (fn) filename = decodeURIComponent(fn[1])
          if (Buffer.isBuffer(res.data)) sampleMagic = detectMagic(res.data)
          break
        }
      }

      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        currentUrl = new URL(res.headers.location, currentUrl).toString()
        finalUrl   = currentUrl
        continue
      }
      if (res.status === 200 || res.status === 206) {
        fileSize = parseInt(res.headers['content-length'] || 0, 10)
        mimeType = res.headers['content-type'] || ''
        const cd = res.headers['content-disposition'] || ''
        const fn = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i)
        if (fn) filename = decodeURIComponent(fn[1])
        break
      }
      break
    }

    if (!sampleMagic && finalUrl) {
      try {
        const s = await axios.get(finalUrl, {
          headers: { ...headers, Range: 'bytes=0-102399' },
          timeout: TIMEOUT_MS, maxRedirects: 5, validateStatus: () => true,
          responseType: 'arraybuffer'
        })
        if ((s.status === 200 || s.status === 206) && Buffer.isBuffer(s.data)) {
          sampleMagic = detectMagic(s.data)
          if (!fileSize) fileSize = parseInt(s.headers['content-length'] || s.data.length, 10)
          if (!mimeType) mimeType = s.headers['content-type'] || ''
        }
      } catch {}
    }

    return {
      rootUrl: finalUrl,
      fileSize,
      fileSizeHuman: formatBytes(fileSize),
      mimeType,
      filename,
      magic: sampleMagic,
      verified: !!sampleMagic || !!fileSize
    }
  }

  async function scrape(videoId, format, provider) {
    if (provider === 'tubeapi') return scrapeTubeapi(videoId, format)
    if (provider === 'y2mate')  return scrapeY2mateDirect(videoId, format)
    try {
      return await scrapeY2mateDirect(videoId, format)
    } catch {
      return scrapeTubeapi(videoId, format)
    }
  }

  app.get('/download/ytv', async (req, res) => {
    try {
      const { url, format = 'mp4', provider = 'auto', resolve, save } = req.query

      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const videoId = extractVideoId(url)
      if (!videoId) return res.json({ status: false, message: 'URL de YouTube no válida' })

      const fmt = normalizeFormat(format)
      if (!fmt) return res.json({ status: false, message: 'format debe ser mp3 o mp4' })

      if (!['auto', 'y2mate', 'tubeapi'].includes(provider)) {
        return res.json({ status: false, message: 'provider debe ser auto | y2mate | tubeapi' })
      }

      const cacheKey = `${videoId}:${fmt}:${provider}`
      const cached = cache.get(cacheKey)
      if (cached && cached.expires > Date.now()) {
        return res.json({ status: true, cached: true, data: cached.data })
      }

      const result = await scrape(videoId, fmt, provider)
      const downloadUrl = result.downloadURL || result.downloadUrl
      if (!downloadUrl) return res.json({ status: false, message: 'Sin URL de descarga' })

      let verify = null
      if (resolve !== 'false') {
        try { verify = await resolveDownloadUrl(downloadUrl) } catch {}
      }

      const data = {
        videoId,
        title:         result.title || 'Unknown Title',
        format:        fmt,
        provider:      result.provider,
        duration:      result.duration || null,
        downloadUrl:   verify?.rootUrl || downloadUrl,
        fileSize:      verify?.fileSize || null,
        fileSizeHuman: verify?.fileSizeHuman || null,
        mimeType:      verify?.mimeType || null,
        filename:      verify?.filename || null,
        verified:      verify?.verified || false,
        magic:         verify?.magic || null
      }

      cache.set(cacheKey, { data, expires: Date.now() + CACHE_TTL })

      let savedFile = null
      if (save === 'true') savedFile = saveOutput(`ytmp3-${videoId}`, data)

      res.json({ status: true, cached: false, saved: savedFile || false, data })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  setInterval(() => {
    const now = Date.now()
    for (const [k, v] of cache) if (v.expires < now) cache.delete(k)
  }, CACHE_TTL).unref?.()
}