/*
  Toanime - convierte una foto a estilo anime
  Usa el Space público de Gradio "akhaliq/AnimeGANv2" (Hugging Face)
  https://huggingface.co/spaces/akhaliq/AnimeGANv2
  No requiere API key, pero al ser un Space público gratuito puede
  tardar (cold start) o estar caído si Hugging Face lo reinicia.
*/

const axios = require('axios')

const HF_SPACE_URL = 'https://akhaliq-animeganv2.hf.space/run/predict'

async function urlToBase64(imageUrl) {
  const res = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 20000 })
  const mime = res.headers['content-type'] || 'image/jpeg'
  const b64 = Buffer.from(res.data).toString('base64')
  return `data:${mime};base64,${b64}`
}

async function toAnime(imageUrl, version = 2) {
  const inputBase64 = await urlToBase64(imageUrl)

  const versionLabel = version == 1
    ? 'version 1 (🔺 stylization, 🔻 robustness)'
    : 'version 2 (🔺 robustness,🔻 stylization)'

  const res = await axios.post(HF_SPACE_URL, {
    data: [inputBase64, versionLabel]
  }, {
    headers: { 'Content-Type': 'application/json' },
    timeout: 60000
  })

  const output = res.data?.data?.[0]
  if (!output) throw new Error('El servicio no devolvió ninguna imagen')

  // output viene como "data:image/png;base64,...."
  return output
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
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

  // GET /maker/toanime?image=https://...&version=2
  app.get('/maker/toanime', async (req, res) => {
    try {
      const { image, version = 2 } = req.query
      if (!image) return res.json({ status: false, message: '🍡 Falta el parametro ?image=' })

      const key = `${image}|${version}`
      const cached = getCache(key)
      if (cached) {
        res.set('Content-Type', 'image/png')
        res.set('X-Cache', 'HIT')
        return res.send(cached)
      }

      const dataUri = await toAnime(image, version)
      const base64 = dataUri.split(',')[1]
      const buffer = Buffer.from(base64, 'base64')

      setCache(key, buffer)

      res.set('Content-Type', 'image/png')
      res.set('X-Cache', 'MISS')
      res.send(buffer)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
