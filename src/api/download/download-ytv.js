module.exports = function (app) {

  const crypto = require('crypto')
  const axios = require('axios')

  class yt1s {
    constructor() {
      this.key = 'a8d4e2456d59b90c8402fc4f060982aa'
      this.auth = 'Ig9CxOQPYu3RB7GC21sOcgRPy4uyxFKTx54bFDu07G3eAMkrdVqXY9bBatu4WqTpkADrQ'
      this.b = 'https://fast.dlsrv.online/'
      this.h = {
        referer: 'https://v1.yt1s.biz/download/',
        'user-agent': 'Mozilla/5.0 (Android 15; Mobile; SM-F958; rv:130.0) Gecko/130.0 Firefox/130.0'
      }
    }

    minePoW(str1, str2, initialNonce = 0) {
      let nonce = initialNonce
      while (nonce < 1000000) {
        const powhash = crypto.createHash('sha256').update(`${str1}:${str2}:${nonce}`).digest('hex')
        if (powhash.startsWith('0000')) {
          return { nonce: String(nonce), powhash }
        }
        nonce++
      }
      throw new Error('PoW failed: nonce too high')
    }

    async getSes() {
      const res = await axios.get(this.b, {
        withCredentials: false,
        headers: this.h
      })
      return res.headers['x-session-token']
    }

    async download(opt = {}) {
      const { id = '', type = 'audio', quality = '128' } = opt
      try {
        if (!id) return { status: false, msg: "Please input id video YouTube" }

        const session = await this.getSes()
        const now = Date.now().toString()
        const ssign = crypto.createHmac('sha256', this.key).update(`${session}:/${type}:${now}`).digest('hex')
        const { nonce, powhash } = this.minePoW(session, `/${type}`)
        const payload = { videoId: id, quality }

        const hr = {
          accept: 'application/json, text/plain, */*',
          'content-type': 'application/json',
          'x-api-auth': this.auth,
          'x-session-token': session,
          'x-signature': ssign,
          'x-signature-timestamp': now,
          nonce: nonce,
          powhash: powhash,
          ...this.h
        }

        const { data } = await axios.post(`${this.b}gateway/${type}`, payload, {
          headers: hr,
          timeout: 30000
        })

        return { status: true, ...data }

      } catch (e) {
        return { status: false, error: e.response?.data || e.message }
      }
    }
  }

  const yt = new yt1s()

  // extrae el id de un link de YouTube si mandan url en vez del id
  function extractId(input) {
    const m = String(input || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/)
    if (m) return m[1]
    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input
    return null
  }

  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url, id, type, quality } = req.query

      const videoId = id || extractId(url)

      if (!videoId) {
        return res.json({
          status: false,
          error: "Falta parametro ?url= o ?id= (id de video de YouTube valido)"
        })
      }

      const t = (type || 'audio').toLowerCase()

      if (!['audio', 'video'].includes(t)) {
        return res.json({
          status: false,
          error: "Parametro ?type= invalido, usa 'audio' o 'video'"
        })
      }

      const audioQualities = ['64', '96', '128', '256', '320']
      const videoQualities = ['144', '240', '360', '480', '720', '1080']
      const allowed = t === 'audio' ? audioQualities : videoQualities
      const q = quality || (t === 'audio' ? '128' : '360')

      if (!allowed.includes(String(q))) {
        return res.json({
          status: false,
          error: `Quality invalida para ${t}. Usa una de: ${allowed.join(', ')}`
        })
      }

      const result = await yt.download({ id: videoId, type: t, quality: q })

      res.json(result)

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

  // calidades disponibles
  app.get('/download/yt1s/qualities', (req, res) => {
    res.json({
      status: true,
      data: {
        audio: ['64', '96', '128', '256', '320'],
        video: ['144', '240', '360', '480', '720', '1080']
      }
    })
  })

}
