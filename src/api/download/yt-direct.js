/*
 * SSYouTube Scraper
 * Base  : https://api.rifkyshre.biz.id
 * Route : GET /download/ssyoutube
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://api.rifkyshre.biz.id'
  const ROUTE = '/scrape/ssyoutube'

  async function ssyoutubeDownload(url) {
    try {
      const res = await axios.post(
        `${API}${ROUTE}`,
        { url },
        {
          timeout: 60000,
          validateStatus: () => true,
          headers: {
            'Content-Type': 'application/json',
            'Origin': 'https://code.rifkyshre.biz.id',
            'Referer': 'https://code.rifkyshre.biz.id/',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
          }
        }
      )

      const body = res.data

      if (!body?.status) {
        return {
          Status: false,
          Code: body?.code ?? res.status,
          Input: url,
          Result: null,
          Error: body?.error ?? 'Unknown error'
        }
      }

      return {
        Status: true,
        Code: body.code,
        Input: url,
        Result: body.data
      }

    } catch (e) {
      return {
        Status: false,
        Code: e.response?.status ?? 500,
        Input: url,
        Result: null,
        Error: e.message ?? String(e)
      }
    }
  }

  // ============================
  //  GET /download/ssyoutube
  // ============================
  app.get('/download/ssyoutube', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const result = await ssyoutubeDownload(url)

      if (!result.Status) {
        return res.json({
          status: false,
          code: result.Code,
          message: result.Error,
          input: result.Input
        })
      }

      res.json({
        status: true,
        code: result.Code,
        input: result.Input,
        data: result.Result
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}