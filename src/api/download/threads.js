const axios = require('axios')
const cheerio = require('cheerio')

module.exports = function (app) {

  function getThreadId(url) {
    let clean = url.split('?')[0].split('&')[0]
    if (clean.includes('/t/')) clean = clean.split('/t/')[1]
    else if (clean.includes('/post/')) clean = clean.split('/post/')[1]
    if (clean.endsWith('/')) clean = clean.slice(0, -1)
    return clean.split('/').pop()
  }

  function getUsername(url) {
    const match = url.match(/threads\.net\/@([^/]+)/)
    return match ? match[1] : null
  }

  function findPostObject(obj, targetCode) {
    if (!obj || typeof obj !== 'object') return null
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const found = findPostObject(item, targetCode)
        if (found) return found
      }
    } else {
      if (obj.code === targetCode) return obj
      for (const key in obj) {
        const found = findPostObject(obj[key], targetCode)
        if (found) return found
      }
    }
    return null
  }

  function getDurationFromUrl(videoUrl) {
    try {
      const urlObj = new URL(videoUrl)
      const efg = urlObj.searchParams.get('efg')
      if (efg) {
        const decoded = Buffer.from(efg, 'base64').toString('utf-8')
        const data = JSON.parse(decoded)
        if (data?.duration_s) return Math.round(data.duration_s) + 's'
      }
    } catch {}
    return null
  }

  function parseMedia(obj, list = [], seenUrls = new Set()) {
    if (!obj || typeof obj !== 'object') return list
    if (Array.isArray(obj)) {
      for (const item of obj) parseMedia(item, list, seenUrls)
    } else {
      if (obj.video_versions && Array.isArray(obj.video_versions)) {
        const best = obj.video_versions[0]
        if (best?.url) {
          const cleanUrl = best.url.replace(/\\/g, '').replace(/&amp;/g, '&')
          if (!seenUrls.has(cleanUrl)) {
            seenUrls.add(cleanUrl)
            let duration = obj.video_duration ? Math.round(obj.video_duration) + 's'
              : obj.duration ? Math.round(obj.duration) + 's' : null
            if (!duration) duration = getDurationFromUrl(cleanUrl)
            list.push({
              type: 'video',
              width: obj.original_width || null,
              height: obj.original_height || null,
              resolution: obj.original_width && obj.original_height
                ? `${obj.original_width}x${obj.original_height}` : 'Best Quality',
              duration,
              url: cleanUrl
            })
          }
        }
      } else if (obj.image_versions2?.candidates && !obj.video_versions) {
        const best = obj.image_versions2.candidates[0]
        if (best?.url) {
          const cleanUrl = best.url.replace(/\\/g, '').replace(/&amp;/g, '&')
          if (!seenUrls.has(cleanUrl)) {
            seenUrls.add(cleanUrl)
            list.push({
              type: 'image',
              width: obj.original_width || best.width || null,
              height: obj.original_height || best.height || null,
              resolution: obj.original_width && obj.original_height
                ? `${obj.original_width}x${obj.original_height}`
                : best.width && best.height ? `${best.width}x${best.height}` : 'Best Quality',
              url: cleanUrl
            })
          }
        }
      }
      for (const key in obj) {
        if (key !== 'video_versions' && key !== 'image_versions2' && key !== 'image_versions') {
          parseMedia(obj[key], list, seenUrls)
        }
      }
    }
    return list
  }

  function extractInfo(postObj) {
    if (!postObj) return {}
    return {
      caption:       postObj.caption?.text || postObj.text || null,
      like_count:    postObj.like_count || null,
      reply_count:   postObj.reply_count || null,
      repost_count:  postObj.repost_count || null,
      taken_at:      postObj.taken_at
        ? new Date(postObj.taken_at * 1000).toISOString() : null,
      author: {
        username:    postObj.user?.username || null,
        full_name:   postObj.user?.full_name || null,
        avatar:      postObj.user?.profile_pic_url || null,
        verified:    postObj.user?.is_verified || false,
        followers:   postObj.user?.follower_count || null,
      }
    }
  }

  app.get('/download/threads', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: 'Falta parametro ?url=' })
      if (!url.includes('threads.')) return res.json({ status: false, message: 'URL debe ser de Threads' })

      const targetUrl = url.replace('threads.com', 'threads.net')
      const code = getThreadId(targetUrl)
      const username = getUsername(targetUrl)

      const response = await axios.get(targetUrl, {
        headers: {
          'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_voiced.html)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
        }
      })

      const $ = cheerio.load(response.data)
      let postObj = null

      $('script[type="application/json"]').each((i, el) => {
        try {
          const json = JSON.parse($(el).text().trim())
          if (!postObj) postObj = findPostObject(json, code)
        } catch {}
      })

      const mediaList = []
      const seenUrls = new Set()

      if (postObj) {
        parseMedia(postObj, mediaList, seenUrls)
      } else {
        $('script[type="application/json"]').each((i, el) => {
          try {
            parseMedia(JSON.parse($(el).text().trim()), mediaList, seenUrls)
          } catch {}
        })
      }

      if (!mediaList.length)
        return res.json({ status: false, error: 'No se encontraron medios en este post' })

      const info = extractInfo(postObj)

      res.json({
        status: true,
        code,
        url: targetUrl,
        post_url: `https://www.threads.net/@${username || info.author?.username}/post/${code}`,
        caption:      info.caption,
        taken_at:     info.taken_at,
        stats: {
          likes:    info.like_count,
          replies:  info.reply_count,
          reposts:  info.repost_count,
        },
        author:       info.author,
        total_media:  mediaList.length,
        medias:       mediaList
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}