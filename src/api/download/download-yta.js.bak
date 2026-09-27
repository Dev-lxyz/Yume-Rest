/*
 * Created by : febry.is-a.dev
 * GitHub     : vandebry10-star
 * Date       : 13-07-2026
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {

  const toptu = async (url) => {
    const videoId = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)?.[1];
    if (!videoId) throw new Error('Invalid YouTube URL');

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'application/json'
    };

    // Get metadata from toptu.pl
    const metaRes = await fetch(`https://toptu.pl/check?q=${videoId}`, {
      headers: { ...headers, 'Referer': 'https://toptu.pl/', 'Origin': 'https://toptu.pl' }
    });
    const metaData = await metaRes.json();
    if (!metaData.items?.length) throw new Error('No result');
    const item = metaData.items[0];

    /*
     * Created by : febry.is-a.dev
     * * Do not remove the watermark.
     */

    // Get direct download URL from y2jar.cc
    let downloadUrl = null;
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const dlRes = await fetch(`https://capi.y2jar.cc/scr/${videoId}?s=5`, { headers });
      const dlData = await dlRes.json();
      if (dlData.downloadUrl) { downloadUrl = dlData.downloadUrl; break; }
      if (dlData.message) throw new Error(dlData.message);
    }
    if (!downloadUrl) throw new Error('Conversion timed out');

    return {
      title: item.title,
      channel: item.channel,
      videoId: item.id,
      thumbnail: item.thumbnail,
      download: downloadUrl
    };
  };

  app.get('/download/yta', async (req, res) => {
    try {
      const { url } = req.query;

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        });
      }

      const result = await toptu(url);

      res.json({
        status: true,
        data: result
      });

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      });
    }
  });

};