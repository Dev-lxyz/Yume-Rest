module.exports = function (app) {

  const ENDPOINT = "https://back.asitha.top/api/channel/list"

  function formatExpiry(iso) {
    if (!iso) return null
    const d = new Date(iso)
    const diff = d.getTime() - Date.now()
    if (diff < 0) return "EXPIRED"
    const h = Math.floor(diff / 3600000)
    const m = Math.floor((diff % 3600000) / 60000)
    return `${d.toLocaleString()} (in ${h}h ${m}m)`
  }

  app.get("/api/asitha/channels", async (req, res) => {

    try {

      const { apiKey, channel, reaction, active, search } = req.query

      if (!apiKey) {
        return res.status(400).json({
          status: false,
          message: "Falta ?apiKey="
        })
      }

      const response = await fetch(ENDPOINT, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json"
        }
      })

      const data = await response.json()
      let channels = Array.isArray(data.channels) ? data.channels : []

      // 🔍 FILTRO: channel
      if (channel) {
        channels = channels.filter(c =>
          (c.channelLink || "").includes(channel)
        )
      }

      // 🔍 FILTRO: reaction
      if (reaction) {
        channels = channels.filter(c =>
          c.reactions === reaction
        )
      }

      // 🔍 FILTRO: active
      if (active === "true") {
        channels = channels.filter(c =>
          new Date(c.expiresAt).getTime() > Date.now()
        )
      }

      // 🔍 FILTRO: search
      if (search) {
        channels = channels.filter(c =>
          (c.channelLink || "").toLowerCase().includes(search.toLowerCase())
        )
      }

      const result = channels.map((c, i) => ({
        index: i + 1,
        link: c.channelLink || null,
        reaction: c.reactions || null,
        expiresAt: c.expiresAt ? formatExpiry(c.expiresAt) : null
      }))

      return res.json({
        status: true,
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