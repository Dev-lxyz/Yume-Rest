const syntaxerror = require('syntax-error')
const { format } = require('util')
const { createRequire } = require('module')
const path = require('path')

module.exports = function(app) {

  app.get('/tools/eval', async (req, res) => {
    try {

      const { code, mode = 'ex' } = req.query

      if (!code) {
        return res.status(400).json({
          status: false,
          creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
          message: 'Missing parameter code.'
        })
      }

      const requireModule = createRequire(
        path.join(process.cwd(), 'index.js')
      )

      const source = (mode === 'e'
        ? `return ${code}`
        : code
      )

      const err = syntaxerror(source, 'Execution Function', {
        allowReturnOutsideFunction: true,
        allowAwaitOutsideFunction: true,
        sourceType: 'module'
      })

      if (err) {
        return res.status(400).json({
          status: false,
          creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
          message: String(err)
        })
      }

      const moduleObj = {
        exports: {}
      }

      const exec = new (async () => {}).constructor(
        'print',
        'require',
        'Array',
        'process',
        'module',
        'exports',
        'arguments',
        source
      )

      const logs = []

      const result = await exec(
        (...args) => {
          logs.push(format(...args))
        },
        requireModule,
        Array,
        process,
        moduleObj,
        moduleObj.exports,
        []
      )

      return res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        logs,
        result: format(result)
      })

    } catch (e) {

      return res.status(500).json({
        status: false,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        message: format(e)
      })

    }
  })

}