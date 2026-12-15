// src/api/api/spotify.js
const axios = require('axios');

module.exports = function (app) {
  app.get('/dl/sp', async (req, res) => {
    const { url } = req.query; // URL de Spotify que llega por query, ej: ?url=https://open.spotify.com/track/...
    if (!url) {
      return res.status(400).json({ status: false, error: 'Falta el parámetro "url"' });
    }

    try {
      // 1. Obtener un token CSRF de la página principal
      const homePage = await axios.get('https://spotmate.online/en1');
      const csrfMatch = homePage.data.match(/<meta name="csrf-token" content="([^"]+)"/);
      if (!csrfMatch) {
        throw new Error('No se pudo obtener el token CSRF');
      }
      const csrfToken = csrfMatch[1];

      // 2. Intentar la petición a /getTrackData
      // NOTA: Esta petición probablemente será rechazada por Cloudflare Turnstile
      // a menos que se incluya un token válido, que no se puede generar fácilmente aquí.
      const response = await axios.post('https://spotmate.online/getTrackData', {
        spotify_url: url
        // Aquí faltaría el token de Turnstile que genera SpotmateTurnstile.withToken()
        // Sin él, lo más probable es que la respuesta sea un error 403 o 419.
      }, {
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': csrfToken,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36'
        }
      });

      // La respuesta tendría la estructura de datos de la canción/álbum/playlist
      res.json({ status: true, data: response.data });

    } catch (error) {
      console.error('[SPOTIFY] Error:', error.message);
      res.status(500).json({
        status: false,
        error: 'No se pudo procesar la URL. Es posible que el captcha de Cloudflare haya bloqueado la solicitud.',
        details: error.response?.data || error.message
      });
    }
  });
};