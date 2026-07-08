module.exports = function (app) {

  const crypto = require('crypto')

  const B = 'https://embed.dlsrv.online'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  const S = s => crypto.createHash('sha256').update(s).digest('hex')
  const HM = (k, d) => crypto.createHmac('sha256', k).update(d).digest('hex')

  function getVideoId(url) {
    const match = url.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/)
    if (!match) throw new Error('No se pudo extraer el videoId')
    return match[1]
  }

  const fpData = {
    ua: UA,
    lang: 'en-US',
    langs: 'en-US,en',
    screen: { w: 1920, h: 1080, cd: 24 },
    tzOffset: '-300',
    tz: 'America/New_York',
    hc: '12',
    dm: '8',
    chrome: 'true',
    canvasHash: '',
    webdriver: 'false',
    gpu: '',
    gpuVendor: ''
  }

  const fp = S([
    fpData.ua,
    fpData.lang,
    fpData.langs,
    `${fpData.screen.w}x${fpData.screen.h}x${fpData.screen.cd}`,
    fpData.tzOffset,
    fpData.tz,
    fpData.hc,
    fpData.dm,
    fpData.chrome,
    fpData.canvasHash
  ].join('|'))

  async function dlsrvDownload(videoId, fmt = 'mp3') {
    const q = fmt === 'mp4' ? '720' : '320'

    const H = {
      'User-Agent': UA,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Accept-Language': 'en-US,en;q=0.9',
      'Origin': B,
      'Referer': `${B}/v1/full?videoId=${videoId}`,
      'Sec-Fetch-Dest': 'empty',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Site': 'same-origin',
      'Priority': 'u=1,i'
    }

    // 1. Obtener token de la página
    const page = await fetch(`${B}/v1/full?videoId=${videoId}`, { headers: H })
    const html = await page.text()
    const tknMatch = html.match(/data-token="([^"]+)"/)
    if (!tknMatch) throw new Error('No se pudo extraer el token de la página')
    const tkn = tknMatch[1]

    // 2. Obtener challenge
    const ch = await (await fetch(`${B}/api/challenge`, { method: 'POST', headers: H })).json()

    // 3. Resolver PoW
    let n = 0n
    const pfx = '0'.repeat(ch.difficulty)
    while (!S(`${ch.salt}:${ch.ts}:${n}`).startsWith(pfx)) n++

    // 4. Verificar y obtener token
    const v = await (await fetch(`${B}/api/verify`, {
      method: 'POST',
      headers: H,
      body: JSON.stringify({
        initToken: tkn,
        fpHash: fp,
        fpDetails: fpData,
        salt: ch.salt,
        ts: ch.ts,
        signature: ch.signature,
        nonce: n.toString(),
        telemetry: { interactions: 10, timeToVerify: 5000 }
      })
    })).json()

    // 5. Descargar
    const ts = Date.now().toString()
    const sig = HM(v.token.slice(-32), `${ts}:${videoId}`)
    const ep = fmt === 'mp4' ? '/api/download/mp4' : '/api/download/mp3'

    const dl = await (await fetch(`${B}${ep}`, {
      method: 'POST',
      headers: {
        ...H,
        Authorization: `Bearer ${v.token}`,
        'x-fp': fp,
        'x-ts': ts,
        'x-sig': sig
      },
      body: JSON.stringify({ videoId, format: fmt, quality: q })
    })).json()

    return dl
  }

  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url, format } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: '🍡 Falta parametro ?url='
        })
      }

      const fmt = (format || 'mp3').toLowerCase()

      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({
          status: false,
          error: "🍡 Format invalido, usa 'mp3' o 'mp4'"
        })
      }

      const videoId = getVideoId(url)
      const result = await dlsrvDownload(videoId, fmt)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
