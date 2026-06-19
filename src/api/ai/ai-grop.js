module.exports = function (app) {

  const axios = require('axios')

  const API = 'https://api.groq.com/openai/v1/chat/completions'
  const MODEL = 'llama-3.3-70b-versatile'

  async function chat(message, systemPrompt) {
    const apiKey = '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'

    if (!apiKey) {
      throw new Error('Falta configurar GROQ_API_KEY en las variables de entorno del servidor')
    }

    const messages = []

    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt })
    }

    messages.push({ role: 'user', content: message })

    const { data } = await axios.post(API, {
      model: MODEL,
      messages
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      timeout: 60000
    })

    return {
      prompt: message,
      response: data.choices[0].message.content,
      model: data.model,
      tokens: data.usage.total_tokens
    }
  }

  app.get('/ai/groq', async (req, res) => {
    try {
      const { text, system } = req.query

      if (!text) {
        return res.json({
          status: false,
          error: "Falta parametro ?text="
        })
      }

      const result = await chat(text, system)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.response?.data?.error?.message || err.message
      })
    }
  })

}
