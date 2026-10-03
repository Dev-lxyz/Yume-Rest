"use strict";
module.exports = function (app) {
  const axios = require('axios');
  const cheerio = require('cheerio');

  const BASE = "https://www.pornhub.com";
  const WM = `${BASE}/webmasters`;

  const client = axios.create({
    timeout: 15000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept': 'application/json, text/html, */*'
    }
  });

  let last = 0;
  async function waitRate() {
    const elapsed = Date.now() - last;
    if (elapsed < 500) await new Promise(r => setTimeout(r, 500 - elapsed));
    last = Date.now();
  }

  // ── SEARCH ──────────────────────────────────
  app.get('/search/pornhub', async (req, res) => {
    try {
      const { q, query, page = 1, ordering = "newest", period = "alltime", thumbsize = "small" } = req.query;
      const searchQuery = q || query;
      if (!searchQuery) return res.json({ status: false, message: "Falta?q=" });

      await waitRate();
      const { data } = await client.get(`${WM}/search`, {
        params: { search: searchQuery, page, ordering, period, thumbsize }
      });

      res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        total: data.videos?.length || 0,
        data: data.videos || [],
        raw: data
      });
    } catch (e) {
      res.json({ status: false, message: e.message });
    }
  });

  // ── DOWNLOAD / VIDEO INFO ───────────────────
  app.get('/download/pornhub', async (req, res) => {
    try {
      let { id, url, quality = "720" } = req.query;
      if (!id && url) {
        // extrae viewkey de url
        const m = url.match(/viewkey=([a-z0-9]+)/i) || url.match(/view_video\.php\?viewkey=([a-z0-9]+)/);
        id = m? m[1] : url;
      }
      if (!id) return res.json({ status: false, message: "Falta?id= o?url=" });

      await waitRate();
      // 1. info de webmasters API
      const infoRes = await client.get(`${WM}/video_by_id`, { params: { id } }).catch(() => ({ data: {} }));
      const videoInfo = infoRes.data.video || {};

      // 2. sacar flashvars de la página
      await waitRate();
      const htmlRes = await client.get(`${BASE}/view_video.php`, { params: { viewkey: id } });
      const html = htmlRes.data;

      const fvMatch = html.match(/var\s+flashvars_\d+\s*=\s*(\{.*?\})\s*;/s);
      if (!fvMatch) return res.json({ status: false, message: "No se encontró flashvars, video eliminado o privado" });

      const flashvars = JSON.parse(fvMatch[1]);

      let downloads = [];
      let getMediaUrl = null;

      for (const md of flashvars.mediaDefinitions || []) {
        if (md.videoUrl && md.videoUrl.includes("/video/get_media")) {
          getMediaUrl = md.videoUrl;
          break;
        }
      }

      // 3. resolver get_media -> mp4 directos
      if (getMediaUrl) {
        try {
          await waitRate();
          const mediaRes = await client.get(getMediaUrl.startsWith('http')? getMediaUrl : BASE + getMediaUrl);
          const list = Array.isArray(mediaRes.data)? mediaRes.data : [mediaRes.data];
          for (const item of list) {
            if (item.videoUrl) {
              downloads.push({
                quality: String(item.quality || "mp4"),
                url: item.videoUrl,
                format: "mp4"
              });
            }
          }
        } catch (_) {}
      }

      // 4. backup hls
      for (const md of flashvars.mediaDefinitions || []) {
        if (md.format === "hls" && md.videoUrl) {
          if (!downloads.some(d => d.quality === String(md.quality))) {
            downloads.push({
              quality: String(md.quality),
              url: md.videoUrl,
              format: "hls"
            });
          }
        }
      }

      downloads.sort((a,b) => (parseInt(b.quality)||0) - (parseInt(a.quality)||0));

      // filtrar por quality si pide
      let selected = downloads.find(d => d.quality === quality) || downloads[0];

      res.json({
        status: true,
        title: videoInfo.title || flashvars.video_title || id,
        duration: videoInfo.duration || flashvars.video_duration || 0,
        views: videoInfo.views || 0,
        thumbnail: videoInfo.default_thumb || flashvars.image_url || "",
        video_id: id,
        url: `${BASE}/view_video.php?viewkey=${id}`,
        downloads: downloads,
        dl_url: selected?.url || null,
        quality: selected?.quality || null
      });

    } catch (e) {
      res.json({ status: false, message: e.message });
    }
  });
}