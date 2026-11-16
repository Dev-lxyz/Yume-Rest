Chamo
/*
— Credit Scrape: Daps / xyrcodex
— Note: Hapus Credit Gak Bikin Lau Keliatan Jago Bos😂
*/

const axios = require("axios");
const { writeFileSync, mkdirSync } = require("node:fs");
const { fileURLToPath } = require("node:url");
const { dirname, join } = require("node:path");

export const Y2MATE_HOME = "https://y2mate.gs";
export const Y2MATE_API_KEY = "y2mate_e71867d801cecbcb99e2dc040cc04cd29f1f47e02db58780712f017526a9795b";
export const Y2MATE_ENDPOINT = "etacloud.org";
export const Y2MATE_FALLBACK_WORKER = "https://fancy-sea-5d3d.holy-breeze-fec5.workers.dev";

export const TUBEAPI_HOME = "https://tubeapi.org";
export const TUBEAPI_API_KEY = "66d0abdc85f3b52ac9df11d95ebce90a";
export const TUBEAPI_INIT_WORKER = "https://royal-forest-deb8.holy-breeze-fec5.workers.dev";
export const TUBEAPI_DOWNLOAD_WRAPPER = "https://hidden-sun-3c87.holy-breeze-fec5.workers.dev";

export const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: Y2MATE_HOME + "/",
  Origin: Y2MATE_HOME,
  "Sec-Ch-Ua": '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": '"Windows"',
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "cross-site",
};

export const TIMEOUT_MS = 30000;
export const MAX_RETRIES = 3;
export const RETRY_DELAY_MS = 1500;

export const POLL_INTERVAL_MS = 4000;
export const POLL_MAX_ATTEMPTS = 30;

export const CONFIG_OUTPUT_DIR = new URL("../../outputs/", import.meta.url).pathname;

const _sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson(url, opts = {}) {
  const headers = { ...HEADERS };
  if (opts.referer !== undefined) headers.Referer = opts.referer;
  if (opts.origin !== undefined) headers.Origin = opts.origin;
  if (opts.headers) Object.assign(headers, opts.headers);

  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await axios.get(url, {
        headers,
        timeout: TIMEOUT_MS,
        params: opts.params,
        maxRedirects: 5,
        validateStatus: () => true,
        responseType: opts.responseType || "json",
      });
      return { status: res.status, data: res.data, headers: res.headers };
    } catch (err) {
      lastErr = err;
      const isLast = attempt === MAX_RETRIES;
      console.error(
        `  [fetch] attempt ${attempt}/${MAX_RETRIES} gagal: ${err.message}${isLast ? "" : ", retry..."}`
      );
      if (!isLast) await _sleep(RETRY_DELAY_MS * attempt);
    }
  }
  throw new Error(`Gagal fetch ${url} setelah ${MAX_RETRIES}x: ${lastErr?.message}`);
}

export async function headRequest(url, opts = {}) {
  const headers = { ...HEADERS };
  if (opts.referer !== undefined) headers.Referer = opts.referer;
  if (opts.origin !== undefined) headers.Origin = opts.origin;
  const res = await axios.head(url, {
    headers,
    timeout: TIMEOUT_MS,
    maxRedirects: false,
    validateStatus: () => true,
  });
  return { status: res.status, headers: res.headers };
}

export function b64encode(str) {
  return Buffer.from(str, "utf8").toString("base64");
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const YT_REGEX =
  /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/|v\/)|[?&]v=)([a-zA-Z0-9-_]{11})/;

export function extractVideoId(input) {
  if (!input) return null;
  const s = input.trim();
  if (/^[a-zA-Z0-9-_]{11}$/.test(s)) return s;
  const m = s.match(YT_REGEX);
  return m ? m[1] : null;
}

