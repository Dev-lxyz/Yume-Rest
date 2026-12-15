const axios = require("axios")

module.exports = function (app) {
  async function xSearch(query, num = 10) {
    const cx = "d2dc5310cabe549a8"

    const ins = axios.create({
      headers: {
        "user-agent": "Mozilla/5.0 (Linux; Android 16; SM-F966B Build) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
        "x-client-data": "CJDjygE="
      },
      timeout: 30000
    })

    const { data: init } = await ins.get("https://cse.google.com/cse.js", {
      params: { cx }
    })

    const cfg_ = init.match(/}\)\(({[\s\S]*?})\);/)

    if (!cfg_?.[1]) throw new Error("No se pudo obtener la configuración")

    const cfg = JSON.parse(cfg_[1])

    const params = {
      rsz: "filtered_cse",
      num: Math.min(Math.max(Number(num) || 10, 1), 20),
      hl: "es",
      source: "gcsc",
      cselibv: cfg.cselibVersion,
      cx,
      q: query,
      safe: "off",
      cse_tok: cfg.cse_token,
      lr: "",
      cr: "",
      gl: "pe",
      filter: 0,
      sort: "",
      as_oq: "",
      as_sitesearch: "",
      exp: "cc,apo",
      oq: "",
      callback: "google.search.cse.api11171",
      rurl: "https://x.com/"
    }

    const { data: raw } = await ins.get("https://cse.google.com/cse/element/v1", {
      params
    })

    const jsonStartIndex = raw.indexOf("{")
    const jsonEndIndex = raw.lastIndexOf("}")

    if (jsonStartIndex === -1 || jsonEndIndex === -1)
      throw new Error("Respuesta inválida de Google CSE")

    const jsonData = JSON.parse(raw.slice(jsonStartIndex, jsonEndIndex + 1))

    return (jsonData.results || [])
      .filter(item => {
        try {
          const u = new URL(item.url)
          const host = u.hostname.replace(/^www\./, "")
          return (host === "x.com" || host === "twitter.com") &&
            /\/[^/]+\/status\/\d+/i.test(u.pathname)
        } catch {
          return false
        }
      })
      .map(item => {
        const url = item.url || ""
        const u = new URL(url)
        const parts = u.pathname.split("/").filter(Boolean)
        const username = parts[0] || null
        const tweetId = parts[2] || null
        const meta = item.richSnippet?.metatags || {}

        return {
          title: meta.ogTitle || item.title || "",
          description: meta.ogDescription || item.richSnippet?.description || item.snippet || "",
          author: meta.author || meta["twitter:creator"] || username || null,
          username: username ? `@${username}` : null,
          user_url: username ? `https://x.com/${username}` : null,
          tweet_id: tweetId,
          url,
          image: meta.ogImage || meta["twitter:image"] || "",
          date: meta["article:published_time"] || meta["og:updated_time"] || meta["twitter:data1"] || null,
          site: u.hostname,
          type: meta["og:type"] || null,
          lang: meta["og:locale"] || null
        }
      })
  }

  app.get("/search/x", async (req, res) => {
    try {
      const { q, num = 20 } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: "Falta el parámetro ?q= (termino de búsqueda)"
        })
      }

      const result = await xSearch(q, num)

      return res.json({
        status: true,
        query: q,
        total: result.length,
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