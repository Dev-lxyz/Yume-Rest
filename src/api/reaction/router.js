
import axios from 'axios'

function makeHandler(category) {
  return async (req, res) => {
    try {
      const { data } = await axios.get(
        `https://raw.githubusercontent.com/Dev-lxyz/alya/main/sfw/${category}.json`
      )

      if (!Array.isArray(data) || data.length === 0) {
        return res.status(500).json({
          status: false,
          error: 'JSON vacío o inválido'
        })
      }

      const pick = data[Math.floor(Math.random() * data.length)]
      const name = pick.split('/').pop()

      res.json({
        status: true,
        data: {
          name,
          dl: pick
        }
      })

    } catch (err) {
      res.status(500).json({
        status: false,
        error: 'Error al obtener reacción',
        detail: err.message
      })
    }
  }
}

export default function (app) {

  app.get('/reaction/angry', makeHandler('angry'))
  app.get('/reaction/bath', makeHandler('bath'))
  app.get('/reaction/bite', makeHandler('bite'))
  app.get('/reaction/bleh', makeHandler('bleh'))
  app.get('/reaction/blowkiss', makeHandler('blowkiss'))
  app.get('/reaction/blush', makeHandler('blush'))
  app.get('/reaction/bonk', makeHandler('bonk'))
  app.get('/reaction/bored', makeHandler('bored'))
  app.get('/reaction/bully', makeHandler('bully'))
  app.get('/reaction/call', makeHandler('call'))
  app.get('/reaction/clap', makeHandler('clap'))
  app.get('/reaction/coffee', makeHandler('coffee'))
  app.get('/reaction/cold', makeHandler('cold'))
  app.get('/reaction/comfort', makeHandler('comfort'))
  app.get('/reaction/cringe', makeHandler('cringe'))
  app.get('/reaction/cry', makeHandler('cry'))
  app.get('/reaction/cuddle', makeHandler('cuddle'))
  app.get('/reaction/curious', makeHandler('curious'))
  app.get('/reaction/dance', makeHandler('dance'))
  app.get('/reaction/dramatic', makeHandler('dramatic'))
  app.get('/reaction/draw', makeHandler('draw'))
  app.get('/reaction/drunk', makeHandler('drunk'))
  app.get('/reaction/eat', makeHandler('eat'))
  app.get('/reaction/gaming', makeHandler('gaming'))
  app.get('/reaction/handhold', makeHandler('handhold'))
  app.get('/reaction/happy', makeHandler('happy'))
  app.get('/reaction/heat', makeHandler('heat'))
  app.get('/reaction/highfive', makeHandler('highfive'))
  app.get('/reaction/hug', makeHandler('hug'))
  app.get('/reaction/impregnate', makeHandler('impregnate'))
  app.get('/reaction/jump', makeHandler('jump'))
  app.get('/reaction/kill', makeHandler('kill'))
  app.get('/reaction/kiss', makeHandler('kiss'))
  app.get('/reaction/kisscheek', makeHandler('kisscheek'))
  app.get('/reaction/laugh', makeHandler('laugh'))
  app.get('/reaction/lick', makeHandler('lick'))
  app.get('/reaction/love', makeHandler('love'))
  app.get('/reaction/nope', makeHandler('nope'))
  app.get('/reaction/pat', makeHandler('pat'))
  app.get('/reaction/peek', makeHandler('peek'))
  app.get('/reaction/pout', makeHandler('pout'))
  app.get('/reaction/punch', makeHandler('punch'))
  app.get('/reaction/push', makeHandler('push'))
  app.get('/reaction/run', makeHandler('run'))
  app.get('/reaction/sad', makeHandler('sad'))
  app.get('/reaction/scared', makeHandler('scared'))
  app.get('/reaction/scream', makeHandler('scream'))
  app.get('/reaction/seduce', makeHandler('seduce'))
  app.get('/reaction/shy', makeHandler('shy'))
  app.get('/reaction/sing', makeHandler('sing'))
  app.get('/reaction/slap', makeHandler('slap'))
  app.get('/reaction/sleep', makeHandler('sleep'))
  app.get('/reaction/smile', makeHandler('smile'))
  app.get('/reaction/smoke', makeHandler('smoke'))
  app.get('/reaction/smug', makeHandler('smug'))
  app.get('/reaction/sniff', makeHandler('sniff'))
  app.get('/reaction/snuggle', makeHandler('snuggle'))
  app.get('/reaction/spit', makeHandler('spit'))
  app.get('/reaction/stare', makeHandler('stare'))
  app.get('/reaction/step', makeHandler('step'))
  app.get('/reaction/think', makeHandler('think'))
  app.get('/reaction/thinkhard', makeHandler('thinkhard'))
  app.get('/reaction/tickle', makeHandler('tickle'))
  app.get('/reaction/trip', makeHandler('trip'))
  app.get('/reaction/walk', makeHandler('walk'))
  app.get('/reaction/wave', makeHandler('wave'))
  app.get('/reaction/wink', makeHandler('wink'))

}
