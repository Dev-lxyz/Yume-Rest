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

  // Cliente axios reutilizable (NO se crea uno por request)
  const client = axios.create({
    maxRedirects: 6,
    timeout: 15000,
    headers: HEADERS,
    validateStatus: () => true
  })

  // ─── Cache de mime types por extensión ───
  const MIME_MAP = {
    // Archive
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed',
    tar: 'application/x-tar',
    gz: 'application/gzip',
    bz2: 'application/x-bzip2',
    xz: 'application/x-xz',
    // Document
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain',
    json: 'application/json',
    xml: 'application/xml',
    csv: 'text/csv',
    // Image
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    svg: 'image/svg+xml',
    ico: 'image/x-icon',
    // Video
    mp4: 'video/mp4',
    mkv: 'video/x-matroska',
    avi: 'video/x-msvideo',
    mov: 'video/quicktime',
    webm: 'video/webm',
    flv: 'video/x-flv',
    wmv: 'video/x-ms-wmv',
    // Audio
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    flac: 'audio/flac',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    ogg: 'audio/ogg',
    opus: 'audio/opus',
    wma: 'audio/x-ms-wma',
    // APK / Executable
    apk: 'application/vnd.android.package-archive',
    xapk: 'application/xapk',
    exe: 'application/x-msdownload',
    msi: 'application/x-msi',
    deb: 'application/x-debian-package',
    rpm: 'application/x-rpm',
    dmg: 'application/x-apple-diskimage',
    app: 'application/x-apple-bundle',
    // Text / Code
    js: 'text/javascript',
    css: 'text/css',
    html: 'text/html',
    py: 'text/x-python',
    java: 'text/x-java',
    c: 'text/x-c',
    cpp: 'text/x-c++',
    // Font
    ttf: 'font/ttf',
    otf: 'font/otf',
    woff: 'font/woff',
    woff2: 'font/woff2'
  }

  function getMimeType(filename) {
    if (!filename) return 'application/octet-stream'
    const ext = filename.split('.').pop()?.toLowerCase() || ''
    return MIME_MAP[ext] || 'application/octet-stream'
  }

  function getFileType(filename) {
    if (!filename) return 'Unknown'
    const ext = filename.split('.').pop()?.toLowerCase() || ''

    const categories = {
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

    for (const [type, exts] of Object.entries(categories)) {
      if (exts.includes(ext)) return type.charAt(0).toUpperCase() + type.slice(1)
    }

    return ext ? ext.toUpperCase() : 'Unknown'
  }

  function formatDate(date) {
    if (!date) return ''
    try {
      return new Date(date).toLocaleString('en-US', {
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
      return ''
    }
  }

  // ─── Limpiar filename duplicado ───
  function cleanFilename(raw) {
    if (!raw) return ''

    let name = String(raw).trim()

    // Si el nombre se repite 2+ veces seguidas, quedarnos solo con una
    // Ej: "file.apkfile.apk" → "file.apk"
    const halfLen = Math.floor(name.length / 2)
    if (name.length % 2 === 0) {
      const first = name.slice(0, halfLen)
      const second = name.slice(halfLen)
      if (first === second) {
        name = first
      }
    }

    // Si el nombre completo se repite en cualquier parte
    for (let size = Math.min(100, Math.floor(name.length / 2)); size >= 4; size--) {
      const sub = name.slice(0, size)
      if (name === sub + sub) {
        name = sub
        break
      }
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
      throw new Error('Captcha detected — cannot bypass')
    }

    // ─── Download link ───
    const download =
      $('#downloadButton').attr('href') ||
      $('a#download_link').attr('href') ||
      $('a.input.popsok').attr('href') ||
      $('a.download-link').attr('href') ||
      $('a[href*="download"]').first().attr('href') ||
      null

    if (!download) throw new Error('Download link not found')

    // ─── Filename ───
    let filename =
      $('.filename').first().text().trim() ||
      $('.file-name').first().text().trim() ||
      $('.dl-btn-label').first().text().trim() ||
      $('meta[property="og:title"]').attr('content') ||
      null

    if (filename) filename = cleanFilename(filename)

    // ─── Filesize ───
    let filesize = null
    const sizeText = $('.dl-btn-label, .file-size, #download_link a').text()
    const sizeMatch = sizeText.match(/\(([^)]+)\)|\s*(\d+(?:\.\d+)?\s*(?:MB|GB|KB|bytes?))/i)
    if (sizeMatch) filesize = sizeMatch[1] || sizeMatch[2] || null

    // ─── File type (por extensión, NO por CSS) ───
    const filetype = getFileType(filename)
    const mimetype = getMimeType(filename)

    // ─── Uploaded ───
    let uploaded =
      $('.details li:contains("Uploaded") span').text().trim() ||
      $('.upload-date').text().trim() ||
      $('time').text().trim() ||
      null

    // ─── Description ───
    const description =
      $('meta[property="og:description"]').attr('content') ||
      $('meta[name="description"]').attr('content') ||
      'not found description.'

    // ─── Metadata extra desde API (paralelo, sin bloquear) ───
    let privacy = null
    let owner_name = null

    const quickKeyMatch = url.match(/\/file\/([^/]+)/i)

    if (quickKeyMatch) {
      try {
        const api = await client.get('https://www.mediafire.com/api/1.5/file/get_info.php', {
          params: {
            response_format: 'json',
            quick_key: quickKeyMatch[1]
          },
          timeout: 5000
        })

        const info = api.data?.response?.file_info

        if (info) {
          privacy = info.privacy || null
          owner_name = info.owner_name || null
          if (info.created) uploaded = formatDate(info.created)
          if (!filename && info.filename) filename = cleanFilename(info.filename)
        }
      } catch {}
    }

    return {
      filename: filename || '',
      filetype: filetype || '',
      mimetype: mimetype || '',
      filesize: filesize || '',
      uploaded: uploaded ? formatDate(uploaded) : '',
      privacy: privacy || '',
      owner_name: owner_name || '',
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

      const result = await scrapeMediaFire(url)

      res.json({
        status: true,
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