const axios = require('axios')
const FormData = require('form-data')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const EMAIL = 'dac0fe80@web-library.net'
const PASSWORD = 'kyynzz_123'

const BASE_HEADERS = {
  'Accept': 'application/json, text/plain, */*',
  'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36',
  'Referer': 'https://notegpt.io/',
  'Origin': 'https://notegpt.io',
}

// ─── Upload imagen a tmpfile ──────────────────────────────────
async function uploadFromUrl(imageUrl) {
  // Descargar imagen
  const { data: imgData, headers: imgHeaders } = await axios.get(imageUrl, {
    responseType: 'arraybuffer',
    timeout: 15000,
  })

  const ext = (imgHeaders['content-type'] || 'image/jpeg').split('/')[1] || 'jpg'
  const tmpPath = path.join(process.cwd(), 'files', `tmp_${crypto.randomBytes(8).toString('hex')}.${ext}`)
  fs.writeFileSync(tmpPath, Buffer.from(imgData))

  try {
    const form = new FormData()
    form.append('file', fs.createReadStream(tmpPath))

    const { data } = await axios.post('https://tmpfile.link/api/upload', form, {
      headers: {
        ...form.getHeaders(),
        'User-Agent': BASE_HEADERS['User-Agent'],
        'Accept': 'application/json, text/plain, */*',
        'Origin': 'https://tmpfile.link',
        'Referer': 'https://tmpfile.link/index-id',
      },
      timeout: 20000,
    })

    const rawLink = data?.downloadLink || data?.downloadLinkEncoded || ''
    if (!rawLink) throw new Error('No se obtuvo link de tmpfile')
    return rawLink
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
  }
}

// ─── Login ────────────────────────────────────────────────────
async function getToken() {
  const { data } = await axios.post(
    'https://notegpt.io/api/v1/auth/email/login',
    { email: EMAIL, password: PASSWORD },
    { headers: { 'Content-Type': 'application/json', ...BASE_HEADERS }, timeout: 15000 }
  )
  const token = data?.data?.access_token
  if (!token) throw new Error('No se pudo obtener el token de acceso')
  return token
}

// ─── Core ─────────────────────────────────────────────────────
async function askGemini(text, imageUrl = null) {
  let imageUrlsArray = []

  if (imageUrl) {
    const uploaded = await uploadFromUrl(imageUrl)
    imageUrlsArray.push(uploaded)
  }

  const token = await getToken()
  const conversationId = crypto.randomUUID()

  const response = await axios.post(
    'https://notegpt.io/api/v2/chat/stream',
    {
      message: text,
      language: 'auto',
      model: 'gemini-3.1-flash-lite-preview',
      tone: 'default',
      length: 'moderate',
      conversation_id: conversationId,
      image_urls: imageUrlsArray,
      history_messages: [],
      chat_mode: 'standard',
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'User-Agent': BASE_HEADERS['User-Agent'],
      },
      responseType: 'stream',
      timeout: 60000,
    }
  )

  return new Promise((resolve, reject) => {
    let buffer = ''
    let fullText = ''

    response.data.on('data', chunk => {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop()

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data:')) continue

        const dataContent = trimmed.substring(5).trim()
        try {
          const parsed = JSON.parse(dataContent)
          if (parsed.done === true) return
          if (parsed.text) fullText += parsed.text
        } catch {}
      }
    })

    response.data.on('end', () => {
      if (!fullText) return reject(new Error('Respuesta vacía del servidor'))
      resolve(fullText.trim())
    })

    response.data.on('error', reject)
  })
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /ai/notegpt?text=describe esta imagen&img=https://...
  app.get('/ai/notegpt/v2', async (req, res) => {
    try {
      const { text, img } = req.query

      if (!text)
        return res.status(400).json({ status: false, message: 'Falta el paramtero ?text=', example: "/ai/notegpt?text=describe esta imagen&img=https://..." })

      const result = await askGemini(text, img || null)

      return res.json({
        status: true,
        model: 'gemini-3.1-flash-lite-preview',
        text,
        hasImage: !!img,
        response: result,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}