import dns from 'node:dns'
import vm from 'node:vm'

dns.setDefaultResultOrder('ipv4first')

const CONFIG = {
  baseURL: 'https://snackvideo.com',
  origin: 'https://snackvideo.com',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  timeoutMs: 15000,
  retries: 2,
  pageSize: 20,
  maxPages: 200,
  defaultPostLimit: 7,
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchWithTimeout(url, options, context) {
  let lastError
  for (let attempt = 0; attempt <= CONFIG.retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(CONFIG.timeoutMs),
      })
      const text = await res.text()
      return { status: res.status, text }
    } catch (err) {
      lastError = err
      if (attempt < CONFIG.retries) await sleep(800 * (attempt + 1))
    }
  }
  throw lastError
}

async function getSessionConfig() {
  return {
    baseURL: CONFIG.baseURL,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/plain, */*',
      Origin: CONFIG.origin,
      'User-Agent': CONFIG.userAgent,
    },
  }
}

async function postJSON(session, path, body, referer) {
  const { status, text } = await fetchWithTimeout(
    session.baseURL + path,
    {
      method: 'POST',
      headers: { ...session.headers, Referer: referer },
      body: JSON.stringify(body),
    },
    path,
  )
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status, json, text }
}

function normalizeHandle(raw) {
  let value = String(raw).trim()
  const urlMatch = value.match(/snackvideo\.com\/@([^/?#]+)/i)
  if (urlMatch) value = urlMatch[1]
  return decodeURIComponent(value.replace(/^@+/, ''))
}

function mapProfile(userProfile) {
  const p = userProfile.profile || {}
  const c = userProfile.ownerCount || {}
  return {
    handle: p.kwai_id,
    userId: p.user_id,
    name: p.user_name,
    bio: p.user_text ?? p.userText ?? null,
    verified: p.verified,
    sex: p.user_sex,
    level: p.level,
    avatar: p.headurl,
    background: p.user_profile_bg_url,
    privacyUser: userProfile.userSettingOption?.privacy_user ?? null,
    followers: c.fan,
    following: c.follow,
    likesReceived: c.like,
    publicPosts: c.photo_public,
    albumsTotal: c.photo,
    followedByMe: userProfile.isFollowed,
    followsMe: userProfile.isFollowing,
  }
}

function mapPost(feed) {
  return {
    photoId: feed.photo_id_str,
    type: feed.type,
    caption: feed.caption,
    createdAt: feed.time,
    timestamp: feed.timestamp,
    views: feed.view_count,
    likes: feed.like_count,
    comments: feed.comment_count,
    shares: feed.forward_count,
    videoUrl: feed.main_mv_urls?.[0]?.url ?? null,
    coverUrl:
      feed.cover_thumbnail_urls?.[0]?.url ??
      feed.cover_first_frame_urls?.[0]?.url ??
      null,
    music: feed.music
      ? {
          name: feed.music.name,
          artist: feed.music.artist,
          url: feed.music.url,
        }
      : null,
  }
}

function mapAlbum(album) {
  return {
    albumId: album.albumIdStr,
    photos: album.count,
    views: album.viewCount,
    caption: album.firstPhotoCaption,
    cover: album.firstPhotoCover?.[0]?.url ?? null,
  }
}

async function getPageData(handle) {
  const { status, text } = await fetchWithTimeout(
    `${CONFIG.origin}/@${handle}`,
    {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': CONFIG.userAgent,
      },
    },
    `halaman /@${handle}`,
  )
  if (status !== 200) {
    throw new Error(`halaman profil falló al cargar (http ${status})`)
  }
  const scripts = [...text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .filter((code) => code.includes('window.__NUXT__='))
  if (!scripts.length) {
    throw new Error('data SSR no encontrada en la página de perfil')
  }
  const sandbox = { window: {} }
  try {
    vm.runInNewContext(scripts.join('\n'), sandbox, { timeout: 2000 })
  } catch {
    throw new Error('estructura de SnackVideo cambió: data SSR no se pudo leer')
  }
  const nuxt = sandbox.window.__NUXT__
  const page = nuxt?.data?.[0] ?? nuxt?.data?.['0']
  if (!page) {
    throw new Error('estructura de SnackVideo cambió: data SSR vacía')
  }
  return {
    userProfile: page.userProfile ?? null,
    feedsData: page.feedsData ?? {},
  }
}

async function getProfile(session, handle) {
  const referer = `${CONFIG.origin}/@${handle}`
  const { status, json } = await postJSON(
    session,
    '/rest/o/w/pwa/profile',
    { userId: handle, mcc: '', deviceId: '', fromPhoto: false },
    referer,
  )
  if (status !== 200 || !json || json.result !== 1 || !json.userProfile) {
    const err = new Error(
      `perfil no encontrado o request rechazado (http ${status}, result ${json?.result ?? '?'})`,
    )
    err.code = status !== 200 ? status : json?.result ?? 0
    throw err
  }
  return mapProfile(json.userProfile)
}

async function getAllPosts(session, handle, limit) {
  const referer = `${CONFIG.origin}/@${handle}`
  const posts = []
  const albums = []
  let albumCount = null
  let cursor = ''
  const seen = new Set()

  try {
    for (let page = 1; page <= CONFIG.maxPages; page++) {
      const { status, json } = await postJSON(
        session,
        '/rest/o/w/pc/feed/profile',
        {
          userId: handle,
          fromPage: 'PC_PROFILE',
          beforePage: '',
          pcursor: cursor,
          count: CONFIG.pageSize,
        },
        referer,
      )
      if (status !== 200 || !json || json.result !== 1) {
        const err = new Error(
          `feed request falló (http ${status}, result ${json?.result ?? '?'})`,
        )
        err.code = status !== 200 ? status : json?.result ?? 0
        throw err
      }
      if (page === 1) {
        albums.push(...(json.albums || []))
        albumCount = json.albumCount ?? null
      }
      for (const feed of json.feeds || []) {
        if (seen.has(feed.photo_id_str)) continue
        seen.add(feed.photo_id_str)
        posts.push(mapPost(feed))
      }
      if (posts.length >= limit) break
      if (
        json.cursor === 'no_more' ||
        !json.cursor ||
        json.cursor === cursor ||
        !(json.feeds || []).length
      ) {
        break
      }
      cursor = json.cursor
    }
  } catch (err) {
    if (posts.length) throw err
  }

  if (!posts.length) {
    const { feedsData } = await getPageData(handle)
    for (const feed of feedsData.feeds || []) {
      if (seen.has(feed.photo_id_str)) continue
      seen.add(feed.photo_id_str)
      posts.push(mapPost(feed))
    }
    if (!albums.length) {
      albums.push(...(feedsData.albums || []))
      albumCount = feedsData.albumCount ?? albumCount
    }
  }

  return { posts, albums, albumCount }
}

async function stalk(session, rawInput, limit) {
  const handle = normalizeHandle(rawInput)
  if (!handle) throw new Error('input vacío')
  const profile = await getProfile(session, handle)
  const { posts, albums, albumCount } = await getAllPosts(session, handle, limit)
  posts.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
  const latestPosts = posts.slice(0, limit)
  return {
    input: rawInput,
    ...profile,
    albumCount,
    albums: albums.map(mapAlbum),
    postCount: latestPosts.length,
    posts: latestPosts,
  }
}

export default function (app) {
  app.get('/stalk/snackvideo', async (req, res) => {
    try {
      const { user, url, handle, limit = String(CONFIG.defaultPostLimit) } = req.query
      const input = user || url || handle

      if (!input) {
        return res.status(400).json({
          status: false,
          code: 400,
          message: 'Falta ?user=, ?url= o ?handle='
        })
      }

      const lim = Number(limit)
      if (!Number.isInteger(lim) || lim < 1) {
        return res.status(400).json({
          status: false,
          code: 400,
          message: '--limit debe ser un entero positivo'
        })
      }

      const session = await getSessionConfig()
      const result = await stalk(session, input, lim)

      return res.json({
        status: true,
        code: 200,
        result
      })

    } catch (err) {
      const code = err.code || 500
      const status = code >= 400 && code < 600 ? code : 500
      return res.status(status).json({
        status: false,
        code: err.code ?? 0,
        message: err.message,
        result: null
      })
    }
  })
}