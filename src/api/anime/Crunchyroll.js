/*
 * Anime Stream (Crunchyroll + JustWatch + VidSrc)
 * Base    : https://beta-api.crunchyroll.com
 *           https://apis.justwatch.com/graphql
 * Routes  : GET /anime/search/crunchyroll
 *           GET /anime/detail/crunchyroll
 *           GET /anime/seasons/crunchyroll
 *           GET /anime/episodes/crunchyroll
 *           GET /anime/play/tv
 *           GET /anime/play/movie
 *           GET /anime/full/crunchyroll
 *
 * Credit : Sakaxabell
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const CR = 'https://beta-api.crunchyroll.com'
  const JW = 'https://apis.justwatch.com/graphql'
  const UA_CR = 'Crunchyroll/3.74.2 Android/14'
  const UA = 'Mozilla/5.0'
  const BASIC = 'Y3Jfd2ViOg=='

  const client = axios.create({
    timeout: 25000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  let tok = null, exp = 0

  // ============ Crunchyroll auth ============
  async function crTok() {
    if (tok && Date.now() < exp - 60000) return tok

    const res = await client.post(
      `${CR}/auth/v1/token`,
      'grant_type=client_id',
      {
        headers: {
          'User-Agent': UA_CR,
          'Authorization': 'Basic ' + BASIC,
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      }
    )

    const json = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    if (!json?.access_token) throw new Error('cr token gagal')

    tok = json.access_token
    exp = Date.now() + (json.expires_in || 300) * 1000
    return tok
  }

  async function crGet(path) {
    const t = await crTok()
    const res = await client.get(CR + path, {
      headers: { 'User-Agent': UA_CR, 'Authorization': 'Bearer ' + t }
    })

    if (res.status >= 400) throw new Error('cr ' + res.status)

    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data
  }

  // ============ Crunchyroll scrapers ============
  async function crSearch(q) {
    const j = await crGet('/content/v2/discover/search?q=' + encodeURIComponent(q) + '&n=10&type=series,movie_listing&locale=en-US')
    const out = []

    for (const b of (j.data || [])) {
      for (const it of (b.items || [])) {
        out.push({
          crId: it.id,
          type: it.type || b.type,
          title: it.title,
          description: (it.description || '').slice(0, 160),
          slug: it.slug_title
        })
      }
    }

    return out
  }

  async function crSeasons(seriesId) {
    const j = await crGet('/content/v2/cms/series/' + encodeURIComponent(seriesId) + '/seasons?locale=en-US')
    return (j.data || []).map(s => ({
      id: s.id,
      title: s.title,
      season_number: s.season_number,
      episode_count: s.number_of_episodes || s.episode_count
    }))
  }

  async function crEpisodes(seasonId) {
    const j = await crGet('/content/v2/cms/seasons/' + encodeURIComponent(seasonId) + '/episodes?locale=en-US')
    return (j.data || []).map(e => ({
      id: e.id,
      title: e.title,
      episode_number: e.episode_number || e.episode,
      season_number: e.season_number,
      duration_ms: e.duration_ms,
      air_date: e.episode_air_date,
      is_premium: e.is_premium_only
    }))
  }

  async function crDetail(seriesId) {
    const j = await crGet('/content/v2/cms/series/' + encodeURIComponent(seriesId) + '?locale=en-US')
    const d = (j.data && j.data[0]) || j.data || j
    const seasons = await crSeasons(seriesId)

    return {
      crId: d.id || seriesId,
      title: d.title,
      description: d.description,
      episode_count: d.episode_count,
      season_count: d.season_count,
      seasons
    }
  }

  // ============ JustWatch mapper ============
  async function jwMap(title) {
    const body = {
      query: 'query($q:String!){popularTitles(country:"US",first:8,filter:{searchQuery:$q}){edges{node{id objectId objectType content(country:"US",language:"en"){title originalReleaseYear externalIds{tmdbId imdbId}}}}}}',
      variables: { q: title }
    }

    const res = await client.post(JW, body, {
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA }
    })

    const json = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    const edges = (((json || {}).data || {}).popularTitles || {}).edges || []

    return edges.map(e => {
      const n = e.node || {}, c = n.content || {}, x = c.externalIds || {}
      return {
        title: c.title,
        year: c.originalReleaseYear,
        type: n.objectType,
        tmdbId: x.tmdbId || null,
        imdbId: x.imdbId || null,
        jwId: n.objectId
      }
    }).filter(x => x.tmdbId)
  }

  // ============ Embeds ============
  function embedsTv(tmdb, se, ep) {
    se = se || 1
    ep = ep || 1
    return [
      { server: 'VidSrc.to', url: 'https://vidsrc.to/embed/tv/' + tmdb + '/' + se + '/' + ep },
      { server: 'VidSrc.me', url: 'https://vidsrc.me/embed/tv?tmdb=' + tmdb + '&season=' + se + '&episode=' + ep },
      { server: '2Embed', url: 'https://www.2embed.cc/embedtv/' + tmdb + '&s=' + se + '&e=' + ep },
      { server: 'SuperEmbed', url: 'https://multiembed.mov/?video_id=' + tmdb + '&tmdb=1&s=' + se + '&e=' + ep },
      { server: 'VidLink', url: 'https://vidlink.pro/tv/' + tmdb + '/' + se + '/' + ep }
    ]
  }

  function embedsMovie(tmdb) {
    return [
      { server: 'VidSrc.to', url: 'https://vidsrc.to/embed/movie/' + tmdb },
      { server: 'VidSrc.me', url: 'https://vidsrc.me/embed/movie?tmdb=' + tmdb },
      { server: '2Embed', url: 'https://www.2embed.cc/embed/' + tmdb },
      { server: 'SuperEmbed', url: 'https://multiembed.mov/?video_id=' + tmdb + '&tmdb=1' },
      { server: 'VidLink', url: 'https://vidlink.pro/movie/' + tmdb }
    ]
  }

  // ============================
  //  GET /anime/search/crunchyroll
  // ============================
  app.get('/anime/search/crunchyroll', async (req, res) => {
    try {
      const { q, query } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const started = Date.now()
      const results = await crSearch(keyword)

      res.json({
        status: true,
        query: keyword,
        total: results.length,
        results,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /anime/detail/crunchyroll
  // ============================
  app.get('/anime/detail/crunchyroll', async (req, res) => {
    try {
      const { id } = req.query
      if (!id) return res.json({ status: false, message: '❀ Falta parametro ?id=' })

      const started = Date.now()
      const data = await crDetail(id)

      res.json({
        status: true,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /anime/seasons/crunchyroll
  // ============================
  app.get('/anime/seasons/crunchyroll', async (req, res) => {
    try {
      const { id } = req.query
      if (!id) return res.json({ status: false, message: '❀ Falta parametro ?id=' })

      const started = Date.now()
      const seasons = await crSeasons(id)

      res.json({
        status: true,
        seriesId: id,
        total: seasons.length,
        seasons,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /anime/episodes/crunchyroll
  // ============================
  app.get('/anime/episodes/crunchyroll', async (req, res) => {
    try {
      const { id } = req.query
      if (!id) return res.json({ status: false, message: '❀ Falta parametro ?id=' })

      const started = Date.now()
      const episodes = await crEpisodes(id)

      res.json({
        status: true,
        seasonId: id,
        total: episodes.length,
        episodes,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /anime/play/tv
  // ============================
  app.get('/anime/play/tv', async (req, res) => {
    try {
      const { tmdb, se = 1, ep = 1 } = req.query
      if (!tmdb) return res.json({ status: false, message: '❀ Falta parametro ?tmdb=' })

      res.json({
        status: true,
        tmdb,
        season: +se,
        episode: +ep,
        embeds: embedsTv(tmdb, +se, +ep)
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /anime/play/movie
  // ============================
  app.get('/anime/play/movie', async (req, res) => {
    try {
      const { tmdb } = req.query
      if (!tmdb) return res.json({ status: false, message: '❀ Falta parametro ?tmdb=' })

      res.json({
        status: true,
        tmdb,
        embeds: embedsMovie(tmdb)
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /anime/full/crunchyroll
  // ============================
  app.get('/anime/full/crunchyroll', async (req, res) => {
    try {
      const { q, query } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const started = Date.now()

      const cr = await crSearch(keyword)
      const jw = await jwMap(keyword)

      const best = jw[0] || null
      const topCr = cr[0] || null

      let seasons = []
      if (topCr) {
        try { seasons = await crSeasons(topCr.crId) } catch (_) {}
      }

      const tmdb = best?.tmdbId

      res.json({
        status: true,
        query: keyword,
        crunchyroll: {
          top: topCr,
          results: cr,
          seasons: seasons.slice(0, 5)
        },
        justwatch: {
          top: best,
          results: jw
        },
        play: tmdb ? {
          tmdbId: tmdb,
          s1e1: embedsTv(tmdb, 1, 1),
          note: `Usa /anime/play/tv?tmdb=${tmdb}&se=<n>&ep=<n> para otros episodios`
        } : null,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}