/*
 * MovieBox Scraper
 * Base  : https://officialmoviebox.com
 * API   : https://h5-api.aoneroom.com (h5) + https://api3.aoneroom.com (mobile)
 * Route : GET /moviebox
 *
 * Credit : Sakaxabell
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const https = require('https')
  const crypto = require('crypto')

  const H5 = 'https://h5-api.aoneroom.com/wefeed-h5api-bff'
  const MOBILE = 'https://api3.aoneroom.com'
  const HOST = 'officialmoviebox.com'
  const GATEWAY_B64 = '76iRl07s0xSN9jqmEWAt79EBJZulIQIsV64FZr2O'
  const GATEWAY_KEY = Buffer.from(GATEWAY_B64, 'base64')
  const UA_H5 = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  const UA_MOB = 'com.community.oneroom/50020126 (Linux; U; Android 14; en_US; Pixel 6; Build/UQ1A)'

  let guestJwt = null

  function md5hex(s) {
    return crypto.createHash('md5').update(s).digest('hex')
  }

  function clientToken() {
    const ts = String(Date.now())
    return ts + ',' + md5hex(ts.split('').reverse().join(''))
  }

  function clientInfo() {
    return JSON.stringify({
      package_name: 'com.community.oneroom',
      version_name: '4.0.02',
      version_code: 50020126,
      os: 'android',
      os_version: '14',
      device_id: '868203051234567',
      brand: 'Google',
      model: 'Pixel 6',
      system_language: 'en',
      net: 'wifi',
      region: 'IN',
      timezone: 'Asia/Kolkata',
      sp_code: '404'
    })
  }

  function trSignature(method, fullUrl, body) {
    const ts = Date.now()
    const u = new URL(fullUrl)
    const params = [...u.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    const qs = params.map(([k, v]) => k + '=' + v).join('&')
    const resource = u.pathname + (qs ? '?' + qs : '')
    const bodyStr = body || ''
    const bodyMd5 = bodyStr ? md5hex(bodyStr.slice(0, 0x19000)) : ''
    const canon = [
      method.toUpperCase(),
      'application/json',
      'application/json;charset=UTF-8',
      bodyStr ? String(bodyStr.length) : '',
      String(ts),
      bodyMd5,
      resource
    ].join('\n')
    const dig = crypto.createHmac('md5', GATEWAY_KEY).update(canon).digest('base64')
    return ts + '|2|' + dig
  }

  function httpGet(url, headers) {
    return new Promise((resolve, reject) => {
      const u = new URL(url)
      const req = https.request({
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'GET',
        headers,
        timeout: 25000
      }, res => {
        let data = ''
        res.setEncoding('utf8')
        res.on('data', c => data += c)
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }))
      })
      req.on('error', reject)
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
      req.end()
    })
  }

  async function mobileGet(path) {
    const url = MOBILE + path
    const headers = {
      'User-Agent': UA_MOB,
      'Accept': 'application/json',
      'Content-Type': 'application/json;charset=UTF-8',
      'X-M-Version': '4.0.02',
      'X-Client-Token': clientToken(),
      'X-Client-Info': clientInfo(),
      'X-Client-Status': '0',
      'x-tr-signature': trSignature('GET', url)
    }
    if (guestJwt) headers.Authorization = 'Bearer ' + guestJwt
    return httpGet(url, headers)
  }

  async function ensureGuest() {
    if (guestJwt) return guestJwt
    const r = await mobileGet('/wefeed-mobile-bff/tab-operating?page=1&tabId=0')
    const raw = r.headers['x-user'] || r.headers['X-User'] || ''
    try {
      guestJwt = JSON.parse(raw).token
    } catch {
      guestJwt = raw.startsWith('ey') ? raw : null
    }
    if (!guestJwt) throw new Error('guest bootstrap failed')
    return guestJwt
  }

  function h5Get(path) {
    const url = path.startsWith('http') ? path : H5 + path
    return httpGet(url, {
      'User-Agent': UA_H5,
      'Accept': 'application/json',
      'Referer': 'https://' + HOST + '/',
      'Origin': 'https://' + HOST
    }).then(r => {
      try { return JSON.parse(r.body) } catch { throw new Error('bad json') }
    })
  }

  function decodeSignCookie(sc) {
    if (!sc) return null
    const m = String(sc).match(/urlprefix=([^:]+)/)
    if (!m) return null
    try {
      const prefix = Buffer.from(m[1], 'base64').toString('utf8')
      return {
        prefix,
        mpd: prefix.replace(/\/?$/, '/') + 'index.mpd',
        m3u8: prefix.replace(/\/?$/, '/') + 'index.m3u8'
      }
    } catch { return null }
  }

  // ============ HOME ============
  async function home() {
    const j = await h5Get('/home?host=' + HOST)
    if (j.code !== 0) throw new Error(j.message || 'api error')

    const ops = (j.data && j.data.operatingList) || []
    const out = { platforms: (j.data && j.data.platformList) || [], sections: [] }

    for (const sec of ops) {
      const items = []
      if (sec.banner && sec.banner.items) {
        for (const b of sec.banner.items) {
          const s = b.subject || {}
          items.push({
            subjectId: s.subjectId || b.subjectId,
            title: s.title || b.title,
            type: s.subjectType,
            cover: (s.cover && s.cover.url) || (b.image && b.image.url),
            imdb: s.imdbRatingValue,
            genre: s.genre,
            releaseDate: s.releaseDate
          })
        }
      }
      if (sec.subjects) {
        for (const s of sec.subjects) {
          items.push({
            subjectId: s.subjectId,
            title: s.title,
            type: s.subjectType,
            cover: s.cover && s.cover.url,
            imdb: s.imdbRatingValue,
            genre: s.genre,
            releaseDate: s.releaseDate
          })
        }
      }
      out.sections.push({ type: sec.type, title: sec.title, position: sec.position, items })
    }

    return out
  }

  // ============ TRENDING ============
  async function trending(page) {
    const j = await h5Get('/subject/trending?page=' + (page || 0) + '&perPage=18')
    if (j.code !== 0) throw new Error(j.message || 'api error')

    return ((j.data && j.data.subjectList) || []).map(s => ({
      subjectId: s.subjectId,
      title: s.title,
      type: s.subjectType,
      cover: s.cover && s.cover.url,
      imdb: s.imdbRatingValue,
      genre: s.genre,
      releaseDate: s.releaseDate,
      country: s.countryName,
      hasResource: s.hasResource
    }))
  }

  // ============ DETAIL ============
  async function detail(id) {
    const j = await h5Get('/detail?subjectId=' + id)
    if (j.code !== 0) throw new Error(j.message || 'api error')

    const s = (j.data && j.data.subject) || {}

    return {
      subjectId: s.subjectId,
      title: s.title,
      type: s.subjectType,
      description: s.description,
      releaseDate: s.releaseDate,
      duration: s.duration,
      genre: s.genre,
      cover: s.cover && s.cover.url,
      country: s.countryName,
      imdb: s.imdbRatingValue,
      subtitles: s.subtitles,
      hasResource: s.hasResource,
      trailer: s.trailer && s.trailer.videoAddress && s.trailer.videoAddress.url
    }
  }

  // ============ PLAY ============
  async function play(id, se, ep) {
    se = se === undefined ? 0 : +se
    ep = ep === undefined ? 0 : +ep

    await ensureGuest()

    const path = '/wefeed-mobile-bff/subject-api/play-info?subjectId=' + id + '&se=' + se + '&ep=' + ep
    const r = await mobileGet(path)

    let j
    try { j = JSON.parse(r.body) } catch { throw new Error('play bad json: ' + r.body.slice(0, 100)) }
    if (j.code !== 0) throw new Error(j.message || 'play error ' + r.status)

    const d = j.data || {}
    const streams = []

    for (const s of (d.streams || [])) {
      const decoded = decodeSignCookie(s.signCookie)
      streams.push({
        format: s.format,
        id: s.id,
        resolutions: s.resolutions,
        size: s.size,
        duration: s.duration,
        codec: s.codecName,
        trapUrl: s.url,
        signCookie: s.signCookie,
        dash: decoded && decoded.mpd,
        hls: decoded && decoded.m3u8,
        prefix: decoded && decoded.prefix,
        cookieHeader: s.signCookie ? 'Edge-Cache-Cookie=' + String(s.signCookie).replace(/^Edge-Cache-Cookie=/, '') : null
      })
    }

    return {
      subjectId: id,
      se,
      ep,
      title: d.title,
      streams,
      playUrl: streams[0] && streams[0].dash,
      playHls: streams[0] && streams[0].hls,
      note: streams.length
        ? 'Usa dash/hls + Cookie header del cookieHeader. trapUrl es dummy.'
        : 'no streams'
    }
  }

  // ============ DOWNLOAD (extra) ============
  async function download(id, se, ep, quality) {
    const info = await play(id, se, ep)
    if (!info.streams.length) throw new Error('No hay streams disponibles')

    // Elegir stream: por calidad específica o el mejor
    let stream = null
    if (quality) {
      stream = info.streams.find(s => String(s.resolutions) === String(quality))
    }
    if (!stream) {
      // Preferir HLS (más compatible) y con mayor calidad
      stream = info.streams
        .filter(s => s.hls || s.dash)
        .sort((a, b) => {
          const aRes = parseInt(a.resolutions) || 0
          const bRes = parseInt(b.resolutions) || 0
          return bRes - aRes
        })[0]
    }

    if (!stream) throw new Error('No hay stream compatible para descargar')

    return {
      subjectId: id,
      se: info.se,
      ep: info.ep,
      title: info.title,
      quality: stream.resolutions,
      format: stream.format,
      size: stream.size,
      duration: stream.duration,
      codec: stream.codec,
      streamUrl: stream.hls || stream.dash,
      streamType: stream.hls ? 'hls' : 'dash',
      headers: {
        'User-Agent': UA_H5,
        'Cookie': stream.cookieHeader,
        'Referer': 'https://' + HOST + '/'
      },
      note: 'Usa ffmpeg o yt-dlp con el Cookie header para descargar. Ej: ffmpeg -headers "Cookie: xxx" -i URL -c copy out.mp4',
      allStreams: info.streams.map(s => ({
        id: s.id,
        quality: s.resolutions,
        format: s.format,
        size: s.size,
        hls: s.hls,
        dash: s.dash
      }))
    }
  }

  // ============================
  //  GET /moviebox
  // ============================
  app.get('/moviebox', async (req, res) => {
    try {
      const { action, id, page, se, ep, quality } = req.query

      if (!action) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?action=home|trending|detail|play|download',
          actions: {
            home: '?action=home',
            trending: '?action=trending&page=0',
            detail: '?action=detail&id=SUBJECT_ID',
            play: '?action=play&id=SUBJECT_ID&se=0&ep=0',
            download: '?action=download&id=SUBJECT_ID&se=0&ep=0&quality=1080'
          }
        })
      }

      const started = Date.now()
      let data

      switch (action) {
        case 'home':
          data = await home()
          break

        case 'trending':
          data = await trending(page || 0)
          break

        case 'detail':
          if (!id) return res.json({ status: false, message: '❀ Falta parametro ?id=' })
          data = await detail(id)
          break

        case 'play':
          if (!id) return res.json({ status: false, message: '❀ Falta parametro ?id=' })
          data = await play(id, se, ep)
          break

        case 'download':
          if (!id) return res.json({ status: false, message: '❀ Falta parametro ?id=' })
          data = await download(id, se, ep, quality)
          break

        default:
          return res.json({
            status: false,
            message: `❀ action "${action}" inválido. Usa: home, trending, detail, play, download`
          })
      }

      res.json({
        status: true,
        action,
        data,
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