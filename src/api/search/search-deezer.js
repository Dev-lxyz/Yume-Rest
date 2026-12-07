module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': UA },
    validateStatus: () => true
  })

  // Cache en memoria
  const cache = new Map()
  const CACHE_TTL = 30 * 60 * 1000 // 30 min

  function cacheGet(key) {
    const hit = cache.get(key)
    if (!hit) return null
    if (Date.now() > hit.expiresAt) { cache.delete(key); return null }
    return hit.data
  }

  function cacheSet(key, data) {
    cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL })
  }

  // Deezer devuelve duración en segundos; la formateamos también
  function formatDuration(sec) {
    if (!sec || isNaN(sec)) return null
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  // Extrae el ID y tipo desde un link de Deezer
  function parseDeezerUrl(input) {
    if (!input) return null
    const str = String(input).trim()
    if (!/deezer\.com|deezer\.page\.link/i.test(str)) return null

    const m = str.match(/\/(track|album|artist|playlist)\/(\d+)/)
    if (m) return { type: m[1], id: m[2] }

    return null
  }

  // Pide el detalle de un track solo para sacar release_date
  async function getReleaseDate(trackId) {
    try {
      const r = await client.get(`https://api.deezer.com/track/${trackId}`)
      return r.data?.release_date || null
    } catch {
      return null
    }
  }

  // Formatea un track individual desde la API de Deezer
  function formatTrack(t, date = null) {
    return {
      id: t.id,
      title: t.title,
      artist: t.artist?.name || null,
      album: t.album?.title || null,
      duration: `${t.duration}s (${formatDuration(t.duration)})`,
      date: date,
      thumbnail: t.album?.cover_big || t.album?.cover_medium || t.album?.cover || null,
      preview: t.preview || null,
      link: t.link,
      rank: t.rank || 0,
      explicit: t.explicit_lyrics || false
    }
  }

  async function searchDeezer(q, limit = 10, includeDate = false) {
    if (!q) throw new Error('Falta parametro ?q=')

    // ─── Si es un link de Deezer, resolver directo ───
    const parsed = parseDeezerUrl(q)

    if (parsed) {
      // Track por ID
      if (parsed.type === 'track') {
        const r = await client.get(`https://api.deezer.com/track/${parsed.id}`)
        const t = r.data
        if (!t || t.error) {
          throw new Error(t?.error?.message || 'Track no encontrado')
        }
        return [formatTrack(t, t.release_date || null)]
      }

      // Album por ID
      if (parsed.type === 'album') {
        const r = await client.get(`https://api.deezer.com/album/${parsed.id}`)
        const a = r.data
        if (!a || a.error) {
          throw new Error(a?.error?.message || 'Álbum no encontrado')
        }

        const releaseDate = a.release_date || null
        const tracks = Array.isArray(a.tracks?.data) ? a.tracks.data.slice(0, limit) : []

        return tracks.map(t => {
          // Completar el album manualmente porque el endpoint /album/{id} no lo trae en cada track
          const enriched = {
            ...t,
            album: {
              title: a.title,
              cover_big: a.cover_big,
              cover_medium: a.cover_medium,
              cover: a.cover
            }
          }
          return formatTrack(enriched, includeDate ? releaseDate : null)
        })
      }

      // Playlist por ID
      if (parsed.type === 'playlist') {
        const r = await client.get(`https://api.deezer.com/playlist/${parsed.id}`)
        const p = r.data
        if (!p || p.error) {
          throw new Error(p?.error?.message || 'Playlist no encontrada')
        }

        const tracks = Array.isArray(p.tracks?.data) ? p.tracks.data.slice(0, limit) : []
        return tracks.map(t => formatTrack(t, null))
      }

      // Artist por ID
      if (parsed.type === 'artist') {
        const r = await client.get(`https://api.deezer.com/artist/${parsed.id}/top?limit=${limit}`)
        const data = r.data
        if (!data || data.error) {
          throw new Error(data?.error?.message || 'Artista no encontrado')
        }

        const tracks = Array.isArray(data.data) ? data.data : []
        return tracks.map(t => formatTrack(t, null))
      }
    }

    // ─── Búsqueda normal por texto ───
    const res = await client.get('https://api.deezer.com/search', {
      params: { q, limit }
    })

    if (res.status !== 200) {
      throw new Error(`Deezer API HTTP Error: ${res.status}`)
    }

    const data = res.data
    if (!data || !Array.isArray(data.data)) {
      throw new Error(data?.error?.message || 'Respuesta inválida de Deezer')
    }

    const tracks = data.data

    // Si piden fecha, traemos el detalle en paralelo (depende del limit)
    let datesMap = {}
    if (includeDate) {
      const details = await Promise.all(
        tracks.map(async (t) => ({
          id: t.id,
          date: await getReleaseDate(t.id)
        }))
      )
      details.forEach(d => { datesMap[d.id] = d.date })
    }

    return tracks.map(t => ({
      id: t.id,
      title: t.title,
      artist: t.artist?.name || null,
      album: t.album?.title || null,
      duration: `${t.duration}s (${formatDuration(t.duration)})`,
      date: includeDate ? (datesMap[t.id] || null) : null,
      thumbnail: t.album?.cover_big || t.album?.cover_medium || t.album?.cover || null,
      preview: t.preview || null,
      link: t.link,
      rank: t.rank || 0,
      explicit: t.explicit_lyrics || false
    }))
  }

  app.get('/search/deezer', async (req, res) => {
    try {
      const { q, limit = 10, date = true } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)
      const includeDate = ['true', '1', 'yes'].includes(String(date).toLowerCase())

      const cacheKey = `${q.toLowerCase().trim()}|${lim}|${includeDate}`
      const cached = cacheGet(cacheKey)

      if (cached) {
        return res.json({
          status: true,
          cached: true,
          query: q,
          limit: lim,
          total: cached.length,
          data: cached
        })
      }

      const results = await searchDeezer(q, lim, includeDate)
      cacheSet(cacheKey, results)

      res.json({
        status: true,
        cached: false,
        query: q,
        limit: lim,
        total: results.length,
        data: results
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}