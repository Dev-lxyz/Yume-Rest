/*const axios = require('axios')
const crypto = require('crypto')
module.exports = function (app) {
  const SECRET_KEY = Buffer.from(
    'C5D58EF67A7584E4A29F6C35BBC4EB12',
    'hex'
  )

  const cache = new Map()
  const CACHE_TTL = 1000 * 60 * 1

  function decrypt(enc) {
    const b = Buffer.from(
      enc.replace(/\s/g, ''),
      'base64'
    )

    const iv = b.subarray(0, 16)
    const data = b.subarray(16)

    const d = crypto.createDecipheriv(
      'aes-128-cbc',
      SECRET_KEY,
      iv
    )

    return JSON.parse(
      Buffer.concat([
        d.update(data),
        d.final()
      ]).toString()
    )
  }

  async function getCDN() {

    const key = 'cdn'

    if (cache.has(key)) {
      const c = cache.get(key)

      if (Date.now() < c.expire) {
        return c.data
      }

      cache.delete(key)
    }

    const { data } = await axios.get(
      'https://media.savetube.vip/api/random-cdn',
      {
        headers: {
          origin: 'https://save-tube.com',
          referer: 'https://save-tube.com/',
          'user-agent': 'Mozilla/5.0'
        }
      }
    )

    cache.set(key, {
      data: data.cdn,
      expire: Date.now() + 300000
    })

    return data.cdn
  }

  async function saveTube(url, type, quality) {

    const cacheKey =
      `${url}|${type}|${quality}`

    if (cache.has(cacheKey)) {

      const c = cache.get(cacheKey)

      if (Date.now() < c.expire) {
        return c.data
      }

      cache.delete(cacheKey)
    }

    const cdn = await getCDN()

    const { data: info } = await axios.post(
      `https://${cdn}/v2/info`,
      { url },
      {
        headers: {
          'content-type': 'application/json',
          origin: 'https://save-tube.com',
          referer: 'https://save-tube.com/',
          'user-agent': 'Mozilla/5.0'
        }
      }
    )

    if (!info.status) {
      throw new Error(
        'No se pudo obtener información'
      )
    }

    const meta = decrypt(info.data)

    const downloadType =
      type === 'audio'
        ? 'audio'
        : 'video'

    const { data: dl } = await axios.post(
      `https://${cdn}/download`,
      {
        id: meta.id,
        key: meta.key,
        downloadType,
        quality: String(quality)
      },
      {
        headers: {
          'content-type': 'application/json',
          origin: 'https://save-tube.com',
          referer: 'https://save-tube.com/',
          'user-agent': 'Mozilla/5.0'
        }
      }
    )

    const result = {
      title: meta.title,
      duration: meta.duration,
      thumbnail: meta.thumbnail,
      type,
      quality,
      dl:
        dl?.data?.downloadUrl || null
    }

    cache.set(cacheKey, {
      data: result,
      expire: Date.now() + CACHE_TTL
    })

    return result
  }

  app.get('/dl/savetube', async (req, res) => {
    try {
      const {
        url,
        type,
        quality
      } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: 'Falta parametro ?url='
        })
      }

      const q =
        quality ||
        (
          type === 'audio'
            ? '128'
            : '720'
        )

      const data = await saveTube(
        url,
        type.toLowerCase(),
        q
      )

      res.json({
        status: true,
        data
      })

    } catch (err) {

      res.json({
        status: false,
        message:
          err.response?.data ||
          err.message
      })

    }

  })

}*/

/**
 * SaveTube (vía ytshortdown.com / save-tube.com) — MP3 / MP4
 * Route: GET /dl/savetube?url=...&format=mp3|144|240|360|480|720|1080
 *        GET /dl/savetube/debug?url=...
 *
 * Mismo backend que ytshortdown.com:
 *   1. GET  media.savetube.vip/api/random-cdn            → { cdn }
 *   2. POST https://{cdn}/v2/info?v=3.6  { url }         → { data: <AES-128-CBC base64> }
 *   3. POST https://{cdn}/download  { downloadType, quality, key }
 *
 * Incluye:
 *  - Descifrado AES de la respuesta con la SECRET_KEY real
 *  - Fallback a múltiples CDNs + variantes de endpoint (/?v=3.6, /info, sin versión)
 *  - Rotación de User-Agent y Referer
 *  - Proxy opcional: variable SAVETUBE_PROXY
 *  - Endpoint /debug con cada intento detallado
 */
