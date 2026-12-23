import axios from 'axios'
import crypto from 'node:crypto'

export default function (app) {

  const BASE = 'https://text.pollinations.ai'
  const UA = 'Mozilla/5.0'

  const client = axios.create({
    timeout: 60000,
    validateStatus: () => true,
    headers: { 'User-Agent': UA }
  })

  function randomReferrer() {
    return `shadow-${crypto.randomBytes(4).toString('hex')}`
  }

  app.get('/ai/nemotron', async (req, res) => {
    try {
      const { prompt, text, model = 'openai', referrer } = req.query
      const input = prompt || text

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?prompt= o ?text='
        })
      }

      const started = Date.now()

      const response = await client.get(`${BASE}/${encodeURIComponent(input)}`, {
        params: {
          model,
          referrer: referrer || randomReferrer()
        },
        responseType: 'text'
      })

      if (response.status === 402) {
        return res.status(402).json({
          status: false,
          message: 'Rate limit de Pollinations (402). Espera un momento o usa otro referrer.',
          detail: String(response.data || '').slice(0, 300)
        })
      }

      if (response.status < 200 || response.status >= 300) {
        return res.status(response.status).json({
          status: false,
          message: `HTTP ${response.status}`,
          detail: String(response.data || '').slice(0, 300)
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
          model,
          prompt: input,
          answer,
          referrer: referrer || 'auto',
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