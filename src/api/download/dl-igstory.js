const axios = require('axios')
function extractUsername(input) {
  if (!input) return null

  if (input.includes('instagram.com')) {
    const cleanUrl = input.split('?')[0]
    const parts = cleanUrl.split('/').filter(Boolean)

    if (input.includes('/stories/')) {
      const index = parts.indexOf('stories')
      return parts[index + 1] || null
    }

    return parts[parts.length - 1] || null
  }

  return input.replace('@', '').trim()
}

async function scrapeIgStory(inputTarget) {
  const username = extractUsername(inputTarget)
  if (!username) throw new Error('Username inválido')

  const { data } = await axios.get(
    `https://igexport.com/api/ig-stories?username=${username}`,
    {
      headers: {
        'accept': 'application/json, text/plain, */*',
        'accept-language': 'id-ID,id;q=0.9',
        'referer': 'https://igexport.com/en/ig-story-download/',
        'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Mobile Safari/537.36',
      },
      timeout: 15000,
    }
  )

  return data
}

function parseStoryData(rawJson) {
  if (!rawJson?.data?.items?.length) {
    return { active: false, message: 'Sin stories activos o cuenta privada' }
  }

  const userData = rawJson.data.additional_data?.user || rawJson.data.items[0].user

  const profile = {
    username: userData.username || null,
    fullName: userData.full_name || null,
    profilePic: userData.profile_pic_url_original || userData.profile_pic_url || null,
  }

  const stories = rawJson.data.items.map(item => {
    const isVideo = item.is_video || item.media_type === 2
    const highResImage = item.image_versions?.items?.[0]?.url_original || item.image_versions?.items?.[0]?.url || null

    return {
      storyId: item.id || null,
      code: item.code || null,
      takenAt: item.taken_at_date || null,
      mediaType: item.media_format || (isVideo ? 'video' : 'image'),
      download: highResImage,
    }
  })

  return {
    active: true,
    user: profile,
    totalStories: rawJson.data.count || stories.length,
    stories,
  }
}

module.exports = function (app) {
  app.get('/download/igstory', async (req, res) => {
    try {
      const { user } = req.query

      if (!user)
        return res.status(400).json({
          status: false,
          message: 'Falta ?user= (username, URL de perfil o URL de story)',
        })

      const raw = await scrapeIgStory(user)
      const result = parseStoryData(raw)

      return res.json({
        status: true,
        ...result,
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
      })
    }
  })

}