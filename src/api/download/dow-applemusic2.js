const axios = require('axios')
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const { HttpsProxyAgent } = require('https-proxy-agent')

// ─── Asegurar carpeta files ──────────────────────────────────
const FILES_DIR = path.join(process.cwd(), 'files')
if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true })

// ─── Pool de proxies ─────────────────────────────────────────
const PROXIES = [
  '131.222.251.135:8080',
  '45.168.244.16:8080',
  '103.160.216.105:8080',
  '78.17.4.36:8080',
  '103.173.138.151:8080',
  '103.169.130.130:8080',
  '34.43.46.91:80',
  '45.159.79.101:3128',
  '34.43.46.91:443',
]

function makeAgent() {
  const proxy = PROXIES[Math.floor(Math.random() * PROXIES.length)]
  return new HttpsProxyAgent(`http://${proxy}`)
}

const BASE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
  'Accept': 'application/json, text/javascript, */*; q=0.01',
  'origin': 'https://aaplmusicdownloader.com',
  'referer': 'https://aaplmusicdownloader.com/',
  'sec-fetch-site': 'same-origin',
  'sec-fetch-mode': 'cors',
  'accept-language': 'id-ID,id;q=0.9,en-AU;q=0.8,en;q=0.7,en-US;q=0.6',
}

async function aapldown(url, quality = '320', baseUrl) {
  // 1. Cookie de sesión
  const init = await axios.get('https://aaplmusicdownloader.com/', {
    headers: BASE_HEADERS,
    httpsAgent: makeAgent(),
    timeout: 15000,
  })
  const cookies = init.headers['set-cookie']
  const cookieStr = cookies ? cookies.map(c => c.split(';')[0]).join('; ') : ''

  const reqHeaders = {
    ...BASE_HEADERS,
    'Cookie': cookieStr,
    'x-requested-with': 'XMLHttpRequest',
  }

  // 2. Metadata
  const { data: meta } = await axios.get(
    `https://aaplmusicdownloader.com/api/song_url.php?url=${encodeURIComponent(url)}`,
    { headers: reqHeaders, httpsAgent: makeAgent(), timeout: 15000 }
  )

  // 3. Link de descarga
  const swdData = new URLSearchParams({
    song_name: meta.name.replace(/['"]/g, ''),
    artist_name: meta.artist.replace(/['"]/g, ''),
    url: meta.url,
    token: 'none',
    zip_download: 'false',
    quality: quality === 'm4a' ? 'original' : quality,
  })

  const { data: swdRes } = await axios.post(
    'https://aaplmusicdownloader.com/api/composer/swd.php',
    swdData,
    {
      headers: { ...reqHeaders, 'Content-Type': 'application/x-www-form-urlencoded' },
      httpsAgent: makeAgent(),
      timeout: 20000,
    }
  )

  // 4. Procesar ID3 con ffmpeg (devuelve nombre del archivo procesado)
  const id3Data = new URLSearchParams({
    url: swdRes.dlink,
    name: meta.name,
    artist: meta.artist,
    album: meta.albumname,
    thumb: meta.thumb,
  })

  const { data: id3Filename } = await axios.post(
    'https://aaplmusicdownloader.com/api/composer/ffmpeg/saveid3.php',
    id3Data,
    {
      headers: { ...reqHeaders, 'Content-Type': 'application/x-www-form-urlencoded' },
      httpsAgent: makeAgent(),
      responseType: 'text',
      timeout: 20000,
    }
  )

  // 5. Descargar el archivo procesado por ffmpeg y guardarlo en /files
  const remoteAudioUrl = `https://aaplmusicdownloader.com/api/composer/ffmpeg/saved/${id3Filename.trim()}`

  const audioRes = await axios.get(remoteAudioUrl, {
    responseType: 'arraybuffer',
    httpsAgent: makeAgent(),
    timeout: 30000,
  })

  const ext = path.extname(id3Filename.trim()) || (quality === 'm4a' ? '.m4a' : '.mp3')
  const localName = crypto.randomBytes(16).toString('hex') + ext
  const localPath = path.join(FILES_DIR, localName)
  fs.writeFileSync(localPath, audioRes.data)

  return {
    title: meta.name,
    album: meta.albumname,
    artist: meta.artist,
    duration: meta.duration,
    quality,
    thumbnail: meta.thumb,
    download: {
      remote: remoteAudioUrl,
      local: `${baseUrl}/files/${localName}`,
    },
  }
}

module.exports = function (app) {

  app.get('/download/applemusic/v2', async (req, res) => {
    try {
      const { url, quality = '320' } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url=',
          qualities: ['64', '128', '192', '256', '320', 'm4a'],
        })

      const allowed = ['64', '128', '192', '256', '320', 'm4a']
      if (!allowed.includes(quality))
        return res.status(400).json({
          status: false,
          message: `Calidad inválida. Usa: ${allowed.join(', ')}`,
        })

      const baseUrl = `${req.protocol}://${req.get('host')}`
      const result = await aapldown(url, quality, baseUrl)

      return res.json({ status: true, result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}