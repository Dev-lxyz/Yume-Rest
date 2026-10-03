/*
 * APL Mate Downloader
 * Base  : https://aplmate.com
 * Route : GET /download/aplmate
 *
 * Creator: xDonzCode
 * Source : https://whatsapp.com/channel/0029VbDT59vC1Fu4nO1w6t2d
 *          https://whatsapp.com/channel/0029Vb8kHBk7T8beomv2wd0y
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const { execFileSync } = require('node:child_process')
  const fs = require('node:fs')
  const path = require('node:path')

  const crx = 'xDonzCode'
  const BASE = 'https://aplmate.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
  const COOKIE = path.join(process.env.HOME || '/tmp', '.aplmate_cookies.txt')

  // ---------- Curl wrapper + header LENGKAP ----------
  function curl(url, { method = 'POST', form = null, saveCookie = false } = {}) {
    const args = [
      '-k', '-sL', '--compressed',
      '-X', method,
      '-b', COOKIE,
      ...(saveCookie ? ['-c', COOKIE] : []),
      '-H', `User-Agent: ${UA}`,
      '-H', `Origin: ${BASE}`,
      '-H', `Referer: ${BASE}/`,
      '-H', 'X-Requested-With: XMLHttpRequest',
      '-H', 'Accept: */*',
      '-H', 'Accept-Language: en-US,en;q=0.9',
      '-H', 'Sec-Fetch-Dest: empty',
      '-H', 'Sec-Fetch-Mode: cors',
      '-H', 'Sec-Fetch-Site: same-origin',
      '-H', `sec-ch-ua: "Chromium";v="120", "Not:A-Brand";v="99"`,
      '-H', 'sec-ch-ua-mobile: ?1',
      '-H', 'sec-ch-ua-platform: "Android"'
    ]

    if (form) {
      args.push('-H', 'Content-Type: application/x-www-form-urlencoded; charset=UTF-8')
      const body = Object.entries(form)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&')
      args.push('-d', body)
    }

    args.push(url)
    return execFileSync('curl', args, { maxBuffer: 20 * 1024 * 1024 }).toString('utf8')
  }

  // Inisialisasi cookie (ambil homepage)
  function initCookie() {
    if (!fs.existsSync(COOKIE)) {
      execFileSync('curl', [
        '-k', '-s', '-c', COOKIE, '-o', '/dev/null',
        '-H', `User-Agent: ${UA}`,
        BASE + '/'
      ])
    }
  }

  // ---------- Helper ----------
  function decodeEntities(s) {
    return (s || '')
      .replace(/&quot;/g, '"').replace(/&#039;/g, "'")
      .replace(/&#8217;/g, "'").replace(/&#8211;/g, '–')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
      .trim()
  }

  // ---------- Ambil token dari /action/userverify ----------
  function getToken(urlValue, lang = 'en') {
    const raw = curl(`${BASE}/action/userverify`, {
      form: { url: urlValue, lang },
      saveCookie: true
    })
    try {
      const json = JSON.parse(raw)
      if (json.success && json.token) return json.token
    } catch {}
    return ''
  }

  // ---------- Parse search result ----------
  function parseSearch(html) {
    const out = []
    const blocks = html.split('<div class="mb-3 grid-container">').slice(1)

    for (const b of blocks) {
      const num = (b.match(/<span[^>]*>(\d+):<\/span>/) || [])[1]
      const info = b.match(/<div class="grid-text"><span[^>]*>([^<]+)<\/span><br>([^<]+)<\/div>/)
      const data = (b.match(/name="data" value="([^"]+)"/) || [])[1]
      const base = (b.match(/name="base" value="([^"]+)"/) || [])[1]
      const token = (b.match(/name="token" value="([^"]+)"/) || [])[1]

      let decoded = null
      if (data) {
        try {
          decoded = JSON.parse(Buffer.from(data, 'base64').toString('utf8'))
        } catch {}
      }

      if (info && data) {
        out.push({
          no: num ? parseInt(num) : null,
          title: decodeEntities(info[1].trim()),
          artist: decodeEntities(info[2].trim()),
          album: decoded?.album || null,
          cover: decoded?.cover || null,
          duration: decoded?.duration || null,
          apple_url: decoded?.surl || base || null,
          apple_id: decoded?.id || null,
          data,
          base,
          token
        })
      }
    }
    return out
  }

  // ---------- Parse link download ----------
  function parseDownloads(html) {
    const out = []
    const regex = /<a[^>]+href="([^"]*cdndl\.aplmate\.com[^"]*)"[^>]*>[\s\S]*?<span><span>([^<]+)<\/span><\/span>/g
    let m
    while ((m = regex.exec(html)) !== null) {
      const label = decodeEntities(m[2]).trim()
      const url = m[1].replace(/\\\//g, '/')
      if (!out.find(x => x.label === label)) out.push({ label, url })
    }
    return out
  }

  // ---------- COMMAND: DOWNLOAD ----------
  function cmdDownload(appleUrl) {
    initCookie()

    // 1. Token fresh
    const token = getToken(appleUrl, 'en')

    // 2. Search by URL (dapat data/base/token FRESH)
    const rawSearch = curl(`${BASE}/action`, {
      form: { url: appleUrl, lang: 'en', 'cf-turnstile-response': token },
      saveCookie: true
    })

    let searchJson
    try { searchJson = JSON.parse(rawSearch) } catch { throw new Error('Search bukan JSON') }
    if (searchJson.error) throw new Error('Search: ' + searchJson.message)

    const list = parseSearch(searchJson.html || '')
    const appleId = (appleUrl.match(/song\/(\d+)/) || [])[1]
    const match = list.find(x => x.apple_id === appleId) || list[0]
    if (!match) throw new Error('Lagu tidak ditemukan di search result')

    // 3. Track pakai data/base/token FRESH
    const rawTrack = curl(`${BASE}/action/track`, {
      form: {
        lang: 'en',
        data: match.data,
        base: match.base,
        token: match.token
      },
      saveCookie: true
    })

    let trackJson
    try { trackJson = JSON.parse(rawTrack) } catch { throw new Error('Track bukan JSON') }
    if (trackJson.error) throw new Error('Track: ' + trackJson.message)

    const downloads = parseDownloads(trackJson.data || '')

    return {
      creator: crx,
      source: appleUrl,
      type: 'download',
      scraped_at: new Date().toISOString(),
      title: match.title,
      artist: match.artist,
      album: match.album,
      cover: match.cover,
      duration: match.duration,
      apple_id: match.apple_id,
      total_downloads: downloads.length,
      downloads
    }
  }

  // ============================
  //  GET /download/aplmate
  // ============================
  app.get('/download/aplmate', async (req, res) => {
    try {
      const { url, q } = req.query
      const appleUrl = url || q

      if (!appleUrl) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }
/*
      if (!/music\.apple\.com|song\/\d+/.test(appleUrl)) {
        return res.json({
          status: false,
          message: '❀ URL de Apple Music inválida'
        })
      }
*/
      const started = Date.now()
      const result = cmdDownload(appleUrl)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}