export function normalizeFormat(format) {
  if (!format) return "mp3";
  const f = String(format).toLowerCase().trim();
  if (f === "mp3" || f === "mp4") return f;
  return null;
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return "unknown";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(1)} ${units[i]}`;
}

export async function resolveDownloadUrl(downloadUrl, opts = {}) {
  console.error("[resolve] verifikasi URL root file...");
  const headers = { ...HEADERS };
  if (opts.referer !== undefined) headers.Referer = opts.referer;
  delete headers.Origin;

  let finalUrl = downloadUrl;
  let redirectChain = [];
  let fileSize = 0;
  let mimeType = "";
  let filename = "";
  let sampleMagic = null;

  let currentUrl = downloadUrl;
  for (let hop = 0; hop < 10; hop++) {
    let res;
    try {
      res = await axios.head(currentUrl, {
        headers,
        timeout: TIMEOUT_MS,
        maxRedirects: 0,
        validateStatus: () => true,
      });
    } catch (err) {
      console.error(`  [resolve] HEAD gagal (${err.message}), coba GET range`);
      res = await axios.get(currentUrl, {
        headers: { ...headers, Range: "bytes=0-102399" },
        timeout: TIMEOUT_MS,
        maxRedirects: 0,
        validateStatus: () => true,
        responseType: "arraybuffer",
      });
      if (res.status === 200 || res.status === 206) {
        fileSize = parseInt(res.headers["content-length"] || res.data?.length || 0, 10);
        mimeType = res.headers["content-type"] || "";
        const cd = res.headers["content-disposition"] || "";
        const fnMatch = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i);
        if (fnMatch) filename = decodeURIComponent(fnMatch[1]);
        if (res.data && Buffer.isBuffer(res.data)) {
          sampleMagic = detectMagic(res.data);
        }
        break;
      }
    }

    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      const nextUrl = new URL(res.headers.location, currentUrl).toString();
      redirectChain.push({ from: currentUrl, to: nextUrl, status: res.status });
      console.error(`  [resolve] redirect ${res.status}: ${currentUrl} → ${nextUrl}`);
      currentUrl = nextUrl;
      finalUrl = nextUrl;
      continue;
    }
    if (res.status === 200 || res.status === 206) {
      fileSize = parseInt(res.headers["content-length"] || 0, 10);
      mimeType = res.headers["content-type"] || "";
      const cd = res.headers["content-disposition"] || "";
      const fnMatch = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i);
      if (fnMatch) filename = decodeURIComponent(fnMatch[1]);
      break;
    }
    console.error(`  [resolve] HTTP ${res.status}, body: ${JSON.stringify(res.data || "").slice(0, 200)}`);
    break;
  }

  if (!sampleMagic && finalUrl) {
    try {
      const sampleRes = await axios.get(finalUrl, {
        headers: { ...headers, Range: "bytes=0-102399" },
        timeout: TIMEOUT_MS,
        maxRedirects: 5,
        validateStatus: () => true,
        responseType: "arraybuffer",
      });
      if ((sampleRes.status === 200 || sampleRes.status === 206) && Buffer.isBuffer(sampleRes.data)) {
        sampleMagic = detectMagic(sampleRes.data);
        if (!fileSize) {
          fileSize = parseInt(sampleRes.headers["content-length"] || sampleRes.data.length, 10);
        }
        if (!mimeType) mimeType = sampleRes.headers["content-type"] || "";
        const cd = sampleRes.headers["content-disposition"] || "";
        const fnMatch = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i);
        if (fnMatch && !filename) filename = decodeURIComponent(fnMatch[1]);
      }
    } catch (err) {
      console.error(`  [resolve] gagal ambil sample magic: ${err.message}`);
    }
  }

  return {
    rootUrl: finalUrl,
    redirectChain,
    fileSize,
    fileSizeHuman: formatBytes(fileSize),
    mimeType,
    filename,
    sampleMagic,
    verified: !!sampleMagic || !!fileSize,
  };
}

function detectMagic(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    return { type: "mp3", magic: "ID3", description: "MP3 audio (ID3v2 tag)" };
  }
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    return { type: "mp3", magic: "FFFA/FFFB", description: "MP3 audio (MPEG frame sync)" };
  }
  if (
    buf.length >= 8 &&
    buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70
  ) {
    const brand = buf.slice(8, 12).toString("ascii");
    return { type: "mp4", magic: "ftyp", description: `MP4 video (ftyp brand: ${brand})` };
  }
  return { type: "unknown", magic: buf.slice(0, 8).toString("hex"), description: "unknown format" };
}

export async function auth() {
  const url = `https://eta.${Y2MATE_ENDPOINT}/api/v1/auth`;
  const params = { api_key: Y2MATE_API_KEY, _: Date.now() };
  console.error("[y2mate] step 1: AUTH");
  const r = await fetchJson(url, { params });
  if (r.status !== 200) {
    throw new Error(`y2mate auth HTTP ${r.status} (kemungkinan geo-block)`);
  }
  const d = r.data;
  if (d && d.error > 0) {
    throw new Error(`y2mate auth error ${d.error}`);
  }
  if (!d || !d.key) {
    throw new Error("y2mate auth: response tidak ada key");
  }
  return { geo: d.geo, key: d.key };
}

