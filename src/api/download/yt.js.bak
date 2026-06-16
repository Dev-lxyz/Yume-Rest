const axios = require("axios")

module.exports = function (app) {

  const API = "https://api.rifkyshre.biz.id"
  const ROUTE = "/scrape/ssyoutube"

  app.get("/api/ssyoutube", async (req, res) => {

    try {

      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "Falta ?url="
        })
      }

      const response = await axios.post(
        `${API}${ROUTE}`,
        { url },
        {
          timeout: 60000,
          validateStatus: () => true,
          headers: {
            "Content-Type": "application/json",
            Origin: "https://code.rifkyshre.biz.id",
            Referer: "https://code.rifkyshre.biz.id/"
          }
        }
      )

      const body = response.data

      if (!body?.status) {
        return res.status(500).json({
          status: false,
          code: body?.code ?? response.status,
          error: body?.error ?? "Unknown error"
        })
      }

      return res.json({
        status: true,
        code: body.code,
        result: body.data
      })

    } catch (e) {

      return res.status(500).json({
        status: false,
        message: e.message
      })

    }

  })

}