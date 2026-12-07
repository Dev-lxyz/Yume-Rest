
'use strict'

const CONFIG = {
  siteOrigin: 'https://ytmp3pc.com',
  searchPath: '/J0GPK30qWps',
  infoPath: '/hP2pPvYldCo',
  musicApiOrigin: 'https://ytzyar.cc',
  bucketOrigin: 'https://bucketx3.ytzyar.cc',
  widgetOrigin: 'https://nodex3.ytzyar.cc',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  pollIntervalMs: 1500,
  pollTimeoutMs: 180000
}

function extractYouTubeId(input) {
  if (!input || typeof input !== 'string') return null
  const trimmed = input.trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed
  const match = trimmed.match(/^.*(?:youtu\.be\/|v\/|\/u\/\w\/|embed\/|shorts\/|watch\?(?:.*&)?v=)([a-zA-Z0-9_-]{11})/)
  return match ? match[1] : null
}

function computeToken(videoId) {
  const s = videoId.toLowerCase()
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h += s.charCodeAt(i)
    h += h << 10
    h ^= h >>> 6
  }
  h += h << 3
  h ^= h >>> 11
  h += h << 15
  return h >>> 0
}

function siteHeaders() {
  return {
    Accept: 'application/json',
    Referer: `${CONFIG.siteOrigin}/`,
    'User-Agent': CONFIG.userAgent
  }
}

function converterHeaders(videoId, accept = 'application/json') {
  return {
    Accept: accept,
    'Content-Type': 'application/json',
    Origin: CONFIG.widgetOrigin,
    Referer: `${CONFIG.widgetOrigin}/${videoId}`,
    'User-Agent': CONFIG.userAgent
  }
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options)
  const text = await res.text()
  let data

  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(`HTTP ${res.status} non-JSON: ${text.slice(0, 200)}`)
  }

  if (!res.ok) {
    throw new Error(data?.message || `HTTP ${res.status}`)
  }

  return data
}

async function search(query) {
  const url = `${CONFIG.siteOrigin}${CONFIG.searchPath}?query=${encodeURIComponent(query)}`
  const data = await fetchJson(url, { headers: siteHeaders() })

  return {
    query: data.query || query,
    items: Array.isArray(data.items) ? data.items : []
  }
}

async function getInfo(input) {
  const videoId = extractYouTubeId(input)
  if (!videoId) throw new Error('URL o ID de YouTube inválido')

  const url = `${CONFIG.siteOrigin}${CONFIG.infoPath}?v=${encodeURIComponent(videoId)}`
  const data = await fetchJson(url, { headers: siteHeaders() })

  return {
    videoId,
    ...data,
    formats: {
      mp3: data.formats?.mp3 ? `${CONFIG.siteOrigin}${data.formats.mp3}` : null,
      mp4: data.formats?.mp4 ? `${CONFIG.siteOrigin}${data.formats.mp4}` : null
    }
  }
}

async function getFormats(input, type = 'mp3') {
  const videoId = extractYouTubeId(input)
  if (!videoId) throw new Error('URL o ID de YouTube inválido')

  const token = computeToken(videoId)
  const kind = type.toLowerCase()

  if (!['mp3', 'mp4'].includes(kind)) {
    throw new Error('Formato inválido. Usa mp3 o mp4')
  }

  const url = kind === 'mp3'
    ? `${CONFIG.musicApiOrigin}/music/available-music?v=${encodeURIComponent(videoId)}&token=${token}`
    : `${CONFIG.bucketOrigin}/video/available-video?v=${encodeURIComponent(videoId)}&token=${token}`

  const data = await fetchJson(url, {
    headers: converterHeaders(videoId)
  })

  if (!data.success) {
    throw new Error(data.message || 'No se pudieron obtener los formatos')
  }

  return data.data
}

async function convert(input, options = {}) {
  const videoId = extractYouTubeId(input)
  if (!videoId) throw new Error('URL o ID de YouTube inválido')

  const type = (options.type || 'mp3').toLowerCase()

  if (!['mp3', 'mp4'].includes(type)) {
    throw new Error('Formato inválido. Usa mp3 o mp4')
  }

  const sig = computeToken(videoId)
  const pollIntervalMs = CONFIG.pollIntervalMs
  const pollTimeoutMs = CONFIG.pollTimeoutMs

  let quality = options.quality
  let meta = null

  if (quality === undefined || quality === null || quality === '') {
    meta = await getFormats(videoId, type)
    const first = meta.detail?.[0]

    if (!first) {
      throw new Error(`No hay calidades disponibles para ${type}`)
    }

    quality = first.quality
  }

  const endpointPrefix = type === 'mp3' ? 'music' : 'video'

  const payload = {
    video_id: videoId,
    quality: type === 'mp3' ? String(quality) : Number(quality),
    sig
  }

  const prep = await fetchJson(`${CONFIG.bucketOrigin}/${endpointPrefix}/pre-progress`, {
    method: 'POST',
    headers: converterHeaders(videoId, 'text/event-stream'),
    body: JSON.stringify(payload)
  })

  if (!prep.success || !prep.data?.job_id) {
    throw new Error(prep.message || 'No se pudo iniciar la conversión')
  }

  const jobId = prep.data.job_id
  const progressUrl = `${CONFIG.bucketOrigin}/${endpointPrefix}/progress?job_id=${encodeURIComponent(jobId)}`
  const deadline = Date.now() + pollTimeoutMs

  while (Date.now() < deadline) {
    const state = await fetchJson(progressUrl, {
      headers: converterHeaders(videoId)
    })

    if (options.onProgress) options.onProgress(state)

    const status = (state.status || state.data?.status || '').toLowerCase()

    if (state.download_url) {
      return {
        videoId,
        type,
        quality: payload.quality,
        jobId,
        title: meta?.title || null,
        author: meta?.author || null,
        downloadUrl: state.download_url,
        status
      }
    }

    if (status === 'failed' || status === 'error') {
      throw new Error(state.message || 'La conversión falló')
    }

    await new Promise(resolve => setTimeout(resolve, pollIntervalMs))
  }

  throw new Error(`Tiempo de espera agotado para el trabajo ${jobId}`)
}

module.exports = function (app) {

  app.get('/download/ytmp3pc/search', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?q='
        })
      }

      const data = await search(q)

      return res.json({
        status: true,
        data
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

  app.get('/download/ytmp3pc/info', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const data = await getInfo(url)

      return res.json({
        status: true,
        data
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

  app.get('/download/ytmp3pc/formats', async (req, res) => {
    try {
      const { url, type = 'mp3' } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const data = await getFormats(url, type)

      return res.json({
        status: true,
        data
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

  app.get('/download/ytv', async (req, res) => {
    try {
      const { url, type = 'mp4', quality } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const data = await convert(url, {
        type,
        quality
      })

      return res.json({
        status: true,
        data
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}
