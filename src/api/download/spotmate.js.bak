// src/api/api/spotify.js
const { Impit } = require('impit');
const { CookieJar } = require('tough-cookie');

module.exports = function (app) {
  app.get('/dl/sp', async (req, res) => {
    const { url } = req.query;
    if (!url) {
      return res.status(400).json({ status: false, error: 'Falta el parámetro "url"' });
    }

    // 1. Crear un CookieJar para persistir cookies entre peticiones
    const cookieJar = new CookieJar();

    // 2. Instanciar impit con un navegador (ej. chrome) y el cookieJar
    const impit = new Impit({
      browser: "chrome",
      cookieJar: cookieJar,
    });

    try {
      // 3. Primera petición: obtener la página y las cookies de sesión
      const homeResponse = await impit.fetch('https://spotmate.online/en1');
      const homeHtml = await homeResponse.text();

      // Extraer el token CSRF del meta tag (como ya hacías)
      const csrfMatch = homeHtml.match(/<meta name="csrf-token" content="([^"]+)"/);
      if (!csrfMatch) {
        throw new Error('No se pudo obtener el token CSRF del HTML');
      }
      const csrfToken = csrfMatch[1];

      // (Opcional) Si el token viene en una cookie XSRF-TOKEN, puedes usarla directamente
      const xsrfCookie = await cookieJar.getCookieString('https://spotmate.online');
      console.log('[SPOTIFY] Cookies obtenidas:', xsrfCookie);

      // 4. Segunda petición: POST con el token CSRF y las cookies (impit las envía automáticamente)
      const response = await impit.fetch('https://spotmate.online/getTrackData', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': csrfToken, // O 'X-XSRF-TOKEN' si usas la cookie
        },
        body: JSON.stringify({
          spotify_url: url,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || `Error HTTP: ${response.status}`);
      }

      res.json({ status: true, data: data });

    } catch (error) {
      console.error('[SPOTIFY] Error:', error.message);
      res.status(500).json({
        status: false,
        error: 'No se pudo procesar la URL.',
        details: error.message,
      });
    }
  });
};