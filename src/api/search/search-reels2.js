import axios from 'axios'
import * as cheerio from 'cheerio'
import { XMLParser } from 'fast-xml-parser'

const IG_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'

const cookieJar = new Map()
let cookiesInitialized = false

function parseCookies(setCookieHeader) {
  if (!setCookieHeader) return
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader]
  for (const line of list) {
    if (!line) continue
    const [pair] = line.split(';')
    const idx = pair.indexOf('=')
    if (idx === -1) continue
    const name = pair.slice(0, idx).trim()
    const value = pair.slice(idx + 1).trim()
    if (name) cookieJar.set(name, value)
  }
}

function cookieHeader() {
  return [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
}

async function ensureCookies() {
  if (cookiesInitialized) return
  cookiesInitialized = true
  try {
    const res = await axios.get('https://www.instagram.com/', {
      headers: {
        'User-Agent': IG_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      timeout: 15000,
      validateStatus: () => true
    })
    parseCookies(res.headers['set-cookie'])
  } catch {}
}

const formatNumber = (num) => {
  if (!num && num !== 0) return undefined
  return Number(num).toLocaleString('en-US')
}

const toMB = (bytes) => {
  if (!bytes) return null
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

async function reelsSearch(query, num = 10) {
  const cx = 'e500c3a7a523b49df'
  const ins = axios.create({
    headers: {
      'user-agent': 'Mozilla/5.0 (Linux; Android 16; SM-F966B Build) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
      'x-client-data': 'CJDjygE='
    },
    timeout: 30000
  })

  const { data: init } = await ins.get('https://cse.google.com/cse.js', { params: { cx } })
  const cfg_ = init.match(/}\)\(({[\s\S]*?})\);/)
  if (!cfg_ || !cfg_[1]) throw new Error('No se pudo obtener la configuración')
  const cfg = JSON.parse(cfg_[1])

  const params = {
    rsz: 'filtered_cse', num, hl: 'es', source: 'gcsc',
    cselibv: cfg.cselibVersion, cx, q: query, safe: 'off',
    cse_tok: cfg.cse_token, lr: '', cr: '', gl: 'pe', filter: 0,
    sort: '', as_oq: '', as_sitesearch: '', exp: 'cc,apo', oq: '',
    callback: 'google.search.cse.api11171',
    rurl: Buffer.from('aHR0cHM6Ly9yZWVsc2ZpbmRlci5zYXRpc2h5YWRhdi5jb20v', 'base64').toString()
  }

  const { data: raw } = await ins.get('https://cse.google.com/cse/element/v1', { params })
  const jsonString = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)
  const jsonData = JSON.parse(jsonString)

  return (jsonData.results || []).map((item) => ({
    title: item.richSnippet?.metatags?.ogTitle || '',
    description: item.richSnippet?.metatags?.ogDescription || '',
    url: item.url || '',
    image: item.richSnippet?.metatags?.ogImage || ''
  }))
}

function findMainItem(scriptJson) {
  const paths = [
    j => j.require?.[0]?.[3]?.[0]?.__bbox?.require?.[0]?.[3]?.[1]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0],
    j => j.require?.[0]?.[3]?.[0]?.__bbox?.require?.[0]?.[3]?.[0]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0],
    j => j.require?.[0]?.[3]?.[1]?.__bbox?.require?.[0]?.[3]?.[0]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0],
    j => j.require?.[0]?.[3]?.[1]?.__bbox?.require?.[0]?.[3]?.[1]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0],
  ]
  for (const fn of paths) {
    try {
      const item = fn(scriptJson)
      if (item) return item
    } catch {}
  }
  return null
}

