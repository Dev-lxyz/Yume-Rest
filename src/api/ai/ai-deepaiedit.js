module.exports = function (app) {

  const crypto = require("crypto")

  const AGENT = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36"
  const SALT = "hackers_become_a_little_stinkier_every_time_they_hack"

  const md5 = s => crypto.createHash("md5").update(s).digest("hex")
  const reverse = s => s.split("").reverse().join("")
  const generateRandomIP = () => Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 254)).join(".")

  const mimeFromUrl = (url) => {
    const ext = (url.split("?")[0].match(/\.[0-9a-z]+$/i) || [""])[0].toLowerCase()
    return { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" }[ext] || "image/jpeg"
  }

  function genKEY() {
    const r = String(Math.floor(Math.random() * 1e11))
    const h1 = reverse(md5(AGENT + r + SALT))
    const h2 = reverse(md5(AGENT + h1))
    const h3 = reverse(md5(AGENT + h2))
    return `tryit-${r}-${h3}`
  }

  async function editImage(imageUrl, prompt) {
    const imgRes = await fetch(imageUrl)
    if (!imgRes.ok) throw new Error(`No se pudo descargar la imagen (status ${imgRes.status})`)
    const buf = Buffer.from(await imgRes.arrayBuffer())
    const filename = (imageUrl.split("/").pop() || "image.jpg").split("?")[0]
    const mime = mimeFromUrl(imageUrl)

    // Obtener cookies reales de deepai.org primero
    const sessionRes = await fetch("https://deepai.org/machine-learning-model/image-editor", {
      headers: {
        "user-agent": AGENT,
        "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
      }
    })
    const cookies = sessionRes.headers.getSetCookie?.()?.map(c => c.split(";")[0]).join("; ") || ""

    let last = "request failed"
    for (let i = 0; i < 6; i++) {
      const form = new FormData()
      form.append("image", new Blob([buf], { type: mime }), filename)
      form.append("text", prompt)
      form.append("image_generator_version", "standard")

      try {
        const res = await fetch("https://api.deepai.org/api/image-editor", {
          method: "POST",
          headers: {
            "accept": "*/*",
            "accept-language": "en-US,en;q=0.9",
            "origin": "https://deepai.org",
            "referer": "https://deepai.org/machine-learning-model/image-editor",
            "user-agent": AGENT,
            "api-key": genKEY(),
            "x-forwarded-for": generateRandomIP(),
            ...(cookies ? { "cookie": cookies } : {})
          },
          body: form
        })

        const json = await res.json().catch(() => null)

        if (json?.output_url) {
          return { output_url: json.output_url, id: json.id || null }
        }

        last = json?.status || json?.err || `http ${res.status}`
      } catch (e) {
        last = e.message
      }

      // Esperar un poco entre intentos
      await new Promise(r => setTimeout(r, 1000 * (i + 1)))
    }

    throw new Error(last)
  }

  app.get('/ai/deepai-edit', async (req, res) => {
    try {
      const { img, prompt } = req.query

      if (!img || !prompt)
        return res.json({ status: false, error: "Faltan parametros ?img= y ?prompt=" })

      const result = await editImage(img, prompt)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}