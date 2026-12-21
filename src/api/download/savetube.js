import dns from 'node:dns'
import crypto from 'node:crypto'

dns.setDefaultResultOrder('ipv4first')

const RANDOM_CDN_URL = 'https://media.savetube.vip/api/random-cdn'
const ORIGIN = 'https://save-tube.com'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'
const AES_KEY_HEX = 'C5D58EF67A7584E4A29F6C35BBC4EB12'

const INFO_TIMEOUT_MS = 30000
const DOWNLOAD_TIMEOUT_MS = 30000

const REQUEST_HEADERS = {
  'sec-ch-ua-platform': '"Windows"',
  'user-agent': UA,
  'accept': 'application/json, text/plain, */*',
  'sec-ch-ua': '"Google Chrome";v="159", "Not/A)Brand";v="8", "Chromium";v="159"',
  'content-type': 'application/json',
  'sec-ch-ua-mobile': '?0',
  'origin': ORIGIN,
  'sec-fetch-site': 'cross-site',
  'sec-fetch-mode': 'cors',
  'sec-fetch-dest': 'empty',
  'referer': ORIGIN + '/',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'priority': 'u=1, i'
}

async function fetchWithRetry(url, opts = {}, ms = INFO_TIMEOUT_MS, retries = 2) {
  let lastErr
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(ms) })
      const body = await res.text()
      return { res, body }
    } catch (err) {
      lastErr = err
      if (i < retries) await new Promise((r) => setTimeout(r, 1000))
    }
  }
  const code = lastErr?.cause?.code || lastErr?.code || lastErr?.name || ''
  throw Object.assign(new Error(`Request falló ${url}: ${lastErr?.message || lastErr}${code ? ' (' + code + ')' : ''}`), { code: 502 })
}

async function getSessionConfig() {
  const { res, body } = await fetchWithRetry(RANDOM_CDN_URL, {
    method: 'GET',
    headers: { 'user-agent': UA, 'accept': '*/*', 'referer': ORIGIN + '/' }
  }, 15000)
  if (!res.ok) {
    throw Object.assign(new Error(`random-cdn HTTP ${res.status}: ${body.slice(0, 200)}`), { code: res.status })
  }
  let cdn
  try {
    cdn = JSON.parse(body).cdn
  } catch {}
  if (!cdn || typeof cdn !== 'string') {
    throw Object.assign(new Error(`random-cdn no devolvió cdn: ${body.slice(0, 200)}`), { code: 502 })
  }
  return { cdn, baseUrl: `https://${cdn}` }
}

function decryptInfo(data) {
  try {
    const buf = Buffer.from(String(data).replace(/\s/g, ''), 'base64')
    if (buf.length < 16) throw new Error('insufficient length')
    const iv = buf.subarray(0, 16)
    const ct = buf.subarray(16)
    const decipher = crypto.createDecipheriv('aes-128-cbc', Buffer.from(AES_KEY_HEX, 'hex'), iv)
    const out = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8')
    return JSON.parse(out)
  } catch (err) {
    throw Object.assign(
      new Error(`Dekripsi data gagal: ${err.message}`),
      { code: 500 }
    )
  }
}

async function requestInfo(session, videoUrl) {
  const { res, body } = await fetchWithRetry(session.baseUrl + '/v2/info', {
    method: 'POST',
    headers: REQUEST_HEADERS,
    body: JSON.stringify({ url: videoUrl })
  }, INFO_TIMEOUT_MS)
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw Object.assign(new Error(`/v2/info no es JSON (HTTP ${res.status}): ${body.slice(0, 300)}`), { code: res.status || 502 })
  }
  if (!res.ok) {
    throw Object.assign(new Error(`/v2/info HTTP ${res.status}: ${body.slice(0, 300)}`), { code: res.status })
  }
  if (payload?.status !== true || !payload?.data) {
    throw Object.assign(new Error(`/v2/info rechazado: ${payload?.message || body.slice(0, 300)}`), { code: 400 })
  }
  return decryptInfo(payload.data)
}

