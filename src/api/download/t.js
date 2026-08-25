const FormData = require('form-data')

const maxSize = 2 * 1024 * 1024 * 1024

const baseHeaders = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'cookie': 'pll_language=en;'
}

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms))

function parseResolution(qualityStr) {
  const q = qualityStr.toLowerCase()
  if (q.includes('8k')) return 4320
  if (q.includes('4k')) return 2160
  if (q.includes('1080p')) return 1080
  return parseInt(q.replace(/\D/g, '')) || 0
}

async function checkQualities(ytUrl) {
  const homeRes = await fetch('https://yt1d.io/', { headers: baseHeaders })
  const homeHtml = await homeRes.text()
  const nonceMatch = homeHtml.match(/name="yt1_nonce"\s+value="([^"]+)"/)

  if (!nonceMatch) throw new Error('No se pudo obtener el token de seguridad')
  const nonce = nonceMatch[1]

  const searchData = new URLSearchParams({
    yt1_nonce: nonce,
    _wp_http_referer: '/en77Re/',
    yt_video_url: ytUrl
  })

  const searchRes = await fetch('https://yt1d.io/results/', {
    method: 'POST',
    headers: {
      ...baseHeaders,
      'content-type': 'application/x-www-form-urlencoded',
      'accept': 'text/html,*/*',
      'origin': 'https://yt1d.io',
      'referer': 'https://yt1d.io/en77Re/'
    },
    body: searchData
  })

  const html = await searchRes.text()
  const btnRegex = /<button[^>]+class="yt1-download-btn"[^>]+>/g

  const videoOptions = []
  const audioOptions = []
  let match

  while ((match = btnRegex.exec(html)) !== null) {
    const btnHtml = match[0]
    const mode = btnHtml.match(/data-mode="([^"]+)"/)?.[1]
    const quality = btnHtml.match(/data-quality="([^"]+)"/)?.[1]
    const size = parseInt(btnHtml.match(/data-filesize="([^"]+)"/)?.[1]) || 0

    if (!quality || !mode) continue

    const optionData = { html: btnHtml, quality, size }

    if (mode === 'video') {
      videoOptions.push({ ...optionData, resolution: parseResolution(quality) })
    } else if (mode === 'audio') {
      audioOptions.push(optionData)
    }
  }

  return { nonce, video: videoOptions, audio: audioOptions }
}

