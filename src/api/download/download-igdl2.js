const axios = require('axios')
const cheerio = require('cheerio')
const { XMLParser } = require('fast-xml-parser')
const { wrapper } = require('axios-cookiejar-support')
const { CookieJar } = require('tough-cookie')

// 🔢 Formatear números
const formatNumber = (num) => {
  if (!num && num !== 0) return undefined
  return Number(num).toLocaleString('en-US')
}

// 📦 Convertir bytes a MB
const toMB = (bytes) => {
  if (!bytes) return null
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

// ─── Cliente axios con cookie jar ───────────────────────────
const jar = new CookieJar()
const client = wrapper(axios.create({
  jar,
  withCredentials: true,
  timeout: 20000,
  maxRedirects: 5,
  headers: {
    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'DNT': '1',
    'X-IG-App-ID': '936619743392459',
    'X-ASBD-ID': '198387',
    'X-IG-WWW-Claim': '0',
  }
}))

// ─── Pre-calentar cookies visitando IG primero ──────────────
let cookiesWarmed = false
async function warmCookies() {
  if (cookiesWarmed) return
  try {
    await client.get('https://www.instagram.com/', {
      headers: { Referer: 'https://www.google.com/' }
    })
    cookiesWarmed = true
  } catch {}
}

module.exports = function (app) {

  app.get('/download/igdl/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?url='
        })
      }

      // Normalizar URL
      const cleanUrl = url.split('?')[0].replace(/\/$/, '') + '/'

      // Calentar cookies si es la primera vez
      await warmCookies()

      const response = await client.get(cleanUrl, {
        headers: {
          'Referer': 'https://www.instagram.com/',
          'Origin': 'https://www.instagram.com',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
          'X-CSRFToken': await jar.getCookies('https://www.instagram.com')
            .then(c => c.find(x => x.key === 'csrftoken')?.value || '')
            .catch(() => ''),
        }
      })

      const $ = cheerio.load(response.data)

      let scriptJson = null

      $('script[type="application/json"]').each((_, el) => {
        const content = $(el).html()
        if (content && content.includes('xdt_api__v1__media__shortcode__web_info')) {
          try { scriptJson = JSON.parse(content) } catch {}
        }
      })

      if (!scriptJson) {
        // Resetear cookies y reintentar una vez
        cookiesWarmed = false
        await warmCookies()
        const retry = await client.get(cleanUrl, {
          headers: { 'Referer': 'https://www.instagram.com/' }
        })
        const $2 = cheerio.load(retry.data)
        $2('script[type="application/json"]').each((_, el) => {
          const content = $2(el).html()
          if (content && content.includes('xdt_api__v1__media__shortcode__web_info')) {
            try { scriptJson = JSON.parse(content) } catch {}
          }
        })
      }

      if (!scriptJson) throw new Error('IG bloqueó o cambió estructura — intenta de nuevo')

      const item =
        scriptJson.require?.[0]?.[3]?.[0]?.__bbox?.require?.[0]?.[3]?.[1]?.__bbox?.result?.data
          ?.xdt_api__v1__media__shortcode__web_info?.items?.[0]

      if (!item) throw new Error('Media no encontrada')

      // 🔥 METADATA
      const metadata = {}

      if (item.id) metadata.id = item.id
      if (item.code) metadata.code = item.code
      if (item.caption?.text) metadata.caption = item.caption.text
      if (item.taken_at) metadata.created_at = new Date(item.taken_at * 1000).toLocaleString()
      if (item.like_count) metadata.likes = formatNumber(item.like_count)
      if (item.comment_count) metadata.comments = formatNumber(item.comment_count)

      const views = item.play_count ?? item.video_view_count ?? item.view_count
      if (views) metadata.views = formatNumber(views)

      const shares = item.reshare_count ?? item.share_count
      if (shares) metadata.shares = formatNumber(shares)

      const duration =
        item.video_duration ??
        (item.clips_metadata?.original_sound_info?.duration_in_ms
          ? item.clips_metadata.original_sound_info.duration_in_ms / 1000
          : null)
      if (duration) metadata.duration = duration

      // 👤 AUTHOR
      const author = {}
      if (item.user?.pk) author.id = item.user.pk
      if (item.user?.username) author.username = item.user.username
      author.fullName = item.user?.full_name || item.user?.username || null
      if (item.user?.hd_profile_pic_url_info?.url)
        author.profilePic = item.user.hd_profile_pic_url_info.url
      if (item.user?.is_verified !== undefined)
        author.verified = item.user.is_verified

      // 🎥 VIDEO
      let video = null
      let audio = null

      if (item.video_versions?.length) {
        const best = item.video_versions.sort((a, b) => b.width - a.width)[0]
        video = {
          url: best.url,
          resolution: `${best.width}x${best.height}`,
          hasAudio: true,
          size: toMB(best.filesize),
        }
      }

      // 🔁 DASH fallback
      if (!video && item.video_dash_manifest) {
        const parser = new XMLParser({ ignoreAttributes: false })
        const manifest = parser.parse(item.video_dash_manifest)
        const sets = manifest.MPD?.Period?.AdaptationSet || []
        const arr = Array.isArray(sets) ? sets : [sets]
        let videos = [], audios = []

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
                size: base.bandwidth ? ((base.bandwidth / 8) / (1024 * 1024)).toFixed(2) + ' MB' : null,
              })
            }
            if (set['@_contentType'] === 'audio') {
              audios.push({
                ...base,
                size: base.bandwidth ? ((base.bandwidth / 8) / (1024 * 1024)).toFixed(2) + ' MB' : null,
              })
            }
          })
        })

        video = videos.find((v) => v.quality.includes('720')) ||
          videos.sort((a, b) => b.bandwidth - a.bandwidth)[0]
        if (video) video.hasAudio = false
        audio = audios.sort((a, b) => b.bandwidth - a.bandwidth)[0] || null
      }

      // 🖼️ CARRUSEL
      if (item.carousel_media?.length) {
        const medias = item.carousel_media.map((m) => {
          if (m.video_versions?.length) {
            const best = m.video_versions.sort((a, b) => b.width - a.width)[0]
            return {
              type: 'video',
              url: best.url,
              resolution: `${best.width}x${best.height}`,
              size: toMB(best.filesize),
            }
          }
          const img = m.image_versions2?.candidates?.[0]
          return {
            type: 'image',
            url: img?.url || null,
            resolution: img ? `${img.width}x${img.height}` : null,
          }
        })

        return res.json({
          status: true,
          type: 'carousel',
          ...(Object.keys(metadata).length && { metadata }),
          ...(Object.keys(author).length && { author }),
          total: medias.length,
          medias,
        })
      }

      // 🖼️ IMAGEN sola
      if (!video && item.image_versions2) {
        return res.json({
          status: true,
          type: 'image',
          ...(Object.keys(metadata).length && { metadata }),
          ...(Object.keys(author).length && { author }),
          images: item.image_versions2.candidates.map((x) => ({
            url: x.url,
            resolution: `${x.width}x${x.height}`,
          })),
        })
      }

      // 🎬 VIDEO
      return res.json({
        status: true,
        type: 'video',
        ...(Object.keys(metadata).length && { metadata }),
        ...(Object.keys(author).length && { author }),
        media: {
          ...(video && { video }),
          ...(audio && { audio }),
          ...(item.image_versions2?.candidates && {
            thumbnails: item.image_versions2.candidates.map((x) => ({
              url: x.url,
              resolution: `${x.width}x${x.height}`,
            })),
          }),
        },
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}*/