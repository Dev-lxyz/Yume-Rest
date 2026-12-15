'use strict';

const crypto = require('crypto');

const CREATOR = 'XvnSynC - t.me/luyatiem';
const SOURCE = 'https://yt-mp4.net/';
const SEED_HEX = 'C5D58EF67A7584E4A29F6C35BBC4EB12';
const KEY_BYTES = Buffer.from(SEED_HEX, 'hex');
const DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function decryptPayload(base64Data) {
  const rawBuffer = Buffer.from(base64Data, 'base64');
  const iv = rawBuffer.subarray(0, 16);
  const cipherText = rawBuffer.subarray(16);
  const decipher = crypto.createDecipheriv('aes-128-cbc', KEY_BYTES, iv);
  let decrypted = decipher.update(cipherText, null, 'utf8');
  decrypted += decipher.final('utf8');
  return JSON.parse(decrypted);
}

async function scrapeYtMp4(youtubeUrl) {
  const targetUrl = String(youtubeUrl || '').trim();
  if (!targetUrl) {
    const err = new Error('URL YouTube wajib diisi.');
    err.statusCode = 400;
    throw err;
  }

  // 1️⃣ Obtener CDN aleatorio
  const cdnRes = await fetch('https://media.savetube.vip/api/random-cdn', {
    signal: AbortSignal.timeout(15000)
  });
  if (!cdnRes.ok) {
    const err = new Error(`Gagal mengambil CDN (${cdnRes.status}).`);
    err.statusCode = 502;
    throw err;
  }

  const { cdn } = await cdnRes.json();
  if (!cdn) {
    const err = new Error('CDN kosong dari server.');
    err.statusCode = 502;
    throw err;
  }

  const commonHeaders = {
    'Content-Type': 'application/json',
    'User-Agent': DEFAULT_UA,
    Origin: 'https://yt-mp4.net',
    Referer: SOURCE
  };

  // 2️⃣ Obtener info del video
  const infoRes = await fetch(`https://${cdn}/v2/info`, {
    method: 'POST',
    headers: commonHeaders,
    body: JSON.stringify({ url: targetUrl }),
    signal: AbortSignal.timeout(20000)
  });

  const infoJson = await infoRes.json();
  if (!infoJson.status || !infoJson.data) {
    const err = new Error(infoJson.message || 'Gagal mengambil informasi video');
    err.statusCode = 404;
    throw err;
  }

  const videoData = decryptPayload(infoJson.data);

  // 3️⃣ Helper para obtener URL de descarga
  async function getDownloadUrl(downloadType, quality, directUrl) {
    if (directUrl && downloadType === 'video') {
      return `${directUrl}&title=${encodeURIComponent(videoData.titleSlug || videoData.id)}-ytmp4.savetube.vip`;
    }

    const res = await fetch(`https://${cdn}/download`, {
      method: 'POST',
      headers: commonHeaders,
      body: JSON.stringify({
        downloadType: downloadType === 'audio' || String(quality) === '128' ? 'audio' : 'video',
        quality: String(quality),
        key: videoData.key
      }),
      signal: AbortSignal.timeout(20000)
    });

    const json = await res.json();
    return json.data?.downloadUrl || null;
  }

  // 4️⃣ Procesar formatos de video (sin duplicados por calidad)
  const seenVideoQualities = new Set();
  const videoDownloads = [];

  for (const v of videoData.video_formats || []) {
    const qKey = v.quality || v.height;
    if (!qKey || seenVideoQualities.has(qKey)) continue;
    seenVideoQualities.add(qKey);
    const downloadUrl = await getDownloadUrl('video', qKey, v.url);
    videoDownloads.push({
      quality: `${qKey}p`,
      resolution: `${v.width || qKey}x${v.height || qKey}`,
      label: v.label,
      url: downloadUrl
    });
  }

  videoDownloads.sort((a, b) => parseInt(b.quality, 10) - parseInt(a.quality, 10));

  // 5️⃣ Procesar formatos de audio
  const audioDownloads = [];
  for (const a of videoData.audio_formats || []) {
    const downloadUrl = await getDownloadUrl('audio', a.quality, a.url);
    audioDownloads.push({
      quality: `${a.quality}kbps`,
      label: a.label,
      url: downloadUrl
    });
  }

  return {
    id: videoData.id,
    title: videoData.title,
    duration: videoData.durationLabel,
    thumbnail: videoData.thumbnail,
    videos: videoDownloads,
    audios: audioDownloads
  };
}

module.exports = function (app) {
  app.get('/dl/ytmp3', async (req, res) => {
    try {
      const { url } = req.query;
      if (!url) {
        return res.status(400).json({
          creator: CREATOR,
          status: false,
          source: SOURCE,
          message: 'Falta el parámetro ?url= (URL de YouTube)'
        });
      }

      const data = await scrapeYtMp4(url);

      return res.json({
        creator: CREATOR,
        status: true,
        code: 200,
        source: SOURCE,
        data
      });
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        creator: CREATOR,
        status: false,
        code: err.statusCode || 500,
        source: SOURCE,
        message: err.message || 'Terjadi kesalahan'
      });
    }
  });
};