const { twitterInfo, twitterDescargar } = require('../../lib/x.js')

module.exports = function (app) {

  // GET /download/twitter?url=...
  app.get('/download/twitter', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await twitterInfo(url)

      res.json({
        status: true,
        id: data.id,
        url_tweet: data.urlTweet,
        texto: data.texto,
        idioma: data.idioma,
        fecha: data.fecha,
        es_retweet: data.esRetweet,
        es_respuesta: data.esRespuesta,
        hashtags: data.hashtags,
        menciones: data.menciones,
        autor: {
          username:   data.autor,
          nombre:     data.nombre,
          avatar:     data.avatar,
          verificado: data.autorVerificado,
          seguidores: data.autorSeguidores,
          siguiendo:  data.autorSiguiendo,
          bio:        data.autorBio,
          ubicacion:  data.autorUbicacion,
        },
        stats: {
          likes:    data.likes,
          retweets: data.retweets,
          citas:    data.citas,
          replies:  data.replies,
          vistas:   data.vistas,
        },
        tiene_video:    data.tieneVideo,
        cantidad_videos: data.cantidadVideos,
        videos: data.videos.map(v => ({
          tipo:        v.tipo,
          url:         v.url,
          thumbnail:   v.thumbnail,
          duracion:    v.duracionLegible,
          bitrate:     v.bitrateLegible,
          resolucion:  v.resolucion,
          calidades:   v.calidadesDisponibles,
        }))
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/twitter/video?url=... (solo el video directo)
  app.get('/download/twitter/video', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await twitterDescargar(url)

      if (!data.tieneVideo)
        return res.json({ status: false, error: 'Este tweet no tiene video' })

      res.json({
        status: true,
        id: data.id,
        autor: data.autor,
        texto: data.texto,
        videos: data.videos.map(v => ({
          tipo:       v.tipo,
          bitrate:    v.bitrateLegible,
          duracion:   v.duracionLegible,
          resolucion: v.resolucion,
          thumbnail:  v.thumbnail,
          size:       v.buffer ? `${(v.buffer.length / 1024 / 1024).toFixed(2)} MB` : null,
        }))
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}