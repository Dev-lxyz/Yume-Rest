import crypto from 'node:crypto'

export default function (app) {

  const BASE = 'https://snapwc.com'
  const API = 'https://api.snapwc.com'
  const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36'

  const SERVER_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAvDU+dR2bSews55172x4L
s/ja+Dxt9ViZcj/nY0YodYo7l4jEKtEiCNV28lpFj3CkP4HKRCjL/jYkQNKGPwVg
gUCGr/jBF1FpDLsqa0kg+dtfkm5Xm9QAyMBeG/jPdl5BEPOVh33A1UkPO/Xw6kSH
rfghOUwBMzRBtXeYuJiYs5sKrf+Wy5sv708TI6G4hAPJG/69W4NNFJi/ipBNxntG
dAoUHpEy4iYsvBgiccE7U0MBDnSHSqBBtIdMMFRHARn/tc+jXaadS0a4YmhTygiN
eAJU4QuqAE25CsvkzIYIVEmlRXVcC0afw76XcwDpKBMVR5bEPzd3tMEfA+R34L1D
fQIDAQAB
-----END PUBLIC KEY-----`

  const PLATFORMS = [
    { key: 'youtube', name: 'YouTube', path: '/youtube-v2', hosts: ['youtube.com', 'youtu.be'] },
    { key: 'tiktok', name: 'TikTok', path: '/tiktok', hosts: ['tiktok.com', 'douyin.com', 'iesdouyin.com'] },
    { key: 'twitter', name: 'X (Twitter)', path: '/twitter', hosts: ['twitter.com', 'x.com', 't.co'] },
    { key: 'instagram', name: 'Instagram', path: '/instagram', hosts: ['instagram.com'] },
    { key: 'facebook', name: 'Facebook', path: '/facebook', hosts: ['facebook.com', 'fb.watch'] },
    { key: 'dailymotion', name: 'Dailymotion', path: '/dailymotion', hosts: ['dailymotion.com', 'dai.ly'] },
    { key: 'reddit', name: 'Reddit', path: '/reddit', hosts: ['reddit.com', 'redd.it'] },
    { key: 'pinterest', name: 'Pinterest', path: '/pinterest', hosts: ['pinterest.com', 'pin.it'] },
    { key: 'threads', name: 'Threads', path: '/threads', hosts: ['threads.com', 'threads.net'] },
    { key: 'vk', name: 'VK', path: '/vk', hosts: ['vk.com', 'vkvideo.ru', 'vk.ru', 'vkplay.live', 'vkplay.ru'] },
    { key: 'okru', name: 'OK.ru', path: '/okru', hosts: ['ok.ru', 'odnoklassniki.ru'] },
    { key: 'bilibili', name: 'Bilibili', path: '/bilibili', hosts: ['bilibili.com', 'b23.tv', 'bili2233.cn', 'bilibili.tv', 'bili.im'] },
    { key: 'xiaohongshu', name: 'Xiaohongshu', path: '/xiaohongshu', hosts: ['xiaohongshu.com', 'xhslink.com', 'xhslink.cn', 'rednote.com'] },
    { key: 'suno', name: 'Suno', path: '/suno', hosts: ['suno.com'] },
    { key: 'soundcloud', name: 'SoundCloud', path: '/soundcloud', hosts: ['soundcloud.com'] },
    { key: 'sites', name: 'Other Sites', path: '/sites', hosts: ['weibo.com', 'weibo.cn', 't.cn'] }
  ]

  const fail = (code, message, extra = {}) => {
    throw Object.assign(new Error(message), { code, ...extra })
  }

  const jar = new Map()
  let visitorReady = null
  let captchaToken = null
  let verifiedUrl = null

  const cookieHeader = () => [...jar].map(([key, value]) => `${key}=${value}`).join('; ')

  const saveCookies = response => {
    for (const line of response.headers.getSetCookie?.() || []) {
      const pair = line.split(';')[0]
      const index = pair.indexOf('=')
      if (index > 0) jar.set(pair.slice(0, index), pair.slice(index + 1))
    }
  }

  const request = async (path, body, encrypted = false) => {
    let payload = body
    let privateKey = null

    if (encrypted) {
      const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 512 })
      privateKey = pair.privateKey
      const secret = crypto.randomBytes(16).toString('hex')
      const key = crypto.createHash('sha256').update(secret).digest()
      const iv = crypto.randomBytes(16)
      const cipher = crypto.createCipheriv('aes-256-cbc', key, iv)
      const data = Buffer.concat([cipher.update(JSON.stringify(body), 'utf8'), cipher.final()])
      payload = {
        encrypted_key: crypto.publicEncrypt({ key: SERVER_PUBLIC_KEY, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(secret)).toString('base64'),
        encrypted_data: Buffer.concat([iv, data]).toString('base64'),
        client_public_key: pair.publicKey.export({ type: 'spki', format: 'pem' })
      }
    }

    const response = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-locale': 'en-US',
        origin: BASE,
        referer: `${BASE}/`,
        cookie: cookieHeader(),
        'user-agent': UA
      },
      body: JSON.stringify(payload)
    })

    saveCookies(response)

    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch { json = null }

    if (!response.ok) {
      fail(
        response.status === 422 && /captcha/i.test(text) ? 'SNAPWC_CAPTCHA_REQUIRED' : 'SNAPWC_REQUEST_FAILED',
        text.slice(0, 300) || `Request failed: ${response.status}`,
        { status: response.status }
      )
    }

    if (encrypted && json?.encrypted_data) {
      const secret = crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(json.encrypted_key, 'base64')).toString()
      const key = crypto.createHash('sha256').update(secret).digest()
      const buffer = Buffer.from(json.encrypted_data, 'base64')
      const decipher = crypto.createDecipheriv('aes-256-cbc', key, buffer.subarray(0, 16))
      return JSON.parse(Buffer.concat([decipher.update(buffer.subarray(16)), decipher.final()]).toString())
    }

    return json
  }

  const ensureVisitor = async () => {
    if (!visitorReady) visitorReady = request('/api.visitor/init', {}).catch(error => { visitorReady = null; throw error })
    return visitorReady
  }

  const cleanUrl = input => {
    const match = String(input || '').match(/https?:\/\/[^\s]+/)
    if (!match) fail('SNAPWC_INVALID_URL', 'Se requiere una URL pública de media')
    return match[0].replace(/[),.]+$/, '')
  }

  const media = item => item ? {
    quality: item.quality ?? null,
    qualityName: item.quality_note || (item.quality ? `${item.quality}p` : null),
    protocol: item.protocol || null,
    extension: item.ext || null,
    size: item.size ?? null,
    url: item.url || null,
    decrypt: item.decrypt || null
  } : null

  const detectPlatform = input => {
    const url = cleanUrl(input)
    const host = new URL(url).hostname.toLowerCase()
    const found = PLATFORMS.find(platform => platform.hosts.some(item => host === item || host.endsWith(`.${item}`)))
    return found
      ? { key: found.key, name: found.name, url: `${BASE}${found.path}`, sourceUrl: url }
      : { key: 'sites', name: 'Other Sites', url: `${BASE}/sites`, sourceUrl: url }
  }

  const parseUrl = async input => {
    const url = cleanUrl(input)
    await ensureVisitor()

    if (verifiedUrl !== url) {
      const data = await request('/api.captcha/is_required', { scenario: 'parser', data: { url } })
      if (data?.status === true) {
        fail('SNAPWC_CAPTCHA_REQUIRED', 'SnapWC requiere captcha. Usa /dl/snapwc?captcha=... o llama a /dl/snapwc/captcha y /dl/snapwc/verify')
      }
    }

    verifiedUrl = null
    const data = await request('/api.parser/parse', { url }, true)

    return {
      extractor: data.extractor || null,
      title: data.title || null,
      cover: data.cover || null,
      images: (data.images || []).map(item => typeof item === 'string' ? { url: item } : media(item)),
      videos: (data.videos || []).map(media),
      audios: (data.audios || []).map(media),
      muxed: (data.muxed || []).map(media),
      subtitles: (data.subtitles || []).map(item => ({
        language: item.lang || null,
        name: item.name || null,
        extension: item.ext || null,
        url: item.url || null
      })),
      meta: data.meta || {},
      headers: data.headers || {},
      sourceUrl: url
    }
  }

  const download = async (input, options = {}) => {
    const parsed = typeof input === 'string' ? await parseUrl(input) : input
    const chain = options.kind ? [options.kind] : ['muxed', 'video', 'audio', 'image']
    const lists = {
      muxed: parsed.muxed,
      video: parsed.videos,
      audio: parsed.audios,
      image: parsed.images,
      subtitle: parsed.subtitles
    }
    const kind = chain.find(name => lists[name]?.length) || chain[0]
    const list = lists[kind] || []
    const sorted = [...list].sort((a, b) => (b.quality || 0) - (a.quality || 0))
    const chosen = options.quality ? sorted.find(item => item.quality === options.quality) || sorted[0] : sorted[0]

    if (!chosen?.url) fail('SNAPWC_NO_MEDIA', `No se devolvió media de tipo ${kind} para esta URL`)

    return { title: parsed.title, extractor: parsed.extractor, kind, ...chosen }
  }

  app.get('/dl/aio/v2', async (req, res) => {
    try {
      const { url, kind, quality } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el paramtero ?url= de tiktok/facebook/Instagra/ect..'
        })
      }

      const started = Date.now()
      const clean = cleanUrl(url)
      const platform = detectPlatform(clean)
      const data = await download(clean, {
        kind: kind || undefined,
        quality: quality ? parseInt(quality, 10) : undefined
      })

      return res.json({
        status: true,
        platform,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      const status = err.code === 'SNAPWC_CAPTCHA_REQUIRED' ? 428 : 500
      return res.status(status).json({
        status: false,
        message: err.message,
        code: err.code || null
      })
    }
  })

}