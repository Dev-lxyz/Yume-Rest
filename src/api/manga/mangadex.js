import axios from 'axios'

const API = 'https://api.mangadex.org'
const HDR = {
  'user-agent': 'mdx-JH/1.0 (personal use; axios)',
  'accept': 'application/json'
}

const UUID_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

let lastCall = 0

const pick = (...vals) => {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== '') return v
  }
  return ''
}

const qs = (o) => {
  let pStr = ''
  for (const k of Object.keys(o)) {
    const v = o[k]
    if (v === undefined || v === null) continue
    if (Array.isArray(v)) {
      for (const a of v) {
        pStr = pStr !== '' ? pStr + '&' + k + '[]=' + encodeURIComponent(a) : k + '[]=' + encodeURIComponent(a)
      }
    } else {
      pStr = pStr !== '' ? pStr + '&' + k + '=' + encodeURIComponent(v) : k + '=' + encodeURIComponent(v)
    }
  }
  return pStr
}

const apiGet = async (p, paramsObj = {}, tries = 5) => {
  const qStr = qs(paramsObj)
  const url = qStr !== '' ? `${API}${p}?${qStr}` : `${API}${p}`
  const maxTries = pick(tries, 5)

  for (let a = 1; a <= maxTries; a++) {
    const wait = Math.max(0, (lastCall + 250) - Date.now())
    if (wait > 0) await new Promise(r => setTimeout(r, wait))
    lastCall = Date.now()

    let res
    try {
      res = await axios.get(url, { headers: HDR, timeout: 25000, validateStatus: () => true })
    } catch (e) {
      if (a === maxTries) throw new Error(`Conexión fallida: ${pick(e.message, '')}`)
      await new Promise(r => setTimeout(r, 1000 * a))
      continue
    }

    if (res.status === 429) {
      let w = 1500 * a
      const ra = res.headers['retry-after']
      const xr = res.headers['x-ratelimit-retry-after']
      if (!isNaN(ra)) w = Number(ra) * 1000
      else if (xr) w = Math.max(1000, (Number(xr) * 1000) - Date.now())
      await new Promise(r => setTimeout(r, Math.min(w, 65000)))
      continue
    }

    if (res.status >= 500) {
      if (a === maxTries) throw new Error(`Server error HTTP ${res.status}`)
      await new Promise(r => setTimeout(r, 1000 * a))
      continue
    }

    if (res.status >= 400) {
      const errArr = Array.isArray(res.data?.errors) ? res.data.errors : []
      const eStr = errArr.map(e => pick(e.detail, e.title, '')).join('; ') || 'error'
      throw new Error(`API ${res.status}: ${eStr}`)
    }

    return res.data
  }
  throw new Error('Rate limit persistente, intentá de nuevo en un rato.')
}

const getLang = (o) => pick(o?.lang, 'id')
const getRatings = (o) => {
  const arr = ['safe', 'suggestive', 'erotica']
  if (o?.nsfw === true) arr.push('pornographic')
  return arr
}

const pickTitle = (o, l) => {
  if (!o) return null
  return pick(o[l], o.en, Object.values(o)[0], null)
}

const numCmp = (a, b) => parseFloat(a) - parseFloat(b)

