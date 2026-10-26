/*
 * VidsSave Media Parser (v2 - bypass analyze_risk)
 * Base  : https://vidssave.com
 * Route : GET /download/vidssave
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')
  const { wrapper } = require('axios-cookiejar-support')
  const { CookieJar } = require('tough-cookie')

  const AES_KEYS = [
    '4c9b7d2e'.repeat(3) + '4c9b7d21',
    'rz18efAXUbdiaO7k'
  ]

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
  const BASE = 'https://vidssave.com'

  // 🍪 Cookie jar compartido: acumula cookies de homepage + API
  const jar = new CookieJar()
  const client = wrapper(axios.create({
    jar,
    withCredentials: true,
    timeout: 20000,
    validateStatus: () => true
  }))

  // ─── Headers de navegador real (Chrome) ───
  const HTML_HEADERS = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Accept-Encoding': 'gzip, deflate, br',
    'sec-ch-ua': '"Chromium";v="125", "Not.A/Brand";v="24"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1'
  }

  const API_HEADERS = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Content-Type': 'application/x-www-form-urlencoded',
    'Origin': BASE,
    'Referer': `${BASE}/`,
    'sec-ch-ua': '"Chromium";v="125", "Not.A/Brand";v="24"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    'X-Requested-With': 'XMLHttpRequest'
  }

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

  // ═══════════════════════════════════════════════════════
  //  SESIÓN: calienta vidssave.com para obtener cookies
  // ═══════════════════════════════════════════════════════
  let sessionWarmAt = 0
  const SESSION_TTL = 8 * 60 * 1000

  async function warmSession(force = false) {
    if (!force && sessionWarmAt && (Date.now() - sessionWarmAt) < SESSION_TTL) return

    // 1. Homepage: setea cookies de sesión / cf / analytics
    await client.get(`${BASE}/`, { headers: HTML_HEADERS }).catch(() => {})

    // 2. (Opcional) endpoint de analytics si existe, igual que en downr
    await client.get(`${BASE}/api/analytics`, {
      headers: { ...API_HEADERS, 'Accept': 'application/json, text/plain, */*' }
    }).catch(() => {})

    sessionWarmAt = Date.now()
  }

  // ═══════════════════════════════════════════════════════
  //  DESENCRIPTAR PAYLOAD AES (igual que antes)
  // ═══════════════════════════════════════════════════════
  function decryptVidsSavePayload(cipherTextBase64) {
    const cipherBuffer = Buffer.from(String(cipherTextBase64).trim(), 'base64')

    for (const k of AES_KEYS) {
      const keyBuf = Buffer.from(k, 'utf8')
      const ivBuf = Buffer.from(k.slice(0, 16), 'utf8')

      try {
        const algorithm = keyBuf.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc'
        const decipher = crypto.createDecipheriv(algorithm, keyBuf, ivBuf)
        decipher.setAutoPadding(false)

        const decrypted = Buffer.concat([decipher.update(cipherBuffer), decipher.final()])
        const str = decrypted.toString('utf8').replace(/\0+$/, '')
        return JSON.parse(str)
      } catch {}
    }

    throw new Error('No se pudo desencriptar el payload de VidsSave')
  }

  // ═══════════════════════════════════════════════════════
  //  FORMATO
  // ═══════════════════════════════════════════════════════
  function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return '0 B'
    const units = ['B', 'KB', 'MB', 'GB']
    let i = 0
    let val = bytes
    while (val >= 1024 && i < units.length - 1) { val /= 1024; i++ }
    return `${val.toFixed(2)} ${units[i]}`
  }

  function formatDuration(seconds) {
    if (!seconds || isNaN(seconds)) return '00:00'
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = Math.floor(seconds % 60)
    const pad = n => String(n).padStart(2, '0')
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
  }

  // ═══════════════════════════════════════════════════════
  //  SCRAPER con reintento y cookies
  // ═══════════════════════════════════════════════════════
  async function scrapeVidsSave(mediaUrl) {
    if (!mediaUrl) throw new Error('mediaUrl is required')

    await warmSession()

    const payload = new URLSearchParams({
      hostname: 'vidssave.com',
      auth: '4c9b7d21',
      domain: 'api-ak.vidssave.com',
      origin: 'cache',
      link: mediaUrl
    }).toString()

    // Obtener cookies actuales del jar
    const cookies = await jar.getCookieString(BASE).catch(() => '')

    let res = await client.post(
      'https://api.vidssave.com/api/contentsite_api/media/parse',
      payload,
      {
        headers: {
          ...API_HEADERS,
          ...(cookies ? { 'Cookie': cookies } : {})
        }
      }
    )

    // 🔁 Si detectamos analyze_risk / bloqueo, forzamos refresh de sesión y reintentamos
    let data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data

    if (data?.status !== 1 && (
      data?.status_code === 'analyze_risk' ||
      data?.msg === 'analyze failed' ||
      res.status === 403
    )) {
      await warmSession(true)
      const freshCookies = await jar.getCookieString(BASE).catch(() => '')

      res = await client.post(
        'https://api.vidssave.com/api/contentsite_api/media/parse',
        payload,
        {
          headers: {
            ...API_HEADERS,
            ...(freshCookies ? { 'Cookie': freshCookies } : {})
          }
        }
      )

      data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    }

    if (!data || data.status !== 1) {
      return {
        status: false,
        message: data?.error_msg || data?.msg || data?.status_code || 'No se pudo procesar en VidsSave',
        resources: [],
        raw: data
      }
    }

    let parsedData = data.data
    if (typeof parsedData === 'string') {
      parsedData = decryptVidsSavePayload(parsedData)
    }

    const resources = (parsedData.resources || []).map(r => ({
      resource_id: r.resource_id,
      quality: r.quality,
      format: r.format,
      type: r.type,
      size: r.size,
      size_formatted: formatSize(r.size),
      download_mode: r.download_mode,
      download_url: r.download_url,
      original_format: r.original_format,
      has_audio: r.has_audio ?? (r.type === 'video' ? true : undefined)
    }))

    return {
      status: true,
      id: parsedData.id,
      title: parsedData.title,
      thumbnail: parsedData.thumbnail,
      duration: parsedData.duration,
      duration_formatted: formatDuration(parsedData.duration),
      total: resources.length,
      resources,
      raw: parsedData
    }
  }

  // ============================
  //  GET /download/vidssave
  // ============================
  app.get('/download/vidssave', async (req, res) => {
    try {
      const { url, filter, quality } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      // ─── Cache ───
      const cacheKey = url
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const result = await scrapeVidsSave(url)

      if (!result.status) {
        return res.json({
          status: false,
          message: result.message,
          raw: result.raw
        })
      }

      // ─── Filtros opcionales ───
      let resources = result.resources

      if (filter === 'video' || filter === 'audio') {
        resources = resources.filter(r => r.type === filter)
      }

      if (quality) {
        const q = String(quality).toLowerCase()
        resources = resources.filter(r => String(r.quality).toLowerCase().includes(q))
      }

      const data = {
        id: result.id,
        title: result.title,
        thumbnail: result.thumbnail,
        duration: result.duration,
        duration_formatted: result.duration_formatted,
        total: resources.length,
        resources,
        all_resources: result.resources.length
      }

      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // 🔥 Precalentar sesión al arrancar
  warmSession().catch(() => {})
}