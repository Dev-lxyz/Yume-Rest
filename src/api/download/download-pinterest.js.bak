const axios = require('axios')

module.exports = function (app) {

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
    'Accept-Language': 'id-ID,id;q=0.9,en-AU;q=0.8,en;q=0.7,en-US;q=0.6',
    'Content-Type': 'application/json',
    'x-csrftoken': 'daaaed19c58a2787b0d6a23620be18e1',
    'Cookie': 'csrftoken=daaaed19c58a2787b0d6a23620be18e1; _auth=1'
  }

  async function parsePinterestId(url) {
    let finalUrl = url
    if (/pin\.it/i.test(url)) {
      const r = await axios.head(url, { maxRedirects: 5 })
      finalUrl = r.request?.res?.responseUrl || r.config?.url
    }
    return finalUrl.match(/\/pin\/(\d+)/)?.[1]
  }

  async function pinterest(pinurl) {
    const pinId = await parsePinterestId(pinurl)
    if (!pinId) throw new Error("No se pudo extraer el ID del pin")

    const [r1, r2] = await Promise.all([
      axios.post('https://id.pinterest.com/_/graphql/', {
        queryHash: '5444a9d6e1f023c6785830bbadc6f60fe2bb7a8775b86f77905d400cfb06991b',
        variables: { pinId, isAuth: true, isDesktop: false, isUnauth: false, shouldPrefetchStoryPinFragment: false, shouldSkipImageViewerOnPageQuery: true }
      }, { headers }),
      axios.post('https://id.pinterest.com/_/graphql/', {
        queryHash: 'a03317b3c9329575ec06fe3aeff2a3f194dae93a4eaaf4d16eab671fd2efd198',
        variables: { pinId, isAuth: true, isDesktop: false, isUnauth: false, shouldDefer: false, shouldFetchAIInsight: false, shouldShowSeoDrawerOption: false }
      }, { headers })
    ])

    const a = r1.data?.data?.v3GetPinQueryv2?.data
    const b = r2.data?.data?.v3GetPinQueryv2?.data

    if (!a || !b) throw new Error("No se pudo obtener información del pin")

    // Detectar tipo: video o imagen
    const hasVideo = !!(
      b?.storyPinData?.pages?.[0]?.blocks?.[0]?.videoDataV2?.videoList720P?.v720P ||
      b?.videos?.videoList?.v720P
    )
    const type = hasVideo ? "video" : "image"

    // Video o imagen URL
    const video = b?.storyPinData?.pages?.[0]?.blocks?.[0]?.videoDataV2?.videoList720P?.v720P
      || b?.videos?.videoList?.v720P || null

    const images = Object.keys(a)
      .filter(k => k.startsWith('images_'))
      .map(k => ({ name: k.replace('images_', ''), ...a[k] }))

    const bestImage = a?.images_736x?.url || a?.images_originals?.url || images?.[0]?.url || null

    return {
      status: true,
      id: pinId,
      link: `https://www.pinterest.com/pin/${pinId}/`,
      type,
      title: b?.title?.trim() || b?.closeupUnifiedDescription?.trim() || "(sin título)",
      description: b?.description?.trim() || b?.closeupUnifiedDescription?.trim() || "",
      date: b?.createdAt || "(desconocido)",
      stats: {
        likes: b?.totalReactionCount || 0,
        comments: b?.aggregatedPinData?.commentCount || 0,
        saves: b?.aggregatedPinData?.saveCount || b?.saveCount || 0
      },
      author: {
        name: b?.pinner?.fullName || b?.nativeCreator?.fullName || a?.closeupAttribution?.fullName || "(desconocido)",
        username: b?.pinner?.username || b?.nativeCreator?.username || a?.pinner?.username || "(desconocido)",
        followers: b?.pinner?.followerCount || b?.nativeCreator?.followerCount || 0,
        profile: b?.pinner?.username
          ? `https://www.pinterest.com/${b.pinner.username}/`
          : null,
        avatar: b?.pinner?.imageMediumUrl || b?.nativeCreator?.imageMediumUrl || null
      },
      media: {
        thumbnail: bestImage,
        video: type === "video" ? (video?.url || null) : null,
        images: type === "image" ? images : []
      }
    }
  }

  app.get('/download/pinterest', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: "Falta parametro ?url=" })
      }

      const result = await pinterest(url)
      res.json(result)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}