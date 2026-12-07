const axios = require('axios')
const crypto = require('crypto')

module.exports = function (app) {
  const SITE = 'https://unwatermark.ai'
  const API = 'https://api.unwatermark.ai/api'
  const PRODUCT_CODE = '067003'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  const MAX_PROMPT = 1000
  const RATIOS = ['match_input_image', '1:1', '3:2', '2:3', '9:16', '16:9', '3:4', '4:3']

  const MODELS = {
    flux_kontext: { name: 'Flux Kontext', credits: 1, free: true, fusion: false, available: true, create: '/web/v1/photo-editor-flux-kontext/create-job', get: '/web/v1/photo-editor-flux-kontext/get-job' },
    nano_banana: { name: 'Nano Banana', credits: 5, free: true, fusion: true, available: true, create: '/web/v1/photo-editor-nano-banana/create-job', get: '/web/v1/photo-editor-nano-banana/get-job' },
    seedream: { name: 'Seedream', credits: 3, free: false, fusion: true, available: true, create: '/web/v1/photo-editor-seedream/create-job', get: '/web/v1/photo-editor-seedream/get-job' },
    flux_2_pro: { name: 'Flux 2 Pro', credits: 5, free: false, fusion: true, available: true, create: '/web/v1/photo-editor-flux-2-pro/create-job', get: '/web/v1/photo-editor-flux-2-pro/get-job' },
    nano_banana_pro: { name: 'Nano Banana Pro', credits: 20, free: false, fusion: true, available: true, create: '/web/v1/photo-editor-nano-banana-pro/create-job', get: '/web/v1/photo-editor-nano-banana-pro/get-job' },
    p_image_edit: { name: 'P Image Edit', credits: null, free: false, fusion: false, available: false, reason: 'Temporarily suspended', create: '/web/v1/photo-editor-p-image-edit/create-job', get: '/web/v1/photo-editor-p-image-edit/get-job' }
  }

  const CODES = { SUCCESS: 100000, CREATED: 300000, PROCESSING: 300006, FAILED: 300008, NO_FREE: 300017, SUSPENDED: 400000, LIMIT: 400101, TIMEOUT: 400201, NOT_FOUND: 400202, PARAM: 400301, LOGIN_LIMIT: 200008 }
  const ROTATE = [CODES.NO_FREE, CODES.LIMIT, CODES.LOGIN_LIMIT]
  const delay = ms => new Promise(r => setTimeout(r, ms))

  function headers(serial, token) {
    return {
      origin: SITE,
      referer: SITE + '/',
      'user-agent': UA,
      'Product-Serial': serial,
      'Product-Code': PRODUCT_CODE,
      ...(token ? { authorization: token } : {})
    }
  }

  function apiMessage(json) {
    const m = json?.message
    if (typeof m === 'string') return m
    if (m && typeof m === 'object') return m.en || m.zh || m.id || JSON.stringify(m)
    if (json?.detail) return JSON.stringify(json.detail)
    return 'Unknown API error'
  }

  function statusForCode(code, fallback = 400) {
    if ([CODES.NO_FREE, CODES.LIMIT, CODES.LOGIN_LIMIT].includes(code)) return 429
    if (code === CODES.SUSPENDED) return 403
    if (code === CODES.NOT_FOUND) return 404
    if (code === CODES.TIMEOUT) return 504
    if (code === CODES.FAILED) return 502
    return fallback
  }

  function sniffType(buf) {
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
    if (buf.subarray(0, 3).toString() === 'GIF') return 'image/gif'
    return 'image/png'
  }

  function decodeBase64(value, i) {
    const match = value.match(/^data:([^;,]+)?(?:;base64)?,(.*)$/s)
    const raw = match ? match[2] : value
    const data = Buffer.from(raw.replace(/\s+/g, ''), 'base64')
    if (!data.length) throw new Error('Base64 inválido')
    const type = match?.[1]?.startsWith('image/') ? match[1] : sniffType(data)
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[type] || 'png'
    return { name: `input_${i}.${ext}`, type, data }
  }

  async function getImage(value, i) {
    if (typeof value !== 'string') throw new Error('Imagen inválida')

    if (value.startsWith('data:') || /^[A-Za-z0-9+/=\s]+$/.test(value) && value.length > 100) {
      return decodeBase64(value, i)
    }

    if (!/^https?:\/\//i.test(value)) throw new Error('Las imágenes deben ser URL o base64')

    const u = new URL(value)
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('URL inválida')

    const r = await axios.get(value, {
      responseType: 'arraybuffer',
      timeout: 60000,
      maxContentLength: 15 * 1024 * 1024,
      headers: { 'user-agent': UA }
    })

    const data = Buffer.from(r.data)
    const type = r.headers['content-type']?.split(';')[0] || sniffType(data)
    if (!type.startsWith('image/')) throw new Error(`El enlace no es una imagen: ${value}`)
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[type] || 'png'

    return { name: `input_${i}.${ext}`, type, data }
  }

  function multipart(files, fields) {
    const boundary = '----unwatermark' + crypto.randomBytes(8).toString('hex')
    const chunks = []

    for (const file of files) {
      chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="target_images"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`))
      chunks.push(file.data)
      chunks.push(Buffer.from('\r\n'))
    }

    for (const [key, value] of Object.entries(fields)) {
      chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`))
    }

    chunks.push(Buffer.from(`--${boundary}--\r\n`))
    return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` }
  }

  async function createJob(model, files, prompt, ratio, serial, token) {
    const form = multipart(files, { prompt, ratio })
    const r = await axios.post(API + model.create, form.body, {
      headers: {
        ...headers(serial, token),
        'content-type': form.contentType,
        'content-length': form.body.length
      },
      timeout: 60000,
      validateStatus: () => true
    })
    return r.data
  }

  async function pollJob(model, jobId, serial, token, timeout = 180000) {
    const deadline = Date.now() + timeout
    let last = null

    while (Date.now() < deadline) {
      await delay(2000)

      try {
        const r = await axios.get(`${API}${model.get}/${jobId}`, {
          headers: headers(serial, token),
          timeout: 30000,
          validateStatus: () => true
        })

        const json = r.data
        last = json

        if (json.code === CODES.SUCCESS && json.result?.output_url) return json.result

        if ([CODES.FAILED, CODES.TIMEOUT, CODES.NOT_FOUND, CODES.SUSPENDED].includes(json.code)) {
          const e = new Error(apiMessage(json))
          e.code = json.code
          e.status = statusForCode(json.code)
          throw e
        }

        if (![CODES.PROCESSING, CODES.SUCCESS, ...ROTATE].includes(json.code)) {
          const e = new Error(apiMessage(json))
          e.code = json.code
          e.status = statusForCode(json.code)
          throw e
        }
      } catch (e) {
        if (e.code && [CODES.FAILED, CODES.TIMEOUT, CODES.NOT_FOUND, CODES.SUSPENDED].includes(e.code)) throw e
        if (e.status && e.status !== 429) throw e
      }
    }

    const e = new Error(`Tiempo de espera agotado. Job: ${jobId}`)
    e.status = 504
    e.job_id = jobId
    e.last_response = last
    throw e
  }

  async function edit(req, res, fusion) {
    try {
      const body = req.body || {}
      const q = req.query || {}

      const rawImages = body.images ?? q.images ?? body.image ?? q.image
      const images = Array.isArray(rawImages) ? rawImages : typeof rawImages === 'string' ? rawImages.split(',').map(x => x.trim()).filter(Boolean) : []

      if (!images.length) return res.status(400).json({ status: false, error: 'Falta image o images' })

      if (fusion && (images.length < 2 || images.length > 5)) {
        return res.status(400).json({ status: false, error: 'Fusion requiere de 2 a 5 imágenes' })
      }

      if (!fusion && images.length !== 1) {
        return res.status(400).json({ status: false, error: 'La edición individual requiere exactamente 1 imagen' })
      }

      const modelId = String(body.model || q.model || (fusion ? 'nano_banana' : 'flux_kontext')).toLowerCase().replace(/[\s-]+/g, '_')
      const model = MODELS[modelId]

      if (!model) return res.status(400).json({ status: false, error: 'Modelo desconocido', models: Object.keys(MODELS) })
      if (!model.available) return res.status(400).json({ status: false, error: model.reason })
      if (fusion && !model.fusion) return res.status(400).json({ status: false, error: `${model.name} no soporta fusion` })

      const token = body.token || q.token || process.env.UNWATERMARK_TOKEN || null
      if (!model.free && !token) return res.status(403).json({ status: false, error: `${model.name} requiere token/login` })

      const prompt = String(body.prompt || q.prompt || (fusion
        ? 'Merge all people from uploaded images into one natural group photo, consistent lighting and perspective, seamless composition, professional photography'
        : 'Remove original background, replace with beautiful sunset beach with palm trees, seamless compositing, clean edges, professional')).trim()

      const ratio = String(body.ratio || q.ratio || 'match_input_image')

      if (!prompt) return res.status(400).json({ status: false, error: 'Prompt vacío' })
      if (prompt.length > MAX_PROMPT) return res.status(400).json({ status: false, error: 'Prompt máximo 1000 caracteres' })
      if (!RATIOS.includes(ratio)) return res.status(400).json({ status: false, error: 'Ratio inválido', ratios: RATIOS })

      const serial = crypto.randomBytes(16).toString('hex')
      const started = Date.now()
      const files = await Promise.all(images.map((x, i) => getImage(x, i + 1)))

      const created = await createJob(model, files, prompt, ratio, serial, token)

      if (created.code !== CODES.CREATED || !created.result?.job_id) {
        return res.status(statusForCode(created.code, 400)).json({
          status: false,
          error: apiMessage(created),
          code: created.code,
          response: created
        })
      }

      const jobId = created.result.job_id
      const result = await pollJob(model, jobId, serial, token, Math.min(Number(body.timeout || q.timeout || 180) * 1000, 300000))

      const output = Array.isArray(result.output_url) ? result.output_url : [result.output_url]

      return res.json({
        status: true,
        engine: 'unwatermark.ai AI Photo Editor',
        model: modelId,
        mode: fusion ? 'fusion' : 'single',
        prompt,
        ratio,
        elapsed_ms: Date.now() - started,
        data: {
          job_id: result.job_id || jobId,
          status: result.status,
          input_url: result.input_url || null,
          output_url: output,
          credits_cost: result.credits_cost ?? created.result.credits_cost ?? null,
          remaining_free_times: result.remaining_free_times ?? created.result.remaining_free_times ?? null,
          refresh_seconds: result.refresh_seconds ?? created.result.refresh_seconds ?? null
        }
      })
    } catch (e) {
      return res.status(e.status || 500).json({
        status: false,
        error: e.message,
        ...(e.code ? { code: e.code } : {}),
        ...(e.job_id ? { job_id: e.job_id } : {})
      })
    }
  }

  app.get('/ai/nanobanana/models', (req, res) => {
    res.json({
      status: true,
      models: Object.entries(MODELS).map(([id, m]) => ({
        id,
        name: m.name,
        credits: m.credits,
        free: m.free,
        fusion: m.fusion,
        available: m.available,
        ...(m.reason ? { reason: m.reason } : {})
      })),
      ratios: RATIOS
    })
  })

  app.all('/ai/nanobanana', async (req, res) => {
    if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ status: false, error: 'Method not allowed' })
    return edit(req, res, false)
  })

  app.all('/ai/nanobanana/fusion', async (req, res) => {
    if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ status: false, error: 'Method not allowed' })
    return edit(req, res, true)
  })
}