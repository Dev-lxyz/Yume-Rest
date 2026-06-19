const axios = require('axios')

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
}

// ─── Fuente 1: YTDown.to ──────────────────────────────────────
async function ytdown(url, type) {
  try {
    const step1 = await axios.post(
      'https://app.ytdown.to/proxy.php',
      `url=${encodeURIComponent(url)}`,
      {
        headers: {
          ...HEADERS,
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'Origin': 'https://app.ytdown.to',
          'Referer': 'https://app.ytdown.to/id2/',
          'X-Requested-With': 'XMLHttpRequest',
        },
        timeout: 20000,
      }
    )

    const videoInfo = step1.data
    if (!videoInfo.api || videoInfo.api.status !== 'ok')
      throw new Error('No se pudo obtener info del video')

    const { title, mediaItems } = videoInfo.api
    const videos = mediaItems.filter(v => v.type === 'Video')
    const audios = mediaItems.filter(v => v.type === 'Audio')
    const target = type === 'mp3' ? audios[0] : videos[0]

    if (!target) throw new Error('Formato no disponible')

    const step2 = await axios.post(
      'https://app.ytdown.to/proxy.php',
      `url=${encodeURIComponent(target.mediaUrl)}`,
      {
        headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded', 'Origin': 'https://app.ytdown.to', 'Referer': 'https://app.ytdown.to/id2/' },
        timeout: 20000,
      }
    )

    const data = step2.data

    return {
      status: true,
      source: 'YTDown.to',
      result: {
        title,
        type,
        url: data.api.fileUrl,
        filename: data.api.fileName,
        size: data.api.fileSize,
      },
    }
  } catch (error) {
    return { status: false, error: error.message }
  }
}

// ─── Fuente 2: TikTok (tikwm) ──────────────────────────────────
async function tiktokDl(url, type) {
  try {
    const { data } = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`, {
      headers: HEADERS,
      timeout: 15000,
    })

    if (data.code !== 0) throw new Error(data.msg || 'Error TikTok')

    const v = data.data
    const isAudio = type === 'mp3'

    return {
      status: true,
      source: 'TikWM',
      result: {
        title: v.title || 'TikTok Video',
        type: isAudio ? 'mp3' : 'mp4',
        url: isAudio ? v.music : (v.hdplay || v.play),
        filename: `${(v.title || 'tiktok').replace(/[^a-zA-Z0-9]/g, '_').substring(0, 50)}.${isAudio ? 'mp3' : 'mp4'}`,
        size: 'Unknown',
      },
    }
  } catch (error) {
    return { status: false, error: error.message }
  }
}

// ─── Fuente 3: Instagram (igram-style) ─────────────────────────
async function instagramDl(url) {
  try {
    const { data } = await axios.get('https://api.tikmate.app/api/lookup', {
      params: { url },
      headers: HEADERS,
      timeout: 15000,
    })

    if (!data?.url) throw new Error('Gagal Instagram')

    return {
      status: true,
      source: 'Instagram',
      result: {
        title: data.title || 'Instagram Media',
        type: 'mp4',
        url: data.url,
        filename: `${(data.title || 'instagram').replace(/[^a-zA-Z0-9]/g, '_')}.mp4`,
        size: data.size || 'Unknown',
      },
    }
  } catch (error) {
    return { status: false, error: error.message }
  }
}

// ─── Endpoint con fallback chain ───────────────────────────────
module.exports = function (app) {

  // GET /download/universal?url=...&type=mp4
  app.get('/yt', async (req, res) => {
    try {
      const { url, type = 'mp4' } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url=',
        })

      const fmt = type.toLowerCase()
      const isTikTok = url.includes('tiktok.com')
      const isInstagram = url.includes('instagram.com')
      const isYouTube = url.includes('youtube.com') || url.includes('youtu.be')

      const attempts = []

      if (isTikTok) attempts.push(() => tiktokDl(url, fmt))
      else if (isInstagram) attempts.push(() => instagramDl(url))
      else if (isYouTube) attempts.push(() => ytdown(url, fmt))
      else {
        // Si no detecta plataforma, intenta todas
        attempts.push(() => ytdown(url, fmt), () => tiktokDl(url, fmt), () => instagramDl(url))
      }

      for (const attempt of attempts) {
        const result = await attempt()
        if (result.status) return res.json(result)
      }

      return res.status(500).json({
        status: false,
        message: 'Todos los métodos fallaron — la URL puede no ser soportada',
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}