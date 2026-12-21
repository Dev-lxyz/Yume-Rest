import axios from 'axios'

function extractBalancedJson(html, varName) {
  const marker = `window.${varName}`
  const idx = html.indexOf(marker)
  if (idx === -1) return null

  const eqIdx = html.indexOf('=', idx)
  if (eqIdx === -1) return null

  const startIdx = html.indexOf('{', eqIdx)
  if (startIdx === -1) return null

  let depth = 0
  let inString = false
  let escape = false
  let endIdx = -1

  for (let i = startIdx; i < html.length; i++) {
    const ch = html[i]

    if (escape) { escape = false; continue }

    if (ch === '\\') { escape = true; continue }
    if (ch === '"') { inString = !inString; continue }
    if (inString) continue

    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) { endIdx = i; break }
    }
  }

  if (endIdx === -1) return null

  try {
    return JSON.parse(html.slice(startIdx, endIdx + 1))
  } catch {
    return null
  }
}

function findTracks(obj, seen = new Set()) {
  if (!obj || typeof obj !== 'object' || seen.has(obj)) return []
  seen.add(obj)

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findTracks(item, seen)
      if (found.length) return found
    }
    return []
  }

  for (const key of ['tracks', 'songs', 'items', 'results', 'data']) {
    if (Array.isArray(obj[key]) && obj[key].length) {
      const sample = obj[key][0]
      if (sample && typeof sample === 'object' && ('title' in sample || 'name' in sample)) {
        return obj[key]
      }
    }
  }

  for (const value of Object.values(obj)) {
    const found = findTracks(value, seen)
    if (found.length) return found
  }

  return []
}

export default function (app) {

  app.get('/search/anghami', async (req, res) => {
    const { q } = req.query

    if (!q) {
      return res.status(400).json({
        status: false,
        error: 'Falta parámetro ?q='
      })
    }

    try {
      try {
        const { data } = await axios.get('https://api.anghami.com/gateway.php', {
          params: {
            type: 'search',
            query: q,
            limit: 10,
            output: 'json',
            language: 'en'
          },
          headers: { 'User-Agent': 'Mozilla/5.0' },
          timeout: 10000
        })

        if (data?.results) {
          const results = data.results
            .filter(x => x.type === 'song')
            .map(x => ({
              id: x.id,
              title: x.title,
              artist: x.artist,
              album: x.album,
              duration: x.duration,
              image: x.thumbnail,
              url: `https://play.anghami.com/song/${x.id}`
            }))

          if (results.length > 0) {
            return res.json({
              status: true,
              source: 'gateway',
              total: results.length,
              data: results
            })
          }
        }
      } catch {}

      try {
        const { data } = await axios.post(
          'https://api.anghami.com/gateway.php',
          new URLSearchParams({
            type: 'search',
            query: q,
            limit: '10',
            output: 'json',
            language: 'en'
          }).toString(),
          {
            headers: {
              'User-Agent': 'Mozilla/5.0',
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            timeout: 10000
          }
        )

        if (data?.results) {
          const results = data.results
            .filter(x => x.type === 'song')
            .map(x => ({
              id: x.id,
              title: x.title,
              artist: x.artist,
              album: x.album,
              duration: x.duration,
              image: x.thumbnail,
              url: `https://play.anghami.com/song/${x.id}`
            }))

          if (results.length > 0) {
            return res.json({
              status: true,
              source: 'gateway-post',
              total: results.length,
              data: results
            })
          }
        }
      } catch {}

      const searchUrl = `https://play.anghami.com/search/${encodeURIComponent(q)}`

      const { data: html } = await axios.get(searchUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      })

      const state = extractBalancedJson(html, '__INITIAL_STATE__')

      if (!state) {
        throw new Error('Anghami bloqueó la petición (no se encontró data)')
      }

      const songs = findTracks(state)

      if (!songs.length) {
        throw new Error('Sin resultados')
      }

      const results = songs.slice(0, 10).map(x => ({
        id: x.id ?? x.songId ?? null,
        title: x.title ?? x.name ?? null,
        artist: x.artist?.name ?? x.artistName ?? x.artist ?? null,
        album: x.album?.title ?? x.albumName ?? x.album ?? null,
        duration: x.duration ?? null,
        image: x.image ?? x.thumbnail ?? x.cover ?? null,
        url: x.id ? `https://play.anghami.com/song/${x.id}` : null
      }))

      res.json({
        status: true,
        source: 'scraping',
        total: results.length,
        data: results
      })

    } catch (err) {
      res.status(500).json({
        status: false,
        error: 'Anghami cambió su sistema o bloqueó la IP',
        detail: err.message
      })
    }
  })

}