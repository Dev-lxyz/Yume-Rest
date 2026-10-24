const fs = require("fs")
const path = require("path")
const { spawn } = require("child_process")

module.exports = function(app) {
  const BASE_URL = "https://music.youtube.com"
  const FILTER_PARAMS = {
    songs: "EgWKAQIIAWoSEAUQAxAJEAoQERAQEAQQDhAV",
    videos: "EgWKAQIQAWoSEAUQAxAJEAoQERAQEAQQDhAV",
    albums: "EgWKAQIYAWoSEAUQAxAJEAoQERAQEAQQDhAV",
    artists: "EgWKAQIgAWoSEAUQAxAJEAoQERAQEAQQDhAV",
    playlists: "EgeKAQQoADgBahIQBRADEAkQChAREBAQBBAOEBU%3D",
    community_playlists: "EgeKAQQoAEABahIQBRADEAkQChAREBAQBBAOEBU%3D"
  }
  let cachedContext = null
  let lastContextTime = 0

  function parseCookies(input = null) {
    if (input === false || input === "") return ""
    if (input && typeof input === "string" && input.includes("=")) return input.trim()
    const candidates = [
      typeof input === "string" ? input : null,
      path.join(__dirname, "ytmusic.txt"),
      path.join(__dirname, "ytcook.txt"),
      "ytmusic.txt",
      "ytcook.txt"
    ].filter(Boolean)
    const target = candidates.find(file => fs.existsSync(file))
    if (!target) return ""
    try {
      return fs.readFileSync(target, "utf8").split("\n").map(line => line.trim()).filter(line => line && (!line.startsWith("#") || line.startsWith("#HttpOnly_"))).map(line => {
        const clean = line.replace(/^#HttpOnly_/, "")
        const parts = clean.includes("\t") ? clean.split("\t") : clean.split(/\s+/)
        return parts.length >= 7 ? `${parts[5]}=${parts[6]}` : line
      }).join("; ")
    } catch {
      return ""
    }
  }

  async function getInnertubeConfig(customCookie = null) {
    const cookieHeader = parseCookies(customCookie)
    const now = Date.now()
    if (cachedContext && now - lastContextTime < 1800000 && cachedContext.cookieHeader === cookieHeader) return cachedContext
    const [musicHtml, visitorData] = await Promise.all([
      fetch(BASE_URL, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          ...(cookieHeader ? { Cookie: cookieHeader } : {})
        }
      }).then(r => {
        if (!r.ok) throw new Error(`YouTube Music HTTP ${r.status}`)
        return r.text()
      }),
      fetch("https://www.youtube.com/sw.js_data", {
        headers: cookieHeader ? { Cookie: cookieHeader } : {}
      }).then(r => r.text()).then(t => JSON.parse(t.slice(5))[0][2][0][0][13]).catch(() => undefined)
    ])
    const apiKey = musicHtml.match(/"INNERTUBE_API_KEY":\s*"([^"]+)"/)?.[1]
    const clientVersion = musicHtml.match(/"INNERTUBE_CLIENT_VERSION":\s*"([^"]+)"/)?.[1] || "1.20261011.16.00"
    if (!apiKey) throw new Error("No se pudo obtener la API key de YouTube Music")
    cachedContext = {
      apiKey,
      clientVersion,
      visitorData,
      cookieHeader,
      context: {
        client: {
          clientName: "WEB_REMIX",
          clientVersion,
          hl: "en",
          gl: "US",
          ...(visitorData ? { visitorData } : {})
        }
      }
    }
    lastContextTime = now
    return cachedContext
  }

  function extractVideoId(input) {
    if (!input) return null
    const str = String(input).trim()
    if (str.startsWith("MPREb_") || str.startsWith("UC") || str.startsWith("VL") || str.startsWith("PL")) return null
    const urlMatch = str.match(/(?:youtu\.be\/|music\.youtube\.com\/(?:watch\?v=|watch\?.+&v=)|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([a-zA-Z0-9_-]{11})/)
    if (urlMatch) return urlMatch[1]
    if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str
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
      return listId.startsWith("VL") ? listId : `VL${listId}`
    }
    return str
  }

  async function apiRequest(endpoint, payload, options = {}) {
    const cookieOpt = options.cookie !== undefined ? options.cookie : options.cookies
    const cfg = await getInnertubeConfig(cookieOpt)
    const url = `${BASE_URL}/youtubei/v1/${endpoint}?key=${cfg.apiKey}`
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE_URL,
        Referer: `${BASE_URL}/`,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        ...(cfg.cookieHeader ? { Cookie: cfg.cookieHeader } : {})
      },
      body: JSON.stringify({ context: cfg.context, ...payload })
    })
    if (!res.ok) throw new Error(`YouTube Music API error: HTTP ${res.status}`)
    return res.json()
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
    const title = col0Runs[0]?.text || ""
    const firstCol1 = col1Runs[0]?.text || ""
    const artists = col1Runs.filter(r => r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith("UC")).map(r => ({
      name: r.text,
      id: r.navigationEndpoint?.browseEndpoint?.browseId
    }))
    const albumRun = col1Runs.find(r => r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith("MPREb_")) || col2Runs.find(r => r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith("MPREb_"))
    const album = albumRun ? { name: albumRun.text, id: albumRun.navigationEndpoint?.browseEndpoint?.browseId } : null
    const durationRun = col1Runs.find(r => /^\d+:\d+$/.test(r.text)) || col2Runs.find(r => /^\d+:\d+$/.test(r.text)) || ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]
    const duration = durationRun?.text || null
    const playsRun = col1Runs.find(r => r.text.includes("plays") || r.text.includes("views")) || col2Runs.find(r => r.text.includes("plays") || r.text.includes("views"))
    const plays = playsRun?.text || null
    const videoId = ir.playlistItemData?.videoId || ir.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId || col0Runs[0]?.navigationEndpoint?.watchEndpoint?.videoId
    const browseId = col0Runs[0]?.navigationEndpoint?.browseEndpoint?.browseId || ir.navigationEndpoint?.browseEndpoint?.browseId
    const thumbnails = ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const thumbnail = thumbnails.length ? thumbnails[thumbnails.length - 1].url : null
    let itemType = "unknown"
    if (firstCol1.toLowerCase().includes("song")) itemType = "song"
    else if (firstCol1.toLowerCase().includes("video")) itemType = "video"
    else if (firstCol1.toLowerCase().includes("artist")) itemType = "artist"
    else if (firstCol1.toLowerCase().includes("album") || firstCol1.toLowerCase().includes("ep")) itemType = "album"
    else if (firstCol1.toLowerCase().includes("playlist")) itemType = "playlist"
    else if (videoId) itemType = "song"
    else if (browseId?.startsWith("UC")) itemType = "artist"
    else if (browseId?.startsWith("MPREb_")) itemType = "album"
    else if (browseId?.startsWith("VL")) itemType = "playlist"
    return { type: itemType, title, videoId: videoId || null, browseId: browseId || null, artists, album, duration, plays, thumbnail, thumbnails }
  }

  async function search(query, options = {}) {
    if (!query || !query.trim()) throw new Error("Search query cannot be empty")
    const filter = (options.filter || "all").toLowerCase()
    const payload = { query: query.trim() }
    if (FILTER_PARAMS[filter]) payload.params = FILTER_PARAMS[filter]
    const data = await apiRequest("search", payload, options)
    const sections = data.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []
    if (filter !== "all") {
      const shelf = sections[0]?.musicShelfRenderer
      return (shelf?.contents || []).map(parseResponsiveItem).filter(Boolean)
    }
    let topResult = null
    const topCard = sections.find(s => s.musicCardShelfRenderer)?.musicCardShelfRenderer
    if (topCard) {
      const title = topCard.title?.runs?.[0]?.text
      const subtitleRuns = topCard.subtitle?.runs || []
      const fullSubtitle = subtitleRuns.map(r => r.text).join("")
      const videoId = topCard.onTap?.watchEndpoint?.videoId || topCard.buttons?.[0]?.buttonRenderer?.command?.watchEndpoint?.videoId
      const browseId = topCard.onTap?.browseEndpoint?.browseId
      const thumbs = topCard.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
      topResult = { title, type: subtitleRuns[0]?.text || "top", subtitle: fullSubtitle, videoId: videoId || null, browseId: browseId || null, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null, thumbnails: thumbs }
    }
    const songs = [], videos = [], albums = [], artists = [], playlists = []
    for (const s of sections) {
      if (s.itemSectionRenderer) {
        for (const it of s.itemSectionRenderer.contents || []) {
          const parsed = parseResponsiveItem(it)
          if (!parsed) continue
          if (parsed.type === "song") songs.push(parsed)
          else if (parsed.type === "video") videos.push(parsed)
          else if (parsed.type === "album") albums.push(parsed)
          else if (parsed.type === "artist") artists.push(parsed)
          else if (parsed.type === "playlist") playlists.push(parsed)
        }
      } else if (s.musicShelfRenderer) {
        const shelfTitle = (s.musicShelfRenderer.title?.runs?.[0]?.text || "").toLowerCase()
        for (const it of s.musicShelfRenderer.contents || []) {
          const parsed = parseResponsiveItem(it)
          if (!parsed) continue
          if (shelfTitle.includes("song")) songs.push(parsed)
          else if (shelfTitle.includes("video")) videos.push(parsed)
          else if (shelfTitle.includes("album")) albums.push(parsed)
          else if (shelfTitle.includes("artist")) artists.push(parsed)
          else if (shelfTitle.includes("playlist")) playlists.push(parsed)
        }
      }
    }
    return { query: query.trim(), topResult, songs, videos, albums, artists, playlists }
  }

  async function getAudioStream(videoIdOrUrl, options = {}) {
    const videoId = extractVideoId(videoIdOrUrl)
    let candidates = []
    if (!videoId) {
      const sRes = await search(videoIdOrUrl, options)
      candidates = [sRes.topResult?.videoId, ...(sRes.songs || []).map(s => s.videoId), ...(s.videos || []).map(v => v.videoId)].filter(Boolean)
    } else candidates = [videoId]
    const cfg = await getInnertubeConfig(options.cookie !== undefined ? options.cookie : options.cookies)
    async function fetchStreamForId(id) {
      try {
        const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
            ...(cfg.cookieHeader ? { Cookie: cfg.cookieHeader } : {})
          },
          body: JSON.stringify({
            context: { client: { clientName: "VISIONOS", clientVersion: "1.02", deviceMake: "Apple", deviceModel: "RealityDevice17,1", osName: "visionOS", osVersion: "26.5.23O471", visitorData: cfg.visitorData, hl: "en", gl: "US" } },
            videoId: id
          })
        })
        const data = await res.json()
        if (data.playabilityStatus?.status !== "OK") return null
        const afs = data.streamingData?.adaptiveFormats || []
        const m4aTrack = afs.find(f => f.itag === 140 && f.url)
        const webmTrack = afs.find(f => f.itag === 251 && f.url)
        const bestAudio = m4aTrack || webmTrack || afs.find(f => f.mimeType?.includes("audio") && f.url)
        if (!bestAudio) return null
        const url = bestAudio.contentLength ? `${bestAudio.url}&range=0-${Number(bestAudio.contentLength) - 1}` : bestAudio.url
        return { videoId: id, itag: bestAudio.itag, format: bestAudio.mimeType?.includes("mp4") ? "m4a (aac)" : "webm (opus)", mimeType: bestAudio.mimeType?.split(";")[0], bitrate: bestAudio.bitrate, audioQuality: bestAudio.audioQuality, contentLength: bestAudio.contentLength ? parseInt(bestAudio.contentLength, 10) : null, url }
      } catch {
        return null
      }
    }
    for (const id of candidates) {
      const stream = await fetchStreamForId(id)
      if (stream) return stream
    }
    return null
  }

  async function getLyrics(videoIdOrUrl, options = {}) {
    let videoId = extractVideoId(videoIdOrUrl)
    if (!videoId) {
      const sRes = await search(videoIdOrUrl, { ...options, filter: "songs" })
      const first = Array.isArray(sRes) ? sRes[0] : sRes?.songs?.[0]
      if (first?.videoId) videoId = first.videoId
    }
    if (!videoId) throw new Error("Invalid YouTube video ID or URL")
    const nextData = await apiRequest("next", { videoId }, options)
    const tabs = nextData.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || []
    const lyricsTab = tabs.find(t => t.tabRenderer?.endpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType === "MUSIC_PAGE_TYPE_TRACK_LYRICS")
    const browseId = lyricsTab?.tabRenderer?.endpoint?.browseEndpoint?.browseId
    if (!browseId) return { videoId, lyrics: null, source: null }
    const browseData = await apiRequest("browse", { browseId }, options)
    const shelf = browseData.contents?.sectionListRenderer?.contents?.[0]?.musicDescriptionShelfRenderer
    return { videoId, lyrics: shelf?.description?.runs?.map(r => r.text).join("") || null, source: shelf?.footer?.runs?.map(r => r.text).join("") || null }
  }

  async function getQueue(videoIdOrUrl, options = {}) {
    const videoId = extractVideoId(videoIdOrUrl)
    if (!videoId) throw new Error("Invalid YouTube video ID or URL")
    const nextData = await apiRequest("next", { videoId, playlistId: `RDAMVM${videoId}` }, options)
    const queueList = nextData.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents || []
    const queue = []
    for (const item of queueList) {
      const ppr = item.playlistPanelVideoRenderer
      if (!ppr) continue
      const thumbs = ppr.thumbnail?.thumbnails || []
      queue.push({ title: ppr.title?.runs?.[0]?.text, videoId: ppr.videoId, subtitle: ppr.longBylineText?.runs?.map(r => r.text).join("") || "", duration: ppr.lengthText?.runs?.[0]?.text || null, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null })
    }
    return { videoId, total: queue.length, queue }
  }

  async function getTrack(videoIdOrUrl, options = {}) {
    let videoId = extractVideoId(videoIdOrUrl)
    if (!videoId) {
      const sRes = await search(videoIdOrUrl, { ...options, filter: "songs" })
      const first = Array.isArray(sRes) ? sRes[0] : sRes?.songs?.[0]
      if (first?.videoId) videoId = first.videoId
    }
    if (!videoId) throw new Error("Invalid YouTube video ID or URL")
    const [playerData, audio] = await Promise.all([apiRequest("player", { videoId }, options), getAudioStream(videoId, options)])
    const vd = playerData.videoDetails || {}
    const lengthSeconds = parseInt(vd.lengthSeconds, 10) || 0
    const durationText = `${Math.floor(lengthSeconds / 60)}:${String(lengthSeconds % 60).padStart(2, "0")}`
    const thumbs = vd.thumbnail?.thumbnails || []
    const thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    const result = { videoId, title: vd.title || null, author: vd.author || null, channelId: vd.channelId || null, durationSeconds: lengthSeconds, duration: durationText, thumbnail, thumbnails: thumbs, audio }
    if (options.lyrics) {
      const lyrics = await getLyrics(videoId, options)
      result.lyrics = lyrics.lyrics
      result.lyricsSource = lyrics.source
    }
    if (options.queue || options.related) result.queue = (await getQueue(videoId, options)).queue
    return result
  }

  async function getAlbum(browseIdOrUrl, options = {}) {
    const browseId = extractBrowseId(browseIdOrUrl)
    if (!browseId) throw new Error("Invalid album browseId or URL")
    const res = await apiRequest("browse", { browseId }, options)
    const tc = res.contents?.twoColumnBrowseResultsRenderer
    const hdr = tc?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer
    const title = hdr?.title?.runs?.[0]?.text
    const subtitle = hdr?.subtitle?.runs?.map(r => r.text).join("") || ""
    const secondSubtitle = hdr?.secondSubtitle?.runs?.map(r => r.text).join("") || ""
    const thumbs = hdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const description = hdr?.description?.musicDescriptionShelfRenderer?.description?.runs?.map(r => r.text).join("") || null
    const shelf = (tc?.secondaryContents?.sectionListRenderer?.contents || []).find(c => c.musicShelfRenderer)?.musicShelfRenderer
    const tracks = []
    ;(shelf?.contents || []).forEach((item, idx) => {
      const ir = item.musicResponsiveListItemRenderer
      if (!ir) return
      const trackTitle = ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text
      const duration = ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || null
      const videoId = ir.playlistItemData?.videoId || ir.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId
      const artists = ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.filter(r => r.navigationEndpoint?.browseEndpoint?.browseId).map(r => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId })) || []
      tracks.push({ trackNumber: idx + 1, title: trackTitle, videoId, duration, artists })
    })
    return { browseId, title, subtitle, secondSubtitle, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null, thumbnails: thumbs, description, totalTracks: tracks.length, tracks }
  }

  async function getArtist(browseIdOrUrl, options = {}) {
    const browseId = extractBrowseId(browseIdOrUrl)
    if (!browseId) throw new Error("Invalid artist browseId or URL")
    const res = await apiRequest("browse", { browseId }, options)
    const hdr = res.header?.musicImmersiveHeaderRenderer
    const name = hdr?.title?.runs?.[0]?.text
    const description = hdr?.description?.runs?.map(r => r.text).join("") || null
    const thumbs = hdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const sections = res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []
    const topSongs = [], albums = [], singles = [], videos = [], similarArtists = []
    for (const s of sections) {
      if (s.musicShelfRenderer) {
        for (const it of s.musicShelfRenderer.contents || []) {
          const parsed = parseResponsiveItem(it)
          if (parsed) topSongs.push(parsed)
        }
      } else if (s.musicCarouselShelfRenderer) {
        const title = (s.musicCarouselShelfRenderer.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.map(r => r.text).join("") || "").toLowerCase()
        for (const it of s.musicCarouselShelfRenderer.contents || []) {
          const twoRow = it.musicTwoRowItemRenderer
          if (!twoRow) continue
          const itThumbs = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
          const obj = { title: twoRow.title?.runs?.[0]?.text, subtitle: twoRow.subtitle?.runs?.map(r => r.text).join("") || "", browseId: twoRow.navigationEndpoint?.browseEndpoint?.browseId || null, videoId: twoRow.navigationEndpoint?.watchEndpoint?.videoId || null, thumbnail: itThumbs.length ? itThumbs[itThumbs.length - 1].url : null }
          if (title.includes("album")) albums.push(obj)
          else if (title.includes("single") || title.includes("ep")) singles.push(obj)
          else if (title.includes("video")) videos.push(obj)
          else if (title.includes("fans might") || title.includes("similar")) similarArtists.push(obj)
        }
      }
    }
    return { browseId, name, description, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null, thumbnails: thumbs, topSongs, albums, singles, videos, similarArtists }
  }

  async function getPlaylist(browseIdOrUrl, options = {}) {
    const browseId = extractBrowseId(browseIdOrUrl)
    if (!browseId) throw new Error("Invalid playlist browseId or URL")
    const res = await apiRequest("browse", { browseId }, options)
    const tc = res.contents?.twoColumnBrowseResultsRenderer
    const hdr = tc?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer
    const title = hdr?.title?.runs?.[0]?.text
    const subtitle = hdr?.subtitle?.runs?.map(r => r.text).join("") || ""
    const secondSubtitle = hdr?.secondSubtitle?.runs?.map(r => r.text).join("") || ""
    const description = hdr?.description?.musicDescriptionShelfRenderer?.description?.runs?.map(r => r.text).join("") || null
    const thumbs = hdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
    const rawTracks = tc?.secondaryContents?.sectionListRenderer?.contents?.[0]?.musicPlaylistShelfRenderer?.contents || []
    const tracks = []
    rawTracks.forEach((item, idx) => {
      const ir = item.musicResponsiveListItemRenderer
      if (!ir) return
      const itThumbs = ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
      tracks.push({
        position: idx + 1,
        title: ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text,
        videoId: ir.playlistItemData?.videoId,
        artists: ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.filter(r => r.navigationEndpoint?.browseEndpoint?.browseId).map(r => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId })) || [],
        duration: ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || null,
        thumbnail: itThumbs.length ? itThumbs[itThumbs.length - 1].url : null
      })
    })
    return { browseId, title, subtitle, secondSubtitle, description, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null, thumbnails: thumbs, totalTracks: tracks.length, tracks }
  }

  async function getCharts(country = "US", options = {}) {
    const res = await apiRequest("browse", { browseId: "FEmusic_charts" }, options)
    const sections = res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []
    const topArtists = []
    sections.forEach(s => {
      const carousel = s.musicCarouselShelfRenderer
      if (!carousel) return
      const title = (carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.map(r => r.text).join("") || "").toLowerCase()
      if (!title.includes("artist")) return
      ;(carousel.contents || []).forEach((it, idx) => {
        const twoRow = it.musicTwoRowItemRenderer
        const ir = it.musicResponsiveListItemRenderer
        if (twoRow) {
          const thumbs = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
          topArtists.push({ rank: idx + 1, name: twoRow.title?.runs?.[0]?.text, subscribers: twoRow.subtitle?.runs?.map(r => r.text).join("") || "", browseId: twoRow.navigationEndpoint?.browseEndpoint?.browseId || null, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null })
        } else if (ir) {
          const thumbs = ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
          topArtists.push({ rank: idx + 1, name: ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text, subscribers: ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map(r => r.text).join("") || "", browseId: ir.navigationEndpoint?.browseEndpoint?.browseId || null, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null })
        }
      })
    })
    return { country, topArtists }
  }

  async function getExplore(options = {}) {
    const res = await apiRequest("browse", { browseId: "FEmusic_explore" }, options)
    const sections = res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || []
    const categories = []
    sections.forEach(s => {
      const carousel = s.musicCarouselShelfRenderer
      if (!carousel) return
      const title = carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.map(r => r.text).join("")
      const items = []
      ;(carousel.contents || []).forEach(it => {
        const twoRow = it.musicTwoRowItemRenderer
        if (!twoRow) return
        const thumbs = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || []
        items.push({ title: twoRow.title?.runs?.[0]?.text, subtitle: twoRow.subtitle?.runs?.map(r => r.text).join("") || "", browseId: twoRow.navigationEndpoint?.browseEndpoint?.browseId || null, videoId: twoRow.navigationEndpoint?.watchEndpoint?.videoId || null, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null })
      })
      if (title && items.length) categories.push({ title, items })
    })
    return { totalCategories: categories.length, categories }
  }

  async function getThumbnail(urlOrId, options = {}) {
    const videoId = extractVideoId(urlOrId)
    const browseId = !videoId ? extractBrowseId(urlOrId) : null
    if (!videoId && !browseId) throw new Error("Invalid YouTube Music video ID, browse ID, or URL")
    let title = ""
    let rawThumbnail = null
    let allThumbnails = []
    if (videoId) {
      const track = await getTrack(videoId, options)
      title = track.title || videoId
      rawThumbnail = track.thumbnail
      allThumbnails = track.thumbnails || []
    } else if (browseId.startsWith("MPREb_")) {
      const album = await getAlbum(browseId, options)
      title = album.title || browseId
      rawThumbnail = album.thumbnail
      allThumbnails = album.thumbnails || []
    } else if (browseId.startsWith("UC")) {
      const artist = await getArtist(browseId, options)
      title = artist.name || browseId
      rawThumbnail = artist.thumbnail
      allThumbnails = artist.thumbnails || []
    } else if (browseId.startsWith("VL")) {
      const playlist = await getPlaylist(browseId, options)
      title = playlist.title || browseId
      rawThumbnail = playlist.thumbnail
      allThumbnails = playlist.thumbnails || []
    }
    let ultraHd = rawThumbnail, hd = rawThumbnail, medium = rawThumbnail, small = rawThumbnail
    if (rawThumbnail && rawThumbnail.includes("googleusercontent.com")) {
      ultraHd = rawThumbnail.replace(/=w\d+-h\d+.*$/, "=w1200-h1200-l90-rj")
      hd = rawThumbnail.replace(/=w\d+-h\d+.*$/, "=w544-h544-l90-rj")
      medium = rawThumbnail.replace(/=w\d+-h\d+.*$/, "=w226-h226-l90-rj")
      small = rawThumbnail.replace(/=w\d+-h\d+.*$/, "=w120-h120-l90-rj")
    } else if (videoId) {
      ultraHd = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
      hd = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      medium = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
      small = `https://i.ytimg.com/vi/${videoId}/default.jpg`
    }
    const selectedQuality = (options.quality || "ultra_hd").toLowerCase()
    const selectedUrl = selectedQuality === "small" ? small : selectedQuality === "medium" ? medium : selectedQuality === "hd" ? hd : ultraHd
    return { id: videoId || browseId, title, quality: selectedQuality, url: selectedUrl, sizes: { ultraHd, hd, medium, small }, allThumbnails }
  }

  const send = handler => async (req, res) => {
    try {
      const data = await handler(req)
      res.json({ status: true, creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)", data })
    } catch (e) {
      res.status(500).json({ status: false, creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)", error: e.message })
    }
  }

  const getOptions = req => ({
    filter: req.query.filter || "all",
    cookie: req.query.cookie,
    cookies: req.query.cookies,
    lyrics: req.query.lyrics === "true",
    queue: req.query.queue === "true",
    related: req.query.related === "true",
    quality: req.query.quality,
    format: req.query.format
  })

  app.get("/ytmusic/search", send(req => search(req.query.q || req.query.query, getOptions(req))))
  app.get("/ytmusic/track", send(req => getTrack(req.query.url || req.query.id || req.query.q, getOptions(req))))
  app.get("/ytmusic/lyrics", send(req => getLyrics(req.query.url || req.query.id || req.query.q, getOptions(req))))
  app.get("/ytmusic/queue", send(req => getQueue(req.query.url || req.query.id, getOptions(req))))
  app.get("/ytmusic/album", send(req => getAlbum(req.query.url || req.query.id, getOptions(req))))
  app.get("/ytmusic/artist", send(req => getArtist(req.query.url || req.query.id, getOptions(req))))
  app.get("/ytmusic/playlist", send(req => getPlaylist(req.query.url || req.query.id, getOptions(req))))
  app.get("/ytmusic/charts", send(req => getCharts(req.query.country || "US", getOptions(req))))
  app.get("/ytmusic/explore", send(req => getExplore(getOptions(req))))
  app.get("/ytmusic/thumbnail", send(req => getThumbnail(req.query.url || req.query.id, getOptions(req))))
  app.get("/ytmusic/audio", send(req => getAudioStream(req.query.url || req.query.id || req.query.q, getOptions(req))))
}