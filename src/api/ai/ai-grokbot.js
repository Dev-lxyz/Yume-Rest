const axios = require('axios')

const HASH = 'hwlbt6a6LRwE'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
  'Accept-Language': 'id-ID,id;q=0.9,en-AU;q=0.8,en;q=0.7,en-US;q=0.6',
}

const MODELS = [
  'grok-3',
  'grok-3-mini',
  'grok-2',
  'grok-2-mini',
]

// ─── Helpers ─────────────────────────────────────────────────
function parseCookies(arr) {
  return Object.fromEntries(
    (arr || []).map(c => {
      const [pair] = c.split(';')
      const i = pair.indexOf('=')
      return i < 0 ? [] : [pair.slice(0, i).trim(), pair.slice(i + 1).trim()]
    }).filter(e => e.length)
  )
}

// ─── Session ─────────────────────────────────────────────────
async function getSession() {
  const page = await axios.get(`https://framesuite.app/f/${HASH}`, {
    headers: { ...HEADERS, Accept: 'text/html' },
    timeout: 15000,
  })

  const jar = parseCookies(page.headers['set-cookie'])

  return {
    'x-anon-token': jar['anonymous_user_token'],
    'X-XSRF-TOKEN': decodeURIComponent(jar['XSRF-TOKEN'] || ''),
    'Cookie': Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '),
  }
}

// ─── Create chat ──────────────────────────────────────────────
async function createChat(auth) {
  const { data } = await axios.post(
    `https://framesuite.app/f/${HASH}/chat`,
    { site_id: null },
    {
      headers: {
        ...HEADERS,
        'Content-Type': 'application/json',
        'Referer': `https://framesuite.app/f/${HASH}`,
        ...auth,
      },
      timeout: 15000,
    }
  )

  if (!data?.chat?.id) throw new Error('No se pudo crear el chat')
  return data.chat.id
}

// ─── Core ─────────────────────────────────────────────────────
async function grokai(prompt, model = 'grok-3') {
  const auth = await getSession()
  const chatId = await createChat(auth)

  // Set model
  await axios.put(
    `https://framesuite.app/f/${HASH}/model`,
    { image_mode: false },
    {
      headers: {
        ...HEADERS,
        'Content-Type': 'application/json',
        'Referer': `https://framesuite.app/f/${HASH}`,
        ...auth,
      },
      timeout: 10000,
    }
  )

  // Stream response
  const stream = await axios.post(
    'https://framesuite.app/api/frame/stream',
    {
      chat_id: chatId,
      message: prompt,
      model,
      image_mode: false,
      diagram_mode: false,
      plot_mode: false,
      web_search: false,
      voice_mode: false,
      hidden: false,
      attachments: [],
      vision_capable: true,
      tools_capable: true,
    },
    {
      headers: {
        ...HEADERS,
        'Content-Type': 'application/json',
        'Referer': `https://framesuite.app/f/${HASH}`,
        ...auth,
      },
      responseType: 'stream',
      timeout: 60000,
    }
  )

  return new Promise((resolve, reject) => {
    let text = ''
    let buf = ''

    stream.data.on('data', chunk => {
      buf += chunk.toString()
      const lines = buf.split('\n')
      buf = lines.pop()

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        try {
          const j = JSON.parse(line.slice(6))
          if (j.chunk) text += j.chunk
        } catch {}
      }
    })

    stream.data.on('end', () => {
      text = text.trim()
      if (!text) return reject(new Error('Respuesta vacía del servidor'))
      try {
        const j = JSON.parse(text)
        resolve(typeof j === 'object' ? j : { response: j })
      } catch {
        resolve({ response: text })
      }
    })

    stream.data.on('error', reject)
  })
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // 📋 Modelos disponibles
  // GET /ai/grokai/models
  app.get('/ai/grokai/models', (req, res) => {
    return res.json({
      status: true,
      total: MODELS.length,
      models: MODELS,
    })
  })

  // 💬 Chat
  // GET /ai/grokai?text=hola&model=grok-3
  app.get('/ai/grokai', async (req, res) => {
    try {
      const { text, model = 'grok-3' } = req.query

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

      const result = await grokai(text, model)

      return res.json({
        status: true,
        model,
        text,
        response: result.response || result,
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
      })
    }
  })

}