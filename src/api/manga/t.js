module.exports = function (app) {

  const BASE = 'https://cnv.cx/v2'
  const HEADERS = {
    'Origin': 'https://frame.y2meta-uk.com',
    'Referer': 'https://frame.y2meta-uk.com/',
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  }

  async function getKey() {
    const res = await fetch(`${BASE}/sanity/key`, { headers: HEADERS })
    const data = await res.json()
    return data.key
  }

  async function search(query) {
    const form = new FormData()
    form.append('search_query', query)
    const res = await fetch('https://search.nnmn.store/', {
      method: 'POST',
      headers: {
        'Origin': 'https://v20.www-y2mate.com',
        'Referer': 'https://v20.www-y2mate.com/'
      },
      body: form
    })
    return res.json()
  }

  async function convertMp3(link, audioBitrate = '320') {
    const key = await getKey()
    const params = new URLSearchParams({
      link, format: 'mp3', audioBitrate,
      videoQuality: '720', filenameStyle: 'pretty', vCodec: 'h264'
    })
    const res = await fetch(`${BASE}/converter`, {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded', 'Key': key },
      body: params.toString()
    })
    return res.json()
  }

  async function convertMp4(link) {
    const qualities = ['2160', '1440', '1080', '720', '480', '360']
    const key = await getKey()
    for (const q of qualities) {
      const params = new URLSearchParams({
        link, format: 'mp4', audioBitrate: '320',
        videoQuality: q, filenameStyle: 'pretty', vCodec: 'h264'
      })
      const res = await fetch(`${BASE}/converter`, {
        method: 'POST',
        headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded', 'Key': key },
        body: params.toString()
      })
      const data = await res.json()
      if (data.status === 'tunnel') return { ...data, quality: `${q}p` }
    }
    throw new Error('No hay calidad MP4 disponible')
  }

  // GET /search/y2mate?q=...
  app.get('/search/y2mate', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, error: 'Falta parametro ?q=' })

      const data = await search(q)
      res.json({ status: true, ...data })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/y2mate?url=...
  app.get('/download/y2mate', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const [mp3, mp4] = await Promise.all([
        convertMp3(url).catch(e => ({ error: e.message })),
        convertMp4(url).catch(e => ({ error: e.message }))
      ])

      res.json({
        status: true,
        url,
        mp3: {
          filename: mp3.filename ?? null,
          url:      mp3.url      ?? null,
          error:    mp3.error    ?? null
        },
        mp4: {
          filename: mp4.filename ?? null,
          quality:  mp4.quality  ?? null,
          url:      mp4.url      ?? null,
          error:    mp4.error    ?? null
        }
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/y2mate/mp3?url=...&bitrate=320
  app.get('/download/y2mate/mp3', async (req, res) => {
    try {
      const { url, bitrate = '320' } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await convertMp3(url, bitrate)
      res.json({ status: true, filename: data.filename ?? null, url: data.url ?? null })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/y2mate/mp4?url=...
  app.get('/download/y2mate/mp4', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await convertMp4(url)
      res.json({ status: true, filename: data.filename ?? null, quality: data.quality ?? null, url: data.url ?? null })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}