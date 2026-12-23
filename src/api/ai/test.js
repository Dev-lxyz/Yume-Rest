import axios from 'axios'

export default function (app) {

  const BASE = 'https://chatai.org'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

  const MODELS = {
    chatgpt:    { id: 'openai/gpt-5.6-luna', name: 'ChatGPT' },
    claude:     { id: 'anthropic/claude-haiku-5.5', name: 'Claude' },
    gemini:     { id: 'google/gemini-2.5-flash-lite', name: 'Gemini' },
    grok:       { id: 'deepseek/deepseek-v4.1-flash', name: 'Grok' },
    deepseek:   { id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek' },
    qwen:       { id: 'qwen/qwen3.8-flash', name: 'Qwen' },
    kimi:       { id: 'moonshotai/kimi-k2.5', name: 'Kimi' },
    perplexity: { id: 'perplexity/sonar', name: 'Perplexity' },
    glm:        { id: 'z-ai/glm-5.3-flash', name: 'GLM' }
  }

  const client = axios.create({
    timeout: 60000,
    validateStatus: () => true
  })

  app.get('/ai/chatai', async (req, res) => {
    try {
      const { prompt, text, slug = 'gemini' } = req.query
      const input = prompt || text

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?prompt= o ?text='
        })
      }

      const mdl = MODELS[String(slug).toLowerCase()]
      if (!mdl) {
        return res.status(400).json({
          status: false,
          message: `Modelo inválido. Usa: ${Object.keys(MODELS).join(', ')}`
        })
      }

      const started = Date.now()
      const page = slug === 'chatgpt' ? '/chat' : `/${slug}/chat`

      const p = await client.get(BASE + page, {
        headers: {
          'User-Agent': UA,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      })

      const html = String(p.data || '')

      const metaCsrf = html.match(/name="csrf-token" content="([^"]+)"/)?.[1] || ''

      const jar = {}
      for (const e of (p.headers['set-cookie'] ?? [])) {
        const [pair] = e.split(';')
        const i = pair.indexOf('=')
        if (i !== -1) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
      }
      const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')

      let cookieCsrf = ''
      try {
        const raw = decodeURIComponent(jar['XSRF-TOKEN'] ?? '')
        cookieCsrf = JSON.parse(Buffer.from(raw.split('.')[0], 'base64').toString('utf8'))?.mac ?? raw
      } catch {}

      const csrf = metaCsrf || cookieCsrf
      if (!csrf) {
        return res.status(500).json({
          status: false,
          message: 'No se pudo obtener CSRF token',
          detail: { meta: !!metaCsrf, cookie: !!cookieCsrf }
        })
      }

      const headers = {
        'Content-Type': 'application/json',
        'Accept': '*/*',
        'Origin': BASE,
        'Referer': BASE + page,
        'X-CSRF-TOKEN': csrf,
        'X-Requested-With': 'XMLHttpRequest',
        'Cookie': cookie,
        'User-Agent': UA,
        'sec-ch-ua': '"Chromium";v="140", "Not?A_Brand";v="8"',
        'sec-ch-ua-mobile': '?1',
        'sec-ch-ua-platform': '"Android"',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-origin'
      }

      const r = await client.post(
        `${BASE}/api/chat`,
        {
          model: mdl.id,
          messages: [{ role: 'user', content: input }]
        },
        {
          headers,
          responseType: 'text',
          timeout: 60000
        }
      )

      if (r.status < 200 || r.status >= 300) {
        return res.status(r.status).json({
          status: false,
          message: `HTTP ${r.status}`,
          detail: String(r.data || '').slice(0, 300)
        })
      }

      const rawText = String(r.data || '')
      const content = rawText
        .split('\n')
        .filter(l => l.startsWith('data: '))
        .map(l => {
          try { return JSON.parse(l.slice(6)).choices?.[0]?.delta?.content || '' }
          catch { return '' }
        })
        .join('')

      if (!content.trim()) {
        return res.status(500).json({
          status: false,
          message: 'Respuesta vacía de ChatAI',
          detail: rawText.slice(0, 300)
        })
      }

      return res.json({
        status: true,
        data: {
          model: mdl.id,
          slug,
          name: mdl.name,
          prompt: input,
          answer: content.trim(),
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
        detail: err.response?.data ? String(err.response.data).slice(0, 300) : null,
        http_status: err.response?.status || null
      })
    }
  })

}