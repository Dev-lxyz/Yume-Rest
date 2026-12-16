import axios from 'axios'
import * as cheerio from 'cheerio'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const REFERER = 'https://www.dramaboxdb.com/'

async function getVideoFromEpisode(url) {
  try {
    const { data } = await axios.get(url, {
      timeout: 20000,
      headers: {
        'User-Agent': UA,
        'Referer': REFERER
      }
    })

    const mp4 = data.match(/https?:\/\/[^"' ]+\.mp4[^"' ]*/)
    if (mp4) {
      return {
        type: 'mp4',
        url: mp4[0]
      }
    }

    const m3u8 = data.match(/https?:\/\/[^"' ]+\.m3u8[^"' ]*/)
    if (m3u8) {
      return {
        type: 'm3u8',
        url: m3u8[0]
      }
    }

    return null
  } catch {
    return null
  }
}

async function dramaboxEpisodes(url) {
  const { data: html } = await axios.get(url, {
    timeout: 20000,
    headers: {
      'User-Agent': UA,
      'Referer': REFERER
    }
  })
  const $ = cheerio.load(html)

  const episodes = []

  $('.relatedEpisode_listItem__PNXFG').each((_, el) => {
    const style = $(el).attr('style')
    if (style && style.includes('display:none')) return

    const link = $(el).find('a.relatedEpisode_rightIntro__y7zZA')
    const href = link.attr('href')
    if (!href) return

    episodes.push({
      title: link.find('.relatedEpisode_title__eygbR').text().trim(),
      episode: link.find('.relatedEpisode_pageNum__W_ulP').text().trim(),
      url: 'https://www.dramaboxdb.com' + href
    })
  })

  for (const ep of episodes) {
    ep.video = await getVideoFromEpisode(ep.url)
  }

  return episodes
}

export default function (app) {
  app.get('/dl/dramabox', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta parámetro: url'
        })
      }

      if (!/dramaboxdb\.com/i.test(url)) {
        return res.status(400).json({
          status: false,
          message: 'URL no válida de Dramabox'
        })
      }

      const episodes = await dramaboxEpisodes(url)

      const host = `${req.protocol}://${req.get('host')}`

      const mapped = episodes.map(ep => ({
        ...ep,
        video_public: ep.video
          ? {
              type: ep.video.type,
              stream: `${host}/dl/dramabox/stream?url=${encodeURIComponent(ep.video.url)}`,
              download: `${host}/dl/dramabox/stream?url=${encodeURIComponent(ep.video.url)}&dl=1`
            }
          : null
      }))

      res.json({
        status: true,
        total: mapped.length,
        episodes: mapped
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

  app.get('/dl/dramabox/stream', async (req, res) => {
    try {
      const { url, dl } = req.query

      if (!url) {
        return res.status(400).json({ status: false, message: 'Falta parámetro: url' })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.status(400).json({ status: false, message: 'URL inválida' })
      }

      const headers = {
        'User-Agent': UA,
        'Referer': REFERER,
        'Origin': 'https://www.dramaboxdb.com'
      }

      if (req.headers.range) {
        headers.Range = req.headers.range
      }

      const upstream = await axios.get(url, {
        responseType: 'stream',
        timeout: 60000,
        headers,
        maxRedirects: 5,
        validateStatus: s => s >= 200 && s < 400
      })

      const isM3u8 = /\.m3u8(\?|$)/i.test(url)

      res.setHeader('Content-Type', upstream.headers['content-type'] || (isM3u8 ? 'application/vnd.apple.mpegurl' : 'video/mp4'))

      if (upstream.headers['content-length']) {
        res.setHeader('Content-Length', upstream.headers['content-length'])
      }
      if (upstream.headers['content-range']) {
        res.setHeader('Content-Range', upstream.headers['content-range'])
      }
      if (upstream.headers['accept-ranges']) {
        res.setHeader('Accept-Ranges', upstream.headers['accept-ranges'])
      } else {
        res.setHeader('Accept-Ranges', 'bytes')
      }

      res.status(upstream.status)

      if (dl === '1') {
        const ext = isM3u8 ? 'm3u8' : 'mp4'
        res.setHeader('Content-Disposition', `attachment; filename="dramabox_${Date.now()}.${ext}"`)
      } else {
        res.setHeader('Content-Disposition', 'inline')
      }

      res.setHeader('Cache-Control', 'public, max-age=3600')

      res.on('close', () => {
        if (upstream.data && !upstream.data.destroyed) {
          try { upstream.data.destroy() } catch {}
        }
      })

      upstream.data.pipe(res)

    } catch (e) {
      if (!res.headersSent) {
        res.status(502).json({
          status: false,
          message: e.message
        })
      } else if (!res.writableEnded) {
        try { res.end() } catch {}
      }
    }
  })
}