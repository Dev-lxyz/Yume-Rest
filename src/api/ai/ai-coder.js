module.exports = function (app) {

  const archiver = require('archiver')

  const MODELS = ['zai-org/GLM-5', 'meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8']
  const BASE_URL = 'https://llamacoder.together.ai/api'
  const TIMEOUT_MS = 90_000

  const fetchWithTimeout = (url, opts = {}) => {
    const controller = new AbortController()
    const tid = setTimeout(() => controller.abort(), TIMEOUT_MS)
    return fetch(url, { ...opts, signal: controller.signal }).finally(() => clearTimeout(tid))
  }

  async function generateCode(prompt) {
    let chatId = null
    let lastMessageId = null
    let usedModel = null

    for (const model of MODELS) {
      try {
        const res = await fetchWithTimeout(`${BASE_URL}/create-chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, model, quality: 'low' })
        })

        if (!res.ok) continue
        const data = await res.json()

        if (data?.chatId) {
          chatId = data.chatId
          lastMessageId = data.lastMessageId
          usedModel = model
          break
        }
      } catch {
        continue
      }
    }

    if (!chatId) throw new Error('Gagal membuat session. Coba lagi nanti.')

    const streamRes = await fetchWithTimeout(`${BASE_URL}/get-next-completion-stream-promise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: lastMessageId, model: usedModel })
    })

    if (!streamRes.ok) throw new Error(`Stream error: ${streamRes.status}`)

    let fullOutput = ''
    let buffer = ''

    const reader = streamRes.body.getReader()
    const decoder = new TextDecoder()

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop()

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        try {
          const j = JSON.parse(trimmed)
          const content = j?.choices?.[0]?.delta?.content
          if (content) fullOutput += content
        } catch {}
      }
    }

    if (buffer.trim()) {
      try {
        const j = JSON.parse(buffer.trim())
        const content = j?.choices?.[0]?.delta?.content
        if (content) fullOutput += content
      } catch {}
    }

    if (!fullOutput) throw new Error('Model tidak menghasilkan output apapun.')

    const files = []
    const regex = /```(?:tsx?|jsx?|css|scss|json|html?|md|env|toml|yaml|yml)\{path=([^}]+)\}\n([\s\S]*?)```/g
    let match
    while ((match = regex.exec(fullOutput)) !== null) {
      const filePath = match[1].replace(/^\//, '')
      const content = match[2]
      if (filePath && content) files.push({ path: filePath, content })
    }

    if (files.length === 0) throw new Error('Tidak ada file yang dihasilkan. Coba prompt yang lebih spesifik.')

    return { files, model: usedModel }
  }

  function buildZipBuffer(files) {
    return new Promise((resolve, reject) => {
      const archive = archiver('zip', { zlib: { level: 9 } })
      const chunks = []

      archive.on('data', chunk => chunks.push(chunk))
      archive.on('end', () => resolve(Buffer.concat(chunks)))
      archive.on('error', reject)

      for (const file of files) {
        archive.append(file.content, { name: file.path })
      }

      archive.finalize()
    })
  }

  app.get('/ai/aicoder', async (req, res) => {
    try {
      const { prompt } = req.query

      if (!prompt) {
        return res.json({
          status: false,
          error: "Falta parametro ?prompt="
        })
      }

      const { files, model } = await generateCode(prompt)
      const zipBuffer = await buildZipBuffer(files)

      const slug = prompt.replace(/\s+/g, '-').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30)
      const zipName = `aicoder-${slug || 'output'}.zip`

      res.set({
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${zipName}"`,
        'X-Model-Used': model,
        'X-File-Count': files.length,
        'X-Files': files.map(f => f.path).join(',')
      })

      res.send(zipBuffer)

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
