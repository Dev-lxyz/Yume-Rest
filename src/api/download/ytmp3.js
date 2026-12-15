'use strict';

const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; Object.assign(this, extra); }
}

const proxiesFromEnv = (...names) => {
  for (const n of names) {
    const list = String(process.env[n] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length) return list;
  }
  return [];
};

class ProxyAgent extends https.Agent {
  constructor(proxy) { super({ keepAlive: false }); this.proxy = new URL(proxy); }
  createConnection(options, callback) {
    const p = this.proxy;
    const host = options.host || options.hostname;
    const port = options.port || 443;
    const headers = { host: `${host}:${port}` };
    if (p.username) headers['proxy-authorization'] = `Basic ${Buffer.from(`${decodeURIComponent(p.username)}:${decodeURIComponent(p.password)}`).toString('base64')}`;
    const req = (p.protocol === 'https:' ? https : http).request({
      host: p.hostname, port: p.port || (p.protocol === 'https:' ? 443 : 80), method: 'CONNECT', path: `${host}:${port}`, headers, timeout: 15000,
    });
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) { socket.destroy(); callback(new Error(`Proxy CONNECT ${res.statusCode}`)); return; }
      const t = tls.connect({ socket, servername: host }, () => callback(null, t));
      t.on('error', callback);
    });
    req.on('error', callback);
    req.on('timeout', () => req.destroy(new Error('Proxy timeout')));
    req.end();
  }
}

function proxyFetch(url, { method = 'GET', headers = {}, body = null, proxy, timeout = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(u, { method, headers: { 'accept-encoding': 'identity', ...headers }, agent: new ProxyAgent(proxy), timeout }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({
          status: res.statusCode,
          headers: { get: (k) => { const v = res.headers[String(k).toLowerCase()]; return Array.isArray(v) ? v.join(', ') : v ?? null; } },
          text: async () => buf.toString('utf8'),
        });
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { const e = new Error('Request timeout'); e.name = 'TimeoutError'; req.destroy(e); });
    if (body) req.write(body);
    req.end();
  });
}

const BASE = 'https://api.saveyt.net';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const BUDGET_MS = 52_000;
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class YtdlError extends Error {
  constructor(message, kind = 'upstream', code = null) { super(message); this.kind = kind; this.code = code; }
}

function normalizeYoutubeUrl(input) {
  let u;
  try { u = new URL(String(input).trim()); } catch { throw new HttpError(400, 'url is not a valid URL.'); }
  if (!['http:', 'https:'].includes(u.protocol) || !YT_HOSTS.has(u.hostname.toLowerCase())) {
    throw new HttpError(400, 'url must be a YouTube link (youtube.com, music.youtube.com, youtu.be).');
  }
  return u.toString();
}

const MAX_TRIES = 4;
const WEB_PROXY = 'https://uncors.netlify.app/?destination=';
const extraProxies = [];
const configuredProxies = () => (extraProxies.length ? extraProxies : proxiesFromEnv('YTDL_PROXIES', 'UNWATERMARK_PROXIES'));
const ROTATE_KINDS = new Set(['busy', 'upstream', 'network']);

const describe = (res, body) => [
  `HTTP ${res.status}`,
  res.headers.get('retry-after') ? `retry-after=${res.headers.get('retry-after')}` : '',
  res.headers.get('server') ? `server=${res.headers.get('server')}` : '',
  res.headers.get('cf-ray') ? 'cf-ray=yes' : '',
  body ? `body=${JSON.stringify(body.slice(0, 160))}` : '',
].filter(Boolean).join(', ');

async function request(method, p, { auth, json, what, deadline, route }) {
  const { proxy = null, web = false, maxTries = MAX_TRIES } = route ?? {};
  const via = proxy || web;
  for (let attempt = 1; ; attempt++) {
    const left = deadline - Date.now();
    if (left < 1500) throw new YtdlError(`${what}: out of time`, 'timeout');
    let res;
    try {
      const init = {
        method,
        headers: {
          'user-agent': UA,
          origin: 'https://saveyt.net',
          referer: 'https://saveyt.net/',
          accept: 'application/json, text/plain, */*',
          ...(json ? { 'content-type': 'application/json' } : {}),
          ...(auth ? { authorization: `Bearer ${auth}` } : {}),
        },
        ...(json ? { body: JSON.stringify(json) } : {}),
      };
      const ms = Math.min(20_000, left);
      res = proxy
        ? await proxyFetch(BASE + p, { ...init, proxy, timeout: ms })
        : await fetch((web ? WEB_PROXY : '') + BASE + p, { ...init, signal: AbortSignal.timeout(ms) });
    } catch (e) {
      const timedOut = e.name === 'TimeoutError';
      throw new YtdlError(`${what}: ${timedOut ? 'request timed out' : `network error (${e.message})`}${via ? ' [via proxy]' : ''}`, timedOut && !via ? 'timeout' : 'network');
    }

    if (res.status === 200) {
      const raw = await res.text();
      try { return raw ? JSON.parse(raw) : {}; } catch { throw new YtdlError(`${what}: response is not JSON`); }
    }
    const body = (await res.text().catch(() => '')).slice(0, 300);
    if ([429, 502, 503].includes(res.status)) {
      const ra = Number(res.headers.get('retry-after'));
      const wait = (Number.isFinite(ra) && ra > 0 ? ra : 3 * attempt) * 1000;
      if (attempt >= maxTries || deadline - Date.now() < wait + 1500) {
        throw new YtdlError(`${what}: upstream busy (${describe(res, body)}, attempts=${attempt})`, 'busy');
      }
      await sleep(wait);
      continue;
    }
    throw new YtdlError(`${what} failed: ${describe(res, body)}`);
  }
}

