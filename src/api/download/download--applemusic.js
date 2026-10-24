/*
 * Apple Music Downloader (aaplmusicdownloader.com)
 * Base  : https://aaplmusicdownloader.com
 * Route : GET /download/applemusic2
 *
 * Skrep original by: JH a.k.a Dhika - Fiony Bot
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE_URL = 'https://aaplmusicdownloader.com'

  const client = axios.create({
    timeout: 45000,
    validateStatus: () => true,
    transformResponse: [v => v],
    maxRedirects: 5
  })

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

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

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms))
  }

  // ═══════════════════════════════════════════
  //  HELPER: headers base
  // ═══════════════════════════════════════════
  function makeHeaders(cookie) {
    const h = {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'Origin': BASE_URL,
      'Referer': BASE_URL + '/',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'X-Requested-With': 'XMLHttpRequest',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
    }
    if (cookie) h['Cookie'] = cookie
    return h
  }

  // ═══════════════════════════════════════════
  //  FLUJO PRINCIPAL
  // ═══════════════════════════════════════════
  async function aaplDownload(url) {
    // 1. Obtener cookies
    const home = await client.get(BASE_URL + '/', {
      headers: { ...makeHeaders(), 'Accept': 'text/html,*/*' }
    })

    const rawCookies = home.headers['set-cookie'] || []
    const cookieStr = rawCookies.map(c => String(c).split(';')[0]).join('; ')
    const cookie = cookieStr ? `${cookieStr}; quality=320; rank=1; dcount=1` : 'quality=320; rank=1; dcount=1'

    // 2. Obtener metadata de la canción
    const req1 = await client.get(
      `${BASE_URL}/api/song_url.php?url=${encodeURIComponent(url)}`,
      { headers: makeHeaders(cookie) }
    )

    let meta = safeJson(req1.data) || {}

    let track_name = meta.name || ''
    let artist = meta.artist || ''
    const album = meta.albumname || ''
    const thumb = meta.thumb || ''
    const token = meta.token || 'none'

    if (!track_name) throw new Error('No se encontró info de la canción')

    track_name = String(track_name).replace(/&amp;/g, '&').replace(/['"]/g, '')
    artist = String(artist).replace(/&amp;/g, '&').replace(/['"]/g, '')

    // 3. Convertir con motor principal (swd.php)
    const swdBody = new URLSearchParams({
      song_name: track_name,
      artist_name: artist,
      url,
      token,
      zip_download: 'false',
      quality: '320'
    }).toString()

    const req2 = await client.post(`${BASE_URL}/api/composer/swd.php`, swdBody, {
      headers: makeHeaders(cookie)
    })

    let dlink = req2.data?.dlink

    // 4. Fallback: ytsearch → rapidmp3 → convertRapidAPI
    if (!dlink || String(dlink).trim() === '') {
      const ytReq = await client.get(
        `${BASE_URL}/api/composer/ytsearch/mytsearch.php?name=${encodeURIComponent(track_name)}&artist=${encodeURIComponent(artist)}&album=${encodeURIComponent(album)}&link=${encodeURIComponent(url)}`,
        { headers: makeHeaders(cookie) }
      )

      const vid = ytReq.data?.videoid

      if (vid) {
        let topLink = null

        for (let i = 0; i < 4; i++) {
          const rapReq = await client.get(
            `${BASE_URL}/api/rapidmp3.php?q=${vid}&url=${encodeURIComponent(url)}&name=${encodeURIComponent(track_name)}&artist=${encodeURIComponent(artist)}&album=${encodeURIComponent(album)}`,
            { headers: makeHeaders(cookie) }
          )

          if (rapReq.data?.status === 'ok') {
            topLink = rapReq.data?.link
            break
          } else if (rapReq.data?.status === 'processing') {
            await sleep(3000)
          } else {
            break
          }
        }

        if (topLink) {
          const convReq = await client.post(
            `${BASE_URL}/api/convertRapidAPI.php`,
            `url=${encodeURIComponent(topLink)}`,
            { headers: makeHeaders(cookie) }
          )
          dlink = convReq.data?.dlink
        }
      }
    }

    if (!dlink || String(dlink).trim() === '') {
      throw new Error('El motor principal y el servidor de respaldo fallaron')
    }

    // 5. Guardar ID3 + obtener nombre del archivo convertido a MP3
    await sleep(4000)

    const id3Body = new URLSearchParams({
      url: dlink,
      name: track_name,
      artist,
      album,
      thumb
    }).toString()

    const req3 = await client.post(`${BASE_URL}/api/composer/ffmpeg/saveid3.php`, id3Body, {
      headers: makeHeaders(cookie)
    })

    const filename = String(req3.data).trim()
    let dl_mp3 = ''

    if (filename && !filename.includes('<')) {
      dl_mp3 = `${BASE_URL}/api/composer/ffmpeg/saved/${encodeURIComponent(filename)}`
    } else {
      dl_mp3 = null
    }

    return {
      title: track_name,
      artist,
      album,
      thumb,
      dl_m4a_original: dlink,
      dl_mp3_converted: dl_mp3
    }
  }

  // ============================
  //  GET /download/applemusic2
  // ============================
  app.get('/download/applemusic', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/music\.apple\.com/i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL de Apple Music inválida'
        })
      }

      // ─── Cache ───
      const cached = getCache(url)
      if (cached) {
        return res.json({
          status: true,
          data: cached
        })
      }

      const started = Date.now()
      const data = await aaplDownload(url)

      setCache(url, data)

      res.json({
        status: true,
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