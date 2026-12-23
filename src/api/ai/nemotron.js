import https from 'node:https'

export default function (app) {

  const BASE = 'text.pollinations.ai'

  function httpsGet(path) {
    return new Promise((resolve, reject) => {
      const req = https.request({
        hostname: BASE,
        path,
        method: 'GET',
        timeout: 60000
      }, (res) => {
        let data = ''
        res.on('data', c => data += c)
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }))
      })

      req.on('error', reject)
      req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')) })
      req.end()
    })
  }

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

      const path = `/${encodeURIComponent(input)}?model=${encodeURIComponent(model)}`

      const response = await httpsGet(path)

      if (response.status === 402) {
        return res.status(402).json({
          status: false,
          message: 'Rate limit de Pollinations (402). Espera un momento.',
          detail: String(response.body || '').slice(0, 300)
        })
      }

      if (response.status < 200 || response.status >= 300) {
        return res.status(response.status).json({
          status: false,
          message: `HTTP ${response.status}`,
          detail: String(response.body || '').slice(0, 300)
        })
      }

      const answer = String(response.body || '').trim()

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