async function requestDownload(session, info, quality, downloadType) {
  const bodyReq = { downloadType, quality: String(quality), key: info.key }
  const { res, body } = await fetchWithRetry(session.baseUrl + '/download', {
    method: 'POST',
    headers: REQUEST_HEADERS,
    body: JSON.stringify(bodyReq)
  }, DOWNLOAD_TIMEOUT_MS)
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw Object.assign(new Error(`/download no es JSON (HTTP ${res.status}): ${body.slice(0, 300)}`), { code: res.status || 502 })
  }
  if (!res.ok || payload?.status !== true) {
    throw Object.assign(new Error(`/download falló (HTTP ${res.status}): ${payload?.message || body.slice(0, 300)}`), { code: res.ok ? 400 : res.status })
  }
  return payload?.data?.downloadUrl || null
}

async function resolveUrl(session, info, format) {
  const downloadType = format.type === 'audio' ? 'audio' : 'video'
  if (format.url) return { url: format.url, error: null }
  let lastErr
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const url = await requestDownload(session, info, format.quality, downloadType)
      if (!url) throw new Error('URL vacía de /download')
      return { url, error: null }
    } catch (err) {
      lastErr = err
      if (attempt === 0) await new Promise((r) => setTimeout(r, 800))
    }
  }
  return { url: null, error: lastErr?.message || 'falló /download' }
}

function pickFormat(info, requested, type) {
  const list = type === 'audio' ? (info.audio_formats || []) : (info.video_formats || [])
  if (!list.length) return null

  const req = String(requested || '').toLowerCase().trim()
  if (!req || req === 'best') {
    return type === 'audio'
      ? list.sort((a, b) => (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0))[0]
      : list.sort((a, b) => (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0))[0]
  }

  const exact = list.find(f => String(f.quality).toLowerCase() === req || String(f.label).toLowerCase() === req)
  if (exact) return exact

  if (type === 'video') {
    const reqNum = parseInt(req.replace(/p$/i, ''), 10)
    if (!isNaN(reqNum)) {
      const sorted = [...list].sort((a, b) => {
        const qa = parseInt(a.quality) || 0
        const qb = parseInt(b.quality) || 0
        return Math.abs(qa - reqNum) - Math.abs(qb - reqNum)
      })
      return sorted[0] || null
    }
  }

  if (type === 'audio') {
    const reqNum = parseInt(req.replace(/kbps$/i, ''), 10)
    if (!isNaN(reqNum)) {
      const sorted = [...list].sort((a, b) => {
        const qa = parseInt(a.quality) || 0
        const qb = parseInt(b.quality) || 0
        return Math.abs(qa - reqNum) - Math.abs(qb - reqNum)
      })
      return sorted[0] || null
    }
  }

  return list[0]
}

export default function (app) {
  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, format = 'mp3', type } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const isAudio = type ? type.toLowerCase() === 'audio' : /^(mp3|m4a|opus|ogg|wav|aac|flac)$/i.test(String(format))
      const isVideo = type ? type.toLowerCase() === 'video' : !isAudio

      const started = Date.now()

      const session = await getSessionConfig()
      const info = await requestInfo(session, url)

      const formatType = isAudio ? 'audio' : 'video'
      const selected = pickFormat(info, format, formatType)

      if (!selected) {
        return res.status(404).json({
          status: false,
          message: `No hay formatos de ${formatType} disponibles`
        })
      }

      const resolved = await resolveUrl(session, info, {
        type: formatType,
        quality: selected.quality ?? selected.height,
        url: selected.url
      })

      if (!resolved.url) {
        return res.status(500).json({
          status: false,
          message: resolved.error || 'No se pudo obtener el link de descarga'
        })
      }

      const thumbUrl = info.thumbnail || (info.thumbnail_formats?.[0]?.url) || null

      return res.json({
        status: true,
        data: {
          id: info.id || null,
          url: info.url || url,
          title: info.title || null,
          duration: info.durationLabel || (info.duration ? `${info.duration}s` : null),
          thumbnail: thumbUrl,
          type: formatType,
          quality: String(selected.quality ?? selected.height),
          label: selected.label || '',
          format: selected.ext || (formatType === 'audio' ? 'mp3' : 'mp4'),
          downloadUrl: resolved.url,
          available: {
            audio: (info.audio_formats || []).map(f => String(f.quality)),
            video: (info.video_formats || []).map(f => String(f.quality))
          },
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      const status = typeof err?.code === 'number' && err.code >= 400 && err.code < 600 ? err.code : 500
      return res.status(status).json({
        status: false,
        message: err?.message || 'SaveTube falló'
      })
    }
  })
}