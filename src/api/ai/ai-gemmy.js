const axios = require('axios')
const crypto = require('crypto')

const CONFIG = {
  GEMINI: {
    URL: 'https://us-central1-gemmy-ai-bdc03.cloudfunctions.net/gemini',
    MODEL: 'gemini-2.5-flash-lite',
    HEADERS: {
      'User-Agent': 'okhttp/5.3.2',
      'Accept-Encoding': 'gzip',
      'content-type': 'application/json; charset=UTF-8',
    },
  },
  IMAGEN: {
    URL: 'https://firebasevertexai.googleapis.com/v1beta/projects/gemmy-ai-bdc03/models/imagen-4.0-fast-generate-001:predict',
    HEADERS: {
      'User-Agent': 'ktor-client',
      'Accept': 'application/json',
      'Accept-Encoding': 'gzip',
      'Content-Type': 'application/json',
      'x-goog-api-key': 'AIzaSyAxof8_SbpDcww38NEQRhNh0Pzvbphh-IQ',
      'x-goog-api-client': 'gl-kotlin/2.2.21-ai fire/17.7.0',
      'x-firebase-appid': '1:652803432695:android:c4341db6033e62814f33f2',
      'x-firebase-appversion': '91',
      'x-firebase-appcheck': 'eyJlcnJvciI6IlVOS05PV05fRVJST1IifQ==',
      'accept-charset': 'UTF-8',
    },
  },
}

const SYSTEM_INSTRUCTION = {
  role: 'user',
  parts: [{
    text: 'You are a helpful assistant. Keep your answers concise. Provide no more than 3–4 paragraphs unless the user explicitly asks for a longer explanation.',
  }],
}

const ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4']

// ─── Token ────────────────────────────────────────────────────
async function getNewToken() {
  const { data } = await axios.post(
    'https://www.googleapis.com/identitytoolkit/v3/relyingparty/signupNewUser?key=AIzaSyAxof8_SbpDcww38NEQRhNh0Pzvbphh-IQ',
    { clientType: 'CLIENT_TYPE_ANDROID' },
    {
      headers: {
        'User-Agent': 'Dalvik/2.1.0 (Linux; U; Android 12; SM-S9280 Build/AP3A.240905.015.A2)',
        'Content-Type': 'application/json',
        'X-Android-Package': 'com.jetkite.gemmy',
        'X-Android-Cert': '037CD2976D308B4EFD63EC63C48DC6E7AB7E5AF2',
        'X-Firebase-GMPID': '1:652803432695:android:c4341db6033e62814f33f2',
      },
      timeout: 15000,
    }
  )
  if (!data.idToken) throw new Error('No se pudo obtener token de autenticación')
  return data.idToken
}

// ─── Cloud upload ─────────────────────────────────────────────
async function uploadToCloud(buffer) {
  const filename = `gemmy-${crypto.randomUUID()}.png`
  const { data } = await axios.post('https://api.cloudsky.biz.id/get-upload-url', {
    fileKey: filename,
    contentType: 'image/png',
    fileSize: buffer.length,
  })

  await axios.put(data.uploadUrl, buffer, {
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': buffer.length,
      'x-amz-server-side-encryption': 'AES256',
    },
    maxBodyLength: Infinity,
  })

  return `https://api.cloudsky.biz.id/file?key=${encodeURIComponent(filename)}`
}

// ─── Helpers ──────────────────────────────────────────────────
async function toBase64(input) {
  try {
    let buffer
    if (Buffer.isBuffer(input)) {
      buffer = input
    } else if (typeof input === 'string' && input.startsWith('http')) {
      const res = await axios.get(input, { responseType: 'arraybuffer', timeout: 15000 })
      buffer = Buffer.from(res.data)
    } else {
      return null
    }
    return buffer.toString('base64')
  } catch { return null }
}

function getMimeType(pathOrUrl) {
  const ext = pathOrUrl.split('.').pop().toLowerCase()
  const mimes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
  return mimes[ext] || 'application/octet-stream'
}

