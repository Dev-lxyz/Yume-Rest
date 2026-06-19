const axios = require('axios')

const API = 'https://api.mangadex.org'
const UPLOADS = 'https://uploads.mangadex.org'

const client = axios.create({
  baseURL: API,
  timeout: 20000,
  headers: { 'User-Agent': 'MangaDownloader/1.0' },
})

// ─── Helpers ─────────────────────────────────────────────────
function getTitle(attrs) {
  return attrs?.title?.es || attrs?.title?.['es-la'] || attrs?.title?.en || Object.values(attrs?.title || {})[0] || 'Sin título'
}

function getDescription(attrs) {
  return attrs?.description?.es || attrs?.description?.['es-la'] || attrs?.description?.en || ''
}

function getCoverUrl(manga) {
  const cover = manga.relationships?.find(r => r.type === 'cover_art')
  const fileName = cover?.attributes?.fileName
  return fileName ? `https://uploads.mangadex.org/covers/${manga.id}/${fileName}` : null
}

function parseManga(manga) {
  const attrs = manga.attributes || {}
  const author = manga.relationships?.find(r => r.type === 'author')
  const artist = manga.relationships?.find(r => r.type === 'artist')

  return {
    id: manga.id,
    title: getTitle(attrs),
    description: getDescription(attrs),
    status: attrs.status || null,
    year: attrs.year || null,
    contentRating: attrs.contentRating || null,
    tags: (attrs.tags || []).map(t => t.attributes?.name?.en || t.attributes?.name?.es).filter(Boolean),
    author: author?.attributes?.name || null,
    artist: artist?.attributes?.name || null,
    cover: getCoverUrl(manga),
    lastChapter: attrs.lastChapter || null,
    lastVolume: attrs.lastVolume || null,
  }
}

// ─── Search ──────────────────────────────────────────────────
async function searchManga(query, limit = 20) {
  const { data } = await client.get('/manga', {
    params: {
      title: query,
      limit,
      'includes[]': ['cover_art', 'author', 'artist'],
      'order[relevance]': 'desc',
      'availableTranslatedLanguage[]': ['es', 'es-la', 'en'],
    },
  })

  return data.data.map(parseManga)
}

// ─── Detail ──────────────────────────────────────────────────
async function getDetail(id) {
  const { data } = await client.get(`/manga/${id}`, {
    params: { 'includes[]': ['cover_art', 'author', 'artist'] },
  })
  return parseManga(data.data)
}

// ─── Chapters list ───────────────────────────────────────────
async function getChapters(id, lang = 'es', page = 1, limit = 50) {
  const offset = (page - 1) * limit

  const { data } = await client.get(`/manga/${id}/feed`, {
    params: {
      'translatedLanguage[]': [lang],
      limit,
      offset,
      'order[chapter]': 'asc',
      'includes[]': ['scanlation_group'],
    },
  })

  const chapters = data.data.map(ch => {
    const attrs = ch.attributes || {}
    const group = ch.relationships?.find(r => r.type === 'scanlation_group')
    return {
      id: ch.id,
      chapter: attrs.chapter || null,
      title: attrs.title || null,
      volume: attrs.volume || null,
      pages: attrs.pages || 0,
      language: attrs.translatedLanguage || null,
      publishedAt: attrs.publishAt || null,
      group: group?.attributes?.name || null,
    }
  })

  return {
    total: data.total,
    page,
    chapters,
  }
}

// ─── Chapter pages (download) ───────────────────────────────
async function getChapterPages(chapterId, quality = 'high') {
  const { data } = await client.get(`/at-home/server/${chapterId}`)

  const { baseUrl, chapter } = data
  const hash = chapter.hash
  const files = quality === 'low' ? chapter.dataSaver : chapter.data
  const folder = quality === 'low' ? 'data-saver' : 'data'

  const pages = files.map((fileName, i) => ({
    page: i + 1,
    url: `${baseUrl}/${folder}/${hash}/${fileName}`,
  }))

  return { chapterId, quality, totalPages: pages.length, pages }
}

// ─── Latest updates ──────────────────────────────────────────
async function getLatest(lang = 'es', limit = 20) {
  const { data } = await client.get('/manga', {
    params: {
      limit,
      'includes[]': ['cover_art'],
      'order[latestUploadedChapter]': 'desc',
      'availableTranslatedLanguage[]': [lang],
    },
  })
  return data.data.map(parseManga)
}

// ─── Endpoints ───────────────────────────────────────────────
module.exports = function (app) {

  // 🔍 SEARCH
  // GET /manga/search?q=naruto&limit=20
  app.get('/manga/search', async (req, res) => {
    try {
      const { q, limit = '20' } = req.query
      if (!q) return res.status(400).json({ status: false, message: 'Falta ?q=' })

      const result = await searchManga(q, parseInt(limit))
      return res.json({ status: true, total: result.length, result })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 📖 DETAIL
  // GET /manga/detail?id=uuid
  app.get('/manga/detail', async (req, res) => {
    try {
      const { id } = req.query
      if (!id) return res.status(400).json({ status: false, message: 'Falta ?id=' })

      const result = await getDetail(id)
      return res.json({ status: true, result })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 📑 CHAPTERS
  // GET /manga/chapters?id=uuid&lang=es&page=1
  app.get('/manga/chapters', async (req, res) => {
    try {
      const { id, lang = 'es', page = '1' } = req.query
      if (!id) return res.status(400).json({ status: false, message: 'Falta ?id=' })

      const result = await getChapters(id, lang, parseInt(page))
      return res.json({ status: true, ...result })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // ⬇️ DOWNLOAD (páginas del capítulo)
  // GET /manga/download?chapter=uuid&quality=high
  app.get('/manga/download', async (req, res) => {
    try {
      const { chapter, quality = 'high' } = req.query
      if (!chapter) return res.status(400).json({ status: false, message: 'Falta ?chapter=' })

      if (!['high', 'low'].includes(quality))
        return res.status(400).json({ status: false, message: 'quality debe ser: high o low' })

      const result = await getChapterPages(chapter, quality)
      return res.json({ status: true, ...result })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 🆕 LATEST
  // GET /manga/latest?lang=es&limit=20
  app.get('/manga/latest', async (req, res) => {
    try {
      const { lang = 'es', limit = '20' } = req.query
      const result = await getLatest(lang, parseInt(limit))
      return res.json({ status: true, total: result.length, result })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}