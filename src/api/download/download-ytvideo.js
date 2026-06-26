const axios = require('axios')
const { execFile } = require('child_process')
const { writeFile, unlink, readFile, mkdir } = require('fs/promises')
const { tmpdir } = require('os')
const { join } = require('path')
const { randomBytes } = require('crypto')
const { existsSync } = require('fs')

const API_KEY = 'AIzaSyA8eiZmM1FaDVjRy-df2KTyQ_vz_yYM39w'
const SEARCH_URL = `https://youtubei.googleapis.com/youtubei/v1/search?key=${API_KEY}`
const PLAYER_URL = `https://youtubei.googleapis.com/youtubei/v1/player?key=${API_KEY}`
const UA = 'com.google.android.youtube/20.10.41(Linux; U; Android 16; en_US; sdk_gphone16k_x86_64 Build/BE4B.251210.005) gzip'

const FILES_DIR = join(process.cwd(), 'files')

// ─── Helpers ─────────────────────────────────────────────────
function buildContext() {
  return {
    client: {
      clientName: 'ANDROID',
      clientVersion: '20.10.41',
      androidSdkVersion: 36,
      osName: 'Android',
      osVersion: '16',
      platform: 'MOBILE',
      hl: 'en',
      gl: 'US',
      utcOffsetMinutes: 0,
    },
  }
}

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    'User-Agent': UA,
    'Accept-Language': 'en-US',
    'X-Goog-Api-Format-Version': '2',
  }
}

function safeName(title) {
  return (title || 'video').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').slice(0, 80).trim()
}

// ─── Search ──────────────────────────────────────────────────
function extractVideo(renderer) {
  const title = (renderer.title?.runs || []).map(r => r.text).join('') || renderer.title?.simpleText || ''
  const channel = renderer.longBylineText?.runs?.[0]?.text
    || renderer.shortBylineText?.runs?.[0]?.text
    || renderer.ownerText?.runs?.[0]?.text
    || ''
  return {
    id: renderer.videoId,
    title,
    channel,
    length: renderer.lengthText?.simpleText || '',
    views: renderer.viewCountText?.simpleText || '',
    url: `https://www.youtube.com/watch?v=${renderer.videoId}`,
    thumbnail: `https://i.ytimg.com/vi/${renderer.videoId}/hqdefault.jpg`,
  }
}

function findVideoRenderers(data) {
  const results = []
  const sl = data.contents?.sectionListRenderer
  if (!sl) return results
  for (const section of sl.contents || []) {
    for (const item of section.itemSectionRenderer?.contents || []) {
      if (item.compactVideoRenderer) results.push(item.compactVideoRenderer)
      if (item.videoRenderer) results.push(item.videoRenderer)
    }
  }
  return results
}

async function search(query) {
  const { data } = await axios.post(SEARCH_URL, {
    context: buildContext(),
    query,
  }, { headers: getHeaders(), timeout: 20000 })

  return findVideoRenderers(data).map(extractVideo)
}

// ─── Player ──────────────────────────────────────────────────
async function getStreamingData(videoId) {
  const { data } = await axios.post(PLAYER_URL, {
    context: buildContext(),
    videoId,
    playbackContext: {
      contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS' },
    },
  }, { headers: getHeaders(), timeout: 20000 })

  return {
    title: data.videoDetails?.title || videoId,
    author: data.videoDetails?.author || '',
    lengthSeconds: data.videoDetails?.lengthSeconds || '',
    thumbnail: data.videoDetails?.thumbnail?.thumbnails?.slice(-1)[0]?.url || null,
    streamingData: data.streamingData || {},
  }
}

function pickFormats(streamingData, quality = '360') {
  const formats = streamingData.formats || []
  const adaptive = streamingData.adaptiveFormats || []

  // Formato combinado (video+audio en uno)
  const combined = formats.find(f => f.itag === 18)
  if (combined) return { videoUrl: combined.url, audioUrl: null, combined: true }

  // Seleccionar calidad de video
  const heightMap = { '144': 144, '240': 240, '360': 360, '480': 480, '720': 720, '1080': 1080 }
  const targetHeight = heightMap[quality] || 360

  const videoFormats = adaptive
    .filter(f => f.mimeType?.includes('video/mp4'))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))

  const video = videoFormats.find(f => f.height === targetHeight)
    || videoFormats.find(f => f.height <= targetHeight)
    || videoFormats[videoFormats.length - 1]

  const audio = adaptive
    .filter(f => f.mimeType?.includes('audio/mp4'))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0]

  if (!video) throw new Error('No se encontró formato de video')

  return { videoUrl: video.url, audioUrl: audio?.url || null, combined: false, height: video.height }
}

// ─── Download buffer ──────────────────────────────────────────
async function downloadBuffer(url) {
  const { data } = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 300000,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
  })
  return Buffer.from(data)
}

