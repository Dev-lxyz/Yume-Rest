module.exports = function (app) {

  const axios = require('axios')
  const crypto = require('node:crypto')

  const se = '82314e32a384d00f055de496b4737acde3cbb2f851b90e1a70625f6d3bb56401'
  const tst = 1778140969163

  const ins = axios.create({
    headers: {
      'accept': 'application/json, text/plain, */*',
      'accept-language': 'id,id-ID;q=0.9,en-US;q=0.8,en;q=0.7',
      'origin': 'https://fastdl.app',
      'referer': 'https://fastdl.app/',
      'user-agent': 'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36',
      'sec-ch-ua': '"Chromium";v="149", "Google Chrome";v="149", "Not/A)Brand";v="99"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Linux"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-site'
    },
    timeout: 20000
  })

  function fmt(n) {
    if (n === null || n === undefined) return null
    return n.toLocaleString('de-DE')
  }

  // Cache del drift para no llamar /msec en cada request
  let driftCache = { value: 0, ts: 0 }

  async function getDrift() {
    const now = Date.now()
    if (now - driftCache.ts < 60000) return driftCache.value // válido 1 min
    const { data: msc } = await ins.get('https://fastdl.app/msec')
    const drift = now - Math.floor(msc.msec * 1000)
    driftCache = { value: Math.abs(drift) >= 60000 ? drift : 0, ts: now }
    return driftCache.value
  }

  async function parsePost(targetUrl) {
    try {
      const to = await getDrift()
      const ts = Date.now() - to
      const sg = crypto.createHmac('sha256', Buffer.from(se, 'hex')).update(targetUrl + ts).digest('hex')

      const { data: result } = await ins.post(
        'https://cors.caliph.my.id/https://api-wh.fastdl.app/api/convert',
        new URLSearchParams({
          sf_url: targetUrl,
          ts: ts.toString(),
          _ts: tst.toString(),
          _tsc: to.toString(),
          _sv: '2',
          _s: sg
        }).toString(),
        { headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' } }
      )

      if (result.code === 'CAPTCHA_REQUIRED') {
        throw new Error('CAPTCHA_REQUIRED: Cloudflare Turnstile verification required.')
      }
      if (!result.url || result.url.length === 0) {
        throw new Error('NO_MEDIA_FOUND: Could not find media URLs.')
      }

      const meta = result.meta || {}

      return {
        success: true,
        username: meta.username || null,
        hosting: meta.hosting || null,
        shortcode: meta.shortcode || null,
        title: meta.title || null,
        thumbnail: result.thumb || null,
        date: meta.taken_at
          ? new Date(meta.taken_at * 1000).toLocaleString('es-ES', {
              weekday: 'long', year: 'numeric', month: 'long',
              day: 'numeric', hour: '2-digit', minute: '2-digit',
              second: '2-digit', hour12: true
            })
          : null,
        stats: {
          likes: fmt(meta.like_count ?? null),
          comments: fmt(meta.comment_count ?? null)
        },
        top_comments: (meta.comments || []).slice(0, 5).map(c => ({
          username: c.username,
          text: c.text
        })),
        media: (result.url || []).map(u => ({
          name: u.name || null,
          type: u.type || null,
          quality: u.subname || null,
          url: u.url
        }))
      }

    } catch (error) {
      throw new Error(`Error : ${error.message}`)
    }
  }

  app.get('/download/igdl/v2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res.json({ status: false, error: "Falta parametro ?url=" })
      }

      const result = await parsePost(url)

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}