// src/api/dl/instagram-v2.js
export default function (app) {

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  const IG_APP_ID = '936619743392459'

  async function resolveShareUrl(input) {
    if (!/instagram\.com\/share\//i.test(input)) return input
    const res = await fetch(input, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': UA },
    })
    return res.url || input
  }

  function extractShortcode(input) {
    const m = input.match(/instagram\.com\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i)
    if (m) return m[1]
    if (/^[A-Za-z0-9_-]{8,20}$/.test(input.trim())) return input.trim()
    throw new Error(`URL o shortcode de Instagram inválido: ${input}`)
  }

  function normalizeMedia(m, shortcode) {
    const caption =
      m.edge_media_to_caption?.edges?.[0]?.node?.text ||
      m.caption?.text ||
      ''
    const author = m.owner?.username || m.user?.username || ''
    const carousel = []

    if (Array.isArray(m.edge_sidecar_to_children?.edges)) {
      for (const edge of m.edge_sidecar_to_children.edges) {
        const n = edge.node
        carousel.push({
          type: n.is_video ? 'video' : 'image',
          url: n.video_url || n.display_url || null,
          thumbnail: n.display_url || null,
        })
      }
    } else if (Array.isArray(m.carousel_media)) {
      for (const item of m.carousel_media) {
        const vUrl = item.video_versions?.[0]?.url || null
        const iUrl = item.image_versions2?.candidates?.[0]?.url || null
        carousel.push({
          type: vUrl ? 'video' : 'image',
          url: vUrl || iUrl,
          thumbnail: iUrl,
        })
      }
    }

    const videoUrl =
      m.video_url ||
      m.video_versions?.[0]?.url ||
      carousel.find((c) => c.type === 'video')?.url ||
      null

    const imageUrl =
      m.display_url ||
      m.image_versions2?.candidates?.[0]?.url ||
      carousel[0]?.thumbnail ||
      null

    const media = carousel.length
      ? carousel
      : [{ type: videoUrl ? 'video' : 'image', url: videoUrl || imageUrl, thumbnail: imageUrl }]

    return {
      shortcode: m.shortcode || m.code || shortcode,
      type: carousel.length ? 'carousel' : videoUrl ? 'video' : 'image',
      author,
      caption,
      durationSec: m.video_duration ?? null,
      takenAt: m.taken_at_timestamp || m.taken_at || null,
      count: media.length,
      media,
    }
  }

  async function fetchViaEmbed(shortcode) {
    const res = await fetch(`https://www.instagram.com/p/${shortcode}/embed/captioned/`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    })
    if (!res.ok) throw new Error(`Embed HTTP ${res.status}`)
    const html = await res.text()
    let ctx = null
    const escMarker = '\\"contextJSON\\":\\"'
    const rawMarker = '"contextJSON":"'
    if (html.includes(escMarker)) {
      const startIdx = html.indexOf(escMarker) + escMarker.length
      let i = startIdx
      while (i < html.length) {
        if (html[i] === '\\' && html[i + 1] === '"' && html[i - 1] !== '\\') break
        i += 1
      }
      const inner = html.slice(startIdx, i).replace(/\\\\/g, '\\').replace(/\\"/g, '"')
      ctx = JSON.parse(JSON.parse(`"${inner}"`))
    } else if (html.includes(rawMarker)) {
      const startIdx = html.indexOf(rawMarker) + rawMarker.length
      let i = startIdx
      let escaped = false
      while (i < html.length) {
        const ch = html[i]
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') break
        i += 1
      }
      const rawStr = html.slice(startIdx - 1, i + 1)
      ctx = JSON.parse(JSON.parse(rawStr))
    } else {
      throw new Error('Embed contextJSON no encontrado')
    }
    const media = ctx?.gql_data?.shortcode_media
    if (!media) throw new Error('Embed shortcode_media faltante')
    return normalizeMedia(media, shortcode)
  }

  async function fetchViaGraphQL(shortcode) {
    const pageRes = await fetch(`https://www.instagram.com/p/${shortcode}/`, {
      headers: { 'User-Agent': UA },
    })
    const html = await pageRes.text()
    const lsdMatch =
      html.match(/"LSD",\[\],\{"token":"([^"]+)"/) ||
      html.match(/"lsd":"([^"]+)"/)
    const lsd = lsdMatch ? lsdMatch[1] : ''
    const setCookie = pageRes.headers.get('set-cookie') || ''
    const csrf = (setCookie.match(/csrftoken=([^;]+)/) || [])[1] || ''

    const body = new URLSearchParams({
      ...(lsd ? { lsd } : {}),
      variables: JSON.stringify({ shortcode }),
      doc_id: '8845758582119845',
    })

    const res = await fetch('https://www.instagram.com/graphql/query', {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-IG-App-ID': IG_APP_ID,
        ...(lsd ? { 'X-FB-LSD': lsd } : {}),
        ...(csrf ? { 'X-CSRFToken': csrf } : {}),
        Referer: `https://www.instagram.com/p/${shortcode}/`,
        Origin: 'https://www.instagram.com',
      },
      body: body.toString(),
    })
    if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`)
    const json = await res.json()
    const media = json?.data?.xdt_shortcode_media
    if (!media) throw new Error('xdt_shortcode_media vacío')
    return normalizeMedia(media, shortcode)
  }

  async function fetchViaWebInfo(shortcode) {
    const res = await fetch(`https://www.instagram.com/p/${shortcode}/?__a=1&__d=dis`, {
      headers: { 'User-Agent': UA, 'X-IG-App-ID': IG_APP_ID },
    })
    if (!res.ok) throw new Error(`WebInfo HTTP ${res.status}`)
    const json = await res.json()
    const item = json?.items?.[0] || json?.graphql?.shortcode_media
    if (!item) throw new Error('Media item vacío')
    return normalizeMedia(item, shortcode)
  }

  async function scrape(urlOrCode) {
    const resolved = await resolveShareUrl(urlOrCode)
    const shortcode = extractShortcode(resolved)
    const errors = []
    for (const fn of [fetchViaEmbed, fetchViaGraphQL, fetchViaWebInfo]) {
      try {
        const data = await fn(shortcode)
        return { ok: true, ...data }
      } catch (e) {
        errors.push(e.message)
      }
    }
    throw new Error(`Todos los métodos fallaron (${errors.join(' | ')})`)
  }

  app.get('/dl/instagram/v3', async (req, res) => {
    try {
      const { url, shortcode, code, index } = req.query
      const input = url || shortcode || code

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?url= o ?shortcode='
        })
      }

      const started = Date.now()
      const data = await scrape(input)
      const idx = index ? parseInt(index) : null

      const media = idx
        ? (data.media[idx - 1] ? [{ index: idx, ...data.media[idx - 1] }] : [])
        : data.media.map((m, i) => ({ index: i + 1, ...m }))

      return res.json({
        status: true,
        data: {
          shortcode: data.shortcode,
          type: data.type,
          author: data.author,
          caption: data.caption,
          durationSec: data.durationSec,
          count: media.length,
          media: media.map(m => ({
            index: m.index,
            type: m.type,
            url: m.url,
            thumbnail: m.thumbnail
          })),
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}