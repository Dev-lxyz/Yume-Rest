const axios = require("axios")

module.exports = function (app) {

  const spotifyCreds = "7bbae52593da45c69a27c853cc22edff:88ae1f7587384f3f83f62a279e7f87af"

  async function getAccessToken() {
    const res = await axios.post(
      "https://accounts.spotify.com/api/token",
      "grant_type=client_credentials",
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: "Basic " + Buffer.from(spotifyCreds).toString("base64")
        }
      }
    )
    return res.data.access_token
  }

  app.get("/spotify/search", async (req, res) => {

    try {

      const { q, limit = 1 } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: "Falta ?q="
        })
      }

      const token = await getAccessToken()

      const response = await axios.get(
        "https://api.spotify.com/v1/search",
        {
          headers: {
            Authorization: `Bearer ${token}`
          },
          params: {
            q,
            type: "track",
            limit,
            market: "ID"
          }
        }
      )

      const items = response.data?.tracks?.items || []

      const result = items.map(item => ({
        title: item.name,
        artist: item.artists?.map(a => a.name).join(", ") || "Unknown Artist",
        album: item.album?.name || "Unknown Album",
        duration: (item.duration_ms / 1000 / 60).toFixed(2) + " Min",
        popularity: item.popularity,
        cover: item.album?.images?.[0]?.url,
        url: item.external_urls?.spotify
      }))

      return res.json({
        status: true,
        query: q,
        count: result.length,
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