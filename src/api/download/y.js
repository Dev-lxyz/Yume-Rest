/**
 *   NAMA SCRAPE  :: YOUTUBE DOWNLOADER
 *   [•] PEMBUAT      :: DEFAN
 *   [•] WEB          :: soonex.biz.id
 *   [•] BASIS        :: ytdl.y2mp3.co
 */

const https = require('https')

const VIDEO_OPTIONS = [
  { label: 'MP4 1080P', format: 'mp4', quality: '1080p' },
  { label: 'MP4 720P',  format: 'mp4', quality: '720p'  },
  { label: 'MP4 480P',  format: 'mp4', quality: '480p'  },
  { label: 'MP4 360P',  format: 'mp4', quality: '360p'  },
  { label: 'MP4 144P',  format: 'mp4', quality: '144p'  },
]

const AUDIO_OPTIONS = [
  { label: 'MP3 320kbps', format: 'mp3', quality: '320kbps' },
  { label: 'MP3 192kbps', format: 'mp3', quality: '192kbps' },
  { label: 'MP3 128kbps', format: 'mp3', quality: '128kbps' },
  { label: 'MP3 64kbps',  format: 'mp3', quality: '64kbps'  },
  { label: 'M4A',         format: 'm4a', quality: '128kbps' },
]

function normalizeUrl(url) {
  try {
    const u = new URL(url)
    if (u.hostname === 'youtu.be') {
      return 'https://www.youtube.com/watch?v=' + u.pathname.slice(1)
    }
    return 'https://www.youtube.com/watch?v=' + u.searchParams.get('v')
  } catch (e) {
    return url
  }
}

function request(options, body) {
  return new Promise(function (resolve, reject) {
    const req = https.request(options, function (res) {
      let data = ''
      res.on('data', function (chunk) { data += chunk })
      res.on('end', function () {
        try { resolve(JSON.parse(data)) }
        catch (e) { resolve(data) }
      })
    })
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms) })
}

async function checkDMCA(url) {
  return request({
    hostname: 'dmca.ytmp3.gg',
    path: '/api/check?url=' + encodeURIComponent(url),
    method: 'GET',
    headers: { 'Accept': 'application/json' },
  })
}

async function getInfo(url) {
  return request({
    hostname: 'www.youtube.com',
    path: '/oembed?url=' + encodeURIComponent(normalizeUrl(url)) + '&format=json',
    method: 'GET',
    headers: { 'Accept': 'application/json' },
  })
}

async function startDownload(url, format, quality, type) {
  const body = JSON.stringify({ url: normalizeUrl(url), output: { type: type, format: format, quality: quality } })
  return request({
    hostname: 'ytdl.y2mp3.co',
    path: '/api/v2/download',
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    },
  }, body)
}

async function pollStatus(statusUrl) {
  const id = statusUrl.split('/').pop()
  let attempts = 0
  while (attempts < 30) {
    const result = await request({
      hostname: 'ytdl.y2mp3.co',
      path: '/api/status/' + id,
      method: 'GET',
      headers: { 'Accept': 'application/json' },
    })
    if (result.status === 'completed') return result
    if (result.status === 'failed') throw new Error('Gagal proses di server.')
    await sleep(3000)
    attempts++
  }
  throw new Error('Timeout menunggu hasil.')
}

async function processAll(url, options, type) {
  const results = []
  for (let i = 0; i < options.length; i++) {
    const opt = options[i]
    try {
      const dl = await startDownload(url, opt.format, opt.quality, type)
      if (!dl.statusUrl) {
        results.push({ format: opt.label, status: false, download_url: null })
        continue
      }
      const hasil = await pollStatus(dl.statusUrl)
      results.push({ format: opt.label, status: true, download_url: hasil.downloadUrl || null })
    } catch (e) {
      results.push({ format: opt.label, status: false, download_url: null })
    }
  }
  return results
}

async function ytdl(url, mode) {
  const dmca = await checkDMCA(url)
  if (dmca.blocked) {
    throw new Error('Video kena DMCA, tidak bisa didownload.')
  }

  const info = await getInfo(url)
  const options = mode === 'mp4' ? VIDEO_OPTIONS : AUDIO_OPTIONS
  const type = mode === 'mp4' ? 'video' : 'audio'
  const hasil = await processAll(url, options, type)

  return {
    judul: info.title || '-',
    channel: info.author_name || '-',
    thumbnail: info.thumbnail_url || '-',
    format: hasil,
  }
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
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

  // GET /download/ytdl?url=...&mode=mp4|mp3
  app.get('/ytdl', async (req, res) => {
    try {
      const { url, mode = 'mp4' } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!['mp4', 'mp3'].includes(mode)) return res.json({ status: false, message: '🍡 mode debe ser mp4 o mp3' })

      const key = `${url}|${mode}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await ytdl(url, mode)

      setCache(key, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
