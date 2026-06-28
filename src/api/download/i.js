module.exports = function (app) {

  const axios = require('axios')
  const cheerio = require('cheerio')

  const igHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
    'cache-control': 'max-age=0',
    'dpr': '2',
    'viewport-width': '980',
    'sec-ch-ua': '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-ch-ua-platform-version': '"15.0.0"',
    'sec-ch-ua-model': '"25028RN03A"',
    'sec-ch-ua-full-version-list': '"Chromium";v="136.0.7103.125", "Google Chrome";v="136.0.7103.125", "Not.A/Brand";v="99.0.0.0"',
    'sec-ch-prefers-color-scheme': 'light',
    'dnt': '1',
    'upgrade-insecure-requests': '1',
    'sec-fetch-site': 'same-origin',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-user': '?1',
    'sec-fetch-dest': 'document',
    'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'priority': 'u=0, i'
  }

  function getScriptItem(html) {
    const $ = cheerio.load(html)
    let scriptJson = null

    $('script').each((_, el) => {
      const content = $(el).html() || ''
      if (
        content.includes('xdt_api__v1__media__shortcode__web_info') ||
        content.includes('shortcode_media')
      ) {
        try { scriptJson = JSON.parse(content) } catch (_) {}
      }
    })

    if (!scriptJson) throw new Error('Script no encontrado, IG cambió estructura o IP bloqueada.')

    const item =
      scriptJson.require?.[0]?.[3]?.[0]?.__bbox?.require?.[0]?.[3]?.[1]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0] ||
      scriptJson.require?.[0]?.[3]?.[0]?.__bbox?.require?.[0]?.[3]?.[0]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0] ||
      scriptJson?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0] ||
      scriptJson?.items?.[0]

    if (!item) throw new Error('Item no encontrado, estructura de IG cambió.')
    return item
  }

  app.get('/download/ig', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res.json({ status: false, error: 'Falta parametro ?url=' })
      }

      const response = await axios.get(url, { headers: igHeaders, timeout: 10000 })
      const item = getScriptItem(response.data)

      res.json({ status: true, data: item })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}