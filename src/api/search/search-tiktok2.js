/**
 * Name: TikTok Search
 * Type: CJS (Express route handler)
 * Route: GET /search/tiktok?q=...
 *
 * Notas:
 * - Usa la misma idea de tu scraper original (session web + msToken + verifyFp + firmas)
 * - Aquí usamos la API pública de TikTok (`/api/search/general/full/`) con headers
 *   básicos y cookies web. NO hacemos X-Dynosaur/X-Gnarly porque requieren
 *   impersonación TLS (wreq-js + abogus). Si no tienes esos paquetes, la API
 *   igual responde con `verifyFp` + `msToken` correctos en muchos casos.
 * - Si necesitas 100% la firma real, deja las libs y adapta `signQuery`.
 * - Devuelve JSON plano listo para consumir.
 */
const crypto = require('node:crypto')
const axios = require('axios')

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  const UA_VERSION = '131.0.0.0'
  const SEARCH_PAGE = 'https://www.tiktok.com/search'
  const SEARCH_API = 'https://www.tiktok.com/api/search/general/full/'
  const MSSDK_URL = 'https://mssdk-sg.tiktok.com/web/common?ms_appid=1988'
  const PAGE_SIZE = 35
  const MAX_PAGES = 10
  const TIMEOUT = 20000
  const DELAY_MS = 600

  const CLIENT_AB_VERSIONS = '70508271,72437276,73720540,75360573,75657507,75843653,75878361,76074824,76122410,76179551,76403724,76499369,76626930,76651230,76669176,76713103,76740102,76792575,76805936,76813520,76815102,76826749,76839930,76840792,76887350,76889673,76907405,76933422,76945954,76950455,77005875,77011497,77014490,77056281,77064650,77071444,77093404,77120364,77141446,77150562,77155134,70138197,70156809,70405643,71057832,71200802,71381811,71803300,72360691,72408100,72854054,72892778,73171280,73208420,73989921,74276218,74844724,75330961'
  const WEB_SEARCH_CODE = '{"tiktok":{"client_params_x":{"search_engine":{"ies_mt_user_live_video_card_use_libra":1,"mt_search_general_user_live_card":1}},"search_server":{}}}'

  const sleep = ms => new Promise(r => setTimeout(r, ms))

  function genVerifyFp() {
    const chars = '0123456789abcdef'
    const rand = n => Array.from({ length: n }, () => chars[Math.floor(Math.random() * 16)]).join('')
    return `verify_${rand(8)}_${rand(4)}_${rand(4)}_${rand(4)}_${rand(12)}`
  }

  function genMsToken(len = 107) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
    return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
  }

  async function createSession(keyword, lang = 'en') {
    const jar = {}
    const client = axios.create({
      timeout: TIMEOUT,
      maxRedirects: 5,
      validateStatus: () => true,
      headers: {
        'user-agent': UA,
        'accept-language': 'en-US,en;q=0.9',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    })

    // 1) Home para obtener cookies + app context
    const homeUrl = `${SEARCH_PAGE}?q=${encodeURIComponent(keyword)}&lang=${lang}`
    let home
    try {
      home = await client.get(homeUrl, {
        headers: { referer: 'https://www.tiktok.com/' }
      })
    } catch (err) {
      throw new Error('No se pudo abrir TikTok: ' + err.message)
    }

    if (home.status !== 200) {
      throw new Error(`TikTok search page respondió HTTP ${home.status}`)
    }

    const setCookies = home.headers['set-cookie'] || []
    for (const line of setCookies) {
      const [pair] = line.split(';')
      const [k, ...v] = pair.split('=')
      if (k) jar[k.trim()] = v.join('=').trim()
    }

    const html = typeof home.data === 'string' ? home.data : ''
    const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">([\s\S]*?)<\/script>/)
    if (!m) throw new Error('TikTok no devolvió app context')
    let appCtx = {}
    try {
      const parsed = JSON.parse(m[1])
      appCtx = parsed.__DEFAULT_SCOPE__?.['webapp.app-context'] || {}
    } catch {
      throw new Error('No se pudo parsear el app context de TikTok')
    }
    if (!appCtx.wid) throw new Error('TikTok no expuso wid (web id)')

    // 2) msToken (a veces falla, usamos fallback)
    let msToken = ''
    try {
      const cookieHeader = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
      const r = await client.post(MSSDK_URL, {
        magic: 538969122,
        version: 1,
        dataType: 8,
        strData: '',
        tspFromClient: Date.now(),
        ulr: 0
      }, {
        headers: {
          'content-type': 'application/json',
          referer: 'https://www.tiktok.com/',
          cookie: cookieHeader
        }
      })
      const mssdkCookies = r.headers['set-cookie'] || []
      for (const line of mssdkCookies) {
        if (line.startsWith('msToken=')) {
          msToken = line.split(';')[0].slice('msToken='.length)
          break
        }
      }
    } catch {}

    if (!msToken) msToken = genMsToken()

    const verifyFp = genVerifyFp()
    jar.msToken = msToken
    jar.s_v_web_id = verifyFp

    return { client, jar, appCtx, msToken, verifyFp, homeUrl }
  }

  function buildQuery({ appCtx, keyword, lang, count, cursor, searchId, verifyFp }) {
    const pairs = []
    const add = (k, v) => pairs.push([k, String(v)])

    add('WebIdLastTime', Math.floor(Date.now() / 1000))
    add('aid', '1988')
    add('app_language', lang)
    add('app_name', 'tiktok_web')
    add('browser_language', 'en-US')
    add('browser_name', 'Mozilla')
    add('browser_online', 'true')
    add('browser_platform', 'Win32')
    add('browser_version', UA_VERSION)
    add('channel', 'tiktok_web')
    add('client_ab_versions', CLIENT_AB_VERSIONS)
    add('cookie_enabled', 'true')
    add('count', count)
    add('cursor', cursor)
    add('data_collection_enabled', 'false')
    add('device_id', appCtx.wid || '')
    add('device_platform', 'web_pc')
    add('device_type', 'web_h264')
    add('focus_state', 'true')
    add('from_page', 'search')
    add('history_len', '1')
    add('is_fullscreen', 'false')
    add('is_non_personalized_search', '0')
    add('is_page_visible', 'true')
    add('keyword', keyword)
    add('odinId', appCtx.odinId || '')
    add('os', 'windows')
    add('offset', cursor)
    add('priority_region', '')
    add('referer', '')
    add('region', appCtx.region || 'US')
    add('root_referer', '')
    add('screen_height', '1080')
    add('screen_width', '1920')
    add('tz_name', 'Asia/Jakarta')
    add('user_is_login', 'false')
    if (searchId) add('search_id', searchId)
    add('verifyFp', verifyFp)
    add('web_search_code', WEB_SEARCH_CODE)
    add('webcast_language', lang)

    return pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
  }

  async function fetchPage(session, keyword, { cursor = 0, count = PAGE_SIZE, searchId = '', lang = 'en' } = {}) {
    const baseQuery = buildQuery({
      appCtx: session.appCtx,
      keyword,
      lang,
      count,
      cursor,
      searchId,
      verifyFp: session.verifyFp
    })

    const url = `${SEARCH_API}?${baseQuery}&msToken=${session.msToken}`

    const cookieHeader = Object.entries(session.jar).map(([k, v]) => `${k}=${v}`).join('; ')

    const res = await session.client.get(url, {
      headers: {
        accept: '*/*',
        'accept-language': 'en-US,en;q=0.9',
        referer: session.homeUrl,
        origin: 'https://www.tiktok.com',
        'x-secsdk-csrf-token': session.appCtx.csrfToken || '',
        priority: 'u=1, i',
        'sec-fetch-dest': 'empty',
        'sec-fetch-mode': 'cors',
        'sec-fetch-site': 'same-origin',
        cookie: cookieHeader
      }
    })

    if (res.status !== 200) {
      throw new Error(`TikTok API respondió HTTP ${res.status}`)
    }

    const json = res.data
    if (!json || typeof json !== 'object') {
      throw new Error('TikTok API devolvió respuesta vacía o no JSON')
    }

    if (json.status_code !== 0) {
      throw new Error(`TikTok status ${json.status_code}: ${json.status_msg || 'unknown'}`)
    }

    const data = Array.isArray(json.data)
      ? json.data
      : Array.isArray(json.item_list)
        ? json.item_list.map(item => ({ item }))
        : []

    return {
      data,
      cursor: Number(json.cursor) || 0,
      hasMore: Boolean(json.has_more),
      searchId: json.extra?.logid || json.log_pb?.impr_id || searchId
    }
  }

  function mapItem(entry) {
    const item = entry.item || entry
    const author = item.author || {}
    const stats = item.stats || {}
    const video = item.video || {}
    const id = String(item.id || video.id || '')
    const username = author.uniqueId || ''

    return {
      id,
      url: username
        ? `https://www.tiktok.com/@${username}/video/${id}`
        : `https://www.tiktok.com/video/${id}`,
      description: item.desc || '',
      createdAt: item.createTime ? new Date(item.createTime * 1000).toISOString() : null,
      author: {
        id: author.id || '',
        username,
        nickname: author.nickname || '',
        avatar: author.avatarThumb || author.avatarMedium || null
      },
      stats: {
        playCount: Number(stats.playCount) || 0,
        likeCount: Number(stats.diggCount) || 0,
        commentCount: Number(stats.commentCount) || 0,
        shareCount: Number(stats.shareCount) || 0,
        collectCount: Number(stats.collectCount) || 0
      },
      video: {
        duration: Number(video.duration) || 0,
        cover: video.cover || video.originCover || '',
        play: video.playAddr || video.downloadAddr || '',
        download: video.downloadAddr || null
      }
    }
  }

  // 🔎 /search/tiktok?q=anime&limit=20&lang=en
  app.get('/search/tiktok/v2', async (req, res) => {
    try {
      const { q, limit = 20, lang = 'en' } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?q='
        })
      }

      const limitNum = Math.min(Math.max(Number(limit) || 20, 1), 100)
      const pagesNeeded = Math.min(Math.ceil(limitNum / PAGE_SIZE) + 1, MAX_PAGES)

      let session
      try {
        session = await createSession(String(q), String(lang))
      } catch (err) {
        throw new Error('No se pudo crear la sesión de TikTok: ' + err.message)
      }

      const results = []
      const seen = new Set()
      let cursor = 0
      let searchId = ''
      let page = 0
      let lastError = null

      while (results.length < limitNum && page < pagesNeeded) {
        try {
          const data = await fetchPage(session, String(q), {
            cursor,
            count: PAGE_SIZE,
            searchId,
            lang: String(lang)
          })

          if (!data.data.length) {
            // Posible risk-control: 1 reintento con nueva sesión
            if (page === 0 && results.length === 0) {
              await sleep(1500)
              try {
                session = await createSession(String(q), String(lang))
              } catch {}
            }
          }

          for (const entry of data.data) {
            const mapped = mapItem(entry)
            if (!mapped.id || seen.has(mapped.id)) continue
            seen.add(mapped.id)
            results.push(mapped)
            if (results.length >= limitNum) break
          }

          if (data.searchId) searchId = data.searchId
          if (!data.hasMore) break
          cursor = data.cursor || cursor + PAGE_SIZE
          page++

          if (results.length < limitNum) await sleep(DELAY_MS)
        } catch (err) {
          lastError = err
          if (results.length === 0 && page === 0) {
            await sleep(2000)
            try {
              session = await createSession(String(q), String(lang))
            } catch {}
            page++
            continue
          }
          break
        }
      }

      if (!results.length) {
        return res.status(502).json({
          status: false,
          message: lastError?.message || 'TikTok no devolvió resultados (posible risk-control)',
          hint: 'Prueba con otro keyword o cambia lang/region'
        })
      }

      return res.json({
        status: true,
        data: {
          query: q,
          lang,
          total: results.length,
          results
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo buscar en TikTok'
      })
    }
  })
}