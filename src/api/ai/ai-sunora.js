const axios = require('axios')
const crypto = require('crypto')

const HOST = 'https://api.sunora.mavtao.com'
const sleep = ms => new Promise(r => setTimeout(r, ms))

// ─── Auth ─────────────────────────────────────────────────────
async function getAuth(deviceId) {
  const { data } = await axios.post(`${HOST}/api/auth/login`, {
    device_id: deviceId,
  }, { timeout: 15000 })

  const token = data?.data?.token
  if (!token) throw new Error('No se pudo obtener el token de login')
  return token
}

// ─── Claim reward ─────────────────────────────────────────────
async function claimReward(token) {
  try {
    await axios.get(`${HOST}/api/users/rating_reward`, {
      headers: { 'X-Auth': token },
      timeout: 10000,
    })
  } catch {}
}

// ─── Core ─────────────────────────────────────────────────────
async function generateMusic({ title = '', prompt, tags = '', continueAt = null, continueClipId = '', mv = '' }) {
  if (!prompt) throw new Error('El parámetro prompt es obligatorio')

  const deviceId = crypto.randomBytes(8).toString('hex')
  const token = await getAuth(deviceId)

  await claimReward(token)

  const headers = { 'X-Auth': token, 'Content-Type': 'application/json' }

  const { data: genData } = await axios.post(
    `${HOST}/api/music/custom_generate`,
    { title, prompt, tags, continue_at: continueAt, continue_clip_id: continueClipId, mv },
    { headers, timeout: 30000 }
  )

  const items = genData?.data || []
  if (!items.length) throw new Error('No se recibieron IDs de tracks del servidor')

  const musicIds = items.map(i => i.id)

  // Polling
  let attempt = 0
  while (attempt < 60) {
    attempt++
    await sleep(5000)

    const { data: pollData } = await axios.get(`${HOST}/api/music/music_page`, {
      params: { page: 1, pagesize: 20 },
      headers,
      timeout: 15000,
    })

    let list = pollData?.data?.data || pollData?.data?.list || pollData?.data?.items || pollData?.data?.records || pollData?.data || []
    if (!Array.isArray(list)) list = []

    const targetItems = list.filter(item => musicIds.includes(item.id))
    if (!targetItems.length) continue

    const resultado = {}
    let allDone = true

    for (let i = 0; i < targetItems.length; i++) {
      const item = targetItems[i]
      const status = (item.status || '').toLowerCase()

      if (['failed', 'error'].includes(status))
        throw new Error(`Generación fallida para el track: ${item.title || item.id}`)

      if (!['completed', 'complete', 'success'].includes(status)) {
        allDone = false
        break
      }

      resultado[`music_${i + 1}`] = {
        title: item.title || null,
        image: item.image_url || item.image_large_url || null,
        audio: item.audio_url || null,
        video: item.video_url || null,
        model: item.model_name || item.generator || null,
      }
    }

    if (allDone && targetItems.length === musicIds.length) return resultado
  }

  throw new Error('Timeout — la generación tardó demasiado')
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /ai/sunora?prompt=epic battle music&title=Battle&tags=orchestral
  app.get('/ai/sunora', async (req, res) => {
    try {
      const {
        prompt,
        title = '',
        tags = '',
        mv = '',
      } = req.query

      if (!prompt)
        return res.status(400).json({
          status: false,
          message: 'Falta ?prompt=',
        })

      const result = await generateMusic({ prompt, title, tags, mv })

      return res.json({
        status: true,
        prompt,
        title: title || null,
        tags: tags || null,
        total: Object.keys(result).length,
        result,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}