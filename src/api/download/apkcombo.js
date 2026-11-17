module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://apkcombo.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

  const HEADERS = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Referer': `${BASE}/id/`
  }

  const client = axios.create({
    timeout: 20000,
    headers: HEADERS,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function safeHtml(d) {
    return typeof d === 'string' ? d : String(d)
  }

  async function apkcomboDownload(appUrl) {
    if (!appUrl) throw new Error('Falta parametro ?url=')

    let url = appUrl
    if (!/^https?:\/\//i.test(url)) {
      url = appUrl.startsWith('/') ? BASE + appUrl : `${BASE}/id/${appUrl}`
    }

    const res = await client.get(url, {
      headers: { ...HEADERS, 'Referer': `${BASE}/id/` }
    })

    if (res.status !== 200) throw new Error(`HTTP ${res.status}`)

    const $ = cheerio.load(safeHtml(res.data))

    // Metadata
    const title = $('h1').first().text().trim() || null
    const developer = $('.header-left .author a, .author a').first().text().trim() || null
    const category = $('.header-left .category, .category a').first().text().trim() || null
    const rating = $('.header-left .rating, .rating-value').first().text().trim() || null
    const size = $('.header-left .size, .file-size').first().text().trim() || null
    const version = $('.header-left .version, .version').first().text().trim() || null
    const updated = $('.header-left .updated, .updated').first().text().trim() || null
    const installs = $('.header-left .installs, .installs').first().text().trim() || null

    const icon = (() => {
      let i = $('.header-icon img, .app-icon img, .icon img').first().attr('data-src') ||
              $('.header-icon img, .app-icon img, .icon img').first().attr('src') || null
      if (i && !i.startsWith('http')) i = BASE + i
      return i
    })()

    const screenshots = []
    $('.screenshot img, .screenshots img, .phone img').each((_, el) => {
      let src = $(el).attr('data-src') || $(el).attr('src') || ''
      if (src && !src.startsWith('http')) src = BASE + src
      if (src && !screenshots.includes(src)) screenshots.push(src)
    })

    const description = $('.description, .app-description, #description').first().text().trim() || null

    // Variantes
    const variants = []
    $('.variant, .file-list .file, .variants .variant').each((_, el) => {
      const $el = $(el)
      const vName = $el.find('.name, .variant-name').first().text().trim() || null
      const vSize = $el.find('.size, .file-size').first().text().trim() || null
      const vVersion = $el.find('.version').first().text().trim() || null
      const vArch = $el.find('.arch, .architectures').first().text().trim() || null
      const vAndroid = $el.find('.android-version, .android').first().text().trim() || null

      const links = []
      $el.find('a[href*="/download"], a.download, a[data-url]').each((_, a) => {
        const href = $(a).attr('href') || $(a).attr('data-url') || ''
        if (!href) return
        links.push({
          label: $(a).text().trim() || null,
          url: href.startsWith('http') ? href : BASE + href
        })
      })

      if (vName || links.length) {
        variants.push({
          name: vName,
          size: vSize,
          version: vVersion,
          arch: vArch,
          android: vAndroid,
          links
        })
      }
    })

    // Botones principales
    const downloadLinks = []
    $('a.download-button, a.btn-download, a[href*="/download"]').each((_, el) => {
      const href = $(el).attr('href') || ''
      const label = $(el).text().trim() || null
      if (href && !href.startsWith('#')) {
        downloadLinks.push({
          label,
          url: href.startsWith('http') ? href : BASE + href
        })
      }
    })

    return {
      title,
      developer,
      category,
      rating,
      size,
      version,
      updated,
      installs,
      icon,
      screenshots: screenshots.slice(0, 10),
      description: description?.slice(0, 2000) || null,
      variants,
      downloads: downloadLinks,
      sourceUrl: url
    }
  }

  app.get('/download/apkcombo', async (req, res) => {
    try {
      const { url, slug, app } = req.query
      const input = url || slug || app

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const data = await apkcomboDownload(input)

      res.json({
        status: true,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}