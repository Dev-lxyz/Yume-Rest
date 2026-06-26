const axios = require("axios");
const cheerio = require("cheerio");

module.exports = function (app) {

    async function NoticiasPerú() {
        try {
            const res = await axios.get("https://www.rpp.pe/", {
                headers: {
                    "User-Agent":
                        "Mozilla/5.0 (Linux; Android 9; Redmi 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.77 Mobile Safari/537.36",
                },
            });

            const $ = cheerio.load(res.data);
            const hasil = [];

            $("article.story-item").each((i, el) => {
                const berita = $(el).find("h2.story-title a").text().trim();
                const berita_url = $(el).find("h2.story-title a").attr("href");
                const berita_thumb = $(el).find("img.story-image").attr("src");
                const berita_jenis = $(el).find("span.story-category").text().trim();
                const berita_diupload = $(el).find("span.story-date").text().trim();

                if (berita) {
                    hasil.push({
                        berita,
                        berita_url: berita_url ? `https://www.rpp.pe${berita_url}` : null,
                        berita_thumb: berita_thumb || null,
                        berita_jenis: berita_jenis || null,
                        berita_diupload: berita_diupload || null,
                    });
                }
            });

            return {
                status: true,
                total: hasil.length,
                data: hasil
            };
        } catch (error) {
            return {
                code: 503,
                status: false,
                error: error.message || error,
            };
        }
    }

    // 📌 ROUTE
    app.get("/news/peru", async (req, res) => {
        try {
            const data = await NoticiasPerú();
            res.json(data);
        } catch (e) {
            res.status(500).json({
                status: false,
                error: e.message,
            });
        }
    });

    // 📌 ALTERNATIVA - La República
    app.get("/news/peru/larepublica", async (req, res) => {
        try {
            const response = await axios.get("https://larepublica.pe/", {
                headers: {
                    "User-Agent":
                        "Mozilla/5.0 (Linux; Android 9; Redmi 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.77 Mobile Safari/537.36",
                },
            });

            const $ = cheerio.load(response.data);
            const noticias = [];

            $("article.article-item").each((i, el) => {
                const titulo = $(el).find("h2 a").text().trim();
                const url = $(el).find("h2 a").attr("href");
                const imagen = $(el).find("img").attr("src");
                const categoria = $(el).find("span.category").text().trim();

                if (titulo) {
                    noticias.push({
                        titulo,
                        url: url || null,
                        imagen: imagen || null,
                        categoria: categoria || null,
                    });
                }
            });

            res.json({
                status: true,
                total: noticias.length,
                data: noticias
            });
        } catch (e) {
            res.status(500).json({
                status: false,
                error: e.message,
            });
        }
    });

};