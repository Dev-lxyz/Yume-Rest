/**
 * aio
 * Creator: IzzXd
 * Base: https://downr.org
 * Saluran: https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K
 * Note: req scrape bawa url
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://downr.org'
  const USER_AGENT = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36'

  const WM = {
    Creator: 'IzzXd',
    Saluran: 'https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    transformResponse: [v => v]
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // 1. Obtener cookie de sesión
  async function session() {
    const res = await client.get(`${BASE}/.netlify/functions/analytics`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': `${BASE}/`
      }
    })

    if (res.status >= 400) {
      throw new Error(`Session init gagal (HTTP ${res.status})`)
    }

    // Extraer cookies del header set-cookie (puede ser array o string)
    let raw = res.headers['set-cookie'] || []
    if (!Array.isArray(raw)) raw = [raw]
    if (!raw.length) raw = []

    return raw
      .filter(Boolean)
      .map(c => String(c).split(';')[0])
      .join('; ')
  }

  // 2. Convertir URL
  async function convert(url, cookie) {
    const res = await client.post(
      `${BASE}/.netlify/functions/bbc`,
      { url },
      {
        headers: {
          'Content-Type': 'application/json',
          'Origin': BASE,
          'Referer': `${BASE}/`,
          'User-Agent': USER_AGENT,
          ...(cookie ? { 'Cookie': cookie } : {})
        }
      }
    )

    return res
  }

  // 3. Flujo completo
  async function downr(link) {
    let cookie = await session()
    let res = await convert(link, cookie)

    // Retry si es 403 con "user_retry_required"
    if (res.status === 403) {
      const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
      if (text.trim() !== 'user_retry_required') {
        throw new Error('Access forbidden')
      }

      cookie = await session()
      res = await convert(link, cookie)

      if (res.status === 403) {
        throw new Error('Access forbidden')
      }
    }

    if (res.status === 429) {
      throw new Error('Kebanyakan request, coba lagi nanti')
    }

    const json = safeJson(res.data)
    if (!json) throw new Error('Respuesta no JSON: ' + String(res.data).slice(0, 200))

    if (json.error) {
      throw new Error(
        typeof json.error === 'string' && json.error.trim()
          ? json.error
          : 'URL tidak valid atau tidak didukung'
      )
    }

    return {
      ...WM,
      status: true,
      source: json.source || null,
      title: json.title || null,
      thumbnail: json.thumbnail || null,
      url: json.url || link,
      medias: (json.medias || []).map(m => ({
        type: m.type || null,
        quality: m.quality || null,
        extension: m.extension || null,
        is_audio: m.is_audio ?? null,
        url: m.url
      }))
    }
  }

  // ============================
  //  GET /download/aio
  // ============================
  app.get('/download/aio/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          ...WM,
          status: false,
          error: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await downr(url)

      res.json({
        ...result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        ...WM,
        status: false,
        error: err.message
      })
    }
  })

}