export async function initY2mate(bearerKey) {
  const url = `https://eta.${Y2MATE_ENDPOINT}/api/v1/init`;
  const params = { _: Date.now() };
  console.error("[y2mate] step 2: INIT");
  const r = await fetchJson(url, {
    params,
    headers: { Authorization: `Bearer ${bearerKey}` },
  });
  if (r.status !== 200) {
    throw new Error(`y2mate init HTTP ${r.status}`);
  }
  const d = r.data;
  if (d && d.error > 0) {
    throw new Error(`y2mate init error ${d.error}`);
  }
  if (!d || !d.convertURL) {
    throw new Error("y2mate init: response tidak ada convertURL");
  }
  return { convertURL: d.convertURL };
}

export async function convert(convertURL, videoId, format) {
  console.error(`[y2mate] step 3: CONVERT (v=${videoId}, f=${format})`);
  const sep = convertURL.includes("?") ? "&" : "?";
  const url = `${convertURL}${sep}v=${videoId}&f=${format}&_=${Date.now()}`;
  const r = await fetchJson(url);
  if (r.status === 429) throw new Error("y2mate convert: rate-limited (429)");
  if (r.status !== 200) throw new Error(`y2mate convert HTTP ${r.status}`);
  const d = r.data;
  if (d && d.error > 0) throw new Error(`y2mate convert error ${d.error}`);

  if (d.redirect === 1 && d.redirectURL) {
    console.error("[y2mate] convert redirect → re-call");
    return convert(d.redirectURL, videoId, format);
  }
  if (d.status === "download" && d.downloadURL) {
    return { done: true, downloadURL: d.downloadURL, title: d.title };
  }
  if (d.status === "progress" && d.progressURL) {
    return {
      done: false,
      progressURL: d.progressURL,
      downloadURL: d.downloadURL,
      title: d.title,
    };
  }
  throw new Error(`y2mate convert: response tidak dikenali: ${JSON.stringify(d).slice(0, 200)}`);
}

