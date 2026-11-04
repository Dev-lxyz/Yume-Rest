module.exports = function (app) {
  const SITE = 'https://convertytmp3.org';
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const SLEEP = (ms) => new Promise((r) => setTimeout(r, ms));

  function hdr(extra = {}) {
    return {
      'User-Agent': UA,
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      Origin: SITE,
      Referer: SITE + '/',
      ...extra,
    };
  }

  async function get(url, { headers = hdr(), json = true, timeout = 60000 } = {}) {
    const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
    const body = json ? await res.json().catch(() => null) : await res.text();
    return { status: res.status, body };
  }

  // --- 1. Scrape homepage: apiKey + ruta del bundle JS ---
  async function scrapeHome() {
    const { status, body } = await get(SITE, { json: false });
    if (status !== 200 || typeof body !== 'string') throw new Error(`homepage HTTP ${status}`);
    const key = body.match(/var\s+apiKey\s*=\s*'([^']+)'/)?.[1];
    const jsPath = body.match(/<script[^>]+src="(\/js\/[^"]+\.js)"/)?.[1];
    if (!key) throw new Error('apiKey no encontrado');
    if (!jsPath) throw new Error('ruta JS no encontrada');
    return { apiKey: key, jsPath };
  }

  // --- 2. Scrape bundle JS: endpoint principal (atob) + fallback ---
  async function scrapeEndpoints(jsPath) {
    const { status, body } = await get(SITE + jsPath, { json: false });
    if (status !== 200 || typeof body !== 'string') throw new Error(`JS bundle HTTP ${status}`);
    const atobs = [...body.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)].map((m) => m[1]);
    const decoded = atobs.map((s) => {
      try { return Buffer.from(s, 'base64').toString('utf8'); } catch { return ''; }
    });
    const endpoint = decoded.find((s) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s));
    const fallback = decoded.find((s) => s.startsWith('https://') && s.includes('workers.dev'));
    if (!endpoint) throw new Error('endpoint no encontrado en JS');
    return { endpoint, fallback: fallback || null };
  }

  // --- 3. Auth -> Init ---
  async function authInit(apiKey, endpoint) {
    const ts = Date.now();
    const auth = await get(`https://epsilon.${endpoint}/api/v1/auth?api_key=${apiKey}&_=${ts}`);
    if (auth.status === 403) throw new Error('auth HTTP 403 — IP bloqueada');
    const a = auth.body;
    if (!a || a.error > 0 || !a.key) throw new Error(`auth falló: ${JSON.stringify(a)}`);
    const init = await get(`https://epsilon.${endpoint}/api/v1/init?_=${Date.now()}`, {
      headers: hdr({ Authorization: `Bearer ${a.key}` }),
    });
    const i = init.body;
    if (!i || i.error > 0 || !i.convertURL) throw new Error(`init falló: ${JSON.stringify(i)}`);
    return i.convertURL;
  }

  // --- 4. Convert (sigue redirects) ---
  async function convert(convertURL, id, format) {
    let url = `${convertURL}&v=${id}&f=${format}&_=${Date.now()}`;
    for (let n = 0; n < 5; n++) {
      const { status, body } = await get(url);
      if (status === 429) throw new Error('HTTP 429 — rate limit');
      if (!body || body.error > 0) throw new Error(`convert falló: ${JSON.stringify(body)}`);
      if (body.redirect && body.redirectURL) {
        url = `${body.redirectURL}&v=${id}&f=${format}&_=${Date.now()}`;
        continue;
      }
      return body;
    }
    throw new Error('demasiados redirects en convert');
  }

  // --- 5. Poll progress hasta completar ---
  async function pollProgress(progressURL, downloadURL, id, format) {
    for (let n = 0; n < 100; n++) {
      const { status, body } = await get(`${progressURL}&_=${Date.now()}`);
      if (status === 429) throw new Error('HTTP 429 — rate limit');
      if (!body || body.error > 0) throw new Error(`progress falló: ${JSON.stringify(body)}`);
      if (body.progress >= 3 || !body.progress) return body.title || '';
      await SLEEP(3000);
    }
    throw new Error('timeout de progreso (5 min)');
  }

  // --- 6. Fallback interno (workers.dev) ---
  async function viaFallback(fallback, apiKey, id, format) {
    const url = `${fallback}&k=${apiKey}&v=${id}&f=${format}&_=${Date.now()}`;
    const { status, body } = await get(url);
    if (status !== 200 || !body) throw new Error(`fallback HTTP ${status}`);
    if (body.error > 0) throw new Error(`fallback error ${body.error}`);
    return body;
  }

  // --- Utilidad: extraer ID de YouTube ---
  function videoId(url) {
    const m = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([A-Za-z0-9_-]{11})/.exec(url);
    if (m) return m[1];
    if (/^[A-Za-z0-9_-]{11}$/.test(url)) return url;
    throw new Error('Enlace de YouTube no reconocido');
  }

  // --- Función principal (equivalente a ytmp3 del script) ---
  async function ytmp3(link, format = 'mp3') {
    if (!/^(mp3|mp4)$/.test(format)) throw new Error('El formato debe ser mp3 o mp4');
    const id = videoId(link);

    const home = await scrapeHome();
    const { endpoint, fallback } = await scrapeEndpoints(home.jsPath);

    let result;
    try {
      const convertURL = await authInit(home.apiKey, endpoint);
      result = await convert(convertURL, id, format);
      if (result.progressURL) {
        const title = await pollProgress(result.progressURL, result.downloadURL, id, format);
        result.title = result.title || title;
      }
    } catch (e) {
      if (!fallback) throw e;
      result = await viaFallback(fallback, home.apiKey, id, format);
      if (result.progressURL) {
        const title = await pollProgress(result.progressURL, result.downloadURL, id, format);
        result.title = result.title || title;
      }
    }

    if (!result.downloadURL) throw new Error('downloadURL ausente en la respuesta');
    const download = `${result.downloadURL}&v=${id}&f=${format}&r=new.convertytmp3.org`;
    return { title: result.title || '', id, format, download };
  }

  // ============================================================
  // ENDPOINT RAW
  // ============================================================
  app.get('/download/ytmp32', async (req, res) => {
    const { url, format = 'mp3' } = req.query;

    if (!url) {
      return res.status(400).json({ error: "Falta el parámetro 'url' (enlace de YouTube)" });
    }

    try {
      const info = await ytmp3(url, format);
      // Respuesta RAW: el JSON tal cual lo devuelve la lógica del script
      res.json(info);
    } catch (err) {
      // Error RAW también: solo el mensaje, sin envoltorios
      res.status(502).json({ error: err.message });
    }
  });
};