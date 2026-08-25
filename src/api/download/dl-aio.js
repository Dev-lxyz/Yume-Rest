module.exports = function (app) {
  const axios = require('axios')
  const CryptoJS = require('crypto-js')
  const { CookieJar } = require('tough-cookie')
  const { wrapper } = require('axios-cookiejar-support')

  const CONFIG = {
    baseUrl: 'https://allinonedownloader.com',
    solverApi: 'https://api.ikyyxd.my.id/bypass/turnstile-cf-min',
    userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'
  }

  const AES_IV_HEX = 'afc4e290725a3bf0ac4d3ff826c43c10'

  function encryptUrl(url, token) {
    try {
      const key = CryptoJS.enc.Hex.parse(token)
      const iv = CryptoJS.enc.Hex.parse(AES_IV_HEX)
      
      const encrypted = CryptoJS.AES.encrypt(url, key, {
        iv: iv, 
        mode: CryptoJS.mode.CBC, 
        padding: CryptoJS.pad.ZeroPadding 
      })

      return encrypted.toString()
    } catch (err) {
      throw new Error(`[Enkripsi Gagal]: ${err.message}`)
    }
  }

  async function downloadVideo(targetUrl) {
    try {
      const jar = new CookieJar()
      const client = wrapper(axios.create({
        jar,
        withCredentials: true,
        headers: {
          'User-Agent': CONFIG.userAgent,
          'Accept': 'application/json, text/javascript, */*; q=0.01'
        }
      }))

      const solverRes = await axios.get(CONFIG.solverApi, {
        params: { 
          url: `${CONFIG.baseUrl}/in/`, 
          sitekey: '0x4AAAAAACm5JpnQ9wkl8EIR' 
        },
        timeout: 90000
      })

      if (!solverRes.data?.status || !solverRes.data?.result?.token) {
        throw new Error('API Solver gagal mengembalikan token.')
      }

      const ttoken = solverRes.data.result.token

      const pageRes = await client.get(`${CONFIG.baseUrl}/in/`, {
        headers: { 'Referer': CONFIG.baseUrl },
        timeout: 90000
      })

      const sccMatch = pageRes.data.match(/id=["']scc["'][^>]*value=["']([^"']+)["']/i)
      if (!sccMatch || !sccMatch[1]) {
        throw new Error('Input #scc (endpoint dinamis) tidak ditemukan.')
      }
      const endpointPath = sccMatch[1]

      const tokenMatch = pageRes.data.match(/id=["']token["'][^>]*value=["']([^"']+)["']/i)
      if (!tokenMatch || !tokenMatch[1]) {
        throw new Error('Input #token tidak ditemukan.')
      }
      const pageToken = tokenMatch[1]

      const urlHash = encryptUrl(targetUrl, pageToken)
      
      const formData = new URLSearchParams()
      formData.append('url', targetUrl)
      formData.append('token', pageToken)
      formData.append('urlhash', urlHash)
      formData.append('ttoken', ttoken)

      const res = await client.post(
        `${CONFIG.baseUrl}${endpointPath}`, 
        formData.toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'Origin': CONFIG.baseUrl,
            'Referer': `${CONFIG.baseUrl}/in/`,
            'X-Requested-With': 'XMLHttpRequest'
          },
          timeout: 90000
        }
      )

      return res.data

    } catch (err) {
      throw new Error(err.message)
    }
  }

  app.get('/download/aio', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: 'URL tidak ditemukan' })
      }

      const result = await downloadVideo(url)

      return res.json({
        status: true,
        result: result
      })

    } catch (error) {
      return res.json({ status: false, message: error.message })
    }
  })
}
