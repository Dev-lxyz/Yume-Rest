module.exports = function (app) {

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': 'application/json'
  }

  async function toptu(url) {
    const videoId = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)?.[1]
    if (!videoId) throw new Error('URL de YouTube inválida')

    // Metadata desde toptu.pl
    const metaRes = await fetch(`https://toptu.pl/check?q=${videoId}`, {
      headers: { ...HEADERS, 'Referer': 'https://toptu.pl/', 'Origin': 'https://toptu.pl' }
    })
    const metaData = await metaRes.json()
    if (!metaData.items?.length) throw new Error('No se encontraron resultados')
    const item = metaData.items[0]

    // Download URL desde y2jar.cc
    let downloadUrl = null
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000))
      const dlRes = await fetch(`https://capi.y2jar.cc/scr/${videoId}?s=5`, { headers: HEADERS })
      const dlData = await dlRes.json()
      if (dlData.downloadUrl) { downloadUrl = dlData.downloadUrl; break }
      if (dlData.message) throw new Error(dlData.message)
    }
    if (!downloadUrl) throw new Error('Timeout esperando conversión')

    return {
      title:     item.title,
      channel:   item.channel,
      videoId:   item.id,
      thumbnail: item.thumbnail,
      download:  downloadUrl
    }
  }

  app.get('/download/toptu', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const result = await toptu(url)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}