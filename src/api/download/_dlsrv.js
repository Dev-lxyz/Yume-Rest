const { existsSync, readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { pipeline } = require('stream/promises')
const { Readable } = require('node:stream')
const { setTimeout: sleep } = require('node:timers/promises')

// ─────────────────────────────────────────────────────────────
// CONSTANTES / USER-AGENTS
// ─────────────────────────────────────────────────────────────
const UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const UA_IOS     = 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)'
const UA_VR      = 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip'
const UA         = UA_DESKTOP
const BROWSERS   = { UA_DESKTOP, UA_IOS, UA_VR }

// ─────────────────────────────────────────────────────────────
// ERRORES
// ─────────────────────────────────────────────────────────────
class HttpError extends Error {
  constructor(message, status = 502, details = null) {
    super(message); this.name = 'HttpError'; this.status = status; this.details = details
  }
}
class UpstreamError extends Error {
  constructor(message, details = null) {
    super(message); this.name = 'UpstreamError'; this.status = 502; this.details = details
  }
}

// ─────────────────────────────────────────────────────────────
// HTTP UTILS (retry + timeout + error detallado)
// ─────────────────────────────────────────────────────────────
const DEFAULT_TIMEOUT = 20000

async function httpFetch(url, options = {}) {
  const {
    method = 'GET', headers = {}, body = null, timeout = DEFAULT_TIMEOUT,
    retries = 0, retryDelay = 800,
    retryOn = (status) => status >= 500 || status === 429 || status === 403,
    redirect = 'follow', tag = 'fetch'
  } = options

  let lastError = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)
    try {
      const res = await fetch(url, { method, headers, body, redirect, signal: controller.signal })
      clearTimeout(timer)
      const ok = res.status >= 200 && res.status < 300
      if (!ok && attempt < retries && retryOn(res.status)) {
        lastError = new HttpError(`${tag}: HTTP ${res.status}`, 502)
        await sleep(retryDelay * (attempt + 1))
        continue
      }
      return res
    } catch (err) {
      clearTimeout(timer)
      lastError = err
      const aborted = err.name === 'AbortError'
      if (attempt < retries) { await sleep(retryDelay * (attempt + 1)); continue }
      if (aborted) throw new UpstreamError(`${tag}: timeout después de ${timeout}ms`)
      throw new UpstreamError(`${tag}: ${err.message}`)
    }
  }
  throw lastError || new UpstreamError(`${tag}: falló`)
}

async function httpJson(url, options = {}) {
  const res = await httpFetch(url, options)
  const contentType = res.headers.get('content-type') || ''
  if (!res.ok) {
    let snippet = ''
    try { snippet = (await res.text()).slice(0, 300) } catch {}
    throw new HttpError(`${options.tag || 'request'}: HTTP ${res.status}`, 502, snippet)
  }
  if (!contentType.includes('json')) {
    const text = await res.text()
    try { return JSON.parse(text) } catch {
      throw new UpstreamError(`${options.tag || 'request'}: respuesta no-JSON (${contentType.slice(0, 60)})`)
    }
  }
  return res.json()
}

async function httpText(url, options = {}) {
  const res = await httpFetch(url, options)
  if (!res.ok) throw new HttpError(`${options.tag || 'request'}: HTTP ${res.status}`, 502)
  return res.text()
}

// ─────────────────────────────────────────────────────────────
// PARSERS
// ─────────────────────────────────────────────────────────────
function parseCount(raw) {
  if (raw == null) return null
  const text = String(raw).replace(/,(?=\d{3}\b)/g, '').trim()
  const match = text.match(/^([\d.]+)\s*(K|M|B|JT|RB|T)?/i)
  if (!match) return null
  let value = parseFloat(match[1].replace(/,(?=\d)/, '.'))
  if (!Number.isFinite(value)) return null
  const suffix = (match[2] || '').toLowerCase()
  if (suffix === 'k' || suffix === 'rb') value *= 1e3
  else if (suffix === 'm' || suffix === 'jt') value *= 1e6
  else if (suffix === 'b') value *= 1e9
  else if (suffix === 't') value *= 1e12
  return Math.round(value)
}

