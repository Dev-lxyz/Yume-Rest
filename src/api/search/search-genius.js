/*
 * Genius Lyrics Scraper
 * Base  : https://genius.com
 * Route : GET /search/lyrics
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: { 'User-Agent': USER_AGENT }
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function normalizeText(text = '') {
    return String(text)
      .toLowerCase()
      .replace(/[\(\)\[\]\{\}\-_,.:;!?'"]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function calculateSimilarity(query, song) {
    const normQuery = normalizeText(query)
    const normTitle = normalizeText(song.title)
    const normArtist = normalizeText(song.artist)
    const normFull = normalizeText(song.full_title || `${song.title} ${song.artist}`)

    if (!normQuery) return 0
    if (normTitle === normQuery) return 100
    if (normFull === normQuery) return 95
    if (`${normTitle} ${normArtist}` === normQuery) return 95

    let score = 0
    const queryTokens = normQuery.split(' ').filter(Boolean)
    const fullTokens = normFull.split(' ').filter(Boolean)
    const titleTokens = normTitle.split(' ').filter(Boolean)
    const artistTokens = normArtist.split(' ').filter(Boolean)

    if (normFull.includes(normQuery)) score += 40
    if (normTitle.includes(normQuery)) score += 30

    let matchedTokens = 0
    for (const token of queryTokens) {
      if (fullTokens.includes(token)) matchedTokens++
    }
    score += (queryTokens.length ? (matchedTokens / queryTokens.length) : 0) * 50

    let titleMatched = 0
    for (const token of titleTokens) {
      if (queryTokens.includes(token)) titleMatched++
    }
    if (titleTokens.length) score += (titleMatched / titleTokens.length) * 20

    let artistMatched = 0
    for (const token of artistTokens) {
      if (queryTokens.includes(token)) artistMatched++
    }
    if (artistTokens.length) score += (artistMatched / artistTokens.length) * 20

    const unwanted = [
      'translation', 'terjemahan', 'türkçe çeviri', 'çeviri', 'traducción', 'traduction', 'deutsche übersetzung',
      'cover', 'remix', 'instrumental', 'live lounge', 'live version', 'karaoke', 'acoustic'
    ]
    for (const word of unwanted) {
      if (normFull.includes(word) && !normQuery.includes(word)) score -= 70
    }

    return score
  }

  async function genius(queryOrUrl) {
    if (!queryOrUrl || typeof queryOrUrl !== 'string') {
      throw new Error('Query o URL requerido')
    }

    let targetUrl = queryOrUrl.trim()
    let meta = null

    // ─── Búsqueda si no es URL ───
    if (!/^https?:\/\//i.test(targetUrl)) {
      const searchRes = await client.get('https://genius.com/api/search/multi', {
        params: { q: targetUrl }
      })

      const json = safeJson(searchRes.data)
      if (!json) throw new Error('Respuesta no JSON de Genius')

      const sections = json.response?.sections || []
      const candidates = []

      for (const section of sections) {
        if (section.type === 'song' || section.type === 'top_hit') {
          for (const hit of section.hits || []) {
            if (hit.type === 'song' && hit.result?.url) {
              candidates.push({
                id: hit.result.id,
                title: hit.result.title,
                full_title: hit.result.full_title,
                artist: hit.result.primary_artist?.name || hit.result.artist_names,
                image: hit.result.song_art_image_url || hit.result.header_image_url,
                url: hit.result.url
              })
            }
          }
        }
      }

      if (!candidates.length) {
        throw new Error(`Canción "${queryOrUrl}" no encontrada en Genius`)
      }

      const unique = Array.from(new Map(candidates.map(c => [c.id, c])).values())
      let best = unique[0]
      let bestScore = -Infinity

      for (const c of unique) {
        const s = calculateSimilarity(targetUrl, c)
        if (s > bestScore) {
          bestScore = s
          best = c
        }
      }

      meta = best
      targetUrl = meta.url
    }

    // ─── Scrape de la página de lyrics ───
    const res = await client.get(targetUrl)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const containers = $('div[data-lyrics-container="true"]')
    if (!containers.length) {
      throw new Error('Letra no encontrada en la página')
    }

    let lyrics = ''
    containers.each((_, el) => {
      $(el).find('br').replaceWith('\n')
      lyrics += $(el).text() + '\n\n'
    })

    lyrics = lyrics
      .replace(/^[0-9]+\s+Contributors.*?\n/i, '')
      .replace(/^Translations.*?\n/i, '')
      .replace(/\[/g, '\n[')
      .replace(/(\n\s*){3,}/g, '\n\n')
      .trim()

    const title = meta?.title || $('h1 span').first().text().trim() || $('title').text().replace(/Lyrics.*$/, '').trim()
    const artist = meta?.artist || $('a[href*="/artists/"]').first().text().trim()
    const thumbnail = meta?.image || $('meta[property="og:image"]').attr('content') || null

    return {
      title,
      artist,
      url: targetUrl,
      thumbnail,
      lyrics
    }
  }

  app.get('/search/genius', async (req, res) => {
    try {
      const { q, query, url } = req.query
      const input = url || q || query

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q= o ?url='
        })
      }

      const started = Date.now()
      const data = await genius(input)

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