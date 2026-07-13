module.exports = function (app) {

  const axios = require('axios')

  const headers = {
    'authority': 'music.yt2api.com',
    'accept': 'application/json',
    'content-type': 'application/json',
    'origin': 'https://freemp3music.org',
    'referer': 'https://freemp3music.org/',
    'user-agent': 'Postify/1.0.0'
  }

  const yt2api = {
    async request(url, data) {
      return axios.post(url, data, { headers, timeout: 30000 })
    },

    async search(query) {
      const response = await this.request('https://backlol.yt2api.com/api/search', { term: query })
      const { nextPageToken, results } = response.data
      return {
        nextPageToken,
        results: results.map(({ videoId, title, thumbnail, publishedAt, duration, viewCount, shortViewCount, channelName, channelId }) => ({
          videoId, title, thumbnail, publishedAt, duration, viewCount, shortViewCount, channelName, channelId
        }))
      }
    },

    async extractor(format, videoUrl, quality) {
      const response = await this.request('https://music.yt2api.com/api/json', { ftype: format, url: videoUrl })
      const { extractor, videoId, title, lengthSeconds, tasks } = response.data
      const validTask = tasks.find(task => task[quality.name] === quality.value)
      if (!quality.value || !validTask) throw new Error(`${quality.name} ${quality.value} tidak tersedia`)
      return { extractor, videoId, title, lengthSeconds, hash: validTask.hash }
    },

    async get_task(hash) {
      return this.request('https://music.yt2api.com/api/json', { hash }).then(r => r.data)
    },

    async progress_task(taskId) {
      return this.request('https://music.yt2api.com/api/json/task', { taskId }).then(r => r.data)
    },

    async checkProgress(hash) {
      let taskData = await this.get_task(hash)
      let taskId = taskData.taskId
      const maxAttempts = 60

      for (let i = 0; i < maxAttempts; i++) {
        await new Promise(r => setTimeout(r, 2000))
        const progress = await this.progress_task(taskId)

        if (progress.status === 'finished') return progress

        if (progress.status === 'failed') {
          const newTask = await this.get_task(hash)
          taskId = newTask.taskId
        }
      }

      throw new Error('Timeout: la tarea no termino a tiempo')
    }
  }

  // Busqueda
  app.get('/search/yt2api', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, error: 'Falta parametro ?q=' })

      const result = await yt2api.search(q)
      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // Descarga
  app.get('/download/yt2api', async (req, res) => {
    try {
      const { url, format, qualityName, qualityValue } = req.query

      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const fmt = format || 'mp3'
      const quality = { name: qualityName || 'bitrate', value: qualityValue || '128' }

      const extracted = await yt2api.extractor(fmt, url, quality)
      const result = await yt2api.checkProgress(extracted.hash)

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}
