
const axios = require('axios');

module.exports = function (app) {
  const BASE_URL = 'https://www.bilibili.tv';
  const API_URL = 'https://api.bilibili.tv/intl/gateway/web/playurl';

  const DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    Origin: BASE_URL,
    Referer: BASE_URL + '/'
  };

  function extractVideoId(rawInput) {
    if (typeof rawInput !== 'string') return '';
    const trimmed = rawInput.trim();
    const match = trimmed.match(/\/video\/(\d+)/i);
    if (match) return match[1];
    return /^\d+$/.test(trimmed) ? trimmed : '';
  }

  function normalizeUrl(urlStr) {
    if (typeof urlStr !== 'string') return '';
    let clean = urlStr.trim();
    if (!clean) return '';
    clean = clean.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
    if (clean.startsWith('//')) clean = `https:${clean}`;
    return clean;
  }

  function extractMetaContent(html, attrName, attrValue) {
    const escapedAttr = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(`<meta[^>]*${attrName}=["']${escapedAttr}["'][^>]*content=["']([^"']*)["'][^>]*>`, 'i');
    const re2 = new RegExp(`<meta[^>]*content=["']([^"']*)["'][^>]*${attrName}=["']${escapedAttr}["'][^>]*>`, 'i');
    const match = html.match(re1) || html.match(re2);
    return match?.[1]?.trim() || '';
  }

  function extractTitle(html) {
    const ogTitle = extractMetaContent(html, 'property', 'og:title');
    if (ogTitle) return ogTitle.replace(/\s*\|\s*bilibili$/i, '').trim();

    const match = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    return match?.[1]
      ? match[1].replace(/\s*-\s*Bstation$/i, '').replace(/\s*\|\s*bilibili$/i, '').trim()
      : '';
  }

  function extractThumbnail(html) {
    const ogImage = normalizeUrl(extractMetaContent(html, 'property', 'og:image'));
    if (ogImage && !ogImage.includes('share-cover.png')) return ogImage;

    const match = html.match(/https?:(?:\\u002F|\\\/|\/)+pic\.bstarstatic\.com(?:\\u002F|\\\/|\/)+ugc(?:\\u002F|\\\/|\/)+[a-zA-Z0-9._-]+/i);
    if (match?.[0]) return normalizeUrl(match[0]);
    return ogImage || '';
  }

  function isStrictMp4Url(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return false;
    const clean = normalizeUrl(urlStr);
    if (!/^https?:\/\//i.test(clean)) return false;

    const lower = clean.toLowerCase();
    if (lower.includes('.m4s') || lower.includes('.m3u8') || lower.includes('.mpd')) return false;
    if (lower.includes('/video/') && lower.includes('bilibili.tv')) return false;

    let pathname = '';
    try {
      pathname = new URL(clean).pathname.toLowerCase();
    } catch {
      pathname = lower.split('?')[0];
    }

    return pathname.endsWith('.mp4');
  }

  function scoreMp4Url(urlStr) {
    const lower = urlStr.toLowerCase();
    let score = 1;
    if (/\.mp4($|[?#])/i.test(urlStr)) score += 5;
    if (/1080|720|480|360/i.test(lower)) score += 2;
    if (/bstarstatic|bilivideo|biliintl|akamaized|cloudfront/i.test(lower)) score += 3;
    if (/watermark|preview_clip/i.test(lower)) score -= 2;
    return score;
  }

  function collectMp4FromObject(node, outSet, depth = 0) {
    if (!node || depth > 12 || outSet.size > 200) return;

    if (typeof node === 'string') {
      const normalized = normalizeUrl(node);
      if (isStrictMp4Url(normalized)) outSet.add(normalized);
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node) collectMp4FromObject(item, outSet, depth + 1);
      return;
    }

    if (typeof node === 'object') {
      for (const key of Object.keys(node)) {
        if (['audio', 'audios', 'dash', 'subtitle', 'subtitles'].includes(key.toLowerCase())) continue;

        collectMp4FromObject(node[key], outSet, depth + 1);
      }
    }
  }

  function pickBestMp4(candidates) {
    let bestUrl = '';
    let bestScore = -999;

    for (const url of candidates) {
      if (!isStrictMp4Url(url)) continue;
      const score = scoreMp4Url(url);
      if (score > bestScore) {
        bestScore = score;
        bestUrl = url;
      }
    }

    return bestUrl;
  }

  function extractJsonStates(html) {
    const states = [];
    const patterns = [
      /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
      /window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?/i,
      /window\.__PLAYINFO__\s*=\s*(\{[\s\S]*?\})\s*;?/i,
      /window\.__NUXT__\s*=\s*(\{[\s\S]*?\})\s*;?/i
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (!match?.[1]) continue;

      try {
        states.push(JSON.parse(match[1].trim()));
      } catch {}
    }

    return states;
  }

  function extractEmbeddedStateMp4(html) {
    const candidates = new Set();

    for (const state of extractJsonStates(html)) {
      collectMp4FromObject(state, candidates);
    }

    return pickBestMp4(candidates);
  }

  function findValueByKeys(node, keys, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 12) return null;

    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findValueByKeys(item, keys, depth + 1);
        if (found !== null) return found;
      }
      return null;
    }

    for (const key of keys) {
      if (node[key] !== undefined && node[key] !== null && node[key] !== '') {
        return node[key];
      }
    }

    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') {
        const found = findValueByKeys(value, keys, depth + 1);
        if (found !== null) return found;
      }
    }

    return null;
  }

  function findStatsObject(node, depth = 0, best = { score: 0, data: null }) {
    if (!node || typeof node !== 'object' || depth > 12) return best.data;

    if (Array.isArray(node)) {
      for (const item of node) findStatsObject(item, depth + 1, best);
      return best.data;
    }

    const keys = Object.keys(node).map(key => key.toLowerCase());
    const statKeys = ['like', 'likes', 'likecount', 'reply', 'comment', 'comments', 'view', 'views', 'share', 'favorite', 'danmaku'];
    const score = statKeys.filter(key => keys.includes(key)).length;

    if (score > best.score) {
      best.score = score;
      best.data = node;
    }

    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') findStatsObject(value, depth + 1, best);
    }

    return best.data;
  }

  function extractStatistics(html) {
    const states = extractJsonStates(html);
    let stats = null;
    let cid = null;

    for (const state of states) {
      stats = findStatsObject(state) || stats;
      cid = cid || findValueByKeys(state, ['cid', 'videoCid', 'video_cid']);
    }

    const getNumber = (...keys) => {
      if (!stats) return null;

      for (const key of keys) {
        const value = stats[key];
        if (value !== undefined && value !== null && value !== '') {
          const number = Number(value);
          if (Number.isFinite(number)) return number;
        }
      }

      return null;
    };

    return {
      cid: cid ? String(cid) : null,
      likes: getNumber('like', 'likes', 'likeCount', 'like_count'),
      comments: getNumber('reply', 'comment', 'comments', 'commentCount', 'comment_count'),
      views: getNumber('view', 'views', 'viewCount', 'view_count', 'play'),
      shares: getNumber('share', 'shares', 'shareCount', 'share_count'),
      favorites: getNumber('favorite', 'favorites', 'favoriteCount', 'favorite_count'),
      danmaku: getNumber('danmaku', 'danmakuCount', 'danmaku_count')
    };
  }

  function extractMp4FromHtml(html) {
    const fromState = extractEmbeddedStateMp4(html);
    if (fromState) return fromState;

    const normalizedHtml = html
      .replace(/\\u002F/gi, '/')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&')
      .replace(/\\u0026/gi, '&');

    const matches = normalizedHtml.match(/https?:\/\/[^\s"'<>\\)]+\.mp4(?:[?#][^\s"'<>\\)]*)?/gi) || [];
    const candidates = new Set();

    for (const item of matches) {
      const clean = normalizeUrl(item.replace(/[,;\]}]+$/, ''));
      if (isStrictMp4Url(clean)) candidates.add(clean);
    }

    return pickBestMp4(candidates);
  }

  async function fetchPlayUrlMp4(aid, cid, pageUrl) {
    if (!aid) return '';

    const requestConfigs = [
      {
        url: API_URL,
        params: { s_locale: 'id_ID', platform: 'web', aid, cid, qn: '64', type: '0', device: 'html5', fourk: '0', fnval: '0', fnver: '0' }
      },
      {
        url: API_URL,
        params: { s_locale: 'id_ID', platform: 'web', aid, cid, qn: '80', type: '0', device: 'wap', fourk: '0', fnval: '0', fnver: '0' }
      },
      {
        url: API_URL,
        params: { s_locale: 'id_ID', platform: 'web', aid, cid, qn: '64', type: '0', fnval: '1', fnver: '0' }
      },
      {
        url: 'https://api.bilibili.tv/intl/gateway/m/playurl',
        params: { s_locale: 'id_ID', platform: 'h5', aid, cid, qn: '64', type: '0', fnval: '0' }
      }
    ];

    const candidates = new Set();

    for (const config of requestConfigs) {
      try {
        const response = await axios.get(config.url, {
          params: config.params,
          headers: {
            ...DEFAULT_HEADERS,
            Accept: 'application/json, text/plain, */*',
            Referer: pageUrl
          },
          timeout: 15000,
          validateStatus: () => true
        });

        if (response.status >= 200 && response.status < 300 && response.data) {
          collectMp4FromObject(response.data, candidates);
          const best = pickBestMp4(candidates);
          if (best) return best;
        }
      } catch {}
    }

    return pickBestMp4(candidates);
  }

  async function scrape(input) {
    const sourceUrl = String(input || '').trim();
    const videoId = extractVideoId(sourceUrl);

    try {
      const response = await axios.get(sourceUrl, {
        headers: DEFAULT_HEADERS,
        timeout: 20000,
        validateStatus: () => true
      });

      const status = response.status;
      const html = typeof response.data === 'string' ? response.data : '';

      if (status < 200 || status >= 400 || !html) {
        return {
          ok: false,
          source: 'bilibili.tv',
          input: sourceUrl,
          status,
          error: `No se pudo obtener la página del video (HTTP ${status})`
        };
      }

      const title = extractTitle(html);
      const thumbnail = extractThumbnail(html);
      const statistics = extractStatistics(html);

      let downloadUrl = extractMp4FromHtml(html);

      if (!downloadUrl && videoId && statistics.cid) {
        downloadUrl = await fetchPlayUrlMp4(videoId, statistics.cid, sourceUrl);
      }

      if (!isStrictMp4Url(downloadUrl)) downloadUrl = '';

      return {
        ok: true,
        source: 'bilibili.tv',
        input: sourceUrl,
        status,
        data: {
          title: title || null,
          thumbnail: thumbnail || null,
          likes: statistics.likes,
          comments: statistics.comments,
          views: statistics.views,
          shares: statistics.shares,
          favorites: statistics.favorites,
          danmaku: statistics.danmaku,
          downloadUrl: downloadUrl || null,
          format: downloadUrl ? 'mp4' : null
        }
      };
    } catch (error) {
      return {
        ok: false,
        source: 'bilibili.tv',
        input: sourceUrl,
        status: error.response?.status || 0,
        error: error.message || 'Ocurrió un error al extraer el video'
      };
    }
  }

  app.get('/download/bilibili', async (req, res) => {
    const url = req.query.url;

    if (!url) {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'El parámetro url es obligatorio',
        example: '/download/bilibili?url=https://www.bilibili.tv/en/video/4790841577701376'
      });
    }

    let parsed;

    try {
      parsed = new URL(url);
    } catch {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'La URL no es válida'
      });
    }

    if (!['bilibili.tv', 'www.bilibili.tv'].includes(parsed.hostname)) {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'Solo se permiten enlaces de bilibili.tv'
      });
    }

    if (!extractVideoId(url)) {
      return res.status(400).json({
        status: 400,
        ok: false,
        error: 'No se pudo identificar el ID del video'
      });
    }

    const result = await scrape(url);

    return res.status(result.ok ? 200 : result.status || 500).json({
      status: result.status || 500,
      creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
      ...result
    });
  });
};
