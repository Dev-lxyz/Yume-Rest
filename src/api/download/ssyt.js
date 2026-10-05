/*
 * SSYouTube Downloader
 * Base  : https://ssyoutube.com
 * Route : GET /download/ssyoutube
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const CONFIG = {
    BASE_URL: 'https://ssyoutube.com',
    API: {
      CONVERT: '/api/convert'
    },
    SECRETS: {
      SALT: '384d5028ee4a399f6cae0175025a1708aa924fc0ccb08be1aa359cd856dd1639',
      FIXED_TS: '1765962059039'
    },
    HEADERS: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'Origin': 'https://ssyoutube.com',
      'Referer': 'https://ssyoutube.com/'
    }
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function generateSignature(url, timestamp) {
    return crypto.createHash('sha256').update(url + timestamp + CONFIG.SECRETS.SALT).digest('hex')
  }

  function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return 'Unknown'
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return parseFloat((bytes / Math.pow(1024, i)).toFixed(2)) + ' ' + sizes[i]
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  async function ssyoutube(videoUrl, filter) {
    if (!videoUrl || (!videoUrl.includes('youtube.com') && !videoUrl.includes('youtu.be'))) {
      throw new Error('URL no válida. Usa una URL de YouTube.')
    }

    const currentTs = Date.now().toString()
    const signature = generateSignature(videoUrl, currentTs)

    const payload = new URLSearchParams({
      sf_url: videoUrl,
      ts: currentTs,
      _ts: CONFIG.SECRETS.FIXED_TS,
      _tsc: '0',
      _s: signature
    }).toString()

    const res = await client.post(CONFIG.BASE_URL + CONFIG.API.CONVERT, payload, {
      headers: CONFIG.HEADERS
    })

    const data = safeJson(res.data)
    if (!data || !data.url) {
      throw new Error('No se pudieron obtener datos. El servidor puede estar bloqueando la request.')
    }

    let downloads = []

    if (Array.isArray(data.url)) {
      downloads = data.url
        .filter(item => !item.no_audio)
        .map(item => ({
          quality: item.quality || item.subname || null,
          format: item.ext || null,
          size: formatSize(item.filesize),
          filesize: item.filesize || null,
          url: item.url,
          audio: item.audio ?? null
        }))
    }

    // Filtros opcionales
    if (filter === 'audio') {
      downloads = downloads.filter(d => d.audio === true || ['m4a', 'opus', 'mp3', 'webm'].includes((d.format || '').toLowerCase()))
    } else if (filter === 'video') {
      downloads = downloads.filter(d => d.audio === false || ['mp4'].includes((d.format || '').toLowerCase()))
    } else if (filter === 'muxed') {
      downloads = downloads.filter(d => d.audio === undefined && (d.format || '').toLowerCase() === 'mp4')
    }

    return {
      meta: {
        id: data.id || null,
        title: data.meta?.title || null,
        duration: data.meta?.duration || null,
        thumbnail: data.thumb || null
      },
      downloads,
      total: downloads.length,
      all_downloads: data.url?.length || 0
    }
  }

  // ============================
  //  GET /download/ssyoutube
  // ============================
  app.get('/download/ssyoutube', async (req, res) => {
    try {
      const { url, filter } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await ssyoutube(url, filter)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (error) {
      res.json({
        status: false,
        message: error.message
      })
    }
  })

}