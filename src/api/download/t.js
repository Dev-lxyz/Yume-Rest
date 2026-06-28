module.exports = function (app) {

  const axios = require('axios')
  const { wrapper } = require('axios-cookiejar-support')
  const { CookieJar } = require('tough-cookie')

  const BASE = 'https://j2download.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36'

  async function getTokens() {
    const jar = new CookieJar()
    const client = wrapper(axios.create({ jar, withCredentials: true }))

    await client.get(BASE, {
      headers: {
        'user-agent': UA,
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      }
    })

    const cookies = await jar.getCookies(BASE)
    const apiToken = cookies.find(c => c.key === 'api_token')?.value
    const csrfToken = cookies.find(c => c.key === 'csrf_token')?.value

    if (!apiToken || !csrfToken) throw new Error('Gagal ambil token')

    return { apiToken, csrfToken, client }
  }

  async function j2dl(url) {
    const { apiToken, csrfToken, client } = await getTokens()

    const res = await client.post(`${BASE}/api/autolink`, {
      data: { url, unlock: true }
    }, {
      headers: {
        'accept': 'application/json, text/plain, */*',
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        'content-type': 'application/json',
        'user-agent': UA,
        'origin': BASE,
        'referer': `${BASE}/`,
        'x-csrf-token': csrfToken,
        'cookie': `api_token=${apiToken}; csrf_token=${csrfToken}`,
      },
      timeout: 30000
    })

    return res.data
  }

  app.get('/download/j2dl', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url=',
          platforms: ['Spotify', 'YouTube', 'SoundCloud', 'Deezer', 'Apple Music', 'y más']
        })
      }

      const result = await j2dl(url)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
