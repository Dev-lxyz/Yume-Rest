/*
 * SaveFrom.net Scraper (AIO)
 * Base  : https://worker.savefrom.net
 * Route : GET /download/savefrom-v2
 *
 * Author original: (código de Pastebin)
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')
  const vm = require('vm')

  const SALT = 'b7944d7a59c9cb654228624880e7de59a53842c2d912b449fdf11febcf81cb21'
  const WORKER_URL = 'https://worker.savefrom.net/savefrom.php'

  const DEFAULT_HEADERS = {
    'accept': '*/*',
    'accept-encoding': 'gzip, deflate, br',
    'accept-language': 'en-US,en;q=0.9',
    'sec-ch-ua': '"Google Chrome";v="117", "Not;A=Brand";v="8", "Chromium";v="117"',
    'sec-ch-ua-mobile': '?0',
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'same-origin',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 5,
    transformResponse: [v => v]
  })

  // ─── Cache 5 min ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function generateHash(url, ts) {
    return crypto
      .createHash('sha256')
      .update(url + ts + SALT)
      .digest('hex')
  }

  // ═══════════════════════════════════════════
  //  SCRAPER
  // ═══════════════════════════════════════════
  async function scrapeSaveFrom(url) {
    if (!url) throw new Error('URL requerida')

    const ts = Date.now()
    const form = new URLSearchParams({
      sf_url: url,
      sf_submit: '',
      new: '2',
      lang: 'en',
      app: '',
      country: 'en',
      os: 'Windows',
      browser: 'Chrome',
      channel: 'main',
      'sf-nomad': '1',
      url,
      ts: String(ts),
      _ts: '1720433117117',
      _tsc: '0',
      _s: generateHash(url, ts),
      _x: '1'
    })

    const res = await client.post(WORKER_URL, form.toString(), {
      headers: {
        ...DEFAULT_HEADERS,
        'content-type': 'application/x-www-form-urlencoded',
        'origin': 'https://en.savefrom.net',
        'referer': 'https://en.savefrom.net/'
      }
    })

    if (res.status !== 200) {
      throw new Error(`SaveFrom HTTP ${res.status}`)
    }

    const jsResponse = typeof res.data === 'string' ? res.data : String(res.data)

    // ─── Evaluar JS ofuscado en sandbox ───
    let resultData = null
    let errorMessage = null

    const sfMock = {
      videoResult: {
        show: r => { resultData = r },
        showRows: r => { resultData = r }
      },
      finishRequest: () => {},
      enableElement: () => {},
      result: {
        show: r => {
          if (r && r.success === false) errorMessage = r.html || 'Download links not found'
          else resultData = r
        },
        showEmptyResult: r => {
          errorMessage = (r && r.html) || 'Download link not found'
        }
      }
    }

    const context = {
      window: null,
      location: { hostname: 'en.savefrom.net' },
      frameElement: {},
      atob: b64 => Buffer.from(b64, 'base64').toString(),
      _decodeURIComponent: uri => decodeURIComponent(uri)
    }

    context.window = context
    context.parent = {
      sf: sfMock,
      document: {
        location: { hostname: 'en.savefrom.net' },
        getElementById: () => ({ innerHTML: 'mock' }),
        body: {
          firstChild: null,
          removeChild: () => {}
        }
      }
    }
    context.document = context.parent.document

    try {
      vm.createContext(context)
      const script = new vm.Script(`decodeURIComponent=_decodeURIComponent;${jsResponse}`)
      script.runInContext(context)
    } catch (e) {
      throw new Error('Error al evaluar JS de SaveFrom: ' + e.message)
    }

    if (errorMessage) {
      throw new Error(String(errorMessage).replace(/<[^>]*>/g, '').trim())
    }

    if (!resultData) {
      throw new Error('No se pudieron parsear los links de SaveFrom')
    }

    return parseResult(resultData)
  }

  // ═══════════════════════════════════════════
  //  PARSER
  // ═══════════════════════════════════════════
  function parseResult(raw) {
    const title = raw.meta?.title || 'Untitled Video'
    const duration = raw.meta?.duration || 'Unknown'
    const thumbnail = raw.thumb || ''
    const source = raw.meta?.source || ''
    const hosting = raw.hosting || 'unknown'

    const downloads = []

    if (Array.isArray(raw.url)) {
      for (const item of raw.url) {
        if (!item.url) continue
        downloads.push({
          url: item.url,
          quality: item.quality ? `${item.quality}p` : (item.subname || 'default'),
          format: item.ext || item.type || 'mp4',
          audio: item.audio !== false,
          size: item.filesize || null,
          size_mb: item.filesize ? +(item.filesize / 1024 / 1024).toFixed(2) : null,
          name: `${item.name || 'Video'} (${item.quality || item.subname || 'SD'})`
        })
      }
    }

    if (raw.stream) {
      for (const format of Object.keys(raw.stream)) {
        const qualities = raw.stream[format]
        for (const quality of Object.keys(qualities)) {
          const item = qualities[quality]
          if (!item.url || item.url === '#local-converter') continue
          downloads.push({
            url: item.url,
            quality: quality.includes('p') || quality.includes('k') ? quality : `${quality}p`,
            format: format,
            audio: !item.no_audio,
            size: item.filesize || null,
            size_mb: item.filesize ? +(item.filesize / 1024 / 1024).toFixed(2) : null,
            name: `${format.toUpperCase()} (${quality})`
          })
        }
      }
    }

    return {
      title,
      duration,
      thumbnail,
      source,
      hosting,
      total_downloads: downloads.length,
      downloads
    }
  }

  // ============================
  //  GET /download/savefrom
  // ============================
  app.get('/download/savefrom-v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({ status: false, message: '❀ URL inválida' })
      }

      const cached = getCache(url)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await scrapeSaveFrom(url)

      setCache(url, data)

      res.json({
        status: true,
        cached: false,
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