/*
 * YouTube MP3 Downloader (multi-fallback)
 * Route : GET /download/ytmp3
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const YT_REGEX = /(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*'
    }
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function toMB(b) {
    if (!b || isNaN(b)) return null
    return +(Number(b) / 1024 / 1024).toFixed(2)
  }

  // ═══════════════════════════════════════════
  //  Fuente 1: convert1s (ssvid.cc)
  // ═══════════════════════════════════════════
  async function convert1s(ytUrl) {
    const H = {
      'accept': 'application/json',
      'content-type': 'application/json',
      'origin': 'https://ssvid.cc',
      'referer': 'https://ssvid.cc/',
      'user-agent': UA
    }

    const initRes = await client.post('https://hub.convert1s.com/api/download', {
      url: ytUrl,
      audio: { bitrate: '128k' },
      output: { type: 'audio', format: 'mp3' }
    }, { headers: H })

    const init = safeJson(initRes.data)
    if (!init?.statusUrl) throw new Error('convert1s: no statusUrl')

    for (let i = 0; i < 20; i++) {
      const sRes = await client.get(init.statusUrl, { headers: H })
      const s = safeJson(sRes.data)
      if (s?.status === 'completed' && s.downloadUrl) {
        return {
          title: s.title || init.title,
          duration: s.duration || init.duration,
          quality: '128k',
          size: s.size || null,
          sizeMB: toMB(s.size),
          thumbnail: s.thumbnail || null,
          downloadUrl: s.downloadUrl,
          source: 'convert1s'
        }
      }
      if (s?.status === 'error' || s?.status === 'failed') throw new Error('convert1s: failed')
      await new Promise(r => setTimeout(r, 1500))
    }
    throw new Error('convert1s: timeout')
  }

  // ═══════════════════════════════════════════
  //  Fuente 2: savetube.vip
  // ═══════════════════════════════════════════
  async function saveTube(ytUrl) {
    const crypto = require('crypto')
    const SECRET = Buffer.from('C5D58EF67A7584E4A29F6C35BBC4EB12', 'hex')

    const cdnRes = await client.get('https://media.savetube.vip/api/random-cdn')
    const cdn = safeJson(cdnRes.data)?.cdn
    if (!cdn) throw new Error('savetube: no cdn')

    const infoRes = await client.post(`https://${cdn}/v2/info`, { url: ytUrl }, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        'Origin': 'https://yt.savetube.me',
        'Referer': 'https://yt.savetube.me/'
      }
    })
    const info = safeJson(infoRes.data)
    if (!info?.data) throw new Error('savetube: no data')

    const enc = Buffer.from(info.data, 'base64')
    const iv = enc.subarray(0, 16)
    const ct = enc.subarray(16)
    const decipher = crypto.createDecipheriv('aes-128-cbc', SECRET, iv)
    let dec = decipher.update(ct, null, 'utf8')
    dec += decipher.final('utf8')
    const vData = JSON.parse(dec)

    const dlRes = await client.post(`https://${cdn}/download`, {
      id: vData.id || vData.videoId,
      downloadType: 'audio',
      quality: '128',
      key: vData.key
    }, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        'Origin': 'https://yt.savetube.me',
        'Referer': 'https://yt.savetube.me/'
      }
    })
    const dl = safeJson(dlRes.data)
    const url = dl?.data?.downloadUrl
    if (!url) throw new Error('savetube: no downloadUrl')

    return {
      title: vData.title || null,
      duration: vData.duration || null,
      quality: '128k',
      size: null,
      sizeMB: null,
      thumbnail: vData.thumbnail || null,
      downloadUrl: url,
      source: 'savetube'
    }
  }

  // ═══════════════════════════════════════════
  //  Fuente 3: y2mate (eta.etacloud.org)
  // ═══════════════════════════════════════════
  async function y2mate(ytUrl) {
    const API_KEY = 'c6a644f406b57d0dd83837c868a7482e'
    const HOST = 'https://eta.etacloud.org'
    const vid = YT_REGEX.exec(ytUrl)?.[1]
    if (!vid) throw new Error('y2mate: bad url')

    const H = {
      'User-Agent': UA,
      'Accept': 'application/json',
      'Origin': 'https://y2mate.gs',
      'Referer': 'https://y2mate.gs/'
    }

    const a = safeJson((await client.get(`${HOST}/api/v1/auth`, { params: { api_key: API_KEY, _: Date.now() }, headers: H })).data)
    if (!a?.key) throw new Error('y2mate: no key')

    const i = safeJson((await client.get(`${HOST}/api/v1/init`, { params: { _: Date.now() }, headers: { ...H, Authorization: `Bearer ${a.key}` } })).data)
    const convUrl = i?.convertURL
    if (!convUrl) throw new Error('y2mate: no convertURL')

    const base = convUrl.split('&v=')[0]
    let title = null
    const c = safeJson((await client.get(base, { params: { v: vid, f: 'mp3', _: Date.now() }, headers: H })).data)
    title = c?.title || null
    if (c?.downloadURL) {
      return { title, duration: null, quality: '128k', size: null, sizeMB: null, thumbnail: null, downloadUrl: c.downloadURL, source: 'y2mate' }
    }

    throw new Error('y2mate: no downloadURL')
  }

  // ═══════════════════════════════════════════
  //  Wrapper con fallback
  // ═══════════════════════════════════════════
  async function ytmp3(ytUrl) {
    const errors = []
    for (const fn of [convert1s, saveTube, y2mate]) {
      try {
        return await fn(ytUrl)
      } catch (e) {
        errors.push(`${fn.name}: ${e.message}`)
      }
    }
    throw new Error('Todos los servidores fallaron → ' + errors.join(' | '))
  }

  // ============================
  //  GET /download/ytmp3
  // ============================
  app.get('/download/yta', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }
      if (!YT_REGEX.test(url)) {
        return res.json({ status: false, message: '❀ URL de YouTube inválida' })
      }

      const started = Date.now()
      const result = await ytmp3(url)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}