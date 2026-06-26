const axios = require('axios')

const BASE = 'https://p.savenow.to'
const DEFAULT_APIKEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222'
const REFERER = 'https://en.loader.to/'
const FORMATS = ['mp3', 'm4a', 'webm', 'aac', 'flac', 'opus', 'ogg', 'wav', '144', '240', '360', '480', '720', '1080', '1440', '4k']

const BASE_HEADERS = {
  'accept': '*/*',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'cache-control': 'no-cache',
  'pragma': 'no-cache',
  'Referer': REFERER,
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

// ─── Health check ─────────────────────────────────────────────
async function health() {
  try {
    await axios.head(`${BASE}/api/health`, { headers: BASE_HEADERS, timeout: 5000 })
  } catch {}
}

// ─── Request download ─────────────────────────────────────────
async function requestDownload(sourceUrl, format, apikey, addInfo) {
  const params = new URLSearchParams({ format, url: sourceUrl, apikey })
  if (addInfo) params.set('add_info', '1')

  const { data } = await axios.get(`${BASE}/api/v2/download?${params.toString()}`, {
    headers: BASE_HEADERS,
    timeout: 20000,
  })

  if (!data.success) throw new Error(data.error || 'Request de descarga rechazado por el servidor')
  return data
}

// ─── Check progress ───────────────────────────────────────────
async function checkProgress(id) {
  const { data } = await axios.get(`${BASE}/api/progress`, {
    params: { id, _: Date.now() },
    headers: BASE_HEADERS,
    timeout: 15000,
  })
  return data
}

function isFailure(progress) {
  if (progress.error) return true
  const text = (progress.text || '').toLowerCase()
  return text.includes('fail') || text.includes('error') || text.includes('gagal')
}

// ─── Wait for result ──────────────────────────────────────────
async function waitForResult(id, intervalMs = 1500, maxAttempts = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    const progress = await checkProgress(id)
    if (progress.download_url) return progress
    if (isFailure(progress)) throw new Error(progress.text || progress.error || 'Proceso de descarga falló')
    await sleep(intervalMs)
  }
  throw new Error('Timeout esperando resultado de descarga')
}

// ─── Probe file ───────────────────────────────────────────────
async function probe(url) {
  try {
    const { status, headers } = await axios.head(url, {
      headers: { Referer: REFERER },
      timeout: 10000,
      validateStatus: () => true,
    })
    return {
      ok: status >= 200 && status < 300,
      status,
      contentType: headers['content-type'] || null,
      contentLength: headers['content-length'] ? Number(headers['content-length']) : null,
    }
  } catch {
    return null
  }
}

// ─── Core ─────────────────────────────────────────────────────
async function download(sourceUrl, format, apikey = DEFAULT_APIKEY) {
  if (!sourceUrl) throw new Error('Falta la URL')
  if (!FORMATS.includes(format)) throw new Error(`Format inválido. Disponibles: ${FORMATS.join(', ')}`)

  await health()

  const initial = await requestDownload(sourceUrl, format, apikey, true)

  let final = initial
  if (!initial.url && !initial.download_url) {
    final = await waitForResult(initial.id)
  }

  const downloadUrl = final.download_url || final.url || initial.url
  const fileInfo = await probe(downloadUrl)

  return {
    success: true,
    sourceUrl,
    format,
    id: initial.id,
    title: initial.info?.title || null,
    thumbnail: initial.info?.image || null,
    downloadUrl,
    filename: final.filename || null,
    expiresIn: final.expires_in || null,
    file: fileInfo,
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // 📋 Formatos disponibles
  // GET /download/ytvideo/formats
  app.get('/download/ytvideo/formats', (req, res) => {
    return res.json({
      status: true,
      audio: FORMATS.filter(f => isNaN(f) && f !== '4k'),
      video: FORMATS.filter(f => !isNaN(f) || f === '4k'),
      all: FORMATS,
    })
  })

  // ⬇️ Download
  // GET /download/ytvideo?url=...&format=mp3
  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { url, format = 'mp3', apikey = DEFAULT_APIKEY } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url=',
          formats: FORMATS,
        })

      if (!FORMATS.includes(format))
        return res.status(400).json({
          status: false,
          message: `Format inválido. Disponibles: ${FORMATS.join(', ')}`,
        })

      const result = await download(url, format, apikey)

      return res.json({ status: true, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}