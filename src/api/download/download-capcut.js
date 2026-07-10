const axios = require('axios')

module.exports = function (app) {

  async function capcutDl(url) {
    const res = await axios.get(url, {
      headers: {
        'user-agent': 'Mozilla/5.0 (Linux; Android 16; NX729J) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.7499.34 Mobile Safari/537.36'
      },
      maxRedirects: 5,
      timeout: 15000
    })

    if (!/\/template-detail\/\d/.test(res.request.res.responseUrl))
      throw new Error('URL inválida, debe ser un template de CapCut')

    const script = res.data.match(/id="__MODERN_ROUTER_DATA__">(.*?)<\/script>/)?.[1]
    if (!script) throw new Error('No se pudo extraer datos del template')

    const data = JSON.parse(script).loaderData['template-detail_$']
    const detail = data.templateDetail

    return {
      id: detail.templateId,
      title: detail.structuredData.name,
      region: detail.ugcLang,
      duration: detail.templateDuration,
      upload_date: new Date(detail.createTime * 1000).toLocaleString('es-ES', {
        day: '2-digit', month: 'long', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true
      }),
      stats: {
        plays:    detail.playAmount?.toLocaleString('de-DE')    || '0',
        uses:     detail.usageAmount?.toLocaleString('de-DE')   || '0',
        likes:    detail.likeAmount?.toLocaleString('de-DE')    || '0',
        comments: detail.commentAmount?.toLocaleString('de-DE') || '0',
      },
      author: {
        name:   detail.author.name,
        avatar: detail.author.avatarUrl,
        bio:    detail.author.description || null,
      },
      video_detail: {
        ratio:  detail.videoRatio,
        height: detail.videoHeight,
        width:  detail.videoWidth,
      },
      cover: detail.coverUrl,
      video: detail.videoUrl,
    }
  }

  app.get('/download/capcut', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.json({ status: false, message: 'Falta parametro ?url=', example: "/download/capcut?url=https://www.capcut.com/tv2/ZSmekgy5T/" })

      if (!url.includes('capcut.com'))
        return res.json({ status: false, message: 'URL debe ser de CapCut' })

      const result = await capcutDl(url)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}