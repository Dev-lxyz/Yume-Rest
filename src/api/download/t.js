/*
 * Y2mate Downloader
 * Base  : https://v38.www-y2mate.com
 * Route : GET /download/y2mate4
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = {
    site: 'https://v38.www-y2mate.com',
    searchSite: 'https://search.nnmn.store',
    sanityKey: 'https://cnv.cx/v2/sanity/key',
    converter: 'https://cnv.cx/v2/converter',
    oembed: 'https://www.youtube.com/oembed',
    legacyFallback: 'https://conv.mp3youtube.cc/download'
  }

  const CNV_ORIGIN = 'https://frame.y2meta-uk.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

  const MP4_QUALITIES = ['1080', '720', '360', '240', '144']
  const MP3_QUALITIES = ['320', '256', '128']

  const client = axios.create({
    timeout: 40000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5,
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'en-US,en;q=0.9'
    }
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms))

  // ─── Extraer ID de YouTube ───
  function parseVideoId(input) {
    if (typeof input !== 'string') return null
    const raw = input.trim()
    if (!raw) return null
    if (/^[\w-]{11}$/.test(raw)) return raw

    const patterns = [
      /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/|live\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([\w-]{11})/,
      /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/
    ]
    for (const re of patterns) {
      const m = raw.match(re)
      if (m) return m[1]
    }
    const loose = raw.match(/[\w-]{11}/)
    return loose ? loose[0] : null
  }

  // ─── Reescribir tunnel URL ───
  function toDirectDownloadUrl(apiUrl) {
    try {
      const u = new URL(apiUrl)
      let query = u.search.replace(/^\?/, '')
      if (query.startsWith('id=')) query = query.slice(3)
      return `${u.origin}${u.pathname}/?id=${query}`
    } catch {
      return apiUrl
    }
  }

  // ─── Retry con backoff ───
  async function withRetry(fn, retries = 2) {
    let last
    for (let i = 0; i <= retries; i++) {
      try { return await fn() } catch (e) {
        last = e
        if (i === retries) break
        await sleep(400 * Math.pow(2, i))
      }
    }
    throw last
  }

  // ─── Search ───
  async function search(query, limit = 10) {
    if (!query) throw new Error('Query vacío')

    const form = new URLSearchParams()
    form.append('search_query', query.trim())

    const res = await withRetry(() => client.post(API.searchSite, form.toString(), {
      headers: {
        'Accept': 'application/json, text/javascript, */*; q=0.01',
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cookie': 'SITE_TOTAL_ID=aZ160CejI0e80IMOfwY61AAAAFM',
        'Origin': API.site,
        'Referer': `${API.site}/`,
        'X-Requested-With': 'XMLHttpRequest'
      }
    }))

    const json = safeJson(res.data)
    if (!json) throw new Error('Search no devolvió JSON')

    const items = Array.isArray(json?.items) ? json.items : []
    return items.slice(0, limit).map(it => ({
      videoId: it.id || it.videoId || null,
      title: it.title || null,
      channel: it.channelTitle || null,
      duration: it.duration || null,
      size: it.size || null,
      thumbnail: it.id ? `https://i.ytimg.com/vi/${it.id}/hqdefault.jpg` : null,
      url: it.id ? `https://www.youtube.com/watch?v=${it.id}` : null
    })).filter(v => v.videoId)
  }

  // ─── Metadata ───
  async function getMetadata(videoId) {
    const id = parseVideoId(videoId)
    if (!id) throw new Error('ID inválido')

    const url = `${API.oembed}?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`
    const res = await withRetry(() => client.get(url, {
      headers: { Referer: `${API.site}/`, Origin: API.site, Accept: 'application/json' }
    }))

    const json = safeJson(res.data)
    if (!json?.title) throw new Error(`Video ${id} privado, eliminado o no disponible`)

    return {
      videoId: id,
      title: json.title,
      author: json.author_name || null,
      authorUrl: json.author_url || null,
      thumbnail: json.thumbnail_url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      width: json.width || null,
      height: json.height || null,
      url: `https://www.youtube.com/watch?v=${id}`
    }
  }

  // ─── Sanity key ───
  async function fetchSanityKey(videoId) {
    const res = await client.get(`${API.sanityKey}?id=${encodeURIComponent(videoId)}`, {
      headers: {
        'Origin': CNV_ORIGIN,
        'Referer': `${CNV_ORIGIN}/`,
        'Accept': '*/*',
        'Content-Type': 'application/json'
      }
    })

    const json = safeJson(res.data)
    if (json?.error || !json?.key) throw new Error(`No sanity key para ${videoId}`)
    return json.key
  }

  // ─── Obtener URL de descarga ───
  async function getDownloadUrl(input, format = 'mp3', quality) {
    const videoId = parseVideoId(input)
    if (!videoId) throw new Error(`ID inválido: ${input}`)

    const fmt = String(format).toLowerCase()
    if (fmt !== 'mp3' && fmt !== 'mp4') {
      throw new Error(`Formato "${format}" no soportado (usa mp3 o mp4)`)
    }

    const allowed = fmt === 'mp4' ? MP4_QUALITIES : MP3_QUALITIES
    const q = String(quality ?? allowed[allowed.length - 1]).replace(/p$/, '')
    if (!allowed.includes(q)) {
      throw new Error(`Calidad "${quality}" no soportada (usa: ${allowed.join(', ')})`)
    }

    const audioBitrate = fmt === 'mp4' ? '128' : q
    const videoQuality = fmt === 'mp3' ? '720' : q

    const key = await withRetry(() => fetchSanityKey(videoId))

    const body = new URLSearchParams({
      link: `https://youtu.be/${videoId}`,
      format: fmt,
      audioBitrate,
      videoQuality,
      filenameStyle: 'pretty',
      vCodec: 'h264'
    }).toString()

    let json
    try {
      const res = await withRetry(() => client.post(API.converter, body, {
        headers: {
          'key': key,
          'Content-Type': 'application/x-www-form-urlencoded',
          'accept': '*/*',
          'Origin': CNV_ORIGIN,
          'Referer': `${CNV_ORIGIN}/`
        }
      }), 1)
      json = safeJson(res.data)
    } catch (err) {
      return {
        videoId,
        format: fmt,
        quality: q,
        downloadUrl: `${API.legacyFallback}/${videoId}`,
        apiUrl: null,
        filename: null,
        usedFallback: true,
        note: 'cnv.cx timeout (video probablemente no disponible)'
      }
    }

    if (!json?.url) {
      return {
        videoId,
        format: fmt,
        quality: q,
        downloadUrl: `${API.legacyFallback}/${videoId}`,
        apiUrl: null,
        filename: null,
        usedFallback: true,
        note: 'cnv.cx no devolvió url'
      }
    }

    return {
      videoId,
      format: fmt,
      quality: q,
      apiUrl: json.url,
      downloadUrl: toDirectDownloadUrl(json.url),
      filename: json.filename || null,
      status: json.status || null,
      usedFallback: false
    }
  }

  // ─── Cache metadata (10 min) ───
  const metaCache = new Map()
  const META_TTL = 10 * 60 * 1000

  async function getCachedMetadata(videoId) {
    const cached = metaCache.get(videoId)
    if (cached && Date.now() - cached.at < META_TTL) return cached.value

    try {
      const value = await getMetadata(videoId)
      metaCache.set(videoId, { at: Date.now(), value })
      return value
    } catch {
      const value = { videoId, url: `https://www.youtube.com/watch?v=${videoId}` }
      metaCache.set(videoId, { at: Date.now(), value })
      return value
    }
  }

  // ============================
  //  GET /download/y2mate4
  // ============================
  app.get('/download/y2mate4', async (req, res) => {
    try {
      const { url, q, query, format = 'mp3', quality, action } = req.query

      const input = url || q || query
      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?q=' })
      }

      const started = Date.now()

      // ─── SEARCH ───
      if (action === 'search' || (!parseVideoId(input) && input.length > 11)) {
        const results = await search(input, 10)
        return res.json({
          status: true,
          action: 'search',
          query: input,
          total: results.length,
          results,
          time_ms: Date.now() - started
        })
      }

      // ─── QUALITIES ───
      if (action === 'qualities') {
        return res.json({
          status: true,
          action: 'qualities',
          mp4: MP4_QUALITIES.map(q => ({ quality: q, label: `${q}p`, format: 'mp4' })),
          mp3: MP3_QUALITIES.map(q => ({ quality: q, label: `${q}kbps`, format: 'mp3' }))
        })
      }

      // ─── CONVERT ───
      const videoId = parseVideoId(input)
      if (!videoId) {
        return res.json({ status: false, message: '❀ ID o URL de YouTube inválido' })
      }

      const [downloadInfo, metadata] = await Promise.all([
        getDownloadUrl(videoId, format, quality),
        getCachedMetadata(videoId)
      ])

      res.json({
        status: true,
        action: 'convert',
        data: {
          ...metadata,
          thumbnail: metadata.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          ...downloadInfo,
          availableFormats: {
            mp4: MP4_QUALITIES.map(q => ({ quality: q, label: `${q}p` })),
            mp3: MP3_QUALITIES.map(q => ({ quality: q, label: `${q}kbps` }))
          }
        },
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