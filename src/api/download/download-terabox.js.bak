/*
 * TeraBox Downloader
 * Base  : https://terabox.com
 * Route : GET /download/terabox
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    maxRedirects: 5,
    headers: { 'User-Agent': UA }
  })

  // Extrae surl (short url id) del link de TeraBox
  function extractSurl(input) {
    const patterns = [
      /terabox\.com\/s\/([a-zA-Z0-9_-]+)/i,
      /1024terabox\.com\/s\/([a-zA-Z0-9_-]+)/i,
      /teraboxapp\.com\/s\/([a-zA-Z0-9_-]+)/i,
      /terabox\.com\/sharing\/link\?surl=([a-zA-Z0-9_-]+)/i
    ]
    for (const p of patterns) {
      const m = String(input).match(p)
      if (m) return m[1]
    }
    return null
  }

  async function getterabox(url) {
    const surl = extractSurl(url)
    if (!surl) throw new Error('URL TeraBox no válida')

    // 1. Obtener cookies iniciales
    const homeRes = await client.get(`https://www.terabox.com/sharing/link?surl=${surl}`, {
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    })

    const setCookie = homeRes.headers['set-cookie'] || []
    const cookie = setCookie.map(c => String(c).split(';')[0]).join('; ')

    // 2. Extraer jsToken / dp-logid del HTML
    const html = typeof homeRes.data === 'string' ? homeRes.data : String(homeRes.data)
    const jsToken = html.match(/jsToken["']?\s*[:=]\s*["']([^"']+)/)?.[1] || null

    // 3. Listar archivos del share
    const listRes = await client.get('https://www.terabox.com/share/list', {
      params: {
        app_id: '250528',
        web: '1',
        channel: 'dubox',
        clienttype: '0',
        jsToken,
        shorturl: surl,
        root: '1',
        scene: ''
      },
      headers: {
        'User-Agent': UA,
        'Referer': `https://www.terabox.com/sharing/link?surl=${surl}`,
        'Cookie': cookie,
        'Accept': 'application/json, text/plain, */*'
      }
    })

    const data = listRes.data
    if (!data || data.errno !== 0) {
      throw new Error(`TeraBox API error: ${data?.errno} - ${data?.errmsg || 'unknown'}`)
    }

    const files = (data.list || []).map(f => ({
      filename: f.server_filename,
      size: f.size,
      sizeMB: f.size ? +(f.size / 1024 / 1024).toFixed(2) : null,
      isDir: f.isdir === 1,
      path: f.path,
      fs_id: f.fs_id,
      thumbnail: f.thumbs?.url3 || f.thumbs?.url1 || null,
      dlink: f.dlink || null,
      md5: f.md5 || null
    }))

    return {
      surl,
      title: data.title || null,
      totalFiles: files.length,
      files
    }
  }

  app.get('/download/terabox', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const started = Date.now()
      const result = await getterabox(url)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}