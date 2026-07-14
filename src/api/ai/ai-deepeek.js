const fs = require('fs')
const https = require('https')
const http = require('http')
const path = require('path')

module.exports = function (app) {

  const AUTH_TOKEN = '6BlcX27kt9QGTSn5AffdmdJ9BXNURnT4jeoq8XsmDT4KSB5H4tohd+pDNiDIZO3M'
  const HIF_LEIM = '4GtkyddaB/QtHQRosDzjN7XBB17zmWBmKTynFHDWe8hat/zVwEwBm+k=.KLuEh0+vYL3DkPZo'
  const HISTORY_FILE = path.join(__dirname, 'deepseek-history.json')

  const RC_U32 = new Uint32Array([
    0x00000001,0x00000000,0x00008082,0x00000000,0x0000808A,0x80000000,
    0x80008000,0x80000000,0x0000808B,0x00000000,0x80000001,0x00000000,
    0x80008081,0x80000000,0x00008009,0x80000000,0x0000008A,0x00000000,
    0x00000088,0x00000000,0x80008009,0x00000000,0x8000000A,0x00000000,
    0x8000808B,0x00000000,0x0000008B,0x80000000,0x00008089,0x80000000,
    0x00008003,0x80000000,0x00008002,0x80000000,0x00000080,0x80000000,
    0x0000800A,0x00000000,0x8000000A,0x80000000,0x80008081,0x80000000,
    0x00008080,0x80000000,0x80000001,0x00000000,0x80008008,0x80000000,
  ])
  const rho = [0,1,62,28,27,36,44,6,55,20,3,10,43,25,39,41,45,15,21,8,18,2,61,56,14]
  const piMap = [0,10,20,5,15,16,1,11,21,6,7,17,2,12,22,23,8,18,3,13,14,24,9,19,4]
  const RATE = 136
  const _c = new Uint32Array(10)
  const _d = new Uint32Array(10)
  const _b = new Uint32Array(50)

  function keccakF(state) {
    for (let round = 1; round < 24; round++) {
      for (let x = 0; x < 5; x++) {
        _c[2*x] = state[2*x]^state[2*(x+5)]^state[2*(x+10)]^state[2*(x+15)]^state[2*(x+20)]
        _c[2*x+1] = state[2*x+1]^state[2*(x+5)+1]^state[2*(x+10)+1]^state[2*(x+15)+1]^state[2*(x+20)+1]
      }
      for (let x = 0; x < 5; x++) {
        const nx=(x+1)%5, px=(x+4)%5
        const clo=_c[2*nx], chi=_c[2*nx+1]
        _d[2*x]=_c[2*px]^((clo<<1|chi>>>31)>>>0)
        _d[2*x+1]=_c[2*px+1]^((chi<<1|clo>>>31)>>>0)
      }
      for (let i = 0; i < 25; i++) {
        const x=i%5
        const lo=state[2*i]^_d[2*x], hi=state[2*i+1]^_d[2*x+1]
        const k=rho[i]
        let rlo, rhi
        if (k===0){rlo=lo;rhi=hi}
        else if (k<32){rlo=(lo<<k|hi>>>(32-k))>>>0;rhi=(hi<<k|lo>>>(32-k))>>>0}
        else if (k===32){rlo=hi;rhi=lo}
        else{const k2=k-32;rlo=(hi<<k2|lo>>>(32-k2))>>>0;rhi=(lo<<k2|hi>>>(32-k2))>>>0}
        const p=piMap[i]
        _b[2*p]=rlo;_b[2*p+1]=rhi
      }
      for (let y = 0; y < 5; y++) {
        const rb=5*y
        const i0=rb,i1=rb+1,i2=rb+2,i3=rb+3,i4=rb+4
        state[2*i0]=_b[2*i0]^(~_b[2*i1]&_b[2*i2]);state[2*i0+1]=_b[2*i0+1]^(~_b[2*i1+1]&_b[2*i2+1])
        state[2*i1]=_b[2*i1]^(~_b[2*i2]&_b[2*i3]);state[2*i1+1]=_b[2*i1+1]^(~_b[2*i2+1]&_b[2*i3+1])
        state[2*i2]=_b[2*i2]^(~_b[2*i3]&_b[2*i4]);state[2*i2+1]=_b[2*i2+1]^(~_b[2*i3+1]&_b[2*i4+1])
        state[2*i3]=_b[2*i3]^(~_b[2*i4]&_b[2*i0]);state[2*i3+1]=_b[2*i3+1]^(~_b[2*i4+1]&_b[2*i0+1])
        state[2*i4]=_b[2*i4]^(~_b[2*i0]&_b[2*i1]);state[2*i4+1]=_b[2*i4+1]^(~_b[2*i0+1]&_b[2*i1+1])
      }
      state[0]^=RC_U32[2*round];state[1]^=RC_U32[2*round+1]
    }
  }

  function absorb(state, data) {
    for (let i = 0; i < 17; i++) {
      const bo=i*8
      state[2*i]^=(data[bo]|(data[bo+1]<<8)|(data[bo+2]<<16)|(data[bo+3]<<24))>>>0
      state[2*i+1]^=(data[bo+4]|(data[bo+5]<<8)|(data[bo+6]<<16)|(data[bo+7]<<24))>>>0
    }
  }

  function solvePow(challenge, salt, expireAt, difficulty) {
    const prefixStr = salt+'_'+expireAt+'_'
    const prefix = Buffer.from(prefixStr)
    const baseState = new Uint32Array(50)
    let off = 0
    while (off+RATE <= prefix.length) { absorb(baseState, prefix.subarray(off)); keccakF(baseState); off+=RATE }
    const tailLen = prefix.length-off
    const target = Buffer.from(challenge, 'hex')
    const t = new Uint32Array(8)
    for (let i = 0; i < 4; i++) {
      const bo=i*8
      t[2*i]=(target[bo]|(target[bo+1]<<8)|(target[bo+2]<<16)|(target[bo+3]<<24))>>>0
      t[2*i+1]=(target[bo+4]|(target[bo+5]<<8)|(target[bo+6]<<16)|(target[bo+7]<<24))>>>0
    }
    const numBuf=Buffer.alloc(20), buf=Buffer.alloc(RATE), s=new Uint32Array(50), buf2=Buffer.alloc(RATE)
    prefix.copy(buf,0,off)
    for (let n = 0; n < difficulty; n++) {
      s.set(baseState)
      let pos=20
      if (n===0){pos=19;numBuf[pos]=0x30}
      else{let tmp=n;while(tmp>0){pos--;numBuf[pos]=0x30+(tmp%10);tmp=Math.floor(tmp/10)}}
      const numLen=20-pos, totalTail=tailLen+numLen
      if (totalTail<RATE) {
        buf.fill(0,tailLen);numBuf.copy(buf,tailLen,pos,pos+numLen)
        buf[totalTail]=0x06;buf[RATE-1]=0x80
        absorb(s,buf);keccakF(s)
      } else {
        buf.fill(0,tailLen);const fcl=RATE-tailLen
        numBuf.copy(buf,tailLen,pos,pos+fcl);absorb(s,buf);keccakF(s)
        const rem=totalTail-RATE;buf2.fill(0)
        numBuf.copy(buf2,0,pos+fcl,pos+fcl+rem)
        buf2[rem]=0x06;buf2[RATE-1]=0x80;absorb(s,buf2);keccakF(s)
      }
      if(s[0]===t[0]&&s[1]===t[1]&&s[2]===t[2]&&s[3]===t[3]&&s[4]===t[4]&&s[5]===t[5]&&s[6]===t[6]&&s[7]===t[7]) return n
    }
    return -1
  }

  function mkHeaders(extra = {}) {
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${AUTH_TOKEN}`,
      'x-client-bundle-id': 'com.deepseek.chat',
      'x-client-platform': 'web',
      'x-client-version': '2.2.0',
      'x-client-locale': 'es_US',
      'x-client-timezone-offset': String(-new Date().getTimezoneOffset()),
      'x-client-timezone': Intl.DateTimeFormat().resolvedOptions().timeZone,
      'x-hif-leim': HIF_LEIM,
      ...extra,
    }
  }

  function apiReq(method, url, hdrs, body, onData) {
    return new Promise((resolve, reject) => {
      const u = new URL(url)
      const mod = u.protocol === 'https:' ? https : http
      const req = mod.request({ hostname: u.hostname, path: u.pathname, method, headers: hdrs }, res => {
        const ct = res.headers['content-type'] || ''
        if (onData && ct.includes('text/event-stream')) {
          let buf='', text='', app=false, rid=null
          const flush = () => {
            const ls=buf.split('\n'); buf=ls.pop()||''
            for (const line of ls) {
              const t=line.trim()
              if (!t||t.startsWith('event: ')||!t.startsWith('data: ')) continue
              const d=t.slice(6); if (d==='[DONE]') continue
              try {
                const j=JSON.parse(d)
                if (j.response_message_id) rid=j.response_message_id
                let token=''
                if (j.p==='response/fragments/-1/content'&&j.o==='APPEND'){token=j.v;app=true}
                else if (app&&typeof j.v==='string') token=j.v
                else if (!app&&j.v?.response?.fragments?.[0]?.content) token=j.v.response.fragments[0].content
                if (j.o==='BATCH') app=false
                if (token){text+=token;onData(token)}
              } catch {}
            }
          }
          res.on('data', c=>{buf+=c;flush()})
          res.on('end', ()=>{if(buf.trim()){buf+='\n';flush()}; resolve({text,rid})})
        } else {
          let data=''
          res.on('data', c=>data+=c)
          res.on('end', ()=>{ try{resolve(JSON.parse(data))}catch{resolve(data)} })
        }
      })
      req.on('error', reject)
      req.setTimeout(60000, ()=>req.destroy(new Error('Timeout')))
      if (body) req.write(JSON.stringify(body))
      req.end()
    })
  }

  function loadHistory() {
    try { return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')) }
    catch { return { lastSessionId: null, sessions: {} } }
  }

  function saveHistory(history) {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2))
  }

  async function chat(sessionId, message, systemPrompt, history) {
    const phRes = await apiReq('POST',
      'https://chat.deepseek.com/api/v0/chat/create_pow_challenge',
      mkHeaders(), { target_path: '/api/v0/chat/completion' }
    )
    if (phRes.code !== 0) throw new Error('PoW challenge failed')
    const ch = phRes.data.biz_data.challenge
    const nonce = solvePow(ch.challenge, ch.salt, ch.expire_at, ch.difficulty || 144000)
    if (nonce === -1) throw new Error('PoW solving failed')

    const powHeader = Buffer.from(JSON.stringify({
      algorithm: 'DeepSeekHashV1',
      challenge: ch.challenge,
      salt: ch.salt,
      answer: nonce,
      signature: ch.signature,
      target_path: ch.target_path || '/api/v0/chat/completion',
    })).toString('base64')

    if (!history.sessions[sessionId]) history.sessions[sessionId] = { messages: [], lastResponseId: null }
    const parentId = history.sessions[sessionId].lastResponseId

    let fullText = ''
    const result = await apiReq('POST',
      'https://chat.deepseek.com/api/v0/chat/completion',
      mkHeaders({ 'x-ds-pow-response': powHeader }),
      {
        chat_session_id: sessionId,
        parent_message_id: parentId,
        model_type: 'default',
        prompt: message,
        ref_file_ids: [],
        thinking_enabled: false,
        search_enabled: false,
        action: null,
        preempt: false,
        system_prompt: systemPrompt || 'Eres un asistente útil.'
      },
      token => { fullText += token }
    )

    const text = result.text || fullText
    const rid  = result.rid

    history.sessions[sessionId].messages.push(
      { role: 'user', content: message },
      { role: 'assistant', content: text }
    )
    history.sessions[sessionId].lastResponseId = rid
    history.lastSessionId = sessionId
    saveHistory(history)

    return { text, sessionId }
  }

  // GET /ai/deepseek?prompt=...&sessionId=...&system=...
  app.get('/ai/deepseek', async (req, res) => {
    try {
      const { prompt, sessionId, system } = req.query
      if (!prompt) return res.json({ status: false, error: 'Falta parametro ?prompt=' })

      const history = loadHistory()

      // Crear sesión nueva si no hay
      let sid = sessionId || history.lastSessionId
      if (!sid) {
        const r = await apiReq('POST',
          'https://chat.deepseek.com/api/v0/chat_session/create',
          mkHeaders(), {}
        )
        sid = r.data.biz_data.chat_session.id
      }

      const result = await chat(sid, prompt, system || null, history)

      res.json({
        status:    true,
        response:  result.text,
        sessionId: result.sessionId
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}