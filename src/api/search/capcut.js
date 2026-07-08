const axios = require('axios')

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Referer': 'https://www.capcut.com/',
  'Origin': 'https://www.capcut.com',
}

// ─── Formatear duración ───────────────────────────────────────
function formatDuration(ms) {
  if (!ms) return null
  const totalSec = Math.floor(ms / 1000)
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

// ─── Core ─────────────────────────────────────────────────────
async function searchCapCut(keyword, count = 20, cursor = 0) {
  const { data } = await axios.get(
    'https://www.capcut.com/api/common/v1/search',
    {
      params: {
        keyword,
        count,
        cursor,
        search_type: 'video',
        language: 'en',
        region: 'US',
      },
      headers: HEADERS,
      timeout: 15000,
    }
  )

  const items = data?.data?.list || data?.list || data?.items || []

  return {
    cursor: data?.data?.cursor || data?.cursor || null,
    hasMore: data?.data?.has_more || data?.has_more || false,
    total: items.length,
    items: items.map(item => {
      const video = item?.video_info || item?.video || item
      const author = item?.author_info || item?.author || item?.user || {}
      const stats = item?.statistics || item?.stats || {}

      return {
        id: item?.item_id || item?.id || null,
        title: item?.desc || item?.title || item?.name || null,
        cover: item?.cover || item?.thumbnail || video?.cover || null,
        duration: formatDuration(video?.duration || item?.duration),
        durationMs: video?.duration || item?.duration || null,
        download: video?.play_addr?.url_list?.[0] || video?.download_addr?.url_list?.[0] || video?.url || null,
        author: {
          id: author?.uid || author?.user_id || null,
          username: author?.unique_id || author?.username || null,
          nickname: author?.nickname || author?.name || null,
          avatar: author?.avatar_thumb?.url_list?.[0] || author?.avatar || null,
        },
        stats: {
          views: stats?.play_count || stats?.views || null,
          likes: stats?.digg_count || stats?.likes || null,
          comments: stats?.comment_count || stats?.comments || null,
          shares: stats?.share_count || stats?.shares || null,
          downloads: stats?.download_count || stats?.downloads || null,
        },
        link: item?.item_id
          ? `https://www.capcut.com/video/${item.item_id}`
          : null,
        createTime: item?.create_time
          ? new Date(item.create_time * 1000).toISOString()
          : null,
      }
    }),
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /search/capcut?q=gaming&count=20&cursor=0
  app.get('/search/capcut', async (req, res) => {
    try {
      const { q, count = '20', cursor = '0' } = req.query

      if (!q)
        return res.status(400).json({ status: false, message: 'Falta ?q=' })

      const lim = Math.min(parseInt(count) || 20, 50)
      const result = await searchCapCut(q, lim, parseInt(cursor) || 0)

      return res.json({
        status: true,
        query: q,
        ...result,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}