async function pollJob(jobId, token, deadline, route, { untilDownload = false } = {}) {
  for (;;) {
    const d = await request('GET', `/jobs/${encodeURIComponent(jobId)}`, { auth: token, what: 'job', deadline, route });
    if (d.status === 'FAILED') throw new YtdlError(`job failed: ${d.errorCode ?? ''} ${d.error ?? ''}`.trim(), 'job', d.errorCode ?? null);
    if (d.status === 'SUCCESS' && (!untilDownload || d.downloadUrl)) return d;
    if (deadline - Date.now() < 3500) throw new YtdlError(`job still ${d.status ?? 'pending'} (${d.progress ?? 0}%)`, 'timeout');
    await sleep(2000);
  }
}

function buildOptions(result) {
  const opts = [];
  for (const f of result.formats ?? []) {
    opts.push({ key: f.label, type: 'video', formatId: f.id, label: f.label, extension: f.extension, fps: f.fps ?? null, filesizeBytes: f.filesizeApprox ?? null, audioOnly: false, audioFormat: null, shownOnSite: true });
  }
  for (const f of result.m4aAudioFormats ?? []) {
    opts.push({ key: 'm4a', type: 'audio', formatId: f.id, label: `M4A ${f.label}`, extension: 'm4a', bitrateKbps: f.bitrate ?? null, filesizeBytes: f.filesizeApprox ?? null, audioOnly: true, audioFormat: 'm4a', shownOnSite: true });
  }
  const vbr = result.mp3VbrFormat;
  if (vbr) {
    opts.push({ key: 'mp3-vbr', type: 'audio', formatId: vbr.id, label: vbr.label, extension: 'mp3', filesizeBytes: vbr.filesizeApprox ?? null, audioOnly: true, audioFormat: 'mp3', shownOnSite: true });
  }
  for (const f of result.audioFormats ?? []) {
    opts.push({ key: `mp3-${Math.trunc(f.bitrate)}`, type: 'audio', formatId: f.id, label: `MP3 ${f.label} (CBR, legacy tier)`, extension: 'mp3', bitrateKbps: f.bitrate ?? null, filesizeBytes: f.filesizeApprox ?? null, audioOnly: true, audioFormat: 'm4a', shownOnSite: false });
  }
  return opts;
}

async function analyzeVia(url, deadline, route) {
  const { token } = await request('GET', '/session', { what: 'session', deadline, route });
  if (!token) throw new YtdlError('session token is empty');
  const { jobId } = await request('POST', '/analyze', { auth: token, json: { url }, what: 'analyze', deadline, route });
  if (!jobId) throw new YtdlError('analyze returned no jobId');
  const d = await pollJob(jobId, token, deadline, route);
  const raw = d.result;
  if (!raw) throw new YtdlError('analysis returned no result');
  const video = Object.fromEntries(['videoId', 'title', 'duration', 'liveStatus', 'thumbnail'].map((k) => [k, raw[k] ?? null]));
  return { video, options: buildOptions(raw), ctx: { token, jobId, route: { proxy: route.proxy, web: route.web } } };
}

async function analyzeVideo(url, deadline = Date.now() + BUDGET_MS) {
  const routes = [{}, { web: true }, ...configuredProxies().map((proxy) => ({ proxy }))];
  let last = null;
  for (let i = 0; i < routes.length; i++) {
    if (i > 0 && deadline - Date.now() < 6000) break;
    const more = i < routes.length - 1;
    const route = { ...routes[i], maxTries: more ? 1 : MAX_TRIES };
    try {
      return await analyzeVia(url, deadline, route);
    } catch (e) {
      if (!(e instanceof YtdlError) || !ROTATE_KINDS.has(e.kind)) throw e;
      if (i > 0) e.message += ` [route ${i}/${routes.length - 1}${route.web ? ' web' : ''}]`;
      last = e;
    }
  }
  throw last;
}

async function requestDownload({ token, jobId, route }, opt, deadline = Date.now() + BUDGET_MS) {
  const payload = { jobId, formatId: opt.formatId, audioOnly: opt.audioOnly };
  if (opt.audioFormat) payload.audioFormat = opt.audioFormat;
  const resp = await request('POST', '/download', { auth: token, json: payload, what: 'download', deadline, route: { ...route, maxTries: MAX_TRIES } });
  const d = await pollJob(resp.jobId ?? jobId, token, deadline, route, { untilDownload: true });
  if (!d.downloadUrl) throw new YtdlError('downloadUrl missing from the final job');
  return d.downloadUrl;
}

module.exports = function (app) {
  app.get('/dl/ytmp3', async (req, res) => {
    try {
      const { url, format = 'm4a', timeout } = req.query;
      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url= (URL de YouTube)'
        });
      }

      const targetUrl = normalizeYoutubeUrl(url);
      const deadline = Date.now() + (Number(timeout) || 120) * 1000;

      const { video, options, ctx } = await analyzeVideo(targetUrl, deadline);

      // Si no se pasa ?format=, devolvemos solo info + lista de formatos
      if (!format || format === 'list') {
        return res.json({
          status: true,
          video,
          options
        });
      }

      const opt = options.find((o) => o.key === format);
      if (!opt) {
        return res.status(400).json({
          status: false,
          message: `format "${format}" no está disponible. Opciones: ${options.map((o) => o.key).join(', ')}`
        });
      }

      const downloadUrl = await requestDownload(ctx, opt, deadline);

      return res.json({
        status: true,
        video,
        option: opt,
        downloadUrl
      });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : (err.kind === 'timeout' ? 504 : err.kind === 'busy' ? 503 : err.kind === 'job' ? 422 : 500);
      return res.status(status).json({
        status: false,
        message: err.message || 'Terjadi kesalahan'
      });
    }
  });
};