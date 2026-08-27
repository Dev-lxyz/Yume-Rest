module.exports = function (app) {

  const axios = require('axios')
  const { CookieJar } = require('tough-cookie')
  const { wrapper } = require('axios-cookiejar-support')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  async function tiktokSearch(query, count = 10, offset = 0) {
    if (!query) throw new Error('Query requerido')

    const jar = new CookieJar()
    const client = wrapper(axios.create({
      jar,
      withCredentials: true,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not/A)Brand";v="24"',
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': '"Windows"',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none'
      },
      timeout: 30000
    }))

    // warmup para obtener cookies de sesion
    await client.get(`https://www.tiktok.com/search?q=${encodeURIComponent(query).replace(/%20/g, '+')}`)
      .catch(() => null)

    // esperar un poco como lo haría un navegador real
    await new Promise(r => setTimeout(r, 2000))

    const params = new URLSearchParams({
      aid: '1988',
      app_language: 'en',
      app_name: 'tiktok_web',
      channel: 'en',
      cookie_enabled: 'true',
      device_platform: 'web_pc',
      from_page: 'search',
      keyword: query,
      offset: String(offset),
      count: String(count),
      search_source: 'normal',
      region: 'US',
      browser_language: 'en-US',
      browser_platform: 'Win32',
      browser_online: 'true',
      screen_height: '1080',
      screen_width: '1920',
      tz_name: 'America/New_York'
    })

    const { data } = await client.get(
      `https://www.tiktok.com/api/search/general/full/?${params.toString()}`,
      {
        headers: {
          accept: 'application/json, text/plain, */*',
          referer: `https://www.tiktok.com/search?q=${encodeURIComponent(query)}`,
          'Sec-Fetch-Site': 'same-origin',
          'Sec-Fetch-Mode': 'cors',
          'Sec-Fetch-Dest': 'empty'
        }
      }
    )

    if (!data || data.status_code !== 0 || !data.data) {
      throw new Error(data?.status_msg || 'No se encontraron resultados')
    }

    const videos = data.data
      .filter(entry => entry.item && entry.type === 1)
      .map(entry => {
        const item = entry.item
        return {
          id: item.id,
          title: (item.desc || '').trim(),
          createTime: item.createTime,
          author: {
            id: item.author?.id,
            username: item.author?.uniqueId,
            nickname: item.author?.nickname,
            avatar: item.author?.avatar
          },
          video: {
            duration: item.video?.duration,
            ratio: item.video?.ratio,
            cover: item.video?.cover,
            dynamicCover: item.video?.dynamicCover,
            playAddr: item.video?.playAddr,
            downloadAddr: item.video?.downloadAddr
          },
          music: {
            title: item.music?.title,
            author: item.music?.author,
            playUrl: item.music?.playUrl,
            cover: item.music?.cover
          },
          stats: {
            plays: item.stats?.playCount,
            likes: item.stats?.diggCount,
            comments: item.stats?.commentCount,
            shares: item.stats?.shareCount,
            collects: item.stats?.collectCount
          },
          authorStats: {
            followers: item.authorStats?.followerCount,
            following: item.authorStats?.followingCount,
            totalVideos: item.authorStats?.videoCount
          }
        }
      })

    return {
      query,
      total: videos.length,
      hasMore: data.has_more === 1,
      results: videos
    }
  }

  app.get('/search/tiktok1', async (req, res) => {
    try {
      const { q, count, offset } = req.query

      if (!q) {
        return res.json({
          status: false,
          error: 'Falta parametro ?q='
        })
      }

      const result = await tiktokSearch(
        q,
        Math.min(parseInt(count) || 10, 30),
        parseInt(offset) || 0
      )

      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}
