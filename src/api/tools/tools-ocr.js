/*
 * Image to Text (OCR)
 * Base  : https://www.imagetotext.io
 * Route : GET /tools/imagetotext
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const fs = require('node:fs')
  const path = require('node:path')
  const os = require('node:os')
  const crypto = require('node:crypto')

  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  const BASE_URL = 'https://www.imagetotext.io/'

  // Carpeta temporal
  const TMP_DIR = path.join(os.tmpdir(), 'imagetotext')
  if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true })

  const client = axios.create({
    timeout: 60000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
  })

  let cookieJar = ''

  function timestamp() {
    return new Date().toLocaleString('sv-SE').replace('T', ' ')
  }

  function uniqueKey() {
    return 'key_' + Math.random().toString(36).substring(2, 10)
  }

  function eTrackKey() {
    return Date.now() + Math.random().toString(36).substring(2, 22)
  }

  function extToMime(ext) {
    const map = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      gif: 'image/gif',
      bmp: 'image/bmp',
      tiff: 'image/tiff'
    }
    return map[ext] || 'image/png'
  }

  function readDimension(buffer) {
    const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)

    if (buffer[0] === 0x89 && buffer[1] === 0x50) {
      const pos = 16
      return `${view.getUint32(pos, false)} x ${view.getUint32(pos + 4, false)}`
    }

    if (buffer[0] === 0xFF && buffer[1] === 0xD8) {
      let pos = 2
      while (pos < buffer.length) {
        if (buffer[pos] !== 0xFF) { pos += 1; continue }
        const marker = buffer[pos + 1]
        if (marker === 0xD9 || marker === 0xDA) break
        if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
          return `${(view.getUint16(pos + 7, false) * 256) + view.getUint16(pos + 5, false)} x ${view.getUint16(pos + 5, false)}`
        }
        pos += 2 + view.getUint16(pos + 2, false)
      }
    }

    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
      return `${view.getUint16(6, true)} x ${view.getUint16(8, true)}`
    }

    if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
        buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
      let pos = 12
      while (pos < buffer.length) {
        const chunk = buffer.subarray(pos, pos + 4)
        const fourcc = String.fromCharCode(...chunk)
        const size = view.getUint32(pos + 4, true)
        if (fourcc === 'VP8 ') {
          const w = view.getUint16(pos + 10, true) & 0x3FFF
          const h = view.getUint16(pos + 12, true) & 0x3FFF
          return `${w} x ${h}`
        }
        if (fourcc === 'VP8L') {
          const bits = view.getUint32(pos + 9, true)
          const w = (bits & 0x3FFF) + 1
          const h = ((bits >> 14) & 0x3FFF) + 1
          return `${w} x ${h}`
        }
        if (fourcc === 'VP8X') {
          const w = 1 + (buffer[pos + 12] | (buffer[pos + 13] << 8) | (buffer[pos + 14] << 16))
          const h = 1 + (buffer[pos + 15] | (buffer[pos + 16] << 8) | (buffer[pos + 17] << 16))
          return `${w} x ${h}`
        }
        pos += 8 + size + (size & 1 ? 1 : 0)
      }
    }

    return '400 x 100'
  }

  function parseCookies(headers) {
    const raw = headers?.['set-cookie'] || []
    const arr = Array.isArray(raw) ? raw : [raw]
    const cookies = {}

    for (const c of arr) {
      if (!c) continue
      const [pair] = String(c).split(';')
      const [k, v] = pair.split('=')
      if (k && v) cookies[k.trim()] = v.trim()
    }

    return cookies
  }

  function cookiesToString(obj) {
    return Object.entries(obj).map(([k, v]) => `${k}=${v}`).join('; ')
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ─── Descarga la imagen y la guarda en disco temporal ───
  async function downloadToFile(imageUrl) {
    const res = await client.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 30000,
      headers: { 'User-Agent': USER_AGENT }
    })

    const buffer = Buffer.from(res.data)
    const contentType = res.headers['content-type'] || ''

    let ext = 'png'
    if (contentType.includes('jpeg') || contentType.includes('jpg')) ext = 'jpg'
    else if (contentType.includes('png')) ext = 'png'
    else if (contentType.includes('webp')) ext = 'webp'
    else if (contentType.includes('gif')) ext = 'gif'
    else if (contentType.includes('bmp')) ext = 'bmp'
    else if (contentType.includes('tiff')) ext = 'tiff'
    else {
      const urlExt = imageUrl.split('?')[0].split('.').pop()?.toLowerCase()
      if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff'].includes(urlExt)) ext = urlExt
    }

    const token = crypto.randomBytes(8).toString('hex')
    const filename = `${token}.${ext}`
    const filePath = path.join(TMP_DIR, filename)

    fs.writeFileSync(filePath, buffer)

    return { filePath, filename, buffer, ext }
  }

  // ─── Sesión inicial ───
  async function getSession() {
    const res = await client.get(BASE_URL, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    })

    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const match = html.match(/<meta name="_token" content="([^"]+)"/)
    const token = match ? match[1] : ''

    const newCookies = parseCookies(res.headers)
    if (Object.keys(newCookies).length) {
      cookieJar = cookiesToString(newCookies)
    }

    if (!token) throw new Error('No se pudo obtener token CSRF')

    return { token, cookies: cookieJar }
  }

  // ─── Resolver captcha ───
  async function solveCaptcha(token, cookies) {
    const url = `${BASE_URL}emd/captcha-verify/${Date.now()}`
    const body = new URLSearchParams({
      emd_captcha_1: '14Ox1S7NnuT8nuuaUfQVitn5M6yn9HVT2ntB21p6zX',
      emd_captcha_2: '',
      emd_captcha_3: String(Date.now() / 1000),
      emd_is_tool_premium: '0'
    }).toString()

    const res = await client.post(url, body, {
      headers: {
        'User-Agent': USER_AGENT,
        'X-CSRF-TOKEN': token,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Accept': '*/*',
        'X-Requested-With': 'XMLHttpRequest',
        'Origin': BASE_URL.replace(/\/$/, ''),
        'Referer': BASE_URL,
        'Cookie': cookies
      }
    })

    const json = safeJson(res.data)
    if (!json) throw new Error('Captcha no devolvió JSON')
    if (!json.request) throw new Error('Captcha rechazado')

    return { reqKey: json.req_key, keyTime: json.key_time }
  }

  // ─── Conversión usando el archivo temporal ───
  async function convertImage(fileInfo, token, cookies, captcha) {
    // Leer el archivo desde disco (como el script original)
    const buffer = fs.readFileSync(fileInfo.filePath)
    const mime = extToMime(fileInfo.ext)
    const base64 = `data:${mime};base64,${buffer.toString('base64')}`
    const sizeKB = (buffer.length / 1024).toFixed(2) + ' KB'
    const dimension = readDimension(buffer)
    const unique = uniqueKey()
    const ts = timestamp()
    const eTrack = eTrackKey()

    const form = new URLSearchParams()
    form.append('base64', base64)
    form.append('imgname', fileInfo.filename)
    form.append('size', sizeKB)
    form.append('uniqueKey', unique)
    form.append('_token', token)
    form.append('e_track_key', eTrack)
    form.append('req_key', captcha.reqKey)
    form.append('tool_key', 'image_to_text')
    form.append('tool_id', '1')
    form.append('parent_id', '1')
    form.append('emd_is_tool_premium', '0')
    form.append('user_got_captcha_result_at', ts)
    form.append('user_clicked_on_button_at', ts)
    form.append('req_key_2', captcha.reqKey)
    form.append('req_key_generate_time', captcha.keyTime)
    form.append('dimension', dimension)
    form.append('get_dimension_before', ts)
    form.append('get_dimension_after', ts)
    form.append('converter_function_took_time', ts)

    const res = await client.post(`${BASE_URL}free-image-to-text`, form.toString(), {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': '*/*',
        'X-Requested-With': 'XMLHttpRequest',
        'Origin': BASE_URL.replace(/\/$/, ''),
        'Referer': BASE_URL,
        'X-CSRF-TOKEN': token,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Cookie': cookies
      }
    })

    const json = safeJson(res.data)
    if (!json) throw new Error('Conversión no devolvió JSON')
    if (json.error) throw new Error('Conversión fallida: ' + (json.message || json.error))

    return { json, dimension, sizeKB }
  }

  function cleanText(raw) {
    return String(raw || '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim()
  }

  // ============================
  //  GET /tools/imagetotext
  // ============================
  app.get('/tools/ocr', async (req, res) => {
    let fileInfo = null

    try {
      const { url, clean = '1' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL de imagen inválida'
        })
      }

      const started = Date.now()

      // 1. Descargar imagen a disco temporal
      fileInfo = await downloadToFile(url)

      // 2. Obtener sesión
      const { token, cookies } = await getSession()

      // 3. Resolver captcha
      const captcha = await solveCaptcha(token, cookies)

      // 4. Convertir usando el archivo en disco
      const { json, dimension, sizeKB } = await convertImage(fileInfo, token, cookies, captcha)

      // 5. Limpiar texto
      const text = clean === '0' ? (json.text || '') : cleanText(json.text || '')

      res.json({
        status: true,
        data: {
          text,
          raw: json.text || null,
          dimension,
          size: sizeKB,
          filename: fileInfo.filename
        },
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })

    } finally {
      // Siempre borrar el archivo temporal
      if (fileInfo?.filePath && fs.existsSync(fileInfo.filePath)) {
        try { fs.unlinkSync(fileInfo.filePath) } catch (_) {}
      }
    }
  })

  // Limpieza al arrancar (borrar restos antiguos)
  try {
    const old = fs.readdirSync(TMP_DIR)
    for (const f of old) {
      try { fs.unlinkSync(path.join(TMP_DIR, f)) } catch (_) {}
    }
  } catch (_) {}

}