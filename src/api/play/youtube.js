module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const BASE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
    'Accept-Language': 'es-ES,es;q=0.9',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
  }

  const axiosClient = axios.create({
    timeout: 15000,
    headers: BASE_HEADERS,
    maxRedirects: 5
  })

  const SAVE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/147.0.0.0 Mobile Safari/537.36',
    'Accept-Language': 'id-ID,id;q=0.9',
    'Sec-Ch-Ua': '"Chromium";v="147", "Not.A/Brand";v="8"',
    'Sec-Ch-Ua-Mobile': '?1',
    'Sec-Ch-Ua-Platform': '"Android"',
    'Origin': 'https://ytshortdown.com',
    'Referer': 'https://ytshortdown.com/'
  }

  function extractId(url) {
    const patterns = [
      /youtube\.com\/watch\?[^#]*?v=([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/
    ]

    return patterns.find(p => p.test(url))?.exec(url)?.[1] || null
  }

  function safeText(obj) {
    if (!obj) return ''
    if (typeof obj === 'string') return obj
    if (obj.simpleText) return obj.simpleText
    if (obj.runs) return obj.runs.map(v => v.text || '').join('')
    return ''
  }

  function formatNumber(num) {
    if (num === null || num === undefined) return null
    const clean = String(num).replace(/[^\d]/g, '')
    if (!clean) return null
    return Number(clean).toLocaleString('en-US')
  }

  function parseViews(str) {
    if (!str) return null
    const match = str.match(/[\d.,]+/)
    return match ? match[0] : null
  }

  function formatDate(date) {
    if (!date) return null
    const d = new Date(date)
    if (Number.isNaN(d.getTime())) return null

    return d.toLocaleDateString('es-PE', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    })
  }

  function extractJson(html, varName) {
    const match = html.match(new RegExp(`${varName}\\s*=\\s*`))
    if (!match) return null

    const start = html.indexOf('{', match.index + match[0].length)
    if (start === -1) return null

    let depth = 0
    let inString = false
    let escape = false

    for (let i = start; i < html.length; i++) {
      const c = html[i]

      if (inString) {
        if (escape) escape = false
        else if (c === '\\') escape = true
        else if (c === '"') inString = false
        continue
      }

      if (c === '"') inString = true
      else if (c === '{') depth++
      else if (c === '}' && --depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1))
        } catch {
          return null
        }
      }
    }

    return null
  }

  async function getContentLengthMB(url) {
    if (!url) return null

    try {
      const res = await axios.head(url, {
        maxRedirects: 5,
        timeout: 10000,
        headers: BASE_HEADERS,
        validateStatus: () => true
      })

      const len = Number(res.headers['content-length'])
      if (len > 0)
        return +(len / 1048576).toFixed(2)
    } catch {}

    try {
      const res = await axios.get(url, {
        headers: {
          ...BASE_HEADERS,
          Range: 'bytes=0-0'
        },
        responseType: 'stream',
        maxRedirects: 5,
        timeout: 10000,
        validateStatus: () => true
      })

      const range = res.headers['content-range']
      const len = Number(res.headers['content-length'])

      res.data.destroy()

      if (range) {
        const total = range.match(/\/(\d+)$/)
        if (total && Number(total[1]) > 0)
          return +(Number(total[1]) / 1048576).toFixed(2)
      }

      if (len > 1)
        return +(len / 1048576).toFixed(2)
    } catch {}

    return null
  }

  function decryptSaveTube(b64) {
    const raw = Buffer.from(String(b64).replace(/\s/g, ''), 'base64')

    if (raw.length < 32)
      throw new Error('Datos cifrados inválidos')

    const decipher = crypto.createDecipheriv(
      'aes-128-cbc',
      Buffer.from('C5D58EF67A7584E4A29F6C35BBC4EB12', 'hex'),
      raw.subarray(0, 16)
    )

    return JSON.parse(
      Buffer.concat([
        decipher.update(raw.subarray(16)),
        decipher.final()
      ]).toString('utf8')
    )
  }

  async function getAudio(url) {
    const id = extractId(url)
    if (!id) throw new Error('ID de YouTube inválido')

    let meta = null
    let cdnUsado = null
    let lastErr = ''

    const api = axios.create({
      timeout: 60000,
      headers: {
        ...SAVE_HEADERS,
        'Content-Type': 'application/json'
      },
      validateStatus: () => true
    })

    for (let intento = 1; intento <= 5; intento++) {
      try {
        const cdnRes = await api.get(
          'https://media.savetube.vip/api/random-cdn',
          { headers: { ...SAVE_HEADERS, Accept: '*/*' } }
        )

        const cdn = cdnRes.data?.cdn
        if (!cdn) throw new Error('CDN no disponible')

        const infoRes = await api.post(
          `https://${cdn}/v2/info`,
          { url },
          {
            headers: {
              ...SAVE_HEADERS,
              Accept: 'application/json, text/plain, */*'
            }
          }
        )

        if (!infoRes.data?.status || !infoRes.data?.data)
          throw new Error(infoRes.data?.message || 'No se pudo obtener la información')

        meta = decryptSaveTube(infoRes.data.data)
        cdnUsado = cdn

        if (!meta?.key)
          throw new Error('Clave de descarga no encontrada')

        break
      } catch (e) {
        lastErr = e.message

        if (intento < 5)
          await new Promise(r => setTimeout(r, 1200))
      }
    }

    if (!meta?.key || !cdnUsado)
      throw new Error(`SaveTube falló: ${lastErr}`)

    const audioQuality = String(meta.audio_formats?.[0]?.quality || 128)

    const res = await api.post(
      `https://${cdnUsado}/download`,
      {
        id: meta.id || id,
        downloadType: 'audio',
        quality: audioQuality,
        key: meta.key
      },
      {
        headers: {
          ...SAVE_HEADERS,
          Accept: 'application/json, text/plain, */*'
        },
        timeout: 120000
      }
    )

    const audioUrl = res.data?.data?.downloadUrl

    if (!res.data?.status || !audioUrl)
      throw new Error(res.data?.message || 'No se obtuvo el enlace MP3')

    const sizeMB = await getContentLengthMB(audioUrl)

    let duration = null

    if (typeof meta.duration === 'number') {
      const min = Math.floor(meta.duration / 60)
      const sec = Math.floor(meta.duration % 60)
      duration = `${min}:${String(sec).padStart(2, '0')}`
    } else if (meta.durationLabel) {
      duration = meta.durationLabel
    }

    return {
      audio: audioUrl,
      sizeMB,
      duration,
      title: meta.title || null,
      thumbnail: meta.thumbnail || null
    }
  }

  // ─── Video (RapidAPI) ──────────────────────────────────
  async function getVideo(url) {
    const id = extractId(url)
    if (!id) throw new Error('ID de YouTube inválido')

    const { data } = await axios.get(
      `https://ytstream-download-youtube-videos.p.rapidapi.com/dl?id=${id}`,
      {
        headers: {
          'x-rapidapi-host': 'ytstream-download-youtube-videos.p.rapidapi.com',
          'x-rapidapi-key': '6fabfe3ba0msha10853256d5c5f9p1c1247jsnf1625ea46cb6'
        },
        timeout: 15000
      }
    )

    return data
  }

  async function searchFirstVideo(query) {
    const { data: html } = await axiosClient.get(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=es`
    )

    const data = extractJson(html, 'ytInitialData')
    if (!data) throw new Error('ytInitialData no encontrado')

    let video = null

    function recorrer(obj) {
      if (!obj || video) return

      if (Array.isArray(obj)) {
        for (const item of obj) {
          recorrer(item)
          if (video) return
        }
        return
      }

      if (typeof obj !== 'object') return

      if (obj.videoRenderer?.videoId) {
        video = obj.videoRenderer
        return
      }

      for (const key of Object.keys(obj)) {
        recorrer(obj[key])
        if (video) return
      }
    }

    recorrer(data)

    if (!video)
      throw new Error('No se encontró ningún video')

    const watchUrl = `https://www.youtube.com/watch?v=${video.videoId}`

    let likes = null
    let description = null
    let uploadDate = null

    try {
      const { data: watchHtml } = await axiosClient.get(watchUrl)

      const likeMatch = watchHtml.match(/"likeCount":\s*"?([\d,]+)"?/) ||
        watchHtml.match(/\["like this video along with ([\d.,KMB]+) other/i)

      if (likeMatch)
        likes = likeMatch[1]

      const descMatch =
        watchHtml.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/) ||
        watchHtml.match(/"attributedDescription":\{"content":"((?:[^"\\]|\\.)*)"/)

      if (descMatch) {
        try {
          description = JSON.parse(`"${descMatch[1]}"`)
        } catch {
          description = descMatch[1]
            .replace(/\\n/g, '\n')
            .replace(/\\"/g, '"')
            .replace(/\\\//g, '/')
        }
      }

      const dateMatch = watchHtml.match(/"uploadDate":"(\d{4}-\d{2}-\d{2})"/) ||
        watchHtml.match(/"publishDate":"(\d{4}-\d{2}-\d{2})"/)

      if (dateMatch)
        uploadDate = dateMatch[1]
    } catch {}

    const date = formatDate(uploadDate) || safeText(video.publishedTimeText) || null

    return {
      videoId: video.videoId,
      title: safeText(video.title),
      channel: safeText(video.ownerText) || safeText(video.longBylineText) || safeText(video.shortBylineText),
      views: parseViews(safeText(video.viewCountText) || safeText(video.shortViewCountText)),
      likes: formatNumber(likes),
      thumbnail: video.thumbnail?.thumbnails?.at(-1)?.url || null,
      duration: safeText(video.lengthText) || null,
      description,
      date
    }
  }

  async function ytplay(query, format = 'all') {
    const meta = await searchFirstVideo(query)
    const watchUrl = `https://www.youtube.com/watch?v=${meta.videoId}`

    let mp3 = null
    let mp4 = null
    let sizeMB = null
    let duration = meta.duration
    let thumbnail = meta.thumbnail

    if (format === 'mp3' || format === 'all') {
      try {
        const audio = await getAudio(watchUrl)
        mp3 = audio.audio

        if (audio.sizeMB !== null)
          sizeMB = audio.sizeMB

        if (audio.duration)
          duration = audio.duration

        if (audio.thumbnail)
          thumbnail = audio.thumbnail
      } catch (e) {
        console.error('[YT MP3]', e.message)
      }
    }

    if (format === 'mp4' || format === 'all') {
      try {
        const video = await getVideo(watchUrl)
        mp4 = video?.link || video?.formats?.[0]?.url || video?.url || null

        if (!sizeMB && mp4)
          sizeMB = await getContentLengthMB(mp4)
      } catch (e) {
        console.error('[YT MP4]', e.message)
      }
    }

    return {
      title: meta.title,
      channel: meta.channel,
      views: meta.views,
      likes: meta.likes,
      duration,
      description: meta.description,
      date: meta.date,
      thumbnail,
      url: watchUrl,
      sizeMB,
      download: {
        ...(format === 'mp3' || format === 'all' ? { mp3 } : {}),
        ...(format === 'mp4' || format === 'all' ? { mp4 } : {})
      }
    }
  }

  app.get('/api/play/youtube', async (req, res) => {
    try {
      const { q, format = 'all' } = req.query

      if (!q || typeof q !== 'string' || !q.trim())
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?q='
        })

      if (!['mp3', 'mp4', 'all'].includes(format))
        return res.status(400).json({
          status: false,
          message: 'Format inválido. Usa: mp3, mp4 o all'
        })

      const data = await ytplay(q.trim(), format)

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