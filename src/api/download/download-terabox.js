module.exports = function (app) {
  const axios = require("axios")
  const { CookieJar } = require("tough-cookie")
  const { wrapper } = require("axios-cookiejar-support")
  const crypto = require("crypto")
  const { URL } = require("url")

  const jar = new CookieJar()
  const client = wrapper(axios.create({
    jar,
    timeout: 30000,
    headers: {
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9"
    }
  }))

  const BASE = "https://www.1024tera.com"

  // ---------- Helpers ----------
  const formatBytes = (bytes) => {
    if (!bytes || bytes <= 0) return "0 B"
    const units = ["B", "KB", "MB", "GB", "TB"]
    let i = 0
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++ }
    return `${bytes.toFixed(2)} ${units[i]}`
  }

  const getCategoryName = (cat) => {
    const map = { 1: "video", 2: "audio", 3: "image", 4: "document", 6: "folder" }
    return map[cat] || "other"
  }

  const parseTeraBoxUrl = (raw) => {
    let trimmed = raw.trim()
    if (!/^https?:\/\//i.test(trimmed)) trimmed = "https://" + trimmed
    const u = new URL(trimmed)
    let surl = u.searchParams.get("surl") || ""
    if (!surl) {
      const m = u.pathname.match(/\/(?:s|wap\/share\/filelist)\/(?:1)?([a-zA-Z0-9_\-]+)/)
      if (m) surl = m[1]
    }
    const path = u.searchParams.get("path") || "/"
    return { surl, path }
  }

  // ---------- TeraBox logic ----------
  const initSession = async (surl, dirPath) => {
    const initUrl = `${BASE}/wap/share/filelist?surl=${surl}&path=${encodeURIComponent(dirPath)}&isSelected=true`
    const { data: html } = await client.get(initUrl)

    // Extraer browserId de las cookies
    let browserId = ""
    const cookies = await jar.getCookies(BASE)
    for (const c of cookies) {
      if (c.key === "browserid") { browserId = c.value; break }
    }

    // Extraer jsToken del HTML (mismo patrón que usa el código Go)
    let jsToken = ""
    const tokenMatch = html.match(/fn(?:%28%22|\(")([A-F0-9]+)(?:%22%29|"\))/)
    if (tokenMatch) jsToken = tokenMatch[1]

    return { browserId, jsToken }
  }

  const generateStreamingUrl = (fsId, uk, shareId, browserId, jsToken) => {
    const now = Math.floor(Date.now() / 1000)
    const clientType = 5
    const channel = "dubox"
    const appId = 250528
    const resType = "M3U8_AUTO_480"

    const rawSign = `${clientType}${channel}${browserId}${now}`
    const sign = crypto.createHash("md5").update(rawSign).digest("hex")

    return `${BASE}/share/streaming.m3u8?uk=${uk}&shareid=${shareId}&type=${resType}&fid=${fsId}&sign=${sign}&timestamp=${now}&esl=1&isplayer=1&ehps=1&clienttype=${clientType}&app_id=${appId}&web=1&channel=${channel}&jsToken=${jsToken}`
  }

  const fetchFileListRecursive = async (surl, initialPath, recursive, browserId, jsToken) => {
    const files = []
    const queue = [initialPath]
    const visited = new Set()
    let shareId = 0, uk = 0

    while (queue.length > 0) {
      const dir = queue.shift()
      if (visited.has(dir)) continue
      visited.add(dir)

      const listUrl = `${BASE}/share/list?shorturl=${surl}&dir=${encodeURIComponent(dir)}&num=100&page=1`
      const { data } = await client.get(listUrl, {
        headers: { Referer: `${BASE}/wap/share/filelist?surl=${surl}`, Accept: "application/json, text/plain, */*" }
      })

      if (data.errno !== 0) {
        const msg = data.show_msg || data.errmsg || `Error ${data.errno}`
        throw new Error(msg)
      }

      if (!shareId) shareId = data.share_id || 0
      if (!uk) uk = data.uk || 0

      for (const item of (data.list || [])) {
        const isDir = item.isdir === 1
        if (isDir) {
          if (recursive && item.path && !visited.has(item.path)) queue.push(item.path)
          continue
        }

        const cat = item.category || 0
        const thumb = item.thumbs?.url3 || item.thumbs?.url2 || item.thumbs?.url1 || ""

        const entry = {
          fs_id: item.fs_id,
          filename: item.server_filename,
          path: item.path,
          size_bytes: item.size,
          size_formatted: formatBytes(item.size),
          category: cat,
          category_name: getCategoryName(cat),
          md5: item.md5 || "",
          thumbnail: thumb,
          streaming_m3u8: null,
          high_res_image_url: null
        }

        if (cat === 1 || /\.(mp4|mkv|avi|mov)$/i.test(item.server_filename)) {
          entry.streaming_m3u8 = generateStreamingUrl(item.fs_id, uk, shareId, browserId, jsToken)
        } else if (cat === 3 || /\.(jpg|jpeg|png|webp)$/i.test(item.server_filename)) {
          entry.high_res_image_url = thumb ? thumb.replace(/size=c\d+_u\d+/, "size=c1920_u1080") : ""
        }

        files.push(entry)
      }
    }

    return { shareId, uk, files }
  }

  // ---------- Endpoint ----------
  app.get("/download/terabox", async (req, res) => {
    const { url, dir, recursive = "true" } = req.query

    if (!url || !/terabox\.com|1024tera\.com|teraboxapp\.com/i.test(url)) {
      return res.status(400).json({
        success: false,
        error: "URL de TeraBox inválida. Ejemplo: https://www.1024tera.com/wap/share/filelist?surl=XXXX"
      })
    }

    try {
      const { surl, path: urlPath } = parseTeraBoxUrl(url)
      const targetDir = dir || urlPath

      const { browserId, jsToken } = await initSession(surl, targetDir)
      if (!browserId || !jsToken) {
        throw new Error("No se pudo inicializar la sesión (browserId o jsToken faltantes).")
      }

      const { shareId, uk, files } = await fetchFileListRecursive(
        surl, targetDir, recursive !== "false", browserId, jsToken
      )

      res.json({
        success: true,
        data: {
          surl,
          share_id: shareId,
          uk,
          root_path: targetDir,
          total_files: files.length,
          files
        }
      })

    } catch (err) {
      console.error("[TeraBox]", err.message)
      res.status(502).json({
        success: false,
        error: err.message || "Error al extraer la información de TeraBox."
      })
    }
  })
}