export async function pollProgress(progressURL, downloadURL) {
  console.error("[y2mate] step 4: PROGRESS (polling...)");
  const sep = progressURL.includes("?") ? "&" : "?";
  let lastProgress = -1;
  for (let i = 1; i <= POLL_MAX_ATTEMPTS; i++) {
    const url = `${progressURL}${sep}_=${Date.now()}`;
    const r = await fetchJson(url);
    if (r.status === 429) {
      throw new Error("y2mate progress: rate-limited (429)");
    }
    if (r.status !== 200) {
      throw new Error(`y2mate progress HTTP ${r.status}`);
    }
    const d = r.data;
    if (d && d.error > 0) {
      throw new Error(`y2mate progress error ${d.error}`);
    }
    if (d.progress != null && d.progress !== lastProgress) {
      lastProgress = d.progress;
      console.error(`  [progress] ${d.progress}/3${d.title ? " — " + d.title : ""}`);
    }
    if (d.progress >= 3) {
      console.error("[y2mate] progress completed");
      return { downloadURL, title: d.title };
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`y2mate progress: timeout setelah ${POLL_MAX_ATTEMPTS} polling`);
}

export async function fallbackConvert(videoId, format) {
  const url = `${Y2MATE_FALLBACK_WORKER}/?m=i&k=${Y2MATE_API_KEY}&v=${videoId}&f=${format}&_=${Date.now()}`;
  console.error(`[y2mate] fallback worker: ${Y2MATE_FALLBACK_WORKER}`);
  const r = await fetchJson(url);
  if (r.status !== 200) {
    throw new Error(`y2mate fallback HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 200)}`);
  }
  const d = r.data;
  if (d && d.error > 0) {
    throw new Error(`y2mate fallback error ${d.error} (kemungkinan geo-block)`);
  }
  if (d.status === "download" && d.downloadURL) {
    return { done: true, downloadURL: d.downloadURL, title: d.title };
  }
  if (d.status === "progress" && d.progressURL) {
    return { done: false, progressURL: d.progressURL, downloadURL: d.downloadURL, title: d.title };
  }
  throw new Error(`y2mate fallback: response tidak dikenali: ${JSON.stringify(d).slice(0, 200)}`);
}

export async function scrapeY2mateDirect(videoId, format) {
  console.error("[y2mate] === JALUR 1: Y2MATE DIRECT (eta.etacloud.org) ===");
  let progressURL, downloadURL, title;

  try {
    const { key } = await auth();
    const { convertURL } = await initY2mate(key);
    const r = await convert(convertURL, videoId, format);
    if (r.done) {
      downloadURL = r.downloadURL;
      title = r.title;
    } else {
      const p = await pollProgress(r.progressURL, r.downloadURL);
      downloadURL = p.downloadURL;
      title = p.title || r.title;
    }
    return { provider: "y2mate-direct", downloadURL, title };
  } catch (err) {
    console.error(`[y2mate] jalur 1 gagal: ${err.message} → coba fallback worker`);
    const r = await fallbackConvert(videoId, format);
    if (r.done) {
      downloadURL = r.downloadURL;
      title = r.title;
    } else {
      const p = await pollProgress(r.progressURL, r.downloadURL);
      downloadURL = p.downloadURL;
      title = p.title || r.title;
    }
    return { provider: "y2mate-fallback-worker", downloadURL, title };
  }
}

export async function initTubeapi(videoId, format) {
  const url = TUBEAPI_INIT_WORKER + "/";
  const params = {
    v: videoId,
    f: format,
    e: "i",
    api_key: TUBEAPI_API_KEY,
    _: Date.now(),
  };
  console.error("[tubeapi] step 1: INIT");
  const r = await fetchJson(url, { params, referer: TUBEAPI_HOME + "/", origin: TUBEAPI_HOME });
  if (r.status !== 200) {
    throw new Error(`tubeapi init HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 200)}`);
  }
  const d = r.data;
  if (!d || !d.statusUrl) {
    throw new Error(`tubeapi init: response tidak ada statusUrl: ${JSON.stringify(d).slice(0, 200)}`);
  }
  return {
    statusUrl: d.statusUrl,
    title: d.title || "",
    duration: d.duration || 0,
    domain: d.domain || "",
    audioLanguages: d.availableAudioLanguages || [],
  };
}

export async function pollStatus(statusUrl, title) {
  console.error("[tubeapi] step 2: POLL status (sampai completed)");
  const url = TUBEAPI_INIT_WORKER + "/";
  const uB64 = b64encode(statusUrl);
  let lastProgress = -1;
  let lastTitle = title;

  for (let i = 1; i <= POLL_MAX_ATTEMPTS; i++) {
    const params = {
      u: uB64,
      e: "p",
      api_key: TUBEAPI_API_KEY,
      _: Date.now(),
    };
    const r = await fetchJson(url, { params, referer: TUBEAPI_HOME + "/", origin: TUBEAPI_HOME });
    if (r.status !== 200) {
      throw new Error(`tubeapi poll HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 200)}`);
    }
    const d = r.data;
    if (d && d.status === "fail") {
      throw new Error(`tubeapi poll fail: ${JSON.stringify(d).slice(0, 200)}`);
    }
    if (d.progress != null && d.progress !== lastProgress) {
      lastProgress = d.progress;
      if (d.title) lastTitle = d.title;
      console.error(`  [poll ${i}] status=${d.status} progress=${d.progress}%${lastTitle ? " — " + lastTitle : ""}`);
    }
    if (d.status === "completed" && d.downloadUrl) {
      console.error("[tubeapi] completed!");
      return { downloadUrl: d.downloadUrl, title: lastTitle, duration: d.duration };
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`tubeapi poll: timeout setelah ${POLL_MAX_ATTEMPTS} polling`);
}

export async function scrapeTubeapi(videoId, format) {
  console.error("[tubeapi] === JALUR 2: TUBEAPI (workers.dev) ===");
  const initResp = await initTubeapi(videoId, format);
  const poll = await pollStatus(initResp.statusUrl, initResp.title);
  return {
    provider: "tubeapi",
    downloadUrl: poll.downloadUrl,
    title: poll.title || initResp.title,
    duration: poll.duration || initResp.duration,
    domain: initResp.domain,
  };
}

/* ═══════════════════════════════════════════════════════════════════
   ENDPOINT EXPRESS
   ═══════════════════════════════════════════════════════════════════ */

export default function (app) {
  app.get("/download/yta", async (req, res) => {
    const { url, format = "mp3", provider = "auto", resolve = "1" } = req.query;

    if (!url) {
      return res.status(400).json({
        status: false,
        message: "Falta el parámetro url (YouTube URL o video ID)",
      });
    }

    const videoId = extractVideoId(url);
    if (!videoId) {
      return res.status(400).json({
        status: false,
        message: "No se pudo extraer el video ID de YouTube",
        received: url,
      });
    }

    const fmt = normalizeFormat(format);
    if (!fmt) {
      return res.status(400).json({
        status: false,
        message: `Formato inválido: "${format}"`,
        valid_formats: ["mp3", "mp4"],
      });
    }

    const prov = String(provider).toLowerCase();
    if (!["auto", "y2mate", "tubeapi"].includes(prov)) {
      return res.status(400).json({
        status: false,
        message: `Provider inválido: "${provider}"`,
        valid_providers: ["auto", "y2mate", "tubeapi"],
      });
    }

    const t0 = Date.now();

    try {
      let result;

      if (prov === "tubeapi") {
        const r = await scrapeTubeapi(videoId, fmt);
        result = { provider: r.provider, downloadURL: r.downloadUrl, title: r.title, duration: r.duration };
      } else if (prov === "y2mate") {
        result = await scrapeY2mateDirect(videoId, fmt);
      } else {
        // auto: y2mate primero, si falla → tubeapi
        try {
          result = await scrapeY2mateDirect(videoId, fmt);
        } catch {
          const r = await scrapeTubeapi(videoId, fmt);
          result = { provider: r.provider, downloadURL: r.downloadUrl, title: r.title, duration: r.duration };
        }
      }

      let resolved = null;
      if (resolve !== "0") {
        resolved = await resolveDownloadUrl(result.downloadURL);
      }

      res.json({
        status: true,
        data: {
          videoId,
          format: fmt,
          provider: result.provider,
          title: result.title || null,
          duration: result.duration || null,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
          download_url: resolved?.rootUrl || result.downloadURL,
          wrapper_url: result.downloadURL,
          size: resolved?.fileSizeHuman || null,
          size_bytes: resolved?.fileSize || null,
          mime: resolved?.mimeType || null,
          filename: resolved?.filename || null,
          magic: resolved?.sampleMagic || null,
          verified: resolved?.verified ?? false,
          elapsed_ms: Date.now() - t0,
        },
      });
    } catch (e) {
      res.status(502).json({
        status: false,
        message: e.message || "Error al procesar el link",
        videoId,
        format: fmt,
        provider: prov,
        elapsed_ms: Date.now() - t0,
      });
    }
  });
}