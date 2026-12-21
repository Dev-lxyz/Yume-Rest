import { hentaiDetail, searchHentai } from "../../lib/veohentai.js"

export default function (app) {

  app.get("/nsfw/dl/veohentai", async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "Falta el parámetro ?url="
        })
      }

      const result = await hentaiDetail(url)

      res.json(result)

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

  app.get("/nsfw/search/veohentai", async (req, res) => {
    try {
      const { q } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: "Falta el parámetro ?q="
        })
      }

      const result = await searchHentai(q)

      res.json(result)

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

}