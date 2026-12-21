import fetch from "node-fetch"
import axios from "axios"
import * as cheerio from "cheerio"

export default function (app) {
  app.get("/nsfw/dl/xvideos", async (req, res) => {
    const { url } = req.query

    if (!url || !url.includes("xvideos.com")) {
      return res.status(400).json({
        status: false,
        error: "Valid Xvideos URL is required"
      })
    }

    try {
      const html = await fetch(url, {
        headers: {
          "user-agent": "Mozilla/5.0"
        }
      }).then(r => r.text())

      const $ = cheerio.load(html)

      const title = $('meta[property="og:title"]').attr("content")
      const thumb = $('meta[property="og:image"]').attr("content")
      const durationSec = parseInt($('meta[property="og:duration"]').attr("content")) || 0

      const duration =
        durationSec >= 3600
          ? `${Math.floor(durationSec / 3600)}h ${Math.floor((durationSec % 3600) / 60)}m ${durationSec % 60}s`
          : durationSec >= 60
          ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s`
          : `${durationSec}s`

      const views = $("div#video-tabs strong.mobile-hide").text() || null
      const likes = $("span.rating-good-nbr").text() || null
      const deslikes = $("span.rating-bad-nbr").text() || null

      const videoUrl = $("#html5video a").attr("href")

      res.json({
        status: true,
        data: {
          title,
          duration,
          views,
          likes,
          deslikes,
          thumb,
          url: videoUrl
        }
      })

    } catch (err) {
      res.status(500).json({
        status: false,
        error: err.message
      })
    }
  })

  app.get("/nsfw/xvideos-search", async (req, res) => {
    const { q } = req.query

    if (!q) {
      return res.status(400).json({
        status: false,
        error: "Query 'q' is required"
      })
    }

    try {
      const url = `https://www.xvideos.com/?k=${encodeURIComponent(q)}`
      const { data } = await axios.get(url, {
        headers: {
          "user-agent": "Mozilla/5.0"
        },
        timeout: 8000
      })

      const $ = cheerio.load(data)
      const results = []

      $("div.mozaique > div").each((_, el) => {
        const a = $(el).find("p.title a")
        const title = a.attr("title")
        const href = a.attr("href")
        if (!title || !href) return

        const quality = $(el).find("span.video-hd-mark").text().trim()

        results.push({
          title,
          url: "https://www.xvideos.com" + href,
          quality: quality || null
        })
      })

      res.json({
        status: true,
        query: q,
        total: results.length,
        result: results
      })

    } catch (err) {
      res.status(500).json({
        status: false,
        error: err.message
      })
    }
  })
}