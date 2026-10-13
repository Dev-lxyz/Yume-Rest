const { twitterInfo } = require('../../lib/x.js')

module.exports = function (app) {

  app.get('/download/twitter', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta parametro ?url=' })

      const data = await twitterInfo(url)

      res.json({
        status: true,
        id:          data.id,
        url_tweet:   data.urlTweet,
        texto:       data.texto,
        idioma:      data.idioma,
        fecha:       data.fecha,
        es_retweet:  data.esRetweet,
        es_respuesta: data.esRespuesta,
        hashtags:    data.hashtags    || [],
        menciones:   data.menciones   || [],
        urls:        data.urlsEnlazadas || [],
        autor: {
          username:   data.autor          || null,
          nombre:     data.nombre         || null,
          avatar:     data.avatar         || null,
          verificado: data.autorVerificado || false,
          seguidores: data.autorSeguidores || null,
          siguiendo:  data.autorSiguiendo  || null,
          bio:        data.autorBio        || null,
          ubicacion:  data.autorUbicacion  || null,
        },
        stats: {
          likes:    data.likes,
          retweets: data.retweets,
          citas:    data.citas,
          replies:  data.replies,
          vistas:   data.vistas,
        },
        tiene_video:     data.tieneVideo,
        cantidad_videos: data.cantidadVideos,
        videos: (data.videos || []).map(v => ({
          tipo:      v.tipo,
          url:       v.url,
          thumbnail: v.thumbnail,
          duracion:  v.duracionLegible,
          bitrate:   v.bitrateLegible,
          resolucion: v.resolucion,
          calidades: (v.calidadesDisponibles || []).map(c => ({
            bitrate:         c.bitrate,
            bitrate_legible: c.bitrateLegible,
            url:             c.url
          }))
        }))
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}