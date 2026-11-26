const axios = require('axios')

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36'

  const ins = axios.create({
    headers: {
      'user-agent': UA,
      accept: 'application/json, text/javascript, */*; q=0.01',
      'x-requested-with': 'XMLHttpRequest',
      'x-app-version': 'a9be8f4',
      'x-pinterest-appstate': 'active',
      referer: 'https://www.pinterest.com/'
    },
    timeout: 20000
  })

  function clean(value) {
    return String(value || '')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u003d/gi, '=')
      .replace(/\\u002f/gi, '/')
      .replace(/\\u003a/gi, ':')
      .replace(/\\u002e/gi, '.')
      .replace(/\\u0025/gi, '%')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&')
      .replace(/\\/g, '')
    }

  function getVideo(pin) {
    const lists = [
      pin?.videos?.video_list,
      pin?.story_pin_data?.pages?.[0]?.blocks?.[0]?.video?.video_list,
      pin?.video?.video_list
    ]

    for (const list of lists) {
      if (!list) continue

      const preferred = [
        'V_HLSV4',
        'V_720P',
        'V_480P',
        'V_360P',
        'V_EXP7',
        'V_EXP6'
      ]

      for (const key of preferred) {
        if (list[key]?.url) return list[key]
      }

      const item = Object.values(list).find(v => v?.url)
      if (item) return item
    }

    if (pin?.video?.url) return pin.video
    return null
  }

  function getImage(pin) {
    const imgs = pin?.images || {}
    return imgs.orig?.url || imgs['736x']?.url || imgs['474x']?.url || null
  }

  function getAuthor(pin) {
    const p = pin?.pinner || {}

    return {
      name: p.full_name || p.name || null,
      username: p.username || null,
      id: p.id || null,
      image: p.image_small_url || p.image_large_url || p.profile_image || null,
      url: p.username ? `https://www.pinterest.com/${p.username}/` : null
    }
  }

  function getDate(pin) {
    const date = pin?.created_at || pin?.createdAt || pin?.publish_date || pin?.published_at || null

    if (!date) return null

    if (typeof date === 'number') {
      return new Date(date > 1e12 ? date : date * 1000).toISOString()
    }

    const parsed = Date.parse(date)
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : date
  }

  async function getSize(url) {
    if (!url || /\.m3u8(?:\?|$)/i.test(url)) return null

    try {
      const r = await axios.head(url, {
        headers: { 'user-agent': UA },
        timeout: 8000,
        maxRedirects: 5
      })

      const size = Number(r.headers['content-length'])
      return size > 0 ? size : null
    } catch {
      return null
    }
  }

  function formatSize(bytes) {
    if (!bytes) return null
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
  }

  function normalize(pin, index) {
    const video = getVideo(pin)
    const videoUrl = video?.url ? clean(video.url) : null
    const id = String(pin?.id || pin?.pin_id || `pin_${index}`)

    return {
      id,
      type: videoUrl ? 'video' : 'image',
      title: pin?.grid_title || pin?.title || pin?.alt_text || null,
      description: pin?.description || pin?.rich_summary?.description || null,
      date: getDate(pin),
      likes: pin?.reaction_count ?? pin?.like_count ?? pin?.likes ?? null,
      saves: pin?.save_count ?? pin?.repin_count ?? null,
      author: getAuthor(pin),
      duration: video?.duration || video?.duration_ms || null,
      width: video?.width || video?.metadata?.width || null,
      height: video?.height || video?.metadata?.height || null,
      images: {
        orig: getImage(pin),
        '736x': pin?.images?.['736x']?.url || null,
        '474x': pin?.images?.['474x']?.url || null
      },
      video_url: videoUrl,
      dl: videoUrl,
      size_bytes: null,
      size: null,
      url: pin?.id
        ? `https://www.pinterest.com/pin/${id.replace(/^e1_/, '').split('_')[0]}/`
        : null
    }
  }

  async function searchPinterest(query, limit = 10) {
    const sourceUrl = `/search/pins/?q=${encodeURIComponent(query)}`

    const data = {
      options: {
        query,
        scope: 'pins',
        page_size: limit,
        bookmarks: []
      },
      context: {}
    }

    const url = `https://www.pinterest.com/resource/BaseSearchResource/get/?source_url=${encodeURIComponent(sourceUrl)}&data=${encodeURIComponent(JSON.stringify(data))}`

    const r = await ins.get(url)
    const pins = r.data?.resource_response?.data?.results || []

    return pins.map((pin, i) => normalize(pin, i)).filter(x => x.type === 'video')
  }

  async function fallbackSearch(query, limit) {
    const url = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`

    const r = await axios.get(url, {
      headers: {
        'user-agent': UA,
        accept: 'text/html',
        referer: 'https://www.pinterest.com/'
      },
      timeout: 20000
    })

    const html = String(r.data)
      .replace(/\\u0026/gi, '&')
      .replace(/\\u003d/gi, '=')
      .replace(/\\u002f/gi, '/')
      .replace(/\\u003a/gi, ':')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&')

    const matches = html.match(/https?:\/\/[^"'\\\s<>]+?\.(?:mp4|m3u8)(?:\?[^"'\\\s<>]*)?/gi) || []

    const videos = [...new Set(
      matches
        .map(clean)
        .map(url => url.replace(/[),;]+$/, ''))
        .filter(url => /pinimg\.com\/videos\//i.test(url))
    )].slice(0, limit)

    return videos.map((url, i) => ({
      id: `video_${i + 1}`,
      type: 'video',
      title: `${query} - Video ${i + 1}`,
      description: null,
      date: null,
      likes: null,
      saves: null,
      author: {
        name: null,
        username: null,
        id: null,
        image: null,
        url: null
      },
      duration: null,
      width: null,
      height: null,
      images: {
        orig: null,
        '736x': null,
        '474x': null
      },
      video_url: url,
      dl: url,
      size_bytes: null,
      size: null,
      url
    }))
  }

  app.get('/search/pinterestvideo', async (req, res) => {
    const start = Date.now()

    try {
      const query = String(req.query.q || '').trim()
      const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 30)

      if (!query) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?q= (termino de búsqueda)'
        })
      }

      let result
      let method = 'resource'

      try {
        result = await searchPinterest(query, limit)
      } catch {
        method = 'html'
        result = await fallbackSearch(query, limit)
      }

      if (!result.length && method === 'resource') {
        method = 'html'
        result = await fallbackSearch(query, limit)
      }

      // Consultar tamaño de videos MP4 en paralelo
      await Promise.all(result.map(async item => {
        if (!item.dl) return

        const bytes = await getSize(item.dl)
        item.size_bytes = bytes
        item.size = formatSize(bytes)
      }))

      return res.json({
        status: true,
        query,
        method,
        total: result.length,
        speed_ms: Date.now() - start,
        result
      })
    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}