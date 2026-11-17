module.exports = function (app) {
  const axios = require('axios')

  const client = axios.create({
    timeout: 45000,
    maxRedirects: 10,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'es-ES,es;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Upgrade-Insecure-Requests': '1',
    }
  })

  function decodeHtml(str) {
    if (!str) return null
    return str
      .replace(/&amp;/g, '&')
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .trim()
  }

  function unescapeUnicode(str) {
    if (!str) return null
    return str.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  }

  // Extrae el número de la cadena (ej: "1,2 mil seguidores" -> 1200)
  function parseCount(text) {
    if (!text) return null
    const match = text.match(/([\d.,]+)\s*(mil|k|m)?/i)
    if (!match) return null
    let n = parseFloat(match[1].replace(',', '.'))
    if (isNaN(n)) return null
    const unit = (match[2] || '').toLowerCase()
    if (unit === 'mil' || unit === 'k') n *= 1000
    if (unit === 'm') n *= 1000000
    return Math.round(n)
  }

  async function fetchProfileHtml(usernameOrUrl) {
    let url = usernameOrUrl.trim()

    // Si no es una URL, construir la URL del perfil
    if (!/^https?:\/\//i.test(url)) {
      // Si contiene 'facebook.com', asumimos que es una URL sin protocolo
      if (/facebook\.com/i.test(url)) {
        url = 'https://' + url
      } else {
        // Es un username
        url = `https://www.facebook.com/${url.replace(/^@/, '')}`
      }
    }

    // Forzar www
    url = url.replace(/^https?:\/\/(?:m|web|mbasic)\./i, 'https://www.')

    const res = await client.get(url, { validateStatus: () => true })

    if (res.status !== 200) {
      throw new Error(`No se pudo acceder al perfil (HTTP ${res.status}). Puede que el perfil no exista o sea privado.`)
    }

    return { html: res.data, finalUrl: res.request?.res?.responseUrl || url }
  }

  function extractMeta(html, property) {
    const re = new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i')
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`, 'i')
    const m = html.match(re) || html.match(re2)
    return m ? decodeHtml(m[1]) : null
  }

  app.get('/stalk/facebook', async (req, res) => {
    const { url, username } = req.query
    const target = url || username

    if (!target) {
      return res.json({
        status: false,
        message: '❀ Falta el parámetro ?url= o ?username='
      })
    }

    try {
      const { html, finalUrl } = await fetchProfileHtml(target)

      // --- Extraer metadatos Open Graph (lo más fiable en perfiles públicos) ---
      const ogTitle = extractMeta(html, 'og:title')
      const ogDescription = extractMeta(html, 'og:description')
      const ogImage = extractMeta(html, 'og:image')
      const ogUrl = extractMeta(html, 'og:url')

      // --- Nombre y username ---
      // og:title suele ser "Nombre | Facebook" o "Nombre (@username) | Facebook"
      let name = null
      let usernameExtracted = null

      if (ogTitle) {
        const cleanTitle = ogTitle.replace(/\s*\|\s*Facebook\s*$/i, '').trim()
        // Patrón: "Nombre (@username)" o "Nombre (username)"
        const matchUser = cleanTitle.match(/^(.+?)\s*\(@?([^)]+)\)$/)
        if (matchUser) {
          name = matchUser[1].trim()
          usernameExtracted = matchUser[2].trim()
        } else {
          name = cleanTitle
        }
      }

      // --- Descripción / Bio ---
      // og:description a menudo contiene la bio, seguidores, etc.
      let bio = null
      let followers = null
      let likes = null
      let talkingAbout = null

      if (ogDescription) {
        // Limpiar la descripción (a veces incluye "Ver más")
        const cleanDesc = ogDescription.replace(/\s*Ver más\s*$/i, '').trim()

        // Intentar extraer seguidores
        const followersMatch = cleanDesc.match(/([\d.,]+\s*(?:mil|k|m)?)\s*(?:seguidores|followers)/i)
        if (followersMatch) followers = parseCount(followersMatch[1])

        // Intentar extraer "me gusta"
        const likesMatch = cleanDesc.match(/([\d.,]+\s*(?:mil|k|m)?)\s*(?:me gusta|likes?)/i)
        if (likesMatch) likes = parseCount(likesMatch[1])

        // Intentar extraer "personas hablando de esto"
        const talkingMatch = cleanDesc.match(/([\d.,]+\s*(?:mil|k|m)?)\s*(?:personas hablando de esto|talking about this)/i)
        if (talkingMatch) talkingAbout = parseCount(talkingMatch[1])

        // Si la descripción no es solo números/conteos, tomarla como bio
        const withoutCounts = cleanDesc
          .replace(/([\d.,]+\s*(?:mil|k|m)?)\s*(?:seguidores|followers|me gusta|likes?|personas hablando de esto|talking about this)/gi, '')
          .replace(/\s*[·•|]\s*/g, ' ')
          .trim()

        if (withoutCounts.length > 5 && !/^\d+$/.test(withoutCounts)) {
          bio = withoutCounts
        }
      }

      // --- ID numérico (userID / profile_id) ---
      let userId = null
      const idPatterns = [
        /"userID"\s*:\s*"(\d+)"/,
        /"profile_id"\s*:\s*(\d+)/,
        /profile\.php\?id=(\d+)/,
        /"actor_id"\s*:\s*"(\d+)"/,
        /"fbid"\s*:\s*"(\d+)"/,
        /facebook\.com\/(\d+)/,
        /"id"\s*:\s*"(\d{5,})"/   // IDs de Facebook suelen tener muchos dígitos
      ]
      for (const re of idPatterns) {
        const m = html.match(re)
        if (m) {
          userId = m[1]
          break
        }
      }

      // --- Username desde og:url si no lo sacamos del título ---
      if (!usernameExtracted && ogUrl) {
        try {
          const urlObj = new URL(ogUrl)
          const path = urlObj.pathname.replace(/^\//, '')
          // Ignorar rutas como 'profile.php'
          if (path && !/^profile\.php$/i.test(path) && !/^\d+$/.test(path)) {
            usernameExtracted = path.split('/')[0]
          }
        } catch (_) {}
      }

      // Si aún no hay username pero hay userId, construir URL con ID
      let canonicalUrl = ogUrl || finalUrl
      if (!canonicalUrl && userId) {
        canonicalUrl = `https://www.facebook.com/profile.php?id=${userId}`
      }

      // --- Foto de perfil (og:image) ---
      const profilePicture = ogImage ? decodeHtml(ogImage) : null

      // --- Construir respuesta ---
      const data = {
        name: name || null,
        username: usernameExtracted || null,
        userId: userId || null,
        bio: bio || null,
        followers: followers || null,
        likes: likes || null,
        talkingAbout: talkingAbout || null,
        profilePicture: profilePicture || null,
        url: canonicalUrl || null,
        sourceUrl: target,
        verified: /"is_verified"\s*:\s*true/i.test(html) || /verified_badge/i.test(html) ? true : null
      }

      // Si no se extrajo nada útil, devolver error controlado
      if (!data.name && !data.username && !data.userId) {
        return res.json({
          status: false,
          message: 'No se pudo extraer información. El perfil puede ser privado, no existir o Facebook bloqueó la petición.',
          data
        })
      }

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}