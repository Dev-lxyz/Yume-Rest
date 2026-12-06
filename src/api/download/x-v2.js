
const axios = require("axios");
const fs = require("fs");
const os = require("os");
const path = require("path");

module.exports = function (app) {
  const SOURCE_URL = "https://x.com/";
  const DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const CACHE_DIR = path.resolve(process.cwd(), ".cache");
  const CACHE_FILE = path.join(CACHE_DIR, "cf_sessions.json");
  const CACHE_TTL = 30 * 60 * 1000;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  let puppeteer = null;
  let isCore = false;

  function loadPuppeteer() {
    if (puppeteer) return puppeteer;
    try {
      puppeteer = require("puppeteer");
    } catch (_) {
      try {
        puppeteer = require("puppeteer-core");
        isCore = true;
      } catch (_) {
        throw new Error("Falta Puppeteer. Instala: npm i puppeteer");
      }
    }
    return puppeteer;
  }

  function readCache() {
    try {
      return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
    } catch (_) {
      return {};
    }
  }

  function writeCache(data) {
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(CACHE_FILE, JSON.stringify(data), "utf8");
    } catch (_) {}
  }

  function getCachedSession(url) {
    const all = readCache();
    const session = all[new URL(url).hostname];
    if (!session) return null;
    if (Date.now() - session.timestamp > CACHE_TTL) {
      delete all[new URL(url).hostname];
      writeCache(all);
      return null;
    }
    return session;
  }

  function setCachedSession(url, data) {
    const all = readCache();
    all[new URL(url).hostname] = { ...data, timestamp: Date.now() };
    writeCache(all);
  }

  function findChrome() {
    const roots = [
      path.join(process.cwd(), "chrome"),
      path.join(process.cwd(), ".cache", "puppeteer", "chrome"),
      path.join(os.homedir(), ".cache", "puppeteer", "chrome")
    ];

    const bins = [
      "chrome-linux64/chrome",
      "chrome-linux/chrome",
      "chrome-win64/chrome.exe",
      "chrome-win32/chrome.exe",
      "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
      "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
    ];

    for (const root of roots) {
      let versions = [];
      try {
        versions = fs.readdirSync(root).sort().reverse();
      } catch (_) {
        continue;
      }
      for (const version of versions) {
        for (const bin of bins) {
          const file = path.join(root, version, bin);
          if (fs.existsSync(file)) return file;
        }
      }
    }

    const candidates = [
      process.env.PUPPETEER_EXECUTABLE_PATH,
      process.env.CHROME_PATH,
      "/usr/bin/google-chrome-stable",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium",
      "/data/data/com.termux/files/usr/bin/chromium-browser",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
    ].filter(Boolean);

    return candidates.find(file => {
      try {
        return fs.existsSync(file);
      } catch (_) {
        return false;
      }
    }) || null;
  }

  async function launchBrowser() {
    const p = loadPuppeteer();
    const args = [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--disable-infobars",
      "--disable-blink-features=AutomationControlled",
      "--window-size=1366,768",
      "--lang=id-ID",
      "--mute-audio"
    ];

    const base = {
      headless: true,
      args,
      defaultViewport: { width: 1366, height: 768 },
      ignoreDefaultArgs: ["--enable-automation"]
    };

    const exe = findChrome();
    const tries = [];

    if (isCore) {
      if (!exe) throw new Error("Chrome no encontrado. Configura PUPPETEER_EXECUTABLE_PATH.");
      tries.push({ ...base, executablePath: exe });
    } else {
      tries.push(base);
      if (exe) tries.push({ ...base, executablePath: exe });
    }

    let lastError;
    for (const options of tries) {
      try {
        return await p.launch(options);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError;
  }

  async function closeBrowser(browser) {
    if (!browser) return;
    try {
      await browser.close();
    } catch (_) {
      try {
        const proc = browser.process && browser.process();
        if (proc) proc.kill("SIGKILL");
      } catch (_) {}
    }
  }

  async function prepare(page, browser) {
    let version = "135.0.0.0";
    try {
      const match = String(await browser.version()).match(/(\d+\.\d+\.\d+\.\d+)/);
      if (match) version = match[1];
    } catch (_) {}

    const platform = process.platform === "win32"
      ? "Windows NT 10.0; Win64; x64"
      : process.platform === "darwin"
        ? "Macintosh; Intel Mac OS X 10_15_7"
        : "X11; Linux x86_64";

    const userAgent = `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version} Safari/537.36`;

    await page.setUserAgent(userAgent);
    await page.setExtraHTTPHeaders({
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"
    });

    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
      Object.defineProperty(navigator, "languages", { get: () => ["id-ID", "id", "en-US", "en"] });
      Object.defineProperty(navigator, "plugins", { get: () => [1, 2, 3, 4, 5] });
      window.chrome = window.chrome || { runtime: {} };
    });

    return userAgent;
  }

  async function bypassCloudflare(targetUrl, forceFresh = false) {
    if (!forceFresh) {
      const cached = getCachedSession(targetUrl);
      if (cached && cached.html && !cached.html.includes("Just a moment...")) return cached;
    }

    let browser;
    try {
      browser = await launchBrowser();
      const page = await browser.newPage();
      const userAgent = await prepare(page, browser);

      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 35000 });

      const start = Date.now();
      while (Date.now() - start < 20000) {
        const challenged = await page.evaluate(() => {
          const title = document.title || "";
          const body = document.body?.innerText || "";
          return title.includes("Just a moment...") ||
            title.includes("Attention Required!") ||
            body.includes("Checking your browser before accessing") ||
            body.includes("Verify you are human") ||
            body.includes("Verifying you are human");
        }).catch(() => true);

        if (!challenged) break;
        await sleep(1000);
      }

      const cookies = await page.cookies();
      const html = await page.content();

      const session = {
        html,
        cookies,
        cookieString: cookies.map(c => `${c.name}=${c.value}`).join("; "),
        userAgent,
        url: targetUrl
      };

      if (!html.includes("Just a moment...")) setCachedSession(targetUrl, session);
      return session;
    } finally {
      await closeBrowser(browser);
    }
  }

  function extractTweetId(input) {
    if (typeof input !== "string") return null;
    const value = input.trim();
    const match = value.match(/(?:x\.com|twitter\.com)\/(?:[^/]+\/)?status(?:es)?\/(\d+)/i);
    if (match) return match[1];
    return /^\d+$/.test(value) ? value : null;
  }

  function bestVideoVariant(variants) {
    if (!Array.isArray(variants) || !variants.length) return null;
    const mp4 = variants
      .filter(v => v && typeof v.url === "string" && v.content_type === "video/mp4")
      .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
    return mp4[0] || variants.find(v => v && typeof v.url === "string") || null;
  }

  function originalPhotoUrl(rawUrl) {
    if (!rawUrl) return null;
    try {
      const url = new URL(rawUrl);
      if (url.searchParams.has("name")) url.searchParams.set("name", "orig");
      return url.toString();
    } catch (_) {
      return rawUrl;
    }
  }

  function extractMedia(entities) {
    const output = [];
    const seen = new Set();

    for (const item of Array.isArray(entities) ? entities : []) {
      if (!item || typeof item !== "object") continue;

      const preview = item.media_url_https || item.media_url || null;
      const width = item.original_info?.width || null;
      const height = item.original_info?.height || null;

      if (item.type === "photo") {
        const url = originalPhotoUrl(preview);
        if (url && !seen.has(url)) {
          seen.add(url);
          output.push({ type: "photo", width, height, thumbnail: preview, url });
        }
      } else if (item.type === "video" || item.type === "animated_gif") {
        const variant = bestVideoVariant(item.video_info?.variants);
        if (variant?.url && !seen.has(variant.url)) {
          seen.add(variant.url);
          output.push({
            type: item.type === "animated_gif" ? "gif" : "video",
            width,
            height,
            duracion: item.video_info?.duration_millis
              ? Math.round(item.video_info.duration_millis / 1000)
              : null,
            bitrate: Number(variant.bitrate) || null,
            thumbnail: preview,
            url: variant.url
          });
        }
      }
    }

    return output;
  }

  function getStats(tweet) {
    return {
      likes: tweet.favorite_count ?? null,
      reposts: tweet.retweet_count ?? null,
      comments: tweet.reply_count ?? null,
      quotes: tweet.quote_count ?? null,
      views: tweet.views?.count ? Number(tweet.views.count) : null,
      bookmarks: tweet.bookmark_count ?? null
    };
  }

  function formatDate(value) {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return {
      iso: date.toISOString(),
      readable: new Intl.DateTimeFormat("es-PE", {
        dateStyle: "full",
        timeStyle: "long",
        timeZone: "America/Lima"
      }).format(date),
      timestamp: Math.floor(date.getTime() / 1000)
    };
  }

  function formatDuration(seconds) {
    if (seconds === null || seconds === undefined) return null;
    const total = Math.max(0, Math.floor(Number(seconds)));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h
      ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return null;
    const units = ["B", "KB", "MB", "GB"];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3);
    return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`;
  }

  async function getFileInfo(url) {
    try {
      const response = await axios.head(url, {
        timeout: 10000,
        maxRedirects: 5,
        validateStatus: () => true
      });

      const bytes = Number(response.headers["content-length"]) || null;
      return {
        size_bytes: bytes,
        size: formatBytes(bytes),
        content_type: response.headers["content-type"] || null
      };
    } catch (_) {
      return { size_bytes: null, size: null, content_type: null };
    }
  }

  async function requestTweet(tweetId, session) {
    const headers = {
      Accept: "application/json, text/plain, */*",
      Referer: "https://platform.twitter.com/",
      "User-Agent": session?.userAgent || DEFAULT_UA
    };

    if (session?.cookieString) headers.Cookie = session.cookieString;

    return axios.get("https://cdn.syndication.twimg.com/tweet-result", {
      params: { id: tweetId, token: "x" },
      headers,
      timeout: 15000,
      validateStatus: () => true
    });
  }

  async function fetchTweet(tweetId) {
    let response = await requestTweet(tweetId, null);
    if (response.status !== 403 && response.status !== 503) return response;

    for (const fresh of [false, true]) {
      try {
        const session = await bypassCloudflare(SOURCE_URL, fresh);
        response = await requestTweet(tweetId, session);
        if (response.status !== 403 && response.status !== 503) return response;
      } catch (_) {}
    }

    return response;
  }

  async function scrape(input) {
    const tweetId = extractTweetId(input);
    if (!tweetId) {
      return { status: false, error: "URL o ID de X/Twitter no válido." };
    }

    const response = await fetchTweet(tweetId);

    if (response.status < 200 || response.status >= 300 || !response.data || typeof response.data !== "object") {
      return { status: false, error: `No se pudo obtener el estado. HTTP ${response.status}` };
    }

    const tweet = response.data;

    if (tweet.__typename === "TweetTombstone" || (!tweet.text && !tweet.user)) {
      return { status: false, error: "La publicación no está disponible, fue eliminada o es privada." };
    }

    const user = tweet.user && typeof tweet.user === "object" ? tweet.user : {};
    const username = user.screen_name || null;
    const handle = username ? `@${username}` : null;

    const mediaEntities = Array.isArray(tweet.mediaDetails) && tweet.mediaDetails.length
      ? tweet.mediaDetails
      : Array.isArray(tweet.entities?.media)
        ? tweet.entities.media
        : [];

    let title = typeof tweet.text === "string" ? tweet.text : "";

    for (const item of mediaEntities) {
      if (item?.url) title = title.split(item.url).join("");
    }

    title = title.trim();

    const media = extractMedia(mediaEntities);
    const created = formatDate(tweet.created_at);
    const totalDuration = media.reduce((sum, item) => sum + (Number(item.duracion) || 0), 0);

    const author = {
      name: user.name || null,
      username,
      handle,
      id: user.id_str || user.id || null,
      description: user.description || null,
      avatar: user.profile_image_url_https?.replace("_normal", "_400x400") || null,
      banner: user.profile_banner_url || null,
      verified: user.verified ?? user.is_blue_verified ?? null,
      followers: user.followers_count ?? null,
      following: user.friends_count ?? null,
      posts: user.statuses_count ?? null,
      location: user.location || null,
      profile_url: username ? `https://x.com/${username}` : null
    };

    const stats = getStats(tweet);
    const isVideo = media.some(item => item.type === "video");
    const isGif = media.some(item => item.type === "gif");
    const isPhoto = media.some(item => item.type === "photo");

    const type = media.length > 1
      ? "carousel"
      : isVideo
        ? "video"
        : isGif
          ? "gif"
          : isPhoto
            ? "photo"
            : "text";

    const postUrl = username
      ? `https://x.com/${username}/status/${tweetId}`
      : `https://x.com/i/status/${tweetId}`;

    const downloads = await Promise.all(media.map(async (item, index) => {
      const info = await getFileInfo(item.url);
      return {
        index: index + 1,
        type: item.type,
        url: item.url,
        thumbnail: item.thumbnail || null,
        duracion: item.duracion ?? null,
        duracion_format: formatDuration(item.duracion),
        width: item.width ?? null,
        height: item.height ?? null,
        bitrate: item.bitrate ?? null,
        size_bytes: info.size_bytes,
        size: info.size,
        content_type: info.content_type,
        download: {
          url: item.url,
          filename: `${tweetId}_${index + 1}.${item.type === "photo" ? "jpg" : item.type === "gif" ? "mp4" : "mp4"}`
        }
      };
    }));

    const totalBytes = downloads.reduce((sum, item) => sum + (item.size_bytes || 0), 0);
    const bitrateValues = media.filter(item => item.bitrate).map(item => item.bitrate);
    const maxBitrate = bitrateValues.length ? Math.max(...bitrateValues) : null;

    return {
      status: true,
      source: "x",
      result: {
        id: tweetId,
        type,
        title: title || `Publicación de ${handle || "X"}`,
        link: postUrl,
        date: created,
        author,
        stats,
        media_count: media.length,
        duration_seconds: totalDuration || null,
        duration_format: formatDuration(totalDuration),
        media: downloads,
        download: downloads.map(item => item.download),
        total_size_bytes: totalBytes || null,
        total_size: formatBytes(totalBytes),
        speed: {
          bitrate_bps: maxBitrate,
          bitrate_mbps: maxBitrate ? Number((maxBitrate / 1000000).toFixed(2)) : null,
          note: maxBitrate
            ? "Bitrate de la variante multimedia seleccionada; no representa la velocidad real de tu conexión."
            : "X no proporcionó el bitrate de esta publicación."
        }
      }
    };
  }

  app.get("/download/twitter", async (req, res) => {
    try {
      const url = String(req.query.url || "").trim();

      if (!url) {
        return res.status(400).json({
          status: false,
          error: "El parámetro url es obligatorio."
        });
      }

      let parsed;
      try {
        parsed = new URL(url);
      } catch (_) {
        return res.status(400).json({
          status: false,
          error: "La URL no es válida."
        });
      }

      if (!["x.com", "www.x.com", "twitter.com", "www.twitter.com"].includes(parsed.hostname)) {
        return res.status(400).json({
          status: false,
          error: "Solo se permiten enlaces de X/Twitter."
        });
      }

      const result = await scrape(url);

      if (!result.status) {
        return res.status(404).json(result);
      }

      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        status: false,
        error: err.message || "Error interno al procesar la publicación."
      });
    }
  });
};
