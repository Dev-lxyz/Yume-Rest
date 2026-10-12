module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')
  const qs = require('qs')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }

  const SPOTIDOWN_BASE = 'https://spotidown.app'
  const NEXUS_BASE = 'https://nexus-light-zhc4.onrender.com'
  const SPOTSAVER_BASE = 'https://spotsaver.net'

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

  // ==================== SEARCH ====================
  async function searchSpotify(query, limit = 1) {
    const { data } = await axios.get(`${NEXUS_BASE}/search/spotify`, {
      params: { q: query, limit },
      headers: HEADERS
    })
    if (!data.status || !data.tracks?.length) throw new Error('No se encontraron resultados para esa busqueda')
    return data.tracks
  }

  // ==================== LYRICS (mismo nexus) ====================
  async function getLyricsByUrl(spotifyUrl) {
    const { data } = await axios.get(`${NEXUS_BASE}/search/spotify-lyrics`, {
      params: { url: spotifyUrl },
      headers: HEADERS
    })
    if (!data.status || !data.data) throw new Error('No se pudieron obtener las letras')
    return data.data
  }

  // ==================== SERVIDOR 1: SPOTIDOWN ====================
  async function downloadSpotifyServer1(url) {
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

  // ==================== SERVIDOR 2: SPOTSAVER (by query) ====================
  async function downloadSpotifyServer2(query) {
    const cookieManager = {
      cookie: '',
      lastRefresh: 0,
      refreshInterval: 5 * 60 * 1000,
      async getCookie() {
        const now = Date.now()
        if (!this.cookie || (now - this.lastRefresh) > this.refreshInterval) await this.refresh()
        return this.cookie
      },
      async refresh() {
        try {
          const response = await axios.get(`${SPOTSAVER_BASE}`, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36',
              'Accept': 'text/html'
            }
          })
          const setCookie = response.headers['set-cookie']
          if (setCookie) {
            this.cookie = setCookie.map(c => c.split(';')[0]).join('; ')
          } else {
            this.cookie = '__cf_bm=UAXrIUhlDpf75O02Q5js1bSmuDi9pG5b.n6ZkkKFuHc-1788997601.2172897-1.0.1.1-ieHbzgVTOZV1M4HPE47SHYF2DGvhSjTFjyJ.OG.OeMMmk77k_qMAlkoE2Hp3u8VAmf8hwus.0fmvt8giyVu8JyL3Q2BPKbzjSRfzq_MLbqN9Im3o1Veckj9M7Bulg.FR'
          }
          this.lastRefresh = Date.now()
          return this.cookie
        } catch {
          this.cookie = '__cf_bm=UAXrIUhlDpf75O02Q5js1bSmuDi9pG5b.n6ZkkKFuHc-1788997601.2172897-1.0.1.1-ieHbzgVTOZV1M4HPE47SHYF2DGvhSjTFjyJ.OG.OeMMmk77k_qMAlkoE2Hp3u8VAmf8hwus.0fmvt8giyVu8JyL3Q2BPKbzjSRfzq_MLbqN9Im3o1Veckj9M7Bulg.FR'
          this.lastRefresh = Date.now()
          return this.cookie
        }
      }
    }

    const cookie = await cookieManager.getCookie()

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36',
      'Cookie': cookie,
      'Content-Type': 'application/json',
      'origin': SPOTSAVER_BASE,
      'referer': `${SPOTSAVER_BASE}/results/`,
      'Accept': 'application/json'
    }

    let title = query
    let artist = ''

    if (query.includes(' - ')) {
      const parts = query.split(' - ')
      title = parts[0].trim()
      artist = parts.slice(1).join(' - ').trim()
    }

    if (!artist) {
      const search = await axios.get(`${SPOTSAVER_BASE}/api/spotify/?q=${encodeURIComponent(title)}`, {
        headers: { ...headers, 'Content-Type': 'application/json' }
      })
      const items = search.data?.items || []
      if (items.length) {
        for (const item of items) {
          if (item && item.name && item.name !== 'Unknown' && item.name !== 'undefined') {
            title = item.name
            artist = item.artists?.map(a => a.name).join(', ') || item.artist || item.artist_name || 'Unknown'
            break
          }
        }
      }
    }

    if (!artist || artist === 'Unknown' || artist === 'undefined') {
      const lastDash = query.lastIndexOf(' - ')
      if (lastDash > 0) {
        title = query.substring(0, lastDash).trim()
        artist = query.substring(lastDash + 3).trim()
      }
    }

    if (!title || title === 'undefined') title = 'Unknown'
    if (!artist || artist === 'undefined') artist = 'Unknown'

    const id = await axios.post(`${SPOTSAVER_BASE}/api/get-id/`, { title, artist }, { headers })
    const videoId = id.data?.videoId
    if (!videoId) throw new Error('Gagal dapat ID')

    const fullTitle = `${title} - ${artist}`
    const dl = await axios.post(`${SPOTSAVER_BASE}/api/download/`, {
      videoId,
      candidateIds: [],
      format: 'mp3',
      title: fullTitle
    }, { headers })

    const url = dl.data?.downloadUrl
    if (!url) throw new Error('Gagal dapat URL')

    return {
      metadata: {
        name: title,
        artist: artist,
        album: null,
        duration: null
      },
      mp3: url,
      cover: null
    }
  }

  // ==================== SERVIDOR 3: SPOTSAVER (by URL) ====================
  async function downloadSpotifyServer3(url) {
    const headers = {
      'Content-Type': 'application/json',
      Referer: `${SPOTSAVER_BASE}/`,
      Origin: SPOTSAVER_BASE,
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36'
    }

    const fetchJSON = async (u, options = {}) => {
      const res = await axios({ url: u, ...options, headers: { ...headers, ...(options.headers || {}) }, validateStatus: () => true })
      return { ok: res.status >= 200 && res.status < 300, status: res.status, data: res.data }
    }

    const info = await fetchJSON(`${SPOTSAVER_BASE}/api/spotify/?url=${encodeURIComponent(url)}`, {
      method: 'GET',
      headers: {
        'User-Agent': headers['User-Agent'],
        Referer: `${SPOTSAVER_BASE}/`,
        Accept: 'application/json, text/plain, */*'
      }
    })

    if (!info.ok) throw new Error(`Gagal ambil info (HTTP ${info.status})`)

    const track = Array.isArray(info.data?.items) ? info.data.items[0] : null
    if (!track) throw new Error('Track tidak ditemukan')

    const title = track.title || 'Unknown'
    const artist = track.artist || 'Unknown'
    const album = track.album || null
    const thumbnail = track.thumbnail || null
    const duration = track.duration || 0

    const idRes = await fetchJSON(`${SPOTSAVER_BASE}/api/get-id/`, {
      method: 'POST',
      body: JSON.stringify({ title, artist })
    })

    if (!idRes.ok || !idRes.data?.videoId) throw new Error('Gagal mendapatkan videoId')
    const videoId = idRes.data.videoId

    const dl = await fetchJSON(`${SPOTSAVER_BASE}/api/download/`, {
      method: 'POST',
      body: JSON.stringify({
        videoId,
        candidateIds: [],
        format: 'mp3',
        title: `${title} - ${artist}`,
        licenseKey: null
      })
    })

    if (!dl.ok || !dl.data?.url) throw new Error('Gagal mendapatkan URL download')

    return {
      metadata: {
        name: title,
        artist: artist,
        album: album,
        duration: duration
      },
      mp3: dl.data.url,
      cover: thumbnail
    }
  }

  // ==================== FORMAT ARTISTS ====================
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

  // ==================== ENDPOINT ÚNICO ====================
  app.get('/api/play/spotify', async (req, res) => {
    try {
      const { q, url, lyrics } = req.query

      if (!q && !url) {
        return res.json({ status: false, message: '🍡 Falta el parametro ?q= o ?url=' })
      }

      const cacheKey = url || q
      const cached = getCache(cacheKey)

      // Solo usar caché si no piden lyrics (o si ya las tiene guardadas)
      if (cached && (lyrics !== 'true' || cached.lyrics)) {
        return res.json({ status: true, cached: true, result: cached })
      }

      let trackUrl = url
      let trackInfo = null

      if (!trackUrl) {
        const results = await searchSpotify(q, 1)
        trackInfo = results[0]
        trackUrl = trackInfo.url
      }

      // ============ INTENTO SERVIDOR 1 ============
      let metadata, mp3, cover, serverUsed = 1
      try {
        const r = await downloadSpotifyServer1(trackUrl)
        metadata = r.metadata; mp3 = r.mp3; cover = r.cover
      } catch (e1) {
        console.log(`⚠️ Servidor 1 falló: ${e1.message}, intentando Servidor 2...`)
        serverUsed = 2
        try {
          const r = await downloadSpotifyServer2(q || `${trackInfo?.title || ''} - ${formatArtists(trackInfo?.artists || trackInfo?.artist)}`)
          metadata = r.metadata; mp3 = r.mp3; cover = r.cover
        } catch (e2) {
          console.log(`⚠️ Servidor 2 falló: ${e2.message}, intentando Servidor 3...`)
          serverUsed = 3
          const r = await downloadSpotifyServer3(trackUrl)
          metadata = r.metadata; mp3 = r.mp3; cover = r.cover
        }
      }

      // ============ SUBIR ARCHIVOS ============
      const baseUrl = `${req.protocol}://${req.get('host')}`

      const [uploadAudio, uploadCover] = await Promise.all([
        axios.get(`${baseUrl}/files/spotify`, { params: { url: mp3 }, headers: HEADERS }),
        axios.get(`${baseUrl}/api/files`, {
          params: { url: cover || metadata.cover || trackInfo?.thumbnail },
          headers: HEADERS
        }).catch(() => ({ data: { data: {} } }))
      ])

      // ============ FIX ARTISTAS ============
      const finalArtist = (trackInfo?.artists && trackInfo.artists.length)
        ? formatArtists(trackInfo.artists)
        : formatArtists(metadata.artist || trackInfo?.artist || 'Desconocido')

      // ============ RESULT ============
      const result = {
        title: trackInfo?.title || metadata.name || null,
        artist: finalArtist,
        album: metadata.album || trackInfo?.album || null,
        duration: metadata.duration || trackInfo?.duration || null,
        publish: trackInfo?.publish || null,
        image: uploadCover.data?.data?.dl || cover || metadata.cover || trackInfo?.thumbnail || null,
        link: trackUrl,
        download: uploadAudio.data?.data?.dl || mp3,
        size: uploadAudio.data?.data?.size_mb || uploadAudio.data?.data?.size || null,
        server: serverUsed
      }

      // ============ LYRICS (opcional) ============
      if (lyrics === 'true') {
        try {
          const lyr = await getLyricsByUrl(trackUrl)
          result.lyrics = {
            plain: lyr.plainLyrics || null,
            synced: lyr.syncedLyrics || null,
            instrumental: lyr.instrumental || false,
            hasWordSync: lyr.hasWordSync || false
          }
        } catch (lyErr) {
          result.lyrics = null
        }
      }

      setCache(cacheKey, result)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}