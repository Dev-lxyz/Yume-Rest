const axios = require("axios")

module.exports = function (app) {
  async function facebookVideoSearch(query, num = 10) {
    const cx = "82ddfda9c23f74f89"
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
      rurl: "https://www.facebook.com/"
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
          return host === "facebook.com" &&
            (/\/reel\/|\/videos\/|\/watch|video\.php/i.test(u.pathname + u.search))
        } catch {
          return false
        }
      })
      .map(item => ({
        title: item.richSnippet?.metatags?.ogTitle || item.title || "",
        description: item.richSnippet?.metatags?.ogDescription || "",
        url: item.url || "",
        image: item.richSnippet?.metatags?.ogImage || ""
      }))
  }

  app.get("/search/facebook", async (req, res) => {
    try {
      const { q, num = 10 } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: "Falta el parámetro ?q= (termino de búsqueda)"
        })
      }

      const result = await facebookVideoSearch(q, num)

      return res.json({
        status: true,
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