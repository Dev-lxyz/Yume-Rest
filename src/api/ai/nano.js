const axios = require('axios')
const crypto = require('crypto')

async function text2img(prompt) {
  const deviceId = crypto.randomBytes(16).toString('hex')

  const { data: p_data } = await axios.post(
    'https://api-preview.apirouter.ai/api/v1/deepimg/nano-banana-free',
    {
      prompt,
      size: '1024x1024',
      n: 1,
      output_format: 'png',
      model: 65,
      device_id: deviceId
    },
    { headers: { 'Content-Type': 'application/json' } }
  )

  const url = p_data?.data?.images?.[0]?.url
  if (!url) throw new Error('No se pudo generar la imagen')

  return url
}

async function img2img(imageUrl, prompt) {
  const deviceId = crypto.randomBytes(16).toString('hex')
  const filename = `${Date.now()}.jpeg`

  // ─── pide una signed url para subir la imagen ───
  const { data: s_res } = await axios.post(
    'https://api-preview.apirouter.ai/api/v1/images/signed-url',
    { type: 'image', filename },
    { headers: { 'Content-Type': 'application/json' } }
  )
  const s_data = s_res.data

  // ─── descarga la imagen de origen y la sube al signed url ───
  const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer' })
  await axios.put(s_data.signedUrl, imgRes.data, {
    headers: { 'Content-Type': 'image/jpeg' }
  })

  const { data: p_data } = await axios.post(
    'https://api-preview.apirouter.ai/api/v1/deepimg/image-nano-banana-free',
    {
      images: [`https://middle.ihomepage.app/${s_data.key}`],
      prompt,
      aspect_ratio: '1:1',
      device_id: deviceId
    },
    { headers: { 'Content-Type': 'application/json' } }
  )

  const url = p_data?.data?.images?.[0]?.url
  if (!url) throw new Error('No se pudo generar la imagen')

  return url
}

module.exports = function (app) {

  // ─── Cache 5 minutos (solo para img2img, cada prompt de texto pide algo nuevo) ───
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

  // GET /ai/text2img?prompt=...
  app.get('/ai/text2img', async (req, res) => {
    try {
      const { prompt } = req.query
      if (!prompt) return res.json({ status: false, message: '🍡 Falta el parametro ?prompt=' })

      const imageUrl = await text2img(prompt)

      res.json({ status: true, data: { image_url: imageUrl } })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /ai/img2img?image=https://...&prompt=...
  app.get('/ai/img2img', async (req, res) => {
    try {
      const { image, prompt } = req.query
      if (!image) return res.json({ status: false, message: '🍡 Falta el parametro ?image=' })
      if (!prompt) return res.json({ status: false, message: '🍡 Falta el parametro ?prompt=' })

      const key = `${image}|${prompt}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: { image_url: cached } })

      const imageUrl = await img2img(image, prompt)

      setCache(key, imageUrl)

      res.json({ status: true, data: { image_url: imageUrl } })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
