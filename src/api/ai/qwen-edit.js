/*
 * Qwen Image Edit
 * Route : GET /ai/qwenedit
 */

module.exports = function (app) {
  const https = require('https')
  const FormData = require('form-data')
  const axios = require('axios')

  const BASE = 'https://prithivmlmods-qwen-image-edit-object-manipulator.hf.space'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'

  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

  let defaultLora = null

  function mimeFromBuffer(buf) {
    if (!buf || !buf.length) return 'image/png'
    if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png'
    if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg'
    if (buf.slice(8, 12).toString() === 'WEBP') return 'image/webp'
    return 'image/png'
  }

  function decodeDataUrl(str) {
    const m = str.match(/^data:(image\/[\w.+-]+);base64,(.+)$/s)
    if (m) return { buffer: Buffer.from(m[2], 'base64'), mime: m[1] }
    const buffer = Buffer.from(str, 'base64')
    return { buffer, mime: mimeFromBuffer(buffer) }
  }

  async function fetchConfig() {
    if (defaultLora) return
    const r = await axios.get(BASE + '/api/config', {
      headers: { 'User-Agent': UA },
      timeout: 15000
    })
    const loras = r.data && r.data.loras
    defaultLora = (loras && loras.length) ? loras[0] : 'Qwen-Image-Edit-2511-Object-Adder'
  }

  async function callEdit(b64, prompt) {
    const payload = {
      data: [JSON.stringify([b64]), prompt, defaultLora, 0, true, 1.0, 8]
    }

    const r = await axios.post(BASE + '/gradio_api/call/edit_image', payload, {
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        'Origin': BASE,
        'Referer': BASE + '/'
      },
      timeout: 60000,
      validateStatus: s => s < 600
    })

    const eventId = (r.data && r.data.event_id) || r.data
    if (!eventId || typeof eventId !== 'string') {
      throw new Error('event_id inválido: ' + JSON.stringify(r.data).slice(0, 200))
    }
    return eventId
  }

  function pollResult(eventId) {
    return new Promise(function (resolve, reject) {
      if (!eventId || typeof eventId !== 'string') {
        return reject(new Error('eventId no es string'))
      }

      const full = BASE + '/gradio_api/call/edit_image/' + encodeURIComponent(eventId)
      let urlObj
      try { urlObj = new URL(full) } catch { return reject(new Error('URL inválida')) }

      const opts = {
        hostname: urlObj.hostname,
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        headers: {
          'User-Agent': UA,
          'Accept': 'text/event-stream',
          'Origin': BASE,
          'Referer': BASE + '/'
        }
      }

      const req = https.request(opts, function (res) {
        let buf = ''
        let lastEvent = ''

        res.on('data', function (chunk) {
          buf += chunk.toString()
          const lines = buf.split('\n')
          buf = lines.pop()

          for (const line of lines) {
            if (line.indexOf('event: ') === 0) {
              lastEvent = line.slice(7).trim()
              continue
            }
            if (line.indexOf('data: ') !== 0) continue
            const raw = line.slice(6).trim()
            if (!raw) continue

            try {
              const j = JSON.parse(raw)
              const errMsg = (j && (j.error || j.message)) || ''

              if (errMsg) return reject(new Error(errMsg))

              if (lastEvent === 'complete' || lastEvent === 'process_completed') {
                const out = Array.isArray(j) ? j[0] : (j && j.data && j.data[0])
                if (out && out.image) return resolve(out.image)
                if (out && out.url) return resolve({ url: out.url })
                if (typeof out === 'string' && out.length > 100) return resolve(out)
              }

              if (Array.isArray(j)) {
                const out = j[0]
                if (out && out.image) return resolve(out.image)
                if (out && out.url) return resolve({ url: out.url })
                if (typeof out === 'string' && out.length > 100) return resolve(out)
              }

              if (j && j.msg === 'process_completed') {
                const out = j.output && j.output.data && j.output.data[0]
                if (out && out.image) return resolve(out.image)
                if (out && out.url) return resolve({ url: out.url })
              }
            } catch {}
          }
        })

        res.on('end', () => reject(new Error('stream terminado sin resultado')))
        res.on('error', reject)
      })

      req.on('error', reject)
      req.setTimeout(120000, () => {
        req.destroy()
        reject(new Error('poll timeout'))
      })

      req.end()
    })
  }

  async function qwenEdit(imageBuffer, prompt) {
    const mime = mimeFromBuffer(imageBuffer)
    const b64 = 'data:' + mime + ';base64,' + imageBuffer.toString('base64')
    const eventId = await callEdit(b64, prompt)
    return pollResult(eventId)
  }

  async function downloadBuffer(url) {
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      throw new Error('URL de descarga inválida: ' + url)
    }
    const r = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxRedirects: 5
    })
    return Buffer.from(r.data)
  }

  async function uploadToMirror(buffer, filename) {
    if (!buffer || !buffer.length) throw new Error('Buffer vacío')

    const errors = []

    // 1. Uguu
    try {
      const form = new FormData()
      form.append('files[]', buffer, { filename })

      const res = await axios.post('https://uguu.se/upload.php', form, {
        headers: { ...form.getHeaders(), 'User-Agent': UA },
        timeout: 30000,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        validateStatus: () => true
      })

      const url = res.data?.files?.[0]?.url
      if (res.status === 200 && url) return { url, mirror: 'uguu' }
      errors.push('uguu: HTTP ' + res.status)
    } catch (e) { errors.push('uguu: ' + e.message) }

    // 2. 0x0.st
    try {
      const form = new FormData()
      form.append('file', buffer, { filename })

      const res = await axios.post('https://0x0.st', form, {
        headers: { ...form.getHeaders(), 'User-Agent': UA },
        timeout: 30000,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        validateStatus: () => true
      })

      const url = typeof res.data === 'string' ? res.data.trim() : null
      if (res.status === 200 && url && url.startsWith('http')) return { url, mirror: '0x0.st' }
      errors.push('0x0.st: HTTP ' + res.status)
    } catch (e) { errors.push('0x0.st: ' + e.message) }

    // 3. Catbox
    try {
      const form = new FormData()
      form.append('reqtype', 'fileupload')
      form.append('fileToUpload', buffer, { filename })

      const res = await axios.post('https://catbox.moe/user/api.php', form, {
        headers: { ...form.getHeaders(), 'User-Agent': UA },
        timeout: 30000,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        validateStatus: () => true
      })

      const url = typeof res.data === 'string' ? res.data.trim() : null
      if (res.status === 200 && url && url.startsWith('http')) return { url, mirror: 'catbox' }
      errors.push('catbox: HTTP ' + res.status)
    } catch (e) { errors.push('catbox: ' + e.message) }

    throw new Error('Todos los mirrors fallaron → ' + errors.join(' | '))
  }

  app.get('/ai/qwenedit', async (req, res) => {
    try {
      const { url, prompt } = req.query

      if (!url || !prompt) {
        return res.json({ status: false, message: '❀ Faltan parametros ?url= y ?prompt=' })
      }

      const started = Date.now()

      const imageBuffer = await downloadBuffer(url)
      if (!imageBuffer.length) throw new Error('La imagen descargada está vacía')

      await fetchConfig()

      const result = await qwenEdit(imageBuffer, prompt)
      if (!result) throw new Error('No se obtuvo resultado del modelo')

      let resultBuf
      let filename

      if (typeof result === 'string' && /^https?:\/\//.test(result)) {
        resultBuf = await downloadBuffer(result)
        filename = 'qwen_' + Date.now() + '.' + (EXT[mimeFromBuffer(resultBuf)] || 'png')
      } else if (typeof result === 'string') {
        const dec = decodeDataUrl(result)
        resultBuf = dec.buffer
        filename = 'qwen_' + Date.now() + '.' + (EXT[dec.mime] || 'png')
      } else if (result && result.url) {
        resultBuf = await downloadBuffer(result.url)
        filename = 'qwen_' + Date.now() + '.' + (EXT[mimeFromBuffer(resultBuf)] || 'png')
      } else {
        throw new Error('Formato de output no reconocido')
      }

      if (!resultBuf || !resultBuf.length) throw new Error('El resultado no es un buffer válido')

      const { url: link, mirror } = await uploadToMirror(resultBuf, filename)

      res.json({
        status: true,
        prompt,
        lora: defaultLora,
        result_url: link,
        mirror,
        size: resultBuf.length,
        filename,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

}