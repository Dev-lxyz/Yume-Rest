/*
 * Video Proxy (googlevideo via keyrafara proxy)
 * Route : GET /download/proxyvideo2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const PROXY_BASE = 'https://prx.keyrafara.com/raw'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const MIME_MAP = {
    mp4: 'video/mp4',
    m4a: 'audio/mp4',
    webm: 'video/webm',
    mp3: 'audio/mpeg',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    wav: 'audio/wav'
  }

  function detectMime(buf) {
    if (!buf || buf.length < 12) return null

    // MP4/M4A: ftyp box
    if (buf.slice(4, 8).toString('latin1') === 'ftyp') {
      return 'video/mp4'
    }
    // WebM/Matroska
    if (buf[0] === 0x1A && buf[1] === 0x45 && buf[2] === 0xDF && buf[3] === 0xA3) {
      return 'video/webm'
    }
    // OGG
    if (buf[0] === 0x4F && buf[1] === 0x67 && buf[2] === 0x67 && buf[3] === 0x53) {
      return 'audio/ogg'
    }
    // MP3 (ID3 or frame sync)
    if (buf.slice(0, 3).toString('latin1') === 'ID3') return 'audio/mpeg'
    if (buf[0] === 0xFF && (buf[1] & 0xE0) === 0xE0) return 'audio/mpeg'
    // WAV
    if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WAVE') {
      return 'audio/wav'
    }
    return null
  }

  function parseRange(range) {
    if (!range) return null
    const m = String(range).match(/bytes=(\d+)-(\d*)/)
    if (!m) return null
    return { start: parseInt(m[1]), end: m[2] ? parseInt(m[2]) : null }
  }

  // ============================
  //  GET /download/proxyvideo2
  // ============================
  app.get('/download/proxyvideo2', async (req, res) => {
    try {
      const { url, download = '0', maxSize = '8388608' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL inválida'
        })
      }

      const started = Date.now()
      const maxBytes = Math.min(parseInt(maxSize) || 8388608, 500 * 1024 * 1024)

      // Rango inicial: 0 hasta maxBytes-1
      const rangeHeader = `bytes=0-${maxBytes - 1}`

      const proxyRes = await fetch(PROXY_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      })

      if (!proxyRes.ok) {
        return res.json({
          status: false,
          message: `Proxy devolvió HTTP ${proxyRes.status}`,
          proxy: PROXY_BASE
        })
      }

      const buffer = Buffer.from(await proxyRes.arrayBuffer())
      const mime = detectMime(buffer) || 'application/octet-stream'
      const isAudio = mime.startsWith('audio/')
      const isVoice = /ogg|opus/i.test(mime)

      // Modo descarga directa (binario)
      if (download === '1') {
        res.setHeader('Content-Type', mime)
        res.setHeader('Content-Length', String(buffer.length))
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('X-Mime', mime)
        res.setHeader('X-Size', String(buffer.length))
        res.setHeader('X-Size-MB', (buffer.length / 1024 / 1024).toFixed(2))
        res.setHeader('X-Voice', isVoice ? '1' : '0')
        res.setHeader('X-Proxy-Used', PROXY_BASE)
        return res.send(buffer)
      }

      // Modo JSON (metadatos + opcional base64)
      const wantsBase64 = String(download) === 'base64'

      const result = {
        mime,
        is_audio: isAudio,
        is_voice: isVoice,
        size: buffer.length,
        size_mb: +(buffer.length / 1024 / 1024).toFixed(2),
        proxy: PROXY_BASE,
        source: url.slice(0, 100) + (url.length > 100 ? '...' : ''),
        range: rangeHeader
      }

      if (wantsBase64) {
        result.base64 = buffer.toString('base64')
      }

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

  // ============================
  //  GET /download/proxyvideo2/direct  (binario directo sin POST previo)
  // ============================
  app.get('/download/proxyvideo2/direct', async (req, res) => {
    try {
      const { url, range } = req.query

      if (!url) {
        return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const headers = { 'Content-Type': 'application/json' }
      const body = { url }
      if (range) body.range = range

      const proxyRes = await fetch(PROXY_BASE, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      })

      if (!proxyRes.ok) {
        return res.status(502).json({
          status: false,
          message: `Proxy HTTP ${proxyRes.status}`
        })
      }

      const buffer = Buffer.from(await proxyRes.arrayBuffer())
      const mime = detectMime(buffer) || proxyRes.headers.get('content-type') || 'application/octet-stream'

      res.setHeader('Content-Type', mime)
      res.setHeader('Content-Length', String(buffer.length))
      res.setHeader('Accept-Ranges', 'bytes')
      res.send(buffer)

    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ status: false, message: err.message })
      }
    }
  })

}