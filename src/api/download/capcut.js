const axios = require('axios')

function extractHashtags(text) {
  if (!text) return []
  const matches = text.match(/#[\w\u0590-\u05ff]+/gi) || []
  return [...new Set(matches)]
}

async function scrapeCapcut(inputUrl) {
  if (!inputUrl || !inputUrl.includes('capcut.com')) {
    throw new Error('URL de CapCut invalida (ejemplo: https://www.capcut.com/tv2/ZSVEwBgtH/ o https://www.capcut.com/template-detail/...)')
  }

  const response = await axios.get(inputUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
    },
    timeout: 15000,
    maxRedirects: 5
  })

  const html = response.data
  let templateData = null
  let loaderObj = null

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
  for (const s of scripts) {
    if (s[1].includes('loaderData')) {
      try {
        const parsed = JSON.parse(s[1])
        loaderObj = parsed.loaderData?.['template-detail_$'] || parsed.loaderData?.['template_detail']
        if (loaderObj?.templateDetail) {
          templateData = loaderObj.templateDetail
          break
        }
      } catch (_) {}
    }
  }

  if (!templateData) {
    const getRegex = (re) => html.match(re)?.[1]?.replace(/\\u002F/g, '/') ?? ''
    const getNum = (re) => parseInt(html.match(re)?.[1] || '0', 10)

    const videoUrl = getRegex(/"videoUrl":"(.*?)"/)
    if (!videoUrl) {
      throw new Error('No se pudo extraer la metadata de la URL de CapCut')
    }

    const coverUrl = getRegex(/"coverUrl":"(.*?)"/)
    const title = getRegex(/"title":"(.*?)"/)
    const desc = getRegex(/"desc":"(.*?)"/)
    const templateId = getRegex(/"templateId":"(.*?)"/)
    const width = getNum(/"videoWidth":([0-9]+)/)
    const height = getNum(/"videoHeight":([0-9]+)/)
    const duration = getNum(/"templateDuration":([0-9]+)/)
    const createTime = getNum(/"createTime":([0-9]+)/)

    return {
      id: templateId,
      title: title || 'CapCut Template',
      description: desc,
      hashtags: extractHashtags(desc),
      coverUrl,
      videoUrl,
      videoWidth: width,
      videoHeight: height,
      videoRatio: width && height ? `${width}:${height}` : '9:16',
      durationMs: duration,
      durationSec: Number((duration / 1000).toFixed(2)),
      segmentCount: getNum(/"segmentAmount":([0-9]+)/),
      usageCount: getNum(/"usageAmount":([0-9]+)/),
      likeCount: getNum(/"likeAmount":([0-9]+)/) || getNum(/"likeCount":([0-9]+)/),
      playCount: getNum(/"playAmount":([0-9]+)/) || getNum(/"playCount":([0-9]+)/),
      commentCount: getNum(/"commentAmount":([0-9]+)/),
      createdAt: createTime ? new Date(createTime * 1000).toISOString() : '',
      createdTimestamp: createTime,
      capabilities: [],
      author: {
        name: getRegex(/"author":\{.*?"name":"(.*?)"/),
        avatarUrl: getRegex(/"avatarUrl":"(.*?)"/)
      },
      originalUrl: inputUrl
    }
  }

  const createTime = Number(templateData.createTime || 0)
  const duration = Number(templateData.templateDuration || 0)

  const rawRecommend = Array.isArray(loaderObj?.recommendList) ? loaderObj.recommendList : []
  const recommendList = rawRecommend.map((item) => {
    const itemCreateTime = Number(item.createTime || 0)

    const hasAuthor = Boolean(item.author?.name || item.author?.avatarUrl || item.author?.secUid)
    const author = hasAuthor
      ? {
          name: item.author?.name || undefined,
          avatarUrl: item.author?.avatarUrl || undefined,
          description: item.author?.description || undefined,
          profileUrl: item.author?.profileUrl ? `https://www.capcut.com${item.author.profileUrl}` : undefined,
          secUid: item.author?.secUid || undefined
        }
      : undefined

    return {
      templateId: String(item.templateId || ''),
      title: item.title || '',
      description: item.desc || '',
      coverUrl: item.coverUrl || '',
      videoUrl: item.videoUrl ? item.videoUrl : undefined,
      usageCount: Number(item.usageAmount || 0),
      likeCount: Number(item.likeAmount || 0),
      createdAt: itemCreateTime ? new Date(itemCreateTime * 1000).toISOString() : undefined,
      createdTimestamp: itemCreateTime || undefined,
      canonicalUrl: item.canonicalPath ? `https://www.capcut.com${item.canonicalPath}` : undefined,
      author
    }
  })

  const desc = templateData.desc || ''

  return {
    id: String(templateData.templateId || loaderObj?.templateId || ''),
    title: templateData.title || '',
    description: desc,
    hashtags: extractHashtags(desc),
    tagTitle: templateData.tagTitle || '',
    canonicalUrl: loaderObj?.canonicalPath ? `https://www.capcut.com${loaderObj.canonicalPath}` : (templateData.structuredData?.url || ''),
    originalUrl: inputUrl,
    coverUrl: templateData.coverUrl || '',
    videoUrl: templateData.videoUrl || '',
    videoWidth: Number(templateData.videoWidth || 0),
    videoHeight: Number(templateData.videoHeight || 0),
    videoRatio: templateData.videoRatio || (templateData.videoWidth && templateData.videoHeight ? `${templateData.videoWidth}:${templateData.videoHeight}` : ''),
    durationMs: duration,
    durationSec: Number((duration / 1000).toFixed(2)),
    segmentCount: Number(templateData.segmentAmount || 0),
    usageCount: Number(templateData.usageAmount || 0),
    likeCount: Number(templateData.likeAmount || 0),
    playCount: Number(templateData.playAmount || 0),
    commentCount: Number(templateData.commentAmount || 0),
    createdAt: createTime ? new Date(createTime * 1000).toISOString() : '',
    createdTimestamp: createTime,
    capabilities: Array.isArray(templateData.capabilityName) ? templateData.capabilityName : [],
    ugcLang: templateData.ugcLang || '',
    templateLanguage: templateData.templateLanguage || '',
    itemType: templateData.itemType,
    scene: templateData.scene,
    isValidRegion: templateData.is_valid_template_region ?? loaderObj?.isValidTemplateRegion,
    useAvailable: templateData.useAvailable,
    author: {
      name: templateData.author?.name || '',
      avatarUrl: templateData.author?.avatarUrl || '',
      description: templateData.author?.description || '',
      profileUrl: templateData.author?.profileUrl ? `https://www.capcut.com${templateData.author.profileUrl}` : '',
      secUid: templateData.author?.secUid || '',
      uid: templateData.author?.uid || 0
    },
    collections: Array.isArray(templateData.collections) ? templateData.collections : [],
    recommendList: recommendList.length > 0 ? recommendList : undefined
  }
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // GET /anime/detail/capcut?url=https://www.capcut.com/tv2/ZSVEwBgtH/
  // (ruta ajustable, es detalle de template de CapCut)
  app.get('/download/capcut', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await scrapeCapcut(url)

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
