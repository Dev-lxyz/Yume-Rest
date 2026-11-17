/*
 * Mever Multi-Platform Downloader
 * Base  : https://mever.zeabur.app/api
 * Route : GET /download/mever
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://mever.zeabur.app/api/'
  const HEADERS = {
    'X-Package-Name': 'com.dapascript.mever',
    'User-Agent': 'okhttp/4.11.0'
  }

  const MAP = {
    tiktok: 'tiktok',
    youtube: 'youtube',
    facebook: 'fb',
    instagram: 'ig',
    pinterest: 'pin-v2',
    twitter: 'twitter',
    threads: 'threads',
    soundcloud: 'soundcloud',
    spotify: 'spotify',
    pixiv: 'pixiv',
    terabox: 'terabox',
    videy: 'videy',
    applemusic: 'applemusic',
    douyin: 'douyin'
  }

  const client = axios.create({
    timeout: 45000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: HEADERS
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function detectMode(url) {
    const u = String(url).toLowerCase()
    if (u.includes('tiktok.com')) return 'tiktok'
    if (u.includes('douyin.com')) return 'douyin'
    if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube'
    if (u.includes('facebook.com') || u.includes('fb.watch')) return 'facebook'
    if (u.includes('instagram.com')) return 'instagram'
    if (u.includes('pinterest.com') || u.includes('pin.it')) return 'pinterest'
    if (u.includes('twitter.com') || u.includes('x.com')) return 'twitter'
    if (u.includes('threads.net')) return 'threads'
    if (u.includes('soundcloud.com')) return 'soundcloud'
    if (u.includes('open.spotify.com')) return 'spotify'
    if (u.includes('pixiv.net')) return 'pixiv'
    if (u.includes('terabox.com')) return 'terabox'
    if (u.includes('videy.co')) return 'videy'
    if (u.includes('music.apple.com')) return 'applemusic'
    return null
  }

  function extractMediaUrl(data) {
    const candidates = [
      data?.url,
      data?.download_url,
      data?.downloadUrl,
      data?.video_url,
      data?.videoUrl,
      data?.audio_url,
      data?.audioUrl,
      data?.medias?.[0]?.url,
      data?.result?.[0]?.url,
      data?.data?.[0]?.url,
      data?.urls?.[0],
      ...(Array.isArray(data?.medias) ? data.medias.map(x => x?.url) : []),
      ...(Array.isArray(data?.results) ? data.results.map(x => x?.url) : [])
    ]
    return candidates.find(u => typeof u === 'string' && u.startsWith('http')) || null
  }

  function extractTitle(data) {
    return data?.title || data?.caption || data?.description || data?.name || 'Media'
  }

  async function run(mode, url, quality = '720p', type = 'video') {
    if (!MAP[mode]) throw new Error(`Modo no soportado: ${mode}`)

    const res = await client.get(`${BASE}${MAP[mode]}`, {
      params: { url, quality, type }
    })

    const json = safeJson(res.data)
    if (!json) throw new Error('Respuesta no JSON')
    if (json.error) throw new Error(json.message || json.error)

    return json?.data || json
  }

  // ============================
  //  GET /download/mever
  // ============================
  app.get('/download/aio/v3', async (req, res) => {
    try {
      const { url, quality = '720p', type = 'video' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL inválida'
        })
      }

      const mode = detectMode(url)
      if (!mode) {
        return res.json({
          status: false,
          message: '❀ Plataforma no soportada',
          supported: Object.keys(MAP)
        })
      }

      const started = Date.now()
      const data = await run(mode, url, quality, type)

      const mediaUrl = extractMediaUrl(data)
      const title = extractTitle(data)

      if (!mediaUrl) {
        return res.json({
          status: false,
          message: '❀ No se encontró link de descarga en la respuesta',
          platform: mode,
          raw: data
        })
      }

      const isAudio = ['soundcloud', 'spotify', 'applemusic'].includes(mode)
        || /\.(mp3|m4a)(\?|$)/i.test(mediaUrl)

      res.json({
        status: true,
        data: {
          platform: mode,
          title,
          type: isAudio ? 'audio' : 'video',
          quality,
          url: mediaUrl,
          raw: data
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