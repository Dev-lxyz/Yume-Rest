'use strict';

const ANDROID_VR_UA = 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
const ANDROID_UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
const INNERTUBE_URL = 'https://www.youtube.com/youtubei/v1/player?key=AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8&prettyPrint=false';

function parseYouTubeId(input) {
  const m = String(input || '').match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([a-zA-Z0-9_-]{11})/);
  if (!m) {
    const err = new Error('Link inválido o no es de YouTube');
    err.statusCode = 400;
    throw err;
  }
  return m[1];
}

function buildPlayerBody(videoId, clientName) {
  const clients = {
    ANDROID_VR: {
      clientName: 'ANDROID_VR',
      clientVersion: '1.60.19',
      androidSdkVersion: 32,
      deviceMake: 'Oculus',
      deviceModel: 'Quest 3',
      osName: 'Android',
      osVersion: '12L',
      hl: 'en',
      gl: 'US'
    },
    ANDROID: {
      clientName: 'ANDROID',
      clientVersion: '20.10.38',
      androidSdkVersion: 34,
      hl: 'en',
      gl: 'US'
    }
  };

  return {
    context: { client: clients[clientName] },
    videoId,
    playbackContext: { contentPlaybackContext: { vis: 0, splay: false, lact: 0 } },
    racyCheckOk: true,
    contentCheckOk: true
  };
}

async function fetchPlayer(videoId, clientName = 'ANDROID_VR') {
  const ua = clientName === 'ANDROID_VR' ? ANDROID_VR_UA : ANDROID_UA;

  const res = await fetch(INNERTUBE_URL, {
    method: 'POST',
    headers: {
      'user-agent': ua,
      'content-type': 'application/json',
      'origin': 'https://www.youtube.com',
      'referer': 'https://www.youtube.com/',
      'x-youtube-client-name': clientName === 'ANDROID_VR' ? '28' : '3',
      'x-youtube-client-version': clientName === 'ANDROID_VR' ? '1.60.19' : '20.10.38'
    },
    body: JSON.stringify(buildPlayerBody(videoId, clientName)),
    signal: AbortSignal.timeout(20000)
  });

  if (!res.ok) {
    const err = new Error(`InnerTube respondió HTTP ${res.status}`);
    err.statusCode = 502;
    throw err;
  }

  return res.json();
}

function buildFormats(streaming) {
  const mixedMP4 = [...(streaming.formats || [])]
    .filter((f) => f.url && f.mimeType?.includes('video/mp4'))
    .sort((a, b) => parseInt(b.qualityLabel || 0, 10) - parseInt(a.qualityLabel || 0, 10));

  const audioAAC = [...(streaming.adaptiveFormats || [])]
    .filter((f) => f.url && f.mimeType?.includes('audio/mp4'))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  const audioOpus = [...(streaming.adaptiveFormats || [])]
    .filter((f) => f.url && f.mimeType?.includes('audio/webm'))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  return { mixedMP4, audioAAC, audioOpus };
}

async function downloadStream(link, clientName = 'ANDROID_VR') {
  const ua = clientName === 'ANDROID_VR' ? ANDROID_VR_UA : ANDROID_UA;

  const res = await fetch(link, {
    headers: {
      'user-agent': ua,
      'range': 'bytes=0-',
      'accept': '*/*',
      'origin': 'https://www.youtube.com',
      'referer': 'https://www.youtube.com/'
    },
    signal: AbortSignal.timeout(60000)
  });

  if (!res.ok) {
    const err = new Error(`Fallo stream: HTTP ${res.status}`);
    err.statusCode = 502;
    throw err;
  }

  return Buffer.from(await res.arrayBuffer());
}

module.exports = function (app) {
  app.get('/download/ytcookie', async (req, res) => {
    try {
      const { url, type } = req.query;
      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url= (URL de YouTube)'
        });
      }

      const tipo = String(type || 'mp3').toLowerCase();
      if (!['mp3', 'mp4'].includes(tipo)) {
        return res.status(400).json({
          status: false,
          message: 'El parámetro ?type= debe ser "mp3" o "mp4"'
        });
      }

      const videoId = parseYouTubeId(url);

      // 1️⃣ Intentar con ANDROID_VR (no requiere PO Token)
      // 2️⃣ Fallback a ANDROID si falla
      let d = null;
      let usedClient = null;
      let lastError = null;

      for (const clientName of ['ANDROID_VR', 'ANDROID']) {
        try {
          const json = await fetchPlayer(videoId, clientName);
          const streaming = json?.streamingData || {};
          const hasFormats = (streaming.adaptiveFormats?.length || 0) + (streaming.formats?.length || 0) > 0;
          if (hasFormats) {
            d = json;
            usedClient = clientName;
            break;
          }
          lastError = new Error(`Sin streamingData con ${clientName}: ${json?.playabilityStatus?.status || 'desconocido'}`);
        } catch (e) {
          lastError = e;
        }
      }

      if (!d) {
        return res.status(422).json({
          status: false,
          message: lastError?.message || 'No se pudo obtener streamingData'
        });
      }

      const details = d.videoDetails || {};
      const streaming = d.streamingData || {};
      const { mixedMP4, audioAAC, audioOpus } = buildFormats(streaming);

      const info = {
        title: details.title || null,
        author: details.author || null,
        videoId,
        client: usedClient,
        mp4: mixedMP4[0]
          ? { quality: mixedMP4[0].qualityLabel || null, itag: mixedMP4[0].itag, mime: mixedMP4[0].mimeType?.split(';')[0] || null }
          : null,
        mp3_aac: audioAAC[0]
          ? { itag: audioAAC[0].itag, bitrate_kbps: Math.round((audioAAC[0].bitrate || 0) / 1000), mime: audioAAC[0].mimeType?.split(';')[0] || null }
          : null,
        opus_no_usar: audioOpus[0]
          ? { itag: audioOpus[0].itag, bitrate_kbps: Math.round((audioOpus[0].bitrate || 0) / 1000) }
          : null
      };

      // ?info=1 devuelve solo metadata sin descargar el buffer
      if (req.query.info === '1' || req.query.info === 'true') {
        return res.json({ status: true, type: tipo, info });
      }

      if (tipo === 'mp3') {
        const bestAAC = audioAAC[0];
        if (!bestAAC) {
          return res.status(422).json({ status: false, message: 'No hay formato AAC disponible' });
        }

        const buf = await downloadStream(bestAAC.url, usedClient);
        const safeTitle = String(details.title || videoId).replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim() || videoId;

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeTitle)}.mp3"`);
        res.setHeader('Content-Length', buf.length);
        return res.send(buf);
      }

      // tipo === 'mp4'
      const bestMP4 = mixedMP4[0];
      if (!bestMP4) {
        return res.status(422).json({ status: false, message: 'No hay MP4 mezclado disponible' });
      }

      const buf = await downloadStream(bestMP4.url, usedClient);
      const safeTitle = String(details.title || videoId).replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim() || videoId;

      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeTitle)}.mp4"`);
      res.setHeader('Content-Length', buf.length);
      return res.send(buf);
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        status: false,
        message: err.message || 'Terjadi kesalahan'
      });
    }
  });
};