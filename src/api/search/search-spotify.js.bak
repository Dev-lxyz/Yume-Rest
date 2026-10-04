/*
 * Spotify Track Search
 * Base  : https://open.spotify.com
 * Route : GET /search/spotify
 *
 * Creator: xDonzCode
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  // ─── Configuración ───
  const SECRET = '376136387538459893883312310911992847112448894410210511297108'
  const VERSION = 61
  const CLIENT_VERSION = '1.2.88.61.ge172202b'

  const QUERY = {
    search: {
      opt: 'searchDesktop',
      sha: '21b3fe49546912ba782db5c47e9ef5a7dbd20329520ba0c7d0fcfadee671d24e'
    }
  }

  // ─── Cache de token (50 min) ───
  let tokenCache = { token: null, clientToken: null, at: 0 }
  const TOKEN_TTL = 50 * 60 * 1000

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: {
      referer: 'https://open.spotify.com/',
      origin: 'https://open.spotify.com',
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0 (Linux; Android 16; NX729J) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.7499.34 Mobile Safari/537.36'
    }
  })

  // ─── Helpers ───
  function generateTOTP(tsms) {
    const counter = Math.floor(tsms / 1000 / 30)
    const buffer = Buffer.alloc(8)
    buffer.writeBigInt64BE(BigInt(counter))
    const hmac = crypto.createHmac('sha1', Buffer.from(SECRET, 'utf8')).update(buffer)
    const digest = hmac.digest()
    const offset = digest[digest.length - 1] & 0xf
    const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1000000
    return code.toString().padStart(6, '0')
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function getImages(o) {
    return (o?.sources || []).map(s => ({
      url: s.url,
      width: s.width || s.maxWidth || null,
      height: s.height || s.maxHeight || null
    }))
  }

  function getLink(uri) {
    if (!uri) return { id: null, url: null }
    const p = uri.split(':')
    return {
      uri,
      id: p[2] || null,
      url: p[2] ? `https://open.spotify.com/${p[1]}/${p[2]}` : null
    }
  }

  function msToTime(ms = 0) {
    const sec = Math.floor(ms / 1000)
    const min = Math.floor(sec / 60)
    const s = sec % 60
    return `${min}:${String(s).padStart(2, '0')}`
  }

  // Formatea fecha ISO -> DD-MM-YYYY
  function formatDate(dateObj) {
    if (!dateObj) return { raw: null, formatted: null, year: null }

    // Preferir isoString si existe
    const iso = dateObj.isoString || null

    if (iso) {
      // Limpiar posible "Z" o timezone
      const clean = iso.split('T')[0]
      const [y, m, d] = clean.split('-')
      return {
        raw: iso,
        formatted: `${d}-${m}-${y}`,
        year: parseInt(y) || dateObj.year || null
      }
    }

    // Fallback con year/month/day
    if (dateObj.year) {
      const y = dateObj.year
      const m = String(dateObj.month || 1).padStart(2, '0')
      const d = String(dateObj.day || 1).padStart(2, '0')
      return {
        raw: `${y}-${m}-${d}T00:00:00Z`,
        formatted: `${d}-${m}-${y}`,
        year: y
      }
    }

    return { raw: null, formatted: null, year: null }
  }

  // ─── Token ───
  async function getToken() {
    if (tokenCache.token && Date.now() - tokenCache.at < TOKEN_TTL) {
      return tokenCache
    }

    const sts = Math.floor(Date.now() / 1000)

    const tokenRes = await client.get('https://open.spotify.com/api/token', {
      params: {
        reason: 'init',
        productType: 'web-player',
        totp: generateTOTP(Date.now()),
        totpServer: generateTOTP(sts * 1000),
        totpVer: String(VERSION)
      }
    })

    const token = safeJson(tokenRes.data)
    if (!token?.accessToken) throw new Error('No se pudo obtener access token')

    const clientRes = await client.post('https://clienttoken.spotify.com/v1/clienttoken', {
      client_data: {
        client_version: CLIENT_VERSION,
        client_id: token.clientId,
        js_sdk_data: {
          device_brand: 'unknown',
          device_model: 'unknown',
          os: 'linux',
          os_version: '24.04',
          device_id: crypto.randomUUID(),
          device_type: 'computer'
        }
      }
    })

    const clientData = safeJson(clientRes.data)
    const clientToken = clientData?.granted_token?.token
    if (!clientToken) throw new Error('No se pudo obtener client token')

    tokenCache = {
      token: token.accessToken,
      clientToken,
      at: Date.now()
    }

    return tokenCache
  }

  // ─── Query a pathfinder ───
  async function query(variables) {
    const { token, clientToken } = await getToken()

    const res = await client.post('https://api-partner.spotify.com/pathfinder/v2/query', {
      variables,
      operationName: QUERY.search.opt,
      extensions: {
        persistedQuery: {
          version: 1,
          sha256Hash: QUERY.search.sha
        }
      }
    }, {
      headers: {
        'authorization': `Bearer ${token}`,
        'client-token': clientToken,
        'accept-language': 'en',
        'app-platform': 'WebPlayer',
        'spotify-app-version': CLIENT_VERSION
      }
    })

    const data = safeJson(res.data)
    if (!data) throw new Error('Respuesta no JSON')
    if (data.errors) throw new Error(data.errors[0]?.message || 'Error en Spotify')

    return data
  }

  // ─── Formatear track (search) ───
  function formatTrack(t) {
    const album = t.albumOfTrack || {}
    const dateInfo = formatDate(album.date)
    const playcount = parseInt(t.playcount) || 0

    return {
      ...getLink(t.uri),
      name: t.name || null,
      duration_ms: t.duration?.totalMilliseconds || 0,
      duration: msToTime(t.duration?.totalMilliseconds || 0),
      explicit: t.contentRating?.label === 'EXPLICIT',

      // 🔥 Popularidad
      playcount,
      playcount_formatted: playcount.toLocaleString('en-US'),

      // 📅 Fecha
      release_date: dateInfo.formatted,
      release_date_raw: dateInfo.raw,
      release_year: dateInfo.year,

      playability: {
        playable: !!t.playability?.playable,
        reason: t.playability?.reason || null
      },

      // 👤 Artistas (solo name + link)
      artists: (t.artists?.items || []).map(a => ({
        ...getLink(a.uri),
        name: a.profile?.name || null
      })),

      // 💿 Álbum (con fecha formateada + imágenes)
      album: {
        ...getLink(album.uri),
        name: album.name || null,
        type: album.type || null,
        release_year: dateInfo.year,
        release_date: dateInfo.formatted,
        release_date_raw: dateInfo.raw,
        images: getImages(album.coverArt)
      }
    }
  }

  // ============================
  //  GET /search/spotify
  // ============================
  app.get('/search/spotify', async (req, res) => {
    try {
      const { q, limit = 10 } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)
      const started = Date.now()

      const data = await query({
        searchTerm: q,
        offset: 0,
        limit: lim,
        numberOfTopResults: 5,
        includeAudiobooks: true,
        includeArtistHasConcertsField: false,
        includePreReleases: true,
        includeAuthors: false,
        includeEpisodeContentRatingsV2: false
      })

      const items = data?.data?.searchV2?.tracksV2?.items || []

      const tracks = items
        .map(node => node.item?.data)
        .filter(Boolean)
        .map(formatTrack)

      res.json({
        creator: 'xDonzCode',
        status: true,
        query: q,
        limit: lim,
        total: tracks.length,
        tracks,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        creator: 'xDonzCode',
        status: false,
        message: err.message
      })
    }
  })

}