/*
 * Apple Music Downloader (aaplmusicdownloader.com)
 * Route : GET /download/applemusic
 */

module.exports = function (app) {
  const axios = require('axios')
  const { CookieJar } = require('tough-cookie')
  const { wrapper } = require('axios-cookiejar-support')

  const BASE = 'https://aaplmusicdownloader.com'

  const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'

  const sessionCache = {
    timestamp: 0,
    jar: new CookieJar(),
    client: null
  }

  function getClient() {
    const now = Date.now()

    if (sessionCache.client && now - sessionCache.timestamp < 300000) {
      return sessionCache.client
    }

    sessionCache.jar = new CookieJar()

    sessionCache.client = wrapper(
      axios.create({
        baseURL: BASE,
        jar: sessionCache.jar,
        withCredentials: true,
        timeout: 20000,
        headers: {
          'user-agent': UA,
          accept: 'application/json, text/javascript, */*; q=0.01',
          referer: BASE + '/song.php'
        },
        validateStatus: () => true
      })
    )

    sessionCache.timestamp = now

    return sessionCache.client
  }

  async function warmup(client, debug) {
    try {
      const r = await client.get('/song.php')
      if (debug) console.log('[warmup] status:', r.status)
      return r.status
    } catch (e) {
      if (debug) console.log('[warmup] error:', e.message)
      return 0
    }
  }

  const QUALITIES = {
    m4a: {
      name: 'M4A 256kbps',
      format: 'm4a',
      bitrate: '256kbps'
    },
    mp3: {
      name: 'MP3 320kbps',
      format: 'mp3',
      bitrate: '320kbps'
    }
  }

  function extractAppleId(url) {
    const patterns = [
      /[?&]i=(\d+)/,
      /\/song\/(\d+)/,
      /\/album\/[^/]+\/(\d+)/,
      /(\d{9,})/
    ]
    for (const p of patterns) {
      const m = url.match(p)
      if (m) return m[1]
    }
    return null
  }

  async function getAppleMeta(url, debug) {
    try {
      const id = extractAppleId(url)
      if (!id) {
        if (debug) console.log('[meta] no id extracted from:', url)
        return null
      }

      const api = `https://itunes.apple.com/lookup?id=${id}`
      const { data } = await axios.get(api, { timeout: 10000 })

      const song = data.results?.[0]
      if (!song) {
        if (debug) console.log('[meta] no song in itunes lookup')
        return null
      }

      return {
        title: song.trackName,
        artist: song.artistName,
        album: song.collectionName,
        duration: Math.floor((song.trackTimeMillis || 0) / 1000),
        thumbnail: song.artworkUrl100?.replace('100x100', '600x600'),
        apple_id: String(song.trackId),
        explicit: song.trackExplicitness === 'explicit'
      }
    } catch (e) {
      if (debug) console.log('[meta] error:', e.message)
      return null
    }
  }

  async function convertApple(url, quality = 'm4a', debug = false) {
    const client = getClient()
    const warmupStatus = await warmup(client, debug)

    const payload = new URLSearchParams()
    payload.set('url', url)
    payload.set('song_name', '')
    payload.set('artist_name', '')
    payload.set('quality', quality)
    payload.set('token', 'none')
    payload.set('zip_download', 'false')

    let res
    try {
      res = await client.post(
        '/api/composer/swd.php',
        payload.toString(),
        {
          headers: {
            'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'x-requested-with': 'XMLHttpRequest',
            origin: BASE,
            referer: BASE + '/song.php'
          }
        }
      )
    } catch (e) {
      return {
        status: false,
        error: 'Request error: ' + e.message,
        debug: debug ? { stage: 'post', error: e.message } : undefined
      }
    }

    if (debug) {
      console.log('[swd] status:', res.status)
      console.log('[swd] content-type:', res.headers['content-type'])
      console.log('[swd] body preview:', typeof res.data === 'string' ? res.data.slice(0, 500) : JSON.stringify(res.data).slice(0, 500))
    }

    // Si devuelve HTML en vez de JSON
    let data = res.data
    if (typeof data === 'string') {
      const trimmed = data.trim()
      if (trimmed.startsWith('<')) {
        return {
          status: false,
          error: 'Server devolvió HTML (posible captcha/block)',
          debug: debug ? { raw: trimmed.slice(0, 500) } : undefined
        }
      }
      try { data = JSON.parse(trimmed) } catch {
        return {
          status: false,
          error: 'Respuesta no es JSON',
          debug: debug ? { raw: trimmed.slice(0, 500) } : undefined
        }
      }
    }

    if (!data?.dlink) {
      return {
        status: false,
        error: data?.message || 'No se pudo obtener descarga (dlink ausente)',
        debug: debug ? { response: data } : undefined
      }
    }

    const meta = await getAppleMeta(url, debug)

    const durationSec = meta?.duration || 0
    const min = Math.floor(durationSec / 60)
    const sec = durationSec % 60

    return {
      status: true,
      data: {
        title: meta?.title || 'Unknown',
        artist: meta?.artist || 'Unknown',
        album: meta?.album || null,
        duration: durationSec ? `${min}:${sec.toString().padStart(2, '0')}` : null,
        duration_seconds: durationSec,
        explicit: meta?.explicit || false,
        thumbnail: meta?.thumbnail || null,
        apple_id: meta?.apple_id || null,
        apple_url: url,
        dl_url: data.dlink,
        quality: {
          id: quality,
          ...QUALITIES[quality]
        }
      },
      debug: debug ? { warmup: warmupStatus, swd_status: res.status } : undefined
    }
  }

  // ============================
  //  GET /download/applemusic
  // ============================
  app.get('/download/applemusic', async (req, res) => {
    try {
      const { url, quality = 'm4a', debug } = req.query
      const isDebug = String(debug) === '1'

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const q = String(quality).toLowerCase()

      if (!QUALITIES[q]) {
        return res.json({
          status: false,
          message: `❀ quality "${quality}" inválida. Usa: ${Object.keys(QUALITIES).join(', ')}`,
          available: QUALITIES
        })
      }

      const started = Date.now()
      const result = await convertApple(url, q, isDebug)

      if (!result.status) {
        return res.json({
          status: false,
          message: result.error,
          debug: result.debug
        })
      }

      res.json({
        status: true,
        data: result.data,
        debug: result.debug,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.json({
        status: false,
        message: e.message
      })
    }
  })

  // ============================
  //  GET /download/applemusic/qualities
  // ============================
  app.get('/download/applemusic/qualities', (req, res) => {
    res.json({
      status: true,
      qualities: QUALITIES
    })
  })

}