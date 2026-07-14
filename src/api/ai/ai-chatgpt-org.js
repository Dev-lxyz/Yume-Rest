const axios = require('axios')

const MODELS = [
  'anthropic/claude-haiku-4-5',
  'openai/gpt-4o-mini',
  'deepseek/deepseek-chat-v3-0324',
  'qwen/qwen-2.5-72b-instruct',
  'perplexity/sonar',
]

const HEADERS = {
  'authority': 'chatgpt.org',
  'accept': 'text/event-stream',
  'accept-language': 'es-PE,es;q=0.9,en;q=0.8',
  'cache-control': 'no-cache',
  'content-type': 'application/json',
  'origin': 'https://chatgpt.org',
  'pragma': 'no-cache',
  'referer': 'https://chatgpt.org/chat',
  'sec-ch-ua': '"Chromium";v="136", "Android WebView";v="136", "Not.A/Brand";v="99"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': 'Android',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
  'user-agent': 'Mozilla/5.0 (Linux; Android 15; Tecno Spark Go 2024) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36',
  'x-csrf-token': 'OYLKpPDlDlfTYERcHkD7auijny5rWOlawnBlqHvo',
  'x-requested-with': 'XMLHttpRequest',
  'connection': 'keep-alive',
  'dnt': '1',
}

async function chatgptOrg(text, model = 'anthropic/claude-haiku-4-5') {
  const res = await axios.post(
    'https://chatgpt.org/api/chat',
    {
      model,
      messages: [{ role: 'user', content: text }],
    },
    {
      headers: HEADERS,
      responseType: 'stream',
      timeout: 60000,
    }
  )

  return new Promise((resolve, reject) => {
    let buffer = ''
    let fullText = ''

    res.data.on('data', chunk => {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop()

      for (const line of lines) {
        if (!line.startsWith('data: {')) continue
        try {
          const json = JSON.parse(line.slice(6))
          const t = json.choices?.[0]?.delta?.content
          if (t) fullText += t
        } catch {}
      }
    })

    res.data.on('end', () => {
      if (!fullText) return reject(new Error('Respuesta vacía'))
      resolve(fullText.trim())
    })

    res.data.on('error', reject)
  })
}

module.exports = function (app) {

  // 📋 Modelos
  app.get('/ai/chatgptorg/models', (req, res) => {
    return res.json({ status: true, total: MODELS.length, models: MODELS })
  })

  // 💬 Chat
  // GET /ai/chatgptorg?text=hola&model=anthropic/claude-haiku-4-5
  app.get('/ai/chatgptorg', async (req, res) => {
    try {
      const { text, model = 'anthropic/claude-haiku-4-5' } = req.query

      if (!text)
        return res.status(400).json({ status: false, message: 'Falta ?text=' })

      if (!MODELS.includes(model))
        return res.status(400).json({
          status: false,
          message: `Model inválido. Disponibles: ${MODELS.join(', ')}`,
        })

      const response = await chatgptOrg(text, model)

      return res.json({
        status: true,
        model,
        text,
        response,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}