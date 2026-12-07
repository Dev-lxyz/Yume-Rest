const crypto = require('node:crypto');
const axios = require('axios');

module.exports = function (app) {
  // Headers idénticos a los que usa el paquete @vreden/youtube_scraper que funciona
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36';
  const CDN_ENDPOINT = 'https://media.savetube.vip/api/random-cdn';
  const SECRET_KEY = 'C5D58EF67A7584E4A29F6C35BBC4EB12'; // Clave AES extraída del scraper funcional
  const TIMEOUT = 30000;

  function extractVideoId(url) {
    if (!url) return null;
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
      /^([a-zA-Z0-9_-]{11})$/
    ];
    for (const p of patterns) {
      const m = String(url).match(p);
      if (m) return m[1];
    }
    return null;
  }

  function normalizeYouTubeUrl(url) {
    const id = extractVideoId(url);
    return id ? `https://www.youtube.com/watch?v=${id}` : null;
  }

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

  async function getInfo(normalizedUrl) {
    // 1. Obtener el CDN aleatorio (esto sigue funcionando igual)
    const cdnRes = await axios.get(CDN_ENDPOINT, {
      headers: { 'user-agent': UA },
      timeout: TIMEOUT
    });
    const cdn = cdnRes.data?.cdn;
    if (!cdn) throw new Error('No se pudo obtener el CDN de SaveTube');

    // 2. FORZAR la versión 3.6 para evitar el bug de la 3.7
    //    El endpoint es: https://{cdn}/v2/info?v=3.6
    const infoUrl = `https://${cdn}/v2/info?v=3.6`;
    console.log(`[SaveTube] GET ${infoUrl} con url=${normalizedUrl}`); // Log para depurar

    const res = await axios.post(infoUrl, { url: normalizedUrl }, {
      headers: {
        'user-agent': UA,
        'referer': 'https://save-tube.com/',
        // No hace falta 'origin' ni 'content-type' explícito; axios lo pone por defecto
      },
      timeout: TIMEOUT,
      validateStatus: () => true // Para capturar la respuesta cruda y ver el error real
    });

    // 3. Manejo de errores DETALLADO
    if (res.status !== 200) {
      throw new Error(`SaveTube /v2/info (v3.6) respondió HTTP ${res.status}. Body: ${JSON.stringify(res.data).slice(0, 300)}`);
    }

    if (!res.data || res.data.status === false || res.data.data == null) {
      // Volcamos el mensaje exacto de SaveTube para saber si es bloqueo de IP, geo-restricción, etc.
      const msg = res.data?.message || 'Sin mensaje';
      throw new Error(`SaveTube rechazó la URL (v3.6). Mensaje original: "${msg}". Respuesta completa: ${JSON.stringify(res.data).slice(0, 300)}`);
    }

    if (typeof res.data.data !== 'string') {
      throw new Error(`SaveTube devolvió un 'data' que no es un string cifrado. Tipo: ${typeof res.data.data}. Valor: ${JSON.stringify(res.data.data).slice(0, 200)}`);
    }

    const info = decryptInfo(res.data.data);
    if (!info.key) {
      throw new Error(`SaveTube descifrado OK pero sin 'key'. Datos obtenidos: ${JSON.stringify(info).slice(0, 300)}`);
    }
    return { cdn, info };
  }

  async function getDownloadUrl(cdn, { downloadType, quality, key }) {
    const res = await axios.post(`https://${cdn}/download`, { downloadType, quality, key }, {
      headers: {
        'user-agent': UA,
        'referer': 'https://save-tube.com/'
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

  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query;
      if (!url) return res.status(400).json({ status: false, message: 'Falta el parámetro ?url=' });

      const normalizedUrl = normalizeYouTubeUrl(url);
      if (!normalizedUrl) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' });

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
      // Devolvemos el mensaje de error exacto para que sepas qué pasa (IP, geo, etc.)
      return res.status(500).json({ status: false, message: err.message });
    }
  });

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