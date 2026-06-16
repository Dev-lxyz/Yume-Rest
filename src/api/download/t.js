const axios = require('axios')
const crypto = require('crypto')

// ─── Calidades disponibles ───────────────────────────────────
const MP3_QUALITIES = ['64', '96', '128', '192', '256', '320']
const MP4_QUALITIES = ['240', '360', '480', '720', '1080']

// ─── Helpers ─────────────────────────────────────────────────
function encodeUrl(url) {
  return url.split('').reverse().map(c => c.charCodeAt(0)).join(',')
}

function generateHash() {
  return crypto.randomBytes(16).toString('hex')
}

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:149.0) Gecko/20100101 Firefox/149.0',
  'Origin': 'https://ogmp3.com',
  'Referer': 'https://ogmp3.com/anx/',
}

// ─── Scraper ─────────────────────────────────────────────────
async function downloadYouTube(url, format = 'mp3', quality = '256') {
  const isMP4 = format === 'mp4'

  // 1. Init
  const initUrl = `https://api3.apiapi2.lat/${generateHash()}/init/${encodeUrl(url)}/${generateHash()}/`
  const { data: initData } = await axios.post(initUrl, {
    data: "iuuqr;..xntut/cd.e{rtD4tfyg5>rh<R6W{bH6BpCqQfR9k",
    format: isMP4 ? "1" : "0",
    referer: "https://ogmp3.com/anx/",
    mp3Quality: isMP4 ? "256" : quality,
    mp4Quality: isMP4 ? quality : "720",
    userTimeZone: "360",
  }, {
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    timeout: 20000,
  })

  const { i, t: title, thumb } = initData
  if (!i) throw new Error('No se pudo obtener el ID de descarga')

  // 2. Obtener URL de descarga (sin guardar)
  const downloadUrl = `https://api3.apiapi2.lat/${generateHash()}/download/${i}/${generateHash()}/`

  return {
    title: title || 'Unknown',
    format,
    quality: quality + (isMP4 ? 'p' : 'k'),
    thumbnail: thumb || null,
    download: downloadUrl,
  }
}

// ─── Endpoints ───────────────────────────────────────────────
module.exports = function (app) {

  // 📋 Calidades disponibles
  // GET /download/youtube/qualities
  app.get('/download/youtube/qualities', (req, res) => {
    return res.json({
      status: true,
      mp3: MP3_QUALITIES.map(q => q + 'k'),
      mp4: MP4_QUALITIES.map(q => q + 'p'),
    })
  })

  // 🎵🎬 Descargar
  // GET /download/youtube?url=...&format=mp3&quality=256
  app.get('/download/youtube', async (req, res) => {
    try {
      const { url, format = 'mp3', quality } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url=',
        })

      const fmt = format.toLowerCase()
      if (!['mp3', 'mp4'].includes(fmt))
        return res.status(400).json({
          status: false,
          message: 'Format inválido. Usa: mp3 o mp4',
        })

      const defaultQuality = fmt === 'mp3' ? '256' : '720'
      const selectedQuality = quality || defaultQuality
      const validList = fmt === 'mp3' ? MP3_QUALITIES : MP4_QUALITIES

      if (!validList.includes(selectedQuality))
        return res.status(400).json({
          status: false,
          message: `Calidad inválida para ${fmt}. Disponibles: ${validList.map(q => q + (fmt === 'mp3' ? 'k' : 'p')).join(', ')}`,
        })

      const result = await downloadYouTube(url, fmt, selectedQuality)

      return res.json({
        status: true,
        title: result.title,
        format: result.format,
        quality: result.quality,
        thumbnail: result.thumbnail,
        download: result.download,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}