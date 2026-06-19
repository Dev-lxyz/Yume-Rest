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
      return axios.post(url, data, { headers })
    },

    async search(query) {
      const response = await this.request('https://backlol.yt2api.com/api/search', { term: query })

      const { nextPageToken, results } = response.data
      const toResult = results.map(({ videoId, title, thumbnail, publishedAt, duration, viewCount, shortViewCount, channelName, channelId }) => ({
        videoId, title, thumbnail, publishedAt, duration, viewCount, shortViewCount, channelName, channelId
      }))

      return { nextPageToken, results: toResult }
    },

    async extractor(format, videoUrl, quality) {
      const response = await this.request('https://music.yt2api.com/api/json', { ftype: format, url: videoUrl })

      const { extractor, videoId, title, lengthSeconds, tasks } = response.data
      const validTask = tasks.find(task => task[quality.name] === quality.value)

      if (!quality.value || !validTask) {
        throw new Error(`${quality.name} ${quality.value} no disponible`)
      }

      return { extractor, videoId, title, lengthSeconds, hash: validTask.hash }
    },

    async get_task(hash) {
      return this.request('https://music.yt2api.com/api/json', { hash }).then(response => response.data)
    },

    async progress_task(taskId) {
      return this.request('https://music.yt2api.com/api/json/task', { taskId }).then(response => response.data)
    },

    async checkProgress(hash) {
      let taskData = await this.get_task(hash)
      let taskId = taskData.taskId

      const maxAttempts = 60 // 60 * 2s = 120s tope, evita loop infinito
      let attempts = 0

      while (attempts < maxAttempts) {
        attempts++

        const progressData = await this.progress_task(taskId)

        if (progressData.status === 'finished') {
          return progressData
        }

        if (progressData.status === 'failed') {
          // un solo reintento de task, igual que el original
          const newTaskData = await this.get_task(hash)
          taskId = newTaskData.taskId
        }

        await new Promise(resolve => setTimeout(resolve, 2000))
      }

      throw new Error('Timeout: la conversion no termino a tiempo')
    }
  }

  app.get('/search/yt2api', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) {
        return res.json({
          status: false,
          error: "Falta parametro ?q="
        })
      }

      const result = await yt2api.search(q)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

  app.get('/download/yt', async (req, res) => {
    try {
      const { url, format, qualityName, qualityValue } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      const fmt = format || 'mp3'
      const quality = {
        name: qualityName || 'bitrate',
        value: qualityValue || '128'
      }

      const extracted = await yt2api.extractor(fmt, url, quality)
      const result = await yt2api.checkProgress(extracted.hash)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
