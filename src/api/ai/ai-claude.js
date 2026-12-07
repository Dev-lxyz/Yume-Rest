module.exports = function (app) {

  const axios = require('axios')
  const crypto = require('crypto')
  const https = require('https')

  const MODELS = ['BOLATU:claude-haiku-4-5-20251001']

  const aesKey = "V7PbuImUgSzpo4Hx"
  const aesIv = "yc0q2icx1oq4lijm"
  const signSalt = "t6KeG6aKR5pm65oWn5aqS6LWE57O757ufS2V2aW4uWWFuZw"
  const baseUrl = "https://api.aichatbotassistant.top"
  const bundleId = "com.chatassistant.aichatbot.gp"

  const encrypt = (text) => {
    const cipher = crypto.createCipheriv('aes-128-cbc', Buffer.from(aesKey), Buffer.from(aesIv))
    return (cipher.update(text, 'utf8', 'hex') + cipher.final('hex')).toUpperCase()
  }

  const makeHeaders = (id, ct = 'application/json') => ({
    'User-Agent': 'Neo/1.0',
    'DeviceId': id,
    'AppVersion': '1.0.2',
    'Accept-Encoding': 'gzip',
    'NetworkType': 'Other',
    'UserType': 'app_user',
    'Content-Type': ct,
    'Country': 'Hans',
    'Language': 'en',
    'DeviceType': 'android',
    'SysVersion': '14',
    'BundleId': bundleId,
    'Host': 'api.aichatbotassistant.top',
    'Connection': 'Keep-Alive'
  })

  async function register(id) {
    try {
      await axios.post(`${baseUrl}/mb/createNewUser`, {
        deviceMac: id,
        bundleId,
        bundleVersion: "1.0.2"
      }, { headers: makeHeaders(id, 'application/json;charset=UTF-8') })
    } catch {}
  }

  async function aichat(question, { model = MODELS[0], deviceId = null, conversationId = "", needSearch = 0 } = {}) {
    if (!question) throw new Error('Question is required.')
    if (!MODELS.includes(model)) throw new Error(`Available models: ${MODELS.join(', ')}.`)

    deviceId = deviceId || crypto.randomUUID()
    await register(deviceId)

    const data = {
      question: question.replace(/\u00a0/g, ' '),
      conversationId,
      needSearch,
      bundle: bundleId,
      deviceMac: deviceId,
      timestamp: Math.floor(Date.now() / 1000),
      nonce: crypto.randomBytes(16).toString('hex'),
      aiVersion: model,
      userName: "Anonim"
    }

    const qs = Object.keys(data)
      .filter(k => !["language", "imageUrls", "tonePrompt", "userName", "needSearch"].includes(k))
      .sort()
      .map(k => `${k}=${data[k]}`)
      .join('&')

    data.signature = crypto.createHash('sha1').update(qs + signSalt).digest('hex')

    const res = await axios.post(`${baseUrl}/common/sse/chat`, {
      bundle: bundleId,
      security: encrypt(JSON.stringify(data))
    }, {
      headers: makeHeaders(deviceId),
      responseType: 'stream',
      timeout: 60000,
      httpsAgent: new https.Agent({ keepAlive: true })
    })

    return new Promise((resolve, reject) => {
      let text = '', buf = ''

      res.data.on('data', chunk => {
        buf += chunk.toString('utf8')
        const lines = buf.split('\n')
        buf = lines.pop()

        for (const line of lines) {
          const trimmed = line.trim()
          if (trimmed === 'data: [DONE]') {
            res.data.destroy()
            resolve({ text: text.trim(), conversationId, deviceId })
            return
          }
          if (trimmed.startsWith('data: ')) {
            try {
              const parsed = JSON.parse(trimmed.slice(6).trim())
              if (parsed.data?.answer) text += parsed.data.answer
              if (parsed.data?.conversation_id) conversationId = parsed.data.conversation_id
            } catch {}
          }
        }
      })

      res.data.on('end', () => {
        resolve({ text: text.trim(), conversationId, deviceId })
      })

      res.data.on('error', reject)
    })
  }

  app.get('/ai/claude', async (req, res) => {
    try {
      const { q, conversationId, deviceId, search } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: "Falta parametro ?q=",
          models: MODELS
        })
      }

      const result = await aichat(q, {
        model: MODELS[0],
        conversationId: conversationId || "",
        deviceId: deviceId || null,
        needSearch: search === '1' || search === 'true' ? 1 : 0
      })

      res.json({
        status: true,
        data: {
          response      : result.text,
          conversationId: result.conversationId,
          deviceId      : result.deviceId
        }
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}
