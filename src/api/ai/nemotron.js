import axios from 'axios'

export default function (app) {

  const BASE = 'https://text.pollinations.ai'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 60000,
    validateStatus: () => true,
    headers: { 'User-Agent': UA }
  })

  app.get('/ai/nemotron', async (req, res) => {
    try {
      const { prompt, text, model = 'openai' } = req.query
      const input = prompt || text

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?prompt= o ?text='
        })
      }

      const started = Date.now()

      const response = await client.get(`${BASE}/${encodeURIComponent(input)}`, {
        params: { model },
        responseType: 'text'
      })

      if (response.status < 200 || response.status >= 300) {
        return res.status(response.status).json({
          status: false,
          message: `HTTP ${response.status}`
        })
      }

      const answer = String(response.data || '').trim()

      if (!answer) {
        return res.status(500).json({
          status: false,
          message: 'Respuesta vacía de Nemotron'
        })
      }

      return res.json({
        status: true,
        data: {
          model: model,
          prompt: input,
          answer,
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}