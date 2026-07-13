
const axios = require('axios');

class AppleMusicDownloader {
  constructor() {
    this.baseUrl = "https://aaplmusicdownloader.com";
    this.userAgent =
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36";
    this.headers = {
      authority: "aaplmusicdownloader.com",
      accept: "application/json, text/javascript, */*; q=0.01",
      "accept-language": "ms-MY,ms;q=0.9,en-US;q=0.8,en;q=0.7",
      "sec-ch-ua": '"Not A(Brand";v="8", "Chromium";v="132"',
      "sec-ch-ua-mobile": "?1",
      "sec-ch-ua-platform": '"Android"',
      "sec-fetch-dest": "empty",
      "sec-fetch-mode": "cors",
      "sec-fetch-site": "same-origin",
      "user-agent": this.userAgent,
      "x-requested-with": "XMLHttpRequest",
    };
  }

  async search(url) {
    const response = await axios.get(`${this.baseUrl}/api/applesearch.php`, {
      params: { url },
      headers: {
        ...this.headers,
        referer: `${this.baseUrl}/`,
      },
    });
    return response.data;
  }

  async getSessionCookie() {
    const response = await axios.get(this.baseUrl, {
      headers: {
        ...this.headers,
        referer: `${this.baseUrl}/`,
      },
    });
    const setCookie = response.headers["set-cookie"]?.[0];
    if (!setCookie) throw new Error("No Set-Cookie header found");
    const cookie = setCookie.split(";")[0];
    return cookie;
  }

  async download({
    songName,
    artistName,
    url,
    quality = "m4a",
    zipDownload = false,
  }) {
    const cookie = await this.getSessionCookie();
    const form = new URLSearchParams({
      song_name: songName,
      artist_name: artistName,
      url,
      token: "none",
      zip_download: zipDownload.toString(),
      quality,
    });

    const response = await axios.post(
      `${this.baseUrl}/api/composer/swd.php`,
      form,
      {
        headers: {
          ...this.headers,
          "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
          cookie: cookie,
          origin: this.baseUrl,
          referer: `${this.baseUrl}/song.php`,
        },
      },
    );

    return response.data;
  }
}

module.exports = function (app) {
  const downloader = new AppleMusicDownloader();

  app.get('/download/applemusic', async (req, res) => {
    try {
      const { url, quality } = req.query;

      // Validación de URL requerida
      if (!url) {
        return res.json({ 
          status: false, 
          message: 'Falta parametro ?url=', 
          example: "/download/applemusic?url=https://music.apple.com/..." 
        });
      }

      if (!url.includes('music.apple.com')) {
        return res.json({ status: false, message: 'URL debe ser de Apple Music' });
      }

      // 1. Buscar los metadatos de la canción
      const searchResult = await downloader.search(url);
      
      if (!searchResult || (!searchResult.name && !searchResult.title)) {
        throw new Error('No se pudieron obtener los detalles de la canción o la URL es inválida');
      }

      // 2. Procesar la descarga con los datos obtenidos
      const downloadResult = await downloader.download({
        songName: searchResult.name || searchResult.title,
        artistName: searchResult.artist,
        url: searchResult.url || url,
        quality: quality || "m4a" // Usa la calidad enviada por query o por defecto 'm4a'
      });

      // Responder con el éxito y la data estructurada
      res.json({ 
        status: true, 
        metadata: searchResult,
        download: downloadResult 
      });

    } catch (err) {
      res.json({ status: false, message: err.message });
    }
  });
};
