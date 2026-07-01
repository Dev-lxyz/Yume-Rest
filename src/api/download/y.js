const axios = require('axios')

/* ndbotz */
function tokenizer(nyxz, ndbz) {
  if (eval(atob(nyxz.t[0])) == nyxz.t[1]) {
    for (var c = 0; c < atob(nyxz[0]).split(nyxz.f[5]).length; c++) ndbz += (0 < nyxz.f[4] ? nyxz[1].split("").reverse().join("") : nyxz[1])[atob(nyxz[0]).split(nyxz.f[5])[c] - nyxz.f[3]];
    return 1 == nyxz.f[1] ? ndbz = ndbz.toLowerCase() : 2 == nyxz.f[1] && (ndbz = ndbz.toUpperCase()), 0 < nyxz.f[0].length ? nyxz.f[0] : 0 < nyxz.f[2] ? ndbz.substring(0, nyxz.f[2] + 1) : ndbz
  }
}

const YT_REGEX = /^((?:https?:)?\/\/)?((?:www|m|music)\.)?(?:youtube\.com|youtu\.be)\/(?:watch\?v=)?(?:embed\/)?(?:v\/)?(?:shorts\/)?([a-zA-Z0-9_-]{11})/

const HEADERS = {
  'Accept': '*/*',
  'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'Cache-Control': 'no-cache',
  'Connection': 'keep-alive',
  'Origin': 'https://ytmp3.cc',
  'Pragma': 'no-cache',
  'Referer': 'https://ytmp3.cc/',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'cross-site',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.3',
  'sec-ch-ua': '"Not-A.Brand";v="99", "Chromium";v="124"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Windows"'
}

async function ytdl(url, type = 'mp3') {
  if (!YT_REGEX.test(url)) throw new Error('URL de YouTube inválida')
  if (!['mp3', 'mp4'].includes(type)) throw new Error('Tipo inválido, usa mp3 o mp4')

  const vidId = url.match(YT_REGEX)[3]
  const webb = await axios.get('https://ytmp3.cc/Vluk/', { headers: HEADERS })

  const tokenJson = JSON.parse(
    atob(webb.data?.match(/atob\('(.*?)'\)/)?.[1])
    .match(/var gC = ({[\s\S]*?});/)?.[1]
  )
  const token = btoa(tokenJson[2] + "-" + tokenizer(tokenJson, tokenJson.f[6]))

  const init = await axios.get(
    `https://d.ecoe.cc/api/v1/init?k=${token}&_=${Math.random()}`,
    { headers: HEADERS }
  ).then(x => x.data)

  const convert = await axios.get(
    `${init.convertURL}&v=https://www.youtube.com/watch?v=${vidId}&f=${type}&_=${Math.random()}`,
    { headers: HEADERS }
  ).then(x => x.data)

  if (convert.redirectURL) {
    const res = await axios.get(convert.redirectURL, { headers: HEADERS }).then(x => x.data)
    return { type, title: res.title, link: res.downloadURL }
  } else {
    let res, retry = 0
    do {
      if (retry > 50) throw new Error('Timeout esperando conversión')
      res = await axios.get(convert.progressURL, { headers: HEADERS }).then(x => x.data)
      await new Promise(rv => setTimeout(rv, 1000))
      retry++
    } while (res.progress < 3)

    return { type, title: res.title, link: convert.downloadURL }
  }
}

module.exports = function (app) {

  // GET /download/ytmp3-cc?url=...
  app.get('/mp3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.json({ status: false, error: 'Falta parametro ?url=' })

      const result = await ytdl(url, 'mp3')
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/ytmp4-cc?url=...&quality=mp4
  app.get('/mp4', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.json({ status: false, error: 'Falta parametro ?url=' })

      const result = await ytdl(url, 'mp4')
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}