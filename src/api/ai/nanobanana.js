/*
 * Image Edit AI (photoeditorai.io)
 * Route : GET /ai/photoeditor
 */

module.exports = function (app) {
  const axios = require('axios')
  const formData = require('form-data')

  const API = 'https://api.photoeditorai.io'

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3'

  const BASE_HEADERS = {
    'Origin': 'https://photoeditorai.io',
    'Referer': 'https://photoeditorai.io/',
    'User-Agent': UA
  }

  function generateProductSerial() {
    const characters = 'abcdefghijklmnopqrstuvwxyz0123456789'
    let serial = ''
    for (let i = 0; i < 32; i++) {
      serial += characters.charAt(Math.floor(Math.random() * characters.length))
    }
    return serial
  }

  async function downloadImage(imageUrl) {
    const res = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxRedirects: 5
    })
    return Buffer.from(res.data)
  }

  async function editImage(imageUrl, prompt) {
    // 1. Descargar imagen
    const buffer = await downloadImage(imageUrl)

    // 2. Preparar el form
    const form = new formData()
    form.append('model_name', 'photoeditor_4.0')
    form.append('feature', 'photo_editor')
    form.append('target_images', buffer, {
      filename: `image-${Date.now()}.jpg`,
      contentType: 'image/jpeg'
    })
    form.append('prompt', prompt)
    form.append('ratio', 'match_input_image')
    form.append('image_resolution', '1K')

    const productSerial = generateProductSerial()

    // 3. Crear job
    const createRes = await axios.post(
      `${API}/pe/photo-editor/create-job`,
      form,
      {
        headers: {
          ...form.getHeaders(),
          'Product-Serial': productSerial,
          ...BASE_HEADERS
        },
        timeout: 60000,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        validateStatus: s => s < 600
      }
    )

    const createData = createRes.data
    if (!createData || createData.code !== 100000) {
      throw new Error('Error al crear job: ' + (createData?.message || 'code ' + createData?.code))
    }

    const jobId = createData.result?.job_id
    if (!jobId) throw new Error('No se devolvió job_id')

    // 4. Poll hasta que esté listo
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 5000))

      const statusRes = await axios.get(
        `${API}/pe/photo-editor/get-job/${jobId}?feature=photo_editor`,
        {
          headers: {
            'Product-Serial': productSerial,
            ...BASE_HEADERS
          },
          timeout: 30000,
          validateStatus: s => s < 600
        }
      )

      const statusData = statusRes.data
      const status = statusData?.result?.status

      if (status === 2) {
        return {
          job_id: jobId,
          serial: productSerial,
          raw: statusData
        }
      }
    }

    throw new Error('La edición falló o expiró el tiempo (timeout)')
  }

  // ============================
  //  GET /ai/photoeditor
  // ============================
  app.get('/ai/nanobanana', async (req, res) => {
    try {
      const { url, prompt } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }
      if (!prompt) {
        return res.json({ status: false, message: '❀ Falta parametro ?prompt=' })
      }

      const started = Date.now()
      const result = await editImage(url, prompt)

      // Extraer la URL de la imagen editada (viene en result.images/url/etc.)
      const r = result.raw?.result || {}
      const outputUrl =
        r.image_url ||
        r.images?.[0]?.url ||
        r.images?.[0] ||
        r.url ||
        r.output ||
        r.result_url ||
        null

      res.json({
        status: true,
        job_id: result.job_id,
        prompt,
        result_url: outputUrl,
        images: r.images || null,
        raw: result.raw,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

}