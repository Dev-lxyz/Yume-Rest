/*const axios  = require("axios")
const crypto = require("crypto")

class Spotify {
  constructor() {
    this.cfg = {
      secret:         "376136387538459893883312310911992847112448894410210511297108",
      version:        61,
      client_version: "1.2.88.61.ge172202b",
      queries: {
        search: { opt: "searchDesktop",      sha: "21b3fe49546912ba782db5c47e9ef5a7dbd20329520ba0c7d0fcfadee671d24e" },
        track:  { opt: "getTrack",           sha: "612585ae06ba435ad26369870deaae23b5c8800a256cd8a57e08eddc25a37294" }
      }
    }

    this.is = axios.create({
      headers: {
        referer:        "https://open.spotify.com/",
        origin:         "https://open.spotify.com",
        "content-type": "application/json",
        accept:         "application/json",
        "user-agent":   "Mozilla/5.0 (Linux; Android 16; NX729J) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.7499.34 Mobile Safari/537.36"
      }
    })
  }

  // ── TOTP ────────────────────────────────────────────────────────────────────
  _totp(tsms) {
    const buf = Buffer.alloc(8)
    buf.writeBigInt64BE(BigInt(Math.floor((tsms / 1000) / 30)))
    const digest = crypto.createHmac("sha1", Buffer.from(this.cfg.secret, "utf8")).update(buf).digest()
    const off    = digest[digest.length - 1] & 0xf
    return ((digest.readUInt32BE(off) & 0x7fffffff) % 1000000).toString().padStart(6, "0")
  }

  // ── Token ───────────────────────────────────────────────────────────────────
  async getToken() {
    if (this.is.defaults.headers.authorization) return
    const sts = Math.floor(Date.now() / 1000)

    const { data: tk } = await this.is.get("https://open.spotify.com/api/token", {
      params: { reason: "init", productType: "web-player", totp: this._totp(Date.now()), totpServer: this._totp(sts * 1000), totpVer: String(this.cfg.version) }
    })

    const { data: cl } = await this.is.post("https://clienttoken.spotify.com/v1/clienttoken", {
      client_data: {
        client_version: this.cfg.client_version,
        client_id:      tk.clientId,
        js_sdk_data: { device_brand: "unknown", device_model: "unknown", os: "linux", os_version: "24.04", device_id: crypto.randomUUID(), device_type: "computer" }
      }
    })

    Object.assign(this.is.defaults.headers, {
      "accept-language": "en", "app-platform": "WebPlayer",
      authorization:     `Bearer ${tk.accessToken}`,
      "client-token":    cl.granted_token.token,
      "spotify-app-version": this.cfg.client_version
    })
  }

  // ── Query genérico ──────────────────────────────────────────────────────────
  async _query(name, variables) {
    await this.getToken()
    const q = this.cfg.queries[name]
    const { data } = await this.is.post("https://api-partner.spotify.com/pathfinder/v2/query", {
      variables,
      operationName: q.opt,
      extensions: { persistedQuery: { version: 1, sha256Hash: q.sha } }
    })
    return data
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────
  _link(uri) {
    if (!uri) return { id: null, url: null }
    const p = uri.split(":")
    return { id: p[2] || null, url: p[2] ? `https://open.spotify.com/${p[1]}/${p[2]}` : null }
  }

  _img(o) {
    return (o?.sources || o?.items || [])[0]?.url || null
  }

  _dur(ms) {
    const m = Math.floor(ms / 60000)
    const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")
    return `${m}:${s}`
  }

  // ── Search (solo IDs rápido) ────────────────────────────────────────────────
  async search(query, limit = 8) {
    const res = await this._query("search", {
      searchTerm: query, offset: 0, limit,
      numberOfTopResults: 5, includeAudiobooks: true,
      includeArtistHasConcertsField: false, includePreReleases: true,
      includeAuthors: false, includeEpisodeContentRatingsV2: false
    })

    const items = res.data.searchV2?.tracksV2?.items || []
    return items.map(node => node.item?.data).filter(Boolean)
  }

  // ── Track detalle ───────────────────────────────────────────────────────────
  async track(id) {
    const res = await this._query("track", { uri: `spotify:track:${id}` })
    const t   = res.data.trackUnion
    if (!t) return null

    const allArtists = [
      ...(t.firstArtist?.items || []),
      ...(t.otherArtists?.items || [])
    ]

    return {
      id:          this._link(t.uri).id,
      title:       t.name || null,
      duration:    this._dur(t.duration?.totalMilliseconds || 0),
      duration_ms: t.duration?.totalMilliseconds || 0,
      playcount:   parseInt(t.playcount) || null,
      explicit:    t.contentRating?.label === "EXPLICIT",
      type:        t.trackMediaType || "AUDIO",
      link:        this._link(t.uri).url,

      // 👤 Artistas
      artists: allArtists.map(a => ({
        id:   this._link(a.uri).id,
        name: a.profile?.name || null,
        url:  this._link(a.uri).url,
        image: this._img(a.visuals?.avatarImage)
      })),

      // 💿 Álbum
      album: {
        id:           this._link(t.albumOfTrack?.uri).id,
        name:         t.albumOfTrack?.name || null,
        url:          this._link(t.albumOfTrack?.uri).url,
        type:         t.albumOfTrack?.type || null,
        release_date: t.albumOfTrack?.date?.isoString || t.albumOfTrack?.date?.year || null,
        image:        this._img(t.albumOfTrack?.coverArt)
      },

      // 🎵 Preview
      preview_url: t.previews?.audioPreviews?.items?.[0]?.url || null
    }
  }
}

// ─── Endpoint ─────────────────────────────────────────────────────────────────

module.exports = function (app) {

  app.get("/search/spotify", async (req, res) => {
    try {
      const { q, limit = 8 } = req.query

      if (!q?.trim())
        return res.status(400).json({ status: false, message: "Falta ?q=" })

      const sp = new Spotify()

      // 1️⃣ Buscar tracks (rápido, solo data básica del search)
      const searchItems = await sp.search(q, Number(limit))

      // 2️⃣ Para cada track buscar detalle en paralelo (trae playcount, fecha, artistas completos)
      const details = await Promise.allSettled(
        searchItems.map(t => {
          const id = t.uri?.split(":")?.[2]
          return id ? sp.track(id) : Promise.resolve(null)
        })
      )

      const result = details.map((d, i) => {
        if (d.status === "fulfilled" && d.value) return d.value

        // fallback con lo del search si falla el detalle
        const t = searchItems[i]
        const id = t.uri?.split(":")?.[2]
        return {
          id,
          title:    t.name || null,
          duration: sp._dur(t.duration?.totalMilliseconds || 0),
          artists:  (t.artists?.items || []).map(a => ({ name: a.profile?.name })),
          album:    { name: t.albumOfTrack?.name, image: sp._img(t.albumOfTrack?.coverArt) },
          link:     id ? `https://open.spotify.com/track/${id}` : null
        }
      }).filter(Boolean)

      return res.json({ status: true, total: result.length, result })

    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

}
*/
module.exports = function (app) {

  const crypto = require('crypto')
  const { Buffer } = require('buffer')

  /* ─── config ─────────────────────────────────────────────── */
  const UA           = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0'
  const SECRET       = '376136387538459893883312310911992847112448894410210511297108'
  const TOTP_VERSION = 61
  const APP_VERSION  = '1.2.92.50.g97692e81'
  const FALLBACK_HASHES = [
    'eff59fa0a3d026b88b56fddbcf4bdfa16a186b8175a5c1a358c072e053c2e5b0',
    '21b3fe49546912ba782db5c47e9ef5a7dbd20329520ba0c7d0fcfadee671d24e'
  ]

  const BASE_HDR = {
    referer        : 'https://open.spotify.com/',
    origin         : 'https://open.spotify.com',
    'user-agent'   : UA,
    'accept-language': 'en'
  }

  /* ─── cache config ───────────��────────────────────────────── */
  const CACHE_TTL = 86400000 // 1 day
  const searchCache = new Map()

  function getCacheKey(q, limit) {
    return `${q.toLowerCase()}:${limit}`
  }

  function getCached(q, limit) {
    const key = getCacheKey(q, limit)
    const cached = searchCache.get(key)
    if (cached && Date.now() - cached.time < CACHE_TTL) {
      return cached.data
    }
    searchCache.delete(key)
    return null
  }

  function setCache(q, limit, data) {
    const key = getCacheKey(q, limit)
    searchCache.set(key, { data, time: Date.now() })
    // Cleanup old entries
    if (searchCache.size > 500) {
      const first = searchCache.entries().next().value
      if (first) searchCache.delete(first[0])
    }
  }

  /* ─── session cache ───────────────────────────────────────── */
  const session = { token: null, clientToken: null, expires: 0 }
  let discoveredHash = null

  /* ─── TOTP ────────────────────────────────────────────────── */
  function totp(tsms) {
    const buf = Buffer.alloc(8)
    buf.writeBigInt64BE(BigInt(Math.floor(tsms / 1000 / 30)))
    const digest = crypto.createHmac('sha1', Buffer.from(SECRET, 'utf8')).update(buf).digest()
    const offset = digest[digest.length - 1] & 0xf
    return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0')
  }

  /* ─── auth ────────────────────────────────────────────────── */
  async function getAuth(force = false) {
    if (!force && session.token && Date.now() < session.expires - 60000) return session

    const now    = Date.now()
    const params = new URLSearchParams({
      reason      : 'init',
      productType : 'web-player',
      totp        : totp(now),
      totpServer  : totp(now),
      totpVer     : String(TOTP_VERSION)
    })

    const token = await (await fetch(
      `https://open.spotify.com/api/token?${params}`,
      { headers: BASE_HDR }
    )).json()
    if (!token?.accessToken) throw new Error('Spotify token request failed')

    const client = await (await fetch('https://clienttoken.spotify.com/v1/clienttoken', {
      method : 'POST',
      headers: { ...BASE_HDR, 'content-type': 'application/json', accept: 'application/json' },
      body   : JSON.stringify({
        client_data: {
          client_version: APP_VERSION,
          client_id     : token.clientId,
          js_sdk_data   : {
            device_brand : 'unknown',
            device_model : 'unknown',
            os           : 'windows',
            os_version   : 'NT 10.0',
            device_id    : crypto.randomUUID(),
            device_type  : 'computer'
          }
        }
      })
    })).json()
    if (!client?.granted_token?.token) throw new Error('Spotify client token request failed')

    session.token       = token.accessToken
    session.clientToken = client.granted_token.token
    session.expires     = token.accessTokenExpirationTimestampMs || (now + 3_000_000)
    return session
  }

  /* ─── hash discovery ──────────────────────────────────────── */
  async function discoverHash() {
    if (discoveredHash !== null) return discoveredHash || null
    discoveredHash = ''
    try {
      const html    = await (await fetch('https://open.spotify.com/', { headers: { 'user-agent': UA } })).text()
      const mainUrl = (html.match(/https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/web-player\.[0-9a-f]+\.js/) || [])[0]
      if (!mainUrl) return null

      const mainJs     = await (await fetch(mainUrl, { headers: { 'user-agent': UA, referer: 'https://open.spotify.com/' } })).text()
      const candidates = [...new Set([...mainJs.matchAll(/https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/[\w.\-]*search[\w.\-]*\.js/g)].map(x => x[0]))]

      for (const url of candidates) {
        const chunkJs = await (await fetch(url, { headers: { 'user-agent': UA, referer: 'https://open.spotify.com/' } })).text()
        const hash    = (chunkJs.match(/"searchDesktop","query","([a-f0-9]{64})"/) || [])[1]
        if (hash) { discoveredHash = hash; break }
      }
    } catch { discoveredHash = '' }
    return discoveredHash || null
  }

  /* ─── helpers ─────────────────────────────────────────────── */
  function fmtDuration(ms) {
    const s = Math.floor((ms || 0) / 1000)
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
  }

  function fmtDate(dateStr) {
    if (!dateStr) return 'Unknown'
    try {
      return String(dateStr).trim()
    } catch {
      return 'Unknown'
    }
  }

  function fmtPopularity(popularity) {
    if (popularity === null || popularity === undefined) return '0%'
    const value = Math.min(Math.max(parseInt(popularity) || 0, 0), 100)
    return `${value}%`
  }

  function parseTrack(d) {
    if (!d) return null
    const sources = d.albumOfTrack?.coverArt?.sources || []
    const thumb   = sources.reduce((a, b) => ((b.width || 0) > (a.width || 0) ? b : a), sources[0] || {}).url || null
    const id      = (d.uri || '').split(':')[2] || null
    return {
      id,
      artist     : (d.artists?.items || []).map(a => a.profile?.name).filter(Boolean).join(', '),
      title      : d.name || null,
      duration   : fmtDuration(d.duration?.totalMilliseconds || 0),
      thumb      : thumb,
      url        : id ? `https://open.spotify.com/track/${id}` : null,
      date       : fmtDate(d.releaseDate || null),
      popularity: fmtPopularity(d.popularity || 0)
    }
  }

  async function getPreview(id) {
    if (!id) return null
    try {
      const html = await (await fetch(`https://open.spotify.com/embed/track/${id}`, { headers: { 'user-agent': UA } })).text()
      const nd   = html.match(/<script id="__NEXT_DATA__" type="application\/json">([^]*?)<\/script>/)
      if (nd) return JSON.parse(nd[1])?.props?.pageProps?.state?.data?.entity?.audioPreview?.url || null
      return (html.match(/https:\/\/p\.scdn\.co\/mp3-preview\/[a-zA-Z0-9]+/) || [])[0] || null
    } catch { return null }
  }

  async function runQuery(term, hash, limit, auth) {
    const params = new URLSearchParams({
      operationName: 'searchDesktop',
      variables    : JSON.stringify({ searchTerm: term, offset: 0, limit, numberOfTopResults: 1, includeAudiobooks: false }),
      extensions   : JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } })
    })
    return fetch(`https://api-partner.spotify.com/pathfinder/v1/query?${params}`, {
      headers: {
        ...BASE_HDR,
        accept              : 'application/json',
        'app-platform'      : 'WebPlayer',
        authorization       : `Bearer ${auth.token}`,
        'client-token'      : auth.clientToken,
        'spotify-app-version': APP_VERSION
      }
    })
  }

  async function searchData(term, limit) {
    let auth = await getAuth(false)

    const tryHashes = async (hashes) => {
      for (const hash of hashes) {
        if (!hash) continue
        let res  = await runQuery(term, hash, limit, auth)
        if (res.status === 401) { auth = await getAuth(true); res = await runQuery(term, hash, limit, auth) }
        const json = await res.json().catch(() => null)
        if (json?.data?.searchV2) return json.data.searchV2
      }
      return null
    }

    const primary = discoveredHash ? [discoveredHash, ...FALLBACK_HASHES] : FALLBACK_HASHES
    let data = await tryHashes(primary)
    if (!data) {
      const fresh = await discoverHash()
      if (fresh && !primary.includes(fresh)) data = await tryHashes([fresh])
    }
    return data
  }

  /* ─── endpoint ────────────────────────────────────────────── */
  app.get('/search/spotify', async (req, res) => {
    try {
      const { q, limit = 10 } = req.query

      if (!q) {
        return res.status(400).json({ status: false, error: "Falta parámetro ?q=" })
      }

      const lim  = Math.min(Math.max(parseInt(limit) || 5, 1), 20)
      const term = String(q).trim()

      // Check cache first
      const cached = getCached(term, lim)
      if (cached) {
        return res.json(cached)
      }

      const data = await searchData(term, lim)
      if (!data) {
        return res.status(500).json({ status: false, error: 'Sin resultados de Spotify' })
      }

      const items    = (data.tracksV2?.items || []).map(i => parseTrack(i.item?.data)).filter(Boolean).slice(0, lim)
      const previews = await Promise.all(items.map(t => getPreview(t.id)))

      const result = items.map((t, i) => ({
        id         : t.id,
        title      : t.title,
        artist     : t.artist,
        duration   : t.duration,
        date       : t.date,
        popularity : t.popularity,
        url        : t.url,
        thumbnail  : t.thumb,
        preview    : previews[i] || null
      }))

      const response = {
        status : true,
        query  : term,
        total  : result.length,
        result
      }

      // Cache the response
      setCache(term, lim, response)

      return res.json(response)

    } catch (e) {
      return res.status(500).json({ status: false, error: e.message })
    }
  })
}


