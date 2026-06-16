
const axios = require('axios');
const { extractId, getInfo, submit, poll, run } = require('../../lib/y.js');

const BASE = 'https://ytdl.y2mp3.co/api';
const H = {
  'Accept': 'application/json',
  'Content-Type': 'application/json',
  'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
  'Referer': 'https://ytconvert.org/',
};

// ==================== VALIDACIONES ====================
function validateURL(url) {
  try {
    extractId(url);
    return true;
  } catch {
    return false;
  }
}

function validateFormat(format) {
  return ['mp4', 'mp3'].includes(format?.toLowerCase());
}

function validateQuality(format, quality) {
  const qualities = {
    mp4: ['360p', '480p', '720p', '1080p', '1440p', '2160p'],
    mp3: ['128', '192', '256', '320']
  };
  return qualities[format]?.includes(quality) || false;
}

// ==================== ENDPOINT PRINCIPAL ====================
module.exports = function (app) {

  // 📥 DESCARGAR VIDEO/AUDIO
  app.get('/ytconvert', async (req, res) => {
    try {
      const { url, type = 'mp4', q } = req.query;

      // Validar URL
      if (!url) {
        return res.status(400).json({
          status: false,
          error: 'Parámetro requerido: ?url=',
          example: '/ytconvert?url=https://youtu.be/xxx&type=mp4&q=720p'
        });
      }

      if (!validateURL(url)) {
        return res.status(400).json({
          status: false,
          error: 'URL de YouTube inválida'
        });
      }

      // Validar formato
      const format = type.toLowerCase();
      if (!validateFormat(format)) {
        return res.status(400).json({
          status: false,
          error: 'Formato inválido',
          available: ['mp4', 'mp3']
        });
      }

      // Validar calidad (opcional)
      const quality = q || (format === 'mp3' ? '320' : '720p');
      if (q && !validateQuality(format, quality)) {
        return res.status(400).json({
          status: false,
          error: 'Calidad no disponible',
          available: {
            mp4: ['360p', '480p', '720p', '1080p', '1440p', '2160p'],
            mp3: ['128', '192', '256', '320']
          }
        });
      }

      // Ejecutar descarga
      const result = await run(url, format, quality);

      return res.json({
        status: true,
        data: result,
        timestamp: new Date().toISOString()
      });

    } catch (err) {
      return res.status(500).json({
        status: false,
        error: 'Error al procesar descarga',
        detail: err.message
      });
    }
  });

  // 🎬 DESCARGAR MP4 DIRECTO
  app.get('/ytconvert/mp4', async (req, res) => {
    try {
      const { url, q = '720p' } = req.query;

      if (!url) {
        return res.status(400).json({
          status: false,
          error: 'Parámetro requerido: ?url='
        });
      }

      if (!validateURL(url)) {
        return res.status(400).json({
          status: false,
          error: 'URL inválida'
        });
      }

      if (!validateQuality('mp4', q)) {
        return res.status(400).json({
          status: false,
          error: 'Calidad MP4 no disponible',
          available: ['360p', '480p', '720p', '1080p', '1440p', '2160p']
        });
      }

      const result = await run(url, 'mp4', q);

      return res.json({
        status: true,
        data: result,
        timestamp: new Date().toISOString()
      });

    } catch (err) {
      return res.status(500).json({
        status: false,
        error: err.message
      });
    }
  });

  // 🎵 DESCARGAR MP3 DIRECTO
  app.get('/ytconvert/mp3', async (req, res) => {
    try {
      const { url, q = '320' } = req.query;

      if (!url) {
        return res.status(400).json({
          status: false,
          error: 'Parámetro requerido: ?url='
        });
      }

      if (!validateURL(url)) {
        return res.status(400).json({
          status: false,
          error: 'URL inválida'
        });
      }

      if (!validateQuality('mp3', q)) {
        return res.status(400).json({
          status: false,
          error: 'Calidad MP3 no disponible',
          available: ['128', '192', '256', '320']
        });
      }

      const result = await run(url, 'mp3', q);

      return res.json({
        status: true,
        data: result,
        timestamp: new Date().toISOString()
      });

    } catch (err) {
      return res.status(500).json({
        status: false,
        error: err.message
      });
    }
  });

  // 📋 OBTENER INFORMACIÓN
  app.get('/ytconvert/info', async (req, res) => {
    try {
      const { url } = req.query;

      if (!url) {
        return res.status(400).json({
          status: false,
          error: 'Parámetro requerido: ?url='
        });
      }

      if (!validateURL(url)) {
        return res.status(400).json({
          status: false,
          error: 'URL inválida'
        });
      }

      const info = await getInfo(url);

      return res.json({
        status: true,
        data: info,
        timestamp: new Date().toISOString()
      });

    } catch (err) {
      return res.status(500).json({
        status: false,
        error: err.message
      });
    }
  });

  // 📊 FORMATOS DISPONIBLES
  app.get('/ytconvert/formats', (req, res) => {
    return res.json({
      status: true,
      data: {
        mp4: {
          description: 'Video',
          qualities: ['360p', '480p', '720p', '1080p', '1440p', '2160p']
        },
        mp3: {
          description: 'Audio',
          qualities: ['128', '192', '256', '320']
        }
      },
      timestamp: new Date().toISOString()
    });
  });

};