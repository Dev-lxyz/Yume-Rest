
import axios from 'axios'
import { createApiKeyMiddleware } from '../../middleware.js'

export default function (app) {

  const BASE = 'https://api.sticker.ly'

  const headers = {
    'user-agent': 'androidapp.stickerly/3.17.0 (Redmi Note 4; U; Android 29)',
    'content-type': 'application/json',
  }

  function formatNumber(n) {
    if (!n) return 0
    return Number(n).toLocaleString('es-PE')
  }

  app.get('/sticker/search/stickerly', createApiKeyMiddleware(), async (req, res) => {
    try {
      const { query } = req.query

      if (!query) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?query='
        })
      }

      const response = await axios.post(
        `${BASE}/v4/stickerPack/smartSearch`,
        {
          keyword: query,
          enabledKeywordSearch: true,
          filter: {
            extendSearchResult: false,
            sortBy: 'RECOMMENDED',
            languages: ['ALL'],
            minStickerCount: 5,
            searchBy: 'ALL',
            stickerType: 'ALL',
          },
        },
        {
          headers: {
            'user-agent': 'androidapp.stickerly/3.17.0 (Android 10)',
            'content-type': 'application/json',
            'accept-encoding': 'gzip',
          },
          timeout: 15000
        }
      )

      if (response.status !== 200) {
        return res.status(500).json({
          status: false,
          message: 'Error al consultar Sticker.ly'
        })
      }

      const body = response.data

      if (body.error) {
        return res.status(500).json({
          status: false,
          message: body.error.errorMessage || 'Sticker.ly error'
        })
      }

      if (!body.result || !body.result.stickerPacks) {
        return res.json({
          status: true,
          total: 0,
          result: []
        })
      }

      const result = body.result.stickerPacks.map(pack => ({
        id: pack.shareUrl.replace('https://sticker.ly/s/', ''),
        name: pack.name,
        author: pack.authorName,
        stickerCount: pack.resourceFiles.length,
        viewCount: pack.viewCount,
        exportCount: pack.exportCount,
        isPaid: pack.isPaid,
        isAnimated: pack.isAnimated,
        thumbnail: `${pack.resourceUrlPrefix}${pack.resourceFiles[pack.trayIndex]}`,
        url: pack.shareUrl
      }))

      return res.json({
        status: true,
        total: result.length,
        result
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

  app.get('/sticker/dl/stickerly', createApiKeyMiddleware(), async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta parametro ?url='
        })
      }

      const match = url.match(/^https?:\/\/(www\.)?sticker\.ly\/s\/([A-Za-z0-9]{5,})\/?$/)
      if (!match) {
        return res.status(400).json({
          status: false,
          message: 'Invalid sticker.ly URL'
        })
      }

      const packId = match[2]

      const { data } = await axios.get(
        `${BASE}/v4/stickerPack/${packId}?needRelation=true`,
        {
          headers,
          timeout: 8000
        }
      )

      if (!data?.result) {
        return res.status(404).json({
          status: false,
          message: data?.error?.errorMessage || 'Sticker pack not found'
        })
      }

      const pack = data.result

      const stickers = (pack.stickers || [])
        .filter(s => s.fileName)
        .map(s => pack.resourceUrlPrefix + s.fileName)

      const now = new Date()

      return res.json({
        status: true,
        data: {
          id: packId,
          name: pack.name,
          author: pack?.user?.displayName || pack?.authorName || '',
          followers: formatNumber(pack?.user?.followerCount || 0),
          animated: pack.isAnimated,
          isPaid: pack.isPaid,
          views: formatNumber(pack.viewCount),
          exports: formatNumber(pack.exportCount),
          stickerCount: stickers.length,
          thumbnail: pack.resourceUrlPrefix + pack.resourceFiles?.[pack.trayIndex],
          date: now.toISOString().split('T')[0],
          time: now.toTimeString().split(' ')[0],
          link: `https://sticker.ly/s/${packId}`
        },
        stickers
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}
