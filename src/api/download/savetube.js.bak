const crypto = require('node:crypto');
const axios = require('axios');

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const CDN_ENDPOINT = 'https://media.savetube.vip/api/random-cdn';
  const SECRET_KEY = 'C5D58EF67A7584E4A29F6C35BBC4EB12'; // Clave de descifrado de SaveTube
  const TIMEOUT = 30000;

  // Descifra el payload de /v2/info (AES-128-CBC)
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

  async function getInfo(url) {
    const cdnRes = await axios.get(CDN_ENDPOINT, {
      headers: { 'user-agent': UA },
      timeout: TIMEOUT
    });
    const cdn = cdnRes.data?.cdn;
    if (!cdn) throw new Error('No se pudo obtener el CDN de SaveTube');

    const res = await axios.post(`https://${cdn}/v2/info`, { url }, {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        referer: 'https://save-tube.com/'
      },
      timeout: TIMEOUT,
      validateStatus: () => true
    });

    // Error detallado: si la respuesta no es 200 o no tiene 'data'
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

  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query;

      if (!url) {
        return res.status(400).json({ status: false, message: 'Falta el parámetro ?url=' });
      }

      const fmt = String(format).toLowerCase().replace('p', '');
      const isAudio = ['mp3', '128', 'audio'].includes(fmt);

      const { cdn, info } = await getInfo(url);

      let downloadType, quality;

      if (isAudio) {
        downloadType = 'audio';
        quality = '128';
        // Ajustar a la calidad de audio disponible más cercana
        const audios = info.audio_formats || [];
        if (audios.length) {
          const match = audios.find(f => String(f.quality) === quality);
          if (!match) quality = String(audios[0].quality || quality);
          else quality = String(match.quality);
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
      // Error detallado hacia el cliente
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo descargar con SaveTube'
      });
    }
  });

  // Endpoint de info (también descifra)
  app.get('/dl/savetube/info', async (req, res) => {
    try {
      const { url } = req.query;
      if (!url) return res.status(400).json({ status: false, message: 'Falta el parámetro ?url=' });

      const { info } = await getInfo(url);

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