const mapManga = (m, setLang) => {
  const a = m.attributes || {}
  const rawRel = Array.isArray(m.relationships) ? m.relationships : []
  let cover = null
  const authors = [], artists = []

  for (const r of rawRel) {
    if (r.type === 'cover_art') cover = r
    else if (r.type === 'author') {
      const n = pick(r.attributes?.name, '')
      if (n && !authors.includes(n)) authors.push(n)
    } else if (r.type === 'artist') {
      const n = pick(r.attributes?.name, '')
      if (n && !artists.includes(n)) artists.push(n)
    }
  }

  const cf = pick(cover?.attributes?.fileName, null)
  const coverUrl = cf ? `https://uploads.mangadex.org/covers/${m.id}/${cf}.256.jpg` : null

  const altTitles = Array.isArray(a.altTitles) ? a.altTitles : []
  const getAlt = (l) => {
    for (const t of altTitles) if (t[l] !== undefined && t[l] !== null) return t[l]
    return null
  }

  const tagsRaw = Array.isArray(a.tags) ? a.tags : []
  const tags = tagsRaw.map(tx => ({
    id: pick(tx.id, ''),
    name: pick(tx.attributes?.name?.en, ''),
    group: pick(tx.attributes?.group, '')
  }))

  return {
    id: pick(m.id, ''),
    title: pick(pickTitle(a.title, 'en'), getAlt('en'), m.id, ''),
    titleId: pick(getAlt(setLang), ''),
    description: pick(pickTitle(a.description, setLang), ''),
    status: pick(a.status, ''),
    year: pick(a.year, null),
    contentRating: pick(a.contentRating, ''),
    demographic: pick(a.publicationDemographic, null),
    origin: pick(a.originalLanguage, ''),
    lastChapter: pick(a.lastChapter, null),
    langs: Array.isArray(a.availableTranslatedLanguages) ? a.availableTranslatedLanguages : [],
    tags,
    authors,
    artists,
    cover: coverUrl,
    url: `https://mangadex.org/title/${pick(m.id, '')}`
  }
}

const addStats = async (list) => {
  if (!list.length) return
  try {
    const r = await apiGet('/statistics/manga', { manga: list.map(x => x.id) }, 3)
    const st = r.statistics || {}
    for (const x of list) {
      const s = st[x.id]
      if (s) {
        x.score = pick(s.rating?.bayesian, s.rating?.average, null)
        x.follows = pick(s.follows, null)
      }
    }
  } catch {}
}

const getManga = async (id, lang) => {
  const r = await apiGet(`/manga/${id}`, { includes: ['cover_art', 'author', 'artist'] }, 5)
  const m = mapManga(r.data, lang)
  await addStats([m])
  return m
}

const feed = async (id, lang, o) => {
  const all = []
  let off = 0

  while (true) {
    const r = await apiGet(`/manga/${id}/feed`, {
      translatedLanguage: [lang],
      limit: 500,
      offset: off,
      'order[volume]': 'asc',
      'order[chapter]': 'asc',
      includes: ['scanlation_group'],
      contentRating: getRatings(o),
      includeExternalUrl: '0',
      includeFuturePublishAt: '0',
      includeEmptyPages: '0'
    }, 5)

    const arr = Array.isArray(r.data) ? r.data : []
    all.push(...arr)
    off += arr.length
    if (!arr.length || off >= pick(r.total, 0)) break
  }

  const list = all.map(c => {
    const a = c.attributes || {}
    const gRel = Array.isArray(c.relationships) ? c.relationships : []
    const gArr = gRel
      .filter(g => g.type === 'scanlation_group')
      .map(g => pick(g.attributes?.name, ''))
      .filter(Boolean)

    return {
      id: pick(c.id, ''),
      chapter: pick(a.chapter, null),
      volume: pick(a.volume, null),
      title: pick(a.title, null),
      pages: pick(a.pages, 0),
      publishAt: pick(a.publishAt, null),
      group: gArr.length ? gArr.join(' & ') : '-'
    }
  })

  if (o?.allVersions === true) return list

  const byKey = {}
  for (const c of list) {
    const key = c.chapter === null ? 'oneshot-' + c.id : String(c.chapter)
    if (!byKey[key]) byKey[key] = []
    byKey[key].push(c)
  }

  const filtered = Object.values(byKey).map(vArr => {
    vArr.sort((a, b) => {
      const diff = pick(b.pages, 0) - pick(a.pages, 0)
      return diff === 0
        ? String(pick(b.publishAt, '')).localeCompare(String(pick(a.publishAt, '')))
        : diff
    })
    return vArr[0]
  })

  filtered.sort((a, b) => {
    if (a.chapter === null) return -1
    if (b.chapter === null) return 1
    return numCmp(a.chapter, b.chapter)
  })

  return filtered
}

