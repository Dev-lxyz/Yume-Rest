/*
 * Spotify Search v2
 * Base  : https://open.spotify.com
 * Route : GET /search/spotify2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  class Spotify {
    constructor() {
      this.secret = '376136387538459893883312310911992847112448894410210511297108'
      this.version = 61
      this.client_version = '1.2.88.61.ge172202b'
      this.tokenExp = 0

      this.api = axios.create({
        timeout: 30000,
        validateStatus: s => s < 600,
        headers: {
          referer: 'https://open.spotify.com/',
          origin: 'https://open.spotify.com',
          accept: 'application/json',
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0'
        }
      })
    }

    generateTOTP(tsms = Date.now()) {
      const counter = Math.floor((tsms / 1000) / 30)
      const buffer = Buffer.alloc(8)
      buffer.writeBigInt64BE(BigInt(counter))

      const digest = crypto
        .createHmac('sha1', Buffer.from(this.secret, 'utf8'))
        .update(buffer)
        .digest()

      const offset = digest[digest.length - 1] & 0xf
      const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1000000

      return String(code).padStart(6, '0')
    }

    async getToken() {
      if (this.api.defaults.headers.authorization && Date.now() < this.tokenExp) return true

      const sts = Math.floor(Date.now() / 1000)

      const { data: token } = await this.api.get('https://open.spotify.com/api/token', {
        params: {
          reason: 'init',
          productType: 'web-player',
          totp: this.generateTOTP(Date.now()),
          totpServer: this.generateTOTP(sts * 1000),
          totpVer: String(this.version)
        }
      })

      const { data: client } = await this.api.post('https://clienttoken.spotify.com/v1/clienttoken', {
        client_data: {
          client_version: this.client_version,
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

      Object.assign(this.api.defaults.headers, {
        'accept-language': 'en',
        'app-platform': 'WebPlayer',
        authorization: `Bearer ${token.accessToken}`,
        'client-token': client.granted_token.token,
        'spotify-app-version': this.client_version
      })

      this.tokenExp = Date.now() + 50 * 60 * 1000
      return true
    }

    async query(operationName, sha256Hash, variables) {
      await this.getToken()

      const { data } = await this.api.post('https://api-partner.spotify.com/pathfinder/v2/query', {
        variables,
        operationName,
        extensions: {
          persistedQuery: {
            version: 1,
            sha256Hash
          }
        }
      })

      return data
    }

    async search(q, limit = 10) {
      const data = await this.query(
        'searchDesktop',
        '21b3fe49546912ba782db5c47e9ef5a7dbd20329520ba0c7d0fcfadee671d24e',
        {
          searchTerm: q,
          offset: 0,
          limit,
          numberOfTopResults: 5,
          includeAudiobooks: true,
          includeArtistHasConcertsField: false,
          includePreReleases: true,
          includeAuthors: false,
          includeEpisodeContentRatingsV2: false
        }
      )

      return data?.data?.searchV2
    }
  }

  const spotify = new Spotify()

  // ============ Helpers ============

  function msToTime(ms = 0) {
    const sec = Math.floor(ms / 1000)
    const min = Math.floor(sec / 60)
    const s = sec % 60
    return `${min}:${String(s).padStart(2, '0')}`
  }

  function getImages(o) {
    return o?.sources || []
  }

  function getBestImage(images = []) {
    return images?.[0]?.url || images?.[images.length - 1]?.url || null
  }

  function formatDate(iso) {
    if (!iso) return null
    // Si es solo año
    if (/^\d{4}$/.test(iso)) return iso
    // Si es ISO completo (YYYY-MM-DD)
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) return `${m[3]}-${m[2]}-${m[1]}`
    return iso
  }

  function parseSearch(data) {
    const tracks =
      data?.tracksV2?.items ||
      data?.topResultsV2?.itemsV2?.filter(v => v.item?.__typename === 'TrackResponseWrapper') ||
      []

    return tracks.map(node => {
      const t = node.item?.data || node.data
      if (!t) return null

      const albumDate = t.albumOfTrack?.date || {}
      const releaseDate = albumDate.isoString ||
                          (albumDate.year ? `${albumDate.year}${albumDate.month ? '-' + String(albumDate.month).padStart(2, '0') : ''}${albumDate.day ? '-' + String(albumDate.day).padStart(2, '0') : ''}` : null)

      return {
        id: t.uri?.split(':')?.[2] || null,
        url: t.uri ? `https://open.spotify.com/track/${t.uri.split(':')[2]}` : null,
        title: t.name || '-',
        duration_ms: t.duration?.totalMilliseconds || 0,
        duration: msToTime(t.duration?.totalMilliseconds || 0),
        explicit: t.contentRating?.label === 'EXPLICIT',

        // 🔥 Popularidad / rank
        popularity: Number(t.playcount || 0),
        popularity_formatted: Number(t.playcount || 0).toLocaleString('en-US'),
        rank: t.rank ?? null,

        // 📅 Fecha de lanzamiento
        releaseDate: formatDate(releaseDate),
        releaseDateRaw: releaseDate,
        releaseYear: albumDate.year || null,

        // 💿 Álbum
        album: {
          name: t.albumOfTrack?.name || '-',
          year: albumDate.year || null,
          image: getBestImage(getImages(t.albumOfTrack?.coverArt))
        },

        // 👤 Artistas
        artists: (t.artists?.items || []).map(v => v.profile?.name).filter(Boolean)
      }
    }).filter(Boolean)
  }

  // ============================
  //  GET /search/spotify2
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

      const started = Date.now()
      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)

      const raw = await spotify.search(q, lim)
      const list = parseSearch(raw)

      if (!list.length) {
        return res.json({
          status: false,
          message: 'No se encontraron canciones'
        })
      }

      res.json({
        status: true,
        query: q,
        limit: lim,
        total: list.length,
        data: list,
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