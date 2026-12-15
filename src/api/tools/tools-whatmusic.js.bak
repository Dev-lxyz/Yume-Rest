// src/api/tools/shazam.js
const axios = require('node:axios')
const crypto = require('node:crypto')

const HEADERS = {
  'User-Agent': 'Shazam/14.1.0 (iPhone; iOS 14.4; Scale/3.00)',
  'X-Shazam-Platform': 'IPHONE',
  'X-Shazam-AppVersion': '14.1.0',
  'Accept': 'application/json',
  'Content-Language': 'id_ID',
}

const http = axios.create({
  timeout: 60000,
  validateStatus: () => true,
  maxContentLength: 200 * 1024 * 1024,
  maxBodyLength: 200 * 1024 * 1024,
  httpAgent: new (require('node:http').Agent)({ keepAlive: true, maxSockets: 64 }),
  httpsAgent: new (require('node:https').Agent)({ keepAlive: true, maxSockets: 64 }),
})

// caché 60s
const TTL = 60000
const cache = new Map()
const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + TTL }); if (cache.size > 500) cache.delete(cache.keys().next().value) }

let _shz
async function shz() {
  if (!_shz) _shz = await import('shazamio-core')
  return _shz
}

async function download(url) {
  const r = await http.get(url, { responseType: 'arraybuffer' })
  if (r.status < 200 || r.status >= 300) throw new Error(`Download HTTP ${r.status}`)
  return new Uint8Array(r.data)
}

async function recognize(url) {
  const s = await shz()
  const bytes = await download(url)

  const sigs = s.recognizeBytes(bytes, 0, 8)
  if (!sigs || !sigs.length) throw new Error('Firma no generada')
  const sig = sigs[0]

  const uuid1 = crypto.randomUUID().toUpperCase()
  const uuid2 = crypto.randomUUID().toLowerCase()
  const dUrl = `https://amp.shazam.com/discovery/v5/id-ID/ID/android/-/tag/${uuid1}/${uuid2}?sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&video=v3`

  const r = await http.post(
    dUrl,
    JSON.stringify({
      timezone: 'Asia/Jakarta',
      signature: { uri: sig.uri, samplems: sig.samplems },
      timestamp: Date.now(),
      context: {},
      geolocation: {},
    }),
    { headers: { ...HEADERS, 'Content-Type': 'application/json' } }
  )
  if (r.status !== 200) throw new Error(`Shazam HTTP ${r.status}`)

  const track = r.data?.track
  if (!track) return { success: false, message: 'No match' }

  let album = null, label = null, year = null, lyrics = null
  for (const sec of track.sections || []) {
    if (sec.type === 'SONG' && Array.isArray(sec.metadata)) {
      for (const m of sec.metadata) {
        const t = (m.title || '').toLowerCase()
        if (t === 'album') album = m.text
        if (t === 'label') label = m.text
        if (t === 'released' || t === 'dirilis') year = m.text
      }
    }
    if (sec.type === 'LYRICS' && Array.isArray(sec.text)) lyrics = sec.text.join('\n')
  }

  let spotify = null
  for (const p of track.hub?.providers || []) {
    if (p.type === 'SPOTIFY' && p.actions?.[0]?.uri) { spotify = p.actions[0].uri; break }
  }

  return {
    success: true,
    id: track.key,
    title: track.title,
    artist: track.subtitle,
    album,
    label,
    release_year: year,
    genres: track.genres?.primary || null,
    cover: track.images?.coverarthq || track.images?.coverart || null,
    share_url: track.share?.href || null,
    apple_music_url: track.hub?.options?.[0]?.actions?.[0]?.uri || track.url || null,
    spotify_url: spotify,
    has_lyrics: !!lyrics,
    lyrics,
  }
}

module.exports = function (app) {
  app.get('/tools/shazam', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      if (!/^https?:\/\//i.test(url)) return res.status(400).json({ status: false, message: 'URL inválida' })

      const ck = `u:${url}`
      const c = cget(ck)
      if (c) return res.json(c)

      const out = await recognize(url)
      const payload = { status: out.success, data: out }
      if (out.success) cset(ck, payload)
      return res.json(payload)
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}