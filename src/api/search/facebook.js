const axios = require("axios")

module.exports = function (app) {

  // Lista de User-Agents reales para rotar
  const USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"
  ]

  // Caché simple para el token de CSE (evita pedirlo en cada request)
  let cseCache = { token: null, libVersion: null, expiresAt: 0 }

  async function getCseToken(cx) {
    const now = Date.now()
    if (cseCache.token && now < cseCache.expiresAt) {
      return cseCache
    }

    const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)]
    const ins = axios.create({
      headers: {
        "user-agent": ua,
        "accept-language": "es-ES,es;q=0.9,en;q=0.8"
      },
      timeout: 20000
    })

    const { data: init } = await ins.get("https://cse.google.com/cse.js", {
      params: { cx }
    })

    // Buscar la configuración con regex más flexible
    const cfgMatch = init.match(/}\)\(({[\s\S]*?})\);/)
    if (!cfgMatch || !cfgMatch[1]) {
      throw new Error("No se pudo obtener la configuración de CSE (posible bloqueo de Google)")
    }

    let cfg
    try {
      cfg = JSON.parse(cfgMatch[1])
    } catch (e) {
      throw new Error("La configuración de CSE no es JSON válido (posible bloqueo)")
    }

    if (!cfg.cse_token || !cfg.cselibVersion) {
      throw new Error("Google no devolvió token de CSE (posible bloqueo por IP)")
    }

    cseCache = {
      token: cfg.cse_token,
      libVersion: cfg.cselibVersion,
      expiresAt: now + 55 * 60 * 1000 // 55 min
    }
    return cseCache
  }

  async function facebookVideoSearch(query, num = 10) {
    const cx = "82ddfda9c23f74f89"
    const limit = Math.min(Math.max(Number(num) || 10, 1), 20)

    const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)]
    const ins = axios.create({
      headers: {
        "user-agent": ua,
        "accept-language": "es-ES,es;q=0.9,en;q=0.8",
        "referer": "https://www.facebook.com/"
      },
      timeout: 30000
    })

    // 1. Obtener token fresco (con caché)
    const { token, libVersion } = await getCseToken(cx)

    // 2. Hacer la búsqueda
    const params = {
      rsz: "filtered_cse",
      num: limit,
      hl: "es",
      source: "gcsc",
      cselibv: libVersion,
      cx,
      q: query,
      safe: "off",
      cse_tok: token,
      lr: "",
      cr: "",
      gl: "pe",
      filter: 0,
      sort: "",
      as_oq: "",
      as_sitesearch: "",
      exp: "cc,apo",
      oq: "",
      callback: "google.search.cse.api" + Math.floor(Math.random() * 10000),
      rurl: "https://www.facebook.com/"
    }

    const { data: raw } = await ins.get("https://cse.google.com/cse/element/v1", {
      params
    })

    // 3. Detectar bloqueo o respuesta vacía
    if (typeof raw !== "string" || raw.trim() === "") {
      throw new Error("Respuesta vacía de Google CSE (posible bloqueo de IP)")
    }

    if (!raw.includes("google.search.cse.api")) {
      // Si no es el callback esperado, probablemente sea HTML de error/captcha
      throw new Error("Google CSE devolvió un formato inesperado (posible captcha o bloqueo)")
    }

    const jsonStartIndex = raw.indexOf("{")
    const jsonEndIndex = raw.lastIndexOf("}")

    if (jsonStartIndex === -1 || jsonEndIndex === -1) {
      throw new Error("No se encontró JSON en la respuesta de Google CSE (posible bloqueo)")
    }

    let jsonData
    try {
      jsonData = JSON.parse(raw.slice(jsonStartIndex, jsonEndIndex + 1))
    } catch (e) {
      throw new Error("JSON inválido en la respuesta de Google CSE (posible bloqueo)")
    }

    // 4. Si no hay resultados, verificar si es un error de Google
    if (!jsonData.results || jsonData.results.length === 0) {
      // Puede ser que realmente no haya resultados, pero también un bloqueo silencioso
      // Si el objeto tiene 'error' o 'responseStatus', es un bloqueo
      if (jsonData.error || jsonData.responseStatus) {
        throw new Error("Google CSE devolvió un error: " + (jsonData.error?.message || jsonData.responseStatus))
      }
      return [] // Genuinamente no hay resultados
    }

    // 5. Filtrar y mapear
    return jsonData.results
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
      // Ahora los bloqueos se reportan como error 502/500 con mensaje claro
      return res.status(502).json({
        status: false,
        message: e.message,
        hint: "Si el error persiste, tu IP está bloqueada por Google. Usa la API oficial o un proxy residencial."
      })
    }
  })
}