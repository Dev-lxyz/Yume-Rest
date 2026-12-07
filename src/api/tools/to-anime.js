const crypto = require('crypto')

module.exports = function (app) {

  const SIMPAN_SITE = 'https://simpan.site/api/upload'
  const TEMPLATE = 'photo-to-ghibli-anime'

  class AnimeConverter {
    constructor() {
      this.cookies = {}
      this.baseHeaders = {
        'accept': '*/*',
        'accept-language': 'id-ID',
        'cache-control': 'no-cache',
        'origin': 'https://www.photosstyle.com',
        'pragma': 'no-cache',
        'priority': 'u=1, i',
        'referer': 'https://www.photosstyle.com/',
        'sec-ch-ua': '"Chromium";v="127", "Not)A;Brand";v="99", "Microsoft Edge Simulate";v="127"',
        'sec-ch-ua-mobile': '?1',
        'sec-ch-ua-platform': '"Android"',
        'sec-fetch-dest': 'empty',
        'sec-fetch-mode': 'cors',
        'sec-fetch-site': 'same-origin',
        'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Mobile Safari/537.36'
      }
      this.setCookie('GUEST_ID', crypto.randomUUID())
      this.setCookie('user_fingerprint', crypto.randomUUID())
    }

    setCookie(key, value) {
      if (key && value) this.cookies[key] = value
    }

    getCookieHeader() {
      return Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ')
    }

    async _req(url, options = {}) {
      const response = await fetch(url, {
        method: options.method || 'GET',
        headers: { ...this.baseHeaders, ...options.headers, cookie: this.getCookieHeader() },
        body: options.body || undefined
      })
      const setCookie = response.headers?.getSetCookie?.() || []
      for (const cookieStr of setCookie) {
        const mainPart = cookieStr?.split(';')?.[0]
        const [key, ...valParts] = mainPart?.split('=') || []
        const val = valParts?.join('=')
        if (key && val) this.cookies[key.trim()] = val.trim()
      }
      return response
    }

    async _toBuffer(input) {
      if (Buffer.isBuffer(input)) return input
      if (typeof input === 'string') {
        if (input.startsWith('http')) {
          const res = await fetch(input)
          return Buffer.from(await res.arrayBuffer())
        }
        if (/^data:image\/\w+;base64,/.test(input) || /^[A-Za-z0-9+/=]+$/.test(input)) {
          return Buffer.from(input.replace(/^data:image\/\w+;base64,/, ''), 'base64')
        }
      }
      throw new Error('Formato de imagen no válido')
    }

    async _upload(buffer) {
      const filename = `${crypto.randomBytes(8).toString('hex')}.jpg`
      const blob = new Blob([buffer], { type: 'image/jpeg' })
      const formData = new FormData()
      formData.append('file', blob, filename)
      const res = await this._req('https://www.photosstyle.com/api/upload', {
        method: 'POST',
        body: formData
      })
      const data = await res.json()
      const url = data?.url || data?.data?.url
      if (!url) throw new Error('Upload fallido')
      return url
    }

    async _poll(taskId) {
      for (let i = 1; i <= 60; i++) {
        await new Promise(r => setTimeout(r, 3000))
        const res = await this._req(`https://www.photosstyle.com/api/generation/task?taskId=${taskId}`)
        const data = await res.json()
        const status = data?.data?.status
        if (status === 'succeeded') return data?.data
        if (status === 'failed' || status === 'error') throw new Error('Generación fallida')
      }
      throw new Error('Timeout esperando resultado')
    }

    async _uploadToSimpan(imageUrl) {
      try {
        const imgRes = await fetch(imageUrl)
        const buf = Buffer.from(await imgRes.arrayBuffer())
        const blob = new Blob([buf], { type: 'image/png' })
        const formData = new FormData()
        formData.append('file', blob, 'anime-result.png')
        const uploadRes = await fetch(SIMPAN_SITE, { method: 'POST', body: formData })
        const data = await uploadRes.json()
        if (data.success && data.files?.[0]) return data.files[0].file.url
        return null
      } catch { return null }
    }

    async generate(imageUrl, upload = true) {
      const buf = await this._toBuffer(imageUrl)
      const presignUrl = await this._upload(buf)

      const chatRes = await this._req('https://www.photosstyle.com/api/generation/chat', {
        method: 'POST',
        body: JSON.stringify({
          urls: [presignUrl],
          templateId: TEMPLATE,
          aspectRatio: '2:3',
          category: TEMPLATE,
          credit: '1',
          utm_source: null
        }),
        headers: { 'content-type': 'application/json' }
      })

      const chatData = await chatRes.json()
      const taskId = chatData?.data?.id
      if (!taskId) throw new Error('No se pudo obtener el Task ID')

      const finalResult = await this._poll(taskId)
      const resultUrl = finalResult?.imgUrl || null

      let uploadedUrl = null
      if (upload && resultUrl) uploadedUrl = await this._uploadToSimpan(resultUrl)

      return { result: resultUrl, url: uploadedUrl }
    }
  }

  // GET /ai/ghibli?image=URL
  app.get('/tools/to-anime', async (req, res) => {
    try {
      const { image, upload = 'true' } = req.query

      if (!image)
        return res.json({ status: false, error: 'Falta parametro ?image=' })

      const api = new AnimeConverter()
      const result = await api.generate(image, upload !== 'false')

      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}