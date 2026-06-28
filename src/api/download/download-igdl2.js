const axios = require('axios')
const crypto = require('node:crypto')

module.exports = function (app) {

  async function parsePost(targetUrl) {
    const [se, tst] = ['82314e32a384d00f055de496b4737acde3cbb2f851b90e1a70625f6d3bb56401', 1778140969163]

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
        'sec-fetch-site': 'same-site',
      },
      timeout: 20000,
    })

    const { data: msc } = await ins.get('https://fastdl.app/msec')
    const drift = Date.now() - Math.floor(msc.msec * 1000)
    const to = Math.abs(drift) >= 60000 ? drift : 0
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
        _s: sg,
      }).toString(),
      { headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' } }
    )

    if (result.code === 'CAPTCHA_REQUIRED')
      throw new Error('CAPTCHA_REQUIRED: Cloudflare Turnstile verification required.')
    if (!result.url || result.url.length === 0)
      throw new Error('NO_MEDIA_FOUND: Could not find media URLs.')

    return result
  }

  // ─── Endpoint ───────────────────────────────────────────────
  app.get('/download/igdl/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const raw = await parsePost(url)

      // ─── Formatear respuesta limpia ──────────────────────────
      const medias = (raw.url || []).map(u => ({
        name: u.name || null,
        type: u.type || null,
        ext: u.ext || null,
        quality: u.subname || (u.quality ? u.quality + 'p' : null),
        url: u.url || null,
      }))

      const meta = raw.meta ? {
        title: raw.meta.title || null,
        source: raw.meta.source || null,
        shortcode: raw.meta.shortcode || null,
        likes: raw.meta.like_count || 0,
        comments_count: raw.meta.comment_count || 0,
        taken_at: raw.meta.taken_at
          ? new Date(raw.meta.taken_at * 1000).toISOString()
          : null,
        top_comments: (raw.meta.comments || []).slice(0, 5).map(c => ({
          username: c.username,
          text: c.text,
        })),
      } : null

      return res.json({
        status: true,
        total: medias.length,
        medias,
        meta,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}