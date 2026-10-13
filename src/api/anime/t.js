/*
 * Ephoto360 Text Effects
 * Base  : https://en.ephoto360.com
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')
  const fs = require('fs')
  const path = require('path')
  const crypto = require('crypto')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  const FILES_DIR = path.join(process.cwd(), 'files')

  if (!fs.existsSync(FILES_DIR)) {
    try { fs.mkdirSync(FILES_DIR, { recursive: true }) } catch {}
  }

  const EFFECTS = {
    naruto:    'https://en.ephoto360.com/naruto-shippuden-logo-style-text-effect-online-1001.html',
    dragonball:'https://en.ephoto360.com/create-dragon-ball-style-text-effect-online-1000.html',
    onepiece:  'https://en.ephoto360.com/create-one-piece-logo-style-text-effect-online-1015.html',
    blackpink: 'https://en.ephoto360.com/online-blackpink-style-logo-maker-effect-711.html',
    foggy:     'https://en.ephoto360.com/handwritten-text-on-foggy-glass-online-680.html',
    matrix:    'https://en.ephoto360.com/matrix-text-effect-online-871.html',
    neon:      'https://en.ephoto360.com/neon-light-text-effect-online-883.html',
    neonblue:  'https://en.ephoto360.com/neon-blue-text-effect-online-885.html',
    gold:      'https://en.ephoto360.com/golden-metal-3d-text-effect-online-802.html',
    silver:    'https://en.ephoto360.com/silver-metal-3d-text-effect-online-803.html',
    fire:      'https://en.ephoto360.com/fire-text-effect-online-624.html',
    ice:       'https://en.ephoto360.com/ice-text-effect-online-650.html',
    watercolor:'https://en.ephoto360.com/watercolor-text-effect-online-727.html',
    leaf:      'https://en.ephoto360.com/green-leaf-text-effect-online-681.html',
    wood:      'https://en.ephoto360.com/wood-text-effect-online-660.html',
    graffiti:  'https://en.ephoto360.com/graffiti-text-effect-online-664.html',
    glitter:   'https://en.ephoto360.com/glitter-text-effect-online-670.html',
    deadpool:  'https://en.ephoto360.com/create-deadpool-logo-style-text-effect-online-892.html',
    spiderman: 'https://en.ephoto360.com/create-spider-man-logo-style-text-effect-online-890.html',
    cage:      'https://en.ephoto360.com/photo-effects-cage-letters-217.html',
    clouds:    'https://en.ephoto360.com/clouds-text-effect-online-641.html',
    luxury:    'https://en.ephoto360.com/luxury-gold-text-effect-online-897.html',
    space:     'https://en.ephoto360.com/galaxy-space-text-effect-online-750.html'
  }

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // ═══════════════════════════════════════════
  //  SCRAPER
  // ═══════════════════════════════════════════
  async function ephoto(url, textInputs, maxRetries = 3) {
    const textArr = Array.isArray(textInputs) ? textInputs : [textInputs]
    let lastError

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const initialResponse = await axios.get(url, {
          headers: { 'user-agent': UA },
          timeout: 15000,
          validateStatus: () => true
        })

        const cookies = initialResponse.headers['set-cookie']
          ? initialResponse.headers['set-cookie'].map(c => c.split(';')[0]).join('; ')
          : ''

        const $ = cheerio.load(String(initialResponse.data))
        const token = $('input[name=token]').val()
        const buildServer = $('input[name=build_server]').val()
        const buildServerId = $('input[name=build_server_id]').val()

        if (!token || !buildServer) {
          throw new Error('Form token / build server no encontrado')
        }

        const formParams = new URLSearchParams()
        for (const t of textArr) formParams.append('text[]', t)
        formParams.append('token', token)
        formParams.append('build_server', buildServer)
        formParams.append('build_server_id', buildServerId)

        const postResponse = await axios({
          url,
          method: 'POST',
          data: formParams.toString(),
          headers: {
            'Accept': '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
            'user-agent': UA,
            'cookie': cookies,
            'content-type': 'application/x-www-form-urlencoded; charset=UTF-8'
          },
          timeout: 15000,
          validateStatus: () => true
        })

        const $$ = cheerio.load(String(postResponse.data))
        const formValueRaw = $$('input[name=form_value_input]').val()
        if (!formValueRaw) throw new Error('form_value_input no válido')

        const formValueInput = JSON.parse(formValueRaw)
        formValueInput['text[]'] = formValueInput.text
        delete formValueInput.text

        const { data: finalResponseData } = await axios.post(
          'https://en.ephoto360.com/effect/create-image',
          new URLSearchParams(formValueInput).toString(),
          {
            headers: {
              'user-agent': UA,
              'cookie': cookies,
              'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
              'x-requested-with': 'XMLHttpRequest'
            },
            timeout: 20000,
            validateStatus: () => true
          }
        )

        if (!finalResponseData || !finalResponseData.image) {
          throw new Error('API no devolvió imagen')
        }

        const buildUrl = buildServer.endsWith('/') ? buildServer.slice(0, -1) : buildServer
        const fullImgUrl = buildUrl + finalResponseData.image

        const imgRes = await axios.get(fullImgUrl, {
          responseType: 'arraybuffer',
          timeout: 15000,
          validateStatus: () => true
        })

        const buffer = Buffer.from(imgRes.data)
        if (!buffer || buffer.length < 100) {
          throw new Error('Buffer vacío')
        }

        return { url: fullImgUrl, buffer }
      } catch (err) {
        lastError = err
        if (attempt < maxRetries) {
          await new Promise(r => setTimeout(r, 1000 * attempt))
        }
      }
    }

    throw new Error(`Ephoto360 falló: ${lastError?.message || 'Error'}`)
  }

  async function saveImage(req, buffer, ext = '.png') {
    const name = crypto.randomBytes(5).toString('hex') + ext
    const filePath = path.join(FILES_DIR, name)
    fs.writeFileSync(filePath, buffer)

    const host = `${req.protocol}://${req.get('host')}`
    return { name, path: filePath, url: `${host}/files/${name}` }
  }

  // ═══════════════════════════════════════════
  //  HANDLER por efecto
  // ═══════════════════════════════════════════
  function createHandler(effectId) {
    return async (req, res) => {
      try {
        const { text, text2 } = req.query

        if (!text) {
          return res.json({
            status: false,
            message: `❀ Falta parametro ?text= para el efecto "${effectId}"`
          })
        }

        const texts = text2 ? [text, text2] : [text]
        const cacheKey = `${effectId}::${texts.join('|')}`

        const cached = getCache(cacheKey)
        if (cached) {
          return res.json({ status: true, cached: true, data: cached })
        }

        const started = Date.now()
        const result = await ephoto(EFFECTS[effectId], texts)
        const saved = await saveImage(req, result.buffer)

        const data = {
          effect: effectId,
          text: texts,
          url: saved.url,
          size: result.buffer.length,
          size_kb: +(result.buffer.length / 1024).toFixed(2)
        }

        setCache(cacheKey, data)

        res.json({
          status: true,
          cached: false,
          data,
          time_ms: Date.now() - started
        })

      } catch (err) {
        res.json({ status: false, message: err.message })
      }
    }
  }

  // ═══════════════════════════════════════════
  //  UN GET POR CADA EFECTO
  // ═══════════════════════════════════════════
  for (const effectId of Object.keys(EFFECTS)) {
    app.get(`/ephoto/${effectId}`, createHandler(effectId))
  }

  // Lista (por si acaso)
  app.get('/ephoto/list', (req, res) => {
    res.json({
      status: true,
      total: Object.keys(EFFECTS).length,
      endpoints: Object.keys(EFFECTS).map(id => `/ephoto/${id}?text=...`)
    })
  })

}