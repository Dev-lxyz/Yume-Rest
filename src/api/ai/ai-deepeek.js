
const axios = require('axios');
const https = require('https');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

module.exports = function (app) {
  const BASE = 'https://chat.deepseek.com/api/v0';
  const STATIC = 'https://static.deepseek.com/chat/static';
  const TOKEN_FILE = path.join(process.cwd(), 'token.txt');

  const headers = {
    'x-client-platform': 'android',
    'x-client-version': '2.10.0',
    'x-client-locale': 'id',
    'x-client-bundle-id': 'com.deepseek.chat',
    'x-client-timezone-offset': '25200',
    'x-device-model': 'RMX3085',
    'x-rangers-id': '7928357543624075270',
    'x-device-id': '7LZ22sTjo48eR1ML81zTGzz6ezKAFqiSNrzYN6qs46E=',
    'x-shumei-device-id': 'BXUdpLorzHOxzhmZ+/MYFHxvNrVSuSi1quzJxEEEvvorgg2/h8rTG9qWOV1Smfl4IV7hOzQ6nkZAxx1g+relwvw==',
    'user-agent': 'DeepSeek/2.10.0 Android/33',
    accept: 'application/json',
    'accept-charset': 'UTF-8',
    'accept-encoding': 'gzip'
  };

  let workerCache = null;
  let wasmCache = null;

  function readToken() {
    if (process.env.DS_TOKEN) return process.env.DS_TOKEN.trim();

    try {
      return fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    } catch (_) {
      return null;
    }
  }

  function download(url) {
    return new Promise((resolve, reject) => {
      https.get(url, res => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`No se pudo descargar recurso: HTTP ${res.statusCode}`));
        }

        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      }).on('error', reject);
    });
  }

  async function loadAssets() {
    if (!workerCache) {
      workerCache = (await download(`${STATIC}/33614.25c7f8f220.js`)).toString();
    }

    if (!wasmCache) {
      wasmCache = await download(`${STATIC}/sha3_wasm_bg.7b9ca65ddd.wasm`);
    }

    return {
      workerScript: workerCache,
      wasmBuffer: wasmCache
    };
  }

  function buildPowToken(payload, answer) {
    return Buffer.from(JSON.stringify({
      algorithm: payload.algorithm,
      challenge: payload.challenge,
      salt: payload.salt,
      answer,
      signature: payload.signature,
      target_path: payload.target_path
    })).toString('base64');
  }

  async function solvePow(payload) {
    const cleanPayload = {
      algorithm: payload.algorithm,
      challenge: payload.challenge,
      salt: payload.salt,
      difficulty: payload.difficulty,
      signature: payload.signature,
      expireAt: payload.expire_at || payload.expireAt
    };

    const { workerScript, wasmBuffer } = await loadAssets();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('PoW timeout')), 60000);

      const sandbox = {
        console: {
          log: () => {},
          warn: () => {},
          error: () => {}
        },
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        TextEncoder,
        TextDecoder,
        URL,
        Response,
        WebAssembly,
        crypto,
        location: {
          href: `${STATIC}/33614.25c7f8f220.js`,
          origin: 'https://static.deepseek.com',
          toString: () => `${STATIC}/33614.25c7f8f220.js`
        },
        fetch: async input => {
          if (String(input).includes('wasm')) {
            return new Response(wasmBuffer, {
              headers: { 'content-type': 'application/wasm' }
            });
          }

          throw new Error('Blocked ' + input);
        },
        postMessage: msg => {
          if (msg && msg.type === 'pow-answer') {
            clearTimeout(timer);
            resolve(buildPowToken(payload, msg.answer.answer));
          } else if (msg && msg.type === 'pow-error') {
            clearTimeout(timer);
            reject(new Error(
              'PoW error: ' +
              (msg.error?.message || JSON.stringify(msg.error))
            ));
          }
        }
      };

      sandbox.self = sandbox;
      sandbox.window = sandbox;
      sandbox.globalThis = sandbox;

      const ctx = vm.createContext(sandbox);

      try {
        vm.runInContext(workerScript, ctx);

        setTimeout(() => {
          const handler = sandbox.onmessage || sandbox.self.onmessage;

          if (!handler) {
            clearTimeout(timer);
            return reject(new Error('Worker no tiene onmessage'));
          }

          handler({
            data: {
              type: 'pow-challenge',
              challenge: cleanPayload
            }
          });
        }, 500);
      } catch (error) {
        clearTimeout(timer);
        reject(error);
      }
    });
  }

  async function getPowToken(token, targetPath) {
    const r = await axios.post(`${BASE}/chat/create_pow_challenge`, {
      target_path: targetPath
    }, {
      headers: {
        ...headers,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json'
      },
      timeout: 30000
    });

    const challenge = r.data?.data?.biz_data?.challenge;

    if (r.data?.code !== 0 || !challenge) {
      throw new Error(r.data?.data?.biz_msg || r.data?.message || 'No se pudo obtener el challenge PoW');
    }

    return solvePow(challenge);
  }

  function checkResponse(data) {
    const biz = data?.data;

    if (data?.code !== 0 || (biz?.biz_code !== undefined && biz.biz_code !== 0)) {
      const message = biz?.biz_msg || data?.message || 'Error en DeepSeek';

      if (/too many|frequent|rate limit|demasiad|频繁/i.test(message)) {
        throw new Error('Límite de solicitudes alcanzado. Espera un momento e inténtalo nuevamente.');
      }

      throw new Error(message);
    }

    return biz?.biz_data;
  }

  async function createSession(token) {
    const r = await axios.post(`${BASE}/chat_session/create`, {}, {
      headers: {
        ...headers,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json'
      },
      timeout: 30000
    });

    const biz = checkResponse(r.data);
    const id = biz?.chat_session?.id;

    if (!id) throw new Error('DeepSeek no devolvió el ID de sesión');

    return id;
  }

  function fragmentOp(state, id, op) {
    if (!op || typeof op !== 'object') return;

    const frag = state.fragments.get(id) || {
      id,
      content: ''
    };

    if (op.p === 'content' && typeof op.v === 'string') {
      frag.content = op.o === 'SET'
        ? op.v
        : (frag.content || '') + op.v;

      state.fragments.set(id, frag);
    } else if (op.p === 'references' && Array.isArray(op.v)) {
      frag.references = op.v;
      state.fragments.set(id, frag);
    } else if (op.p === 'results' && Array.isArray(op.v)) {
      frag.results = op.v;
      state.fragments.set(id, frag);
    }
  }

  function applyEvent(state, data) {
    if (typeof data === 'string') {
      if (data === '[DONE]') return;

      try {
        data = JSON.parse(data);
      } catch (_) {
        return;
      }
    }

    if (!data || typeof data !== 'object') return;

    if (data.type === 'error' && data.finish_reason) {
      state.error = data.content || data.finish_reason;
      state.finishReason = data.finish_reason;
      return;
    }

    if (data.v?.response) {
      const resp = data.v.response;

      if (resp.message_id) state.messageId = resp.message_id;

      for (const f of resp.fragments || []) {
        state.fragments.set(f.id, { ...f });
        state.lastId = Math.max(state.lastId, f.id);
      }

      return;
    }

    if (data.p === 'response' && data.o === 'BATCH' && Array.isArray(data.v)) {
      for (const item of data.v) {
        if (item.p === 'fragments' && Array.isArray(item.v)) {
          for (const f of item.v) {
            state.fragments.set(f.id, { ...f });
            state.lastId = Math.max(state.lastId, f.id);
          }
        }
      }

      return;
    }

    if (data.p === 'response/fragments' && Array.isArray(data.v)) {
      for (const f of data.v) {
        state.fragments.set(f.id, {
          ...(state.fragments.get(f.id) || {}),
          ...f
        });

        state.lastId = Math.max(state.lastId, f.id);
      }

      return;
    }

    const batch = typeof data.p === 'string'
      ? data.p.match(/^response\/fragments\/(-?\d+)$/)
      : null;

    if (batch && data.o === 'BATCH' && Array.isArray(data.v)) {
      const id = Number(batch[1]) < 0
        ? state.lastId
        : Number(batch[1]);

      for (const op of data.v) fragmentOp(state, id, op);
      return;
    }

    const content = typeof data.p === 'string'
      ? data.p.match(/^response\/fragments\/(-?\d+)\/content$/)
      : null;

    if (content && typeof data.v === 'string') {
      const id = Number(content[1]) < 0
        ? state.lastId
        : Number(content[1]);

      fragmentOp(state, id, {
        p: 'content',
        o: data.o,
        v: data.v
      });

      return;
    }

    if (
      Array.isArray(data.v) &&
      data.v.length &&
      typeof data.v[0] === 'object' &&
      data.v[0].p
    ) {
      for (const op of data.v) {
        fragmentOp(state, state.lastId, op);
      }

      return;
    }

    if (typeof data.v === 'string' && !data.p) {
      fragmentOp(state, state.lastId, {
        p: 'content',
        o: data.o || 'APPEND',
        v: data.v
      });
    }
  }

  function parseSSE(state, chunk) {
    state.buffer += chunk.toString();

    const blocks = state.buffer.split(/\r?\n\r?\n/);
    state.buffer = blocks.pop() || '';

    for (const block of blocks) {
      let data = '';

      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('data:')) {
          data += (data ? '\n' : '') + line.slice(5).trim();
        }
      }

      if (data) applyEvent(state, data);
    }
  }

  function collect(state) {
    const frags = [...state.fragments.values()]
      .sort((a, b) => a.id - b.id);

    const thinking = frags
      .filter(f => f.type === 'THINK' && f.content)
      .map(f => f.content)
      .join('\n\n')
      .trim();

    const reply = frags
      .filter(f => f.type === 'RESPONSE' && f.content)
      .map(f => f.content)
      .join('')
      .trim();

    const searchResults = [];
    const references = [];
    const seen = new Set();

    for (const f of frags) {
      for (const item of f.results || []) {
        if (item?.url && !seen.has(item.url)) {
          seen.add(item.url);
          searchResults.push(item);
        }
      }

      for (const item of f.references || []) {
        if (item) references.push(item);
      }
    }

    return {
      reply,
      thinking,
      search_results: searchResults,
      references,
      message_id: state.messageId
    };
  }

  async function chat(token, prompt, sessionId, parentMessageId = null, opts = {}) {
    const powToken = await getPowToken(token, '/api/v0/chat/completion');

    const payload = {
      chat_session_id: sessionId,
      parent_message_id: parentMessageId,
      prompt,
      ref_file_ids: opts.fileIds || [],
      thinking_enabled: !!opts.thinking,
      search_enabled: !!opts.search,
      audio_id: null,
      preempt: false,
      model_type: parentMessageId ? null : 'default',
      action: null,
      client_stream_id: new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomBytes(8).toString('hex'),
      shumei_device_id: headers['x-shumei-device-id']
    };

    const r = await axios.post(`${BASE}/chat/completion`, payload, {
      headers: {
        ...headers,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-ds-pow-response': powToken
      },
      responseType: 'stream',
      timeout: 120000,
      validateStatus: () => true
    });

    if (r.status < 200 || r.status >= 300) {
      let message = `DeepSeek respondió HTTP ${r.status}`;

      try {
        const chunks = [];
        for await (const chunk of r.data) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks).toString());
        message = body?.data?.biz_msg || body?.message || message;
      } catch (_) {}

      if (/too many|frequent|rate limit|demasiad|频繁/i.test(message)) {
        throw new Error('Límite de solicitudes alcanzado. Espera un momento e inténtalo nuevamente.');
      }

      throw new Error(message);
    }

    return new Promise((resolve, reject) => {
      const state = {
        buffer: '',
        fragments: new Map(),
        lastId: 0,
        messageId: null,
        error: null,
        finishReason: null
      };

      r.data.on('data', chunk => parseSSE(state, chunk));

      r.data.on('end', () => {
        if (state.buffer.trim()) {
          parseSSE(state, Buffer.from('\n\n'));
        }

        if (state.error) {
          return reject(new Error(
            state.error +
            (state.finishReason ? ` (${state.finishReason})` : '')
          ));
        }

        resolve(collect(state));
      });

      r.data.on('error', reject);
    });
  }

  async function waitFile(token, fileId) {
    for (let i = 0; i < 120; i++) {
      const r = await axios.get(`${BASE}/file/fetch_files`, {
        params: { file_ids: fileId },
        headers: {
          ...headers,
          authorization: `Bearer ${token}`
        },
        timeout: 30000
      });

      const data = checkResponse(r.data);
      const files = data?.files || [];
      const file = files.find(f => f.id === fileId);

      if (file?.status === 'SUCCESS') return file;

      if (file && ['FAILED', 'ERROR'].includes(file.status)) {
        throw new Error('Falló el procesamiento del archivo');
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    throw new Error('Tiempo de espera agotado al procesar el archivo');
  }

  async function uploadFile(token, filePath, opts = {}) {
    if (!fs.existsSync(filePath)) {
      throw new Error('No se encontró el archivo indicado en filePath');
    }

    const buf = fs.readFileSync(filePath);
    const powToken = await getPowToken(token, '/api/v0/file/upload_file');
    const boundary = '----DeepSeek' + crypto.randomBytes(16).toString('hex');

    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${path.basename(filePath)}"\r\nContent-Type: application/octet-stream\r\n\r\n`
      ),
      buf,
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);

    const r = await axios.post(`${BASE}/file/upload_file`, body, {
      headers: {
        ...headers,
        authorization: `Bearer ${token}`,
        'x-ds-pow-response': powToken,
        'x-thinking-enabled': opts.thinking ? '1' : '0',
        'x-file-size': String(buf.length),
        'x-model-type': opts.modelType || 'default',
        'content-type': `multipart/form-data; boundary=${boundary}`
      },
      timeout: 120000,
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    });

    const biz = checkResponse(r.data);
    const fileId = biz?.id;

    if (!fileId) throw new Error('DeepSeek no devolvió el ID del archivo');

    return waitFile(token, fileId);
  }

  app.get('/ai/deepseek', async (req, res) => {
    try {
      const prompt = String(req.query.text || req.query.prompt || '').trim();

      if (!prompt) {
        return res.status(400).json({
          status: false,
          message: 'El parámetro text es obligatorio.'
        });
      }

      const token = readToken();

      if (!token) {
        return res.status(500).json({
          status: false,
          message: 'Token no configurado. Usa DS_TOKEN o crea token.txt.'
        });
      }

      const thinking = ['true', '1', 'yes'].includes(String(req.query.thinking).toLowerCase());
      const search = ['true', '1', 'yes'].includes(String(req.query.search).toLowerCase());

      let sessionId = req.query.session || req.query.session_id || null;
      const parentMessageId = req.query.parent_message_id || null;

      if (!sessionId) {
        sessionId = await createSession(token);
      }

      const result = await chat(
        token,
        prompt,
        sessionId,
        parentMessageId,
        { thinking, search }
      );

      return res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        model: 'DeepSeek',
        session_id: sessionId,
        message_id: result.message_id,
        parent_message_id: parentMessageId,
        thinking_enabled: thinking,
        search_enabled: search,
        result: {
          reply: result.reply,
          thinking: result.thinking || null,
          search_results: result.search_results,
          references: result.references
        }
      });
    } catch (error) {
      return res.status(500).json({
        status: false,
        message: error.message || 'Error al consultar DeepSeek.'
      });
    }
  });

  app.post('/ai/deepseek', async (req, res) => {
    try {
      const prompt = String(req.body?.text || req.body?.prompt || '').trim();

      if (!prompt) {
        return res.status(400).json({
          status: false,
          message: 'El campo text es obligatorio.'
        });
      }

      const token = readToken();

      if (!token) {
        return res.status(500).json({
          status: false,
          message: 'Token no configurado. Usa DS_TOKEN o crea token.txt.'
        });
      }

      const toBool = value =>
        value === true ||
        ['true', '1', 'yes'].includes(String(value).toLowerCase());

      const thinking = toBool(req.body.thinking);
      const search = toBool(req.body.search);

      let sessionId = req.body.session || req.body.session_id || null;
      const parentMessageId = req.body.parent_message_id || null;

      if (!sessionId) {
        sessionId = await createSession(token);
      }

      let file = null;
      let fileIds = [];

      if (req.body.filePath) {
        file = await uploadFile(token, String(req.body.filePath), { thinking });
        fileIds = [file.id];
      }

      const result = await chat(
        token,
        prompt,
        sessionId,
        parentMessageId,
        { thinking, search, fileIds }
      );

      return res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        model: 'DeepSeek',
        session_id: sessionId,
        message_id: result.message_id,
        parent_message_id: parentMessageId,
        thinking_enabled: thinking,
        search_enabled: search,
        file: file ? {
          id: file.id,
          name: file.name || path.basename(String(req.body.filePath)),
          status: file.status
        } : null,
        result: {
          reply: result.reply,
          thinking: result.thinking || null,
          search_results: result.search_results,
          references: result.references
        }
      });
    } catch (error) {
      return res.status(500).json({
        status: false,
        message: error.message || 'Error al consultar DeepSeek.'
      });
    }
  });

  app.get('/ai/deepseek/session', async (req, res) => {
    try {
      const token = readToken();

      if (!token) {
        return res.status(500).json({
          status: false,
          message: 'Token no configurado. Usa DS_TOKEN o crea token.txt.'
        });
      }

      const sessionId = await createSession(token);

      return res.json({
        status: true,
        session_id: sessionId
      });
    } catch (error) {
      return res.status(500).json({
        status: false,
        message: error.message || 'No se pudo crear la sesión.'
      });
    }
  });
};
