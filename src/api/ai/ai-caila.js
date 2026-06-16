const axios = require('axios')

const MODELS = [
  'chatgpt41mini',
  'chatgpt',
  'chatgpto1p',
  'claude',
  'gemini',
  'mistral',
  'grok',
]

const HEADERS_BASE = {
  'authority': 'app.claila.com',
  'accept': '*/*',
  'accept-language': 'ms-MY,ms;q=0.9,en-US;q=0.8,en;q=0.7',
  'sec-ch-ua': '"Not A(Brand";v="8", "Chromium";v="132"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Android"',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36',
}

async function getCsrfToken() {
  const { data } = await axios.get('https://app.claila.com/api/v2/getcsrftoken', {
    headers: {
      ...HEADERS_BASE,
      origin: 'https://www.claila.com',
      referer: 'https://www.claila.com/',
      'sec-fetch-site': 'same-site',
    },
    timeout: 10000,
  })
  return data
}

async function sendMessage(model, message) {
  const csrfToken = await getCsrfToken()

  const { data } = await axios.post(
    `https://app.claila.com/api/v2/unichat1/${model}`,
    new URLSearchParams({
      calltype: 'completion',
      message,
      sessionId: Date.now(),
    }).toString(),
    {
      headers: {
        ...HEADERS_BASE,
        'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
        origin: 'https://app.claila.com',
        referer: 'https://app.claila.com/chat?uid=5044b9eb&lang=en',
        'sec-fetch-site': 'same-origin',
        'x-csrf-token': csrfToken,
        'x-requested-with': 'XMLHttpRequest',
      },
      timeout: 30000,
    }
  )

  return data
}

module.exports = function (app) {

  // 📋 Listar modelos disponibles
  // GET /ai/claila/models
  app.get('/ai/claila/models', (req, res) => {
    return res.json({
      status: true,
      total: MODELS.length,
      models: MODELS,
    })
  })

  // 💬 Chat con modelo específico
  // GET /ai/claila?text=hola&model=gemini
  app.get('/ai/claila', async (req, res) => {
    try {
      const { text, model = 'gemini' } = req.query

      if (!text)
        return res.status(400).json({
          status: false,
          message: 'Falta ?text=',
        })

      if (!MODELS.includes(model))
        return res.status(400).json({
          status: false,
          message: `Modelo inválido. Disponibles: ${MODELS.join(', ')}`,
        })

      const result = await sendMessage(model, text)

      return res.json({
        status: true,
        model,
        text,
        response: result,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}