module.exports = function (app) {

  const axios = require("axios")
  const { randomUUID } = require("crypto")

  class ytdlp {
    constructor() {
      this.endpoint = "https://ytdlp.online/api/v1/stream?command="
      this.headers = {
        Accept: "text/event-stream",
        "User-Agent": "Mozilla/5.0"
      }
      this.status = (res, error = false, status = 200) => {
        return {
          author: "@keigo/izuku",
          error,
          status,
          ...(error ? {
            message: res
          } : {
            result: res
          })
        }
      }
    }

    formatDuration(seconds) {
      seconds = Number(seconds)
      const h = Math.floor(seconds / 3600)
      const m = Math.floor((seconds % 3600) / 60)
      const s = seconds % 60
      return h > 0 ?
        `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` :
        `${m}:${String(s).padStart(2, "0")}`
    }

    async metadata(url) {
      const {
        data: html
      } = await axios.get(url)
      const ytInitialPlayerResponse = JSON.parse(
        html.match(/var ytInitialPlayerResponse\s*=\s*({.+?});/s)?.[1]
      )
      const ytInitialData = JSON.parse(
        html.match(/var ytInitialData\s*=\s*({.+?});/s)?.[1]
      )
      const metadata = {
        id: ytInitialPlayerResponse.videoDetails.videoId,
        title: ytInitialPlayerResponse.videoDetails.title,
        author: {
          name: ytInitialPlayerResponse.videoDetails.author,
          url: `https://www.youtube.com/channel/${ytInitialPlayerResponse.videoDetails.channelId}`,
          avatar: ytInitialData.contents
            ?.twoColumnWatchNextResults
            ?.results
            ?.results
            ?.contents
            ?.find(v => v.videoSecondaryInfoRenderer)
            ?.videoSecondaryInfoRenderer
            ?.owner
            ?.videoOwnerRenderer
            ?.thumbnail
            ?.thumbnails
            ?.at(-1)
            ?.url
        },
        duration: {
          number: Number(
            ytInitialPlayerResponse.videoDetails.lengthSeconds
          ),
          time: this.formatDuration(
            Math.floor(
              Number(
                ytInitialPlayerResponse.streamingData?.adaptiveFormats?.[0]?.approxDurationMs ||
                ytInitialPlayerResponse.microformat?.playerMicroformatRenderer?.lengthSeconds * 1000
              ) / 1000
            )
          ),
          ms: Number(
            ytInitialPlayerResponse.streamingData?.adaptiveFormats?.[0]?.approxDurationMs ||
            ytInitialPlayerResponse.microformat?.playerMicroformatRenderer?.lengthSeconds * 1000
          )
        },
        thumbnail: ytInitialPlayerResponse.videoDetails.thumbnail.thumbnails.at(-1)?.url,
        url: 'https://www.youtube.com/watch?v=' + ytInitialPlayerResponse.videoDetails.videoId
      }
      return metadata
    }

    async download(url, format = "720") {
      try {
        if (!url) return this.status("URL required", true, 400)
        if (!url.includes("youtu"))
          return this.status("Enter Url for YouTube Downloader", true, 400)

        let command

        if (format === "mp3") {
          command = `${url} -x --audio-format mp3`
        } else if (["144", "360", "480", "720", "1080"].includes(format)) {
          command = `${url} -f "bestvideo[height<=${format}]+bestaudio/best[height<=${format}]" --merge-output-format mp4`
        } else {
          return this.status(
            "Format tidak valid. Gunakan: mp3, 144, 360, 480, 720, atau 1080",
            true,
            400
          )
        }

        let download

        for (let retry = 1; retry <= 10; retry++) {
          try {
            const response = await axios.get(
              `${this.endpoint}${encodeURIComponent(command)}&job_id=${randomUUID()}`, {
                responseType: "stream",
                timeout: 600000,
                headers: this.headers
              }
            )

            download = await new Promise((resolve, reject) => {
              let buffer = ""
              let found = false

              response.data.on("data", chunk => {
                if (found) return

                buffer += chunk.toString()

                const match =
                  buffer.match(/href="(\/api\/v1\/file\/[^"]+)"/i) ||
                  buffer.match(/(https:\/\/ytdlp\.online\/api\/v1\/file\/[^"' <>\n]+)/i)

                if (match) {
                  found = true

                  const downloadUrl = match[1].startsWith("http") ?
                    match[1] :
                    `https://ytdlp.online${match[1]}`

                  resolve(downloadUrl)

                  try {
                    response.data.destroy()
                  } catch {}
                }
              })

              response.data.on("end", () => {
                if (!found) {
                  reject(new Error("Download URL tidak ditemukan"))
                }
              })

              response.data.on("error", reject)
            })

            break
          } catch (e) {
            if (retry === 10) throw e
            await new Promise(r => setTimeout(r, 5000))
          }
        }

        const meta = await this.metadata(url)

        return {
          status: true,
          quality: format,
          ...meta,
          download
        }
      } catch (e) {
        return this.status(e.message, true, 500)
      }
    }
  }

  const ytdlpInstance = new ytdlp()

  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url, format } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      const result = await ytdlpInstance.download(url, format || "720")

      res.json(result)

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
