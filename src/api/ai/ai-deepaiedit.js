const { readFile, writeFile } = require("fs/promises")
const { basename, extname } = require("path")
const crypto = require("crypto")
const fetch = global.fetch || require("node-fetch")

module.exports = function (app) {

  const AGENT = "Mozilla/5.0 (Linux; Android 8.0; Pixel 2 Build/OPD3.170816.012) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36"
  const SALT = "hackers_become_a_little_stinkier_every_time_they_hack"

  const md5 = s => crypto.createHash("md5").update(s).digest("hex")
  const reverse = s => s.split("").reverse().join("")

  const generateRandomIP = () =>
    Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 254)).join(".")

  const mime = ext => ({
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp"
  }[ext.toLowerCase()] || "application/octet-stream")

  function genKEY() {
    const r = String(Math.floor(Math.random() * 1e11))
    const h1 = reverse(md5(AGENT + r + SALT))
    const h2 = reverse(md5(AGENT + h1))
    const h3 = reverse(md5(AGENT + h2))
    return `tryit-${r}-${h3}`
  }

  async function downloadImage(url) {
    const res = await fetch(url)
    const buf = Buffer.from(await res.arrayBuffer())
    const tmp = `/tmp/${Date.now()}.jpg`
    await writeFile(tmp, buf)
    return tmp
  }

  app.get("/ai/deepai-edit", async (req, res) => {

    try {

      const { img, prompt } = req.query

      if (!img) {
        return res.status(400).json({
          status: false,
          message: "Falta ?img="
        })
      }

      const file = img.startsWith("http")
        ? await downloadImage(img)
        : img

      let last = "request failed"

      for (let i = 0; i < 6; i++) {

        const buf = await readFile(file)

        const form = new FormData()

        form.append(
          "image",
          new Blob([buf], { type: mime(extname(file)) }),
          basename(file)
        )

        form.append("text", prompt || "make it cinematic")
        form.append("image_generator_version", "standard")

        try {

          const response = await fetch("https://api.deepai.org/api/image-editor", {
            method: "POST",
            headers: {
              accept: "*/*",
              origin: "https://deepai.org",
              referer: "https://deepai.org/",
              "user-agent": AGENT,
              "api-key": genKEY(),
              "x-forwarded-for": generateRandomIP()
            },
            body: form
          })

          const json = await response.json().catch(() => null)

          if (json?.output_url) {

            const out = `/tmp/${Date.now()}_edited.jpg`

            await writeFile(
              out,
              Buffer.from(await (await fetch(json.output_url)).arrayBuffer())
            )

            return res.json({
              status: true,
              result: {
                path: out,
                source: json.output_url,
                id: json.id
              }
            })
          }

          last = json?.status || `http ${response.status}`

        } catch (e) {
          last = e.message
        }
      }

      return res.status(500).json({
        status: false,
        message: last
      })

    } catch (e) {

      return res.status(500).json({
        status: false,
        message: e.message
      })

    }

  })

}