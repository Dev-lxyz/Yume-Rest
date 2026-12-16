/*import { gotScraping } from 'got-scraping'

const BEARER_TOKEN = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA'
const QUERY_ID = 'tmhPpO5sDermwYmq3h034A'

const FEATURES = {
  "creator_subscriptions_tweet_preview_api_enabled": true,
  "tweetypie_unmention_optimization_enabled": true,
  "responsive_web_edit_tweet_api_enabled": true,
  "graphql_is_translatable_rweb_tweet_is_translatable_enabled": true,
  "view_counts_everywhere_api_enabled": true,
  "longform_notetweets_consumption_enabled": true,
  "responsive_web_twitter_article_tweet_consumption_enabled": true,
  "tweet_awards_web_tipping_enabled": false,
  "freedom_of_speech_not_reach_fetch_enabled": true,
  "standardized_nudges_misinfo": true,
  "tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled": true,
  "rweb_video_timestamps_enabled": true,
  "longform_notetweets_rich_text_read_enabled": true,
  "longform_notetweets_inline_media_enabled": true,
  "responsive_web_graphql_exclude_directive_enabled": true,
  "verified_phone_label_enabled": false,
  "responsive_web_graphql_skip_user_profile_image_extensions_enabled": false,
  "responsive_web_graphql_timeline_navigation_enabled": true,
  "responsive_web_enhance_cards_enabled": false
}

function parseTweetUrl(input) {
  const match = String(input).match(/status\/(\d+)/)
  if (match) return match[1]
  if (/^\d+$/.test(input)) return input
  return null
}

async function obtenerGuestToken() {
  const res = await gotScraping({
    url: 'https://api.twitter.com/1.1/guest/activate.json',
    method: 'POST',
    headers: { 'Authorization': `Bearer ${BEARER_TOKEN}` },
    responseType: 'json',
    retry: { limit: 2 }
  })
  return res.body.guest_token
}

function makeHeaders(guestToken) {
  return {
    'Authorization': `Bearer ${BEARER_TOKEN}`,
    'x-guest-token': guestToken,
    'x-twitter-active-user': 'yes',
    'x-twitter-client-language': 'es'
  }
}

async function fetchTweetRaw(tweetId, guestToken) {
  const params = new URLSearchParams({
    variables: JSON.stringify({ tweetId, withCommunity: true, includePromotedContent: true, withVoice: true }),
    features: JSON.stringify(FEATURES)
  })

  const res = await gotScraping({
    url: `https://api.x.com/graphql/${QUERY_ID}/TweetResultByRestId?${params}`,
    headers: makeHeaders(guestToken),
    responseType: 'json',
    retry: { limit: 2 }
  })

  return res.body?.data?.tweetResult?.result
}

// ---------- Helpers ----------

function formatearDuracion(ms) {
  if (!ms && ms !== 0) return null
  const totalSeg = Math.floor(ms / 1000)
  const min = Math.floor(totalSeg / 60)
  const seg = totalSeg % 60
  return `${min}:${String(seg).padStart(2, '0')}`
}

function formatearBitrate(bitrate) {
  if (!bitrate && bitrate !== 0) return null
  return `${(bitrate / 1_000_000).toFixed(2)} Mbps`
}

function calcularResolucion(media) {
  const w = media?.original_info?.width
  const h = media?.original_info?.height
  if (!w || !h) return null
  return { ancho: w, alto: h, aspecto: (w / h).toFixed(2) }
}

function formatearNumero(n) {
  if (n === undefined || n === null) return null
  return n.toLocaleString('es-ES')
}

// ---------- Extracción ----------

function extraerVideos(tweetResult) {
  const legacy = tweetResult?.legacy || tweetResult?.tweet?.legacy
  if (!legacy?.extended_entities?.media) return []

  const videos = []
  for (const media of legacy.extended_entities.media) {
    if (media.type !== 'video' && media.type !== 'animated_gif') continue

    const variantesMp4 = (media.video_info?.variants || [])
      .filter(v => v.content_type === 'video/mp4')
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))

    if (!variantesMp4.length) continue

    const mejor = variantesMp4[0]
    const resolucion = calcularResolucion(media)

    videos.push({
      tipo: media.type,
      url: mejor.url,
      bitrate: mejor.bitrate,
      bitrateLegible: formatearBitrate(mejor.bitrate),
      thumbnail: media.media_url_https,
      duracionMs: media.video_info?.duration_millis,
      duracionLegible: formatearDuracion(media.video_info?.duration_millis),
      resolucion,
      calidadesDisponibles: variantesMp4.map(v => ({
        bitrate: v.bitrate,
        bitrateLegible: formatearBitrate(v.bitrate),
        url: v.url
      })),
      vistasVideo: media.mediaStats?.viewCount ?? null
    })
  }
  return videos
}

function extraerHashtagsYMenciones(legacy) {
  const entities = legacy?.entities || {}
  return {
    hashtags: (entities.hashtags || []).map(h => `#${h.text}`),
    menciones: (entities.user_mentions || []).map(m => `@${m.screen_name}`),
    urls: (entities.urls || []).map(u => u.expanded_url).filter(Boolean)
  }
}

function extraerInfo(tweetResult, tweetId) {
  const legacy = tweetResult?.legacy || tweetResult?.tweet?.legacy

  // ← FIX: buscar core en ambos niveles
  const userResult = tweetResult?.core?.user_results?.result
                  || tweetResult?.tweet?.core?.user_results?.result

  const author = userResult?.legacy
  const { hashtags, menciones, urls } = extraerHashtagsYMenciones(legacy)

  return {
    autor:           author?.screen_name   || null,
    nombre:          author?.name          || null,
    avatar:          author?.profile_image_url_https || null,
    autorVerificado: userResult?.is_blue_verified ?? author?.verified ?? false,
    autorSeguidores: formatearNumero(author?.followers_count),
    autorSiguiendo:  formatearNumero(author?.friends_count),
    autorBio:        author?.description   || null,
    autorUbicacion:  author?.location      || null,

    texto:       legacy?.full_text,
    idioma:      legacy?.lang,
    fecha:       legacy?.created_at,
    urlTweet:    `https://x.com/${author?.screen_name}/status/${tweetId}`,
    esRetweet:   !!legacy?.retweeted_status_result,
    esRespuesta: !!legacy?.in_reply_to_status_id_str,
    hashtags,
    menciones,
    urlsEnlazadas: urls,

    likes:    formatearNumero(legacy?.favorite_count),
    retweets: formatearNumero(legacy?.retweet_count),
    citas:    formatearNumero(legacy?.quote_count),
    replies:  formatearNumero(legacy?.reply_count),
    vistas:   formatearNumero(tweetResult?.views?.count),

    raw: {
      likes:    legacy?.favorite_count,
      retweets: legacy?.retweet_count,
      citas:    legacy?.quote_count,
      replies:  legacy?.reply_count,
      vistas:   tweetResult?.views?.count ? Number(tweetResult.views.count) : null
    }
  }
}

async function descargarBuffer(url) {
  const res = await gotScraping({ url, responseType: 'buffer', timeout: { request: 120000 } })
  return res.body
}

async function descargarAvatar(url) {
  if (!url) return null
  try {
    const res = await gotScraping({ url, responseType: 'buffer', timeout: { request: 10000 } })
    if (res.body.length > 500) return res.body
  } catch {}
  return null
}

// ---------- API pública ----------

export async function twitterDescargar(urlOId) {
  const tweetId = parseTweetUrl(urlOId)
  if (!tweetId) throw new Error('No se pudo extraer el ID del tweet')

  const guestToken = await obtenerGuestToken()
  const result = await fetchTweetRaw(tweetId, guestToken)
  if (!result) throw new Error('Tweet no encontrado o es privado')

  const info = extraerInfo(result, tweetId)
  const videos = extraerVideos(result)
  const avatarBuffer = await descargarAvatar(info.avatar)

  const buffers = []
  for (const v of videos) {
    const buf = await descargarBuffer(v.url)
    buffers.push({
      buffer: buf,
      tipo: v.tipo,
      bitrate: v.bitrate,
      bitrateLegible: v.bitrateLegible,
      duracionMs: v.duracionMs,
      duracionLegible: v.duracionLegible,
      resolucion: v.resolucion,
      thumbnail: v.thumbnail
    })
  }

  return {
    id: tweetId,
    ...info,
    avatarBuffer,
    videos: buffers,
    cantidadVideos: buffers.length,
    tieneVideo: buffers.length > 0
  }
}

export async function twitterInfo(urlOId) {
  const tweetId = parseTweetUrl(urlOId)
  if (!tweetId) throw new Error('No se pudo extraer el ID del tweet')

  const guestToken = await obtenerGuestToken()
  const result = await fetchTweetRaw(tweetId, guestToken)
  if (!result) throw new Error('Tweet no encontrado o es privado')

  const info = extraerInfo(result, tweetId)
  const videos = extraerVideos(result)

  return {
    id: tweetId,
    ...info,
    videos,
    cantidadVideos: videos.length,
    tieneVideo: videos.length > 0
  }
}

export async function twitterVideoUrl(urlOId) {
  const tweetId = parseTweetUrl(urlOId)
  if (!tweetId) throw new Error('No se pudo extraer el ID del tweet')

  const guestToken = await obtenerGuestToken()
  const result = await fetchTweetRaw(tweetId, guestToken)
  if (!result) throw new Error('Tweet no encontrado o es privado')

  const videos = extraerVideos(result)
  if (!videos.length) return null
  return videos[0].url
}*/