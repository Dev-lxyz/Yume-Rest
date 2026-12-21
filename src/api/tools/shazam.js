import crypto from 'node:crypto'
import { MPEGDecoder } from 'mpg123-decoder'

export default function (app) {

  const AMP = 'https://amp.shazam.com'
  const APP_UA = 'Shazam/17.3.0-261203 (Android 14; sdk 34)'
  const APP_HEADERS = { 'user-agent': APP_UA, accept: '*/*', 'accept-language': 'en-US' }

  const SAMPLE_RATE = 16000
  const FRAME = 2048
  const HOP = 128
  const BINS = FRAME / 2 + 1
  const HISTORY = 256
  const PEAK_LAG = 45
  const REF_LAG = 48
  const FREQ_NEIGHBOURS = [2, 3, 6, 9]
  const TIME_NEIGHBOURS = [4, 7, 14, 21, 28, 35, 42]
  const SPREAD_LAGS = [1, 3, 6]
  const FIRST_BIN = 10
  const LAST_BIN = 1014
  const MIN_POWER = 1 / 64
  const BAND_MARKERS = [0x60030040, 0x60030041, 0x60030042, 0x60030043]
  const SIG_PREFIX = 'data:audio/vnd.shazam.sig;base64,'
  const DEFAULT_SEGMENT = 12

  let decoder = null

  const getDecoder = async () => {
    if (decoder) return decoder
    decoder = new MPEGDecoder()
    await decoder.ready
    return decoder
  }

  const bandOf = hz => (hz >= 250 && hz <= 519 ? 0 : hz >= 520 && hz <= 1449 ? 1 : hz >= 1450 && hz <= 3499 ? 2 : hz >= 3500 && hz <= 5500 ? 3 : -1)

  const buildFft = (n) => {
    const rev = new Uint32Array(n)
    let bits = 0
    while ((1 << bits) < n) bits++
    for (let i = 0; i < n; i++) {
      let r = 0
      for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1)
      rev[i] = r
    }
    const cos = new Float64Array(n / 2)
    const sin = new Float64Array(n / 2)
    for (let i = 0; i < n / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / n)
      sin[i] = Math.sin((2 * Math.PI * i) / n)
    }
    return (re, im) => {
      for (let i = 0; i < n; i++) {
        const j = rev[i]
        if (j > i) {
          const tr = re[i]; re[i] = re[j]; re[j] = tr
          const ti = im[i]; im[i] = im[j]; im[j] = ti
        }
      }
      for (let len = 2; len <= n; len *= 2) {
        const half = len / 2
        const step = n / len
        for (let i = 0; i < n; i += len) {
          for (let k = 0; k < half; k++) {
            const wr = cos[k * step]
            const wi = -sin[k * step]
            const a = i + k
            const b = a + half
            const tr = re[b] * wr - im[b] * wi
            const ti = re[b] * wi + im[b] * wr
            re[b] = re[a] - tr
            im[b] = im[a] - ti
            re[a] += tr
            im[a] += ti
          }
        }
      }
    }
  }

  const fft = buildFft(FRAME)

  const hann = new Float64Array(FRAME)
  for (let i = 0; i < FRAME; i++) hann[i] = Math.sin((Math.PI * (i + 1)) / (FRAME + 1)) ** 2

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      t[n] = c >>> 0
    }
    return t
  })()

  const crc32 = buf => {
    let c = 0xffffffff
    for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }

  const SAMPLE_RATE_IDS = { 8000: 1, 11025: 2, 16000: 3, 32000: 4, 44100: 5, 48000: 6 }

  const logMagnitude = power => Math.log(Math.max(power, MIN_POWER)) * 1477.3 + 6144

  const fingerprint = samples => {
    const total = Math.floor(samples.length / HOP)
    const powerHistory = []
    const spreadHistory = []
    for (let i = 0; i < HISTORY; i++) {
      powerHistory.push(new Float64Array(BINS))
      spreadHistory.push(new Float64Array(BINS))
    }
    const peaks = [[], [], [], []]
    const frame = new Float64Array(FRAME)
    const re = new Float64Array(FRAME)
    const im = new Float64Array(FRAME)
    const slot = lag => ((count - 1 - lag + HISTORY * 4) % HISTORY + HISTORY) % HISTORY
    let count = 0
    while (count < total) {
      const base = count * HOP
      for (let i = 0; i < FRAME; i++) {
        const idx = base + i
        frame[i] = idx < samples.length ? samples[idx] * hann[i] : 0
      }
      re.set(frame)
      im.fill(0)
      fft(re, im)
      const power = new Float64Array(BINS)
      for (let i = 0; i < BINS; i++) power[i] = Math.max((re[i] * re[i] + im[i] * im[i]) / 131072, 1e-10)
      const spread = Float64Array.from(power)
      for (let i = 0; i < BINS - 2; i++) spread[i] = Math.max(power[i], power[i + 1], power[i + 2])
      count++
      for (const lag of SPREAD_LAGS) {
        const target = spreadHistory[slot(lag)]
        for (let i = 0; i < BINS; i++) if (spread[i] > target[i]) target[i] = spread[i]
      }
      powerHistory[slot(0)] = power
      spreadHistory[slot(0)] = spread
      if (count > PEAK_LAG) {
        const frameIndex = count - 1 - PEAK_LAG
        const candidate = powerHistory[slot(PEAK_LAG)]
        const reference = spreadHistory[slot(REF_LAG)]
        const neighbours = []
        for (const distance of TIME_NEIGHBOURS) {
          neighbours.push(spreadHistory[slot(REF_LAG - distance)])
          neighbours.push(spreadHistory[slot(REF_LAG + distance)])
        }
        for (let bin = FIRST_BIN; bin <= LAST_BIN; bin++) {
          const value = candidate[bin]
          if (value < MIN_POWER || value < reference[bin - 1]) continue
          let strong = true
          for (const distance of FREQ_NEIGHBOURS) {
            if (!(value > reference[bin - 1 - distance] && value > reference[bin - 1 + distance])) {
              strong = false
              break
            }
          }
          if (strong) {
            for (const neighbour of neighbours) {
              if (!(value > neighbour[bin - 1])) {
                strong = false
                break
              }
            }
          }
          if (!strong) continue
          const magnitude = logMagnitude(value)
          const below = logMagnitude(candidate[bin - 1])
          const above = logMagnitude(candidate[bin + 1])
          const curvature = magnitude * 2 - below - above
          const offset = Math.trunc(((above - below) * 32) / curvature)
          const refined = (bin * 64 + offset) & 0xffff
          const band = bandOf(Math.floor((refined * 125) / 1024))
          if (band < 0) continue
          peaks[band].push([frameIndex, magnitude & 0xffff, refined])
        }
      }
    }
    return { sampleRate: SAMPLE_RATE, sampleCount: samples.length, peaks }
  }

  const encodePeaks = list => {
    const out = []
    let previous = 0
    for (const [index, magnitude, refined] of list) {
      let delta = index - previous
      if (delta >= 255) {
        const escape = Buffer.alloc(4)
        escape.writeUInt32LE(index)
        out.push(255, ...escape)
        delta = 0
      }
      const tail = Buffer.alloc(4)
      tail.writeUInt16LE(magnitude, 0)
      tail.writeUInt16LE(refined, 2)
      out.push(delta, ...tail)
      previous = index
    }
    return out
  }

  const encodeSignature = ({ sampleRate, sampleCount, peaks }) => {
    const bands = peaks.map((list, band) => [band, list]).filter(([, list]) => list.length)
    bands.sort((a, b) => a[0] - b[0])
    const body = []
    for (const [band, list] of bands) {
      const marker = Buffer.alloc(4)
      marker.writeUInt32LE(BAND_MARKERS[band])
      const encoded = encodePeaks(list)
      const length = Buffer.alloc(4)
      length.writeUInt32LE(encoded.length)
      body.push(...marker, ...length, ...encoded)
      while (body.length % 4) body.push(0)
    }
    const bodyLength = body.length + 8
    const padded = sampleCount + Math.trunc((sampleRate * 24) / 100)
    const words = [0xcafe2580, 0, bodyLength, 0x94119c00, 0, 0, 0, (SAMPLE_RATE_IDS[sampleRate] || 3) << 27, 0, 0, padded, (15 << 19) + 0x40000, 0x40000000, bodyLength]
    const header = Buffer.alloc(words.length * 4)
    words.forEach((word, i) => header.writeUInt32LE(word >>> 0, i * 4))
    const raw = Buffer.concat([header, Buffer.from(body)])
    raw.writeUInt32LE(crc32(raw.subarray(8)), 4)
    return SIG_PREFIX + raw.toString('base64')
  }

  const parseWav = buffer => {
    if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null
    let offset = 12
    let format = null
    let data = null
    while (offset + 8 <= buffer.length) {
      const id = buffer.toString('ascii', offset, offset + 4)
      const size = buffer.readUInt32LE(offset + 4)
      const start = offset + 8
      if (id === 'fmt ') {
        format = {
          code: buffer.readUInt16LE(start),
          channels: buffer.readUInt16LE(start + 2),
          rate: buffer.readUInt32LE(start + 4),
          bits: buffer.readUInt16LE(start + 14)
        }
      } else if (id === 'data') {
        data = buffer.subarray(start, Math.min(start + size, buffer.length))
      }
      offset = start + size + (size % 2)
      if (format && data) break
    }
    if (!format || !data) return null
    if (format.code !== 1 && format.code !== 3) return null
    const width = format.bits / 8
    const frames = Math.floor(data.length / (width * format.channels))
    const mono = new Float64Array(frames)
    for (let i = 0; i < frames; i++) {
      let sum = 0
      for (let c = 0; c < format.channels; c++) {
        const pos = (i * format.channels + c) * width
        const value = format.code === 3 ? data.readFloatLE(pos) : format.bits === 16 ? data.readInt16LE(pos) / 32768 : format.bits === 8 ? (data.readUInt8(pos) - 128) / 128 : data.readInt32LE(pos) / 2147483648
        sum += value
      }
      mono[i] = sum / format.channels
    }
    return { rate: format.rate, mono }
  }

  const resample = (mono, rate) => {
    if (rate === SAMPLE_RATE) return Int16Array.from(mono, v => Math.max(-32768, Math.min(32767, Math.round(v * 32767))))
    const ratio = rate / SAMPLE_RATE
    const length = Math.floor(mono.length / ratio)
    const out = new Int16Array(length)
    for (let i = 0; i < length; i++) {
      const pos = i * ratio
      const left = Math.floor(pos)
      const frac = pos - left
      const a = mono[left] || 0
      const b = mono[left + 1] ?? a
      out[i] = Math.max(-32768, Math.min(32767, Math.round((a + (b - a) * frac) * 32767)))
    }
    return out
  }

  const decodeMp3 = async (buffer) => {
    const dec = await getDecoder()
    const result = dec.decode(new Uint8Array(buffer))
    const samples = result.samples

    const len = samples.length
    const mono = new Float64Array(len)
    for (let i = 0; i < len; i++) {
      mono[i] = samples[i]
    }

    const rate = result.sampleRate
    dec.free()

    return resample(mono, rate)
  }

  const toSamples = async input => {
    if (input instanceof Int16Array) return input

    let buffer = input

    if (typeof buffer === 'string' && buffer.startsWith('http')) {
      const res = await fetch(buffer)
      if (!res.ok) throw new Error(`shazam: descarga de audio ${res.status}`)
      buffer = Buffer.from(await res.arrayBuffer())
    }

    if (!Buffer.isBuffer(buffer)) throw new Error('shazam: input debe ser URL, Buffer o Int16Array')

    const wav = parseWav(buffer)
    if (wav) return resample(wav.mono, wav.rate)

    const head = buffer.slice(0, 3).toString('ascii')
    if (head === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) {
      return decodeMp3(buffer)
    }

    throw new Error('shazam: formato no soportado (WAV o MP3)')
  }

  const middleSegment = (samples, seconds = DEFAULT_SEGMENT) => {
    const limit = seconds * SAMPLE_RATE
    if (samples.length <= limit) return samples
    const middle = samples.length >> 1
    const half = limit >> 1
    return samples.subarray(middle - half, middle - half + limit)
  }

  const signature = async (input, { seconds = DEFAULT_SEGMENT } = {}) => {
    const samples = middleSegment(await toSamples(input), seconds)
    return {
      uri: encodeSignature(fingerprint(samples)),
      samplems: Math.trunc((samples.length * 1000) / SAMPLE_RATE),
      createdAt: Date.now()
    }
  }

  const recognizeRaw = async (sig, { language = 'en-US', country = 'US', device = 'iphone', timezone = 'UTC' } = {}) => {
    const url = `${AMP}/discovery/v5/${language}/${country}/${device}/-/tag/${crypto.randomUUID().toUpperCase()}/${crypto.randomUUID().toUpperCase()}?sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&hublv5minorversion=v5.1&hidelb=true&video=v3`
    const body = {
      geolocation: {},
      signature: { uri: sig.uri, samplems: sig.samplems },
      timestamp: sig.createdAt || Date.now(),
      timezone,
      requestType: 'recognize'
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { ...APP_HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (!res.ok) throw new Error(`shazam: recognize ${res.status}`)
    return res.json()
  }

  const extractShazamLinks = (data) => {
    const actions = [].concat(
      data.hub?.actions || [],
      ...(data.hub?.options || []).map(o => [].concat(o.actions || []))
    )

    const links = {}

    for (const a of actions) {
      if (a.type !== 'uri' || !a.uri) continue

      const uri = a.uri
      const provider = (a.provider || '').toLowerCase()

      if (/open\.spotify\.com/.test(uri)) {
        links.spotify = { uri, provider: 'spotify' }
      } else if (/deezer\.com/.test(uri)) {
        links.deezer = { uri, provider: 'deezer' }
      } else if (/music\.apple\.com/.test(uri)) {
        links.apple = { uri, provider: 'apple' }
      } else if (/youtube\.com|youtu\.be/.test(uri)) {
        links.youtube = { uri, provider: 'youtube' }
      } else if (/audio-ssl|\.m4a|\.mp3/.test(uri)) {
        links.preview = { uri, provider: 'preview' }
      } else if (provider && !links[provider]) {
        links[provider] = { uri, provider }
      }
    }

    return links
  }

  const track = async (key, { language = 'en-US', country = 'US', device = 'iphone' } = {}) => {
    const url = `${AMP}/discovery/v5/${language}/${country}/${device}/-/track/${key}?shazamapiversion=v3&video=v3`
    const res = await fetch(url, { headers: APP_HEADERS })
    if (!res.ok) throw new Error(`shazam: track ${res.status}`)
    const data = await res.json()
    const metadata = {}
    for (const section of data.sections || []) {
      for (const item of section.metadata || []) metadata[item.title] = item.text
    }
    const actions = [].concat(data.hub?.actions || []).concat(...(data.hub?.options || []).map(o => [].concat(o.actions || [])))
    const preview = actions.find(a => a.type === 'uri' && /audio-ssl|\.m4a/.test(a.uri || ''))?.uri || null
    const links = extractShazamLinks(data)

    return {
      key: data.key,
      title: data.title,
      subtitle: data.subtitle,
      artist: data.artists?.[0]?.name || data.subtitle,
      artistId: data.artists?.[0]?.id || null,
      artistAdamId: data.artists?.[0]?.adamid || null,
      album: metadata.Album || null,
      label: metadata.Label || null,
      released: metadata.Released || null,
      genre: (data.genres?.primary || '').split('|')[0] || null,
      isrc: data.isrc || null,
      albumAdamId: data.albumadamid || null,
      artwork: data.images?.coverart || data.images?.background || data.share?.image || null,
      avatar: data.share?.avatar || null,
      url: data.share?.href || `https://www.shazam.com/song/${data.key}`,
      preview,
      explicit: data.hub?.explicit ?? null,
      providers: (data.hub?.providers || []).map(p => p.type),
      relatedUrl: data.sections?.find(s => s.type === 'RELATED')?.url || null,
      links
    }
  }

  const recognize = async (input, { limit = 1, country = 'US', language = 'en-US', device = 'iphone', timezone = 'UTC' } = {}) => {
    const sig = await signature(input)
    const raw = await recognizeRaw(sig, { language, country, device, timezone })

    if (raw.matches?.length) {
      const matches = []
      for (const m of raw.matches.slice(0, limit)) {
        try {
          const t = await track(m.id, { language, country, device })
          matches.push({
            match: {
              id: m.id,
              offset: m.offset,
              timeskew: m.timeskew,
              frequencySkew: m.frequencySkew,
              confidence: m.confidence,
              score: m.score ?? null,
            },
            track: t
          })
        } catch (e) {
          matches.push({
            match: { id: m.id, confidence: m.confidence },
            track: null,
            error: e.message
          })
        }
      }
      return {
        recognized: true,
        tagId: raw.tagid || null,
        timestamp: raw.timestamp || null,
        matches
      }
    }

    return {
      recognized: false,
      tagId: raw.tagid || null,
      timestamp: raw.timestamp || null,
      matches: []
    }
  }

  app.get('/search/detect-music', async (req, res) => {
    try {
      const { url, limit = '1', language = 'en-US', country = 'US', device = 'iphone', timezone = 'UTC' } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?url= (URL de audio a reconocer)'
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 1, 1), 5)
      const started = Date.now()

      const result = await recognize(url, {
        limit: lim,
        language,
        country,
        device,
        timezone
      })

      return res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}