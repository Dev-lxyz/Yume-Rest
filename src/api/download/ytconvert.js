module.exports = function (app) {
  const axios = require("axios")

  const client = axios.create({
    timeout: 10000,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml",
      "Accept-Language": "es-ES,es;q=0.9,en;q=0.8"
    }
  })

  // Normaliza números tipo "570.5K" -> 570500
  const parseNumber = (str) => {
    if (!str || typeof str !== "string") return 0
    const num = parseFloat(str.replace(/[^\d.]/g, ""))
    if (str.includes("K")) return Math.round(num * 1000)
    if (str.includes("M")) return Math.round(num * 1000000)
    return Math.round(num)
  }

  // Busca recursivamente una clave en el JSON (ej: "likeCount", "commentCount")
  const findKey = (obj, keyName) => {
    if (!obj || typeof obj !== "object") return null
    if (obj[keyName] !== undefined) return obj[keyName]
    for (const k of Object.keys(obj)) {
      const found = findKey(obj[k], keyName)
      if (found !== null) return found
    }
    return null
  }

  app.get("/fetch", async (req, res) => {
    const { url } = req.query

    if (!url || !/kwai\.com/i.test(url)) {
      return res.status(400).json({
        status: false,
        message: "Falta una URL válida de Kwai (?url=https://www.kwai.com/...)"
      })
    }

    try {
      const { data: html } = await client.get(url)

      // 1. Intentar extraer el JSON de __NEXT_DATA__ (patrón común en Next.js)
      let jsonData = null
      const nextDataMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/i)
      
      if (nextDataMatch && nextDataMatch[1]) {
        try { jsonData = JSON.parse(nextDataMatch[1]) } catch (_) {}
      }

      // 2. Si no hay __NEXT_DATA__, buscar window.__INITIAL_STATE__
      if (!jsonData) {
        const initialStateMatch = html.match(/window\.__INITIAL_STATE__\s*=\s*({[\s\S]*?});/i)
        if (initialStateMatch && initialStateMatch[1]) {
          try { jsonData = JSON.parse(initialStateMatch[1]) } catch (_) {}
        }
      }

      // 3. Fallback: buscar objetos sueltos con las claves que nos interesan
      if (!jsonData) {
        const looseMatch = html.match(/\{[^{}]*"likeCount"[^{}]*\}/i)
        if (looseMatch) {
          try { jsonData = JSON.parse(looseMatch[0]) } catch (_) {}
        }
      }

      if (!jsonData) {
        return res.status(502).json({
          status: false,
          message: "No se pudo extraer el JSON de la página de Kwai. Puede que la estructura haya cambiado."
        })
      }

      // Buscar las claves de estadísticas (los nombres pueden variar)
      const likeCount = findKey(jsonData, "likeCount") || findKey(jsonData, "diggCount") || 0
      const commentCount = findKey(jsonData, "commentCount") || 0
      const shareCount = findKey(jsonData, "shareCount") || findKey(jsonData, "forwardCount") || 0
      const viewCount = findKey(jsonData, "viewCount") || findKey(jsonData, "playCount") || 0

      // Autor y descripción (también pueden estar en el JSON)
      const authorName = findKey(jsonData, "authorName") || findKey(jsonData, "userName") || findKey(jsonData, "nickname") || ""
      const description = findKey(jsonData, "caption") || findKey(jsonData, "description") || ""

      // Enlace directo al video (a veces está en el JSON)
      const videoUrl = findKey(jsonData, "videoUrl") || findKey(jsonData, "playUrl") || findKey(jsonData, "src") || ""

      res.json({
        status: true,
        data: {
          author: authorName,
          description: description,
          likes: typeof likeCount === "number" ? likeCount : parseNumber(String(likeCount)),
          comments: typeof commentCount === "number" ? commentCount : parseNumber(String(commentCount)),
          shares: typeof shareCount === "number" ? shareCount : parseNumber(String(shareCount)),
          views: typeof viewCount === "number" ? viewCount : parseNumber(String(viewCount)),
          video_url: videoUrl
        }
      })

    } catch (error) {
      console.error("[Kwai /fetch] Error:", error.message)
      res.status(502).json({
        status: false,
        message: "Error al acceder a Kwai. Verifica la URL o inténtalo más tarde."
      })
    }
  })
}