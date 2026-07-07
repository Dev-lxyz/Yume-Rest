const axios = require('axios')
const FormData = require('form-data')
const fs = require('fs')
const path = require('path')
const os = require('os')
const crypto = require('crypto')

const API_URL = 'https://webappcreator.amethystlab.org/api/build-apk'
const BASE_URL = 'https://webappcreator.amethystlab.org'

// ─── Helpers ─────────────────────────────────────────────────
function isValidUrl(url) {
  return /^https?:\/\//i.test(url)
}

function buildPackageName(appName) {
  const cleaned = appName.toLowerCase().replace(/[^a-z0-9]/g, '')
  return `com.${cleaned || 'app'}.web2apk`
}

async function downloadIcon(iconUrl) {
  const { data } = await axios.get(iconUrl, {
    responseType: 'arraybuffer',
    timeout: 15000,
  })
  return Buffer.from(data)
}

function saveIconBuffer(buffer) {
  const tempDir = path.join(os.tmpdir(), 'web2apk')
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true })
  const iconPath = path.join(tempDir, `icon_${crypto.randomBytes(8).toString('hex')}.png`)
  fs.writeFileSync(iconPath, buffer)
  return iconPath
}

// ─── Core ─────────────────────────────────────────────────────
async function buildApk({ url, appName, iconBuffer, versionName = '1.0.0', versionCode = 1 }) {
  if (!isValidUrl(url)) throw new Error('URL debe comenzar con http:// o https://')
  if (!appName) throw new Error('El nombre de la app es obligatorio')
  if (!iconBuffer) throw new Error('El icono es obligatorio')

  const packageName = buildPackageName(appName)
  const iconPath = saveIconBuffer(iconBuffer)

  try {
    const form = new FormData()
    form.append('websiteUrl', url)
    form.append('appName', appName)
    form.append('icon', fs.createReadStream(iconPath), { filename: 'icon.png', contentType: 'image/png' })
    form.append('packageName', packageName)
    form.append('versionName', versionName)
    form.append('versionCode', String(versionCode))

    const { data } = await axios.post(API_URL, form, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Origin': BASE_URL,
        'Referer': `${BASE_URL}/`,
        ...form.getHeaders(),
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      timeout: 120000,
    })

    if (!data.success) throw new Error(data.message || 'Error al construir el APK')

    return {
      appName,
      packageName,
      versionName,
      versionCode,
      download: `${BASE_URL}${data.downloadUrl}`,
    }
  } finally {
    if (fs.existsSync(iconPath)) fs.unlinkSync(iconPath)
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /tools/web2apk?url=https://google.com&name=Google App&icon=https://...&version=1.0.0
  app.get('/tools/web2apk', async (req, res) => {
    try {
      const {
        url,
        name,
        icon,
        version = '1.0.0',
        code = '1',
      } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!name)
        return res.status(400).json({ status: false, message: 'Falta ?name= (nombre de la app)' })

      if (!icon)
        return res.status(400).json({ status: false, message: 'Falta ?icon= (URL del icono PNG)' })

      if (!isValidUrl(url))
        return res.status(400).json({ status: false, message: 'URL inválida — debe comenzar con http:// o https://' })

      if (!isValidUrl(icon))
        return res.status(400).json({ status: false, message: 'Icon URL inválida' })

      // Descargar icono
      const iconBuffer = await downloadIcon(icon)

      const result = await buildApk({
        url,
        appName: name,
        iconBuffer,
        versionName: version,
        versionCode: parseInt(code) || 1,
      })

      return res.json({ status: true, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}