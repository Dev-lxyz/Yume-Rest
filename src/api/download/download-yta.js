/*
 * Ruvs YouTube Downloader
 * Base  : https://www.ruvs.in
 * Route : GET /download/ruvs
 *
 * Author : Vellzyy
 * Channel : https://whatsapp.com/channel/0029VbDl6c1KmCPJErq9ox3F
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const BASE = 'https://www.ruvs.in'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36'

  const QUALITIES = {
    mp3: ['64', '128', '192', '256', '320'],
    mp4: ['360', '480', '720', '1080', '1440', '2160']
  }

  const QUALITY_LABEL = {
    mp3: { '64': '64kbps', '128': '128kbps', '192': '192kbps', '256': '256kbps', '320': '320kbps' },
    mp4: { '360': '360p', '480': '480p', '720': '720p', '1080': '1080p', '1440': '2K (1440p)', '2160': '4K (2160p)' }
  }

  const DEFAULT = { mp3: '192', mp4: '720' }

  // Cache 5 min
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function isYouTubeUrl(s) {
    if (!s) return false
    return /(youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(s)
  }

  function parseQuality(raw) {
    if (raw === undefined || raw === null || raw === '') return null
    const s = String(raw).trim().toLowerCase()
    if (s === '2k' || s === '1440' || s === '1440p') return '1440'
    if (s === '4k' || s === '2160' || s === '2160p') return '2160'
    return s.replace(/[^0-9]/g, '')
  }

  async function fetchConvert(url, fmt, quality) {
    const body = JSON.stringify({
      url,
      format: fmt,
      quality: String(quality).replace(/[^0-9]/g, '')
    })

    const res = await fetch(`${BASE}/api/convert`, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Accept': 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'Referer': `${BASE}/`,
        'Origin': BASE
      },
      body
    })

    const text = await res.text()
    let j
    try { j = JSON.parse(text) } catch { throw new Error('JSON inválido: ' + text.slice(0, 200)) }

    if (!res.ok || j.error) throw new Error(j.error || j.message || `convert failed ${res.status}`)
    if (!j.job_id) throw new Error('No job_id en respuesta')

    return j
  }

  async function fetchCheck(jobId) {
    const res = await fetch(`${BASE}/api/check?job_id=${encodeURIComponent(jobId)}`, {
      headers: {
        'User-Agent': UA,
        'Accept': 'application/json, text/plain, */*',
        'Referer': `${BASE}/`,
        'Origin': BASE
      }
    })

    const text = await res.text()
    let j
    try { j = JSON.parse(text) } catch { throw new Error('JSON inválido en check') }
    return j
  }

  async function doDownload(url, fmt, quality) {
    const started = Date.now()
    const conv = await fetchConvert(url, fmt, quality)
    const jobId = conv.job_id

    const maxAttempts = 40
    let last = null

    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(r => setTimeout(r, 2000))
      const chk = await fetchCheck(jobId)
      last = chk

      if (chk.status === 'completed') {
        const downloadUrl = chk.download_url || `${BASE}/api/file?job_id=${jobId}`
        return {
          url,
          type: fmt,
          quality,
          quality_label: QUALITY_LABEL[fmt][quality],
          job_id: jobId,
          download_url: downloadUrl,
          time_ms: Date.now() - started
        }
      }

      if (chk.status === 'error') {
        throw new Error(chk.message || chk.error || 'Conversión fallida')
      }
    }

    throw new Error('Timeout: la conversión tardó más de 80 segundos')
  }

  // ============================
  //  GET /download/ruvs
  // ============================
  app.get('/download/yta', async (req, res) => {
    try {
      const { url, type, format, quality } = req.query

      // 1. Validar URL
      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url=',
          usage: {
            url: 'Link de YouTube (youtube.com / youtu.be)',
            type: 'mp3 o mp4',
            quality: 'Ver lista en /download/ruvs/qualities'
          }
        })
      }

      if (!isYouTubeUrl(url)) {
        return res.json({
          status: false,
          message: '❀ URL inválida. Debe ser de YouTube'
        })
      }

      // 2. Validar type
      const fmt = String(type || format || '').toLowerCase()
      if (!fmt) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?type= (mp3 o mp4)',
          qualities: {
            mp3: QUALITIES.mp3.map(q => ({ value: q, label: QUALITY_LABEL.mp3[q] })),
            mp4: QUALITIES.mp4.map(q => ({ value: q, label: QUALITY_LABEL.mp4[q] }))
          }
        })
      }

      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({
          status: false,
          message: `❀ type inválido "${type}". Usa: mp3 o mp4`,
          qualities: {
            mp3: QUALITIES.mp3.map(q => ({ value: q, label: QUALITY_LABEL.mp3[q] })),
            mp4: QUALITIES.mp4.map(q => ({ value: q, label: QUALITY_LABEL.mp4[q] }))
          }
        })
      }

      // 3. Validar quality (OBLIGATORIA)
      const allowed = QUALITIES[fmt]

      if (!quality) {
        return res.json({
          status: false,
          message: `❀ Falta parametro ?quality= (obligatorio para ${fmt.toUpperCase()})`,
          default: DEFAULT[fmt],
          available: allowed.map(q => ({
            value: q,
            label: QUALITY_LABEL[fmt][q],
            is_default: q === DEFAULT[fmt]
          }))
        })
      }

      const q = parseQuality(quality)

      if (!allowed.includes(q)) {
        return res.json({
          status: false,
          message: `❀ quality "${quality}" no disponible para ${fmt.toUpperCase()}`,
          requested: quality,
          available: allowed.map(v => ({
            value: v,
            label: QUALITY_LABEL[fmt][v],
            is_default: v === DEFAULT[fmt]
          }))
        })
      }

      // 4. Cache
      const cacheKey = `${url}|${fmt}|${q}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      // 5. Descargar
      const data = await doDownload(url, fmt, q)
      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

  // ============================
  //  GET /download/ruvs/qualities
  // ============================
  app.get('/download/ruvs/qualities', (req, res) => {
    res.json({
      status: true,
      qualities: {
        mp3: QUALITIES.mp3.map(q => ({
          value: q,
          label: QUALITY_LABEL.mp3[q],
          is_default: q === DEFAULT.mp3
        })),
        mp4: QUALITIES.mp4.map(q => ({
          value: q,
          label: QUALITY_LABEL.mp4[q],
          is_default: q === DEFAULT.mp4
        }))
      },
      usage: {
        example: '/download/ruvs?url=https://youtu.be/xxx&type=mp3&quality=320',
        note: 'quality es obligatorio. Consulta esta ruta para ver todas las opciones.'
      }
    })
  })

}