
const axios = require('axios');
const cheerio = require('cheerio');

async function scrapeAppleMusic(query, region = 'id') {
    const url = `https://music.apple.com/${region}/search?term=${encodeURIComponent(query)}`;

    try {
        const { data } = await axios.get(url, {
            timeout: 15000,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
                "Accept-Language": "es-ES,es;q=0.9"
            }
        });

        const $ = cheerio.load(data);
        const results = [];

        $(".top-search-lockup, .shelf-grid__item, .product-lockup").each((i, el) => {
            const $el = $(el);
            
            // 📌 INFORMACIÓN BÁSICA
            const title = $el.find(".top-search-lockup__primary__title, .product-lockup__title, .lockup__title").text().trim();
            const artist = $el.find(".top-search-lockup__secondary, .product-lockup__subtitle, .lockup__subtitle").text().trim();
            const link = $el.find("a.click-action, a.product-lockup__link, a.lockup__link").attr("href");
            
            // 🖼️ IMAGEN
            const image = $el.find("picture source").attr("srcset")?.split(" ")[0] 
                          || $el.find("img.product-lockup__image, img.lockup__image").attr("src")
                          || $el.find("img").attr("src");

            // ⏱️ DURACIÓN
            const durationText = $el.find(".product-lockup__duration, .lockup__duration, .duration").text().trim();
            const duration = extractDuration(durationText);

            // 📅 FECHA DE LANZAMIENTO
            const releaseDate = $el.find(".product-lockup__release-date, .lockup__release-date, .release-date").text().trim();

            // ⭐ RATING / CALIFICACIÓN
            const rating = $el.find(".rating, .stars, .product-lockup__rating").attr("data-rating") 
                          || $el.find(".rating").text().trim();

            // 🎯 TIPO (Song, Album, Artist)
            const type = detectType(link);

            // 💿 INFORMACIÓN ADICIONAL
            const genre = $el.find(".genre, .product-lockup__genre").text().trim();
            const explicit = $el.find(".explicit, [data-explicit]").length > 0;
            const price = $el.find(".price, .product-lockup__price").text().trim();

            if (title && artist && link) {
                results.push({
                    title,
                    artist,
                    type,
                    link: link.startsWith("http") ? link : `https://music.apple.com${link}`,
                    image: image || null,
                    duration: duration || "N/A",
                    releaseDate: releaseDate || "N/A",
                    rating: rating || "N/A",
                    genre: genre || "N/A",
                    explicit: explicit,
                    price: price || "N/A"
                });
            }
        });

        return {
            status: true,
            data: results.slice(0, 15)
        };

    } catch (err) {
        return {
            status: false,
            error: err.message
        };
    }
}

function extractDuration(text) {
    if (!text) return null;
    const match = text.match(/(\d+):(\d+)/);
    if (match) {
        return `${match[1]}:${match[2]}`;
    }
    return text;
}

function detectType(link) {
    if (!link) return "unknown";
    if (link.includes('/song/')) return "song";
    if (link.includes('/album/')) return "album";
    if (link.includes('/artist/')) return "artist";
    if (link.includes('/playlist/')) return "playlist";
    return "unknown";
}

function formatDate(dateStr) {
    if (!dateStr) return "N/A";
    try {
        const date = new Date(dateStr);
        return date.toLocaleDateString('es-ES', { 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
        });
    } catch {
        return dateStr;
    }
}
module.exports = function(app) {

    app.get('/search/applemusic/v2', async (req, res) => {
        const { q, region = 'id', type = 'all', limit = 15 } = req.query;

        if (!q) {
            return res.status(400).json({
                status: false,
                error: 'Falta parámetro ?q=',
                example: '/search/applemusic/v3?q=The Weeknd&region=id&type=song&limit=10'
            });
        }

        try {
            const result = await scrapeAppleMusic(q, region);

            if (!result.status) {
                return res.json(result);
            }

            let data = result.data;
            if (type !== 'all') {
                data = data.filter(item => item.type === type);
            }

            data = data.slice(0, parseInt(limit) || 15);

            res.json({
                status: true,
                query: q,
                region: region,
                type: type,
                total: data.length,
                timestamp: new Date().toISOString(),
                results: data.map(item => ({
                    ...item,
                    releaseDate: formatDate(item.releaseDate)
                }))
            });

        } catch (err) {
            res.status(500).json({
                status: false,
                error: 'Error Apple Music Search v3',
                detail: err.message
            });
        }
    });

    app.get('/search/applemusic/detail', async (req, res) => {
        const { url } = req.query;

        if (!url) {
            return res.status(400).json({
                status: false,
                error: 'Falta parámetro ?url='
            });
        }

        try {
            const { data } = await axios.get(url, {
                timeout: 15000,
                headers: {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
                }
            });

            const $ = cheerio.load(data);

            const detail = {
                title: $("h1, .product-name").text().trim(),
                artist: $("h2, .product-artist").text().trim(),
                image: $("picture source").attr("srcset")?.split(" ")[0] || $("img.product-image").attr("src"),
                description: $(".description, .product-description").text().trim(),
                rating: $("[data-rating]").attr("data-rating"),
                genre: $(".genre").text().trim(),
                releaseDate: $(".release-date").text().trim(),
                price: $(".price").text().trim(),
                explicit: $("[data-explicit]").length > 0,
                url: url
            };

            res.json({
                status: true,
                data: detail
            });

        } catch (err) {
            res.status(500).json({
                status: false,
                error: 'Error obteniendo detalles',
                detail: err.message
            });
        }
    });

};
