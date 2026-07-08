module.exports = function (app) {

  const axios = require('axios')

  const config = {
    apiUrl: 'https://api.vidssave.com/api/contentsite_api/media/parse',
    websiteUrl: 'https://vidssave.com',
    domain: 'api-ak.vidssave.com'
  }

  const agents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  ]

  function randomUA() {
    return agents[Math.floor(Math.random() * agents.length)]
  }

  function formatSize(bytes) {
    if (!bytes || bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return (bytes / Math.pow(k, i)).toFixed(2) + ' ' + sizes[i]
  }

  const AUTH_PATTERNS = [
    /auth['":\s]+['"](\d{8}[a-z]{7})['"]/i,
    /auth\s*=\s*['"](\d{8}[a-z]{7})['"]/i,
    /['"]auth['"]\s*:\s*['"](\d{8}[a-z]{7})['"]/i,
    /data-auth=['"](\d{8}[a-z]{7})['"]/i,
    /var\s+auth\s*=\s*['"](\d{8}[a-z]{7})['"]/i,
    /let\s+auth\s*=\s*['"](\d{8}[a-z]{7})['"]/i,
    /const\s+auth\s*=\s*['"](\d{8}[a-z]{7})['"]/i
  ]

  function matchAuth(text) {
    for (const p of AUTH_PATTERNS) {
      const m = text.match(p)
      if (m?.[1]) return m[1]
    }
    return null
  }

  // cache de auth para no extraerla en cada request
  let cachedAuth = null
  let cacheAt = 0
  const CACHE_TTL = 30 * 60 * 1000 // 30 min

  async function getAuth(ua) {
    if (cachedAuth && Date.now() - cacheAt < CACHE_TTL) return cachedAuth

    const res = await axios.get(config.websiteUrl, {
      headers: { 'User-Agent': ua, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
      timeout: 30000
    })

    const html = res.data
    let auth = matchAuth(html)

    if (!auth) {
      const jsFiles = [...html.matchAll(/src=['"]([^'"]*\.js[^'"]*)['"]/gi)].map(m => m[1])
      for (const jsUrl of jsFiles) {
        try {
          const full = jsUrl.startsWith('http') ? jsUrl : `${config.websiteUrl}${jsUrl}`
          const jsRes = await axios.get(full, { headers: { 'User-Agent': ua }, timeout: 15000 })
          auth = matchAuth(jsRes.data)
          if (auth) break
        } catch {}
      }
    }

    if (!auth) throw new Error('Failed to extract auth key from website')

    cachedAuth = auth
    cacheAt = Date.now()
    return auth
  }

  async function vidssave(url) {
    const ua = randomUA()
    const auth = await getAuth(ua)

    const params = new URLSearchParams()
    params.append('auth', auth)
    params.append('domain', config.domain)
    params.append('origin', 'source')
    params.append('link', url)

    const res = await axios.post(config.apiUrl, params.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': ua,
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Origin': config.websiteUrl,
        'Referer': `${config.websiteUrl}/`
      },
      timeout: 60000
    })

    if (res.data?.status !== 1) {
      throw new Error(res.data?.msg || res.data?.message || 'Unknown error')
    }

    const data = res.data.data
    const videos = []
    const audios = []

    if (Array.isArray(data.media)) {
      for (const m of data.media) {
        if (m.type === 'video' && m.resources) {
          for (const r of m.resources) {
            if (r.download_url) {
              videos.push({
                quality     : r.quality || 'unknown',
                format      : r.format || 'MP4',
                size        : formatSize(r.size),
                download_url: r.download_url
              })
            }
          }
        } else if (m.type === 'audio' && m.resources) {
          for (const r of m.resources) {
            if (r.download_url) {
              audios.push({
                quality     : r.quality || 'unknown',
                format      : r.format || 'MP3',
                size        : formatSize(r.size),
                download_url: r.download_url
              })
            }
          }
        }
      }
    }

    videos.sort((a, b) => (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0))

    return {
      id           : data.id,
      title        : data.title,
      thumbnail    : data.thumbnail,
      duration     : data.duration,
      publish_ts   : data.publish_ts,
      like_count   : data.like_count || 0,
      comment_count: data.comment_count || 0,
      videos,
      audios
    }
  }

  app.get('/download/youtube', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url='
        })
      }

      const result = await vidssave(url)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      // si falla el auth cacheado, lo limpiamos para que se renueve
      if (err.message.includes('auth') || err.message.includes('HTTP 4')) {
        cachedAuth = null
        cacheAt = 0
      }
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
