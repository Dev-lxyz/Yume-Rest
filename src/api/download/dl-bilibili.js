
const axios = require('axios');

module.exports = function (app) {
  const DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    Origin: 'https://www.bilibili.tv',
    Referer: 'https://www.bilibili.tv/'
  };

  function extractVideoId(rawInput) {
    if (typeof rawInput !== 'string') return '';
    const trimmed = rawInput.trim();
    const match = trimmed.match(/\/video\/(\d+)/i);
    if (match && match[1]) return match[1];
    const digitsOnly = trimmed.match(/^\d+$/);
    return digitsOnly ? digitsOnly[0] : '';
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
    const m = html.match(re1) || html.match(re2);
    return m && typeof m[1] === 'string' ? m[1].trim() : '';
  }

  function extractTitle(html) {
    const ogTitle = extractMetaContent(html, 'property', 'og:title');
    if (ogTitle) return ogTitle.replace(/\s*\|\s*bilibili$/i, '').trim();

    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      return titleMatch[1].replace(/\s*-\s*Bstation$/i, '').replace(/\s*\|\s*bilibili$/i, '').trim();
    }
    return '';
  }

  function extractThumbnail(html) {
    const ogImage = normalizeUrl(extractMetaContent(html, 'property', 'og:image'));
    if (ogImage && !ogImage.includes('share-cover.png')) return ogImage;

    const picMatch = html.match(/https?:(?:\\u002F|\\\/|\/)+pic\.bstarstatic\.com(?:\\u002F|\\\/|\/)+ugc(?:\\u002F|\\\/|\/)+[a-zA-Z0-9._-]+/i);
    if (picMatch && picMatch[0]) return normalizeUrl(picMatch[0]);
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
    } catch (_) {
      pathname = lower.split('?')[0];
    }

    return pathname.endsWith('.mp4');
  }

  function scoreMp4Url(urlStr) {
    const lower = urlStr.toLowerCase();
    let score = 1;
    if (/\.mp4($|[?#])/i.test(urlStr)) score += 5;
    if (/1080|720|480|360/i.test(lower)) score += 2;
    if (lower.includes('bstarstatic') || lower.includes('bilivideo') || lower.includes('biliintl') || lower.includes('akamaized') || lower.includes('cloudfront')) score += 3;
    if (lower.includes('watermark') || lower.includes('preview_clip')) score -= 2;
    return score;
  }

  function collectMp4FromObject(node, outSet, depth = 0, parentKey = '') {
    if (!node || depth > 10 || outSet.size > 150) return;

    if (typeof node === 'string') {
      const norm = normalizeUrl(node);
      if (isStrictMp4Url(norm)) outSet.add(norm);
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node) collectMp4FromObject(item, outSet, depth + 1, parentKey);
      return;
    }

    if (typeof node === 'object') {
      for (const k of Object.keys(node)) {
        const kl = k.toLowerCase();
        if (['audio', 'audios', 'dash', 'subtitle', 'subtitles'].includes(kl)) continue;

        if (['url', 'play_url', 'playurl', 'video_url', 'download_url', 'backup_url', 'backupurl', 'durl'].includes(kl) && typeof node[k] === 'string') {
          const norm = normalizeUrl(node[k]);
          if (isStrictMp4Url(norm)) outSet.add(norm);
        }

        collectMp4FromObject(node[k], outSet, depth + 1, k);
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

  function extractEmbeddedStateMp4(html) {
    const candidates = new Set();
    const patterns = [
      /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
      /<script[^>]*>[\s\S]*?window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i,
      /<script[^>]*>[\s\S]*?window\.__PLAYINFO__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i,
      /<script[^>]*>[\s\S]*?window\.__NUXT__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match && match[1]) {
        try {
          collectMp4FromObject(JSON.parse(match[1].trim()), candidates);
        } catch (_) {}
      }
    }
    return pickBestMp4(candidates);
  }

  function extractMp4FromHtml(html) {
    const fromState = extractEmbeddedStateMp4(html);
    if (fromState) return fromState;

    const normalizedHtml = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
    const matches = normalizedHtml.match(/https?:\/\/[^\s"'<>\\)]+\.mp4(?:[?#][^\s"'<>\\)]*)?/gi) || [];
    const candidates = new Set();

    for (const item of matches) {
      const clean = normalizeUrl(item.replace(/[,;\]}]+$/, ''));
      if (isStrictMp4Url(clean)) candidates.add(clean);
    }
    return pickBestMp4(candidates);
  }

  async function fetchPlayUrlMp4(aid, pageUrl) {
    if (!aid) return '';

    const requestConfigs = [
      {
        url: 'https://api.bilibili.tv/intl/gateway/web/playurl',
        params: { s_locale: 'id_ID', platform: 'web', aid, qn: '64', type: '0', device: 'wap', fourk: '0', fnval: '1', fnver: '0' }
      },
      {
        url: 'https://api.bilibili.tv/intl/gateway/web/playurl',
        params: { s_locale: 'id_ID', platform: 'web', aid, qn: '64', type: '0', device: 'html5', fourk: '0', fnval: '1', fnver: '0' }
      },
      {
        url: 'https://api.bilibili.tv/intl/gateway/web/playurl',
        params: { s_locale: 'id_ID', platform: 'web', aid, qn: '64', type: '0' }
      },
      {
        url: 'https://api.bilibili.tv/intl/gateway/m/playurl',
        params: { s_locale: 'id_ID', platform: 'h5', aid, qn: '64', type: '0', fnval: '1' }
      }
    ];

    const candidates = new Set();

    for (const cfg of requestConfigs) {
      try {
        const response = await axios.get(cfg.url, {
          params: cfg.params,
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
      } catch (_) {}
    }

    return pickBestMp4(candidates);
  }

  async function scrape(input) {
    const sourceUrl = String(input || '').trim();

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
          error: `Gagal mengambil halaman video (HTTP ${status})`
        };
      }

      const title = extractTitle(html);
      const thumbnail = extractThumbnail(html);
      const aid = extractVideoId(sourceUrl);

      let downloadUrl = extractMp4FromHtml(html);
      if (!downloadUrl && aid) downloadUrl = await fetchPlayUrlMp4(aid, sourceUrl);
      if (!isStrictMp4Url(downloadUrl)) downloadUrl = '';

      return {
        ok: true,
        source: 'bilibili.tv',
        input: sourceUrl,
        status,
        data: {
          title: title || null,
          thumbnail: thumbnail || null,
          downloadUrl: downloadUrl || null,
          format: downloadUrl ? 'mp4' : null
        }
      };
    } catch (err) {
      return {
        ok: false,
        source: 'bilibili.tv',
        input: sourceUrl,
        status: err.response?.status || 0,
        error: err.message || 'Terjadi kesalahan saat scraping'
      };
    }
  }

  app.get('/download/bilibili', async (req, res) => {
    const url = req.query.url;

    if (!url) {
      return res.status(400).json({
        ok: false,
        error: 'Parameter url wajib diisi',
        example: '/download/bilibili?url=https://www.bilibili.tv/id/video/123456'
      });
    }

    let parsed;
    try {
      parsed = new URL(url);
    } catch (_) {
      return res.status(400).json({ ok: false, error: 'URL tidak valid' });
    }

    if (!['bilibili.tv', 'www.bilibili.tv'].includes(parsed.hostname)) {
      return res.status(400).json({ ok: false, error: 'URL harus berasal dari bilibili.tv' });
    }

    const result = await scrape(url);
    return res.status(result.ok ? 200 : 500).json(result);
  });
};
