/*
 * Spotify Track Detail
 * Base  : https://open.spotify.com
 * Route : GET /detail/spotify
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
    track: {
      opt: 'getTrack',
      sha: '612585ae06ba435ad26369870deaae23b5c8800a256cd8a57e08eddc25a37294'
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

  // Extrae el ID desde URL o ID crudo
  function extractTrackId(input) {
    const s = String(input).trim()

    // ID crudo (22 chars base62)
    if (/^[a-zA-Z0-9]{22}$/.test(s)) return s

    // URL de Spotify
    const m = s.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?track\/([a-zA-Z0-9]{22})/)
    if (m) return m[1]

    // Spotify URI
    const u = s.match(/spotify:track:([a-zA-Z0-9]{22})/)
    if (u) return u[1]

    return null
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
  async function query(variables, opKey = 'track') {
    const { token, clientToken } = await getToken()
    const op = QUERY[opKey]

    const res = await client.post('https://api-partner.spotify.com/pathfinder/v2/query', {
      variables,
      operationName: op.opt,
      extensions: {
        persistedQuery: {
          version: 1,
          sha256Hash: op.sha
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

  // ─── Formatear track detallado ───
  function formatTrack(t) {
    if (!t) return null

    const allArtists = [
      ...(t.firstArtist?.items || []),
      ...(t.otherArtists?.items || []),
      ...(t.artists?.items || [])
    ]

    const album = t.albumOfTrack || {}
    const releaseDate = album.date?.isoString ||
      (album.date?.year
        ? `${album.date.year}${album.date.month ? '-' + String(album.date.month).padStart(2, '0') : ''}${album.date.day ? '-' + String(album.date.day).padStart(2, '0') : ''}`
        : null)

    // Formatear fecha a DD-MM-YYYY
    let formattedDate = releaseDate
    if (releaseDate && /^\d{4}-\d{2}-\d{2}/.test(releaseDate)) {
      const [y, m, d] = releaseDate.split('-')
      formattedDate = `${d}-${m}-${y}`
    }

    return {
      ...getLink(t.uri),
      name: t.name || null,
      duration_ms: t.duration?.totalMilliseconds || 0,
      duration: msToTime(t.duration?.totalMilliseconds || 0),
      explicit: t.contentRating?.label === 'EXPLICIT',
      track_number: t.trackNumber || null,
      disc_number: t.discNumber || null,

      // 🔥 Popularidad
      playcount: parseInt(t.playcount) || 0,
      playcount_formatted: (parseInt(t.playcount) || 0).toLocaleString('en-US'),

      // 📅 Fecha de lanzamiento
      release_date: formattedDate,
      release_date_raw: releaseDate,
      release_year: album.date?.year || null,

      playability: {
        playable: !!t.playability?.playable,
        reason: t.playability?.reason || null
      },

      // 💿 Álbum
      album: {
        ...getLink(album.uri),
        name: album.name || null,
        type: album.type || null,
        release_year: album.date?.year || null,
        release_date: formattedDate,
        images: getImages(album.coverArt),
        copyrights: (album.copyright?.items || []).map(c => c.text)
      },

      // 👤 Artistas
      artists: allArtists.map(a => ({
        ...getLink(a.uri),
        name: a.profile?.name || null,
        images: getImages(a.visuals?.avatarImage)
      })),

      // 🎧 Preview
      preview_url: t.audioPreview?.url || null
    }
  }

  // ============================
  //  GET /detail/spotify
  // ============================
  app.get('/detail/spotify', async (req, res) => {
    try {
      const { id, url, q } = req.query
      const input = id || url || q

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?id= o ?url='
        })
      }

      const trackId = extractTrackId(input)
      if (!trackId) {
        return res.json({
          status: false,
          message: '❀ ID o URL de Spotify inválido'
        })
      }

      const started = Date.now()
      const data = await query({ uri: `spotify:track:${trackId}` }, 'track')

      const trackUnion = data?.data?.trackUnion
      if (!trackUnion) {
        return res.json({
          status: false,
          message: 'Track no encontrado'
        })
      }

      const track = formatTrack(trackUnion)

      res.json({
        creator: 'xDonzCode',
        status: true,
        data: track,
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