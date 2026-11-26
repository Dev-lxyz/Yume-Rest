module.exports = function (app) {
  const BASE_API = 'https://ws75.aptoide.com/api/7'
  const CACHE_API = 'https://ws75-cache.aptoide.com/api/7'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  // ─── Normalizar un item de app de Aptoide ───
  function normalizeApp(item) {
    const file = item.file || {}
    const store = item.store || {}
    return {
      id: item.id || item.app_id || null,
      name: item.name || null,
      package: item.package || null,
      version: file.vername || file.version || null,
      versionCode: file.vercode || null,
      size: file.filesize || null,
      md5: file.md5sum || null,
      icon: item.icon || null,
      graphic: item.graphic || null,
      developer: item.developer?.name || item.store?.name || null,
      store: store.name || null,
      storeId: store.id || null,
      downloads: item.stats?.pdownloads || item.stats?.downloads || null,
      rating: item.stats?.rating?.avg || null,
      added: item.added || null,
      modified: item.modified || null,
      url: item.package ? `https://aptoide.com/app/${item.package}` : null
    }
  }

  // ─── Normalizar un item de store ───
  function normalizeStore(item) {
    return {
      id: item.id || null,
      name: item.name || null,
      username: item.username || null,
      avatar: item.avatar || null,
      appsCount: item.apps_count ?? null,
      downloads: item.downloads ?? null,
      url: item.username ? `https://${item.username}.aptoide.com` : null
    }
  }

  // ─── Endpoint unificado ───
  app.get('/search/aptoide', async (req, res) => {
    try {
      const { q, limit = 20, offset = 0, type = 'apps' } = req.query

      // Validaciones
      if (!q || typeof q !== 'string' || q.trim() === '') {
        return res.json({ status: false, message: 'Falta el parámetro ?q= (término de búsqueda)' })
      }

      const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100)
      const offsetNum = Math.max(parseInt(offset, 10) || 0, 0)

      const allowedTypes = ['apps', 'stores']
      const searchType = allowedTypes.includes(type.toLowerCase()) ? type.toLowerCase() : 'apps'

      // Endpoint según tipo
      const endpoint = searchType === 'stores' ? 'stores/search' : 'apps/search'
      const params = new URLSearchParams({
        query: q.trim(),
        limit: String(limitNum),
        offset: String(offsetNum)
      })

      // Intentar primero con el endpoint con caché, luego el directo
      const urls = [
        `${CACHE_API}/${endpoint}?${params}`,
        `${BASE_API}/${endpoint}?${params}`
      ]

      let data = null
      let lastError = null

      for (const url of urls) {
        try {
          const response = await fetch(url, {
            headers: {
              'User-Agent': UA,
              Accept: 'application/json'
            }
          })

          if (!response.ok) {
            lastError = new Error(`HTTP ${response.status}`)
            continue
          }

          const json = await response.json()
          if (json && (json.list || json.data)) {
            data = json
            break
          }
        } catch (e) {
          lastError = e
        }
      }

      if (!data) {
        return res.json({
          status: false,
          message: lastError?.message || 'No se pudo obtener respuesta de Aptoide'
        })
      }

      // La respuesta de Aptoide suele ser { data: { list: [...] } } o { list: [...] }
      const list = data.data?.list || data.list || []
      const total = data.data?.total || data.total || list.length
      const nextOffset = data.data?.next_offset ?? data.next_offset ?? null

      // Normalizar resultados
      const results = searchType === 'stores'
        ? list.map(normalizeStore)
        : list.map(normalizeApp)

      return res.json({
        status: true,
        query: q.trim(),
        type: searchType,
        limit: limitNum,
        offset: offsetNum,
        total,
        nextOffset,
        count: results.length,
        results
      })
    } catch (e) {
      return res.json({ status: false, message: e.message })
    }
  })
}