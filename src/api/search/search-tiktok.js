module.exports = function (app) {

  const axios = require('axios')

  function formatDate(ts) {
    if (!ts) return null
    const d = new Date(ts * 1000)
    const day = String(d.getDate()).padStart(2, '0')
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const year = d.getFullYear()
    let hours = d.getHours()
    const minutes = String(d.getMinutes()).padStart(2, '0')
    const ampm = hours >= 12 ? 'PM' : 'AM'
    hours = hours % 12 || 12
    return `${day}/${month}/${year} • ${hours}:${minutes} ${ampm}`
  }

  function formatDuration(sec) {
    if (!sec) return null
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  function formatSize(bytes) {
    if (!bytes) return null
    return (bytes / 1048576).toFixed(2) + ' MB'
  }

  function mapVideo(v) {
    const authorId = v.author?.unique_id || 'tiktok'
    const url = `https://www.tiktok.com/@${authorId}/video/${v.video_id}`

    return {
      id       : v.video_id,
      title    : v.title || null,
      url,
      date     : formatDate(v.create_time),
      duration : formatDuration(v.duration),
      cover    : v.cover || v.origin_cover || null,
      size     : formatSize(v.size),

      author: {
        username : authorId,
        nickname : v.author?.nickname || null,
        avatar   : v.author?.avatar_thumb?.url_list?.[0] || null
      },

      stats: {
        likes    : v.digg_count ?? null,
        views    : v.play_count ?? null,
        shares   : v.share_count ?? null,
        comments : v.comment_count ?? null,
        favorites: v.collect_count ?? null,
        downloads: v.download_count ?? null
      },

      music: {
        title   : v.music?.title || null,
        author  : v.music?.author || null,
        cover   : v.music?.cover_medium?.url_list?.[0] || null,
        duration: formatDuration(v.music?.duration),
        link    : v.music?.id ? `https://www.tiktok.com/music/-${v.music.id}` : null
      },

      download: {
        video    : v.play || null,
        watermark: v.wmplay || null,
        audio    : v.music?.play_url?.url_list?.[0] || null
      }
    }
  }

  app.get('/search/tiktok', async (req, res) => {
    try {
      const { q, count, cursor } = req.query

      if (!q) {
        return res.json({
          status: false,
          error: 'Falta parametro ?q='
        })
      }

      const limit = Math.min(Math.max(parseInt(count) || 5, 1), 20)

      const { data } = await axios.get('https://www.tikwm.com/api/feed/search/', {
        params: {
          keywords: q.trim(),
          count: limit,
          cursor: parseInt(cursor) || 0
        },
        timeout: 30000
      })

      if (data.code !== 0 || !data.data?.videos?.length) {
        return res.json({
          status: false,
          error: 'No se encontraron resultados para esta búsqueda'
        })
      }

      const videos = data.data.videos.map(mapVideo)

      res.json({
        status : true,
        query  : q,
        total  : videos.length,
        hasMore: data.data.has_more ?? false,
        cursor : data.data.cursor ?? null,
        data   : videos
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
