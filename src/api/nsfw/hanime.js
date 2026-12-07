/*
 * Created by : febry.is-a.dev
 * GitHub     : vandebry10-star
 * Date       : 13-07-2026
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://hanime.tv'
  const API = 'https://guest.freeanimehentai.net'
  const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A536E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 25000,
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json',
      'Origin': BASE,
      'Referer': BASE + '/'
    },
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  // ============================
  //  Helpers
  // ============================
  function parseMaybe(raw) {
    if (typeof raw === 'string') {
      try { return JSON.parse(raw) } catch { return null }
    }
    return raw
  }

  function pickItem(v) {
    if (!v) return null
    return {
      id: v.id ?? null,
      name: v.name ?? null,
      slug: v.slug ?? null,
      brand: v.brand ?? null,
      views: v.views ?? null,
      likes: v.likes ?? null,
      dislikes: v.dislikes ?? null,
      downloads: v.downloads ?? null,
      cover: v.cover_url ?? null,
      poster: v.poster_url ?? null,
      tags: v.tags ?? [],
      releasedAt: v.released_at ?? null,
      createdAt: v.created_at ?? null,
      url: v.slug ? BASE + '/videos/' + v.slug : null
    }
  }

  function normalize(resp) {
    if (Array.isArray(resp)) return resp
    if (Array.isArray(resp?.data)) return resp.data
    if (Array.isArray(resp?.hits)) return resp.hits
    return []
  }

  // ============================
  //  API Core
  // ============================
  async function search(query = '', page = 0) {
    const r = await client.get(API + '/api/v11/search_hvs', {
      params: { query: query || '', page }
    })
    const data = parseMaybe(r.data)
    if (r.status >= 400) throw new Error('HTTP ' + r.status)

    const items = normalize(data).map(pickItem).filter(Boolean)
    return { query: query || '', page, count: items.length, items }
  }

  async function latest(page = 0) {
    return await search('', page)
  }

  async function detail(slug) {
    if (!slug) throw new Error('Falta slug')

    // 1. Metadata vía API
    let meta = null
    try {
      const r = await client.get(API + '/api/v8/hvs/' + encodeURIComponent(slug))
      meta = parseMaybe(r.data)
      if (r.status >= 400) throw new Error('HTTP ' + r.status)
    } catch (_) {
      meta = null
    }

    // Si la API devuelve un array o envuelto, normalizamos
    const hv = Array.isArray(meta?.hits) ? meta.hits[0]
      : Array.isArray(meta?.data) ? meta.data[0]
      : meta?.hit || meta || null

    // 2. Videos de streaming (sources)
    let videos = []
    try {
      const r2 = await client.get(API + '/api/v8/hvs/' + encodeURIComponent(slug) + '/videos')
      const v = parseMaybe(r2.data)
      const list = Array.isArray(v?.videos) ? v.videos
        : Array.isArray(v?.data) ? v.data
        : Array.isArray(v) ? v
        : []
      videos = list.map(x => ({
        id: x.id ?? null,
        server: x.server ?? null,
        name: x.name ?? null,
        slug: x.slug ?? null,
        kind: x.kind ?? null,
        durationInMs: x.duration_in_ms ?? null,
        width: x.width ?? null,
        height: x.height ?? null,
        filesizeMb: x.filesize_mbs ?? null,
        isM3u8: !!x.is_m3u8,
        streamUrl: x.url ?? null
      }))
    } catch (_) {
      videos = []
    }

    return {
      detail: pickItem(hv),
      slug,
      videos,
      url: BASE + '/videos/' + slug
    }
  }

  // ============================
  //  /nsfw/search
  // ============================
  app.get('/nsfw/search', async (req, res) => {
    try {
      const { query = '', page = 0 } = req.query
      const result = await search(query, Number(page) || 0)
      res.json({ author: 'xvlovers', status: true, data: { mode: 'search', ...result } })
    } catch (err) {
      res.json({ author: 'xvlovers', status: false, message: err.message })
    }
  })

  // ============================
  //  /nsfw/latest
  // ============================
  app.get('/nsfw/latest', async (req, res) => {
    try {
      const { page = 0 } = req.query
      const result = await latest(Number(page) || 0)
      res.json({ author: 'xvlovers', status: true, data: { mode: 'latest', ...result } })
    } catch (err) {
      res.json({ author: 'xvlovers', status: false, message: err.message })
    }
  })

  // ============================
  //  /nsfw/detail
  // ============================
  app.get('/nsfw/detail', async (req, res) => {
    try {
      const { slug } = req.query
      if (!slug) {
        return res.json({ author: 'xvlovers', status: false, message: '❀ Falta parametro ?slug=' })
      }
      const result = await detail(slug)
      res.json({ author: 'xvlovers', status: true, data: result })
    } catch (err) {
      res.json({ author: 'xvlovers', status: false, message: err.message })
    }
  })

}