import axios from 'axios'

export default function (app) {

  const VENICE_API_KEY = process.env.VENICE_API_KEY || 'VENICE_INFERENCE_KEY_1iFIKHF5s5t-NT_a7V93WOPX3lgnONgO9bpdzfGf2l'
  const BASE = 'https://api.venice.ai/api/v1'

  app.get('/ai/venice', async (req, res) => {
    try {
      const { prompt, message, model = 'venice-uncensored-1-2' } = req.query
      const text = prompt || message

      if (!text) {
        return res.status(400).json({ status: false, error: 'Falta ?prompt=' })
      }

      if (!VENICE_API_KEY) {
        return res.status(500).json({
          status: false,
          error: 'Falta VENICE_API_KEY en env'
        })
      }

      const { data } = await axios.post(
        `${BASE}/chat/completions`,
        {
          model,
          messages: [{ role: 'user', content: text }],
          temperature: 0.8,
          top_p: 0.9
        },
        {
          headers: {
            'Authorization': `Bearer ${VENICE_API_KEY}`,
            'Content-Type': 'application/json'
          },
          timeout: 60000
        }
      )

      const result = data?.choices?.[0]?.message?.content || ''

      return res.json({
        status: true,
        result,
        model: data?.model || model,
        usage: data?.usage || null
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        error: err.response?.data?.error?.message || err.message,
        code: err.response?.data?.error?.code || null
      })
    }
  })

}