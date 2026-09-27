/*
 * Created by : febry.is-a.dev
 * GitHub     : vandebry10-star
 * Date       : 13-07-2026
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://p.savenow.to'
  const APIKEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222'

  const HEADERS = {
    'User-Agent':
      'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:152.0) Gecko/20100101 Firefox/152.0',
    'Accept': '*/*',
    'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
    'Referer': 'https://y2down.cc/',
    'Origin': 'https://y2down.cc'
  }

  const client = axios.create({
    timeout: 20000,
    headers: HEADERS,
    validateStatus: () => true
  })

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  async function getSizeMB(downloadUrl) {
    if (!downloadUrl) return { size_bytes: null, SizeMB: null }
    try {
      const head = await axios.head(downloadUrl, {
        timeout: 10000,
        headers: HEADERS,
        validateStatus: () => true
      })
      const len = head.headers?.['content-length']
      if (len) {
        const bytes = Number(len)
        return { size_bytes: bytes, SizeMB: toMB(bytes) }
      }
    } catch (_) {}
    return { size_bytes: null, SizeMB: null }
  }

  // ============================
  //  V1 (compatibilidad)
  // ============================
  async function downloadV1(url, format = '360') {
    const params = new URLSearchParams({ format, url, apikey: APIKEY })

    const initRes = await client.get(`${BASE}/api/v2/download?${params}`)
    const initData = initRes.data

    if (!initData || !initData.success) {
      throw new Error(
        'Init fallo: ' +
          (initData ? JSON.stringify(initData) : String(initRes.data).slice(0, 200))
      )
    }

    const progressUrl = `${BASE}/api/progress?id=${initData.id}`
    let attempts = 0

    while (attempts < 60) {
      attempts++
      await new Promise(r => setTimeout(r, 1000))
      const progRes = await client.get(progressUrl)
      const progData = progRes.data

      if (progData && progData.success && progData.download_url) {
        return {
          download_url: progData.download_url,
          title: progData.title || null,
          format: progData.format || format,
          size_bytes: progData.size || progData.filesize || null
        }
      }
    }
    throw new Error('Timeout: no se obtuvo download_url')
  }

  // ============================
  //  V2 (nueva, respuesta completa)
  // ============================
  async function downloadV2(url, format = '360') {
    const started = Date.now()
    const params = new URLSearchParams({ format, url, apikey: APIKEY })

    // 1. Init
    const initRes = await client.get(`${BASE}/api/v2/download?${params}`)
    const initData = initRes.data

    if (!initData || !initData.success) {
      return {
        status: false,
        code: initRes.status,
        input: { url, format },
        error: 'Init fallo',
        raw: initData || String(initRes.data).slice(0, 300)
      }
    }

    // 2. Polling hasta obtener download_url
    const progressUrl = `${BASE}/api/progress?id=${initData.id}`
    let progData = null
    let attempts = 0

    while (attempts < 60) {
      attempts++
      await new Promise(r => setTimeout(r, 1000))
      const progRes = await client.get(progressUrl)
      progData = progRes.data

      if (progData && progData.success && progData.download_url) break
    }

    if (!progData || !progData.success || !progData.download_url) {
      return {
        status: false,
        code: 408,
        input: { url, format },
        error: 'Timeout esperando download_url',
        id: initData.id,
        last_progress: progData || null,
        time_ms: Date.now() - started
      }
    }

    // 3. SizeMB
    let sizeBytes = progData.size || progData.filesize || null
    let sizeMB = toMB(sizeBytes)

    if (sizeMB === null) {
      const s = await getSizeMB(progData.download_url)
      sizeBytes = s.size_bytes
      sizeMB = s.SizeMB
    }

    // 4. Respuesta enriquecida (todos los campos posibles)
    return {
      status: true,
      code: 200,
      input: { url, format },
      data: {
        id: initData.id,
        title: progData.title || initData.title || null,
        format: progData.format || format,
        quality: progData.quality || null,
        duration: progData.duration || null,
        thumbnail: progData.thumbnail || progData.thumb || null,
        download_url: progData.download_url,
        size_bytes: sizeBytes,
        SizeMB: sizeMB,
        // por si savenow devuelve más campos
        ext: progData.ext || null,
        mime: progData.mime || null,
        source: progData.source || 'savenow',
        raw: progData
      },
      time_ms: Date.now() - started
    }
  }

  // V1
  app.get('/download/savenow', async (req, res) => {
    try {
      const { url, format = '360' } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const result = await downloadV1(url, format)

      let sizeBytes = result.size_bytes || null
      let sizeMB = toMB(sizeBytes)
      if (sizeMB === null) {
        const s = await getSizeMB(result.download_url)
        sizeBytes = s.size_bytes
        sizeMB = s.SizeMB
      }

      res.json({
        status: true,
        data: {
          title: result.title,
          format: result.format,
          download_url: result.download_url,
          size_bytes: sizeBytes,
          SizeMB: sizeMB
        }
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // V2
  app.get('/v2/download/savenow', async (req, res) => {
    try {
      const { url, format = '360', raw } = req.query
      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const result = await downloadV2(url, format)

      // ?raw=1 devuelve el JSON crudo de savenow (útil para debug)
      if (raw === '1' && result.data && result.data.raw) {
        return res.json({
          status: result.status,
          raw: result.data.raw
        })
      }

      res.json(result)

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}