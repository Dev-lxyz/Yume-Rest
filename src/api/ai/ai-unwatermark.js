/*
 * Unwatermark AI (Image Editor)
 * Base  : https://api.unwatermark.ai
 * Route : GET /tools/unwatermark
 *
 * Source : https://whatsapp.com/channel/0029VbDWBmtA89MamPba8q3f
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const FormData = require('form-data')

  const API = 'https://api.unwatermark.ai'

  const BASE_HEADERS = {
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Origin': 'https://unwatermark.ai',
    'Referer': 'https://unwatermark.ai/',
    'Product-Code': '067003',
    'Product-Serial': 'ukva7y',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  // ─── Descarga la imagen remota ───
  async function downloadImage(url) {
    const res = await client.get(url, {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxRedirects: 5,
      headers: { 'User-Agent': BASE_HEADERS['User-Agent'] }
    })

    if (res.status >= 400) throw new Error(`No se pudo descargar la imagen (HTTP ${res.status})`)

    const buffer = Buffer.from(res.data)
    if (!buffer.length) throw new Error('Imagen vacía')

    return {
      buffer,
      contentType: res.headers['content-type'] || 'image/jpeg'
    }
  }

  // ─── Crear job ───
  async function createJob(imageBuffer, contentType, prompt) {
    const form = new FormData()

    form.append('target_images', imageBuffer, {
      filename: 'image.jpg',
      contentType: contentType || 'image/jpeg'
    })
    form.append('prompt', prompt)
    form.append('ratio', 'match_input_image')

    const res = await client.post(
      `${API}/api/web/v1/photo-editor-flux-kontext/create-job`,
      form,
      {
        headers: {
          ...form.getHeaders(),
          ...BASE_HEADERS
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        timeout: 120000
      }
    )

    const data = safeJson(res.data)
    if (!data) throw new Error('Respuesta no JSON al crear job')

    const jobId = data?.result?.job_id
    if (!jobId) {
      throw new Error('No se pudo crear el job: ' + JSON.stringify(data).slice(0, 300))
    }

    return { jobId, raw: data }
  }

  // ─── Esperar resultado ───
  async function pollResult(jobId, maxAttempts = 90) {
    let lastResult = null

    for (let i = 1; i <= maxAttempts; i++) {
      await new Promise(resolve => setTimeout(resolve, 2000))

      const res = await client.get(
        `${API}/api/web/v1/photo-editor-flux-kontext/get-job/${jobId}`,
        {
          headers: BASE_HEADERS,
          timeout: 30000
        }
      )

      const data = safeJson(res.data)
      if (!data) continue

      lastResult = data
      const status = data?.result?.status

      // Estados de éxito
      if (
        status === 1 || status === 2 || status === 3 || status === 4 ||
        status === 'success' || status === 'completed' ||
        status === 'complete' || status === 'finished' || status === 'done'
      ) {
        return { success: true, data, attempts: i }
      }

      // Estados de error
      if (
        status === -1 || status === 'failed' ||
        status === 'error' || status === 'cancelled' || status === 'canceled'
      ) {
        return { success: false, data, attempts: i }
      }
    }

    return { success: false, data: lastResult, attempts: maxAttempts, timeout: true }
  }

  // ============================
  //  GET /tools/unwatermark
  // ============================
  app.get('/tools/unwatermark', async (req, res) => {
    try {
      const { url, image, prompt, ratio } = req.query
      const input = url || image

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= (URL de la imagen)'
        })
      }

      if (!/^https?:\/\//i.test(input)) {
        return res.json({
          status: false,
          message: '❀ URL de imagen inválida'
        })
      }

      const finalPrompt = prompt || 'remove the text'

      const started = Date.now()

      // 1. Descargar imagen
      const { buffer, contentType } = await downloadImage(input)

      // 2. Crear job
      const { jobId } = await createJob(buffer, contentType, finalPrompt)

      // 3. Polling
      const poll = await pollResult(jobId)

      const raw = poll.data
      const job = raw?.result || {}

      // Extraer URL de la imagen editada
      const outputUrl =
        job.image_url ||
        job.images?.[0]?.url ||
        job.images?.[0] ||
        job.url ||
        job.output ||
        job.result_url ||
        null

      if (!poll.success || !outputUrl) {
        return res.json({
          status: false,
          message: poll.timeout
            ? 'Timeout: la edición tardó más de 3 minutos'
            : (job.message || 'No se pudo generar la imagen'),
          job_id: jobId,
          attempts: poll.attempts,
          raw
        })
      }

      res.json({
        status: true,
        job_id: jobId,
        prompt: finalPrompt,
        result_url: outputUrl,
        image_size: buffer.length,
        image_size_mb: toMB(buffer.length),
        time_ms: Date.now() - started,
        raw
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}