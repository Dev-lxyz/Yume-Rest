'use strict';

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

async function fetchPlayer(videoId) {
  const body = {
    context: {
      client: {
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        androidSdkVersion: 34,
        hl: 'en',
        gl: 'US'
      }
    },
    videoId,
    playbackContext: { contentPlaybackContext: { vis: 0, splay: false, lact: 0 } },
    racyCheckOk: true,
    contentCheckOk: true
  };

  const res = await fetch(INNERTUBE_URL, {
    method: 'POST',
    headers: {
      'user-agent': ANDROID_UA,
      'content-type': 'application/json'
    },
    body: JSON.stringify(body),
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

async function downloadStream(link) {
  const res = await fetch(link, {
    headers: {
      'user-agent': ANDROID_UA,
      'range': 'bytes=0-',
      'accept': '*/*'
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
      const d = await fetchPlayer(videoId);

      const details = d?.videoDetails || {};
      const streaming = d?.streamingData || {};

      if (!streaming.adaptiveFormats?.length && !streaming.formats?.length) {
        return res.status(422).json({
          status: false,
          message: 'Sin streamingData: ' + (d?.playabilityStatus?.status || 'desconocido')
        });
      }

      const { mixedMP4, audioAAC, audioOpus } = buildFormats(streaming);

      // Info resumida de formatos (igual que el mensaje de WhatsApp)
      const info = {
        title: details.title || null,
        author: details.author || null,
        videoId,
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

      // ?info=1 devuelve solo la metadata sin descargar el buffer
      if (req.query.info === '1' || req.query.info === 'true') {
        return res.json({ status: true, type: tipo, info });
      }

      if (tipo === 'mp3') {
        const bestAAC = audioAAC[0];
        if (!bestAAC) {
          return res.status(422).json({ status: false, message: 'No hay formato AAC disponible' });
        }

        const buf = await downloadStream(bestAAC.url);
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

      const buf = await downloadStream(bestMP4.url);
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