module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')
  const path = require('path')
  const { lookup } = require('mime-types')

  const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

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

  function cleanText(x) {
    return String(x || '').replace(/\s+/g, ' ').trim()
  }

  function normalizeUrl(u) {
    const s = cleanText(u)
    if (!s) return null
    if (/^https?:\/\//i.test(s)) return s
    if (s.startsWith('//')) return 'https:' + s
    if (s.startsWith('/')) return 'https://www.mediafire.com' + s
    return s
  }

  function pickFilename($) {
    let filename = cleanText($('.intro .filename').text())
    if (!filename) filename = cleanText($('meta[property="og:title"]').attr('content'))
    if (!filename) filename = cleanText($('title').text())
    return filename || null
  }

  function pickFiletypeText($) {
    const t = cleanText($('.filetype').text())
    return t || null
  }

  function pickTypeFromFilename(name) {
    if (!name) return null
    const m = String(name).match(/\.([a-z0-9]{1,10})$/i)
    return m?.[1]?.toLowerCase() || null
  }

  function pickDetails($) {
    let size = null
    let uploaded = null

    $('ul.details li').each((_, el) => {
      const text = cleanText($(el).text())
      if (!size && /File size:/i.test(text)) size = cleanText($(el).find('span').text()) || null
      if (!uploaded && /Uploaded:/i.test(text)) uploaded = cleanText($(el).find('span').text()) || null
    })

    return { size, uploaded }
  }

  async function mediafireDl(url, timeout = 45000) {
    const mediafireUrl = cleanText(url)
    if (!mediafireUrl) throw new Error('URL requerida')

    const res = await axios.get(mediafireUrl, {
      timeout,
      maxRedirects: 5,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      validateStatus: () => true
    })

    if (res.status < 200 || res.status >= 400) {
      throw new Error(`MediaFire HTTP ${res.status}`)
    }

    const $ = cheerio.load(String(res.data || ''))

    const downloadLinkRaw = $('#downloadButton').attr('href') || $('a#downloadButton').attr('href') || null
    const downloadLink = normalizeUrl(downloadLinkRaw)

    if (!downloadLink) throw new Error('Download link not found')

    const filename = pickFilename($)
    const filetype = pickFiletypeText($)
    const { size, uploaded } = pickDetails($)
    const type = pickTypeFromFilename(filename) || (filetype ? cleanText(filetype).toLowerCase() : null)

    const ext = path.extname(filename || '') || (type ? `.${type}` : '')
    const mimetype = lookup(ext.toLowerCase()) || 'application/octet-stream'

    // ─── Owner desde la API de MediaFire ───
    let owner = null
    let privacy = null

    try {
      const quickKeyMatch = mediafireUrl.match(/\/file\/([^/]+)/i)

      if (quickKeyMatch) {
        const quickKey = quickKeyMatch[1]

        const api = await axios.get('https://www.mediafire.com/api/1.5/file/get_info.php', {
          params: {
            response_format: 'json',
            quick_key: quickKey
          },
          timeout: 10000,
          validateStatus: () => true
        })

        const info = api.data?.response?.file_info

        if (info) {
          privacy = info.privacy || null
          owner = info.owner_name || null
        }
      }
    } catch {}

    return { downloadLink, filename, filetype, mimetype, size, uploaded, owner, privacy, type }
  }

  // ============================
  //  GET /download/mediafire2
  // ============================
  app.get('/download/mediafire', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!/^https?:\/\/(www\.)?mediafire\.com\/.+/i.test(url)) {
        return res.json({ status: false, message: '❀ URL de MediaFire inválida' })
      }

      const cached = getCache(url)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const scraped = await mediafireDl(url)
      if (!scraped?.downloadLink) {
        return res.json({ status: false, message: '❀ El enlace ingresado es inválido.' })
      }

      const data = {
        filename: scraped.filename,
        filetype: scraped.filetype,
        mimetype: scraped.mimetype,
        size: scraped.size,
        uploaded: scraped.uploaded,
        owner: scraped.owner,
        privacy: scraped.privacy,
        type: scraped.type,
        download_url: scraped.downloadLink,
        original_url: url
      }

      setCache(url, data)

      res.json({ status: true, cached: false, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}