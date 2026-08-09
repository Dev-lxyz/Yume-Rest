module.exports = function (app) {
  const axios = require("axios");

  const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
  };

  function formatDuration(durationStr) {
    if (!durationStr) return "Desconocida";
    
    const parts = durationStr.split(":");
    const minutes = parseInt(parts[0]);
    const seconds = parseInt(parts[1]);

    let result = "";
    
    if (minutes > 0) {
      result += `${minutes} minuto${minutes > 1 ? "s" : ""}`;
    }
    
    if (seconds > 0) {
      if (result) result += ", ";
      result += `${seconds} segundo${seconds > 1 ? "s" : ""}`;
    }

    return result || "0 segundos";
  }

  app.get("/api/play/applemusic", async (req, res) => {
    try {
      const { q } = req.query;

      const search = await axios.get(
        `/search/applemusic?q=${q}&limit=1`
      );

      const track = search.data.results[0];

      // Upload cover
      const uploadCover = await axios.get(
        `/api/files?url=${encodeURIComponent(track.cover)}`
      );

      // Download
      const download = await axios.get(
        `/download/aplmate?url=${encodeURIComponent(track.link)}`
      );

      // Upload audio
      const uploadAudio = await axios.get(
        `/api/files?url=${encodeURIComponent(download.data.result.download_link)}`
      );

      res.json({
        status: true,
        result: {
          title: track.title,
          artist: track.artist,
          album: track.album,
          duration: formatDuration(track.duration),
          genre: track.genre,
          date: track.release_date,
          image: uploadCover.data.data?.dl || track.cover,
          link: track.link,
          download: uploadAudio.data.data?.dl || null,
          size: uploadAudio.data.data?.size || null
        }
      });

    } catch (e) {
      res.status(500).json({ status: false, message: e.message });
    }
  });
};
