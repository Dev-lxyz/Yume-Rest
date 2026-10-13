/*
 * Ephoto360 Text Effect Generator
 * Base  : https://en.ephoto360.com
 * Route : GET /tools/ephoto
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  // ─── Lista de efectos populares (URLs de ephoto360) ───
  const EFFECTS = {
    // ─── Anime / Manga ───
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
    // ─── K-Pop ───
    blackpink: {
      name: 'BLACKPINK Style Logo',
      url: 'https://en.ephoto360.com/online-blackpink-style-logo-maker-effect-711.html',
      inputs: 1,
      category: 'kpop'
    },
    // ─── Efectos de vidrio / niebla ───
    foggy: {
      name: 'Handwritten Text on Foggy Glass',
      url: 'https://en.ephoto360.com/handwritten-text-on-foggy-glass-online-680.html',
      inputs: 1,
      category: 'glass'
    },
    // ─── Neón / Brillos ───
    neon: {
      name: 'Neon Light Text Effect',
      url: 'https://en.ephoto360.com/neon-light-text-effect-online-883.html',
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
    // ─── Naturaleza / Acuarela ───
    watercolor: {
      name: 'Watercolor Text Effect',
      url: 'https://en.ephoto360.com/watercolor-text-effect-online-727.html',
      inputs: 1,
      category: 'nature'
    },
    // ─── Graffiti ───
    graffiti: {
      name: 'Graffiti Text Effect',
      url: 'https://en.ephoto360.com/graffiti-text-effect-online-664.html',
      inputs: 1,
      category: 'graffiti'
    },
    // ─── Glitter ───
    glitter: {
      name: 'Glitter Text Effect',
      url: 'https://en.ephoto360.com/glitter-text-effect-online-670.html',
      inputs: 1,
      category: 'glitter'
    },
    // ─── Deadpool ───
    deadpool: {
      name: 'Deadpool Logo Style',
      url: 'https://en.ephoto360.com/create-deadpool-logo-style-text-effect-online-892.html',
      inputs: 1,
      category: 'marvel'
    },
    // ─── Cage Letters ───
    cage: {
      name: 'Cage Letters Effect',
      url: 'https://en.ephoto360.com/photo-effects-cage-letters-217.html',
      inputs: 1,
      category: '3d'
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

  // ═══════════════════════════════════════════
  //  Función principal de Ephoto360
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
          throw new Error('Form token / build server tidak ditemukan pada halaman website Ephoto360')
        }

        const formParams = new URLSearchParams()
        for (const t of textArr) {
          formParams.append('text[]', t)
        }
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
        if (!formValueRaw) {
          throw new Error('Respon POST form_value_input tidak valid dari Ephoto360')
        }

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
          throw new Error('API Ephoto360 tidak mengembalikan path gambar yang valid')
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
          throw new Error('Buffer gambar dari Ephoto360 kosong atau bermasalah')
        }

        return {
          url: fullImgUrl,
          buffer
        }
      } catch (err) {
        lastError = err
        if (attempt < maxRetries) {
          await new Promise(r => setTimeout(r, 1000 * attempt))
        }
      }
    }

    throw new Error(`Gagal memproses Ephoto360 (${lastError?.message || 'Network / Scraper error'})`)
  }

  // ============================
  //  GET /tools/ephoto
  // ============================
  app.get('/tools/ephoto', async (req, res) => {
    try {
      const { effect, text, text2, url, list } = req.query

      // ─── Listar efectos disponibles ───
      if (list === '1' || (!effect && !url)) {
        const grouped = {}
        for (const [key, val] of Object.entries(EFFECTS)) {
          if (!grouped[val.category]) grouped[val.category] = []
          grouped[val.category].push({
            id: key,
            name: val.name,
            inputs: val.inputs,
            url: val.url
          })
        }

        return res.json({
          status: true,
          total: Object.keys(EFFECTS).length,
          effects: EFFECTS,
          categories: grouped
        })
      }

      // ─── Validar texto ───
      if (!text) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?text= (texto para el efecto)'
        })
      }

      // ─── Resolver URL del efecto ───
      let effectUrl = url
      let effectMeta = null

      if (effect) {
        const key = String(effect).toLowerCase().trim()
        if (!EFFECTS[key]) {
          return res.json({
            status: false,
            message: `❀ Efecto "${effect}" no encontrado. Usa ?list=1 para ver los disponibles.`,
            available: Object.keys(EFFECTS)
          })
        }
        effectUrl = EFFECTS[key].url
        effectMeta = { id: key, ...EFFECTS[key] }
      }

      if (!effectUrl) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?effect= o ?url='
        })
      }

      // ─── Armar array de textos ───
      const texts = text2 ? [text, text2] : [text]

      // ─── Cache ───
      const cacheKey = `${effectUrl}::${texts.join('|')}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      const started = Date.now()
      const result = await ephoto(effectUrl, texts)

      const data = {
        effect: effectMeta ? effectMeta.name : null,
        effect_id: effectMeta ? effectMeta.id : null,
        effect_url: effectUrl,
        text: texts,
        image_url: result.url,
        size: result.buffer.length,
        size_kb: +(result.buffer.length / 1024).toFixed(2),
        base64: result.buffer.toString('base64'),
        mime: 'image/png'
      }

      setCache(cacheKey, data)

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