const crypto = require("crypto")
const { fileTypeFromBuffer } = require("file-type")

module.exports = function (app) {

  app.get("/ai/mathgpt", async (req, res) => {
    try {
      const { question, think, image } = req.query

      if (!question) {
        return res.status(400).json({
          status: false,
          message: "Falta ?question="
        })
      }

      const ip = [10, crypto.randomInt(256), crypto.randomInt(256), crypto.randomInt(256)].join(".")

      const headers = {
      'accept': 'application/json',
      'accept-language': 'id-ID',
      'content-type': 'application/json',
      'origin': 'https://math-gpt.ai',
      'priority': 'u=1, i',
      'referer': 'https://math-gpt.ai/',
      'sec-ch-ua': '"Chromium";v="127", "Not)A;Brand";v="99"',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
      'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Mobile Safari/537.36',
      'x-forwarded-for': ip,
      'x-originating-ip': ip,
      'x-remote-ip': ip,
      'x-remote-addr': ip,
      'x-forwarded-host': ip,
      'x-connecting-ip': ip,
      'client-ip': ip,
      'x-client-ip': ip,
      'x-real-ip': ip,
      'x-forwarded-for-original': ip,
      'x-forwarded': ip,
      'x-cluster-client-ip': ip,
      'x-original-forwarded-for': ip
    }

      let fileDetails = null

      // ⚠️ IMAGE (solo si llega base64 o buffer simple)
      if (image) {
        try {

          const buffer = Buffer.from(image, "base64")

          const type = await fileTypeFromBuffer(buffer)

          if (type?.mime?.startsWith("image/")) {

            const filePath =
              "chat/" +
              crypto.randomBytes(32).toString("hex") +
              "." +
              type.ext

            const uploadRes = await fetch(
              "https://math-gpt.ai/api/trpc/uploads.signedUploadUrl?batch=1",
              {
                method: "POST",
                headers,
                body: JSON.stringify({
                  0: {
                    json: {
                      path: filePath,
                      bucket: "mathgpt"
                    }
                  }
                })
              }
            )

            const up = await uploadRes.json()

            await fetch(up[0].result.data.json, {
              method: "PUT",
              headers: {
                "content-type": type.mime
              },
              body: buffer
            })

            fileDetails = {
              fileUrl: `https://files.math-gpt.ai/${filePath}`,
              mimeType: type.mime
            }

          }

        } catch {}
      }

      const response = await fetch(
        "https://math-gpt.ai/api/ai/generateAnswerStream",
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            messages: [
              {
                id: Date.now(),
                text: question,
                sender: "user",
                ...(fileDetails || {})
              }
            ],
            type: "MathAI",
            isJustAnswerEnabled: false,
            isThinkingEnabled: think === "true",
            visitorId: crypto.randomUUID().replace(/-/g, "")
          })
        }
      )

      const text = await response.text()

      const result = text
        .split("\n\n")
        .filter(x => x.startsWith("data: {"))
        .map(x => JSON.parse(x.slice(6)))
        .find(x => x.type === "end")

      if (!result) {
        return res.status(500).json({
          status: false,
          message: "No result found"
        })
      }

      return res.json({
        status: true,
        result: result.content
      })

    } catch (e) {

      return res.status(500).json({
        status: false,
        message: e.message
      })

    }

  })

}