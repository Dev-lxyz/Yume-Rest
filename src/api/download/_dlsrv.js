const { existsSync, readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const axios = require('axios')
const { pipeline } = require('stream/promises')

// ─────────────────────────────────────────────────────────────
// Error classes
// ─────────────────────────────────────────────────────────────
class HttpError extends Error {
  constructor(message, status = 502, details = null, hint = null) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.details = details
    this.hint = hint
  }
}

class UpstreamError extends Error {
  constructor(message, details = null, hint = null) {
    super(message)
    this.name = 'UpstreamError'
    this.status = 502
    this.details = details
    this.hint = hint
  }
}

// ─────────────────────────────────────────────────────────────
// Detección de plataforma
// ─────────────────────────────────────────────────────────────
const IS_VERCEL = !!process.env.VERCEL
const IS_RENDER = !!process.env.RENDER
const IS_REPLIT = !!(process.env.REPL_ID || process.env.REPL_SLUG)
const TMP_DIR = process.env.TMP_DIR || '/tmp'
const DEFAULT_HTTP_TIMEOUT = IS_VERCEL ? 8000 : 20000

function platformInfo() {
  return {
    vercel: IS_VERCEL,
    render: IS_RENDER,
    replit: IS_REPLIT,
    node: process.version
  }
}

