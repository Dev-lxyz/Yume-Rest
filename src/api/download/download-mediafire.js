/*
 * MediaFire Downloader
 * Base  : https://www.mediafire.com
 * Route : GET /download/mediafire
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://www.mediafire.com/',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'same-origin'
  }

  const client = axios.create({
    maxRedirects: 6,
    timeout: 15000,
    headers: HEADERS,
    validateStatus: () => true
  })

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

  const MIME_MAP = {
    zip: 'application/zip', rar: 'application/vnd.rar', '7z': 'application/x-7z-compressed',
    tar: 'application/x-tar', gz: 'application/gzip', bz2: 'application/x-bzip2', xz: 'application/x-xz',
    pdf: 'application/pdf', doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain', json: 'application/json', xml: 'application/xml', csv: 'text/csv',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
    webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon',
    mp4: 'video/mp4', mkv: 'video/x-matroska', avi: 'video/x-msvideo',
    mov: 'video/quicktime', webm: 'video/webm', flv: 'video/x-flv', wmv: 'video/x-ms-wmv',
    mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4',
    aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/opus', wma: 'audio/x-ms-wma',
    apk: 'application/vnd.android.package-archive', xapk: 'application/xapk',
    exe: 'application/x-msdownload', msi: 'application/x-msi',
    deb: 'application/x-debian-package', rpm: 'application/x-rpm',
    dmg: 'application/x-apple-diskimage', app: 'application/x-apple-bundle',
    js: 'text/javascript', css: 'text/css', html: 'text/html',
    ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2'
  }

  function getMimeType(filename) {
    if (!filename) return 'application/octet-stream'
    const ext = filename.split('.').pop()?.toLowerCase() || ''
    return MIME_MAP[ext] || 'application/octet-stream'
  }

  function getFileType(filename) {
    if (!filename) return 'Unknown'
    const ext = filename.split('.').pop()?.toLowerCase() || ''

    const cats = {
      archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
      document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'json', 'xml', 'csv'],
      image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico'],
      video: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv'],
      audio: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus', 'wma'],
      android: ['apk', 'xapk'],
      executable: ['exe', 'msi', 'deb', 'rpm', 'dmg', 'app'],
      font: ['ttf', 'otf', 'woff', 'woff2'],
      code: ['js', 'css', 'html', 'py', 'java', 'c', 'cpp']
    }

    for (const [type, exts] of Object.entries(cats)) {
      if (exts.includes(ext)) return type.charAt(0).toUpperCase() + type.slice(1)
    }

    return ext ? ext.toUpperCase() : 'Unknown'
  }

  function formatDate(date) {
    if (!date) return ''
    try {
      if (typeof date === 'string' && /^[A-Z][a-z]+day,/i.test(date)) return date

      const d = new Date(date)
      if (isNaN(d.getTime())) return String(date)

      return d.toLocaleString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: true
      })
    } catch {
      return String(date)
    }
  }

  function cleanFilename(raw) {
    if (!raw) return ''
    let name = String(raw).trim()

    if (name.length % 2 === 0) {
      const half = name.length / 2
      if (name.slice(0, half) === name.slice(half)) return name.slice(0, half).trim()
    }

    for (let size = Math.min(120, Math.floor(name.length / 2)); size >= 4; size--) {
      const sub = name.slice(0, size)
      if (name === sub + sub) return sub.trim()
    }

    return name.trim()
  }

  async function scrapeMediaFire(url) {
    const started = Date.now()

    const { data, status } = await client.get(url)

    if (status !== 200) throw new Error(`HTTP ${status}`)

    const $ = cheerio.load(data)
    const bodyText = $('body').text().toLowerCase()

    if (bodyText.includes('captcha') || bodyText.includes('verify you are not a robot')) {
      throw new Error('Captcha detected')
    }

    const download =
      $('#downloadButton').attr('href') ||
      $('a#download_link').attr('href') ||
      $('a.input.popsok').attr('href') ||
      $('a.download-link').attr('href') ||
      $('a[href*="download"]').first().attr('href') ||
      null

    if (!download) throw new Error('Download link not found')

    let filename =
      $('.filename').first().text().trim() ||
      $('.file-name').first().text().trim() ||
      $('.dl-btn-label').first().text().trim() ||
      $('meta[property="og:title"]').attr('content') ||
      null

    if (filename) filename = cleanFilename(filename)

    let filesize = null
    const sizeText = $('.dl-btn-label, .file-size, #download_link a').text()
    const sizeMatch = sizeText.match(/\(([^)]+)\)|\s*(\d+(?:\.\d+)?\s*(?:MB|GB|KB|bytes?))/i)
    if (sizeMatch) filesize = sizeMatch[1] || sizeMatch[2] || null

    const filetype = getFileType(filename)
    const mimetype = getMimeType(filename)

    let uploaded =
      $('.details li:contains("Uploaded") span').text().trim() ||
      $('.details li:contains("Uploaded")').text().replace(/Uploaded/i, '').trim() ||
      $('.upload-date').text().trim() ||
      $('time').attr('datetime') ||
      $('time').text().trim() ||
      null

    if (!uploaded) {
      const rawHtml = typeof data === 'string' ? data : String(data)
      const dateMatch =
        rawHtml.match(/"created"\s*:\s*"([^"]+)"/) ||
        rawHtml.match(/title="([^"]*(?:AM|PM)[^"]*)"/) ||
        rawHtml.match(/<li[^>]*>Uploaded\s*<span[^>]*>([^<]+)<\/span>/i)
      if (dateMatch) uploaded = dateMatch[1]
    }

    const description =
      $('meta[property="og:description"]').attr('content') ||
      $('meta[name="description"]').attr('content') ||
      'not found description.'

    return {
      filename: filename || '',
      filetype: filetype || '',
      mimetype: mimetype || '',
      filesize: filesize || '',
      uploaded: uploaded ? formatDate(uploaded) : '',
      description: description || undefined,
      download_url: download,
      original_url: url,
      time_ms: Date.now() - started
    }
  }

  // ============================
  //  GET /download/mediafire
  // ============================
  app.get('/download/mediafire', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\/(www\.)?mediafire\.com\//i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL de MediaFire inválida'
        })
      }

      // ─── Cache ───
      const cached = getCache(url)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      const result = await scrapeMediaFire(url)

      setCache(url, result)

      res.json({
        status: true,
        cached: false,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}