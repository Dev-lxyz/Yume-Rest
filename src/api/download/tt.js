/***
 *** ᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁
 *** - Dev: FongsiDev
 *** - Contact: t.me/dashmodz
 *** - Gmail: fongsiapi@gmail.com & fgsidev@neko2.net
 *** - Group: chat.whatsapp.com/Ke94ex9fNLjE2h8QzhvEiy
 *** - Telegram Group: t.me/fongsidev
 *** - Github: github.com/Fgsi-APIs/RestAPIs/issues/new
 *** - Website: fgsi.dpdns.org
 *** ᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁
 ***/

// Scraper By Fgsi

const axios = require('axios')
const crypto = require('crypto')

class SaveTubeClient {
  constructor() {
    this.ENCRYPTION_KEY_STRING = 'C5D58EF67A7584E4A29F6C35BBC4EB12'
    this._cdnPromise = null
  }

  // ─── cachea el cdn por 60s para no pedirlo 2 veces en el mismo hit ───
  async getRandomCdn() {
    if (this._cdnPromise && Date.now() < this._cdnExp) return this._cdnPromise
    this._cdnExp = Date.now() + 60 * 1000
    this._cdnPromise = axios.get('https://media.savetube.me/api/random-cdn')
      .then(r => r.data.cdn)
    return this._cdnPromise
  }

  hexToUint8Array(hexString) {
    const matched = hexString.match(/[\dA-F]{2}/gi)
    if (!matched) throw new Error('Invalid format')
    return new Uint8Array(matched.map((h) => parseInt(h, 16)))
  }

  async getDecryptionKey() {
    const keyData = this.hexToUint8Array(this.ENCRYPTION_KEY_STRING)
    return await crypto.webcrypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'AES-CBC' },
      false,
      ['decrypt'],
    )
  }

  base64ToArrayBuffer(base64) {
    const buf = Buffer.from(base64.replace(/\s/g, ''), 'base64')
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  }

  async decryptApiResponse(encryptedData) {
    const dataBuffer = this.base64ToArrayBuffer(encryptedData)
    if (dataBuffer.byteLength < 16) {
      throw new Error('Invalid format: insufficient length')
    }

    const iv = dataBuffer.slice(0, 16)
    const ciphertext = dataBuffer.slice(16)
    const key = await this.getDecryptionKey()

    const decrypted = await crypto.webcrypto.subtle.decrypt(
      { name: 'AES-CBC', iv: new Uint8Array(iv) },
      key,
      ciphertext,
    )

    const text = new TextDecoder().decode(new Uint8Array(decrypted))
    return JSON.parse(text)
  }

  async getVideoInfo(url) {
    const cdnHost = await this.getRandomCdn()
    const res = await axios.post(`https://${cdnHost}/v2/info`, { url })
    return this.decryptApiResponse(res.data.data)
  }

  async getDownload(key, downloadType = 'video', quality = 360) {
    const cdnHost = await this.getRandomCdn()
    const res = await axios.post(`https://${cdnHost}/download`, {
      downloadType,
      quality,
      key,
    })
    return res.data.data
  }
}

module.exports = function (app) {
  const api = new SaveTubeClient()

  // GET /download/savetube?url=...&type=video|audio&quality=360
  app.get('/download/savetube/v2', async (req, res) => {
    try {
      const { url, type = 'video', quality = 360 } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      // ─── pega directo: info + download en paralelo apenas se tiene el key ───
      const info = await api.getVideoInfo(url)
      if (!info || info.error || !info.key) {
        return res.json({ status: false, message: 'No se pudo obtener info del video', detail: info?.error?.message })
      }

      const download = await api.getDownload(info.key, type, parseInt(quality, 10) || 360)
      if (!download || download.error) {
        return res.json({ status: false, message: 'No se pudo obtener el link de descarga', detail: download?.error?.message })
      }

      res.json({
        status: true,
        data: {
          title: info.title,
          duration: info.duration,
          thumbnail: info.thumbnail,
          type,
          quality,
          download
        }
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