async function processDownload(ytUrl, targetMode, requestedQuality = null) {
  const mediaInfo = await checkQualities(ytUrl)
  const options = targetMode === 'video' ? mediaInfo.video : mediaInfo.audio

  if (!options.length) {
    throw new Error(`No se encontro ningun formato de ${targetMode} para este video`)
  }

  let chosenOption

  if (requestedQuality) {
    chosenOption = options.find(opt => opt.quality.toLowerCase() === requestedQuality.toLowerCase())
  }

  if (!chosenOption) {
    const underLimit = options.filter(opt => opt.size < maxSize)
    const pool = underLimit.length > 0 ? underLimit : options

    chosenOption = pool.reduce((best, cur) => {
      if (!best) return cur
      if (targetMode === 'video') {
        return cur.resolution > best.resolution ? cur : best
      }
      return cur.size > best.size ? cur : best
    }, null)
  }

  const { html: btnHtml, quality: selectedQuality } = chosenOption

  const token = btnHtml.match(/data-token="([^"]+)"/)[1]
  const mergeNonce = btnHtml.match(/data-merge-nonce="([^"]+)"/)[1]
  const mergeId = btnHtml.match(/data-merge-id="([^"]+)"/)[1]
  const title = btnHtml.match(/data-title="([^"]+)"/)[1]

  const streamForm = new FormData()
  streamForm.append('action', 'yt1_resolve_streams')
  streamForm.append('nonce', mergeNonce)
  streamForm.append('token', token)
  streamForm.append('quality', selectedQuality)

  const streamRes = await fetch('https://yt1d.io/wp-admin/admin-ajax.php', {
    method: 'POST',
    headers: {
      ...baseHeaders,
      ...streamForm.getHeaders(),
      'origin': 'https://yt1d.io',
      'referer': 'https://yt1d.io/results/'
    },
    body: streamForm
  })

  const streamJson = await streamRes.json()
  if (!streamJson.success) throw new Error('No se pudo resolver los streams del media')

  const videoUrl = streamJson.data.video_url
  const audioUrl = streamJson.data.audio_url

  let requestData

  if (targetMode === 'video') {
    requestData = {
      id: `${mergeId}_${selectedQuality}`,
      ttl: 3600000,
      inputs: [
        { url: videoUrl, ext: 'mp4', chunkDownload: { type: 'header', size: 52428800, concurrency: 3 } },
        { url: audioUrl, ext: 'm4a' }
      ],
      output: {
        ext: 'mp4',
        downloadName: `${title}_${selectedQuality}.mp4`,
        chunkUpload: { size: 209715200, concurrency: 3 }
      },
      operation: { type: 'replace_audio_in_video' }
    }
  } else {
    requestData = {
      id: `${mergeId}_MP3`,
      ttl: 3600000,
      inputs: [{ url: audioUrl, ext: 'm4a' }],
      output: {
        ext: 'mp3',
        downloadName: `${title}_MP3.mp3`,
        chunkUpload: { size: 209715200, concurrency: 3 }
      },
      operation: { type: 'no_process' }
    }
  }

  const mergeForm = new FormData()
  mergeForm.append('action', 'process_video_merge')
  mergeForm.append('nonce', mergeNonce)
  mergeForm.append('request_data', JSON.stringify(requestData))

  const mergeRes = await fetch('https://yt1d.io/wp-admin/admin-ajax.php', {
    method: 'POST',
    headers: {
      ...baseHeaders,
      ...mergeForm.getHeaders(),
      'origin': 'https://yt1d.io',
      'referer': 'https://yt1d.io/results/'
    },
    body: mergeForm
  })

  const mergeJson = await mergeRes.json()
  const mergeStatus = mergeJson.data?.result?.status

  if (!mergeJson.success || !['queued', 'already_exists'].includes(mergeStatus)) {
    throw new Error('No se pudo encolar la tarea de renderizado')
  }

  const statusUrl = mergeJson.data.result.monitor.http

  const maxPolls = 100 // ~5 minutos maximo (100 x 3s)
  for (let i = 0; i < maxPolls; i++) {
    await delay(3000)
    const statusRes = await fetch(statusUrl, { headers: baseHeaders })
    const statusJson = await statusRes.json()
    const st = statusJson.result?.status

    if (st === 'done') {
      return {
        success: true,
        type: targetMode,
        title,
        quality: selectedQuality,
        format: targetMode === 'video' ? 'mp4' : 'mp3',
        original_url: targetMode === 'video' ? videoUrl : audioUrl,
        download_url: statusJson.result.output.url
      }
    }

    if (st === 'failed' || st === 'error') {
      throw new Error('El servidor fallo al procesar el render')
    }
  }

  throw new Error('Timeout: el render tardo demasiado')
}

async function getQualities(url) {
  const data = await checkQualities(url)
  return {
    video: data.video.map(({ html, ...rest }) => rest),
    audio: data.audio.map(({ html, ...rest }) => rest)
  }
}

async function ytmp4(url, quality = null) {
  return processDownload(url, 'video', quality)
}

async function ytmp3(url, quality = null) {
  return processDownload(url, 'audio', quality)
}

module.exports = function (app) {

  // ─── Cache 5 minutos (solo para /qualities, las descargas no se cachean por el polling largo) ───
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

  // GET /download/ytqualities?url=...
  app.get('/download/ytqualities', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await getQualities(url)

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /download/ytmp4?url=...&quality=720p
  app.get('/download/ytmp44', async (req, res) => {
    try {
      const { url, quality } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const data = await ytmp4(url, quality || null)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /download/ytmp3?url=...&quality=128kbps
  app.get('/download/ytmp33', async (req, res) => {
    try {
      const { url, quality } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const data = await ytmp3(url, quality || null)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
