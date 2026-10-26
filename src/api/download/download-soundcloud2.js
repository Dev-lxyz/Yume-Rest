const axios = require('axios')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { exec } = require('child_process')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36'
const HEADERS = {
  'User-Agent': UA,
  'Referer': 'https://soundcloud.com/',
  'Origin': 'https://soundcloud.com'
}

const FALLBACK_CLIENT_ID = 'iFagfuAuwkp6GbI6M6rA7UMw4LOdqC95'
let cachedClientId = null
let cacheExpiry = 0

async function getClientID() {
  if (cachedClientId && Date.now() < cacheExpiry) return cachedClientId
  try {
    const { data: html } = await axios.get('https://soundcloud.com', {
      headers: HEADERS, timeout: 15000
    })
    const scriptUrls = [...html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"']+\.js/g)].map(m => m[0])
    for (const url of scriptUrls.slice(-12).reverse()) {
      try {
        const { data: js } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
        const match = js.match(/,client_id:"([a-zA-Z0-9]{32})"/) || js.match(/client_id\s*[:=]\s*["']?([a-zA-Z0-9]{32})/)
        if (match) {
          cachedClientId = match[1]
          cacheExpiry = Date.now() + 48 * 60 * 60 * 1000
          return cachedClientId
        }
      } catch {}
    }
  } catch (e) {
    console.warn('SC client_id fallback:', e.message)
  }
  cachedClientId = FALLBACK_CLIENT_ID
  cacheExpiry = Date.now() + 48 * 60 * 60 * 1000
  return cachedClientId
}

async function fetchText(url) {
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 30000, responseType: 'text' })
  return data
}

async function fetchBuffer(url) {
  const { data } = await axios.get(url, {
    headers: HEADERS,
    timeout: 30000,
    responseType: 'arraybuffer',
    maxRedirects: 5
  })
  return Buffer.from(data)
}

async function resolveTrack(url, client_id) {
  const { data } = await axios.get(`https://api-v2.soundcloud.com/resolve`, {
    headers: HEADERS,
    params: { url, client_id }
  })
  return data
}

async function resolveStreamUrl(transcodingUrl, trackAuthorization, client_id) {
  const { data } = await axios.get(transcodingUrl, {
    headers: HEADERS,
    params: { client_id, track_authorization: trackAuthorization }
  })
  return data.url
}

async function downloadHlsSegments(streamUrl, tmpDir) {
  let m3u8 = await fetchText(streamUrl)
  let base = streamUrl.substring(0, streamUrl.lastIndexOf('/') + 1)
  let initUrl = null
  let mediaPlaylist = m3u8
  let mediaBase = base

  if (m3u8.includes('#EXT-X-STREAM-INF')) {
    const child = m3u8.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).pop()
    const childAbs = child.startsWith('http') ? child : base + child
    mediaPlaylist = await fetchText(childAbs)
    mediaBase = childAbs.substring(0, childAbs.lastIndexOf('/') + 1)
  }

  const initMatch = mediaPlaylist.match(/#EXT-X-MAP:URI="([^"]+)"/)
  if (initMatch) {
    const raw = initMatch[1]
    initUrl = raw.startsWith('http') ? raw : mediaBase + raw
  }

  const segs = mediaPlaylist
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(l => l.startsWith('http') ? l : mediaBase + l)

  const bufs = []
  if (initUrl) bufs.push(await fetchBuffer(initUrl))
  for (const seg of segs) bufs.push(await fetchBuffer(seg))

  const combined = path.join(tmpDir, 'combined.mp4')
  fs.writeFileSync(combined, Buffer.concat(bufs))
  return { combined, hasInit: !!initUrl, segCount: segs.length }
}

function runFfmpeg(input, output, attempt = 1) {
  return new Promise(resolve => {
    let cmd
    if (attempt === 1) {
      cmd = `ffmpeg -y -hide_banner -loglevel error -i "${input}" -vn -c:a aac -b:a 192k "${output}"`
    } else if (attempt === 2) {
      cmd = `ffmpeg -y -hide_banner -loglevel error -i "${input}" -vn -c:a copy "${output}"`
    } else {
      cmd = `ffmpeg -y -hide_banner -loglevel error -i "${input}" -vn -c:a aac -b:a 128k -f mp4 "${output}"`
    }
    exec(cmd, { maxBuffer: 1024 * 1024 * 20 }, (err, _, stderr) => {
      if (err) return resolve({ ok: false, stderr })
      resolve({ ok: true, stderr })
    })
  })
}

module.exports = function (app) {
  app.get('/download/soundcloud/v2', async (req, res) => {
    const tmpDir = path.join(process.cwd(), 'tmp', 'sc_' + Date.now())
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta el parámetro url' })
      if (!/soundcloud\.com/i.test(url)) return res.status(400).json({ status: false, error: 'URL de SoundCloud inválida' })

      const client_id = await getClientID()
      const track = await resolveTrack(url, client_id)

      if (!track.media?.transcodings?.length) {
        return res.status(404).json({ status: false, message: 'Track sin transcodings disponibles' })
      }

      const hls = track.media.transcodings.find(t => t.format.protocol === 'hls')
      const progressive = track.media.transcodings.find(t => t.format.protocol === 'progressive')
      const chosen = hls || progressive

      const streamUrl = await resolveStreamUrl(chosen.url, track.track_authorization, client_id)

      fs.mkdirSync(tmpDir, { recursive: true })

      let finalBuffer
      let ext
      let mime

      if (chosen.format.protocol === 'progressive') {
        finalBuffer = await fetchBuffer(streamUrl)
        ext = 'mp3'
        mime = 'audio/mpeg'
      } else {
        const { combined } = await downloadHlsSegments(streamUrl, tmpDir)
        const outFile = path.join(tmpDir, 'out.m4a')

        let result = await runFfmpeg(combined, outFile, 1)
        if (!result.ok) result = await runFfmpeg(combined, outFile, 2)
        if (!result.ok) result = await runFfmpeg(combined, outFile, 3)

        if (!result.ok) {
          return res.status(500).json({
            status: false,
            message: 'FFmpeg falló al convertir',
            stderr: result.stderr?.slice(-800)
          })
        }

        finalBuffer = fs.readFileSync(outFile)
        ext = 'm4a'
        mime = 'audio/mp4'
      }

      const filesDir = path.join(process.cwd(), 'files')
      if (!fs.existsSync(filesDir)) fs.mkdirSync(filesDir, { recursive: true })
      const fileName = crypto.randomBytes(5).toString('hex') + '.' + ext
      const filePath = path.join(filesDir, fileName)
      fs.writeFileSync(filePath, finalBuffer)

      res.json({
        status: true,
        result: {
          id: track.id,
          title: track.title,
          author: track.user?.username,
          author_url: track.user?.permalink_url,
          duration: track.duration,
          artwork: track.artwork_url ? track.artwork_url.replace('-large', '-t500x500') : null,
          permalink: track.permalink_url,
          format: ext,
          mimetype: mime,
          size: finalBuffer.length,
          download_url: `${req.protocol}://${req.get('host')}/files/${fileName}`
        }
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.response?.data || e.message
      })
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
    }
  })
}