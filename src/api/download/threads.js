
const axios = require("axios");

module.exports = function (app) {
  const DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Upgrade-Insecure-Requests": "1"
  };

  function decodeUrl(raw) {
    if (typeof raw !== "string" || !raw) return null;
    return raw.replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/&amp;/g, "&").trim();
  }

  function unescapeText(raw) {
    if (typeof raw !== "string" || !raw) return "";
    return raw.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\//g, "/").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").trim();
  }

  function extractJsonObjects(html) {
    const results = [];
    const regex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
    let match;
    while ((match = regex.exec(html)) !== null) {
      const body = match[1].trim();
      if (!body || !(body.startsWith("{") || body.startsWith("["))) continue;
      try {
        results.push(JSON.parse(body));
      } catch (_) {}
    }
    return results;
  }

  function walkObjects(node, visitor, depth = 0) {
    if (!node || typeof node !== "object" || depth > 25) return;
    visitor(node);
    for (const child of Array.isArray(node) ? node : Object.values(node)) {
      walkObjects(child, visitor, depth + 1);
    }
  }

  const area = (w, h) => Number(w || 0) * Number(h || 0);

  function bestImage(item) {
    if (!item || typeof item !== "object") return null;
    const candidates = item.image_versions2?.candidates || [];
    if (candidates.length) {
      const best = [...candidates].sort((a, b) => area(b.width, b.height) - area(a.width, a.height))[0];
      if (best?.url) return decodeUrl(best.url);
    }
    if (Array.isArray(item.display_resources) && item.display_resources.length) {
      const best = [...item.display_resources].sort((a, b) => area(b.config_width, b.config_height) - area(a.config_width, a.config_height))[0];
      if (best?.src || best?.url) return decodeUrl(best.src || best.url);
    }
    return decodeUrl(item.display_url || null);
  }

  function bestVideo(item) {
    if (!item || typeof item !== "object") return null;
    if (Array.isArray(item.video_versions) && item.video_versions.length) {
      const best = [...item.video_versions].sort((a, b) => area(b.width, b.height) - area(a.width, a.height))[0];
      if (best?.url) return decodeUrl(best.url);
    }
    return decodeUrl(item.video_url || item.playback_url || null);
  }

  function getCount(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return value;
    if (typeof value === "string") {
      const clean = value.replace(/,/g, "").trim();
      const match = clean.match(/^([\d.]+)\s*([KMB])?$/i);
      if (match) {
        const multiplier = { K: 1e3, M: 1e6, B: 1e9 };
        return Math.round(Number(match[1]) * (multiplier[(match[2] || "").toUpperCase()] || 1));
      }
      const number = Number(clean);
      return Number.isFinite(number) ? number : null;
    }
    return null;
  }

  function extractPost(html, postUrl) {
    let post = null;
    for (const block of extractJsonObjects(html)) {
      walkObjects(block, obj => {
        if (post) return;
        if ((obj.carousel_media || obj.video_versions || obj.image_versions2 || obj.text_post_app_info || obj.caption) && (obj.user || obj.owner || obj.code || obj.pk || obj.id)) {
          post = obj;
        }
      });
      if (post) break;
    }

    const meta = prop => {
      const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = html.match(new RegExp(`<meta[^>]+property=["']${escaped}["'][^>]+content=["']([^"']*)["']`, "i"));
      return match ? unescapeText(match[1]) : null;
    };

    const creatorMatch = postUrl.match(/\/@([^/]+)/);
    const user = post?.user || post?.owner || {};
    const caption = post?.caption?.text || post?.text_post_app_info?.text_fragments?.fragments?.map(f => f?.plaintext || "").join("") || null;
    const media = [];
    const seen = new Set();

    const addMedia = (type, url, duration = null, thumbnail = null) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      const item = { type, url };
      if (type === "video") {
        item.durasi = duration;
        item.thumbnail = thumbnail;
      }
      media.push(item);
    };

    const rootThumbnail = bestImage(post) || decodeUrl(meta("og:image"));
    let duration = typeof post?.video_duration === "number" ? post.video_duration : null;

    if (Array.isArray(post?.carousel_media) && post.carousel_media.length) {
      for (const item of post.carousel_media) {
        const thumbnail = bestImage(item) || rootThumbnail;
        const video = bestVideo(item);
        if (video) {
          const itemDuration = typeof item.video_duration === "number" ? item.video_duration : null;
          if (duration === null && itemDuration !== null) duration = itemDuration;
          addMedia("video", video, itemDuration, thumbnail);
        } else {
          addMedia("image", bestImage(item));
        }
      }
    } else if (post) {
      const video = bestVideo(post);
      if (video) addMedia("video", video, duration, rootThumbnail);
      else addMedia("image", rootThumbnail);
    }

    if (!media.length) {
      const ogVideo = meta("og:video:secure_url") || meta("og:video:url") || meta("og:video");
      if (ogVideo) addMedia("video", decodeUrl(ogVideo), duration, rootThumbnail);
      const regex = /"(?:video_url|playback_url|url)"\s*:\s*"(https?:\\\/\\\/[^"]+\.mp4[^"]*)"/gi;
      let match;
      while ((match = regex.exec(html)) !== null) addMedia("video", decodeUrl(match[1]), duration, rootThumbnail);
      if (!media.length && rootThumbnail) addMedia("image", rootThumbnail);
    }

    if (duration === null) {
      const match = html.match(/"video_duration"\s*:\s*([0-9]+(?:\.[0-9]+)?)/);
      if (match) duration = Number(match[1]);
    }

    const code = post?.code || post?.shortcode || postUrl.match(/\/post\/([^/?]+)/)?.[1] || null;
    const author = {
      username: user.username || creatorMatch?.[1] || null,
      full_name: user.full_name || null,
      profile_pic: decodeUrl(user.profile_pic_url || user.profile_pic_url_hd || null),
      id: user.pk || user.id || null,
      is_verified: user.is_verified ?? null,
      followers: getCount(user.follower_count)
    };

    const stats = {
      likes: getCount(post?.like_count ?? post?.like_and_view_counts?.like_count),
      comments: getCount(post?.comment_count),
      views: getCount(post?.view_count ?? post?.play_count),
      shares: getCount(post?.reshare_count ?? post?.share_count),
      quotes: getCount(post?.quote_count)
    };

    const timestamp = post?.taken_at || post?.taken_at_timestamp || post?.created_at || null;
    const date = timestamp ? new Date(Number(timestamp) * (Number(timestamp) < 1e12 ? 1000 : 1)).toISOString() : null;

    return {
      title: caption || meta("og:description") || meta("og:title"),
      author,
      stats,
      date,
      link: postUrl,
      shortcode: code,
      duration: duration,
      thumbnail: rootThumbnail,
      total_media: media.length,
      media_downloads: media
    };
  }

  app.get("/dl/threads", async (req, res) => {
    try {
      const postUrl = String(req.query.url || "").trim();

      if (!postUrl) {
        return res.status(400).json({ status: false, message: "El parámetro ?url= es obligatorio" });
      }

      let parsed;
      try {
        parsed = new URL(postUrl);
      } catch (_) {
        return res.status(400).json({ status: false, error: "URL no válida" });
      }

      if (!["threads.com", "www.threads.com", "threads.net", "www.threads.net"].includes(parsed.hostname)) {
        return res.status(400).json({ status: false, error: "La URL debe pertenecer a Threads" });
      }

      const response = await axios.get(postUrl, {
        headers: DEFAULT_HEADERS,
        timeout: 20000,
        validateStatus: () => true
      });

      if (response.status < 200 || response.status >= 300) {
        return res.status(response.status).json({
          status: false,
          message: `No se pudo obtener la publicación. HTTP ${response.status}`
        });
      }

      const html = typeof response.data === "string" ? response.data : JSON.stringify(response.data);
      const data = extractPost(html, postUrl);

      if (!data.title && !data.author.username && !data.total_media) {
        return res.status(404).json({
          status: false,
          message: "No se pudieron extraer los datos de la publicación. Threads puede requerir acceso o mostrar una página limitada."
        });
      }

      return res.json({
        status: true,
        source: "threads",
        data
      });
    } catch (err) {
      return res.status(err.response?.status || 500).json({
        status: false,
        message: err.message || "Error al procesar la publicación"
      });
    }
  });
};
