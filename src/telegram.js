// src/telegram.js
import axios from 'axios'

const TG_TOKEN = process.env.TG_TOKEN || '8215874999:AAGE83FQCc9b2A7MyAX2DHlK_VjnOoD322A'
const TG_CHAT_ID = process.env.TG_CHAT_ID || '7569323322'
const ENABLED = Boolean(TG_TOKEN && TG_CHAT_ID)

// Colores ANSI -> el bot de Telegram no interpreta HTML por defecto,
// así que enviamos en HTML con <code> para que se vea "tipo consola".
// Si quieres colores REALES tipo terminal, usa parse_mode HTML + emojis
// o un bot que renderice ANSI (ej. un cliente con soporte).
const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const METHOD_EMOJI = {
  GET: '🟦',
  POST: '🟩',
  PUT: '🟨',
  DELETE: '🟥',
  PATCH: '🟧'
}

const STATUS_EMOJI = (s) => {
  if (s >= 500) return '🔴'
  if (s >= 400) return '🟡'
  if (s >= 300) return '🔵'
  if (s >= 200) return '🟢'
  return '⚪'
}

let queue = Promise.resolve()
let sent = 0
const MAX_PER_MIN = 18 // límite suave para no spamear flood

const recent = []

function canSend() {
  const now = Date.now()
  while (recent.length && now - recent[0] > 60_000) recent.shift()
  if (recent.length >= MAX_PER_MIN) return false
  recent.push(now)
  return true
}

export function isTelegramEnabled() {
  return ENABLED
}

export function telegramStats() {
  return { enabled: ENABLED, sent }
}

/**
 * Envía una request al chat de Telegram.
 * @param {object} p
 * @param {string} p.method
 * @param {string} p.path       ruta (ej /download/yta)
 * @param {string} p.url        url completa (ej https://host/download/yta?k=x)
 * @param {string} p.ip
 * @param {number} p.status
 * @param {number} p.ms
 */
export function notifyRequest({ method, path, url, ip, status, ms }) {
  if (!ENABLED) return
  if (!canSend()) return

  const mEmoji = METHOD_EMOJI[method] || '⬜'
  const sEmoji = STATUS_EMOJI(status)

  const text =
    `<b>🧋 NEXUS API · Request</b>\n` +
    `<blockquote>` +
      `<b>Router :</b> <code>${esc(path)}</code>\n` +
      `<b>IP     :</b> <code>${esc(ip)}</code>\n` +
      `<b>${mEmoji} ${esc(method)} :</b> <code>${esc(url)}</code>\n` +
      `<b>Status :</b> ${sEmoji} <code>${status}</code>\n` +
      `<b>Speed  :</b> <code>${ms} ms</code>\n` +
      `<b>Time   :</b> <code>${esc(new Date().toISOString())}</code>` +
    `</blockquote>`

  queue = queue
    .then(async () => {
      await axios.post(
        `https://api.telegram.org/bot${TG_TOKEN}/sendMessage`,
        {
          chat_id: TG_CHAT_ID,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true
        },
        { timeout: 5000 }
      )
      sent++
    })
    .catch((e) => {
      // no romper la API si Telegram falla
      console.log('  🍄 telegram notify error:', e?.response?.data?.description || e.message)
    })
}