/*
 * Ephoto360 Text Effects
 * Base  : https://en.ephoto360.com
 * Routes: GET /ephoto                     (con ?effect= o ?url=)
 *         GET /ephoto/list                (lista completa)
 *         GET /ephoto/{efecto}            (uno por cada efecto)
 *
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

  // Crear carpeta files si no existe
  if (!fs.existsSync(FILES_DIR)) {
    try { fs.mkdirSync(FILES_DIR, { recursive: true }) } catch {}
  }

  // ═══════════════════════════════════════════════════════
  //  LISTA DE EFECTOS
  //  Cada uno se convierte en un endpoint /ephoto/{id}
  // ═══════════════════════════════════════════════════════
  const EFFECTS = {
    // ─── Anime ───
    naruto: {
      name: 'Naruto Shippuden Logo',
      url: 'https://en.ephoto360.com/naruto-shippuden-logo-style-text-effect-online-1001.html',
      inputs: 1,
      category: 'anime'
    },
    dragonball: {
      name: 'Dragon Ball Z Logo',
      url: 'https://en.ephoto360.com/create-dragon-ball-style-text-effect-online-1000.html',
      inputs: 1,
      category: 'anime'
    },
    onepiece: {
      name: 'One Piece Logo',
      url: 'https://en.ephoto360.com/create-one-piece-logo-style-text-effect-online-1015.html',
      inputs: 1,
      category: 'anime'
    },
    // ─── K-Pop / Música ───
    blackpink: {
      name: 'BLACKPINK Style Logo',
      url: 'https://en.ephoto360.com/online-blackpink-style-logo-maker-effect-711.html',
      inputs: 1,
      category: 'kpop'
    },
    // ─── Efectos de pantalla / vidrio ───
    foggy: {
      name: 'Handwritten on Foggy Glass',
      url: 'https://en.ephoto360.com/handwritten-text-on-foggy-glass-online-680.html',
      inputs: 1,
      category: 'glass'
    },
    // ─── Matrix ───
    matrix: {
      name: 'Matrix Text Effect',
      url: 'https://en.ephoto360.com/matrix-text-effect-online-871.html',
      inputs: 1,
      category: 'digital'
    },
    // ─── Neón y luces ───
    neon: {
      name: 'Neon Light Text Effect',
      url: 'https://en.ephoto360.com/neon-light-text-effect-online-883.html',
      inputs: 1,
      category: 'neon'
    },
    neonblue: {
      name: 'Neon Blue Text Effect',
      url: 'https://en.ephoto360.com/neon-blue-text-effect-online-885.html',
      inputs: 1,
      category: 'neon'
    },
    // ─── Metal / 3D ───
    gold: {
      name: 'Golden Metal 3D Text',
      url: 'https://en.ephoto360.com/golden-metal-3d-text-effect-online-802.html',
      inputs: 1,
      category: 'metal'
    },
    silver: {
      name: 'Silver Metal 3D Text',
      url: 'https://en.ephoto360.com/silver-metal-3d-text-effect-online-803.html',
      inputs: 1,
      category: 'metal'
    },
    // ─── Fuego / Hielo ───
    fire: {
      name: 'Fire Text Effect',
      url: 'https://en.ephoto360.com/fire-text-effect-online-624.html',
      inputs: 1,
      category: 'fire'
    },
    ice: {
      name: 'Ice Text Effect',
      url: 'https://en.ephoto360.com/ice-text-effect-online-650.html',
      inputs: 1,
      category: 'ice'
    },
    // ─── Naturaleza ───
    watercolor: {
      name: 'Watercolor Text Effect',
      url: 'https://en.ephoto360.com/watercolor-text-effect-online-727.html',
      inputs: 1,
      category: 'nature'
    },
    leaf: {
      name: 'Green Leaf Text Effect',
      url: 'https://en.ephoto360.com/green-leaf-text-effect-online-681.html',
      inputs: 1,
      category: 'nature'
    },
    // ─── Arte urbano ───
    graffiti: {
      name: 'Graffiti Text Effect',
      url: 'https://en.ephoto360.com/graffiti-text-effect-online-664.html',
      inputs: 1,
      category: 'graffiti'
    },
    // ─── Brillos ───
    glitter: {
      name: 'Glitter Text Effect',
      url: 'https://en.ephoto360.com/glitter-text-effect-online-670.html',
      inputs: 1,
      category: 'glitter'
    },
    // ─── Marvel / Superhéroes ───
    deadpool: {
      name: 'Deadpool Logo Style',
      url: 'https://en.ephoto360.com/create-deadpool-logo-style-text-effect-online-892.html',
      inputs: 1,
      category: 'marvel'
    },
    spiderman: {
      name: 'Spider-Man Logo Style',
      url: 'https://en.ephoto360.com/create-spider-man-logo-style-text-effect-online-890.html',
      inputs: 1,
      category: 'marvel'
    },
    // ─── 3D ───
    cage: {
      name: 'Cage Letters Effect',
      url: 'https://en.ephoto360.com/photo-effects-cage-letters-217.html',
      inputs: 1,
      category: '3d'
    },
    // ─── Otros populares ───
    clouds: {
      name: 'Clouds Text Effect',
      url: 'https://en.ephoto360.com/clouds-text-effect-online-641.html',
      inputs: 1,
      category: 'sky'
    },
    luxury: {
      name: 'Luxury Gold Style',
      url: 'https://en.ephoto360.com/luxury-gold-text-effect-online-897.html',
      inputs: 1,
      category: 'luxury'
    },
    wood: {
      name: 'Wood Text Effect',
      url: 'https://en.ephoto360.com/wood-text-effect-online-660.html',
      inputs: 1,
      category: 'nature'
    },
    space: {
      name: 'Galaxy Space Text',
      url: 'https://en.ephoto360.com/galaxy-space-text-effect-online-750.html',
      inputs: 1,
      category: 'space'
    }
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

  // ═══════════════════════════════════════════════════════
  //  SCRAPER BASE
  // ═══════════════════════════════════════════════════════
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
          throw new Error('Form token / build server tidak ditemukan')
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
          throw new Error('Buffer de imagen vacío')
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

  // ═══════════════════════════════════════════════════════
  //  GUARDAR IMAGEN EN /files/
  // ═══════════════════════════════════════════════════════
  async function saveImage(req, buffer, ext = '.png') {
    const name = crypto.randomBytes(5).toString('hex') + ext
    const filePath = path.join(FILES_DIR, name)
    fs.writeFileSync(filePath, buffer)

    const host = `${req.protocol}://${req.get('host')}`
    return {
      name,
      path: filePath,
      url: `${host}/files/${name}`
    }
  }

  // ═══════════════════════════════════════════════════════
  //  HANDLER REUTILIZABLE
  // ═══════════════════════════════════════════════════════
  function createHandler(effectId) {
    return async (req, res) => {
      try {
        const meta = EFFECTS[effectId]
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
        const result = await ephoto(meta.url, texts)
        const saved = await saveImage(req, result.buffer)

        const data = {
          effect: effectId,
          name: meta.name,
          category: meta.category,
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

  // ═══════════════════════════════════════════════════════
  //  REGISTRAR UN ENDPOINT POR CADA EFECTO
  //  Ej: /ephoto/naruto, /ephoto/matrix, /ephoto/blackpink...
  // ═══════════════════════════════════════════════════════
  for (const effectId of Object.keys(EFFECTS)) {
    app.get(`/ephoto/${effectId}`, createHandler(effectId))
  }

  // ═══════════════════════════════════════════════════════
  //  ENDPOINT LISTA
  // ═══════════════════════════════════════════════════════
  app.get('/ephoto/list', (req, res) => {
    const grouped = {}
    for (const [id, meta] of Object.entries(EFFECTS)) {
      if (!grouped[meta.category]) grouped[meta.category] = []
      grouped[meta.category].push({
        id,
        name: meta.name,
        endpoint: `/ephoto/${id}`,
        inputs: meta.inputs
      })
    }

    res.json({
      status: true,
      total: Object.keys(EFFECTS).length,
      categories: grouped,
      endpoints: Object.keys(EFFECTS).map(id => `/ephoto/${id}`)
    })
  })

  // ═══════════════════════════════════════════════════════
  //  ENDPOINT GENÉRICO (por ?effect= o ?url=)
  // ═══════════════════════════════════════════════════════
  app.get('/ephoto', async (req, res) => {
    try {
      const { effect, text, text2, url } = req.query

      if (!text) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?text='
        })
      }

      let effectUrl = url
      let meta = null

      if (effect) {
        const key = String(effect).toLowerCase().trim()
        if (!EFFECTS[key]) {
          return res.json({
            status: false,
            message: `❀ Efecto "${effect}" no existe`,
            available: Object.keys(EFFECTS)
          })
        }
        effectUrl = EFFECTS[key].url
        meta = { id: key, ...EFFECTS[key] }
      }

      if (!effectUrl) {
        return res.json({
          status: false,
          message: '❀ Falta ?effect= o ?url='
        })
      }

      const texts = text2 ? [text, text2] : [text]
      const cacheKey = `custom::${effectUrl}::${texts.join('|')}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const result = await ephoto(effectUrl, texts)
      const saved = await saveImage(req, result.buffer)

      const data = {
        effect: meta ? meta.id : null,
        name: meta ? meta.name : 'Custom',
        category: meta ? meta.category : 'custom',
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
  })

}