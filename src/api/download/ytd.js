const axios = require("axios")

module.exports = function(app) {


  async function ytMp3(url) {

    try {

      const info = await axios.get(
        "https://ycdn.savetube.su/info?url=" + encodeURIComponent(url)
      )


      if (!info.data?.status)
        throw Error("No se pudo obtener información")


      const data = info.data.data


      const {
        key,
        title,
        thumbnail,
        id,
        duration
      } = data



      let description = null
      let published = null


      try {

        const yt = await axios.get(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=AIzaSyBn0jhzuq0C48igfxbIzhKEjMKYQwvK3_o`
        )


        const snippet =
        yt.data.items?.[0]?.snippet


        if (snippet) {

          description =
          snippet.description

          published =
          snippet.publishedAt

        }


      } catch {}



      const download = await axios.get(
        "https://ycdn.savetube.su/download/audio/128/" + key
      )


      return {

        status:true,

        creator:"★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",


        data:{

          title,

          thumbnail,

          duration:formatSecond(duration),

          description,

          published,

          mp3:
          download.data?.data?.downloadUrl || null

        }

      }



    } catch(e) {


      return {

        status:false,

        error:e.message

      }


    }

  }





  function formatSecond(seconds){

    let min =
    Math.floor(seconds / 60)

    let sec =
    seconds % 60


    return (
      String(min).padStart(2,"0")
      +
      ":"
      +
      String(sec).padStart(2,"0")
    )

  }





  app.get("/download/yt", async(req,res)=>{


    try {


      const url =
      req.query.url



      if(!url){

        return res.json({

          status:false,

          error:"Falta parametro url"

        })

      }



      const result =
      await ytMp3(url)



      res.json(result)



    } catch(e){


      res.json({

        status:false,

        error:e.message

      })


    }


  })



}