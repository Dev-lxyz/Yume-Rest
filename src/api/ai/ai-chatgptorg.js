const axios = require('axios')

const MODELS = [
  'anthropic/claude-haiku-4-5',
  'openai/gpt-4o-mini',
  'deepseek/deepseek-chat-v3-0324',
  'qwen/qwen-2.5-72b-instruct',
  'perplexity/sonar',
]

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'

// ─── Session ─────────────────────────────────────────────────
async function getSession() {
  const { headers } = await axios.get('https://chatgpt.org/', {
    headers: { 'User-Agent': UA },
    timeout: 15000,
  })

  const setCookie = headers['set-cookie'] || []
  const cookies = setCookie.map(c => c.split(';')[0]).join('; ')

  return { cookies }
}

// ─── Core ─────────────────────────────────────────────────────
async function chatScrape(prompt, model = 'openai/gpt-4o-mini') {
  const { cookies } = await getSession()

  const res = await axios.post(
    'https://chatgpt.org/api/chat',
    {
      model,
      messages: [{ role: 'user', content: prompt }],
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
        'Origin': 'https://chatgpt.org',
        'Referer': 'https://chatgpt.org/',
        'User-Agent': UA,
        'Cookie': cookies,
      },
      responseType: 'stream',
      timeout: 60000,
      validateStatus: () => true,
    }
  )

  if (res.status !== 200)
    throw new Error(`Request falló: HTTP ${res.status}`)

  return new Promise((resolve, reject) => {
    let buffer = ''
    let output = ''

    res.data.on('data', chunk => {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop()

      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const jsonStr = line.replace('data:', '').trim()
        if (!jsonStr || jsonStr.startsWith(':')) continue

        try {
          const json = JSON.parse(jsonStr)
          const text = json?.choices?.[0]?.delta?.content
          if (text) output += text
        } catch {}
      }
    })

    res.data.on('end', () => {
      const result = output.trim()
      if (!result) return reject(new Error('Respuesta vacía del servidor'))
      resolve(result)
    })

    res.data.on('error', reject)
  })
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // 📋 Modelos
  // GET /ai/chatgptorg/models
  app.get('/ai/chatgptorg/models', (req, res) => {
    return res.json({
      status: true,
      total: MODELS.length,
      models: MODELS,
    })
  })

  // 💬 Chat
  // GET /ai/chatgptorg?text=hola&model=openai/gpt-4o-mini
  app.get('/ai/chatgptorg', async (req, res) => {
    try {
      const { text, model = 'openai/gpt-4o-mini' } = req.query

      if (!text)
        return res.status(400).json({
          status: false,
          message: 'Falta ?text=',
        })

      if (!MODELS.includes(model))
        return res.status(400).json({
          status: false,
          message: `Model inválido. Disponibles: ${MODELS.join(', ')}`,
        })

      const response = await chatScrape(text, model)

      return res.json({
        status: true,
        model,
        text,
        response,
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
      })
    }
  })

}