function buildMetadata(item) {
  const metadata = {}
  if (item.id) metadata.id = item.id
  if (item.code || item.shortcode) metadata.code = item.code || item.shortcode
  const caption = item.caption?.text || item.edge_media_to_caption?.edges?.[0]?.node?.text
  if (caption) metadata.caption = caption
  if (item.taken_at) metadata.created_at = new Date(item.taken_at * 1000).toLocaleString()
  const likes = item.like_count ?? item.edge_liked_by?.count
  if (likes != null) metadata.likes = formatNumber(likes)
  const comments = item.comment_count ?? item.edge_media_to_comment?.count
  if (comments != null) metadata.comments = formatNumber(comments)
  const views = item.play_count ?? item.video_view_count ?? item.view_count
  if (views) metadata.views = formatNumber(views)
  const shares = item.reshare_count ?? item.share_count
  if (shares) metadata.shares = formatNumber(shares)
  const duration = item.video_duration ??
    (item.clips_metadata?.original_sound_info?.duration_in_ms
      ? item.clips_metadata.original_sound_info.duration_in_ms / 1000 : null)
  if (duration) metadata.duration = duration
  return metadata
}

function buildAuthor(item) {
  const user = item.user || item.owner || {}
  const author = {}
  if (user.pk || user.id) author.id = user.pk || user.id
  if (user.username) author.username = user.username
  author.fullName = user.full_name || user.username || null
  const pic = user.hd_profile_pic_url_info?.url || user.profile_pic_url
  if (pic) author.profilePic = pic
  if (user.is_verified !== undefined) author.verified = user.is_verified
  return author
}

async function parseDashManifest(item) {
  try {
    const parser = new XMLParser({ ignoreAttributes: false })
    const manifest = parser.parse(item.video_dash_manifest)
    const sets = manifest.MPD?.Period?.AdaptationSet || []
    const arr = Array.isArray(sets) ? sets : [sets]
    const videos = []
    const audios = []

    arr.forEach((set) => {
      const reps = Array.isArray(set.Representation) ? set.Representation : [set.Representation]
      reps.forEach((rep) => {
        if (!rep) return
        const base = { url: rep.BaseURL, bandwidth: parseInt(rep['@_bandwidth']) || 0 }
        if (set['@_contentType'] === 'video') {
          videos.push({
            ...base,
            resolution: `${rep['@_width']}x${rep['@_height']}`,
            quality: rep['@_FBQualityLabel'] || '',
            size: base.bandwidth ? ((base.bandwidth / 8) / (1024 * 1024)).toFixed(2) + ' MB' : null
          })
        }
        if (set['@_contentType'] === 'audio') {
          audios.push({
            ...base,
            size: base.bandwidth ? ((base.bandwidth / 8) / (1024 * 1024)).toFixed(2) + ' MB' : null
          })
        }
      })
    })

    const video = videos.find((v) => v.quality.includes('720')) ||
      videos.sort((a, b) => b.bandwidth - a.bandwidth)[0] || null
    if (video) video.hasAudio = false
    const audio = audios.sort((a, b) => b.bandwidth - a.bandwidth)[0] || null
    return { video, audio }
  } catch {
    return { video: null, audio: null }
  }
}

async function buildMediaResult(item) {
  let video = null
  let audio = null

  if (item.video_versions?.length) {
    const best = [...item.video_versions].sort((a, b) => (b.width || 0) - (a.width || 0))[0]
    if (best?.url) {
      video = {
        url: best.url,
        resolution: best.width && best.height ? `${best.width}x${best.height}` : null,
        hasAudio: true,
        size: toMB(best.filesize)
      }
    }
  }

  if (!video && item.video_dash_manifest) {
    const dash = await parseDashManifest(item)
    video = dash.video
    audio = dash.audio
  }

  if (!video && !audio && item.video_url) {
    video = { url: item.video_url, resolution: null, hasAudio: true }
  }

  if (!video && item.image_versions2?.candidates) {
    return {
      type: 'image',
      images: item.image_versions2.candidates.map((x) => ({
        url: x.url,
        resolution: x.width && x.height ? `${x.width}x${x.height}` : null
      }))
    }
  }

  if (!video && item.display_resources?.length) {
    return {
      type: 'image',
      images: item.display_resources.map((r) => ({
        url: r.src,
        resolution: r.config_width && r.config_height ? `${r.config_width}x${r.config_height}` : null
      }))
    }
  }

  if (!video) return null

  return {
    type: 'video',
    media: {
      video,
      ...(audio && { audio }),
      ...(item.image_versions2?.candidates && {
        thumbnails: item.image_versions2.candidates.map((x) => ({ url: x.url }))
      })
    }
  }
}

