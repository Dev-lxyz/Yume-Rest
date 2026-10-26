/*
 * Spotify Search - Playlist & Album (with tracks + link + date)
 * Base  : https://open.spotify.com
 * Routes: GET /search/spotify/playlist
 *         GET /search/spotify/album
 *
 * Creator : phrzy
 * Channel : https://whatsapp.com/channel/0029VbD1zGq6mYPUbtVh6U0L/121
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'

  const HASH = {
    search: 'eff59fa0a3d026b88b56fddbcf4bdfa16a186b8175a5c1a358c072e053c2e5b0',
    album: 'b9bfabef66ed756e5e13f68a942deb60bd4125ec1f1be8cc42769dc0259b4b10',
    playlist: 'a65e12194ed5fc443a1cdebed5fabe33ca5b07b987185d63c72483867ad13cb4'
  }

  let cachedToken = null

  function duration(ms) {
    if (!ms) return '0:00'
    const m = Math.floor(ms / 60000)
    const s = Math.floor((ms % 60000) / 1000)
    return m + ':' + String(s).padStart(2, '0')
  }

  async function getHtml(url) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (!res.ok) return null
    return res.text()
  }

  async function getAccessToken() {
    if (cachedToken) return cachedToken
    const html = await getHtml('https://open.spotify.com/embed/track/6PQ88X9TkUIAUIZJHW2upE')
    if (!html) return null
    const m = html.match(/__NEXT_DATA__.*?>(.*?)<\/script/s)
    if (!m) return null
    try {
      cachedToken = JSON.parse(m[1]).props.pageProps.state.settings.session.accessToken
      return cachedToken
    } catch {
      return null
    }
  }

  async function graph(op, hash, variables) {
    const token = await getAccessToken()
    if (!token) return { error: 'No se pudo obtener access token' }

    const path = '/pathfinder/v1/query?operationName=' + op +
      '&variables=' + encodeURIComponent(JSON.stringify(variables)) +
      '&extensions=' + encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } }))

    const res = await fetch('https://api-partner.spotify.com' + path, {
      headers: { 'Authorization': 'Bearer ' + token, 'User-Agent': UA }
    })
    if (!res.ok) return { error: op + ' failed: ' + res.status }

    const data = await res.json()
    if (data.errors && data.errors.length) return { error: data.errors[0].message }
    return data.data
  }

  function imgUrl(img) {
    if (!img) return null
    const sources = img.sources ||
      (img.items && img.items[0] && img.items[0].sources) ||
      (img.image && img.image.sources) ||
      (img.coverArt && img.coverArt.sources)
    return sources && sources[0] ? sources[0].url : null
  }

  function artistsName(items) {
    return (items || []).map(a => (a.profile && a.profile.name) || a.name || '')
  }

  function unwrap(item) {
    return (item.item && item.item.data) || item.data || item
  }

  function formatDate(dateObj) {
    if (!dateObj) return null
    if (dateObj.isoString) return dateObj.isoString
    if (dateObj.year) {
      const y = dateObj.year
      const m = dateObj.month ? String(dateObj.month).padStart(2, '0') : null
      const d = dateObj.day ? String(dateObj.day).padStart(2, '0') : null
      return m && d ? `${y}-${m}-${d}` : (m ? `${y}-${m}` : String(y))
    }
    return null
  }

  // ═══════════════════════════════════════════
  //  Formatters
  // ═══════════════════════════════════════════
  function fmtTrack(t) {
    const albumOf = t.albumOfTrack || {}
    const id = t.id || (t.uri ? t.uri.split(':').pop() : null)

    return {
      title: t.name || null,
      id,
      uri: t.uri || null,
      link: id ? `https://open.spotify.com/track/${id}` : null,
      trackNumber: t.trackNumber || null,
      discNumber: t.discNumber || null,
      artists: artistsName(t.artists?.items || t.firstArtist?.items || t.otherArtists?.items),
      album: albumOf.name || null,
      releaseDate: formatDate(albumOf.date),
      duration: duration(t.duration?.totalMilliseconds),
      explicit: t.contentRating ? t.contentRating.label === 'EXPLICIT' : false,
      playcount: t.playcount || null,
      cover: imgUrl(albumOf.coverArt)
    }
  }

  // ═══════════════════════════════════════════
  //  Fetch detalle completo de playlist
  // ═══════════════════════════════════════════
  async function fetchPlaylistDetail(id, maxTracks = 100) {
    const data = await graph('fetchPlaylist', HASH.playlist, {
      uri: 'spotify:playlist:' + id,
      offset: 0,
      limit: Math.min(maxTracks, 100),
      enableWatchFeedEntrypoint: false
    })

    if (data?.error) return null
    const p = data && data.playlistV2
    if (!p || p.__typename === 'NotFound') return null

    const content = p.content || {}
    const items = content.items || []

    const tracks = items.map(i => {
      const t = (i.itemV2 && i.itemV2.data) || i.data || i
      return fmtTrack(t)
    })

    return {
      id: p.id,
      name: p.name,
      uri: p.uri,
      link: p.id ? `https://open.spotify.com/playlist/${p.id}` : null,
      description: p.description || null,
      owner: p.ownerV2?.data?.username || null,
      followers: typeof p.followers === 'number' ? p.followers : (p.followers?.totalCount || 0),
      trackCount: content.totalCount || tracks.length,
      cover: imgUrl(p.images),
      lastModified: formatDate(p.lastModifiedDate),
      lastModifiedAt: p.lastModifiedAt?.isoString || null,
      tracks
    }
  }

  // ═══════════════════════════════════════════
  //  Fetch detalle completo de álbum
  // ═══════════════════════════════════════════
  async function fetchAlbumDetail(id) {
    const data = await graph('getAlbum', HASH.album, {
      uri: 'spotify:album:' + id,
      locale: '',
      offset: 0,
      limit: 50
    })

    if (data?.error) return null
    const a = data && data.albumUnion
    if (!a) return null

    const rawTracks = a.tracksV2 ? a.tracksV2.items : (a.trackList ? a.trackList.items : [])
    const tracks = rawTracks.map(i => fmtTrack(i.track || i))

    return {
      id: a.id,
      name: a.name,
      uri: a.uri,
      link: a.id ? `https://open.spotify.com/album/${a.id}` : null,
      artists: artistsName(a.artists?.items),
      releaseDate: formatDate(a.date),
      totalTracks: a.tracksV2?.totalCount || tracks.length,
      copyright: a.copyright ? a.copyright.items.map(c => c.text) : [],
      cover: imgUrl(a.coverArt),
      tracks
    }
  }

  // ═══════════════════════════════════════════
  //  Concurrency helper
  // ═══════════════════════════════════════════
  async function mapWithConcurrency(arr, limit, fn) {
    const out = new Array(arr.length)
    let i = 0
    async function worker() {
      while (i < arr.length) {
        const idx = i++
        out[idx] = await fn(arr[idx], idx)
      }
    }
    const workers = Array.from({ length: Math.min(limit, arr.length) }, worker)
    await Promise.all(workers)
    return out
  }

  // ═══════════════════════════════════════════
  //  Cache 5 min
  // ═══════════════════════════════════════════
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // ═══════════════════════════════════════════
  //  Search base
  // ═══════════════════════════════════════════
  async function searchByType(query, type, limit, detail = true) {
    const variables = {
      searchTerm: query,
      offset: 0,
      limit,
      numberOfTopResults: 5,
      includeAudiobooks: true,
      includePreReleases: true,
      includeAlbumPreReleases: false,
      includeAuthors: false,
      includeEpisodeContentRatingsV2: false
    }

    const data = await graph('searchDesktop', HASH.search, variables)
    if (data?.error) throw new Error(data.error)

    const sv = data && data.searchV2
    if (!sv) throw new Error('Sin resultados de búsqueda')

    const rawItems = []

    if (type === 'playlist' && sv.playlists) {
      for (const item of sv.playlists.items) {
        const d = unwrap(item)
        if (d) rawItems.push(d)
      }
    }

    if (type === 'album' && sv.albumsV2) {
      for (const item of sv.albumsV2.items) {
        const d = unwrap(item)
        if (d) rawItems.push(d)
      }
    }

    // Sin detalle: devolver solo info básica
    if (!detail) {
      return rawItems.map(d => {
        const id = d.id || (d.uri ? d.uri.split(':').pop() : null)
        if (type === 'playlist') {
          return {
            type: 'playlist',
            name: d.name,
            id,
            uri: d.uri,
            link: id ? `https://open.spotify.com/playlist/${id}` : null,
            owner: d.ownerV2 ? (d.ownerV2.data || d.ownerV2).username : null,
            description: d.description || null,
            cover: imgUrl(d.images)
          }
        }
        return {
          type: 'album',
          name: d.name,
          id,
          uri: d.uri,
          link: id ? `https://open.spotify.com/album/${id}` : null,
          artists: artistsName(d.artists?.items),
          releaseDate: formatDate(d.date),
          cover: imgUrl(d.coverArt)
        }
      })
    }

    // Con detalle: fetch en paralelo (máx 5 concurrentes)
    const detailed = await mapWithConcurrency(rawItems, 5, async (d) => {
      const id = d.id || (d.uri ? d.uri.split(':').pop() : null)
      if (!id) return null

      try {
        if (type === 'playlist') {
          return await fetchPlaylistDetail(id)
        }
        return await fetchAlbumDetail(id)
      } catch {
        return null
      }
    })

    return detailed.filter(Boolean)
  }

  // ============================
  //  GET /search/spotify/playlist
  // ============================
  app.get('/search/spotify/playlist', async (req, res) => {
    try {
      const { q, query, limit = 10, tracks = '1', detail = '1' } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 20)
      const withDetail = String(detail) === '1' && String(tracks) !== '0'
      const cacheKey = `playlist::${keyword}::${lim}::${withDetail}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const items = await searchByType(keyword, 'playlist', lim, withDetail)

      const data = {
        query: keyword,
        total: items.length,
        has_tracks: withDetail,
        playlists: items
      }
      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /search/spotify/album
  // ============================
  app.get('/search/spotify/album', async (req, res) => {
    try {
      const { q, query, limit = 10, tracks = '1', detail = '1' } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 20)
      const withDetail = String(detail) === '1' && String(tracks) !== '0'
      const cacheKey = `album::${keyword}::${lim}::${withDetail}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const items = await searchByType(keyword, 'album', lim, withDetail)

      const data = {
        query: keyword,
        total: items.length,
        has_tracks: withDetail,
        albums: items
      }
      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}