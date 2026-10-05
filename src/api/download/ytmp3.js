/*
 * YTMP3 Scraper (yttmp3.com.co)
 * Base  : https://media.savetube.vip
 * Routes: GET /download/yttmp3
 *         GET /download/yttmp3/mp3
 *         GET /download/yttmp3/mp4
 *         GET /download/yttmp3/info
 *
 * Author : Vamz Spectre
 * Source : https://whatsapp.com/channel/0029Vb8n36OGE56uvRAq4y3y
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const crypto = require('crypto')
  const axios = require('axios')

  const AES_KEY = Buffer.from('C5D58EF67A7584E4A29F6C35BBC4EB12', 'hex')

  const DEFAULT_HEADERS = {
    'Content-Type': 'application/json',
    'Origin': 'https://yttmp3.com.co',
    'Referer': 'https://yttmp3.com.co/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: DEFAULT_HEADERS
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ─── 1. CDN random ───
  async function getRandomCdn() {
    try {
      const res = await client.get('https://media.savetube.vip/api/random-cdn', { timeout: 10000 })
      const data = safeJson(res.data)
      if (data && data.cdn) return data.cdn
      return 'cdn401.savetube.vip'
    } catch {
      return 'cdn401.savetube.vip'
    }
  }

  // ─── 2. Decrypt AES-128-CBC ───
  function decryptPayload(base64Data) {
    try {
      const rawBuffer = Buffer.from(base64Data.replace(/\s/g, ''), 'base64')
      if (rawBuffer.length < 16) throw new Error('Payload inválido: menos de 16 bytes')

      const iv = rawBuffer.subarray(0, 16)
      const ciphertext = rawBuffer.subarray(16)

      const decipher = crypto.createDecipheriv('aes-128-cbc', AES_KEY, iv)
      let decrypted = decipher.update(ciphertext)
      decrypted = Buffer.concat([decrypted, decipher.final()])

      return JSON.parse(decrypted.toString('utf8'))
    } catch (err) {
      throw new Error(`Error al desencriptar payload: ${err.message}`)
    }
  }

  // ─── 3. Info del video ───
  async function getVideoInfo(youtubeUrl, cdnHost = null) {
    if (!youtubeUrl || typeof youtubeUrl !== 'string') {
      throw new Error('YouTube URL requerido')
    }

    const cdn = cdnHost || (await getRandomCdn())

    const res = await client.post(
      `https://${cdn}/v2/info`,
      { url: youtubeUrl.trim() },
      { timeout: 20000 }
    )

    const body = safeJson(res.data)
    if (!body || body.status === false || !body.data) {
      throw new Error(body?.message || 'No se pudo obtener info del video')
    }

    const videoData = decryptPayload(body.data)
    return { cdn, data: videoData }
  }

  // ─── 4. Obtener URL de descarga ───
  async function getDownloadUrl({ key, titleSlug = '', quality = '128', type = 'audio', directUrl = null, cdnHost = null }) {
    const cdn = cdnHost || (await getRandomCdn())

    // Video con URL directa
    if (directUrl && type !== 'audio') {
      return {
        status: true,
        downloadUrl: `${directUrl}&title=${titleSlug || 'video'}-ytshorts.savetube.vip`
      }
    }

    const downloadType = type === 'audio' || quality === '128' ? 'audio' : 'video'

    const res = await client.post(
      `https://${cdn}/download`,
      { downloadType, quality: String(quality), key },
      { timeout: 25000 }
    )

    const body = safeJson(res.data)
    if (!body || body.status === false || !body.data?.downloadUrl) {
      throw new Error(body?.message || 'No se pudo obtener link de descarga')
    }

    return {
      status: true,
      downloadUrl: body.data.downloadUrl
    }
  }

  // ─── 5. Download MP3 ───
  async function downloadMp3(youtubeUrl) {
    const { cdn, data } = await getVideoInfo(youtubeUrl)
    const dl = await getDownloadUrl({
      key: data.key,
      titleSlug: data.titleSlug,
      quality: '128',
      type: 'audio',
      cdnHost: cdn
    })

    return {
      id: data.id,
      title: data.title,
      duration: data.duration,
      durationLabel: data.durationLabel,
      thumbnail: data.thumbnail,
      type: 'audio',
      format: 'mp3',
      quality: '128kbps',
      downloadUrl: dl.downloadUrl
    }
  }

  // ─── 6. Download MP4 ───
  async function downloadMp4(youtubeUrl, quality = '720') {
    const { cdn, data } = await getVideoInfo(youtubeUrl)

    let directUrl = null
    if (Array.isArray(data.video_formats)) {
      const match = data.video_formats.find(f =>
        String(f.quality) === String(quality) || String(f.height) === String(quality)
      )
      if (match && match.url) directUrl = match.url
    }

    const dl = await getDownloadUrl({
      key: data.key,
      titleSlug: data.titleSlug,
      quality: String(quality),
      type: 'video',
      directUrl,
      cdnHost: cdn
    })

    return {
      id: data.id,
      title: data.title,
      duration: data.duration,
      durationLabel: data.durationLabel,
      thumbnail: data.thumbnail,
      type: 'video',
      format: 'mp4',
      quality: `${quality}p`,
      downloadUrl: dl.downloadUrl
    }
  }

  // ─── 7. All-in-one ───
  async function scrapeYttmp3(youtubeUrl) {
    const { cdn, data } = await getVideoInfo(youtubeUrl)

    // MP3
    const mp3Dl = await getDownloadUrl({
      key: data.key,
      titleSlug: data.titleSlug,
      quality: '128',
      type: 'audio',
      cdnHost: cdn
    })

    // MP4 preferido
    const availableVideoQualities = (data.video_formats || [])
      .map(f => String(f.quality || f.height))

    const preferredQuality = ['720', '1080', '480', '360']
      .find(q => availableVideoQualities.includes(q)) || '720'

    let directUrl = null
    const matchFmt = (data.video_formats || []).find(f =>
      String(f.quality || f.height) === preferredQuality
    )
    if (matchFmt && matchFmt.url) directUrl = matchFmt.url

    const mp4Dl = await getDownloadUrl({
      key: data.key,
      titleSlug: data.titleSlug,
      quality: preferredQuality,
      type: 'video',
      directUrl,
      cdnHost: cdn
    })

    return {
      id: data.id,
      title: data.title,
      titleSlug: data.titleSlug,
      url: data.url,
      thumbnail: data.thumbnail,
      duration: data.duration,
      durationLabel: data.durationLabel,
      mp3: {
        format: 'mp3',
        quality: '128kbps',
        downloadUrl: mp3Dl.downloadUrl
      },
      mp4: {
        format: 'mp4',
        quality: `${preferredQuality}p`,
        downloadUrl: mp4Dl.downloadUrl
      },
      availableQualities: {
        audio: ['128'],
        video: availableVideoQualities.filter((v, i, a) => a.indexOf(v) === i)
      }
    }
  }

  // ============================
  //  GET /download/yttmp3  (all-in-one)
  // ============================
  app.get('/download/yttmp3', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const started = Date.now()
      const result = await scrapeYttmp3(url)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  // ============================
  //  GET /download/yttmp3/mp3
  // ============================
  app.get('/download/yttmp3/mp3', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const started = Date.now()
      const result = await downloadMp3(url)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  // ============================
  //  GET /download/yttmp3/mp4
  // ============================
  app.get('/download/yttmp3/mp4', async (req, res) => {
    try {
      const { url, quality = '720' } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const started = Date.now()
      const result = await downloadMp4(url, quality)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  // ============================
  //  GET /download/yttmp3/info
  // ============================
  app.get('/download/yttmp3/info', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const started = Date.now()
      const { data } = await getVideoInfo(url)

      res.json({
        status: true,
        data,
        time_ms: Date.now() - started
      })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

}