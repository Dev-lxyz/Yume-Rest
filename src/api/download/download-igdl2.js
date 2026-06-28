module.exports = function (app) {

  const axios = require('axios')
  const cheerio = require('cheerio')
  const { XMLParser } = require('fast-xml-parser')

  function fmt(n) {
    if (n === null || n === undefined) return null
    return n.toLocaleString('de-DE')
  }

  const igHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
    'cache-control': 'max-age=0',
    'dpr': '2',
    'viewport-width': '980',
    'sec-ch-ua': '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-ch-ua-platform-version': '"15.0.0"',
    'sec-ch-ua-model': '"25028RN03A"',
    'sec-ch-ua-full-version-list': '"Chromium";v="136.0.7103.125", "Google Chrome";v="136.0.7103.125", "Not.A/Brand";v="99.0.0.0"',
    'sec-ch-prefers-color-scheme': 'light',
    'dnt': '1',
    'upgrade-insecure-requests': '1',
    'sec-fetch-site': 'same-origin',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-user': '?1',
    'sec-fetch-dest': 'document',
    'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'priority': 'u=0, i'
  }

  function getScriptItem(html) {
    const $ = cheerio.load(html)
    let scriptJson = null

    $('script').each((_, el) => {
      const content = $(el).html() || ''
      if (
        content.includes('xdt_api__v1__media__shortcode__web_info') ||
        content.includes('shortcode_media')
      ) {
        try { scriptJson = JSON.parse(content) } catch (_) {}
      }
    })

    if (!scriptJson) throw new Error('Script no encontrado, IG cambió estructura o IP bloqueada.')

    const item =
      scriptJson.require?.[0]?.[3]?.[0]?.__bbox?.require?.[0]?.[3]?.[1]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0] ||
      scriptJson.require?.[0]?.[3]?.[0]?.__bbox?.require?.[0]?.[3]?.[0]?.__bbox?.result?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0] ||
      scriptJson?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0] ||
      scriptJson?.items?.[0]

    if (!item) throw new Error('Item no encontrado, estructura de IG cambió.')
    return item
  }

  async function parsePost(targetUrl) {
    try {
      const response = await axios.get(targetUrl, { headers: igHeaders, timeout: 10000 })
      const item = getScriptItem(response.data)

      const isSlide = item.carousel_media && item.carousel_media.length > 0
      const isVideo = !!item.video_dash_manifest

      const meta = {
        id: item.id || null,
        shortcode: item.code || null,
        title: item.caption?.text || null,
        date: item.taken_at
          ? new Date(item.taken_at * 1000).toLocaleString('es-ES', {
              weekday: 'long', year: 'numeric', month: 'long',
              day: 'numeric', hour: '2-digit', minute: '2-digit',
              second: '2-digit', hour12: true
            })
          : null,
        hosting: 'instagram.com',
        source: targetUrl
      }

      const author = {
        id: item.user?.pk || null,
        username: item.user?.username || null,
        fullName: item.user?.full_name || null,
        profilePic: item.user?.hd_profile_pic_url_info?.url || item.user?.profile_pic_url || null,
        verified: item.user?.is_verified || false,
        isPrivate: item.user?.is_private || false,
        followers: fmt(item.user?.follower_count ?? null),
        following: fmt(item.user?.following_count ?? null),
        posts: fmt(item.user?.media_count ?? null)
      }

      const stats = {
        likes: fmt(item.like_count ?? null),
        comments: fmt(item.comment_count ?? null),
        views: fmt(item.play_count ?? item.view_count ?? null),
        shares: fmt(item.reshare_count ?? null),
        duration: item.video_duration ? `${Math.floor(item.video_duration / 60)}m ${Math.floor(item.video_duration % 60)}s` : null
      }

      let media = {}

      if (isSlide) {
        media.type = 'slide'
        media.total_slides = item.carousel_media.length
        media.thumbnail = item.image_versions2?.candidates?.[0]?.url || null
        media.slides = item.carousel_media.map((s, i) => ({
          index: i + 1,
          slide_id: s.id,
          images: (s.image_versions2?.candidates || []).map(img => ({
            url: img.url,
            resolution: `${img.width}x${img.height}`
          })),
          videos: (s.video_versions || []).map(v => ({
            url: v.url,
            resolution: `${v.width}x${v.height}`
          }))
        }))

      } else if (isVideo) {
        const parser = new XMLParser({ ignoreAttributes: false })
        const manifest = parser.parse(item.video_dash_manifest)
        const period = manifest.MPD?.Period
        if (!period) throw new Error('Tag Period no encontrado en el manifest.')

        const adaptationSets = Array.isArray(period.AdaptationSet) ? period.AdaptationSet : [period.AdaptationSet]
        let videoTracks = []
        let audioTracks = []

        adaptationSets.forEach(set => {
          if (!set) return
          const reps = Array.isArray(set.Representation) ? set.Representation : [set.Representation]
          reps.forEach(rep => {
            if (!rep) return
            const track = {
              url: rep.BaseURL,
              bandwidth: parseInt(rep['@_bandwidth']) || 0,
              codecs: rep['@_codecs'] || '',
              mimeType: rep['@_mimeType'] || ''
            }
            if (set['@_contentType'] === 'video') {
              videoTracks.push({ ...track, resolution: `${rep['@_width']}x${rep['@_height']}`, quality: rep['@_FBQualityLabel'] || '' })
            } else if (set['@_contentType'] === 'audio') {
              audioTracks.push(track)
            }
          })
        })

        videoTracks.sort((a, b) => b.bandwidth - a.bandwidth)

        media.type = 'video'
        media.thumbnail = item.image_versions2?.candidates?.[0]?.url || null
        media.videos = videoTracks
        media.audios = audioTracks

      } else {
        media.type = 'image'
        media.thumbnail = item.image_versions2?.candidates?.[0]?.url || null
        media.images = (item.image_versions2?.candidates || []).map(img => ({
          url: img.url,
          resolution: `${img.width}x${img.height}`
        }))
      }

      return { success: true, ...meta, author, stats, media }

    } catch (error) {
      throw new Error(`Error: ${error.message}`)
    }
  }

  app.get('/download/igdl/v2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res.json({ status: false, error: 'Falta parametro ?url=' })
      }

      const result = await parsePost(url)
      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}