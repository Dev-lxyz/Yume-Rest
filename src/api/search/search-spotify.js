/*
# Scrape : Spotify Search
# Url : https://spotify.com
*/
const axios = require('axios')

// ⚠️ Estos tokens de Spotify Partner API expiran (usualmente en ~1 hora),
// no son credenciales tuyas fijas. Si el endpoint empieza a fallar con 401,
// hay que sacar un bearer/client-token nuevo desde open.spotify.com (devtools).
const BEARER = 'BQCyjxgvXA4KbMNSpp7C4jPwpdCfj7ttvA-dzgbS73KzI1VZ3MFMTPGFQX-4BwcTzBJbkHF7xaUy3TZfrbDeCrY2q1HizFia6VOV2Z1diw2Nucw5Ta7_Bd8fcHwyVKdGmWZbhPL2LdJC'
const CLIENT_TOKEN = 'AAGVWUGDbqu9Ja94LK01gSAyNDYO3k2yIm8WvpNapNQyO3tDBIvjFljyPO2/fKiarig1HVOkjG5Y4n9eWPiixcvdiksIGmMZWmWyWw5TAzbgaJO1p6rAOrpz+bAUkfRcecvGAK0+YMmVdA7YttWmzMd96UzTASN4hmbpWbTP08PBzTMXBGYZGFjM8ZE2Dplzymb9ufBYddJHmrQ52fl5tMmk3HWND7qKysyUckr/7Sa3z++cbbOnVqV+slno+he5qfDAepPqBAgX5Zj4Ub5uCkSkPQMaxY7oT16x2L0kiGCVvCEL/gw4DUUGjgYU228ukthYbSekSvc7zbByRe5Lza8cAK4RMks='

async function spotifySearch(query, limit = 20) {
  const { data } = await axios.post(
    'https://api-partner.spotify.com/pathfinder/v2/query',
    {
      variables: {
        query,
        numberOfTopResults: limit,
        includePreReleases: true,
        includeAlbumPreReleases: true
      },
      operationName: 'findTopResults',
      extensions: {
        persistedQuery: {
          version: 1,
          sha256Hash: '903df2a65d8121e27d73a2be03c01e88ebe6021bb6d4eb82a389e35d87e51d27'
        }
      }
    },
    {
      headers: {
        accept: 'application/json',
        'accept-language': 'id',
        authorization: `Bearer ${BEARER}`,
        'client-token': CLIENT_TOKEN,
        'content-type': 'application/json;charset=UTF-8'
      }
    }
  )

  const items = data?.data?.searchV2?.topResultsV2?.itemsV2 || []
  const results = []

  for (const x of items) {
    const track = x?.item?.data
    if (!track?.id || !track?.name || !track?.artists?.items) continue

    results.push({
      title: track.name,
      artist: track.artists.items.map(a => a?.profile?.name).filter(Boolean).join(', '),
      image: track.albumOfTrack?.coverArt?.sources?.slice(-1)[0]?.url || null,
      url: `https://open.spotify.com/track/${track.id}`
    })
  }

  return results
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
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

  // GET /search/spotify2?q=...&limit=20
  app.get('/search/spotify', async (req, res) => {
    try {
      const { q, limit = 20 } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const key = `${q}|${limit}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, count: cached.length, data: cached })

      const results = await spotifySearch(q, parseInt(limit, 10) || 20)

      if (!results.length) return res.json({ status: false, message: 'No se encontraron resultados' })

      setCache(key, results)

      res.json({ status: true, count: results.length, data: results })

    } catch (err) {
      res.json({ status: false, message: err.response?.data || err.message })
    }
  })
}
