
import axios from 'axios'

const API_KEY = process.env.MISTRAL_API_KEY || 'mstrl_hFgB4IlSoBG79uImJAGkk4Kkw4fyFypZ_0p5FgD'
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
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    }
  })

  if (data.error) throw new Error(data.error.message)

  const aiResponse = data.choices?.[0]?.message?.content
  if (!aiResponse) throw new Error('No hubo respuesta del modelo')

  return aiResponse.trim()
}

export default function (app) {

  app.get('/ai/mistral', async (req, res) => {
    try {
      const { text, model = 'mistral-small-latest' } = req.query

      if (!text) {
        return res.json({
          status: false,
          message: '🍡 Falta el parametro ?text='
        })
      }

      const result = await askMistral(text, model)

      res.json({
        status: true,
        result
      })

    } catch (err) {
      res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })
}
