module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  const BASE = 'https://j2download.com'

  // ─── Cache de token (5 min) ───
  let tokenCache = { token: null, cookie: null, nonce: null, at: 0 }
  const TOKEN_TTL = 5 * 60 * 1000

  const client = axios.create({
    timeout: 60000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5,
    headers: {
      'User-Agent': UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Referer': BASE + '/',
      'Origin': BASE
    }
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ─── Proof of Work helpers ───
  function hasLeadingZeroNibbles(bytes, difficulty) {
    const fullBytes = (difficulty / 2) | 0
    const hasHalfByte = (difficulty & 1) === 1

    for (let i = 0; i < fullBytes; i++) {
      if (bytes[i] !== 0) return false
    }
    if (hasHalfByte && (bytes[fullBytes] & 0xf0) !== 0) return false
    return true
  }

  function solvePow(challenge, nonce, difficulty, challengeType = 'classic') {
    const prefix = challengeType === 'alt' ? `pow:${nonce}:` : `pow:${challenge}:`
    const suffix = challengeType === 'alt' ? `:${challenge}` : `:${nonce}:${challenge.length}`

    for (let n = 0; n < 10000000; n++) {
      const str = `${prefix}${n}${suffix}`
      const hash = crypto.createHash('sha256').update(str).digest()
      if (hasLeadingZeroNibbles(hash, difficulty)) return String(n)
    }
    return null
  }

  // ─── Obtener token (con cache) ───
  async function getToken(force = false) {
    if (!force && tokenCache.token && Date.now() - tokenCache.at < TOKEN_TTL) {
      return { token: tokenCache.token, cookie: tokenCache.cookie, nonce: tokenCache.nonce }
    }

    // 1. Homepage
    const homeRes = await client.get(BASE, { headers: { 'Accept': 'text/html' } })
    const rawCookie = homeRes.headers['set-cookie'] || []
    const cookie = (Array.isArray(rawCookie) ? rawCookie[0] : rawCookie)?.split(';')[0] || ''
    const html = typeof homeRes.data === 'string' ? homeRes.data : String(homeRes.data)

    // 2. Extraer __BOOTSTRAP__
    const match = html.match(/window\.__BOOTSTRAP__\s*=\s*(\{.*?\});/)
    if (!match) throw new Error('No se pudo extraer __BOOTSTRAP__')

    const bootstrap = safeJson(match[1])
    if (!bootstrap) throw new Error('Bootstrap no es JSON válido')

    // 3. Resolver PoW
    const solution = solvePow(
      bootstrap.powChallenge,
      bootstrap.nonce,
      bootstrap.powDifficulty || 3,
      bootstrap.challengeType || 'classic'
    )
    if (!solution) throw new Error('No se pudo resolver el Proof-of-Work')

    // 4. Pedir token
    const authRes = await client.post(
      `${BASE}/api/auth/issue`,
      {},
      {
        headers: {
          'User-Agent': UA,
          'Referer': BASE + '/',
          'Origin': BASE,
          'Cookie': cookie,
          'X-Page-Nonce': bootstrap.nonce,
          'X-Pow-Solution': solution,
          'Accept': 'application/json, text/plain, */*'
        }
      }
    )

    const authData = safeJson(authRes.data)
    const token = authData?.accessToken
    if (!token) throw new Error(authData?.message || 'No se pudo obtener Access Token')

    tokenCache = { token, cookie, nonce: bootstrap.nonce, at: Date.now() }

    return { token, cookie, nonce: bootstrap.nonce }
  }

  // ─── Autolink (obtener medias) ───
  async function fetchAutolink(youtubeUrl, force = false) {
    const { token, cookie, nonce } = await getToken(force)

    const res = await client.post(
      `${BASE}/api/autolink`,
      { data: { url: youtubeUrl, unlock: true } },
      {
        headers: {
          'User-Agent': UA,
          'Referer': BASE + '/',
          'Origin': BASE,
          'Cookie': cookie,
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    )

    const json = safeJson(res.data)
    if (!json) throw new Error('Respuesta no JSON: ' + String(res.data).slice(0, 200))

    // Si el token expiró, refrescar y reintentar 1 vez
    if (json.error && /token|auth|expired|unauthorized/i.test(String(json.message || ''))) {
      if (!force) {
        return await fetchAutolink(youtubeUrl, true)
      }
    }

    if (json.error) throw new Error(json.message || 'Server j2download devolvió error')

    return json
  }

  // ============================
  //  GET /download/j2download
  // ============================
  app.get('/download/aio/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await fetchAutolink(url)

      res.json({
        status: true,
        data: {
          videoId: result.videoId || null,
          title: result.title || null,
          author: result.author || null,
          duration: result.duration || result.lengthSeconds || null,
          thumbnail: result.thumbnail || null,
          viewCount: result.viewCount || null,
          medias: (result.medias || []).map(m => ({
            quality: m.quality || null,
            label: m.label || null,
            url: m.url || null,
            extension: m.extension || null,
            type: m.type || null
          }))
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