async function igdlViaEmbed(shortcode) {
  const res = await axios.get(
    `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
    {
      headers: {
        'User-Agent': IG_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      timeout: 15000,
      validateStatus: () => true
    }
  )

  if (res.status !== 200) throw new Error(`Embed HTTP ${res.status}`)
  const html = String(res.data)

  const handleMatch = html.match(/s\.handle\(\s*(\{[\s\S]*?\})\s*\)\s*;/)
  if (handleMatch) {
    try {
      const outer = JSON.parse(handleMatch[1])
      const embedData = outer?.require?.[1]?.[3]?.[0]
      if (embedData?.contextJSON) {
        const parsed = JSON.parse(embedData.contextJSON)
        const item = parsed?.gql_data?.shortcode_media
        if (item) {
          const metadata = buildMetadata(item)
          const author = buildAuthor(item)
          const mediaResult = await buildMediaResult(item)
          if (mediaResult) {
            return { metadata, author, ...mediaResult }
          }
        }
      }
    } catch {}
  }

  throw new Error('Embed no contiene data parseable')
}

async function igdlViaMainPage(shortcode, kind) {
  await ensureCookies()
  const ck = cookieHeader()

  const paths = [
    `https://www.instagram.com/reel/${shortcode}/`,
    `https://www.instagram.com/p/${shortcode}/`
  ]

  for (const u of paths) {
    try {
      const res = await axios.get(u, {
        headers: {
          'User-Agent': IG_UA,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          ...(ck ? { Cookie: ck } : {})
        },
        timeout: 15000,
        validateStatus: () => true
      })

      parseCookies(res.headers['set-cookie'])

      if (res.status !== 200) continue

      const html = String(res.data)
      const $ = cheerio.load(html)

      let scriptJson = null
      $('script[type="application/json"]').each((_, el) => {
        const content = $(el).html()
        if (content && content.includes('xdt_api__v1__media__shortcode__web_info')) {
          try { scriptJson = JSON.parse(content) } catch {}
        }
      })

      if (!scriptJson) continue

      const item = findMainItem(scriptJson)
      if (!item) continue

      const metadata = buildMetadata(item)
      const author = buildAuthor(item)
      const mediaResult = await buildMediaResult(item)
      if (mediaResult) {
        return { metadata, author, ...mediaResult }
      }
    } catch {}
  }

  throw new Error('Main page no devolvió data')
}

async function igdlDownload(url) {
  const m = String(url).match(/instagram\.com\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i)
  if (!m) throw new Error('URL no es de Instagram')

  const shortcode = m[2]
  const kind = m[1].toLowerCase() === 'reels' ? 'reel' : m[1].toLowerCase()

  const errors = []

  try {
    const result = await igdlViaEmbed(shortcode)
    if (result) return result
  } catch (e) {
    errors.push(`embed: ${e.message}`)
  }

  try {
    const result = await igdlViaMainPage(shortcode, kind)
    if (result) return result
  } catch (e) {
    errors.push(`main: ${e.message}`)
  }

  throw new Error('No se pudo obtener el reel. ' + errors.join(' | '))
}

export default function (app) {

  app.get('/search/reels/v2', async (req, res) => {
    try {
      const { q, num = 5 } = req.query
      if (!q) return res.status(400).json({ status: false, message: 'Falta el parámetro q' })

      const searchResults = await reelsSearch(q, Number(num))

      const downloads = await Promise.allSettled(
        searchResults.map((item) => igdlDownload(item.url))
      )

      const result = searchResults.map((searchItem, i) => {
        const dl = downloads[i]

        if (dl.status === 'rejected') {
          return {
            title: searchItem.title,
            description: searchItem.description,
            url: searchItem.url,
            thumbnail: searchItem.image,
            error: dl.reason?.message || 'Error al obtener datos del reel'
          }
        }

        const { type, metadata, author, media, images } = dl.value

        return {
          title: searchItem.title,
          description: searchItem.description,
          url: searchItem.url,
          thumbnail: searchItem.image,
          type,
          metadata,
          author,
          ...(type === 'video' && media ? { media } : {}),
          ...(type === 'image' && images ? { images } : {})
        }
      })

      return res.json({ status: true, total: result.length, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

}