module.exports = function (app) {

  const BASE_URL = 'https://music.youtube.com'
  const COOKIE_PATH = path.join(__dirname, 'ytmusic.txt')
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

  let cachedContext = null
  let lastContextTime = 0

  // ─────────────────────────────────────────────────────────────
  // Errores → respuesta JSON detallada
  // ─────────────────────────────────────────────────────────────
  function sendError(res, err) {
    const status = err.status || 500
    const payload = {
      status: false,
      error: {
        name: err.name || 'Error',
        message: err.message || 'Error desconocido',
        status
      },
      platform: platformInfo()
    }
    if (err.details) payload.error.details = err.details
    if (err.hint) payload.error.hint = err.hint
    if (process.env.NODE_ENV !== 'production' && err.stack) {
      payload.error.stack = String(err.stack).split('\n').slice(0, 6)
    }
    if (!res.headersSent) res.status(status).json(payload)
    else if (!res.writableEnded) { try { res.end() } catch {} }
  }

  // ─────────────────────────────────────────────────────────────
  // COOKIES
  // ─────────────────────────────────────────────────────────────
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
      : existsSync(path.join(process.cwd(), 'ytmusic.txt')) ? path.join(process.cwd(), 'ytmusic.txt')
      : existsSync(ytCookPath) ? ytCookPath
      : existsSync(path.join(process.cwd(), 'ytcook.txt')) ? path.join(process.cwd(), 'ytcook.txt')
      : ''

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

  // ─────────────────────────────────────────────────────────────
  // CONTEXTO INNERTUBE
  // ─────────────────────────────────────────────────────────────
  async function getInnertubeConfig(customCookie = null) {
    const cookieHeader = parseCookies(customCookie)
    const now = Date.now()
    if (cachedContext && (now - lastContextTime < 1800000) && cachedContext.cookieHeader === cookieHeader) {
      return cachedContext
    }

    let musicHtml, visitorData
    try {
      [musicHtml, visitorData] = await Promise.all([
        fetch(BASE_URL, {
          headers: {
            'User-Agent': UA,
            'Accept-Language': 'en-US,en;q=0.9',
            ...(cookieHeader ? { Cookie: cookieHeader } : {})
          }
        }).then(r => {
          if (!r.ok) throw new UpstreamError(`music.youtube.com respondió ${r.status}`)
          return r.text()
        }),
        fetch('https://www.youtube.com/sw.js_data', {
          headers: cookieHeader ? { Cookie: cookieHeader } : {}
        }).then(r => r.text())
          .then(t => JSON.parse(t.slice(5))[0][2][0][0][13])
          .catch(() => undefined)
      ])
    } catch (err) {
      throw new UpstreamError('No se pudo obtener la config de YouTube Music', err.message, 'Verifica tu conexión a internet o tu IP')
    }

    const apiKey = musicHtml.match(/"INNERTUBE_API_KEY":\s*"([^"]+)"/)?.[1]
    const clientVersion = musicHtml.match(/"INNERTUBE_CLIENT_VERSION":\s*"([^"]+)"/)?.[1] || '1.20261011.16.00'

    if (!apiKey) {
      throw new UpstreamError('No se encontró INNERTUBE_API_KEY en music.youtube.com', null, 'YouTube puede estar bloqueando tu IP o sirviendo una versión diferente')
    }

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

  // ─────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────
  function extractVideoId(input) {
    const raw = String(input ?? '').trim()
    if (!raw) return null
    if (
      raw.startsWith('MPREb_') || raw.startsWith('UC') ||
      raw.startsWith('VL') || raw.startsWith('PL') || raw.startsWith('FEmusic_')
    ) return null
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw
    const patterns = [
      /[?&]v=([A-Za-z0-9_-]{11})/,
      /youtu\.be\/([A-Za-z0-9_-]{11})/,
      /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
      /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
      /youtube\.com\/live\/([A-Za-z0-9_-]{11})/,
      /youtube\.com\/v\/([A-Za-z0-9_-]{11})/,
      /music\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/,
      /youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})/
    ]
    for (const p of patterns) {
      const m = raw.match(p)
      if (m) return m[1]
    }
    return null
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

  function isYouTubeUrl(raw) {
    const text = String(raw ?? '').trim()
    if (!text) return false
    const candidate = /^https?:\/\//i.test(text) ? text : `https://${text}`
    try {
      const url = new URL(candidate)
      const host = (url.hostname || '').toLowerCase()
      if (host === 'youtu.be' && url.pathname.length > 1) return true
      if (/(^|\.)youtube\.com$/.test(host) || /(^|\.)youtube-nocookie\.com$/.test(host)) {
        const p = url.pathname || ''
        if (p === '/watch' && url.searchParams.get('v')) return true
        if (/^\/(shorts|embed|live|v)\/[^/]+/.test(p)) return true
      }
      return false
    } catch { return false }
  }

  function formatDuration(seconds) {
    const total = Number(seconds)
    if (!total || Number.isNaN(total)) return null
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = Math.floor(total % 60)
    return h
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`
  }

  function requireVideoId(input, paramName = 'url') {
    const id = extractVideoId(input)
    if (!id) {
      throw new HttpError(
        `El parámetro ?${paramName}= no es un videoId válido ni una URL de YouTube`,
        400,
        { received: String(input ?? '').slice(0, 200) },
        'Pasa un videoId de 11 caracteres o una URL como https://music.youtube.com/watch?v=xxxx'
      )
    }
    return id
  }

  async function apiRequest(endpoint, payload, options = {}) {
    const cookieOpt = options.cookie !== undefined ? options.cookie : options.cookies
    const cfg = await getInnertubeConfig(cookieOpt)
    const url = `${BASE_URL}/youtubei/v1/${endpoint}?key=${cfg.apiKey}`

    let res
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Origin': BASE_URL,
          'Referer': `${BASE_URL}/`,
          'User-Agent': UA,
          ...(cfg.cookieHeader ? { Cookie: cfg.cookieHeader } : {})
        },
        body: JSON.stringify({ context: cfg.context, ...payload })
      })
    } catch (err) {
      throw new UpstreamError(`Fallo de red en ${endpoint}`, err.message)
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new UpstreamError(
        `YouTube Music ${endpoint} respondió HTTP ${res.status}`,
        text.slice(0, 300),
        res.status === 403 ? 'Tu IP puede estar bloqueada por YouTube' : null
      )
    }

    try {
      return await res.json()
    } catch (err) {
      throw new UpstreamError(`Respuesta no JSON en ${endpoint}`, err.message)
    }
  }

  // ─────────────────────────────────────────────────────────────
  // STREAM DE AUDIO
  // ─────────────────────────────────────────────────────────────
  async function getAudioStream(videoIdOrUrl, options = {}) {
    const cookieOpt = options.cookie !== undefined ? options.cookie : options.cookies
    const videoId = requireVideoId(videoIdOrUrl)
    const cfg = await getInnertubeConfig(cookieOpt)

    let res
    try {
      res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
          ...(cfg.cookieHeader ? { Cookie: cfg.cookieHeader } : {})
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'VISIONOS', clientVersion: '1.02',
              deviceMake: 'Apple', deviceModel: 'RealityDevice17,1',
              osName: 'visionOS', osVersion: '26.5.23O471',
              visitorData: cfg.visitorData, hl: 'en', gl: 'US'
            }
          },
          videoId
        })
      })
    } catch (err) {
      throw new UpstreamError('Fallo de red pidiendo el player', err.message)
    }

    if (!res.ok) {
      throw new UpstreamError(`Player respondió HTTP ${res.status}`, null,
        res.status === 403 ? 'YouTube puede estar bloqueando tu IP' : null)
    }

    const data = await res.json()

    if (data.playabilityStatus?.status !== 'OK') {
      throw new UpstreamError(
        `Video no reproducible: ${data.playabilityStatus?.status || 'desconocido'}`,
        data.playabilityStatus?.reason || null,
        'El video puede ser privado, tener restricción regional o requerir login (cookie)'
      )
    }

    const afs = data.streamingData?.adaptiveFormats || []
    const m4aTrack = afs.find(f => f.itag === 140 && f.url)
    const webmTrack = afs.find(f => f.itag === 251 && f.url)
    const bestAudio = m4aTrack || webmTrack || afs.find(f => f.mimeType?.includes('audio') && f.url)

    if (!bestAudio) {
      throw new UpstreamError(
        'No se encontró stream de audio en el player',
        `formatos disponibles: ${afs.map(f => f.itag).join(', ')}`,
        'Prueba pasando una cookie con ?cookie=...'
      )
    }

    const url = bestAudio.contentLength
      ? `${bestAudio.url}&range=0-${Number(bestAudio.contentLength) - 1}`
      : bestAudio.url

    return {
      videoId,
      itag: bestAudio.itag,
      format: bestAudio.mimeType?.includes('mp4') ? 'm4a (aac)' : 'webm (opus)',
      mimeType: bestAudio.mimeType?.split(';')[0],
      bitrate: bestAudio.bitrate,
      audioQuality: bestAudio.audioQuality,
      contentLength: bestAudio.contentLength ? parseInt(bestAudio.contentLength, 10) : null,
      url
    }
  }

  // ─────────────────────────────────────────────────────────────
  // LYRICS / QUEUE
  // ─────────────────────────────────────────────────────────────
  async function getLyrics(videoIdOrUrl) {
    const videoId = requireVideoId(videoIdOrUrl)
    const nextData = await apiRequest('next', { videoId })
    const tabs = nextData.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || []
    const lyricsTab = tabs.find(t => t.tabRenderer?.endpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType === 'MUSIC_PAGE_TYPE_TRACK_LYRICS')
    const browseId = lyricsTab?.tabRenderer?.endpoint?.browseEndpoint?.browseId
    if (!browseId) return { videoId, lyrics: null, source: null, hint: 'Este track no tiene lyrics disponibles' }

    const browseData = await apiRequest('browse', { browseId })
    const shelf = browseData.contents?.sectionListRenderer?.contents?.[0]?.musicDescriptionShelfRenderer
    const lyricsText = shelf?.description?.runs?.map(r => r.text).join('') || null
    const source = shelf?.footer?.runs?.map(r => r.text).join('') || null
    return { videoId, lyrics: lyricsText, source }
  }

  async function getQueue(videoIdOrUrl) {
    const videoId = requireVideoId(videoIdOrUrl)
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

  // ─────────────────────────────────────────────────────────────
  // TRACK
  // ─────────────────────────────────────────────────────────────
  async function getTrack(videoIdOrUrl, options = {}) {
    const videoId = requireVideoId(videoIdOrUrl)

    const [playerData, audio] = await Promise.all([
      apiRequest('player', { videoId }, options),
      getAudioStream(videoId, options)
    ])

    const vd = playerData.videoDetails || {}
    const lengthSeconds = parseInt(vd.lengthSeconds, 10) || 0
    const thumbs = vd.thumbnail?.thumbnails || []
    const thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`

    let lyrics = null
    if (options.lyrics) lyrics = await getLyrics(videoId).catch(() => null)

    let queue = null
    if (options.queue || options.related) queue = await getQueue(videoId).catch(() => null)

    return {
      videoId,
      title: vd.title || null,
      author: vd.author || null,
      channelId: vd.channelId || null,
      durationSeconds: lengthSeconds,
      duration: formatDuration(lengthSeconds),
      thumbnail, thumbnails: thumbs,
      audio,
      ...(lyrics ? { lyrics: lyrics.lyrics, lyricsSource: lyrics.source } : {}),
      ...(queue ? { queue: queue.queue } : {})
    }
  }

  // ─────────────────────────────────────────────────────────────
  // ALBUM / ARTIST / PLAYLIST
  // ─────────────────────────────────────────────────────────────
  async function getAlbum(browseIdOrUrl, options = {}) {
    const browseId = extractBrowseId(browseIdOrUrl)
    if (!browseId) throw new HttpError('browseId de álbum inválido', 400)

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
    if (!browseId) throw new HttpError('browseId de artista inválido', 400)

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
          const ir = it.musicResponsiveListItemRenderer
          if (!ir) continue
          const trackTitle = ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text
          const videoId = ir.playlistItemData?.videoId
          const duration = ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || null
          if (trackTitle) topSongs.push({ title: trackTitle, videoId: videoId || null, duration })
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
    if (!browseId) throw new HttpError('browseId de playlist inválido', 400)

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

  // ─────────────────────────────────────────────────────────────
  // CHARTS / EXPLORE
  // ─────────────────────────────────────────────────────────────
  async function getCharts(country = 'US') {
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

  async function getExplore() {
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

  // ─────────────────────────────────────────────────────────────
  // DESCARGA / MP3
  // ─────────────────────────────────────────────────────────────
  function convertToMp3(inputBuffer) {
    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', ['-i', 'pipe:0', '-vn', '-acodec', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] })
      const chunks = []
      let stderr = ''
      proc.stdout.on('data', c => chunks.push(c))
      proc.stderr.on('data', c => { stderr += c.toString() })
      proc.stdout.on('end', () => resolve(Buffer.concat(chunks)))
      proc.on('error', err => {
        reject(new UpstreamError(
          'ffmpeg no está disponible en este entorno',
          err.message,
          IS_VERCEL ? 'Vercel no incluye ffmpeg. Usa format=m4a o despliega en Render/Replit con ffmpeg instalado.' : 'Instala ffmpeg: pkg install ffmpeg (Termux) o apt install ffmpeg'
        ))
      })
      proc.on('close', code => {
        if (code !== 0 && chunks.length === 0) {
          reject(new UpstreamError(`ffmpeg terminó con código ${code}`, stderr.slice(0, 300)))
        }
      })
      proc.stdin.write(inputBuffer)
      proc.stdin.end()
    })
  }

  async function download(urlOrId, options = {}) {
    const audio = await getAudioStream(urlOrId, options)
    if (!audio || !audio.url) throw new UpstreamError('No se pudo resolver el stream de audio')

    const effectiveId = audio.videoId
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
      const res = await fetch(audio.url, { headers: { 'User-Agent': UA } })
      if (!res.ok) throw new UpstreamError(`Fallo al bajar el stream: HTTP ${res.status}`)
      const rawBuffer = Buffer.from(await res.arrayBuffer())
      buffer = wantMp3 ? await convertToMp3(rawBuffer) : rawBuffer

      if (options.outputPath) {
        savedPath = options.outputPath
        writeFileSync(savedPath, buffer)
      } else if (options.save) {
        savedPath = path.join(TMP_DIR, filename)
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

  // ─────────────────────────────────────────────────────────────
  // THUMBNAIL
  // ─────────────────────────────────────────────────────────────
  async function getThumbnail(urlOrId, options = {}) {
    const videoId = extractVideoId(urlOrId)
    const browseId = !videoId ? extractBrowseId(urlOrId) : null
    if (!videoId && !browseId) {
      throw new HttpError('URL/ID inválido para thumbnail', 400, { received: String(urlOrId ?? '').slice(0, 200) })
    }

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
      hd = rawThumbnail.replace(/=w\d+-h\d+.*$/, '=w544-h544-l90-rj')
      medium = rawThumbnail.replace(/=w\d+-h\d+.*$/, '=w226-h226-l90-rj')
      small = rawThumbnail.replace(/=w\d+-h\d+.*$/, '=w120-h120-l90-rj')
    } else if (videoId) {
      ultraHd = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
      hd = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      medium = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
      small = `https://i.ytimg.com/vi/${videoId}/default.jpg`
    }

    const q = (options.quality || 'ultra_hd').toLowerCase()
    const selectedUrl = q === 'small' ? small : q === 'medium' ? medium : q === 'hd' ? hd : ultraHd

    let buffer = null
    let savedPath = null
    if (options.save || options.outputPath || options.buffer) {
      const res = await fetch(selectedUrl, { headers: { 'User-Agent': UA } })
      if (!res.ok) throw new UpstreamError(`Fallo al bajar la imagen: HTTP ${res.status}`)
      buffer = Buffer.from(await res.arrayBuffer())
      if (options.outputPath) {
        savedPath = options.outputPath
        writeFileSync(savedPath, buffer)
      } else if (options.save) {
        const cleanName = (title || 'thumbnail').replace(/[/\\?%*:|"<>]/g, '_')
        savedPath = path.join(TMP_DIR, `${cleanName}.jpg`)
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

  // ─────────────────────────────────────────────────────────────
  // PIPE DE AUDIO (stream / download)
  // ─────────────────────────────────────────────────────────────
  async function streamAudio(req, res, disposition) {
    const { url, format = 'm4a' } = req.query
    if (!url) throw new HttpError('Falta el parámetro ?url=', 400)

    const cookie = req.query.cookie
    const wantMp3 = String(format).toLowerCase() === 'mp3'

    if (wantMp3) {
      const result = await download(url, { buffer: true, format: 'mp3', cookie })
      if (!result.buffer) throw new UpstreamError('No se generó el MP3')
      res.setHeader('Content-Type', 'audio/mpeg')
      res.setHeader('Content-Length', result.buffer.length)
      res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(result.filename)}"`)
      res.setHeader('Cache-Control', 'no-store')
      return res.send(result.buffer)
    }

    const audio = await getAudioStream(url, { cookie })
    if (!audio?.url) throw new UpstreamError('No se pudo obtener el stream')

    const track = await getTrack(url, { cookie }).catch(() => ({}))
    const cleanArtist = (track.artist || 'Unknown').replace(/[/\\?%*:|"<>]/g, '_')
    const cleanTitle = (track.title || 'audio').replace(/[/\\?%*:|"<>]/g, '_')
    const filename = `${cleanArtist} - ${cleanTitle}.m4a`

    let upstream
    try {
      upstream = await axios.get(audio.url, {
        responseType: 'stream',
        headers: { 'User-Agent': UA },
        timeout: DEFAULT_HTTP_TIMEOUT,
        maxRedirects: 5,
        validateStatus: s => s >= 200 && s < 400
      })
    } catch (err) {
      throw new UpstreamError('Fallo al abrir el stream de audio', err.message)
    }

    res.setHeader('Content-Type', audio.mimeType || 'audio/mp4')
    if (audio.contentLength) res.setHeader('Content-Length', audio.contentLength)
    res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(filename)}"`)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Accept-Ranges', 'bytes')

    res.on('close', () => {
      if (upstream.data && !upstream.data.destroyed) upstream.data.destroy()
    })

    await pipeline(upstream.data, res)
  }

  // ─────────────────────────────────────────────────────────────
  // RUTAS
  // ─────────────────────────────────────────────────────────────

  // 🩺 /music/health
  app.get('/music/health', async (_req, res) => {
    res.json({
      status: true,
      ok: true,
      platform: platformInfo(),
      ffmpeg: await new Promise(resolve => {
        const p = spawn('ffmpeg', ['-version'], { stdio: 'ignore' })
        p.on('error', () => resolve(false))
        p.on('close', code => resolve(code === 0))
      })
    })
  })

  // 🎵 /music/track?url=xxx&lyrics=true&queue=true
  app.get('/music/track', async (req, res) => {
    try {
      const { url, lyrics, queue } = req.query
      if (!url) throw new HttpError('Falta el parámetro ?url=', 400)
      const data = await getTrack(url, {
        lyrics: lyrics === 'true',
        queue: queue === 'true',
        cookie: req.query.cookie
      })
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // ▶️ /music/stream?url=xxx&format=m4a|mp3
  app.get('/music/stream', async (req, res) => {
    try {
      await streamAudio(req, res, 'inline')
    } catch (e) { sendError(res, e) }
  })

  // ⬇️ /music/download?url=xxx&format=m4a|mp3
  app.get('/music/download', async (req, res) => {
    try {
      await streamAudio(req, res, 'attachment')
    } catch (e) { sendError(res, e) }
  })

  // 📝 /music/lyrics?url=xxx
  app.get('/music/lyrics', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) throw new HttpError('Falta el parámetro ?url=', 400)
      const data = await getLyrics(url)
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // 📻 /music/queue?url=xxx
  app.get('/music/queue', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) throw new HttpError('Falta el parámetro ?url=', 400)
      const data = await getQueue(url)
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // 💿 /music/album?url=xxx
  app.get('/music/album', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) throw new HttpError('Falta el parámetro ?url=', 400)
      const data = await getAlbum(url, { cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // 🎤 /music/artist?url=xxx
  app.get('/music/artist', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) throw new HttpError('Falta el parámetro ?url=', 400)
      const data = await getArtist(url, { cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // 📋 /music/playlist?url=xxx
  app.get('/music/playlist', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) throw new HttpError('Falta el parámetro ?url=', 400)
      const data = await getPlaylist(url, { cookie: req.query.cookie })
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // 🏆 /music/charts?country=US
  app.get('/music/charts', async (req, res) => {
    try {
      const { country = 'US' } = req.query
      const data = await getCharts(country)
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // 🌍 /music/explore
  app.get('/music/explore', async (req, res) => {
    try {
      const data = await getExplore()
      res.json({ status: true, data })
    } catch (e) { sendError(res, e) }
  })

  // 🖼️ /music/thumbnail?url=xxx&quality=hd&buffer=true
  app.get('/music/thumbnail', async (req, res) => {
    try {
      const { url, quality = 'ultra_hd', buffer = 'false' } = req.query
      if (!url) throw new HttpError('Falta el parámetro ?url=', 400)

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
    } catch (e) { sendError(res, e) }
  })

}