const pickChapters = (list, spec) => {
  if (spec === 'all') return list
  if (spec === 'latest') return list.length ? [list[list.length - 1]] : []
  if (spec === 'first') return list.length ? [list[0]] : []

  const resMap = {}
  for (const p of spec.split(',')) {
    const pClean = p.trim()
    const rMatch = pClean.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/)
    if (rMatch) {
      const start = Number(rMatch[1]), end = Number(rMatch[2])
      for (const c of list) {
        if (c.chapter !== null && !isNaN(c.chapter)) {
          const num = Number(c.chapter)
          if (num >= start && num <= end) resMap[c.id] = c
        }
      }
    } else {
      for (const c of list) {
        if (c.chapter === pClean || c.id === pClean) resMap[c.id] = c
      }
    }
  }
  return Object.values(resMap)
}

export default function (app) {

  // ═══════════════ SEARCH ═══════════════
  app.get('/mangadex/search', async (req, res) => {
    try {
      const { q, lang = 'id', limit = '10', page = '1', nsfw, any } = req.query
      if (!q) return res.json({ status: false, error: 'Falta el parámetro q (query de búsqueda)' })

      const fLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 100)
      const fPage = Math.max(parseInt(page) || 1, 1)
      const isNsfw = nsfw === 'true' || nsfw === '1'
      const isAny = any === 'true' || any === '1'

      const reqP = {
        title: q,
        limit: fLimit,
        offset: (fPage - 1) * fLimit,
        includes: ['cover_art', 'author', 'artist'],
        contentRating: getRatings({ nsfw: isNsfw }),
        hasAvailableChapters: 'true',
        'order[relevance]': 'desc'
      }
      if (!isAny) reqP.availableTranslatedLanguage = [lang]

      const rData = await apiGet('/manga', reqP, 5)
      const list = (Array.isArray(rData.data) ? rData.data : []).map(m => mapManga(m, lang))
      await addStats(list)

      res.json({
        status: true,
        mode: 'search',
        query: q,
        lang,
        total: pick(rData.total, 0),
        page: fPage,
        limit: fLimit,
        results: list
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // ═══════════════ RANKINGS ═══════════════
  app.get('/mangadex/popular', async (req, res) => {
    try {
      const { lang = 'id', limit = '10', page = '1', nsfw, any } = req.query
      const fLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 100)
      const fPage = Math.max(parseInt(page) || 1, 1)
      const isNsfw = nsfw === 'true' || nsfw === '1'
      const isAny = any === 'true' || any === '1'

      const reqP = {
        limit: fLimit,
        offset: (fPage - 1) * fLimit,
        includes: ['cover_art', 'author', 'artist'],
        contentRating: getRatings({ nsfw: isNsfw }),
        hasAvailableChapters: 'true',
        'order[followedCount]': 'desc'
      }
      if (!isAny) reqP.availableTranslatedLanguage = [lang]

      const rData = await apiGet('/manga', reqP, 5)
      const list = (Array.isArray(rData.data) ? rData.data : []).map(m => mapManga(m, lang))
      await addStats(list)

      res.json({
        status: true,
        mode: 'popular',
        lang,
        total: pick(rData.total, 0),
        page: fPage,
        limit: fLimit,
        results: list
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  app.get('/mangadex/top', async (req, res) => {
    try {
      const { lang = 'id', limit = '10', page = '1', nsfw, any } = req.query
      const fLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 100)
      const fPage = Math.max(parseInt(page) || 1, 1)
      const isNsfw = nsfw === 'true' || nsfw === '1'
      const isAny = any === 'true' || any === '1'

      const reqP = {
        limit: fLimit,
        offset: (fPage - 1) * fLimit,
        includes: ['cover_art', 'author', 'artist'],
        contentRating: getRatings({ nsfw: isNsfw }),
        hasAvailableChapters: 'true',
        'order[rating]': 'desc'
      }
      if (!isAny) reqP.availableTranslatedLanguage = [lang]

      const rData = await apiGet('/manga', reqP, 5)
      const list = (Array.isArray(rData.data) ? rData.data : []).map(m => mapManga(m, lang))
      await addStats(list)

      res.json({
        status: true,
        mode: 'top',
        lang,
        total: pick(rData.total, 0),
        page: fPage,
        limit: fLimit,
        results: list
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  app.get('/mangadex/latest', async (req, res) => {
    try {
      const { lang = 'id', limit = '10', page = '1', nsfw, any } = req.query
      const fLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 100)
      const fPage = Math.max(parseInt(page) || 1, 1)
      const isNsfw = nsfw === 'true' || nsfw === '1'
      const isAny = any === 'true' || any === '1'

      const reqP = {
        limit: fLimit,
        offset: (fPage - 1) * fLimit,
        includes: ['cover_art', 'author', 'artist'],
        contentRating: getRatings({ nsfw: isNsfw }),
        hasAvailableChapters: 'true',
        'order[latestUploadedChapter]': 'desc'
      }
      if (!isAny) reqP.availableTranslatedLanguage = [lang]

      const rData = await apiGet('/manga', reqP, 5)
      const list = (Array.isArray(rData.data) ? rData.data : []).map(m => mapManga(m, lang))
      await addStats(list)

      res.json({
        status: true,
        mode: 'latest',
        lang,
        total: pick(rData.total, 0),
        page: fPage,
        limit: fLimit,
        results: list
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  app.get('/mangadex/new', async (req, res) => {
    try {
      const { lang = 'id', limit = '10', page = '1', nsfw, any } = req.query
      const fLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 100)
      const fPage = Math.max(parseInt(page) || 1, 1)
      const isNsfw = nsfw === 'true' || nsfw === '1'
      const isAny = any === 'true' || any === '1'

      const reqP = {
        limit: fLimit,
        offset: (fPage - 1) * fLimit,
        includes: ['cover_art', 'author', 'artist'],
        contentRating: getRatings({ nsfw: isNsfw }),
        hasAvailableChapters: 'true',
        'order[createdAt]': 'desc'
      }
      if (!isAny) reqP.availableTranslatedLanguage = [lang]

      const rData = await apiGet('/manga', reqP, 5)
      const list = (Array.isArray(rData.data) ? rData.data : []).map(m => mapManga(m, lang))
      await addStats(list)

      res.json({
        status: true,
        mode: 'new',
        lang,
        total: pick(rData.total, 0),
        page: fPage,
        limit: fLimit,
        results: list
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // ═══════════════ DETAIL ═══════════════
  app.get('/mangadex/detail/:id', async (req, res) => {
    try {
      const { lang = 'id' } = req.query
      const mId = (req.params.id.match(UUID_REGEX) || [])[0]?.toLowerCase()
      if (!mId) return res.json({ status: false, error: 'ID debe ser un UUID válido' })

      const mInfo = await getManga(mId, lang)

      let aggArr = []
      try {
        const aggD = await apiGet(`/manga/${mId}/aggregate`, { translatedLanguage: [lang] }, 3)
        const volObj = aggD.volumes || {}
        for (const v of Object.values(volObj)) {
          const cObj = v.chapters || {}
          for (const c of Object.values(cObj)) {
            const chStr = pick(c.chapter, '')
            if (chStr !== 'none') aggArr.push(chStr)
          }
        }
        aggArr.sort(numCmp)
      } catch {}

      mInfo.chapterCount = aggArr.length
      mInfo.firstChapter = aggArr[0] ?? null
      mInfo.latestChapter = aggArr[aggArr.length - 1] ?? null

      res.json({ status: true, mode: 'detail', content: mInfo })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // ═══════════════ CHAPTERS ═══════════════
  app.get('/mangadex/chapters/:id', async (req, res) => {
    try {
      const { lang = 'id', allVersions, nsfw } = req.query
      const mId = (req.params.id.match(UUID_REGEX) || [])[0]?.toLowerCase()
      if (!mId) return res.json({ status: false, error: 'ID debe ser un UUID válido' })

      const isAll = allVersions === 'true' || allVersions === '1'
      const isNsfw = nsfw === 'true' || nsfw === '1'

      const listCh = await feed(mId, lang, { allVersions: isAll, nsfw: isNsfw })
      if (!listCh.length) return res.json({ status: false, error: `No hay capítulos en idioma ${lang}` })

      res.json({
        status: true,
        mode: 'chapters',
        manga_id: mId,
        lang,
        total_chapters: listCh.length,
        chapters: listCh
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // ═══════════════ READ ═══════════════
  app.get('/mangadex/read/:chapterId', async (req, res) => {
    try {
      const { saver } = req.query
      const chId = (req.params.chapterId.match(UUID_REGEX) || [])[0]?.toLowerCase()
      if (!chId) return res.json({ status: false, error: 'chapterId debe ser un UUID válido' })

      const isSaver = saver === 'true' || saver === '1'
      const qStr = isSaver ? 'data-saver' : 'data'

      const sData = await apiGet(`/at-home/server/${chId}`, {}, 5)
      const files = isSaver ? (sData.chapter.dataSaver || []) : (sData.chapter.data || [])

      const pages = files.map(f => `${sData.baseUrl}/${qStr}/${sData.chapter.hash}/${f}`)

      res.json({
        status: true,
        mode: 'read',
        chapter_id: chId,
        total_pages: pages.length,
        pages
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // ═══════════════ DOWNLOAD ═══════════════
  app.get('/mangadex/download/:mangaId', async (req, res) => {
    try {
      const { chapters, lang = 'id', saver, nsfw } = req.query
      const mId = (req.params.mangaId.match(UUID_REGEX) || [])[0]?.toLowerCase()
      if (!mId) return res.json({ status: false, error: 'mangaId debe ser un UUID válido' })
      if (!chapters) return res.json({ status: false, error: 'Falta el parámetro chapters (all/latest/1-10/5...)' })

      const isSaver = saver === 'true' || saver === '1'
      const isNsfw = nsfw === 'true' || nsfw === '1'
      const qStr = isSaver ? 'data-saver' : 'data'

      const listCh = await feed(mId, lang, { nsfw: isNsfw })
      if (!listCh.length) return res.json({ status: false, error: `No hay capítulos en idioma ${lang}` })

      const selCh = pickChapters(listCh, chapters)
      if (!selCh.length) return res.json({ status: false, error: `Capítulo(s) "${chapters}" no encontrado(s)` })

      const results = []
      for (let i = 0; i < selCh.length; i++) {
        const sc = selCh[i]
        try {
          const sData = await apiGet(`/at-home/server/${sc.id}`, {}, 5)
          const files = isSaver ? (sData.chapter.dataSaver || []) : (sData.chapter.data || [])
          const pages = files.map(f => `${sData.baseUrl}/${qStr}/${sData.chapter.hash}/${f}`)

          results.push({
            chapter_id: sc.id,
            chapter_number: sc.chapter,
            chapter_title: pick(sc.title, ''),
            group: sc.group,
            total_pages: pages.length,
            pages
          })
        } catch (e) {
          results.push({
            chapter_id: sc.id,
            chapter_number: sc.chapter,
            error: pick(e.message, 'No se pudo obtener el servidor @Home')
          })
        }
        if (i < selCh.length - 1) await new Promise(r => setTimeout(r, 800))
      }

      res.json({
        status: true,
        mode: 'download',
        manga_id: mId,
        lang,
        saver: isSaver,
        total_chapters_requested: selCh.length,
        chapters: results
      })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}