// ─── Core chat ────────────────────────────────────────────────
async function gemmyChat(prompt, history = [], mediaUrl = null) {
  const token = await getNewToken()

  let parts = []

  if (mediaUrl) {
    const base64Data = await toBase64(mediaUrl)
    if (base64Data) {
      const isImage = /\.(jpg|jpeg|png|webp)$/i.test(mediaUrl)
      if (isImage) {
        parts.push({ inlineData: { mimeType: getMimeType(mediaUrl), data: base64Data } })
        parts.push({ text: prompt })
      } else {
        const decodedText = Buffer.from(base64Data, 'base64').toString('utf-8')
        parts.push({ text: `${prompt}\n\n--- DOCUMENT CONTENT ---\n\n${decodedText}` })
      }
    } else {
      parts.push({ text: prompt })
    }
  } else {
    parts.push({ text: prompt })
  }

  const newHistory = [...history, { role: 'user', parts }]

  const payload = {
    model: CONFIG.GEMINI.MODEL,
    request: {
      contents: newHistory,
      generationConfig: { maxOutputTokens: 4000, temperature: 2.0 },
      systemInstruction: SYSTEM_INSTRUCTION,
    },
    stream: false,
  }

  const { data: result } = await axios.post(CONFIG.GEMINI.URL, payload, {
    headers: { ...CONFIG.GEMINI.HEADERS, authorization: `Bearer ${token}` },
    timeout: 60000,
  })

  if (!result.candidates?.length) throw new Error('Sin respuesta del modelo')

  const reply = result.candidates[0].content
  newHistory.push(reply)

  return {
    reply: reply.parts[0].text,
    history: newHistory,
    usage: result.usageMetadata || null,
  }
}

// ─── Core imagen ──────────────────────────────────────────────
async function gemmyImage(prompt, aspectRatio = '1:1') {
  const payload = {
    instances: [{ prompt }],
    parameters: {
      sampleCount: 1,
      includeRaiReason: true,
      includeSafetyAttributes: true,
      aspectRatio,
      safetySetting: 'block_low_and_above',
      personGeneration: 'allow_adult',
      imageOutputOptions: { mimeType: 'image/jpeg', compressionQuality: 100 },
    },
  }

  const { data } = await axios.post(CONFIG.IMAGEN.URL, payload, {
    headers: CONFIG.IMAGEN.HEADERS,
    timeout: 60000,
  })

  const pred = data.predictions?.[0]
  if (!pred?.bytesBase64Encoded) throw new Error('No se generó imagen')

  const imgBuffer = Buffer.from(pred.bytesBase64Encoded, 'base64')
  const url = await uploadToCloud(imgBuffer)
  if (!url) throw new Error('Error al subir imagen al cloud')

  return { url, safetyAttributes: pred.safetyAttributes || null }
}

// ─── Endpoints ────────────────────────────────────────────────
module.exports = function (app) {

  // 💬 CHAT
  // GET /ai/gemmy?text=hola&media=https://...&history=[]
  app.get('/ai/gemmy', async (req, res) => {
    try {
      const { text, media, history } = req.query

      if (!text)
        return res.status(400).json({ status: false, message: 'Falta ?text=' })

      let parsedHistory = []
      if (history) {
        try { parsedHistory = JSON.parse(decodeURIComponent(history)) } catch {}
      }

      const result = await gemmyChat(text, parsedHistory, media || null)

      return res.json({
        status: true,
        text,
        response: result.reply,
        history: result.history,
        usage: result.usage,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 🎨 IMAGE GENERATION
  // GET /ai/gemmy/image?prompt=cyberpunk cat&ratio=1:1
  app.get('/ai/gemmy/image', async (req, res) => {
    try {
      const { prompt, ratio = '1:1' } = req.query

      if (!prompt)
        return res.status(400).json({ status: false, message: 'Falta ?prompt=' })

      if (!ASPECT_RATIOS.includes(ratio))
        return res.status(400).json({
          status: false,
          message: `Ratio inválido. Disponibles: ${ASPECT_RATIOS.join(', ')}`,
        })

      const result = await gemmyImage(prompt, ratio)

      return res.json({
        status: true,
        prompt,
        ratio,
        url: result.url,
        safetyAttributes: result.safetyAttributes,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 📋 Info
  app.get('/ai/gemmy/info', (req, res) => {
    return res.json({
      status: true,
      model: CONFIG.GEMINI.MODEL,
      aspectRatios: ASPECT_RATIOS,
    })
  })

}