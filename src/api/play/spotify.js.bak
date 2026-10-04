module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')
  const qs = require('qs')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }

  const SPOTIDOWN_BASE = 'https://spotidown.app'
  const NEXUS_BASE = 'https://nexus-light-zhc4.onrender.com'

  const cache = new Map()
  const CACHE_TTL = 1 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

 
  async function searchSpotify(query, limit = 1) {
    const { data } = await axios.get(`${NEXUS_BASE}/search/spotify`, {
      params: { q: query, limit },
      headers: HEADERS
    })
    if (!data.status || !data.tracks?.length) throw new Error('No se encontraron resultados para esa busqueda')
    return data.tracks
  }

  async function downloadSpotify(url) {
    if (!url.includes('spotify.com')) throw new Error('URL de Spotify invalida')

    const res1 = await axios.get(`${SPOTIDOWN_BASE}/en3`, { headers: HEADERS })
    const sessionCookie = (res1.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ')
    const $ = cheerio.load(res1.data)
    const form = $('form[name="spotifyurl"]')
    let dynamicName = '', dynamicValue = ''
    form.find('input[type="hidden"]').each((i, elem) => {
      const name = $(elem).attr('name')
      const val = $(elem).attr('value')
      if (name && name !== 'g-recaptcha-response') { dynamicName = name; dynamicValue = val }
    })

    const payload = { url, 'g-recaptcha-response': '' }
    if (dynamicName) payload[dynamicName] = dynamicValue

    const res2 = await axios.post(`${SPOTIDOWN_BASE}/action`, qs.stringify(payload), {
      headers: {
        ...HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Origin': SPOTIDOWN_BASE,
        'Referer': `${SPOTIDOWN_BASE}/en3`,
        'X-Requested-With': 'XMLHttpRequest',
        'Cookie': sessionCookie
      }
    })

    const $$ = cheerio.load(res2.data.data)
    const formTrack = $$('form[name="submitspurl"]').first()
    const data = formTrack.find('input[name="data"]').val()
    const base = formTrack.find('input[name="base"]').val()
    const token = formTrack.find('input[name="token"]').val()
    if (!data) throw new Error('No se pudo obtener la metadata del track')
    const metadata = JSON.parse(Buffer.from(data, 'base64').toString('utf8'))

    const res3 = await axios.post(`${SPOTIDOWN_BASE}/action/track`, qs.stringify({ data, base, token }), {
      headers: {
        ...HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Origin': SPOTIDOWN_BASE,
        'Referer': `${SPOTIDOWN_BASE}/en3`,
        'X-Requested-With': 'XMLHttpRequest',
        'Cookie': sessionCookie
      }
    })

    const $$$ = cheerio.load(res3.data.data)
    let mp3 = null, cover = null
    $$$('a').each((i, elem) => {
      const href = $$$(elem).attr('href')
      const text = $$$(elem).text().trim().toLowerCase()
      if (text.includes('download mp3')) mp3 = href
      if (text.includes('download cover')) cover = href
    })

    if (!mp3) throw new Error('No se pudo obtener el link de descarga MP3')

    return { metadata, mp3, cover }
  }


  function formatArtists(artistField) {
    if (!artistField) return 'Desconocido'
    if (Array.isArray(artistField)) return artistField.join(', ')
    if (typeof artistField === 'string') {
      return artistField
        .split(/,|&|feat\.|ft\.| x /i)
        .map(s => s.trim())
        .filter(Boolean)
        .join(', ')
    }
    return String(artistField)
  }

  // GET /api/play/spotify?q=...  ó  /api/play/spotify?url=...
  app.get('/api/play/spotify', async (req, res) => {
    try {
      const { q, url } = req.query

      if (!q && !url) {
        return res.json({ status: false, message: '🍡 Falta el parametro ?q= o ?url=' })
      }

      const cacheKey = url || q
      const cached = getCache(cacheKey)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      let trackUrl = url
      let trackInfo = null

      if (!trackUrl) {
        const results = await searchSpotify(q, 1)
        trackInfo = results[0]
        trackUrl = trackInfo.url
      }

      const { metadata, mp3, cover } = await downloadSpotify(trackUrl)

      const baseUrl = `${req.protocol}://${req.get('host')}`

      const [uploadAudio, uploadCover] = await Promise.all([
        axios.get(`${baseUrl}/files/spotify`, { params: { url: mp3 }, headers: HEADERS }),
        axios.get(`${baseUrl}/api/files`, {
          params: { url: cover || metadata.cover || trackInfo?.thumbnail },
          headers: HEADERS
        })
      ])

      const result = {
        title: metadata.name || trackInfo?.title || null,
        artist: formatArtists(metadata.artist || trackInfo?.artists || trackInfo?.artist),
        album: metadata.album || trackInfo?.album || null,
        duration: metadata.duration || trackInfo?.duration || null,
        publish: trackInfo?.publish || null,
        image: uploadCover.data?.data?.dl || cover || metadata.cover || trackInfo?.thumbnail || null,
        link: trackUrl,
        download: uploadAudio.data?.data?.dl || mp3,
        size: uploadAudio.data?.data?.size_mb || uploadAudio.data?.data?.size || null
      }

      setCache(cacheKey, result)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}