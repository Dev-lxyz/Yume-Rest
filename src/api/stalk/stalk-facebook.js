const puppeteer = require('puppeteer-core')
const axios = require('axios')

// ─── Buscar ejecutable de Chrome en Linux/Windows ─────────────
function getChromePath() {
  const paths = [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ]
  const fs = require('fs')
  return paths.find(p => fs.existsSync(p)) || null
}

// ─── Core ─────────────────────────────────────────────────────
async function fbStalk(username) {
  const executablePath = getChromePath()
  if (!executablePath) throw new Error('No se encontró Chrome/Chromium instalado')

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-web-security',
      '--window-size=1280,800',
    ],
  })

  try {
    const page = await browser.newPage()

    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    )

    await page.setExtraHTTPHeaders({
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    })

    await page.goto(`https://www.facebook.com/${username}`, {
      waitUntil: 'networkidle2',
      timeout: 60000,
    })

    // Intentar cerrar login popup si aparece
    try {
      await page.click('[aria-label="Cerrar"]', { timeout: 3000 })
    } catch {}
    try {
      await page.click('[data-testid="cookie-policy-manage-dialog-accept-button"]', { timeout: 3000 })
    } catch {}

    const result = await page.evaluate(() => {
      const meta = prop =>
        document.querySelector(`meta[property="${prop}"]`)?.content ||
        document.querySelector(`meta[name="${prop}"]`)?.content ||
        null

      // Intentar extraer más info del HTML
      const scripts = [...document.querySelectorAll('script[type="application/json"]')]
      let followers = null
      let likes = null
      let category = null
      let verified = false

      for (const s of scripts) {
        try {
          const txt = s.textContent
          if (txt.includes('follower_count')) {
            const m = txt.match(/"follower_count"\s*:\s*(\d+)/)
            if (m) followers = parseInt(m[1])
          }
          if (txt.includes('fan_count')) {
            const m = txt.match(/"fan_count"\s*:\s*(\d+)/)
            if (m) likes = parseInt(m[1])
          }
          if (txt.includes('page_categories')) {
            const m = txt.match(/"name"\s*:\s*"([^"]+)"/)
            if (m) category = m[1]
          }
          if (txt.includes('"is_verified":true')) verified = true
        } catch {}
      }

      return {
        name: meta('og:title'),
        description: meta('og:description'),
        image: meta('og:image'),
        url: meta('og:url'),
        title: document.title,
        followers,
        likes,
        category,
        verified,
      }
    })

    return { status: true, result }

  } finally {
    await browser.close()
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /stalk/facebook?user=rozhak.official
  app.get('/stalk/facebook', async (req, res) => {
    try {
      const { user } = req.query

      if (!user)
        return res.status(400).json({
          status: false,
          message: 'Falta ?user= (username o ID de Facebook)',
        })

      const result = await fbStalk(user)

      if (!result.status)
        return res.status(500).json(result)

      return res.json({
        status: true,
        user,
        ...result.result,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}