const axios = require('axios')

// ⚠️ Se recomienda mover esto a una variable de entorno (ver nota abajo)
const API_KEY = process.env.MISTRAL_API_KEY || 'QgjJxzvBHFUWGTTdoj8j7flMHrQzWrbg'
const API_URL = 'https://api.mistral.ai/v1/chat/completions'

async function askMistral(text, model = 'mistral-small-latest') {
  const { data } = await axios.post(API_URL, {
    model,
    messages: [
      { role: 'user', content: text }
    ],
    temperature: 0.7
  }, {
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }
  })

  if (data.error) throw new Error(data.error.message)

  const aiResponse = data.choices?.[0]?.message?.content
  if (!aiResponse) throw new Error('No hubo respuesta del modelo')

  return aiResponse.trim()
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

  // GET /ai/mistral?text=...&model=mistral-small-latest
  app.get('/ai/mistral', async (req, res) => {
    try {
      const { text, model = 'mistral-small-latest' } = req.query
      if (!text) return res.json({ status: false, message: '🍡 Falta el parametro ?text=' })

      const key = `${text}|${model}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      const result = await askMistral(text, model)

      setCache(key, result)

      res.json({ status: true, result })

    } catch (err) {
      res.status(500).json({ status: false, message: err.message })
    }
  })
}
