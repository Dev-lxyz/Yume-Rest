/*
 * MangaDex Scraper
 * Base  : https://mangadex.org
 * API   : https://api.mangadex.org
 * Routes: GET /manga/search
 *         GET /manga/detail
 *         GET /manga/chapter
 *
 * Creator: IzzXd
 * Saluran: https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const API = 'https://api.mangadex.org'

  function parseId(url) {
    if (!url) return null
    const manga = String(url).match(/mangadex\.org\/title\/([a-f0-9-]{36})/i)
    const chapter = String(url).match(/mangadex\.org\/chapter\/([a-f0-9-]{36})/i)
    if (manga) return { type: 'manga', id: manga[1] }
    if (chapter) return { type: 'chapter', id: chapter[1] }
    // Si solo pasan el ID crudo (36 chars hex)
    if (/^[a-f0-9-]{36}$/i.test(String(url).trim())) {
      return { type: 'unknown', id: String(url).trim() }
    }
    return null
  }

  function getTitle(titles) {
    return titles?.en || titles?.['ja-ro'] || Object.values(titles || {})[0] || 'Unknown'
  }

  // ==================== SEARCH ====================
  async function cmdSearch(query, limit = 10) {
    const params = new URLSearchParams({
      title: query,
      limit: String(limit),
      'includes[]': 'cover_art',
      'order[relevance]': 'desc'
    })

    const res = await fetch(`${API}/manga?${params}`)
    const data = await res.json()
    if (data.result !== 'ok') throw new Error('Search failed')

    const results = data.data.map(m => {
      const cover = m.relationships.find(r => r.type === 'cover_art')
      return {
        id: m.id,
        title: getTitle(m.attributes.title),
        status: m.attributes.status,
        year: m.attributes.year,
        contentRating: m.attributes.contentRating,
        tags: m.attributes.tags.map(t => getTitle(t.attributes.name)),
        coverUrl: cover
          ? `https://uploads.mangadex.org/covers/${m.id}/${cover.attributes.fileName}`
          : null,
        url: `https://mangadex.org/title/${m.id}`
      }
    })

    return {
      query,
      total: results.length,
      results
    }
  }

  // ==================== DETAIL ====================
  async function cmdDetail(url, lang = 'en') {
    const parsed = parseId(url)
    if (!parsed || (parsed.type !== 'manga' && parsed.type !== 'unknown')) {
      throw new Error('URL de manga de MangaDex requerida')
    }

    const res = await fetch(
      `${API}/manga/${parsed.id}?includes[]=cover_art&includes[]=author&includes[]=artist`
    )
    const data = await res.json()
    if (data.result !== 'ok') throw new Error('Manga not found')

    const m = data.data
    const attr = m.attributes
    const cover = m.relationships.find(r => r.type === 'cover_art')
    const author = m.relationships.find(r => r.type === 'author')
    const artist = m.relationships.find(r => r.type === 'artist')

    const limit = 100
    let offset = 0
    let total = null
    const chapters = []

    while (total === null || offset < total) {
      const p = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
        'translatedLanguage[]': lang,
        'order[chapter]': 'asc',
        'includes[]': 'scanlation_group'
      })

      const cr = await fetch(`${API}/manga/${parsed.id}/feed?${p}`)
      const cd = await cr.json()
      if (cd.result !== 'ok') break

      total = cd.total
      for (const ch of cd.data) {
        const a = ch.attributes
        const group = ch.relationships.find(r => r.type === 'scanlation_group')
        chapters.push({
          id: ch.id,
          chapter: a.chapter,
          volume: a.volume,
          title: a.title || null,
          pages: a.pages,
          language: a.translatedLanguage,
          group: group?.attributes?.name || null,
          publishAt: a.publishAt,
          url: `https://mangadex.org/chapter/${ch.id}`
        })
      }

      offset += limit
      if (cd.data.length === 0) break
    }

    return {
      manga: {
        id: m.id,
        title: getTitle(attr.title),
        altTitles: attr.altTitles.map(t => Object.values(t)[0]).slice(0, 5),
        description: getTitle(attr.description) || null,
        status: attr.status,
        year: attr.year,
        contentRating: attr.contentRating,
        tags: attr.tags.map(t => getTitle(t.attributes.name)),
        author: author?.attributes?.name || null,
        artist: artist?.attributes?.name || null,
        coverUrl: cover
          ? `https://uploads.mangadex.org/covers/${parsed.id}/${cover.attributes.fileName}`
          : null,
        lastVolume: attr.lastVolume,
        lastChapter: attr.lastChapter,
        availableLanguages: attr.availableTranslatedLanguages
      },
      totalChapters: chapters.length,
      chapters
    }
  }

  // ==================== CHAPTER (DL) ====================
  async function cmdDl(url) {
    const parsed = parseId(url)
    if (!parsed || (parsed.type !== 'chapter' && parsed.type !== 'unknown')) {
      throw new Error('URL de capítulo de MangaDex requerida')
    }

    const res = await fetch(`${API}/chapter/${parsed.id}?includes[]=manga`)
    const data = await res.json()
    if (data.result !== 'ok') throw new Error('Chapter not found')

    const ch = data.data
    const attr = ch.attributes
    const manga = ch.relationships.find(r => r.type === 'manga')

    const srv = await fetch(`${API}/at-home/server/${parsed.id}`)
    const srvData = await srv.json()
    if (srvData.result !== 'ok') throw new Error('Failed to get page server')

    const { baseUrl, chapter: pageData } = srvData

    return {
      chapter: {
        id: ch.id,
        chapter: attr.chapter,
        volume: attr.volume,
        title: attr.title || null,
        language: attr.translatedLanguage,
        totalPages: pageData.data.length,
        mangaId: manga?.id || null,
        mangaTitle: manga ? getTitle(manga.attributes?.title) : null,
        images: {
          hq: pageData.data.map((f, i) => ({
            page: i + 1,
            url: `${baseUrl}/data/${pageData.hash}/${f}`
          })),
          dataSaver: pageData.dataSaver.map((f, i) => ({
            page: i + 1,
            url: `${baseUrl}/data-saver/${pageData.hash}/${f}`
          }))
        }
      }
    }
  }

  // ============================
  //  GET /manga/search
  // ============================
  app.get('/manga/search', async (req, res) => {
    try {
      const { q, query, limit = 10 } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)
      const started = Date.now()
      const data = await cmdSearch(keyword, lim)

      res.json({
        status: true,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

  // ============================
  //  GET /manga/detail
  // ============================
  app.get('/manga/detail', async (req, res) => {
    try {
      const { url, id, lang = 'en' } = req.query
      const input = url || id

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= o ?id='
        })
      }

      const started = Date.now()
      const data = await cmdDetail(input, lang)

      res.json({
        status: true,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

  // ============================
  //  GET /manga/chapter
  // ============================
  app.get('/manga/chapter', async (req, res) => {
    try {
      const { url, id } = req.query
      const input = url || id

      if (!input) {
        return res.json({
          status: false,
          message: '❌ Falta parametro ?url= o ?id='
        })
      }

      const started = Date.now()
      const data = await cmdDl(input)

      res.json({
        status: true,
        data,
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