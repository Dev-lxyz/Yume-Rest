module.exports = function (app) {

  const axios = require('axios')

  // Formato tipo "DD/MM/YYYY • H:MM AM/PM"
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

  // Formato tipo "10/14/2026 • 4:27:33 PM" (para music_info)
  function formatMusicDate(ts) {
    if (!ts) return null
    const d = new Date(ts * 1000)
    const date = d.toLocaleDateString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric'
    })
    const time = d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    })
    return `${date} • ${time}`
  }

  // Formato numérico de-DE → "304.332"
  function formatNumber(n) {
    if (n === null || n === undefined) return null
    return new Intl.NumberFormat('de-DE').format(n)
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

    // ✅ Search usa `music_info`, no `music` como objeto
    const mi = v.music_info || {}

    return {
      id       : v.video_id,
      title    : v.title || null,
      url,
      date     : formatDate(v.create_time),
      duration : formatDuration(v.duration),
      cover    : v.cover || v.origin_cover || null,
      size     : formatSize(v.size),

      // ✅ Author corregido (search usa .avatar directo, no avatar_thumb.url_list)
      author: {
        id       : v.author?.id || null,
        username : authorId,
        nickname : v.author?.nickname || null,
        avatar   : v.author?.avatar || null
      },

      // ✅ Stats con formato de-DE
      stats: {
        likes    : formatNumber(v.digg_count),
        views    : formatNumber(v.play_count),
        shares   : formatNumber(v.share_count),
        comments : formatNumber(v.comment_count),
        favorites: formatNumber(v.collect_count),
        downloads: formatNumber(v.download_count)
      },

      // ✅ Music info completo y normalizado
      music: {
        id       : mi.id || null,
        title    : mi.title || null,
        author   : mi.author || null,
        album    : mi.album || null,
        original : !!mi.original,
        cover    : mi.cover || null,
        duration : formatDuration(mi.duration),
        date     : formatMusicDate(mi.create_time),
        download : mi.play || null,
        link     : mi.id ? `https://www.tiktok.com/music/-${mi.id}` : null
      },

      download: {
        video    : v.play || null,
        watermark: v.wmplay || null,
        // ✅ En search, `v.music` es un string URL (no objeto)
        audio    : mi.play || (typeof v.music === 'string' ? v.music : null)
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
        // ✅ search devuelve `hasMore` (camelCase); soporta ambas
        hasMore: data.data.hasMore ?? data.data.has_more ?? false,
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