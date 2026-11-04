const axios = require('axios');

module.exports = function (app) {
  // Función para extraer el handle y la key del link de MEGA
  const parseMegaLink = (megaUrl) => {
    // Formato nuevo: https://mega.nz/file/ID#KEY
    const modernMatch = megaUrl.match(/mega\.nz\/(?:file|folder)\/([A-Za-z0-9_-]+)#([A-Za-z0-9_-]+)/);
    if (modernMatch) {
      return { handle: modernMatch[1], key: modernMatch[2] };
    }
    // Formato antiguo: https://mega.nz/#!ID!KEY
    const legacyMatch = megaUrl.match(/mega\.nz\/#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)/);
    if (legacyMatch) {
      return { handle: legacyMatch[1], key: legacyMatch[2] };
    }
    return null;
  };

  app.get('/download/mega', async (req, res) => {
    // El parámetro 'url' debe llegar con el '#' codificado como '%23' o vía POST.
    const { url } = req.query;

    if (!url) {
      return res.status(400).json({ status: false, message: 'Falta el parámetro url' });
    }

    const parsed = parseMegaLink(decodeURIComponent(url));
    if (!parsed) {
      return res.status(400).json({
        status: false,
        message: 'URL de MEGA inválida o formato no reconocido.',
        hint: 'Formatos aceptados: https://mega.nz/file/ID#KEY o https://mega.nz/#!ID!KEY'
      });
    }

    const { handle, key } = parsed;

    try {
      // Petición a la API de MEGA para obtener el enlace de descarga
      const apiPayload = [{
        'a': 'g',      // Acción: 'get'
        'g': 1,        // Indica que es un archivo público
        'n': handle    // El handle (ID) del archivo
      }];

      const { data } = await axios.post('https://g.api.mega.co.nz/cs', apiPayload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 15000
      });

      const fileInfo = data[0];

      if (!fileInfo || !fileInfo.g) {
        return res.status(502).json({
          status: false,
          message: 'La API de MEGA no devolvió un enlace de descarga válido.',
          api_response: fileInfo
        });
      }

      // fileInfo.g es el enlace directo al archivo cifrado en los servidores de MEGA
      res.json({
        status: true,
        data: {
          filename: fileInfo.at ? fileInfo.at.n : null, // El nombre del archivo
          size_bytes: fileInfo.s,
          size_formatted: (fileInfo.s / 1048576).toFixed(2) + ' MB',
          download_url: fileInfo.g, // Enlace de descarga directo (archivo cifrado)
          decryption_key: key,      // La clave para descifrar el archivo
          source: decodeURIComponent(url)
        }
      });

    } catch (e) {
      res.status(500).json({
        status: false,
        message: 'Error al contactar la API de MEGA.',
        error: e.message
      });
    }
  });
};