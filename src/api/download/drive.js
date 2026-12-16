import axios from 'axios'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

async function getFileDownloadInfo(id) {
  const res = await axios.post(
    `https://drive.google.com/uc?id=${id}&authuser=0&export=download`,
    null,
    {
      headers: {
        'accept-encoding': 'gzip, deflate, br',
        'content-length': 0,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'origin': 'https://drive.google.com',
        'user-agent': UA,
        'x-client-data': 'CKG1yQEIkbbJAQiitskBCMS2yQEIqZ3KAQioo8oBGLeYygE=',
        'x-drive-first-party': 'DriveWebUi',
        'x-json-requested': 'true'
      },
      timeout: 20000
    }
  )

  const json = JSON.parse(res.data.slice(4))

  if (!json.downloadUrl) {
    throw new Error('Se excedió el número de descargas del link')
  }

  return {
    id,
    fileName: json.fileName,
    fileSize: `${(json.sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
    sizeBytes: json.sizeBytes,
    mimetype: json.mimeType || 'application/octet-stream',
    downloadUrl: json.downloadUrl
  }
}

async function listFolderFiles(folderId) {
  const res = await axios.get(
    `https://drive.google.com/embeddedfolderview?id=${folderId}#list`,
    {
      headers: { 'User-Agent': UA },
      timeout: 20000
    }
  )

  const html = String(res.data)
  const files = []
  const regex = /id="entry-([^"]+)"[\s\S]*?<div class="flip-entry-title">([^<]*)<\/div>/g
  let m

  while ((m = regex.exec(html)) !== null) {
    files.push({ id: m[1], name: m[2] })
  }

  return files
}

export default function (app) {

  app.get('/dl/gdrive', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          error: 'Falta parámetro ?url='
        })
      }

      const folderMatch = url.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]+)/)

      if (folderMatch) {
        const folderId = folderMatch[1]
        const files = await listFolderFiles(folderId)

        const resolved = await Promise.all(
          files.map(async (f) => {
            try {
              const info = await getFileDownloadInfo(f.id)
              return {
                id: f.id,
                name: info.fileName,
                size: info.fileSize,
                sizeBytes: info.sizeBytes,
                mimetype: info.mimetype,
                downloadUrl: info.downloadUrl
              }
            } catch (e) {
              return { id: f.id, name: f.name, error: e.message }
            }
          })
        )

        return res.json({
          status: true,
          type: 'folder',
          folderId,
          total: resolved.length,
          files: resolved
        })
      }

      if (!url.match(/drive\.google\.com\/(file\/d\/|open\?id=|uc\?id=)/)) {
        return res.status(400).json({
          status: false,
          error: 'URL inválida de Google Drive'
        })
      }

      const match = url.match(/\/?id=(.+)/i) || url.match(/\/d\/(.*?)\//)
      if (!match) {
        return res.status(400).json({
          status: false,
          error: 'No se encontró ID de descarga'
        })
      }

      const id = match[1]
      const info = await getFileDownloadInfo(id)

      res.json({
        status: true,
        type: 'file',
        result: {
          id: info.id,
          fileName: info.fileName,
          fileSize: info.fileSize,
          sizeBytes: info.sizeBytes,
          mimetype: info.mimetype,
          downloadUrl: info.downloadUrl
        }
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

}