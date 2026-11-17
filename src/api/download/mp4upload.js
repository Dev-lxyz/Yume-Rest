/**
 * mp4upload
 * Base: https://www.mp4upload.com
 * Note: req scrape bawa url
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const fs = require('fs')
  const path = require('path')

  const USER_AGENT = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    transformResponse: [v => v]
  })

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  // ============ Helpers ============

  async function headInfo(url, headers = {}) {
    try {
      const res = await axios.head(url, {
        timeout: 10000,
        maxRedirects: 5,
        validateStatus: () => true,
        headers: { 'User-Agent': USER_AGENT, ...headers }
      })

      if (res.status >= 400) return { alive: false, status: res.status }

      const len = res.headers['content-length']
      return {
        alive: true,
        size: len ? Number(len) : null,
        sizeMB: toMB(len),
        type: res.headers['content-type'] || null
      }
    } catch {
      return { alive: false }
    }
  }

  function getId(u) {
    const q = u.searchParams.get('id')
    if (q) return q
    const last = u.pathname.split('/').filter(Boolean).pop() || ''
    return last.replace(/^embed-/, '').replace(/\.html$/, '')
  }

  function unpack(html) {
    const m = html.match(/\}\('((?:[^'\\]|\\.)*)',\s*(\d+),\s*(\d+),\s*'((?:[^'\\]|\\.)*)'\.split\('\|'\)/)
    if (!m) return ''

    const radix = Number(m[2])
    const words = m[4].split('|')

    const toBase = n =>
      (n < radix ? '' : toBase(Math.floor(n / radix))) +
      (n % radix > 35
        ? String.fromCharCode((n % radix) + 29)
        : (n % radix).toString(36))

    const dict = {}
    let c = Number(m[3])
    while (c--) dict[toBase(c)] = words[c] || toBase(c)

    return m[1]
      .replace(/\\'/g, "'")
      .replace(/\b\w+\b/g, w => (dict[w] !== undefined ? dict[w] : w))
  }

  function findVideoUrl(text) {
    const a = text.match(/player\.src\(\s*(?:\{[^}]*?src\s*:\s*)?["']([^"']+)["']/)
    if (a) return a[1]

    const b = text.match(/["'](https?:\/\/[^"'\s]+\.(?:mp4|m3u8)[^"'\s]*)["']/)
    return b ? b[1] : ''
  }

  // Guarda HTML de debug en disco
  function saveDebug(html, tag = 'mp4upload') {
    try {
      const file = path.join(process.cwd(), `${tag}_debug_${Date.now()}.html`)
      fs.writeFileSync(file, html)
      return file
    } catch {
      return null
    }
  }

  // ============ Flujo completo ============

  async function mp4upload(input) {
    let u
    try {
      u = new URL(input)
    } catch {
      throw new Error('URL tidak valid')
    }

    const id = getId(u)
    if (!/^[A-Za-z0-9]+$/.test(id)) throw new Error('ID mp4upload tidak valid')

    const res = await client.get(`https://www.mp4upload.com/embed-${id}.html`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': 'https://www.mp4upload.com/',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
      }
    })

    if (res.status >= 400) throw new Error(`HTTP ${res.status}`)

    const html = typeof res.data === 'string' ? res.data : String(res.data)

    if (/file was deleted|file not found|no such file/i.test(html)) {
      throw new Error('File sudah dihapus atau tidak ada')
    }

    let url = findVideoUrl(html)
    if (!url) url = findVideoUrl(unpack(html))

    if (!url) {
      const debugPath = saveDebug(html, `mp4upload_${id}`)
      throw new Error(
        'Link video tidak ketemu' + (debugPath ? `, HTML disimpan ke ${path.basename(debugPath)}` : '')
      )
    }

    const headers = { Referer: 'https://www.mp4upload.com/' }
    const info = await headInfo(url, headers)

    return {
      status: true,
      id,
      url,
      headers,
      size: info.size || null,
      sizeMB: info.sizeMB || null,
      type: info.type || null
    }
  }

  // ============================
  //  GET /download/mp4upload
  // ============================
  app.get('/download/mp4upload', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await mp4upload(url)

      res.json({
        ...result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}