// ─── FFmpeg merge ─────────────────────────────────────────────
function mergeWithFfmpeg(videoBuf, audioBuf) {
  return new Promise(async (resolve, reject) => {
    const id = randomBytes(6).toString('hex')
    const tmpVid = join(tmpdir(), `yt_${id}_v.mp4`)
    const tmpAud = join(tmpdir(), `yt_${id}_a.mp4`)
    const tmpOut = join(tmpdir(), `yt_${id}.mp4`)

    try {
      await writeFile(tmpVid, videoBuf)
      await writeFile(tmpAud, audioBuf)

      execFile('ffmpeg', [
        '-i', tmpVid,
        '-i', tmpAud,
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-movflags', '+faststart',
        '-y', tmpOut,
      ], async (err) => {
        try {
          if (err) return reject(new Error('FFmpeg error: ' + err.message))
          const merged = await readFile(tmpOut)
          resolve(merged)
        } finally {
          unlink(tmpVid).catch(() => {})
          unlink(tmpAud).catch(() => {})
          unlink(tmpOut).catch(() => {})
        }
      })
    } catch (e) {
      unlink(tmpVid).catch(() => {})
      unlink(tmpAud).catch(() => {})
      reject(e)
    }
  })
}

// ─── Endpoints ────────────────────────────────────────────────
module.exports = function (app) {

  // Asegurar /files
  mkdir(FILES_DIR, { recursive: true }).catch(() => {})

  // 🔍 SEARCH
  // GET /yt/search?q=amorfoda&limit=10
  app.get('/yt/search', async (req, res) => {
    try {
      const { q, limit = '10' } = req.query
      if (!q) return res.status(400).json({ status: false, message: 'Falta ?q=' })

      const results = await search(q)
      const lim = Math.min(parseInt(limit) || 10, 20)

      return res.json({
        status: true,
        query: q,
        total: results.slice(0, lim).length,
        results: results.slice(0, lim),
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 📖 INFO
  // GET /yt/info?id=dQw4w9WgXcQ
  app.get('/yt/info', async (req, res) => {
    try {
      const { id } = req.query
      if (!id) return res.status(400).json({ status: false, message: 'Falta ?id=' })

      const info = await getStreamingData(id)
      const formats = [
        ...(info.streamingData.formats || []),
        ...(info.streamingData.adaptiveFormats || []),
      ].map(f => ({
        itag: f.itag,
        mimeType: f.mimeType,
        quality: f.qualityLabel || f.audioQuality || null,
        height: f.height || null,
        bitrate: f.bitrate || null,
        size: f.contentLength ? (parseInt(f.contentLength) / 1024 / 1024).toFixed(2) + ' MB' : null,
      }))

      return res.json({
        status: true,
        id,
        title: info.title,
        author: info.author,
        duration: info.lengthSeconds + 's',
        thumbnail: info.thumbnail,
        formats,
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // ⬇️ DOWNLOAD VIDEO (guarda en /files)
  // GET /yt/download?id=dQw4w9WgXcQ&quality=360
  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { id, quality = '360' } = req.query
      if (!id) return res.status(400).json({ status: false, message: 'Falta ?id=' })

      const validQ = ['144', '240', '360', '480', '720', '1080']
      if (!validQ.includes(quality))
        return res.status(400).json({
          status: false,
          message: `Quality inválida. Disponibles: ${validQ.join(', ')}`,
        })

      const info = await getStreamingData(id)
      const { videoUrl, audioUrl, combined, height } = pickFormats(info.streamingData, quality)

      let finalBuf

      if (combined || !audioUrl) {
        finalBuf = await downloadBuffer(videoUrl)
      } else {
        const [videoBuf, audioBuf] = await Promise.all([
          downloadBuffer(videoUrl),
          downloadBuffer(audioUrl),
        ])
        finalBuf = await mergeWithFfmpeg(videoBuf, audioBuf)
      }

      const fileName = `${randomBytes(10).toString('hex')}.mp4`
      const filePath = join(FILES_DIR, fileName)
      await writeFile(filePath, finalBuf)

      const baseUrl = `${req.protocol}://${req.get('host')}`

      return res.json({
        status: true,
        title: info.title,
        author: info.author,
        duration: info.lengthSeconds + 's',
        thumbnail: info.thumbnail,
        quality: height ? height + 'p' : quality + 'p',
        size: (finalBuf.length / 1024 / 1024).toFixed(2) + ' MB',
        download: `${baseUrl}/files/${fileName}`,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 🎵 DOWNLOAD AUDIO (MP4 audio stream)
  // GET /yt/audio?id=dQw4w9WgXcQ
  app.get('/yt/audio', async (req, res) => {
    try {
      const { id } = req.query
      if (!id) return res.status(400).json({ status: false, message: 'Falta ?id=' })

      const info = await getStreamingData(id)
      const adaptive = info.streamingData.adaptiveFormats || []

      const audio = adaptive
        .filter(f => f.mimeType?.includes('audio/mp4'))
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0]

      if (!audio) throw new Error('No se encontró formato de audio')

      const buf = await downloadBuffer(audio.url)
      const fileName = `${randomBytes(10).toString('hex')}.m4a`
      const filePath = join(FILES_DIR, fileName)
      await writeFile(filePath, buf)

      const baseUrl = `${req.protocol}://${req.get('host')}`

      return res.json({
        status: true,
        title: info.title,
        author: info.author,
        duration: info.lengthSeconds + 's',
        thumbnail: info.thumbnail,
        size: (buf.length / 1024 / 1024).toFixed(2) + ' MB',
        download: `${baseUrl}/files/${fileName}`,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}