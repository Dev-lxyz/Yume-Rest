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

  // Pide el detalle de un track solo para sacar release_date
  async function getReleaseDate(trackId) {
    try {
      const r = await client.get(`https://api.deezer.com/track/${trackId}`)
      return r.data?.release_date || null
    } catch {
      return null
    }
  }

  async function searchDeezer(q, limit = 10, includeDate = false) {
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
      id: t.id,                                        // <-- track ID incluido
      title: t.title,
      artist: t.artist?.name || null,
      artist_id: t.artist?.id || null,
      album: t.album?.title || null,
      album_id: t.album?.id || null,
      duration: `${t.duration}s (${formatDuration(t.duration)})`,
      date: includeDate ? (datesMap[t.id] || null) : null, // solo si ?date=true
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

      // Acepta ?date=true, ?date=1 o ?date=yes
      const includeDate = ['true', '1', 'yes'].includes(String(date).toLowerCase())

      const results = await searchDeezer(q, lim, includeDate)

      res.json({
        status: true,
        query: q,
        limit: lim,
        withDate: includeDate,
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