/*module.exports = function (app) {
  const axios = require("axios");

  const BASE = "https://api-v2.soundcloud.com";

  const HEADERS = {
    Origin: "https://soundcloud.com",
    Referer: "https://soundcloud.com/",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
  };

  let cachedClientId = null;

  function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  function formatNumber(num) {
    return Number(num || 0).toLocaleString("en-US");
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr);
    return `${String(d.getDate()).padStart(2, "0")}/${String(
      d.getMonth() + 1
    ).padStart(2, "0")}/${d.getFullYear()}`;
  }

  async function getClientId() {
    if (cachedClientId) return cachedClientId;

    const html = await axios.get("https://soundcloud.com", { headers: HEADERS });
    const scripts = html.data.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/.+?\.js/g);

    for (const js of scripts) {
      const res = await axios.get(js);
      const match = res.data.match(/client_id\s*:\s*"([a-zA-Z0-9]{32})"/);
      if (match) {
        cachedClientId = match[1];
        return cachedClientId;
      }
    }

    throw new Error("No se pudo obtener client_id");
  }

  async function resolveStream(track, client_id) {
    const transcoding = track.media?.transcodings?.find(
      t => t.format.protocol === "progressive"
    );

    if (!transcoding) return null;

    const res = await axios.get(transcoding.url, {
      headers: HEADERS,
      params: {
        client_id,
        track_authorization: track.track_authorization
      }
    });

    return res.data.url;
  }

  app.get("/api/play/soundcloud", async (req, res) => {
    try {
      const { q } = req.query;

      if (!q) {
        return res.status(400).json({
          status: false,
          message: '🍡 Falta parámetro "?q="'
        });
      }

      const client_id = await getClientId();
      const search = await axios.get(`${BASE}/search/tracks`, {
        headers: HEADERS,
        params: {
          q,
          client_id,
          limit: 1
        }
      });

      const track = search.data?.collection?.[0];

      if (!track) {
        return res.status(404).json({
          status: false,
          error: "No se encontró resultado"
        });
      }

      const download_url = await resolveStream(track, client_id);

      res.json({
        status: true,
        result: {
          title: track.title,
          artist: track.user?.username,
          duration: formatDuration(track.duration),
          created: formatDate(track.created_at),
          plays: formatNumber(track.playback_count),
          likes: formatNumber(track.likes_count),
          comments: formatNumber(track.comment_count),
          genre: track.genre,
          description: track.description,
          image: track.artwork_url
            ? track.artwork_url.replace("-large", "-t500x500")
            : null,
          link: track.permalink_url,
          url: download_url || null
        }
      });

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      });
    }
  });
};*/


module.exports = function (app) {
  const axios = require('axios')
  const fs = require('fs')
  const path = require('path')
  const crypto = require('crypto')

  const BASE = 'https://api-v2.soundcloud.com'
  const FILES_DIR = path.join(process.cwd(), 'files')

  if (!fs.existsSync(FILES_DIR)) {
    try { fs.mkdirSync(FILES_DIR, { recursive: true }) } catch {}
  }

  const HEADERS = {
    'Origin': 'https://soundcloud.com',
    'Referer': 'https://soundcloud.com/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
  }

  let cachedClientId = null

  function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000)
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    return `${minutes}:${String(seconds).padStart(2, '0')}`
  }

  function formatNumber(num) {
    return Number(num || 0).toLocaleString('en-US')
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr)
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  async function getClientId() {
    if (cachedClientId) return cachedClientId

    const html = await axios.get('https://soundcloud.com', { headers: HEADERS })
    const scripts = html.data.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/.+?\.js/g) || []

    for (const js of scripts) {
      const res = await axios.get(js)
      const match = res.data.match(/client_id\s*:\s*"([a-zA-Z0-9]{32})"/)
      if (match) {
        cachedClientId = match[1]
        return cachedClientId
      }
    }

    throw new Error('No se pudo obtener client_id')
  }

  async function resolveStream(track, client_id) {
    const transcoding = track.media?.transcodings?.find(
      t => t.format.protocol === 'progressive'
    )

    if (!transcoding) return null

    const res = await axios.get(transcoding.url, {
      headers: HEADERS,
      params: {
        client_id,
        track_authorization: track.track_authorization
      }
    })

    return res.data.url
  }

  // ─── Descarga + guarda en /files ───
  async function saveToFiles(req, audioUrl, clientId, ext = 'm4a') {
    // Descargar el buffer
    const res = await axios.get(audioUrl, {
      responseType: 'arraybuffer',
      timeout: 120000,
      maxRedirects: 5,
      headers: {
        'User-Agent': HEADERS['User-Agent'],
        'Referer': 'https://soundcloud.com/'
      }
    })

    const buffer = Buffer.from(res.data)
    if (!buffer.length) throw new Error('Buffer de audio vacío')

    // Guardar con nombre aleatorio
    const name = crypto.randomBytes(5).toString('hex') + '.' + ext
    const filePath = path.join(FILES_DIR, name)
    fs.writeFileSync(filePath, buffer)

    const host = `${req.protocol}://${req.get('host')}`

    return {
      filename: name,
      path: filePath,
      url: `${host}/files/${name}`,
      size: buffer.length,
      size_mb: toMB(buffer.length)
    }
  }

  app.get('/api/play/soundcloud', async (req, res) => {
    try {
      const { q, url } = req.query
      const input = q || url

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q= o ?url='
        })
      }

      const client_id = await getClientId()
      let track

      // Si es URL directa de SoundCloud → resolve
      if (/^https?:\/\/(www\.)?soundcloud\.com\//i.test(input)) {
        const resolve = await axios.get(`${BASE}/resolve`, {
          headers: HEADERS,
          params: { url: input, client_id }
        })
        track = resolve.data
      } else {
        // Búsqueda
        const search = await axios.get(`${BASE}/search/tracks`, {
          headers: HEADERS,
          params: { q: input, client_id, limit: 1 }
        })
        track = search.data?.collection?.[0]
      }

      if (!track) {
        return res.json({
          status: false,
          message: 'No se encontró resultado'
        })
      }

      const download_url = await resolveStream(track, client_id)
      if (!download_url) {
        return res.json({
          status: false,
          message: 'No se encontró stream progressive'
        })
      }

      // ─── Subir a /files ───
      const saved = await saveToFiles(req, download_url, client_id, 'm4a')

      res.json({
        status: true,
        result: {
          id: track.id,
          title: track.title,
          artist: track.user?.username,
          duration: formatDuration(track.duration),
          duration_ms: track.duration,
          created: formatDate(track.created_at),
          plays: formatNumber(track.playback_count),
          likes: formatNumber(track.likes_count),
          comments: formatNumber(track.comment_count),
          genre: track.genre || null,
          description: track.description || null,
          artwork: track.artwork_url
            ? track.artwork_url.replace('-large', '-t500x500')
            : null,
          link: track.permalink_url,
          format: 'm4a',
          mimetype: 'audio/mp4',
          size: saved.size,
          size_mb: saved.size_mb,
          filename: saved.filename,
          download_url: saved.url,
          original_stream: download_url
        }
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}