function formatDuration(seconds) {
  const total = Number(seconds)
  if (!total || Number.isNaN(total)) return null
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = Math.floor(total % 60)
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${minutes}:${String(secs).padStart(2, '0')}`
}

function extractVideoId(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return null
  if (raw.startsWith('MPREb_') || raw.startsWith('UC') || raw.startsWith('VL') ||
      raw.startsWith('PL') || raw.startsWith('RD') || raw.startsWith('OLAK')) return null
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/,
    /music\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/,
    /youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})/
  ]
  for (const p of patterns) { const m = raw.match(p); if (m) return m[1] }
  return null
}

function toNodeStream(webStream) {
  if (Readable.fromWeb) return Readable.fromWeb(webStream)
  const reader = webStream.getReader()
  return new Readable({
    async read() {
      try {
        const { done, value } = await reader.read()
        if (done) this.push(null)
        else this.push(Buffer.from(value))
      } catch (err) { this.destroy(err) }
    }
  })
}

// ─────────────────────────────────────────────────────────────
// MODULE
// ─────────────────────────────────────────────────────────────
module.exports = function (app) {

  const BASE_URL = 'https://music.youtube.com'
  const COOKIE_PATH = path.join(__dirname, 'ytmusic.txt')

  const FILTER_PARAMS = {
    songs: 'EgWKAQIIAWoSEAUQAxAJEAoQERAQEAQQDhAV',
    videos: 'EgWKAQIQAWoSEAUQAxAJEAoQERAQEAQQDhAV',
    albums: 'EgWKAQIYAWoSEAUQAxAJEAoQERAQEAQQDhAV',
    artists: 'EgWKAQIgAWoSEAUQAxAJEAoQERAQEAQQDhAV',
    playlists: 'EgeKAQQoADgBahIQBRADEAkQChAREBAQBBAOEBU%3D',
    community_playlists: 'EgeKAQQoAEABahIQBRADEAkQChAREBAQBBAOEBU%3D'
  }

  let cachedContext = null
  let lastContextTime = 0

  // ── Error helper ──
  function errorResponse(res, error, tag) {
    const status = error?.status && error.status >= 400 ? error.status : 502
    const payload = {
      status: false,
      message: error?.message || 'Unknown error',
      ...(error?.name ? { error: error.name } : {}),
      ...(tag ? { endpoint: tag } : {}),
      ...(error?.details ? { details: error.details } : {})
    }
    if (!res.headersSent) res.status(status).json(payload)
    else if (!res.writableEnded) { try { res.end() } catch {} }
  }

  // ─────────────────────────────────────────────────────────
  // COOKIES
  // ─────────────────────────────────────────────────────────
  function parseCookies(input = null) {
    if (input === false || input === '') return ''
    if (input && typeof input === 'string' && input.includes('=')) return input.trim()
    if (input && typeof input === 'string' && existsSync(input)) {
      try {
        return readFileSync(input, 'utf8')
          .split('\n').map(l => l.trim())
          .filter(l => l && (!l.startsWith('#') || l.startsWith('#HttpOnly_')))
          .map(l => {
            const clean = l.replace(/^#HttpOnly_/, '')
            const parts = clean.includes('\t') ? clean.split('\t') : clean.split(/\s+/)
            return parts.length >= 7 ? `${parts[5]}=${parts[6]}` : l
          }).join('; ')
      } catch { return '' }
    }
    const ytCookPath = path.join(__dirname, 'ytcook.txt')
    const target = existsSync(COOKIE_PATH) ? COOKIE_PATH
      : existsSync('ytmusic.txt') ? 'ytmusic.txt'
      : existsSync(ytCookPath) ? ytCookPath
      : existsSync('ytcook.txt') ? 'ytcook.txt' : ''
    if (!target) return ''
    try {
      return readFileSync(target, 'utf8')
        .split('\n').map(l => l.trim())
        .filter(l => l && (!l.startsWith('#') || l.startsWith('#HttpOnly_')))
        .map(l => {
          const clean = l.replace(/^#HttpOnly_/, '')
          const parts = clean.includes('\t') ? clean.split('\t') : clean.split(/\s+/)
          return parts.length >= 7 ? `${parts[5]}=${parts[6]}` : l
        }).join('; ')
    } catch { return '' }
  }

  // ─────────────────────────────────────────────────────────
  // CONTEXTO INNERTUBE (con retry)
  // ─────────────────────────────────────────────────────────
  async function getInnertubeConfig(customCookie = null) {
    const cookieHeader = parseCookies(customCookie)
    const now = Date.now()
    if (cachedContext && (now - lastContextTime < 1800000) && cachedContext.cookieHeader === cookieHeader) {
      return cachedContext
    }

    const [musicHtml, visitorData] = await Promise.all([
      httpFetch(BASE_URL, {
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'en-US,en;q=0.9',
          ...(cookieHeader ? { Cookie: cookieHeader } : {})
        },
        retries: 2,
        tag: 'ytmusic-init'
      }).then(r => r.text()),
      httpFetch('https://www.youtube.com/sw.js_data', {
        headers: cookieHeader ? { Cookie: cookieHeader } : {},
        retries: 1,
        tag: 'ytmusic-visitor'
      }).then(r => r.text())
        .then(t => JSON.parse(t.slice(5))[0][2][0][0][13])
        .catch(() => undefined)
    ])

    const apiKey = musicHtml.match(/"INNERTUBE_API_KEY":\s*"([^"]+)"/)?.[1]
    const clientVersion = musicHtml.match(/"INNERTUBE_CLIENT_VERSION":\s*"([^"]+)"/)?.[1] || '1.20261011.16.00'

    cachedContext = {
      apiKey, clientVersion, visitorData, cookieHeader,
      context: {
        client: {
          clientName: 'WEB_REMIX', clientVersion, hl: 'en', gl: 'US',
          ...(visitorData ? { visitorData } : {})
        }
      }
    }
    lastContextTime = now
    return cachedContext
  }

  function extractBrowseId(input) {
    if (!input) return null
    const str = String(input).trim()
    const channelMatch = str.match(/(?:channel\/|browse\/|artist\/)(UC[a-zA-Z0-9_-]+|FEmusic_[a-zA-Z0-9_-]+)/)
    if (channelMatch) return channelMatch[1]
    const playlistMatch = str.match(/[?&]list=([a-zA-Z0-9_-]+)/)
    if (playlistMatch) {
      const listId = playlistMatch[1]
      return listId.startsWith('VL') ? listId : `VL${listId}`
    }
    return str
  }

  // ─────────────────────────────────────────────────────────
  // API REQUEST (con retry)
  // ─────────────────────────────────────────────────────────
  async function apiRequest(endpoint, payload, options = {}) {
    const cookieOpt = options.cookie !== undefined ? options.cookie : options.cookies
    const cfg = await getInnertubeConfig(cookieOpt)
    const url = `${BASE_URL}/youtubei/v1/${endpoint}?key=${cfg.apiKey}`
    return httpJson(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': BASE_URL,
        'Referer': `${BASE_URL}/`,
        'User-Agent': UA,
        ...(cfg.cookieHeader ? { Cookie: cfg.cookieHeader } : {})
      },
      body: JSON.stringify({ context: cfg.context, ...payload }),
      retries: 2,
      tag: `api-${endpoint}`
    })
  }

  function parseFlexColumn(item, index) {
    return item?.flexColumns?.[index]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []
  }

  function parseResponsiveItem(item) {
    const ir = item.musicResponsiveListItemRenderer
    if (!ir) return null

    const col0Runs = parseFlexColumn(ir, 0)
    const col1Runs = parseFlexColumn(ir, 1)
    const col2Runs = parseFlexColumn(ir, 2)

    const title = col0Runs[0]?.text || ''
    const firstCol1 = col1Runs[0]?.text || ''

    const artists = col1Runs
      .filter(r => r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC'))
      .map(r => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId }))

    const albumRun = col1Runs.find(r => r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('MPREb_'))
      || col2Runs.find(r => r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('MPREb_'))
    const album = albumRun ? { name: albumRun.text, id: albumRun.navigationEndpoint?.browseEndpoint?.browseId } : null

    const durationRun = col1Runs.find(r => /^\d+:\d+$/.test(r.text))
      || col2Runs.find(r => /^\d+:\d+$/.test(r.text))
      || ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]
    const duration = durationRun?.text || null

    const playsRun = col1Runs.find(r => r.text.includes('plays') || r.text.includes('views'))
      || col2Runs.find(r => r.text.includes('plays') || r.text.includes('views'))
    const plays = playsRun?.text || null
    const playsCount = plays ? parseCount(plays) : null

    const videoId = ir.playlistItemData?.videoId
      || ir.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId
      || col0Runs[0]?.navigationEndpoint?.watchEndpoint?.videoId

    const browseId = col0Runs[0]?.navigationEndpoint?.browseEndpoint?.browseId
      || ir.navigationEndpoint?.browseEndpoint?.browseId

    const thumbnails = ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const thumbnail = thumbnails.length ? thumbnails[thumbnails.length - 1].url : null

    let itemType = 'unknown'
    if (firstCol1.toLowerCase().includes('song')) itemType = 'song'
    else if (firstCol1.toLowerCase().includes('video')) itemType = 'video'
    else if (firstCol1.toLowerCase().includes('artist')) itemType = 'artist'
    else if (firstCol1.toLowerCase().includes('album') || firstCol1.toLowerCase().includes('ep')) itemType = 'album'
    else if (firstCol1.toLowerCase().includes('playlist')) itemType = 'playlist'
    else if (videoId) itemType = 'song'
    else if (browseId?.startsWith('UC')) itemType = 'artist'
    else if (browseId?.startsWith('MPREb_')) itemType = 'album'
    else if (browseId?.startsWith('VL')) itemType = 'playlist'

    return { type: itemType, title, videoId: videoId || null, browseId: browseId || null, artists, album, duration, plays, playsCount, thumbnail, thumbnails }
  }

  // ─────────────────────────────────────────────────────────
  // SEARCH
  // ─────────────────────────────────────────────────────────
  async function search(query, options = {}) {
    if (!query || !query.trim()) throw new Error('Search query cannot be empty')
    const filter = (options.filter || 'all').toLowerCase()
    const payload = { query: query.trim() }
    if (FILTER_PARAMS[filter]) payload.params = FILTER_PARAMS[filter]

    const data = await apiRequest('search', payload, options)
    const sections = data.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []

    if (filter !== 'all') {
      const shelf = sections[0]?.musicShelfRenderer
      const contents = shelf?.contents || []
      return contents.map(parseResponsiveItem).filter(Boolean)
    }

    let topResult = null
    const topCard = sections.find(s => s.musicCardShelfRenderer)?.musicCardShelfRenderer
    if (topCard) {
      const title = topCard.title?.runs?.[0]?.text
      const subtitleRuns = topCard.subtitle?.runs || []
      const fullSubtitle = subtitleRuns.map(r => r.text).join('')
      const videoId = topCard.onTap?.watchEndpoint?.videoId || topCard.buttons?.[0]?.buttonRenderer?.command?.watchEndpoint?.videoId
      const browseId = topCard.onTap?.browseEndpoint?.browseId
      const thumbs = topCard.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
      topResult = {
        title, type: subtitleRuns[0]?.text || 'top', subtitle: fullSubtitle,
        videoId: videoId || null, browseId: browseId || null,
        thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null, thumbnails: thumbs
      }
    }

    const songs = [], videos = [], albums = [], artists = [], playlists = []

    for (const s of sections) {
      if (s.itemSectionRenderer) {
        for (const it of (s.itemSectionRenderer.contents || [])) {
          const parsed = parseResponsiveItem(it)
          if (!parsed) continue
          if (parsed.type === 'song') songs.push(parsed)
          else if (parsed.type === 'video') videos.push(parsed)
          else if (parsed.type === 'album') albums.push(parsed)
          else if (parsed.type === 'artist') artists.push(parsed)
          else if (parsed.type === 'playlist') playlists.push(parsed)
        }
      } else if (s.musicShelfRenderer) {
        const shelfTitle = (s.musicShelfRenderer.title?.runs?.[0]?.text || '').toLowerCase()
        for (const it of (s.musicShelfRenderer.contents || [])) {
          const parsed = parseResponsiveItem(it)
          if (!parsed) continue
          if (shelfTitle.includes('song')) songs.push(parsed)
          else if (shelfTitle.includes('video')) videos.push(parsed)
          else if (shelfTitle.includes('album')) albums.push(parsed)
          else if (shelfTitle.includes('artist')) artists.push(parsed)
          else if (shelfTitle.includes('playlist')) playlists.push(parsed)
        }
      }
    }

    return { query: query.trim(), topResult, songs, videos, albums, artists, playlists }
  }

  // ─────────────────────────────────────────────────────────
  // AUDIO STREAM — multi-cliente fallback (fix 403)
  // ─────────────────────────────────────────────────────────
  async function getAudioStream(videoIdOrUrl, options = {}) {
    const cookieOpt = options.cookie !== undefined ? options.cookie : options.cookies
    let videoId = extractVideoId(videoIdOrUrl)
    let candidates = []

    if (!videoId) {
      const sRes = await search(videoIdOrUrl, options)
      candidates = [sRes.topResult?.videoId, ...sRes.songs.map(s => s.videoId), ...sRes.videos.map(v => v.videoId)].filter(Boolean)
    } else {
      candidates = [videoId]
    }

    const cfg = await getInnertubeConfig(cookieOpt)

    // Orden de clientes: los que históricamente dan menos 403 primero
    const CLIENT_MATRIX = [
      {
        name: 'VISIONOS',
        ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
        headers: {},
        context: {
          clientName: 'VISIONOS', clientVersion: '1.02',
          deviceMake: 'Apple', deviceModel: 'RealityDevice17,1',
          osName: 'visionOS', osVersion: '26.5.23O471'
        }
      },
      {
        name: 'IOS',
        ua: UA_IOS,
        headers: { 'X-YouTube-Client-Name': '5', 'X-YouTube-Client-Version': '20.10.4' },
        context: {
          clientName: 'IOS', clientVersion: '20.10.4',
          deviceMake: 'Apple', deviceModel: 'iPhone16,2',
          osName: 'iPhone', osVersion: '18.3.2.22D82'
        }
      },
      {
        name: 'ANDROID_VR',
        ua: UA_VR,
        headers: { 'X-YouTube-Client-Name': '28', 'X-YouTube-Client-Version': '1.61.48' },
        context: {
          clientName: 'ANDROID_VR', clientVersion: '1.61.48',
          deviceMake: 'Oculus', deviceModel: 'Quest 3',
          osName: 'Android', osVersion: '12L'
        }
      },
      {
        name: 'WEB_REMIX',
        ua: UA,
        headers: {},
        context: {
          clientName: 'WEB_REMIX', clientVersion: cfg.clientVersion
        }
      }
    ]

    async function fetchStreamForId(id) {
      const clientErrors = []

      for (const client of CLIENT_MATRIX) {
        try {
          const res = await httpFetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': client.ua,
              ...client.headers,
              ...(cfg.cookieHeader ? { Cookie: cfg.cookieHeader } : {})
            },
            body: JSON.stringify({
              context: {
                client: {
                  ...client.context,
                  hl: 'en', gl: 'US',
                  ...(cfg.visitorData ? { visitorData: cfg.visitorData } : {})
                }
              },
              videoId: id
            }),
            retries: 1,
            timeout: 15000,
            tag: `player-${client.name}`
          })

          if (!res.ok) {
            clientErrors.push({ client: client.name, status: res.status })
            continue
          }

          const data = await res.json()
          const status = data.playabilityStatus?.status
          if (status !== 'OK') {
            clientErrors.push({ client: client.name, playability: status, reason: data.playabilityStatus?.reason })
            continue
          }

          const afs = data.streamingData?.adaptiveFormats || []
          const m4aTrack = afs.find(f => f.itag === 140 && f.url)
          const webmTrack = afs.find(f => f.itag === 251 && f.url)
          const bestAudio = m4aTrack || webmTrack || afs.find(f => f.mimeType?.includes('audio') && f.url)
          if (!bestAudio) {
            clientErrors.push({ client: client.name, reason: 'no audio format' })
            continue
          }

          const url = bestAudio.contentLength
            ? `${bestAudio.url}&range=0-${Number(bestAudio.contentLength) - 1}`
            : bestAudio.url

          return {
            videoId: id,
            itag: bestAudio.itag,
            format: bestAudio.mimeType?.includes('mp4') ? 'm4a (aac)' : 'webm (opus)',
            mimeType: bestAudio.mimeType?.split(';')[0],
            bitrate: bestAudio.bitrate,
            audioQuality: bestAudio.audioQuality,
            contentLength: bestAudio.contentLength ? parseInt(bestAudio.contentLength, 10) : null,
            url,
            client: client.name
          }
        } catch (err) {
          clientErrors.push({ client: client.name, error: err.message })
        }
      }

      return { stream: null, errors: clientErrors }
    }

    let lastErrors = null
    for (const id of candidates) {
      const result = await fetchStreamForId(id)
      if (result.stream) return result.stream
      lastErrors = result.errors
    }

    // Fallback final: buscar por oembed
    if (videoId) {
      try {
        const oembedRes = await httpFetch(
          `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
          { retries: 1, tag: 'oembed' }
        )
        if (oembedRes.ok) {
          const oembed = await oembedRes.json()
          const cleanAuthor = (oembed.author_name || '').replace(/\s*-\s*Topic/i, '').trim()
          const query = `${cleanAuthor} ${oembed.title}`.trim()
          const sRes = await search(query)
          const altCandidates = [
            sRes.topResult?.videoId,
            ...sRes.songs.map(s => s.videoId),
            ...sRes.videos.map(v => v.videoId)
          ].filter(id => id && id !== videoId)

          for (const altId of altCandidates) {
            const result = await fetchStreamForId(altId)
            if (result.stream) return result.stream
            lastErrors = result.errors
          }
        }
      } catch {}
    }

    const err = new UpstreamError('No se pudo obtener el stream de audio (posible bloqueo 403)')
    err.details = { videoId, clientsTried: CLIENT_MATRIX.map(c => c.name), errors: lastErrors }
    throw err
  }

  // ─────────────────────────────────────────────────────────
  // LYRICS / QUEUE / TRACK
  // ─────────────────────────────────────────────────────────
  async function getLyrics(videoIdOrUrl) {
    let videoId = extractVideoId(videoIdOrUrl)
    if (!videoId) {
      const sRes = await search(videoIdOrUrl, { filter: 'songs' })
      const first = Array.isArray(sRes) ? sRes[0] : sRes?.songs?.[0]
      if (first?.videoId) videoId = first.videoId
    }
    if (!videoId) throw new Error('Invalid YouTube video ID or URL')

    const nextData = await apiRequest('next', { videoId })
    const tabs = nextData.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || []
    const lyricsTab = tabs.find(t => t.tabRenderer?.endpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType === 'MUSIC_PAGE_TYPE_TRACK_LYRICS')
    const browseId = lyricsTab?.tabRenderer?.endpoint?.browseEndpoint?.browseId
    if (!browseId) return { lyrics: null, source: null }

    const browseData = await apiRequest('browse', { browseId })
    const shelf = browseData.contents?.sectionListRenderer?.contents?.[0]?.musicDescriptionShelfRenderer
    const lyricsText = shelf?.description?.runs?.map(r => r.text).join('') || null
    const source = shelf?.footer?.runs?.map(r => r.text).join('') || null
    return { videoId, lyrics: lyricsText, source }
  }

  async function getQueue(videoIdOrUrl) {
    const videoId = extractVideoId(videoIdOrUrl)
    if (!videoId) throw new Error('Invalid YouTube video ID or URL')

    const nextData = await apiRequest('next', { videoId, playlistId: `RDAMVM${videoId}` })
    const tab0 = nextData.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs?.[0]
    const queueList = tab0?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents || []

    const queue = []
    for (const item of queueList) {
      const ppr = item.playlistPanelVideoRenderer
      if (!ppr) continue
      const thumbs = ppr.thumbnail?.thumbnails || []
      queue.push({
        title: ppr.title?.runs?.[0]?.text,
        videoId: ppr.videoId,
        subtitle: ppr.longBylineText?.runs?.map(r => r.text).join('') || '',
        duration: ppr.lengthText?.runs?.[0]?.text || null,
        thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null
      })
    }
    return { videoId, total: queue.length, queue }
  }

  async function getTrack(videoIdOrUrl, options = {}) {
    let videoId = extractVideoId(videoIdOrUrl)
    if (!videoId) {
      const sRes = await search(videoIdOrUrl, { filter: 'songs' })
      const first = Array.isArray(sRes) ? sRes[0] : sRes?.songs?.[0]
      if (first?.videoId) videoId = first.videoId
    }
    if (!videoId) throw new Error('Invalid YouTube video ID or URL')

    const [playerData, audio] = await Promise.all([
      apiRequest('player', { videoId }, options),
      getAudioStream(videoId, options)
    ])

    const vd = playerData.videoDetails || {}
    const lengthSeconds = parseInt(vd.lengthSeconds, 10) || 0
    const durationText = formatDuration(lengthSeconds)

    const thumbs = vd.thumbnail?.thumbnails || []
    const thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`

    let lyrics = null
    if (options.lyrics) lyrics = await getLyrics(videoId)
    let queue = null
    if (options.queue || options.related) queue = await getQueue(videoId)

    return {
      videoId,
      title: vd.title || null,
      author: vd.author || null,
      channelId: vd.channelId || null,
      durationSeconds: lengthSeconds,
      duration: durationText,
      thumbnail, thumbnails: thumbs,
      audio,
      ...(lyrics ? { lyrics: lyrics.lyrics, lyricsSource: lyrics.source } : {}),
      ...(queue ? { queue: queue.queue } : {})
    }
  }

  // ─────────────────────────────────────────────────────────
  // ALBUM / ARTIST / PLAYLIST / CHARTS / EXPLORE
  // ─────────────────────────────────────────────────────────
  async function getAlbum(browseIdOrUrl, options = {}) {
    const browseId = extractBrowseId(browseIdOrUrl)
    if (!browseId) throw new Error('Invalid album browseId or URL')

    const res = await apiRequest('browse', { browseId }, options)
    const tc = res.contents?.twoColumnBrowseResultsRenderer
    const tab0Hdr = tc?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer

    const title = tab0Hdr?.title?.runs?.[0]?.text
    const subtitle = tab0Hdr?.subtitle?.runs?.map(r => r.text).join('') || ''
    const secondSubtitle = tab0Hdr?.secondSubtitle?.runs?.map(r => r.text).join('') || ''
    const thumbs = tab0Hdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : null
    const description = tab0Hdr?.description?.musicDescriptionShelfRenderer?.description?.runs?.map(r => r.text).join('') || null

    const secContents = tc?.secondaryContents?.sectionListRenderer?.contents || []
    const shelf = secContents.find(c => c.musicShelfRenderer)?.musicShelfRenderer
    const trackItems = shelf?.contents || []

    const tracks = []
    trackItems.forEach((item, idx) => {
      const ir = item.musicResponsiveListItemRenderer
      if (!ir) return
      const trackTitle = ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text
      const duration = ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || null
      const videoId = ir.playlistItemData?.videoId || ir.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId
      const artists = ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
        ?.filter(r => r.navigationEndpoint?.browseEndpoint?.browseId)
        ?.map(r => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId })) || []
      tracks.push({ trackNumber: idx + 1, title: trackTitle, videoId, duration, artists })
    })

    return { browseId, title, subtitle, secondSubtitle, thumbnail, thumbnails: thumbs, description, totalTracks: tracks.length, tracks }
  }

  async function getArtist(browseIdOrUrl, options = {}) {
    const browseId = extractBrowseId(browseIdOrUrl)
    if (!browseId) throw new Error('Invalid artist browseId or URL')

    const res = await apiRequest('browse', { browseId }, options)
    const hdr = res.header?.musicImmersiveHeaderRenderer
    const name = hdr?.title?.runs?.[0]?.text
    const description = hdr?.description?.runs?.map(r => r.text).join('') || null
    const thumbs = hdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : null

    const sections = res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []
    const topSongs = [], albums = [], singles = [], videos = [], similarArtists = []

    for (const s of sections) {
      if (s.musicShelfRenderer) {
        for (const it of (s.musicShelfRenderer.contents || [])) {
          const parsed = parseResponsiveItem(it)
          if (parsed) topSongs.push(parsed)
        }
      } else if (s.musicCarouselShelfRenderer) {
        const title = (s.musicCarouselShelfRenderer.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.map(r => r.text).join('') || '').toLowerCase()
        for (const it of (s.musicCarouselShelfRenderer.contents || [])) {
          const twoRow = it.musicTwoRowItemRenderer
          if (!twoRow) continue
          const itThumbs = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
          const obj = {
            title: twoRow.title?.runs?.[0]?.text,
            subtitle: twoRow.subtitle?.runs?.map(r => r.text).join('') || '',
            browseId: twoRow.navigationEndpoint?.browseEndpoint?.browseId || null,
            videoId: twoRow.navigationEndpoint?.watchEndpoint?.videoId || null,
            thumbnail: itThumbs.length ? itThumbs[itThumbs.length - 1].url : null
          }
          if (title.includes('album')) albums.push(obj)
          else if (title.includes('single') || title.includes('ep')) singles.push(obj)
          else if (title.includes('video')) videos.push(obj)
          else if (title.includes('fans might') || title.includes('similar')) similarArtists.push(obj)
        }
      }
    }

    return { browseId, name, description, thumbnail, thumbnails: thumbs, topSongs, albums, singles, videos, similarArtists }
  }

  async function getPlaylist(browseIdOrUrl, options = {}) {
    const browseId = extractBrowseId(browseIdOrUrl)
    if (!browseId) throw new Error('Invalid playlist browseId or URL')

    const res = await apiRequest('browse', { browseId }, options)
    const tc = res.contents?.twoColumnBrowseResultsRenderer
    const tabHdr = tc?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer

    const title = tabHdr?.title?.runs?.[0]?.text
    const subtitle = tabHdr?.subtitle?.runs?.map(r => r.text).join('') || ''
    const secondSubtitle = tabHdr?.secondSubtitle?.runs?.map(r => r.text).join('') || ''
    const description = tabHdr?.description?.musicDescriptionShelfRenderer?.description?.runs?.map(r => r.text).join('') || null
    const thumbs = tabHdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : null

    const rawTracks = tc?.secondaryContents?.sectionListRenderer?.contents?.[0]?.musicPlaylistShelfRenderer?.contents || []
    const tracks = []
    rawTracks.forEach((item, idx) => {
      const ir = item.musicResponsiveListItemRenderer
      if (!ir) return
      const artists = ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
        ?.filter(r => r.navigationEndpoint?.browseEndpoint?.browseId)
        ?.map(r => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId })) || []
      const itThumbs = ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
      tracks.push({
        position: idx + 1,
        title: ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text,
        videoId: ir.playlistItemData?.videoId,
        artists,
        duration: ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || null,
        thumbnail: itThumbs.length ? itThumbs[itThumbs.length - 1].url : null
      })
    })

    return { browseId, title, subtitle, secondSubtitle, description, thumbnail, thumbnails: thumbs, totalTracks: tracks.length, tracks }
  }

  async function getCharts(country = 'US', options = {}) {
    const res = await apiRequest('browse', { browseId: 'FEmusic_charts' })
    const sections = res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []
    const topArtists = []
    sections.forEach(s => {
      const carousel = s.musicCarouselShelfRenderer
      if (!carousel) return
      const title = (carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.map(r => r.text).join('') || '').toLowerCase()
      if (!title.includes('artist')) return
      for (const [idx, it] of (carousel.contents || []).entries()) {
        const twoRow = it.musicTwoRowItemRenderer
        const ir = it.musicResponsiveListItemRenderer
        if (twoRow) {
          const thumbs = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
          topArtists.push({
            rank: idx + 1, name: twoRow.title?.runs?.[0]?.text,
            subscribers: twoRow.subtitle?.runs?.map(r => r.text).join('') || '',
            browseId: twoRow.navigationEndpoint?.browseEndpoint?.browseId || null,
            thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null
          })
        } else if (ir) {
          const thumbs = ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
          topArtists.push({
            rank: idx + 1,
            name: ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text,
            subscribers: ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map(r => r.text).join('') || '',
            browseId: ir.navigationEndpoint?.browseEndpoint?.browseId || null,
            thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null
          })
        }
      }
    })
    return { country, topArtists }
  }

  async function getExplore(options = {}) {
    const res = await apiRequest('browse', { browseId: 'FEmusic_explore' })
    const sections = res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []
    const categories = []
    sections.forEach(s => {
      const carousel = s.musicCarouselShelfRenderer
      if (!carousel) return
      const title = carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.map(r => r.text).join('')
      const parsedItems = []
      for (const it of (carousel.contents || [])) {
        const twoRow = it.musicTwoRowItemRenderer
        if (!twoRow) continue
        const thumbs = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
        parsedItems.push({
          title: twoRow.title?.runs?.[0]?.text,
          subtitle: twoRow.subtitle?.runs?.map(r => r.text).join('') || '',
          browseId: twoRow.navigationEndpoint?.browseEndpoint?.browseId || null,
          videoId: twoRow.navigationEndpoint?.watchEndpoint?.videoId || null,
          thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null
        })
      }
      if (title && parsedItems.length) categories.push({ title, items: parsedItems })
    })
    return { totalCategories: categories.length, categories }
  }

  // ─────────────────────────────────────────────────────────
  // FFMPEG / DOWNLOAD
  // ─────────────────────────────────────────────────────────
  function convertToMp3(inputBuffer) {
    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', ['-i', 'pipe:0', '-vn', '-acodec', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'] })
      const chunks = []
      proc.stdout.on('data', c => chunks.push(c))
      proc.stdout.on('end', () => resolve(Buffer.concat(chunks)))
      proc.on('error', reject)
      proc.stdin.write(inputBuffer)
      proc.stdin.end()
    })
  }

  async function download(urlOrId, options = {}) {
    const audio = await getAudioStream(urlOrId, options)
    if (!audio || !audio.url) throw new Error('Failed to resolve audio stream for this track')

    const effectiveId = audio.videoId || extractVideoId(urlOrId)
    const track = await getTrack(effectiveId, options).catch(() => ({}))
    const cleanTitle = (track.title || 'audio').replace(/[/\\?%*:|"<>]/g, '_')
    const cleanAuthor = (track.author || 'YouTube Music').replace(/[/\\?%*:|"<>]/g, '_')

    const wantMp3 = options.format?.toLowerCase() === 'mp3' || Boolean(options.whatsapp)
    const ext = wantMp3 ? 'mp3' : 'm4a'
    const filename = `${cleanAuthor} - ${cleanTitle}.${ext}`

    const formatSize = b => !b ? null : b < 1048576 ? `${(b / 1024).toFixed(2)} KB` : `${(b / 1048576).toFixed(2)} MB`

    let buffer = null
    let savedPath = null

    if (options.save || options.outputPath || options.buffer || wantMp3 || options.whatsapp) {
      const res = await httpFetch(audio.url, {
        headers: { 'User-Agent': UA },
        retries: 2,
        timeout: 60000,
        tag: 'download-audio'
      })
      if (!res.ok) throw new HttpError(`Failed to download audio stream: HTTP ${res.status}`, 502)
      const rawBuffer = Buffer.from(await res.arrayBuffer())
      buffer = wantMp3 ? await convertToMp3(rawBuffer) : rawBuffer

      if (options.outputPath) {
        savedPath = options.outputPath
        writeFileSync(savedPath, buffer)
      } else if (options.save) {
        savedPath = path.join('/tmp', filename)
        writeFileSync(savedPath, buffer)
      }
    }

    return {
      videoId: effectiveId,
      title: track.title || cleanTitle,
      artist: track.author || cleanAuthor,
      duration: track.duration || null,
      durationSeconds: track.durationSeconds || null,
      thumbnail: track.thumbnail || `https://i.ytimg.com/vi/${effectiveId}/hqdefault.jpg`,
      filename, format: ext,
      mimeType: wantMp3 ? 'audio/mpeg' : audio.mimeType,
      bitrate: audio.bitrate,
      size: buffer ? buffer.length : audio.contentLength,
      formattedSize: formatSize(buffer ? buffer.length : audio.contentLength),
      downloadUrl: audio.url,
      ...(savedPath ? { savedPath } : {}),
      ...(options.buffer || options.whatsapp ? { buffer } : {})
    }
  }

  async function getThumbnail(urlOrId, options = {}) {
    const videoId = extractVideoId(urlOrId)
    const browseId = !videoId ? extractBrowseId(urlOrId) : null
    if (!videoId && !browseId) throw new Error('Invalid YouTube Music video ID, browse ID, or URL')

    let title = ''
    let rawThumbnail = null
    let allThumbnails = []

    if (videoId) {
      const track = await getTrack(videoId)
      title = track.title || videoId
      rawThumbnail = track.thumbnail
      allThumbnails = track.thumbnails || []
    } else if (browseId.startsWith('MPREb_')) {
      const album = await getAlbum(browseId)
      title = album.title || browseId
      rawThumbnail = album.thumbnail
      allThumbnails = album.thumbnails || []
    } else if (browseId.startsWith('UC')) {
      const artist = await getArtist(browseId)
      title = artist.name || browseId
      rawThumbnail = artist.thumbnail
      allThumbnails = artist.thumbnails || []
    } else if (browseId.startsWith('VL')) {
      const playlist = await getPlaylist(browseId)
      title = playlist.title || browseId
      rawThumbnail = playlist.thumbnail
      allThumbnails = playlist.thumbnails || []
    }

    let ultraHd = rawThumbnail, hd = rawThumbnail, medium = rawThumbnail, small = rawThumbnail
    if (rawThumbnail && rawThumbnail.includes('googleusercontent.com')) {
      ultraHd = rawThumbnail.replace(/=w\d+-h\d+.*$/, '=w1200-h1200-l90-rj')
      hd      = rawThumbnail.replace(/=w\d+-h\d+.*$/, '=w544-h544-l90-rj')
      medium  = rawThumbnail.replace(/=w\d+-h\d+.*$/, '=w226-h226-l90-rj')
      small   = rawThumbnail.replace(/=w\d+-h\d+.*$/, '=w120-h120-l90-rj')
    } else if (videoId) {
      ultraHd = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
      hd      = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      medium  = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
      small   = `https://i.ytimg.com/vi/${videoId}/default.jpg`
    }

    const q = (options.quality || 'ultra_hd').toLowerCase()
    const selectedUrl = q === 'small' ? small : q === 'medium' ? medium : q === 'hd' ? hd : ultraHd

    let buffer = null
    let savedPath = null
    if (options.save || options.outputPath || options.buffer) {
      const res = await httpFetch(selectedUrl, {
        headers: { 'User-Agent': UA },
        retries: 1,
        tag: 'thumbnail'
      })
      if (!res.ok) throw new HttpError(`Failed to fetch thumbnail: HTTP ${res.status}`, 502)
      buffer = Buffer.from(await res.arrayBuffer())
      if (options.outputPath) {
        savedPath = options.outputPath
        writeFileSync(savedPath, buffer)
      } else if (options.save) {
        const cleanName = (title || 'thumbnail').replace(/[/\\?%*:|"<>]/g, '_')
        savedPath = path.join('/tmp', `${cleanName}.jpg`)
        writeFileSync(savedPath, buffer)
      }
    }

    return {
      id: videoId || browseId, title, quality: q, url: selectedUrl,
      sizes: { ultraHd, hd, medium, small }, allThumbnails,
      ...(savedPath ? { savedPath } : {}),
      ...(options.buffer || options.whatsapp ? { buffer } : {})
    }
  }

  // ═════════════════════════════════════════════════════════
  // RUTAS
  // ═════════════════════════════════════════════════════════

  // 🔎 /music/search?q=xxx&filter=songs|videos|albums|artists|playlists
  app.get('/music/search', async (req, res) => {
    try {
      const { q, filter = 'all' } = req.query
      if (!q) return res.status(400).json({ status: false, message: 'Falta ?q=' })
      const data = await search(q, { filter, cookie: req.query.cookie })
      res.json({ status: true, filter, data })
    } catch (e) { errorResponse(res, e, '/music/search') }
  })

  // 🎵 /music/track?url=xxx&lyrics=true&queue=true
  app.get('/music/track', async (req, res) => {
    try {
      const { url, lyrics, queue } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const data = await getTrack(url, {
        lyrics: lyrics === 'true',
        queue: queue === 'true',
        cookie: req.query.cookie
      })
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/track') }
  })

  // ▶️ /music/stream?url=xxx[&format=mp3]
  app.get('/music/stream', async (req, res) => {
    try {
      const { url, format = 'm4a' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const cookie = req.query.cookie
      const wantMp3 = String(format).toLowerCase() === 'mp3'

      if (wantMp3) {
        const result = await download(url, { buffer: true, format: 'mp3', cookie })
        if (!result.buffer) throw new UpstreamError('No se generó el MP3')
        res.setHeader('Content-Type', 'audio/mpeg')
        res.setHeader('Content-Length', result.buffer.length)
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(result.filename)}"`)
        res.setHeader('Cache-Control', 'no-store')
        return res.send(result.buffer)
      }

      const audio = await getAudioStream(url, { cookie })
      if (!audio?.url) throw new UpstreamError('No se pudo obtener el stream')

      const track = await getTrack(url, { cookie }).catch(() => ({}))
      const cleanArtist = (track.author || track.artist || 'Unknown').replace(/[/\\?%*:|"<>]/g, '_')
      const cleanTitle  = (track.title || 'audio').replace(/[/\\?%*:|"<>]/g, '_')
      const filename = `${cleanArtist} - ${cleanTitle}.m4a`

      const upstream = await httpFetch(audio.url, {
        headers: { 'User-Agent': UA },
        timeout: 30000,
        retries: 1,
        tag: 'stream-audio'
      })
      if (!upstream.ok || !upstream.body) {
        throw new HttpError(`Upstream audio HTTP ${upstream.status}`, 502, { client: audio.client })
      }

      const readable = toNodeStream(upstream.body)

      res.setHeader('Content-Type', audio.mimeType || 'audio/mp4')
      if (audio.contentLength) res.setHeader('Content-Length', audio.contentLength)
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(filename)}"`)
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Accept-Ranges', 'bytes')

      res.on('close', () => { if (!readable.destroyed) readable.destroy() })

      await pipeline(readable, res)
    } catch (e) {
      if (!res.headersSent) errorResponse(res, e, '/music/stream')
      else if (!res.writableEnded) { try { res.end() } catch {} }
    }
  })

  // ⬇️ /music/download?url=xxx&format=m4a|mp3
  app.get('/music/download', async (req, res) => {
    try {
      const { url, format = 'm4a' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const cookie = req.query.cookie
      const wantMp3 = String(format).toLowerCase() === 'mp3'

      if (wantMp3) {
        const result = await download(url, { buffer: true, format: 'mp3', cookie })
        if (!result.buffer) throw new UpstreamError('No se generó el MP3')
        res.setHeader('Content-Type', 'audio/mpeg')
        res.setHeader('Content-Length', result.buffer.length)
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(result.filename)}"`)
        res.setHeader('Cache-Control', 'no-store')
        return res.send(result.buffer)
      }

      const audio = await getAudioStream(url, { cookie })
      if (!audio?.url) throw new UpstreamError('No se pudo obtener el stream')

      const track = await getTrack(url, { cookie }).catch(() => ({}))
      const cleanArtist = (track.author || track.artist || 'Unknown').replace(/[/\\?%*:|"<>]/g, '_')
      const cleanTitle  = (track.title || 'audio').replace(/[/\\?%*:|"<>]/g, '_')
      const filename = `${cleanArtist} - ${cleanTitle}.m4a`

      const upstream = await httpFetch(audio.url, {
        headers: { 'User-Agent': UA },
        timeout: 30000,
        retries: 1,
        tag: 'download-audio'
      })
      if (!upstream.ok || !upstream.body) {
        throw new HttpError(`Upstream audio HTTP ${upstream.status}`, 502, { client: audio.client })
      }

      const readable = toNodeStream(upstream.body)

      res.setHeader('Content-Type', audio.mimeType || 'audio/mp4')
      if (audio.contentLength) res.setHeader('Content-Length', audio.contentLength)
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`)
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Accept-Ranges', 'bytes')

      res.on('close', () => { if (!readable.destroyed) readable.destroy() })

      await pipeline(readable, res)
    } catch (e) {
      if (!res.headersSent) errorResponse(res, e, '/music/download')
      else if (!res.writableEnded) { try { res.end() } catch {} }
    }
  })

  // 📝 /music/lyrics?url=xxx
  app.get('/music/lyrics', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const data = await getLyrics(url)
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/lyrics') }
  })

  // 📻 /music/queue?url=xxx
  app.get('/music/queue', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const data = await getQueue(url)
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/queue') }
  })

  // 💿 /music/album?url=xxx
  app.get('/music/album', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const data = await getAlbum(url, { cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/album') }
  })

  // 🎤 /music/artist?url=xxx
  app.get('/music/artist', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const data = await getArtist(url, { cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/artist') }
  })

  // 📋 /music/playlist?url=xxx
  app.get('/music/playlist', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const data = await getPlaylist(url, { cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/playlist') }
  })

  // 🏆 /music/charts?country=US
  app.get('/music/charts', async (req, res) => {
    try {
      const { country = 'US' } = req.query
      const data = await getCharts(country, { cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/charts') }
  })

  // 🌍 /music/explore
  app.get('/music/explore', async (req, res) => {
    try {
      const data = await getExplore({ cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { errorResponse(res, e, '/music/explore') }
  })

  // 🖼️ /music/thumbnail?url=xxx&quality=hd&buffer=true
  app.get('/music/thumbnail', async (req, res) => {
    try {
      const { url, quality = 'ultra_hd', buffer = 'false' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (buffer === 'true') {
        const result = await getThumbnail(url, { quality, buffer: true, cookie: req.query.cookie })
        if (!result.buffer) throw new UpstreamError('No se pudo descargar la imagen')
        res.setHeader('Content-Type', 'image/jpeg')
        res.setHeader('Content-Length', result.buffer.length)
        res.setHeader('Cache-Control', 'public, max-age=3600')
        return res.send(result.buffer)
      }

      const result = await getThumbnail(url, { quality, cookie: req.query.cookie })
      res.json({ status: true, data: result })
    } catch (e) { errorResponse(res, e, '/music/thumbnail') }
  })

}