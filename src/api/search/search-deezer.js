/*
 * Deezer Search
 * Route : GET /search/deezer
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': UA },
    validateStatus: () => true
  })

  // Deezer devuelve duración en segundos; la formateamos también
  function formatDuration(sec) {
    if (!sec || isNaN(sec)) return null
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  async function searchDeezer(q, limit = 10) {
    if (!q) throw new Error('Falta parametro ?q=')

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

    return data.data.map(t => ({
      id: t.id,
      title: t.title,
      artist: t.artist?.name || null,
      artist_id: t.artist?.id || null,
      album: t.album?.title || null,
      album_id: t.album?.id || null,
      duration: t.duration,
      duration_formatted: formatDuration(t.duration),
      releaseDate: t.release_date || null,
      thumbnail: t.album?.cover_big || t.album?.cover_medium || t.album?.cover || null,
      thumbnail_small: t.album?.cover_small || null,
      thumbnail_xl: t.album?.cover_xl || null,
      preview: t.preview || null,
      link: t.link,
      rank: t.rank || 0,
      explicit: t.explicit_lyrics || false
    }))
  }

  app.get('/search/deezer', async (req, res) => {
    try {
      const { q, limit = 10 } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)

      const results = await searchDeezer(q, lim)

      res.json({
        status: true,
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