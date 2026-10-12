/*
 * YouTube Search
 * Route : GET /search/yts
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  // Cache simple 2 min por query+limit
  const cache = new Map()
  const CACHE_TTL = 2 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // Formatea la fecha a "27/10/2026 • 3:45 PM"
  function formatDate(text) {
    if (!text) return null

    // Si es "Hace X horas/minutos/días" → devolver tal cual
    if (/^hace\s/i.test(text) || /^hace/i.test(text)) return text

    // Intentar parsear formatos tipo "27 oct 2026" o "Oct 27, 2026"
    const months = {
      ene: 0, jan: 0,
      feb: 1,
      mar: 2,
      abr: 3, apr: 3,
      may: 4,
      jun: 5,
      jul: 6,
      ago: 7, aug: 7,
      sep: 8,
      oct: 9,
      nov: 10,
      dic: 11, dec: 11
    }

    // "27 oct 2026" o "27 oct. 2026"
    let m = text.match(/^(\d{1,2})\s+([a-záéíóú]+)\.?\s+(\d{4})$/i)
    if (m) {
      const day = String(m[1]).padStart(2, '0')
      const mon = months[m[2].toLowerCase().slice(0, 3)]
      const year = m[3]
      if (mon !== undefined) {
        return `${day}/${String(mon + 1).padStart(2, '0')}/${year}`
      }
    }

    // "Oct 27, 2026"
    m = text.match(/^([a-záéíóú]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i)
    if (m) {
      const day = String(m[2]).padStart(2, '0')
      const mon = months[m[1].toLowerCase().slice(0, 3)]
      const year = m[3]
      if (mon !== undefined) {
        return `${day}/${String(mon + 1).padStart(2, '0')}/${year}`
      }
    }

    // Si no matchea, devolver tal cual
    return text
  }

  // Obtiene la descripción completa de un video
  async function getDescription(videoId) {
    try {
      const { data } = await axios.get(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'es-PE,es;q=0.9'
        },
        timeout: 8000
      })

      const html = typeof data === 'string' ? data : String(data)

      const descMatch =
        html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/) ||
        html.match(/"attributedDescription":\{"content":"((?:[^"\\]|\\.)*)"/)

      if (descMatch) {
        return descMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\"/g, '"')
          .replace(/\\\//g, '/')
          .replace(/\\\\/g, '\\')
      }

      // Fallback: meta description
      const metaMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/)
      if (metaMatch) return metaMatch[1]

      return null
    } catch {
      return null
    }
  }

  // ============================
  //  GET /search/yts
  // ============================
  app.get('/search/yts', async (req, res) => {
    try {
      const { q, limit = 5, desc = '0' } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: "❀ Falta el parámetro 'q'"
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 5, 1), 20)
      const withDesc = String(desc) === '1'
      const cacheKey = `${q}|${lim}|${withDesc}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          query: q,
          limit: lim,
          total: cached.length,
          result: cached
        })
      }

      const started = Date.now()

      const { data } = await axios.get('https://www.youtube.com/results', {
        params: { search_query: q },
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'es-PE,es;q=0.9'
        },
        timeout: 10000
      })

      const html = typeof data === 'string' ? data : String(data)
      const match = html.match(/var ytInitialData = (.*?);<\/script>/)
      if (!match) throw new Error('No se pudo obtener data')

      const json = safeJson(match[1])
      if (!json) throw new Error('JSON inválido en ytInitialData')

      const videos =
        json.contents
          ?.twoColumnSearchResultsRenderer
          ?.primaryContents
          ?.sectionListRenderer
          ?.contents?.[0]
          ?.itemSectionRenderer
          ?.contents || []

      // Cortar ANTES de mapear para no procesar lo que no se usa
      const sliced = videos
        .filter(v => v.videoRenderer)
        .slice(0, lim)

      const result = sliced.map(v => {
        const r = v.videoRenderer

        let views = r.viewCountText?.simpleText || ''
        views = views.replace(/ vistas?/i, '').trim()

        return {
          Id: r.videoId,
          title: r.title?.runs?.[0]?.text || '',
          author: r.ownerText?.runs?.[0]?.text || '',
          url: 'https://youtu.be/' + r.videoId,
          duration: r.lengthText?.simpleText || '0:00',
          views: views,
          date: formatDate(r.publishedTimeText?.simpleText || ''),
          date_raw: r.publishedTimeText?.simpleText || '',
          thumbnail: r.thumbnail?.thumbnails?.slice(-1)[0]?.url || '',
          description: null
        }
      })

      // Si se pidió descripción, obtenerlas en paralelo
      if (withDesc) {
        await Promise.all(result.map(async item => {
          item.description = await getDescription(item.Id)
        }))
      }

      setCache(cacheKey, result)

      res.json({
        status: true,
        cached: false,
        query: q,
        limit: lim,
        total: result.length,
        result,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

}