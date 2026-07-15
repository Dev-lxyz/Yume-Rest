const norm = s => (s || '')
.toLowerCase()
.normalize('NFKD')
.replace(/[\u0300-\u036f]/g, '')
.replace(/[^\p{L}\p{N}]+/gu, ' ')
.trim()

const sim = (a, b) => {
  a = norm(a)
  b = norm(b)

  if (!a || !b) return 0
  if (a === b) return 100
  if (a.includes(b) || b.includes(a)) return 90

  const x = new Set(a.split(' '))
  const y = new Set(b.split(' '))

  let i = 0
  for (const v of x) {
    if (y.has(v)) i++
  }

  return Math.round(i / Math.max(x.size, y.size) * 100)
}

module.exports = function(app) {

  async function lyrics({
    title = '',
    artists = '',
    albumName = '',
    duration = 0
  } = {}) {

    const q = encodeURIComponent(`${title} ${artists}`)

    const r = await fetch(`https://lrclib.net/api/search?q=${q}`, {
      headers: {
        accept: 'application/json',
        'lrclib-client': 'LRCLIB Web Client (https://github.com/tranxuanthang/lrclib)',
        'x-user-agent': 'LRCLIB Web Client (https://github.com/tranxuanthang/lrclib)'
      }
    })

    if (!r.ok) throw Error(r.status)

    const d = await r.json()

    if (!Array.isArray(d) || !d.length) return null

    const list = d.map(v => {

      let s = 0

      const ts = sim(v.trackName, title)
      const as = sim(v.artistName, artists)
      const ls = sim(v.albumName, albumName)

      s += ts * 5
      s += as * 8
      s += ls * 2

      if (duration && v.duration) {
        const diff = Math.abs(duration / 1000 - v.duration)
        s += Math.max(0, 100 - diff)
      }

      if (v.syncedLyrics && as >= 90 && ts >= 70) s += 500
      else if (v.syncedLyrics) s += 100

      if (v.plainLyrics) s += 10
      if (!v.instrumental) s += 5

      return {
        ...v,
        _score: s,
        _title: ts,
        _artist: as
      }

    })

    const artist = list.filter(v => v._artist >= 70)
    const pool = artist.length ? artist : list

    pool.sort((a, b) => {

      if (
        Math.abs(a._score - b._score) <= 100 &&
        !!a.syncedLyrics !== !!b.syncedLyrics
      ) {
        return Number(!!b.syncedLyrics) - Number(!!a.syncedLyrics)
      }

      return b._score - a._score

    })

    const best = pool[0]

    delete best._score
    delete best._title
    delete best._artist

    return best
  }

  const isSpotify = url => {
    try {
      const u = new URL(url)
      return u.hostname.includes('spotify.com') &&
      u.pathname.startsWith('/track/')
    } catch {
      return false
    }
  }

  app.get('/search/spotify-lyrics', async (req, res) => {
    try {

      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Missing parameter url.'
        })
      }

      if (!isSpotify(url)) {
        return res.status(400).json({
          status: false,
          message: 'Only Spotify track links are allowed.'
        })
      }

      const response = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`
      )

      if (!response.ok) {
        throw new Error('Failed to fetch Spotify metadata.')
      }

      const meta = await response.json()

      let title = meta.title || ''
      let artists = ''

      if (title.includes(' - ')) {
        const split = title.split(' - ')
        artists = split[0].trim()
        title = split.slice(1).join(' - ').trim()
      }

      const data = await lyrics({
        title,
        artists
      })

      if (!data) {
        return res.status(404).json({
          status: false,
          creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
          spotify: {
            title,
            artists,
            url
          },
          data: null
        })
      }

      res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        spotify: {
          title,
          artists,
          url
        },
        data
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        message: e.message
      })
    }
  })

}