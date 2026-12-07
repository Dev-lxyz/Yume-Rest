
const axios = require("axios");
const cheerio = require("cheerio");

const BASE_URL = "https://y2mate.gs";
const TIMEOUT = 20000;
const RETRIES = 3;
const PROGRESS_POLL_MS = 3000;
const PROGRESS_MAX_TRIES = 25;

const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  Accept: "text/html,application/json,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Origin: BASE_URL,
  Referer: BASE_URL + "/"
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const b64 = str => Buffer.from(str, "base64").toString("binary");

async function fetchText(url, opts = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const res = await axios.get(url, {
        timeout: TIMEOUT,
        headers: { ...BROWSER_HEADERS, ...(opts.headers || {}) },
        responseType: opts.responseType || "text",
        validateStatus: status => status >= 200 && status < 300
      });
      return res.data;
    } catch (err) {
      lastErr = err;
      const status = err.response?.status;
      if (status === 429 && attempt < RETRIES) {
        await sleep(Math.min(2000 * attempt, 10000));
        continue;
      }
      if (status && status < 500 && status !== 429) break;
      if (attempt < RETRIES) await sleep(1200 * attempt);
    }
  }
  const status = lastErr?.response?.status;
  throw new Error(`Error al obtener ${url}: ${status ? `HTTP ${status}` : lastErr?.message || "Error desconocido"}`);
}

function extractVideoId(input) {
  const match = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([a-zA-Z0-9_-]{11})/.exec(input);
  return match ? match[1] : null;
}

function extractJsonLd($) {
  const out = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      out.push(JSON.parse($(el).text()));
    } catch (_) {}
  });
  return out;
}