const crypto = require('node:crypto')
const axios = require('axios')

module.exports = function (app) {
  const SECRET_KEY = 'C5D58EF67A7584E4A29F6C35BBC4EB12'
  const PROXY = process.env.SAVETUBE_PROXY || null
  const TIMEOUT = 12000

  const UAS = [
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
  ]

  const REFERERS = ['https://ytshortdown.com/', 'https://save-tube.com/', 'https://yt.savetube.me/']

  const FALLBACK_CDNS = [
    'cdn300.savetube.vip', 'cdn302.savetube.vip', 'cdn303.savetube.vip',
    'cdn305.savetube.vip', 'cdn308.savetube.vip', 'cdn309.savetube.vip',
    'cdn312.savetube.vip', 'cdn315.savetube.vip', 'cdn320.savetube.vip', 'cdn324.savetube.vip'
  ]

  function ax(cfg) {
    const c = { timeout: TIMEOUT, validateStatus: () => true, ...cfg }
    if (PROXY) try { c.proxy = new URL(PROXY) } catch {}
    return axios(c)
  }

  function extractId(input) {
    if (!input) return null
    const s = String(input).trim()
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s
    const m = s.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/)
    return m ? m[1] : null
  }

  function decrypt(b64) {
    const buf = Buffer.from(b64, 'base64')
    const iv = buf.subarray(0, 16)
    const content = buf.subarray(16)
    const key = Buffer.from(SECRET_KEY, 'hex')
    const d = crypto.createDecipheriv('aes-128-cbc', key, iv)
    return JSON.parse(Buffer.concat([d.update(content), d.final()]).toString())
  }

  async function getCdns(manual = null) {
    if (manual) return [manual]
    const set = new Set()
    try {
      const r = await ax({
        method: 'GET',
        url: 'https://media.savetube.vip/api/random-cdn',
        headers: { 'user-agent': UAS[0] }
      })
      if (r.data?.cdn) set.add(r.data.cdn)
    } catch {}
    for (const c of FALLBACK_CDNS) set.add(c)
    return [...set]
  }

  async function tryInfo(cdn, videoId) {
    const endpoints = ['/v2/info?v=3.6', '/v2/info', '/info']
    const videoUrls = [
      `https://www.youtube.com/watch?v=${videoId}`,
      `https://youtu.be/${videoId}`
    ]
    const attempts = []

    for (const ep of endpoints) {
      for (const videoUrl of videoUrls) {
        for (const ua of UAS.slice(0, 2)) {
          for (const referer of REFERERS.slice(0, 2)) {
            try {
              const r = await ax({
                method: 'POST',
                url: `https://${cdn}${ep}`,
                headers: {
                  'user-agent': ua,
                  'content-type': 'application/json',
                  referer,
                  origin: referer.replace(/\/$/, '')
                },
                data: { url: videoUrl }
              })

              const hasData = r.status === 200 && typeof r.data?.data === 'string'
              const preview = JSON.stringify(r.data).slice(0, 100)

              if (hasData) {
                try {
                  const info = decrypt(r.data.data)
                  if (info.key) {
                    return {
                      ok: true,
                      info,
                      attempt: { cdn, endpoint: ep, ua, referer }
                    }
                  }
                  attempts.push({ cdn, endpoint: ep, note: 'decrypt ok sin key', preview: JSON.stringify(info).slice(0, 150) })
                } catch (e) {
                  attempts.push({ cdn, endpoint: ep, note: 'decrypt fail', error: e.message })
                }
              } else {
                attempts.push({ cdn, endpoint: ep, ua: ua.slice(0, 25), referer, status: r.status, preview })
              }
            } catch (e) {
              attempts.push({ cdn, endpoint: ep, error: e.message })
            }
          }
        }
      }
    }
    return { ok: false, attempts }
  }

  async function fetchInfo(videoId, manualCdn = null) {
    const cdns = await getCdns(manualCdn)
    const allAttempts = []

    for (const cdn of cdns) {
      const r = await tryInfo(cdn, videoId)
      if (r.ok) {
        return { cdn: r.attempt.cdn, endpoint: r.attempt.endpoint, ua: r.attempt.ua, referer: r.attempt.referer, info: r.info }
      }
      allAttempts.push(...r.attempts)
    }

    const err = new Error(`SaveTube rechazó ${videoId} en ${allAttempts.length} combinaciones`)
    err.videoId = videoId
    err.attempts = allAttempts.slice(0, 30)
    throw err
  }

  async function fetchDownload(cdn, { type, quality, key, ua, referer }) {
    const r = await ax({
      method: 'POST',
      url: `https://${cdn}/download`,
      headers: {
        'user-agent': ua || UAS[0],
        'content-type': 'application/json',
        referer: referer || 'https://ytshortdown.com/'
      },
      data: { downloadType: type, quality, key }
    })
    if (!r.data?.data?.downloadUrl) {
      throw new Error(`Download falló: ${JSON.stringify(r.data).slice(0, 300)}`)
    }
    return r.data.data.downloadUrl
  }

  function pickAudioQuality(info) {
    const arr = info.audio_formats || []
    if (!arr.length) return '128'
    const m = arr.find(f => String(f.quality) === '128' || f.quality == 128)
    return String(m?.quality || arr[0].quality || 128)
  }

  function pickVideoQuality(info, fmt) {
    const target = fmt === '4k' ? 1080 : (Number(fmt) || 720)
    const arr = info.video_formats || []
    const nums = arr.map(f => Number(f.quality)).filter(n => !isNaN(n)).sort((a, b) => b - a)
    return String(nums.find(n => n <= target) || nums[0] || target)
  }

  // ============================================================
  // ⬇️ GET /dl/savetube?url=...&format=mp3|720|1080
  //    Extra: ?cdn=cdn300.savetube.vip  para forzar un CDN
  // ============================================================
  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, format = 'mp3', cdn: manualCdn } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const videoId = extractId(url)
      if (!videoId) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const result = await fetchInfo(videoId, manualCdn)
      const { cdn, info } = result

      const fmt = String(format).toLowerCase().replace('p', '')
      const isAudio = ['mp3', 'audio', '128'].includes(fmt)
      const type = isAudio ? 'audio' : 'video'
      const quality = isAudio ? pickAudioQuality(info) : pickVideoQuality(info, fmt)

      const dl = await fetchDownload(cdn, {
        type, quality, key: info.key, ua: result.ua, referer: result.referer
      })

      return res.json({
        status: true,
        data: {
          title: info.title || null,
          thumbnail: info.thumbnail || null,
          duration: info.duration || null,
          quality,
          type,
          format: isAudio ? 'mp3' : `mp4 ${quality}p`,
          dl,
          _debug: { cdn, endpoint: result.endpoint }
        }
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
        videoId: err.videoId || null,
        attempts: err.attempts || null
      })
    }
  })

  // ============================================================
  // 🩺 Debug: prueba todas las combinaciones y devuelve detalle
  // ============================================================
  app.get('/dl/savetube/debug', async (req, res) => {
    try {
      const { url, cdn: manualCdn } = req.query
      const videoId = extractId(url || '')
      if (!videoId) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const r = await fetchInfo(videoId, manualCdn)
      return res.json({
        status: true,
        data: {
          worked: {
            cdn: r.cdn,
            endpoint: r.endpoint,
            ua: r.ua.slice(0, 40),
            referer: r.referer
          },
          info_keys: Object.keys(r.info),
          has_key: !!r.info.key,
          audio_formats: (r.info.audio_formats || []).map(f => f.quality),
          video_formats: (r.info.video_formats || []).map(f => f.quality)
        }
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
        videoId: err.videoId,
        attempts: err.attempts
      })
    }
  })
}