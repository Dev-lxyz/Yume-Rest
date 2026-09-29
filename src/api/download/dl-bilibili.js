/**
 * search - download mp3&mp4
 * base: https://v20.www-y2mate.com
 * Creator: ShanMolvyr
 * Jangan Hapus Kreator bang
 *
 * Sumber: https://whatsapp.com/channel/0029VbB4Kw8EFeXfeExaXc3Q
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://cnv.cx/v2'
  const HEADERS = {
    'Origin': 'https://frame.y2meta-uk.com',
    'Referer': 'https://frame.y2meta-uk.com/',
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // Obtener key
  async function getKey() {
    const res = await client.get(`${BASE}/sanity/key`, { headers: HEADERS })
    const data = safeJson(res.data)
    if (!data || !data.key) throw new Error('No se pudo obtener key')
    return data.key
  }

  // Buscar
  async function search(query) {
    const form = new URLSearchParams()
    form.append('search_query', query)

    const res = await client.post('https://search.nnmn.store/', form.toString(), {
      headers: {
        'Origin': 'https://v20.www-y2mate.com',
        'Referer': 'https://v20.www-y2mate.com/',
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    })

    const data = safeJson(res.data)
    if (!data) throw new Error('Respuesta inválida de búsqueda')
    return data
  }

  // Convertir a MP3
  async function convertMp3(link, audioBitrate = '320') {
    const key = await getKey()

    const params = new URLSearchParams({
      link,
      format: 'mp3',
      audioBitrate,
      videoQuality: '720',
      filenameStyle: 'pretty',
      vCodec: 'h264'
    })

    const res = await client.post(`${BASE}/converter`, params.toString(), {
      headers: {
        ...HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Key': key
      }
    })

    const data = safeJson(res.data)
    if (!data) throw new Error('Respuesta inválida del converter')
    return data
  }

  // Convertir a MP4 (prueba varias calidades)
  async function convertMp4(link) {
    const qualities = ['2160', '1440', '1080', '720', '480', '360']
    const key = await getKey()

    for (const q of qualities) {
      const params = new URLSearchParams({
        link,
        format: 'mp4',
        audioBitrate: '320',
        videoQuality: q,
        filenameStyle: 'pretty',
        vCodec: 'h264'
      })

      const res = await client.post(`${BASE}/converter`, params.toString(), {
        headers: {
          ...HEADERS,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Key': key
        }
      })

      const data = safeJson(res.data)
      if (data && data.status === 'tunnel') {
        return { ...data, quality: `${q}p` }
      }
    }

    throw new Error('No hay calidad MP4 disponible')
  }

  // Info combinada (MP3 + MP4)
  async function getInfo(url) {
    const [mp3, mp4] = await Promise.all([
      convertMp3(url).catch(e => ({ error: e.message })),
      convertMp4(url).catch(e => ({ error: e.message }))
    ])

    return {
      url,
      mp3: {
        filename: mp3.filename ?? null,
        url: mp3.url ?? null,
        error: mp3.error ?? null
      },
      mp4: {
        filename: mp4.filename ?? null,
        quality: mp4.quality ?? null,
        url: mp4.url ?? null,
        error: mp4.error ?? null
      }
    }
  }

  // ============================
  //  GET /search/y2mate
  // ============================
  app.get('/search/y2mate', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, message: '❀ Falta parametro ?q=' })

      const started = Date.now()
      const result = await search(q)

      res.json({
        status: true,
        query: q,
        data: result,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /download/y2mate2
  // ============================
  app.get('/download/y2mate2', async (req, res) => {
    try {
      const { url, type = 'all', bitrate = '320' } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const started = Date.now()

      // Solo MP3
      if (type === 'mp3') {
        const mp3 = await convertMp3(url, bitrate)
        return res.json({
          status: true,
          type: 'mp3',
          data: {
            filename: mp3.filename ?? null,
            url: mp3.url ?? null,
            quality: `${bitrate}kbps`,
            raw: mp3
          },
          time_ms: Date.now() - started
        })
      }

      // Solo MP4
      if (type === 'mp4') {
        const mp4 = await convertMp4(url)
        return res.json({
          status: true,
          type: 'mp4',
          data: {
            filename: mp4.filename ?? null,
            url: mp4.url ?? null,
            quality: mp4.quality ?? null,
            raw: mp4
          },
          time_ms: Date.now() - started
        })
      }

      // Ambos (all)
      const result = await getInfo(url)
      res.json({
        status: true,
        type: 'all',
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}