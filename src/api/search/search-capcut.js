const crypto = require('node:crypto')

module.exports = function (app) {
  const CAPCUT_WEB = 'https://www.capcut.com'
  const FEED_API = 'https://feed-api.capcutapi.com'
  const AID = '348188'
  const APPVR = '20.7.0'
  const SDK_VERSION_APP = '197.0.0'
  const XOR_KEY = 0x05
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  const TIMEOUT_MS = 20000

  function xor5hex(input) {
    return Buffer.from([...Buffer.from(String(input), 'utf8')].map(b => b ^ XOR_KEY)).toString('hex')
  }

  function webSign(pathname, { ts = Math.floor(Date.now() / 1000), pf = '7', tdid = 'web' } = {}) {
    return crypto
      .createHash('md5')
      .update(`9e2c|${pathname.slice(-7)}|${pf === '7' ? 7 : 0}|${APPVR}|${ts}|${tdid}|11ac`)
      .digest('hex')
  }

  function apiHeaders(pathname, { pf = '0', session = null } = {}) {
    const ts = Math.floor(Date.now() / 1000)
    const headers = {
      'content-type': 'application/json',
      loc: 'sg',
      'app-sdk-version': pf === '7' ? '180.0.0' : SDK_VERSION_APP,
      lan: 'en',
      pf,
      appvr: APPVR,
      tdid: 'web',
      'sign-ver': '1',
      sign: webSign(pathname, { ts, pf }),
      'device-time': String(ts),
      origin: CAPCUT_WEB,
      referer: `${CAPCUT_WEB}/`,
      'user-agent': UA
    }
    if (session) headers.cookie = session.startsWith('sessionid=') ? session : `sessionid=${session}`
    return headers
  }

  async function request(url, { method = 'GET', headers = {}, body, retries = 2 } = {}) {
    let lastError
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      try {
        const response = await fetch(url, { method, headers, body, signal: controller.signal })
        const text = await response.text()
        let payload
        try {
          payload = text ? JSON.parse(text) : null
        } catch {
          throw new Error(`Respuesta no JSON (HTTP ${response.status})`)
        }
        if (!response.ok && !payload?.ret) {
          throw new Error(payload?.message || payload?.data?.description || `HTTP ${response.status}`)
        }
        return { payload, response }
      } catch (err) {
        lastError = err
        if (attempt === retries) break
        await new Promise(r => setTimeout(r, 400 * (attempt + 1)))
      } finally {
        clearTimeout(timer)
      }
    }
    throw new Error(lastError?.message || 'Request failed')
  }

  function assertSuccess(payload) {
    if (!payload || typeof payload !== 'object') throw new Error('Respuesta vacía')
    if (payload.message && payload.message !== 'success') throw new Error(payload.message)
    if (payload.ret !== undefined && payload.ret !== 0 && payload.ret !== '0') {
      throw new Error(payload.errmsg || `ret ${payload.ret}`)
    }
    return payload
  }

  function normalizeTemplate(raw) {
    if (!raw || typeof raw !== 'object') return null
    return {
      id: String(raw.web_id ?? raw.template_id ?? raw.id ?? ''),
      title: raw.title ?? raw.template_name ?? '',
      shortTitle: raw.short_title ?? '',
      author: raw.author ? {
        uid: String(raw.author.uid ?? raw.author.web_uid ?? ''),
        name: raw.author.nickname ?? raw.author.name ?? raw.author.unique_id ?? '',
        avatar: raw.author.avatar ?? raw.author.avatar_url ?? ''
      } : null,
      cover: raw.cover_url ?? raw.cover ?? '',
      video: raw.video_url ?? raw.videoUrl ?? '',
      templateUrl: raw.template_url ?? raw.templateURL ?? '',
      draftUrl: raw.draft_url ?? raw.draftUrl ?? raw.draft_package_url ?? '',
      duration: raw.duration ?? null,
      usageAmount: raw.usage_amount ?? raw.useCount ?? 0,
      playAmount: raw.play_amount ?? 0,
      likeCount: raw.like_count ?? raw.likeCount ?? 0,
      shareCount: raw.share_count ?? 0,
      createTime: raw.create_time ?? null,
      ratio: raw.video_ratio ?? null,
      width: raw.cover_width ?? null,
      height: raw.cover_height ?? null
    }
  }

  async function searchTemplates(keyword, { count = 20, cursor = 0, session = null } = {}) {
    if (!keyword || typeof keyword !== 'string') {
      throw new Error('Falta el parámetro ?q=')
    }

    const path = '/lv/v1/search/templates'
    const { payload } = await request(`${FEED_API}${path}`, {
      method: 'POST',
      headers: apiHeaders(path, { pf: '0', session }),
      body: JSON.stringify({ keyword, count, cursor, sdk_version: SDK_VERSION_APP })
    })

    assertSuccess(payload)

    const list = payload.data?.template_list ?? []
    return {
      items: list.map(normalizeTemplate).filter(Boolean),
      nextCursor: payload.data?.next_cursor ?? null,
      hasMore: Boolean(payload.data?.has_more),
      searchId: payload.data?.search_id ?? null
    }
  }

  // 🔎 /search/capcut?q=anime&count=20&cursor=0
  app.get('/search/capcut', async (req, res) => {
    try {
      const { q, count = 20, cursor = 0, session } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?q='
        })
      }

      const countNum = Math.min(Math.max(Number(count) || 20, 1), 50)
      const cursorNum = Math.max(Number(cursor) || 0, 0)

      const data = await searchTemplates(String(q), {
        count: countNum,
        cursor: cursorNum,
        session: session || null
      })

      return res.json({
        status: true,
        data: {
          query: q,
          count: data.items.length,
          hasMore: data.hasMore,
          nextCursor: data.nextCursor,
          searchId: data.searchId,
          results: data.items
        }
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo buscar en CapCut'
      })
    }
  })
}