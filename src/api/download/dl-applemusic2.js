/*
 * Apple Music Toolkit
 * Base  : https://amp-api.music.apple.com (oficial)
 * Routes: GET /music/track      (info + descarga)
 *         GET /music/album      (info + tracks)
 *         GET /music/playlist   (info + tracks)
 *         GET /music/artist     (info)
 *         GET /music/resolve    (auto-detecta URL)
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  // ═══════════════════════════════════════════════════════
  //  TOKEN (scraping del JS bundle de music.apple.com)
  // ═══════════════════════════════════════════════════════
  let cachedToken = null
  let tokenExpiresAt = 0

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  const BASE = 'https://amp-api.music.apple.com'

  function decodeJwt(jwt) {
    try {
      const parts = jwt.split('.')
      if (parts.length !== 3) return null
      return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    } catch {
      return null
    }
  }

  function extractToken(text) {
    const m = text.match(/(eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/)
    return m ? m[1] : null
  }

  async function findJsBundleUrl() {
    const res = await fetch('https://music.apple.com/us/browse', {
      headers: { 'User-Agent': UA, 'Accept': 'text/html' }
    })
    if (!res.ok) throw new Error(`music.apple.com HTTP ${res.status}`)
    const html = await res.text()

    const scriptMatch =
      html.match(/src="(\/assets\/index[^"]+\.js)"/) ||
      html.match(/src="(\/assets\/[^"]*index[^"]*\.js)"/) ||
      html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)

    if (scriptMatch) {
      const src = scriptMatch[1]
      return src.startsWith('http') ? src : `https://music.apple.com${src}`
    }

    const all = [...html.matchAll(/src="(\/assets\/[^"]+\.js)"/g)].map(m => m[1])
    const candidate = all.find(s => /index|main|app/i.test(s))
    if (candidate) return candidate.startsWith('http') ? candidate : `https://music.apple.com${candidate}`
    throw new Error('No se encontró JS bundle en music.apple.com')
  }

  async function fetchToken(force = false) {
    if (!force && cachedToken && Date.now() < tokenExpiresAt - 60000) return cachedToken

    const jsUrl = await findJsBundleUrl()
    const res = await fetch(jsUrl, { headers: { 'User-Agent': UA } })
    if (!res.ok) throw new Error(`JS bundle HTTP ${res.status}`)

    const token = extractToken(await res.text())
    if (!token) throw new Error('Token no encontrado en el JS bundle')

    const decoded = decodeJwt(token)
    if (!decoded) throw new Error('Token inválido')

    cachedToken = token
    tokenExpiresAt = (decoded.exp || Math.floor(Date.now() / 1000) + 3600) * 1000
    return token
  }

  // ═══════════════════════════════════════════════════════
  //  REQUEST a la API de Apple Music
  // ═══════════════════════════════════════════════════════
  async function request(path, { params = {}, method = 'GET', body } = {}) {
    let token = cachedToken || await fetchToken()

    const url = new URL(path.startsWith('http') ? path : `${BASE}${path}`)
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v))
    }

    const res = await fetch(url, {
      method,
      headers: {
        'Origin': 'https://music.apple.com',
        'User-Agent': UA,
        'Accept': 'application/json',
        'Accept-Language': 'en-US,en;q=0.9',
        'Authorization': `Bearer ${token}`
      },
      body: body ? JSON.stringify(body) : undefined
    })

    if (res.status === 401) {
      await fetchToken(true)
      return request(path, { params, method, body })
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`Apple Music API ${res.status}: ${text.slice(0, 200)}`)
    }
    return res.json()
  }

  // ═══════════════════════════════════════════════════════
  //  HELPERS
  // ═══════════════════════════════════════════════════════
  function formatArtworkUrl(artwork, opts = {}) {
    if (!artwork?.url) return null
    let url = artwork.url
    const w = opts.width || opts.size || artwork.width || 600
    const h = opts.height || opts.size || artwork.height || 600
    return url.replace('{w}', w).replace('{h}', h)
  }

  function simplify(item, artworkSize = 600) {
    if (!item) return item
    const a = item.attributes || {}
    const type = item.type || ''
    const base = {
      id: item.id,
      type: type.replace(/s$/, ''),
      name: a.name || null,
      url: a.url || null,
      artwork: a.artwork ? formatArtworkUrl(a.artwork, { size: artworkSize }) : null
    }

    if (type === 'songs' || type === 'song') {
      return {
        ...base,
        artist: a.artistName || null,
        album: a.albumName || null,
        durationSec: a.durationInMillis ? Math.round(a.durationInMillis / 1000) : null,
        releaseDate: a.releaseDate || null,
        isrc: a.isrc || null,
        genres: a.genreNames || [],
        trackNumber: a.trackNumber ?? null,
        discNumber: a.discNumber ?? null,
        previewUrl: a.previews?.[0]?.url || null
      }
    }

    if (type === 'albums' || type === 'album') {
      return {
        ...base,
        artist: a.artistName || null,
        trackCount: a.trackCount ?? null,
        releaseDate: a.releaseDate || null,
        upc: a.upc || null,
        genres: a.genreNames || [],
        recordLabel: a.recordLabel || null
      }
    }

    if (type === 'artists' || type === 'artist') {
      return { ...base, genres: a.genreNames || [] }
    }

    if (type === 'playlists' || type === 'playlist') {
      return {
        ...base,
        curator: a.curatorName || null,
        description: a.description?.short || a.description?.standard || null,
        trackCount: a.trackCount ?? null,
        lastModified: a.lastModifiedDate || null
      }
    }

    return base
  }

  function parseUrl(input) {
    try {
      const u = new URL(input)
      if (!u.hostname.includes('music.apple.com')) return null

      const parts = u.pathname.split('/').filter(Boolean)
      let storefront = 'us'
      let type = null
      let id = null
      let songId = null

      if (parts[0]?.length === 2) {
        storefront = parts[0]
        type = parts[1]
        id = parts[parts.length - 1]
      } else {
        type = parts[0]
        id = parts[parts.length - 1]
      }

      if (u.searchParams.has('i')) {
        songId = u.searchParams.get('i')
        type = 'song'
      }

      const typeMap = {
        album: 'albums',
        song: 'songs',
        songs: 'songs',
        artist: 'artists',
        playlist: 'playlists',
        'music-video': 'music-videos'
      }

      return {
        storefront,
        type: typeMap[type] || type,
        id: songId || id,
        albumId: songId ? id : null,
        originalType: type
      }
    } catch {
      return null
    }
  }

  function resolveIdOrUrl(input, expectedType) {
    if (!input) throw new Error('ID o URL requerido')

    if (String(input).startsWith('http')) {
      const parsed = parseUrl(input)
      if (!parsed) throw new Error('URL inválida (no es music.apple.com)')
      return { id: parsed.id, country: parsed.storefront, type: parsed.type }
    }

    return { id: input, country: null, type: expectedType }
  }

  // ═══════════════════════════════════════════════════════
  //  APPLE MUSIC API (get)
  // ═══════════════════════════════════════════════════════
  async function get(type, id, opts = {}) {
    const { country = 'us', include, lang = 'en-US' } = opts
    const params = { l: lang }
    if (include) params.include = Array.isArray(include) ? include.join(',') : include

    const json = await request(`/v1/catalog/${country}/${type}/${id}`, { params })
    const item = json.data?.[0] || json
    if (opts.raw) return item

    const simple = simplify(item)
    const tracks = item.relationships?.tracks?.data
    if (tracks?.length) simple.tracks = tracks.map(t => simplify(t))
    return simple
  }

  const getSong = (id, o = {}) => get('songs', id, { include: o.include || 'artists,albums', ...o })
  const getAlbum = (id, o = {}) => get('albums', id, { include: o.include || 'artists,tracks', ...o })
  const getArtist = (id, o = {}) => get('artists', id, { include: o.include || 'albums', ...o })
  const getPlaylist = (id, o = {}) => get('playlists', id, { include: o.include || 'tracks', ...o })

  async function resolve(url, opts = {}) {
    const parsed = parseUrl(url)
    if (!parsed) throw new Error('URL inválida')
    const { type, id, storefront } = parsed
    const o = { country: opts.country || storefront, ...opts }

    switch (type) {
      case 'songs':     return getSong(id, o)
      case 'albums':    return getAlbum(id, o)
      case 'artists':   return getArtist(id, o)
      case 'playlists': return getPlaylist(id, o)
      default:          return get(type, id, o)
    }
  }

  // ═══════════════════════════════════════════════════════
  //  DESCARGA MP3 (aaplmusicdownloader)
  // ═══════════════════════════════════════════════════════
  const AAPL = 'https://aaplmusicdownloader.com'

  async function getDownloadUrl(appleUrl, quality = '320') {
    const h = {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'Origin': AAPL,
      'Referer': AAPL + '/',
      'User-Agent': UA,
      'X-Requested-With': 'XMLHttpRequest',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
    }

    // 1. Cookies
    const home = await axios.get(AAPL + '/', {
      headers: { ...h, 'Accept': 'text/html,*/*' },
      validateStatus: () => true,
      timeout: 15000
    })

    const cookieStr = (home.headers['set-cookie'] || []).map(c => String(c).split(';')[0]).join('; ')
    const cookie = cookieStr ? `${cookieStr}; quality=${quality}; rank=1; dcount=1` : `quality=${quality}; rank=1; dcount=1`

    h.Cookie = cookie

    // 2. Metadata
    const req1 = await axios.get(
      `${AAPL}/api/song_url.php?url=${encodeURIComponent(appleUrl)}`,
      { headers: h, validateStatus: () => true, timeout: 20000 }
    )

    let meta = req1.data
    if (typeof meta === 'string') {
      try { meta = JSON.parse(meta) } catch { meta = {} }
    }

    let track_name = String(meta?.name || '').replace(/&amp;/g, '&').replace(/['"]/g, '')
    let artist = String(meta?.artist || '').replace(/&amp;/g, '&').replace(/['"]/g, '')
    const album = meta?.albumname || ''
    const thumb = meta?.thumb || ''
    const token = meta?.token || 'none'

    if (!track_name) throw new Error('No se obtuvo metadata de la canción')

    // 3. Convertir
    const swdBody = new URLSearchParams({
      song_name: track_name,
      artist_name: artist,
      url: appleUrl,
      token,
      zip_download: 'false',
      quality
    }).toString()

    const req2 = await axios.post(`${AAPL}/api/composer/swd.php`, swdBody, {
      headers: h,
      validateStatus: () => true,
      timeout: 30000
    })

    let dlink = req2.data?.dlink
    if (!dlink || String(dlink).trim() === '') {
      throw new Error('No se obtuvo link de descarga MP3')
    }

    return { dlink, track_name, artist, album, thumb }
  }

  // ═══════════════════════════════════════════════════════
  //  ENDPOINT: /music/track  → info + descarga
  // ═══════════════════════════════════════════════════════
  app.get('/music/track', async (req, res) => {
    try {
      const { url, id, country } = req.query
      if (!url && !id) return res.json({ status: false, message: '❀ Falta parametro ?url= o ?id=' })

      const r = resolveIdOrUrl(url || id, 'songs')
      const song = await getSong(r.id, { country: r.country || country || 'us' })

      // Intentar descargar
      let download = null
      let downloadError = null
      try {
        const dl = await getDownloadUrl(song.url)
        download = {
          url: dl.dlink,
          filename: `${dl.track_name} - ${dl.artist}.mp3`
        }
      } catch (e) {
        downloadError = e.message
      }

      res.json({
        status: true,
        data: {
          ...song,
          download,
          download_error: downloadError
        }
      })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  // ═══════════════════════════════════════════════════════
  //  ENDPOINT: /music/album  → info + tracks
  // ═══════════════════════════════════════════════════════
  app.get('/music/album', async (req, res) => {
    try {
      const { url, id, country } = req.query
      if (!url && !id) return res.json({ status: false, message: '❀ Falta parametro ?url= o ?id=' })

      const r = resolveIdOrUrl(url || id, 'albums')
      const album = await getAlbum(r.id, { country: r.country || country || 'us' })

      res.json({ status: true, data: album })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  // ═══════════════════════════════════════════════════════
  //  ENDPOINT: /music/playlist  → info + tracks
  // ═══════════════════════════════════════════════════════
  app.get('/music/playlist', async (req, res) => {
    try {
      const { url, id, country } = req.query
      if (!url && !id) return res.json({ status: false, message: '❀ Falta parametro ?url= o ?id=' })

      const r = resolveIdOrUrl(url || id, 'playlists')
      const playlist = await getPlaylist(r.id, { country: r.country || country || 'us' })

      res.json({ status: true, data: playlist })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  // ═══════════════════════════════════════════════════════
  //  ENDPOINT: /music/artist  → info
  // ═══════════════════════════════════════════════════════
  app.get('/music/artist', async (req, res) => {
    try {
      const { url, id, country } = req.query
      if (!url && !id) return res.json({ status: false, message: '❀ Falta parametro ?url= o ?id=' })

      const r = resolveIdOrUrl(url || id, 'artists')
      const artist = await getArtist(r.id, { country: r.country || country || 'us' })

      res.json({ status: true, data: artist })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  // ═══════════════════════════════════════════════════════
  //  ENDPOINT: /music/resolve  → auto-detecta tipo
  // ═══════════════════════════════════════════════════════
  app.get('/music/resolve', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const data = await resolve(url)
      res.json({ status: true, data })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

}