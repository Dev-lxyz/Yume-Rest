const crypto = require('node:crypto');
const axios = require('axios');

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const CDN_ENDPOINT = 'https://media.savetube.vip/api/random-cdn';
  const SECRET_KEY = 'C5D58EF67A7584E4A29F6C35BBC4EB12'; // Clave AES de SaveTube
  const TIMEOUT = 30000;

  // 1. Extrae el ID de cualquier formato de URL de YouTube
  function extractVideoId(url) {
    if (!url) return null;
    // Patrones para youtu.be, shorts, embed, watch?v=, etc.
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
      /^([a-zA-Z0-9_-]{11})$/ // Si ya es solo el ID
    ];
    for (const p of patterns) {
      const m = String(url).match(p);
      if (m) return m[1];
    }
    return null;
  }

  // 2. Construye la URL canónica que SaveTube sí acepta
  function normalizeYouTubeUrl(url) {
    const id = extractVideoId(url);
    return id ? `https://www.youtube.com/watch?v=${id}` : null;
  }

  // 3. Descifra el payload de /v2/info (AES-128-CBC)
  function decryptInfo(encryptedBase64) {
    try {
      const data = Buffer.from(encryptedBase64, 'base64');
      const iv = data.subarray(0, 16);
      const content = data.subarray(16);
      const key = Buffer.from(SECRET_KEY, 'hex');
      const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
      const decrypted = Buffer.concat([decipher.update(content), decipher.final()]);
      return JSON.parse(decrypted.toString());
    } catch (err) {
      throw new Error(`Fallo al descifrar la respuesta de SaveTube: ${err.message}`);
    }
  }

  // 4. Obtiene info con fallback a v3.6 si v3.7 falla
  async function getInfo(normalizedUrl) {
    const cdnRes = await axios.get(CDN_ENDPOINT, {
      headers: { 'user-agent': UA },
      timeout: TIMEOUT
    });
    const cdn = cdnRes.data?.cdn;
    if (!cdn) throw new Error('No se pudo obtener el CDN de SaveTube');

    // Intento 1: versión por defecto (v3.7)
    let res = await axios.post(`https://${cdn}/v2/info`, { url: normalizedUrl }, {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        referer: 'https://save-tube.com/'
      },
      timeout: TIMEOUT,
      validateStatus: () => true
    });

    // Si falla con "check the video url", reintentamos con v3.6
    if (res.data?.status === false || res.data?.data == null) {
      const retry = await axios.post(`https://${cdn}/v2/info?v=3.6`, { url: normalizedUrl }, {
        headers: {
          'user-agent': UA,
          'content-type': 'application/json',
          referer: 'https://save-tube.com/'
        },
        timeout: TIMEOUT,
        validateStatus: () => true
      });
      if (retry.status === 200 && retry.data?.data) {
        res = retry;
      }
    }

    // Validación final
    if (res.status !== 200 || !res.data || typeof res.data.data !== 'string') {
      const detalle = JSON.stringify(res.data).slice(0, 300);
      throw new Error(`SaveTube /v2/info falló (HTTP ${res.status}). Respuesta: ${detalle}`);
    }

    const info = decryptInfo(res.data.data);
    if (!info.key) {
      throw new Error(`SaveTube devolvió datos descifrados pero sin 'key'. Datos: ${JSON.stringify(info).slice(0, 300)}`);
    }
    return { cdn, info };
  }

  // 5. Obtiene la URL de descarga final
  async function getDownloadUrl(cdn, { downloadType, quality, key }) {
    const res = await axios.post(`https://${cdn}/download`, { downloadType, quality, key }, {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        referer: 'https://save-tube.com/'
      },
      timeout: TIMEOUT,
      validateStatus: () => true
    });

    const downloadUrl = res.data?.data?.downloadUrl;
    if (!downloadUrl) {
      const detalle = JSON.stringify(res.data).slice(0, 300);
      throw new Error(`SaveTube /download no devolvió downloadUrl (HTTP ${res.status}). Respuesta: ${detalle}`);
    }
    return downloadUrl;
  }

  // ============================================================
  // ⬇️ GET /dl/savetube?url=...&format=mp3|720|1080...
  // ============================================================
  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query;

      if (!url) {
        return res.status(400).json({ status: false, message: 'Falta el parámetro ?url=' });
      }

      // Normalizar URL: extraer ID y reconstruir
      const normalizedUrl = normalizeYouTubeUrl(url);
      if (!normalizedUrl) {
        return res.status(400).json({ status: false, message: 'URL de YouTube inválida o no contiene un ID de video reconocible' });
      }

      const fmt = String(format).toLowerCase().replace('p', '');
      const isAudio = ['mp3', '128', 'audio'].includes(fmt);

      const { cdn, info } = await getInfo(normalizedUrl);

      let downloadType, quality;

      if (isAudio) {
        downloadType = 'audio';
        quality = '128';
        const audios = info.audio_formats || [];
        if (audios.length) {
          const match = audios.find(f => String(f.quality) === quality);
          quality = String(match ? match.quality : audios[0].quality);
        }
      } else {
        downloadType = 'video';
        const wanted = fmt === '4k' ? '1080' : fmt;
        const videos = info.video_formats || [];
        const disponibles = videos.map(f => String(f.quality));

        if (disponibles.length) {
          if (disponibles.includes(wanted)) {
            quality = wanted;
          } else {
            const nums = disponibles.map(Number).filter(n => !isNaN(n)).sort((a, b) => b - a);
            const target = Number(wanted) || 720;
            quality = String(nums.find(n => n <= target) || nums[0] || target);
          }
        } else {
          quality = wanted;
        }
      }

      const dl = await getDownloadUrl(cdn, { downloadType, quality, key: info.key });

      return res.json({
        status: true,
        data: {
          title: info.title || null,
          thumbnail: info.thumbnail || null,
          duration: info.duration || null,
          quality,
          type: downloadType,
          format: downloadType === 'audio' ? 'mp3' : `mp4 (${quality}p)`,
          dl
        }
      });

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo descargar con SaveTube'
      });
    }
  });

  // ℹ️ Endpoint de información (también normaliza y descifra)
  app.get('/dl/savetube/info', async (req, res) => {
    try {
      const { url } = req.query;
      if (!url) return res.status(400).json({ status: false, message: 'Falta el parámetro ?url=' });

      const normalizedUrl = normalizeYouTubeUrl(url);
      if (!normalizedUrl) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' });

      const { info } = await getInfo(normalizedUrl);

      return res.json({
        status: true,
        data: {
          title: info.title || null,
          thumbnail: info.thumbnail || null,
          duration: info.duration || null,
          key: info.key || null,
          audio: (info.audio_formats || []).map(f => ({
            quality: f.quality,
            label: f.label || `${f.quality}kbps`,
            size: f.size || null
          })),
          video: (info.video_formats || []).map(f => ({
            quality: f.quality,
            label: f.label || `${f.quality}p`,
            size: f.size || null
          }))
        }
      });
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message });
    }
  });
};