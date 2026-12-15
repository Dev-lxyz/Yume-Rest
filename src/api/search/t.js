// src/api/music/shazam.js
const axios = require('axios')
const { setTimeout: sleep } = require('node:timers/promises')

const BASE = (process.env.SHAZAM_BASE_URL || 'https://www.shazam.com').replace(/\/+$/, '')
const STOREFRONT = process.env.SHAZAM_STOREFRONT || 'us'
const LOCALE = process.env.SHAZAM_LOCALE || 'en-us'
const PAGE_LOCALE = process.env.SHAZAM_PAGE_LOCALE || 'id'
const LIMIT = Number(process.env.SHAZAM_LIMIT || 5)
const DELAY_MS = Number(process.env.DELAY_MS || 1500)
const UA = process.env.SHAZAM_USER_AGENT || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0'

const http = axios.create({
  timeout: 30000,
  validateStatus: () => true,
  httpAgent: new (require('node:http').Agent)({ keepAlive: true, maxSockets: 32 }),
  httpsAgent: new (require('node:https').Agent)({ keepAlive: true, maxSockets: 32 }),
})

// ---------- CACHÉ 60s ----------
const CACHE_TTL = 60000
const cache = new Map()
const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + CACHE_TTL }); if (cache.size > 500) cache.delete(cache.keys().next().value) }

// ---------- TOKEN ----------
async function getToken() {
  const ck = 'tok'
  const c = cget(ck); if (c) return c
  const r = await http.get(`${BASE}/services/musickit/validate`, { headers: { 'user-agent': UA } })
  const token = r.headers['x-shz-validation']
  if (r.status !== 200 || !token) throw new Error(`Token falló HTTP ${r.status}`)
  cset(ck, token)
  return token
}

function slugify(v) {
  return String(v || 'song').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'song'
}

function pageUrl(id, slug) {
  return `${BASE}/${PAGE_LOCALE}/song/${id}/${slug || 'song'}`
}

// ---------- SEARCH ----------
async function searchSongs(term) {
  const ck = `s:${term}`
  const c = cget(ck); if (c) return c

  const token = await getToken()
  const r = await http.get(
    `https://api.music.apple.com/v1/catalog/${STOREFRONT}/search`,
    {
      params: { term, types: 'songs', limit: LIMIT, l: LOCALE },
      headers: { authorization: `Bearer ${token}`, origin: BASE, 'user-agent': UA },
    }
  )
  if (r.status !== 200 || !r.data) throw new Error(`Search HTTP ${r.status}`)

  const out = (r.data.results?.songs?.data || []).map(song => {
    const a = song.attributes || {}
    const slug = slugify(a.name)
    return {
      id: String(song.id),
      slug,
      title: a.name || null,
      artist: a.artistName || null,
      album: a.albumName || null,
      genre: a.genreNames?.[0] || null,
      duration: a.durationInMillis ? Math.round(a.durationInMillis / 1000) : null,
      releaseDate: a.releaseDate ? a.releaseDate.slice(0, 10) : null,
      artwork: a.artwork?.url ? a.artwork.url.replace('{w}x{h}', '800x800') : null,
      url: pageUrl(song.id, slug),
    }
  })
  cset(ck, out)
  return out
}

// ---------- DETAIL ----------
async function getDetail(id, slug) {
  const ck = `d:${id}`
  const c = cget(ck); if (c) return c

  const url = pageUrl(id, slug)
  const r = await http.get(url, { headers: { 'user-agent': UA, accept: 'text/html' }, responseType: 'text', transformResponse: [d => d] })
  if (r.status !== 200) throw new Error(`Detail HTTP ${r.status}`)
  const html = String(r.data)

  const ldRaw = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1]
  let ld = null
  try { ld = ldRaw ? JSON.parse(ldRaw) : null } catch {}
  if (!ld) throw new Error('JSON-LD no encontrado')

  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] || url
  const canonicalId = canonical.match(/\/song\/(\d+)/)?.[1]
  if (canonicalId && canonicalId !== String(id)) throw new Error(`ID mismatch (${canonicalId})`)

  const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] || null
  const duration = (() => {
    const m = String(ld?.duration || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
    if (!m) return null
    return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
  })()

  const out = {
    id: String(id),
    slug: canonical.split('/').pop() || slug || null,
    title: ld?.name || null,
    artist: typeof ld?.byArtist === 'string' ? ld.byArtist : ld?.byArtist?.name || ld?.creator?.name || null,
    album: ld?.inAlbum?.name || null,
    genre: ld?.genre || null,
    duration,
    releaseDate: ld?.datePublished || null,
    artwork: ld?.thumbnail?.url || ogImage,
    url: canonical,
    description: ld?.description || null,
    lyrics: ld?.recordingOf?.lyrics?.text
      ? ld.recordingOf.lyrics.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
      : null,
  }
  cset(ck, out)
  return out
}

function parseRef(v) {
  const raw = String(v).trim()
  const fromUrl = raw.match(/shazam\.com\/(?:[a-z-]{2,5}\/)?(?:song|track)\/(\d+)(?:\/([^/?#]+))?/i)
  if (fromUrl) return { id: fromUrl[1], slug: fromUrl[2] || 'song' }
  const pair = raw.match(/^(\d+)\/([^/?#]+)$/)
  if (pair) return { id: pair[1], slug: pair[2] }
  const idOnly = raw.match(/^(\d+)$/)
  if (idOnly) return { id: idOnly[1], slug: 'song' }
  return null
}

module.exports = function (app) {
  app.get('/shazam', async (req, res) => {
    try {
      const { q, url, id, mode = 'search' } = req.query

      if (mode === 'detail' || url || id) {
        let ref
        if (url) ref = parseRef(url)
        else if (id) ref = { id: String(id), slug: req.query.slug || 'song' }
        else ref = parseRef(q)

        if (!ref) return res.status(400).json({ status: false, message: 'Ref inválida. Usa ?url=, ?id= o ?q=<id>/<slug>' })

        const data = await getDetail(ref.id, ref.slug)
        return res.json({ status: true, data })
      }

      // search por defecto
      if (!q) return res.status(400).json({ status: false, message: 'Falta ?q= o ?mode=detail&url=' })

      const data = await searchSongs(q)
      return res.json({ status: true, data })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}