function parseSiteScript(js) {
  const endpoint = (js.match(/endpoint\s*=\s*atob\(["']([^"']+)["']\)/) || [])[1];
  const progressMatch = js.match(/var o=\[("checking video"[^\]]+)\]/);
  const progressList = progressMatch
    ? progressMatch[1].split(",").map(s => s.trim().replace(/^"|"$/g, ""))
    : ["checking video", "extracting video", "converting video", "completed"];
  const fallbackWorkers = (js.match(/atob\(["'](aHR0cHM6Ly9mYW5jeS1zZWEtNWQzZC5ob2x5LWJyZWV6ZS1mZWM1LndvcmtlcnMuZGV2Lz9tPWk=)["']\)/) || [])[1];

  return {
    api_endpoint_host: endpoint ? "eta." + b64(endpoint) : null,
    api_endpoint_raw: endpoint ? b64(endpoint) : null,
    fallback_api: fallbackWorkers ? b64(fallbackWorkers) : null,
    progress_stages: progressList
  };
}

function parseQualityAndLimits($) {
  const text = $(".text").text().replace(/\s+/g, " ").trim();
  const audio = (text.match(/MP3\s*([0-9]+kbps)\s*\/\s*up to\s*([0-9]+ minutes)/i) || []).slice(1);
  const video = (text.match(/MP4\s*up to\s*([0-9]+p)\s*\/\s*up to\s*([0-9]+ minutes)/i) || []).slice(1);

  return {
    audio: {
      format: "MP3",
      bitrate: audio[0] || null,
      max_duration: audio[1] || null
    },
    video: {
      format: "MP4",
      max_quality: video[0] || null,
      max_duration: video[1] || null
    },
    output_formats: $(".form__formats button").map((_, el) => ({
      format: $(el).text().trim().toUpperCase(),
      active_by_default: $(el).hasClass("active")
    })).get()
  };
}

function parseFaq($) {
  const faq = [];
  $(".collapses .collapse").each((_, el) => {
    const question = $(el).find(".collapse__header").first().text().trim();
    const answer = $(el).find(".collapse__body").first().text().replace(/\s+/g, " ").trim();
    if (question) faq.push({ question, answer });
  });
  return faq;
}

async function scrapeSite() {
  const html = await fetchText(BASE_URL + "/");
  const $ = cheerio.load(html);

  let jsUrl = $("script[src]").filter((_, el) => /y2mate\.js/.test($(el).attr("src") || "")).first().attr("src") || "";
  if (jsUrl.startsWith("/")) jsUrl = BASE_URL + jsUrl;

  const backend = jsUrl ? parseSiteScript(await fetchText(jsUrl)) : {};
  let apiKey = "";

  $("script").each((_, el) => {
    if (apiKey) return;
    const match = ($(el).text() || "").match(/var\s+apiKey\s*=\s*['"]([^'"]+)['"]/);
    if (match) apiKey = match[1];
  });

  backend.api_key_found = Boolean(apiKey);
  backend.api_key = apiKey || null;

  let faq = [];
  try {
    const faqHtml = await fetchText(BASE_URL + "/faq/");
    faq = parseFaq(cheerio.load(faqHtml));
  } catch (_) {}

  return {
    site: {
      title: $("title").text().trim(),
      description: $('meta[name="description"]').attr("content") || "",
      og_title: $('meta[property="og:title"]').attr("content") || "",
      og_description: $('meta[property="og:description"]').attr("content") || "",
      og_image: $('meta[property="og:image"]').attr("content") || "",
      canonical: $('link[rel="canonical"]').attr("href") || "",
      language: $("html").attr("lang") || "",
      json_ld: extractJsonLd($)
    },
    converter: parseQualityAndLimits($),
    backend,
    faq
  };
}

async function convertViaApi(videoId, format, site) {
  const result = {
    video_id: videoId,
    format,
    status: "unknown",
    title: null,
    progress: null,
    progress_stage: null,
    download_url: null,
    error_code: null,
    message: null
  };

  try {
    const { apiKey, api_endpoint_host, progress_stages = [] } = site;
    if (!apiKey || !api_endpoint_host) {
      throw new Error("No se encontró la API key o el endpoint de conversión");
    }

    const authUrl = `https://${api_endpoint_host}/api/v1/auth?api_key=${encodeURIComponent(apiKey)}&_=${Date.now()}`;
    const auth = await fetchText(authUrl, { responseType: "json" });

    if (!auth?.key || auth.err > 0) {
      result.status = "error";
      result.error_code = auth?.err ?? null;
      result.message = "Autenticación API fallida";
      return result;
    }

    const init = await fetchText(`https://${api_endpoint_host}/api/v1/init?_=${Date.now()}`, {
      responseType: "json",
      headers: { Authorization: "Bearer " + auth.key }
    });

    if (!init?.convertURL || init.error > 0) {
      result.status = "error";
      result.error_code = init?.error ?? null;
      result.message = "No se pudo iniciar la conversión";
      return result;
    }

    let convertUrl = init.convertURL;
    let data = null;

    for (let i = 0; i < 4; i++) {
      data = await fetchText(`${convertUrl}&v=${videoId}&f=${format}&_=${Date.now()}`, {
        responseType: "json"
      });

      if (!data) break;

      if (data.error > 0) {
        result.status = "error";
        result.error_code = data.error;
        result.message = "Error durante la conversión: " + data.error;
        return result;
      }

      if (data.redirect === 1 && data.redirectURL) {
        convertUrl = data.redirectURL.split("&v=")[0];
        continue;
      }
      break;
    }

    if (!data) {
      result.status = "error";
      result.message = "Respuesta de conversión vacía";
      return result;
    }

    result.title = data.title || null;

    if (data.status === "download" || (data.downloadURL && !data.progressURL)) {
      result.status = "completed";
      result.progress = 3;
      result.progress_stage = "completed";
      result.download_url = data.downloadURL || null;
      result.message = "Conversión completada";
      return result;
    }

    if (data.progressURL) {
      result.status = "processing";
      result.message = "Conversión en proceso";

      for (let i = 0; i < PROGRESS_MAX_TRIES; i++) {
        await sleep(PROGRESS_POLL_MS);

        let progressData;
        try {
          progressData = await fetchText(`${data.progressURL}&_=${Date.now()}`, {
            responseType: "json"
          });
        } catch (_) {
          continue;
        }

        if (!progressData) continue;

        if (progressData.error > 0) {
          result.status = "error";
          result.error_code = progressData.error;
          result.message = "Error durante el procesamiento: " + progressData.error;
          return result;
        }

        if (progressData.title && !result.title) result.title = progressData.title;

        result.progress = progressData.progress ?? null;
        result.progress_stage = progressStages[progressData.progress] || String(progressData.progress ?? "");

        if (progressData.progress >= 3) {
          result.status = "completed";
          result.download_url = progressData.downloadURL || data.downloadURL || null;
          result.message = "Conversión completada";
          return result;
        }
      }

      result.status = "timeout";
      result.message = "Tiempo de espera agotado durante la conversión";
      return result;
    }

    result.status = "unknown";
    result.message = "Respuesta no reconocida";
    result.raw = data;
    return result;
  } catch (err) {
    result.status = "error";
    result.message = err.message;
    return result;
  }
}

module.exports = function (app) {
  app.get("/dl/ytmp3", async (req, res) => {
    try {
      const { url, format = "mp3" } = req.query;

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "El parámetro url es obligatorio"
        });
      }

      if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
        return res.status(400).json({
          status: false,
          message: "La URL proporcionada no es válida"
        });
      }

      const videoId = extractVideoId(url);

      if (!videoId) {
        return res.status(400).json({
          status: false,
          message: "URL de YouTube inválida. Usa watch, shorts, live, embed o youtu.be"
        });
      }

      const requestedFormat = String(format).toLowerCase();

      if (!["mp3", "mp4"].includes(requestedFormat)) {
        return res.status(400).json({
          status: false,
          message: "Formato inválido. Formatos disponibles: mp3, mp4"
        });
      }

      const siteData = await scrapeSite();
      const conversion = await convertViaApi(videoId, requestedFormat, siteData.backend);

      return res.json({
        status: conversion.status === "completed",
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        data: {
          title: conversion.title,
          video_id: videoId,
          source_url: url,
          format: requestedFormat,
          conversion,
          site: siteData.site,
          limits: siteData.converter
        }
      });
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      });
    }
  });
};
