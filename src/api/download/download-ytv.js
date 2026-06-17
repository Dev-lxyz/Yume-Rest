module.exports = function (app) {

  const axios = require("axios")
  const { CookieJar } = require("tough-cookie")
  const { wrapper } = require("axios-cookiejar-support")

  const BASE_URL = "https://id-y2mate.com"
  const MAX_TOTAL_TIME = 58000
  const POLL_LIMIT = 55
  const POLL_DELAY = 1000

  function makeApi() {
    const jar = new CookieJar()
    return wrapper(axios.create({
      jar,
      withCredentials: true,
      timeout: 20000,
      validateStatus: () => true,
      headers: {
        "user-agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36",
        "accept": "*/*",
        "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
        "origin": BASE_URL,
        "referer": `${BASE_URL}/`,
        "x-requested-with": "XMLHttpRequest",
        "sec-ch-ua": `"Google Chrome";v="147", "Not.A/Brand";v="8", "Chromium";v="147"`,
        "sec-ch-ua-mobile": "?1",
        "sec-ch-ua-platform": `"Android"`
      }
    }))
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  function cleanText(text) {
    return String(text || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
  }

  function compactAvailable(links) {
    const result = {}

    for (const [type, group] of Object.entries(links || {})) {
      for (const [id, item] of Object.entries(group || {})) {
        const format = item.f || type
        let quality = item.q || id

        if (id.includes("@")) {
          quality = id
        }

        if (format === "m4a" && quality === ".m4a") {
          quality = cleanText(item.q_text).replace(".m4a", "").replace(/[()]/g, "").trim() || "256kbps"
        }

        if (!result[format]) result[format] = []
        if (!result[format].includes(quality)) result[format].push(quality)
      }
    }

    return result
  }

  function pickFormat(links, type, quality) {
    const group = links?.[type]
    if (!group) return null

    const entries = Object.entries(group).map(([id, data]) => ({
      id,
      ...data
    }))

    return entries.find(v => v.q === quality || v.id === quality || (v.f === type && v.q === quality)) || entries.find(v => v.q === "auto") || entries[0] || null
  }

  function findDownloadUrl(data) {
    if (!data) return null

    if (typeof data === "string") {
      const match = data.match(/https?:\/\/[^\s"'<>]+/i)
      return match ? match[0].replace(/\\\//g, "/") : null
    }

    if (typeof data !== "object") return null

    const keys = [
      "dlink",
      "download",
      "download_url",
      "url",
      "link",
      "result",
      "result_url",
      "file",
      "href"
    ]

    for (const key of keys) {
      if (typeof data[key] === "string" && /^https?:\/\//i.test(data[key])) {
        return data[key].replace(/\\\//g, "/")
      }
    }

    for (const value of Object.values(data)) {
      const found = findDownloadUrl(value)
      if (found) return found
    }

    return null
  }

  async function analyze(api, url, startedAt) {
    if (Date.now() - startedAt >= MAX_TOTAL_TIME) throw new Error("Timeout antes de analyze")

    await api.get(`${BASE_URL}/`, {
      timeout: 15000,
      headers: {
        "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    })

    const body = new URLSearchParams({
      k_query: url,
      k_page: "home",
      hl: "en",
      q_auto: "0"
    })

    const res = await api.post(`${BASE_URL}/mates/analyzeV2/ajax`, body.toString(), {
      timeout: 20000,
      headers: {
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8"
      }
    })

    return { code: res.status, data: res.data }
  }

  async function convert(api, vid, k) {
    const body = new URLSearchParams({ vid, k })

    const res = await api.post(`${BASE_URL}/mates/convertV2/index`, body.toString(), {
      timeout: 20000,
      headers: {
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8"
      }
    })

    return { code: res.status, data: res.data }
  }

  async function poll(api, bId, startedAt) {
    for (let i = 0; i < POLL_LIMIT; i++) {
      if (Date.now() - startedAt >= MAX_TOTAL_TIME) break

      const body = new URLSearchParams({ b_id: bId })

      const res = await api.post(`${BASE_URL}/mates/convertV2/pool`, body.toString(), {
        timeout: 10000,
        headers: {
          "content-type": "application/x-www-form-urlencoded; charset=UTF-8"
        }
      })

      const url = findDownloadUrl(res.data)

      if (url) {
        return { code: res.status, data: res.data, url }
      }

      if (res.data?.c_status === "FAILED" || res.data?.status === "error") {
        return { code: res.status, data: res.data, url: null }
      }

      if (Date.now() - startedAt >= MAX_TOTAL_TIME) break

      await sleep(POLL_DELAY)
    }

    return null
  }

  async function y2mateDownload(inputUrl, type, quality) {
    const startedAt = Date.now()
    const api = makeApi()
    const elapsed = () => Date.now() - startedAt

    const analyzed = await analyze(api, inputUrl, startedAt)

    if (analyzed.code !== 200 || analyzed.data?.status !== "ok") {
      throw Object.assign(new Error("No se pudo analizar el enlace"), { raw: analyzed.data })
    }

    const detail = analyzed.data
    const selected = pickFormat(detail.links, type, quality)

    if (!selected?.k) {
      throw Object.assign(new Error(`Formato ${type} ${quality} no encontrado`), {
        available: compactAvailable(detail.links)
      })
    }

    const converted = await convert(api, detail.vid, selected.k)
    let resultUrl = findDownloadUrl(converted.data)
    let pollRaw = null

    if (!resultUrl && converted.data?.b_id && elapsed() < MAX_TOTAL_TIME) {
      const pooled = await poll(api, converted.data.b_id, startedAt)
      resultUrl = pooled?.url || null
      pollRaw = pooled?.data || null
    }

    if (!resultUrl) {
      throw Object.assign(
        new Error(elapsed() >= MAX_TOTAL_TIME ? "Timeout: proceso detenido antes de 60s" : "No se encontro result_url"),
        { raw: { convert: converted.data, pool: pollRaw } }
      )
    }

    return {
      title: detail.title || null,
      vid: detail.vid || null,
      duration: detail.t || null,
      extractor: detail.extractor || null,
      type,
      quality: selected.q || quality,
      format: selected.f || null,
      size: selected.size || null,
      download: resultUrl,
      time_ms: elapsed(),
      available: compactAvailable(detail.links)
    }
  }

  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url, type, quality } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      // type: mp3 (audio) o mp4 (video). quality ej: 128kbps, 320kbps, 720p, 1080p
      const t = (type || "mp3").toLowerCase()
      const q = quality || (t === "mp3" ? "128kbps" : "360p")

      const result = await y2mateDownload(url, t, q)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message,
        available: err.available || undefined
      })
    }
  })

}
