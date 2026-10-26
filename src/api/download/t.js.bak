/*
 * YouTube Downloader (yt-dlp)
 * Base  : https://www.youtube.com
 * Route : GET /download/ytdlp
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 *
 * Requiere: yt-dlp instalado en el sistema (./yt-dlp o en PATH)
 */

module.exports = function (app) {
  const { spawnSync } = require('child_process')
  const axios = require('axios')

  const YTDLP = './yt-dlp' // cambiar a 'yt-dlp' si está en PATH
  const UA = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36'

  // ─── Cache 5 min ───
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

  function extractId(url) {
    return String(url).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  function runYtdlp(args, timeout = 20000) {
    const r = spawnSync(`${YTDLP} ${args}`, {
      shell: true,
      encoding: 'utf8',
      timeout
    })

    if (r.error) throw new Error('yt-dlp error: ' + r.error.message)
    if (!r.stdout || !r.stdout.trim()) {
      throw new Error('yt-dlp no devolvió output: ' + (r.stderr || 'sin stderr'))
    }

    return r.stdout.trim()
  }

  function getInfo(url) {
    const stdout = runYtdlp(`-j --extractor-args "youtube:player_client=android" "${url}"`)
    const line = stdout.split('\n').find(Boolean)
    const j = JSON.parse(line)

    return {
      id: j.id,
      title: j.title,
      uploader: j.uploader || null,
      channel: j.channel || null,
      channel_url: j.channel_url || null,
      upload_date: j.upload_date
        ? j.upload_date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
        : null,
      duration: j.duration || 0,
      duration_string: j.duration_string || null,
      view_count: j.view_count || 0,
      like_count: j.like_count || 0,
      dislike_count: j.dislike_count || 0,
      comment_count: j.comment_count || 0,
      categories: j.categories || [],
      tags: (j.tags || []).slice(0, 20),
      description: j.description || null,
      thumbnail: j.thumbnail || null,
      url,
      webpage_url: j.webpage_url || url
    }
  }

  function getVideoUrl(url) {
    const stdout = runYtdlp(`-g -f "b" --extractor-args "youtube:player_client=android" "${url}"`)
    const gurl = stdout.split('\n')[0].trim()
    if (!gurl || !/^https?:\/\//.test(gurl)) {
      throw new Error('yt-dlp no devolvió URL de video válida')
    }
    return gurl
  }

  // ============================
  //  GET /download/ytdlp
  // ============================
  app.get('/download/ytdlp', async (req, res) => {
    try {
      const { url, q, mode } = req.query
      const input = url || q

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!extractId(input)) {
        return res.json({ status: false, message: '❀ URL de YouTube inválida' })
      }

      const started = Date.now()

      // ─── Modo info (JSON) ───
      if (mode === 'info') {
        const cached = getCache('info::' + input)
        if (cached) {
          return res.json({ status: true, cached: true, data: cached })
        }

        const info = getInfo(input)
        setCache('info::' + input, info)

        return res.json({
          status: true,
          cached: false,
          type: 'info',
          data: info,
          time_ms: Date.now() - started
        })
      }

      // ─── Modo download (video binario por defecto) ───
      const info = getInfo(input)
      const videoUrl = getVideoUrl(input)

      const { data } = await axios.get(videoUrl, {
        responseType: 'arraybuffer',
        timeout: 0,
        maxRedirects: 5,
        headers: { 'User-Agent': UA }
      })

      const buffer = Buffer.from(data)
      if (!buffer.length) {
        return res.json({ status: false, message: 'Buffer vacío' })
      }

      const filename = String(info.title || 'video')
        .replace(/[^\w\s\-.]/g, '_')
        .slice(0, 100) + '.mp4'

      res.setHeader('Content-Type', 'video/mp4')
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`)
      res.setHeader('Content-Length', String(buffer.length))

      // Headers extra con toda la info del video
      res.setHeader('X-Video-Id', info.id)
      res.setHeader('X-Title', encodeURIComponent(info.title || ''))
      res.setHeader('X-Uploader', encodeURIComponent(info.uploader || ''))
      res.setHeader('X-Duration', String(info.duration))
      res.setHeader('X-Duration-String', info.duration_string || '')
      res.setHeader('X-Upload-Date', info.upload_date || '')
      res.setHeader('X-Views', String(info.view_count))
      res.setHeader('X-Likes', String(info.like_count))
      res.setHeader('X-Comments', String(info.comment_count))
      res.setHeader('X-Thumbnail', info.thumbnail || '')
      res.setHeader('X-Size-MB', String((buffer.length / 1024 / 1024).toFixed(2)))

      res.send(buffer)

    } catch (err) {
      if (!res.headersSent) {
        res.json({ status: false, message: err.message })
      }
    }
  })

}