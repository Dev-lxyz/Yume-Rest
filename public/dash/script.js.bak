/* =========================================================
 *  Nexu's Light — Cliente REST (todo en un solo archivo)
 *  - Inyecta el CSS dinámicamente
 *  - Carga config desde /src/settings.json
 * ========================================================= */

/* ================== 1) INYECCIÓN DEL CSS ================== */
(function inyectarEstilos() {
  const CSS = `
:root {
  --bg: #07070d;
  --bg-2: #0d0d1a;
  --panel: rgba(255,255,255,0.025);
  --panel-2: rgba(255,255,255,0.05);
  --border: rgba(255,255,255,0.08);
  --border-strong: rgba(126,224,255,0.3);
  --text: #e8e8f2;
  --text-dim: #8a8aa0;
  --text-faint: #55556b;
  --accent: #7ee0ff;
  --accent-2: #a78bfa;
  --ok: #4ade80;
  --warn: #fbbf24;
  --err: #f87171;
  --get: #4ade80;
  --post: #fbbf24;
  --put: #38bdf8;
  --patch: #a78bfa;
  --delete: #f87171;
  --font-display: 'Bebas Neue', sans-serif;
  --font-mono: 'Syne Mono', monospace;
  --font-body: 'Syne', sans-serif;
  --radius: 10px;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: var(--font-body);
  background:
    radial-gradient(1200px 800px at 80% -10%, rgba(126,224,255,0.10), transparent 60%),
    radial-gradient(900px 600px at 0% 100%, rgba(167,139,250,0.10), transparent 60%),
    var(--bg);
  color: var(--text);
  min-height: 100vh;
  -webkit-font-smoothing: antialiased;
  font-size: 14px;
}

/* Layout */
.app {
  max-width: 1180px; margin: 0 auto;
  padding: 32px 20px;
  padding-bottom: calc(120px + env(safe-area-inset-bottom, 0px));
}
.app-header {
  display: flex; justify-content: space-between; align-items: center;
  padding-bottom: 24px; border-bottom: 1px solid var(--border);
  margin-bottom: 24px; flex-wrap: wrap; gap: 12px;
}
.brand { display: flex; align-items: center; gap: 14px; }
.brand-mark { font-size: 32px; filter: drop-shadow(0 0 12px rgba(126,224,255,0.5)); }
.brand-title {
  font-family: var(--font-display); font-size: 28px; letter-spacing: 2px; margin: 0;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.brand-sub {
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 3px;
  color: var(--text-dim); margin: 0;
}
.brand-meta {
  font-family: var(--font-mono); font-size: 11px;
  color: var(--text-faint); letter-spacing: 1px;
}

.layout { display: grid; grid-template-columns: 1fr 280px; gap: 20px; }
@media (max-width: 900px) {
  .layout { grid-template-columns: 1fr; }
  .history-card { order: 3; }
}
.builder { display: flex; flex-direction: column; gap: 16px; min-width: 0; }

/* URL bar */
.url-bar {
  display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: stretch;
  background: var(--panel); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 10px;
}
@media (max-width: 640px) { .url-bar { grid-template-columns: 1fr; } }
.method-tabs {
  display: flex; gap: 4px; background: var(--bg-2); padding: 4px;
  border-radius: 8px; overflow-x: auto;
}
.method-tab {
  font-family: var(--font-mono); font-size: 11px; font-weight: 700;
  letter-spacing: 0.5px; padding: 8px 10px; border: none; background: transparent;
  color: var(--text-dim); cursor: pointer; border-radius: 6px; transition: all .15s ease;
  white-space: nowrap;
}
.method-tab:hover { color: var(--text); background: var(--panel-2); }
.method-tab.is-active { background: var(--panel-2); }
.method-tab.is-active.method-get    { color: var(--get);    box-shadow: inset 0 0 0 1px var(--get); }
.method-tab.is-active.method-post   { color: var(--post);   box-shadow: inset 0 0 0 1px var(--post); }
.method-tab.is-active.method-put    { color: var(--put);    box-shadow: inset 0 0 0 1px var(--put); }
.method-tab.is-active.method-patch  { color: var(--patch);  box-shadow: inset 0 0 0 1px var(--patch); }
.method-tab.is-active.method-delete { color: var(--delete); box-shadow: inset 0 0 0 1px var(--delete); }
.url-input {
  font-family: var(--font-mono); font-size: 13px;
  background: var(--bg-2); border: 1px solid var(--border);
  color: var(--text); border-radius: 8px; padding: 0 14px;
  outline: none; transition: border-color .15s; min-width: 0; min-height: 40px;
}
.url-input:focus { border-color: var(--border-strong); }
.send-btn {
  font-family: var(--font-mono); font-weight: 700; font-size: 12px;
  letter-spacing: 1px; padding: 0 22px; border: none; border-radius: 8px;
  color: #07070d; background: linear-gradient(135deg, var(--accent), var(--accent-2));
  cursor: pointer; transition: transform .1s, box-shadow .2s;
  box-shadow: 0 0 24px rgba(126,224,255,0.3); min-height: 40px;
}
.send-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 0 32px rgba(126,224,255,0.5); }
.send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.spinner {
  display: inline-block; width: 12px; height: 12px;
  border: 2px solid rgba(7,7,13,0.3); border-top-color: #07070d;
  border-radius: 50%; animation: spin .7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* Cards */
.card { background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px; }
.card.is-disabled { opacity: 0.5; }
.card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.card-title {
  font-family: var(--font-display); font-size: 16px; letter-spacing: 2px;
  margin: 0; color: var(--text-dim);
}
.badge {
  font-family: var(--font-mono); font-size: 10px; padding: 2px 8px;
  border-radius: 20px; background: var(--panel-2); color: var(--text-dim); letter-spacing: 1px;
}
.btn-ghost {
  font-family: var(--font-mono); font-size: 11px; padding: 4px 10px;
  border: 1px solid var(--border); background: transparent; color: var(--text-dim);
  border-radius: 6px; cursor: pointer; transition: all .15s;
}
.btn-ghost:hover { color: var(--accent); border-color: var(--border-strong); }
.btn-x {
  background: transparent; border: none; color: var(--text-faint);
  font-size: 18px; cursor: pointer; line-height: 1; padding: 0 6px;
}
.btn-x:hover { color: var(--err); }

/* Headers */
.headers-list { display: flex; flex-direction: column; gap: 6px; }
.header-row { display: grid; grid-template-columns: auto 1fr 1.5fr auto; gap: 6px; align-items: center; }
.chk { accent-color: var(--accent); width: 14px; height: 14px; cursor: pointer; }
.input {
  font-family: var(--font-mono); font-size: 12px;
  background: var(--bg-2); border: 1px solid var(--border); color: var(--text);
  border-radius: 6px; padding: 8px 10px; outline: none; min-width: 0;
}
.input:focus { border-color: var(--border-strong); }

/* Body */
.textarea {
  width: 100%; font-family: var(--font-mono); font-size: 12.5px;
  background: var(--bg-2); border: 1px solid var(--border); color: var(--text);
  border-radius: 8px; padding: 12px; outline: none;
  resize: vertical; min-height: 140px; line-height: 1.5;
}
.textarea:focus { border-color: var(--border-strong); }

/* Response */
.response-card { min-height: 180px; }
.response-meta { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.status-pill {
  font-family: var(--font-mono); font-size: 11px; font-weight: 700;
  letter-spacing: 1px; padding: 4px 10px; border-radius: 6px;
}
.status-pill.s-ok   { background: rgba(74,222,128,0.15);  color: var(--ok); }
.status-pill.s-warn { background: rgba(251,191,36,0.15);  color: var(--warn); }
.status-pill.s-err  { background: rgba(248,113,113,0.15); color: var(--err); }
.meta-item { font-family: var(--font-mono); font-size: 11px; color: var(--text-dim); }
.response-body {
  font-family: var(--font-mono); font-size: 12.5px; line-height: 1.6;
  color: var(--text); background: var(--bg-2); border: 1px solid var(--border);
  border-radius: 8px; padding: 14px; margin: 0;
  max-height: 400px; overflow: auto; white-space: pre-wrap; word-break: break-word;
}
.empty-state, .empty {
  color: var(--text-faint); font-family: var(--font-mono); font-size: 12px;
  text-align: center; padding: 40px 20px; margin: 0;
}

/* Loading */
.loading {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  padding: 40px 0; font-family: var(--font-mono); font-size: 12px; color: var(--text-dim);
}
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); animation: bounce 1.2s infinite; }
.dot:nth-child(2) { animation-delay: 0.15s; }
.dot:nth-child(3) { animation-delay: 0.3s; }
@keyframes bounce {
  0%, 80%, 100% { opacity: 0.3; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-4px); }
}

/* History */
.history-card {
  position: sticky; top: 20px; align-self: start;
  max-height: calc(100vh - 160px);
  display: flex; flex-direction: column;
}
.history-list { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; }
.history-item {
  display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center;
  background: var(--bg-2); border: 1px solid var(--border); border-radius: 6px;
  padding: 8px 10px; cursor: pointer; text-align: left; color: var(--text);
  transition: border-color .15s; font-family: inherit;
}
.history-item:hover { border-color: var(--border-strong); }
.history-method { font-family: var(--font-mono); font-size: 9px; font-weight: 700; letter-spacing: 0.5px; }
.history-method.method-get    { color: var(--get); }
.history-method.method-post   { color: var(--post); }
.history-method.method-put    { color: var(--put); }
.history-method.method-patch  { color: var(--patch); }
.history-method.method-delete { color: var(--delete); }
.history-url {
  font-family: var(--font-mono); font-size: 11px; color: var(--text-dim);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;
}
.history-status { font-family: var(--font-mono); font-size: 10px; font-weight: 700; }
.history-status.s-ok  { color: var(--ok); }
.history-status.s-err { color: var(--err); }

/* Home View */
.home-view { display: flex; flex-direction: column; gap: 16px; }
.hero-card {
  position: relative;
  background: var(--panel); border: 1px solid var(--border);
  border-radius: var(--radius); overflow: hidden;
}
.hero-image-wrap { position: relative; }
.hero-image { width: 100%; max-height: 320px; object-fit: cover; display: block; }
.hero-overlay {
  position: absolute; top: 12px; right: 12px;
  display: flex; gap: 8px; align-items: center;
}
.hero-body { padding: 20px; }
.hero-title {
  font-family: var(--font-display); font-size: 32px; letter-spacing: 2px;
  margin: 0 0 4px;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  -webkit-background-clip: text; background-clip: text; color: transparent;
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
}
.version-badge {
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1px;
  padding: 2px 8px; border-radius: 20px;
  background: rgba(126,224,255,0.1); color: var(--accent);
  border: 1px solid rgba(126,224,255,0.3);
  -webkit-text-fill-color: initial; background-clip: initial;
}
.hero-desc {
  font-family: var(--font-body); font-size: 13.5px; line-height: 1.7;
  color: var(--text-dim); margin: 12px 0 0;
}
.status-badge {
  display: inline-flex; align-items: center; gap: 6px;
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1.5px;
  padding: 5px 10px; border-radius: 20px;
  background: rgba(74,222,128,0.12); color: var(--ok);
  border: 1px solid rgba(74,222,128,0.3);
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
}
.status-badge.s-err {
  background: rgba(248,113,113,0.12); color: var(--err);
  border-color: rgba(248,113,113,0.3);
}

/* Stats */
.stats-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;
}
.stat-card {
  background: var(--panel); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 14px;
  display: flex; flex-direction: column; gap: 4px; min-width: 0;
}
.stat-label {
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1px;
  color: var(--text-faint); text-transform: uppercase;
}
.stat-value {
  font-family: var(--font-mono); font-size: 14px; color: var(--text); font-weight: 700;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* Keys */
.keys-grid { display: flex; flex-direction: column; gap: 6px; }
.key-row {
  display: flex; justify-content: space-between; align-items: center;
  gap: 12px; padding: 10px 12px;
  background: var(--bg-2); border: 1px solid var(--border); border-radius: 8px;
}
.key-row.is-off { opacity: 0.4; }
.key-info { display: flex; align-items: center; gap: 8px; min-width: 0; }
.key-name {
  font-family: var(--font-mono); font-size: 12px; color: var(--text); font-weight: 700;
}
.key-tag {
  font-family: var(--font-mono); font-size: 9px; letter-spacing: 1px;
  padding: 1px 6px; border-radius: 4px; text-transform: uppercase;
}
.tag-free    { background: rgba(138,138,160,0.15); color: var(--text-dim); }
.tag-premium { background: rgba(167,139,250,0.15); color: var(--accent-2); }
.key-limit { font-family: var(--font-mono); font-size: 11px; color: var(--text-dim); white-space: nowrap; }

/* Links */
.links-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px;
}
.link-card {
  display: flex; justify-content: space-between; align-items: center;
  padding: 14px 16px;
  background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius);
  color: var(--text); text-decoration: none;
  transition: all .2s ease; font-family: var(--font-body); font-size: 13px;
}
.link-card:hover {
  border-color: var(--border-strong); background: var(--panel-2); transform: translateY(-1px);
}
.link-arrow { font-family: var(--font-mono); color: var(--accent); font-size: 16px; }

/* Colaboradores */
.colab-view { display: flex; flex-direction: column; gap: 16px; }
.section-head { padding: 4px 0; }
.section-title {
  font-family: var(--font-display); font-size: 28px; letter-spacing: 3px;
  margin: 0 0 4px; color: var(--text);
}
.section-sub {
  font-family: var(--font-mono); font-size: 11px; letter-spacing: 1.5px;
  color: var(--text-faint); margin: 0; text-transform: uppercase;
}
.colab-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px;
}
.colab-card {
  display: flex; align-items: center; gap: 14px; padding: 16px;
  background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius);
  color: var(--text); text-decoration: none; transition: all .2s ease;
}
.colab-card:hover {
  border-color: var(--border-strong); background: var(--panel-2);
  transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.3);
}
.colab-avatar {
  width: 56px; height: 56px; border-radius: 50%;
  border: 2px solid var(--border-strong); object-fit: cover;
  flex-shrink: 0; background: var(--bg-2);
}
.colab-body { flex: 1; min-width: 0; }
.colab-name {
  font-family: var(--font-display); font-size: 20px; letter-spacing: 1.5px;
  margin: 0 0 2px; color: var(--text);
}
.colab-type {
  font-family: var(--font-mono); font-size: 11px; color: var(--text-dim); margin: 0;
}
.colab-link {
  font-family: var(--font-mono); font-size: 10px; color: var(--text-faint);
  display: block; margin-top: 6px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* Bottom Nav */
.bottom-nav {
  position: fixed; bottom: 0; left: 0; right: 0; z-index: 100;
  background: rgba(7,7,13,0.92);
  backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
  border-top: 1px solid var(--border);
  padding: 6px 12px calc(6px + env(safe-area-inset-bottom, 0px));
}
.bottom-nav-inner {
  display: flex; justify-content: center; gap: 4px; max-width: 480px; margin: 0 auto;
}
.bottom-nav-item {
  flex: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 3px; padding: 8px 6px 6px; border: none; background: transparent;
  color: var(--text-dim); cursor: pointer; border-radius: 10px;
  transition: all .2s ease; position: relative; font-family: var(--font-mono); overflow: hidden;
}
.bottom-nav-item:hover { color: var(--text); background: var(--panel); }
.bottom-nav-item.is-active { color: var(--accent); }
.bottom-nav-item.is-active::before {
  content: ''; position: absolute; top: 0; left: 50%; transform: translateX(-50%);
  width: 28px; height: 2px;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  border-radius: 2px; box-shadow: 0 0 10px var(--accent);
}
.nav-icon { font-size: 18px; line-height: 1; }
.nav-label {
  text-transform: uppercase; font-size: 9px; letter-spacing: 0.5px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%;
}

/* Pantallas de carga/error */
.loading-screen { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
.error-screen {
  max-width: 480px; margin: 60px auto; padding: 24px;
  background: var(--panel); border: 1px solid rgba(248,113,113,0.3);
  border-radius: var(--radius); text-align: center;
}
.error-screen h2 {
  font-family: var(--font-display); font-size: 24px; letter-spacing: 2px;
  color: var(--err); margin: 0 0 12px;
}
.error-screen p {
  font-family: var(--font-mono); font-size: 12px; color: var(--text-dim); margin: 6px 0;
}
.error-screen .error-help { color: var(--text-faint); margin-bottom: 16px; }

/* Scrollbar */
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 4px; }
`;

  const style = document.createElement('style');
  style.id = 'nexu-light-styles';
  style.textContent = CSS;
  document.head.appendChild(style);
})();

/* ================== 2) APLICACIÓN REACT ================== */
const { useState, useEffect, useCallback } = React;
const h = React.createElement;

/* ---------- Constantes ---------- */
const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const CLAVE_HISTORIAL = 'nexu_api_history_v1';
const RUTA_CONFIG = '/src/settings.json';
const TABS = [
  { id: 'home',          label: 'Home',          icon: '🏠' },
  { id: 'endpoints',     label: 'Endpoints',     icon: '⚡' },
  { id: 'colaboradores', label: 'Colaboradores', icon: '👥' },
];

const uid = () => Math.random().toString(36).slice(2, 9);
const headersIniciales = () => [
  { id: uid(), key: 'Content-Type', value: 'application/json', enabled: true },
];

/* ---------- Header ---------- */
const Header = () => h('header', { className: 'app-header' },
  h('div', { className: 'brand' },
    h('span', { className: 'brand-mark' }, '🥢'),
    h('div', null,
      h('h1', { className: 'brand-title' }, "Nexu's Light"),
      h('p', { className: 'brand-sub' }, 'REST API CLIENT')
    )
  ),
  h('div', { className: 'brand-meta' }, "by Miku Sakura & I'm Shadow")
);

/* ---------- Bottom Nav ---------- */
const BottomNav = ({ vista, setVista }) => h('nav', { className: 'bottom-nav', role: 'tablist' },
  h('div', { className: 'bottom-nav-inner' },
    TABS.map(t => h('button', {
      key: t.id, type: 'button', role: 'tab',
      'aria-selected': vista === t.id,
      className: 'bottom-nav-item' + (vista === t.id ? ' is-active' : ''),
      onClick: () => setVista(t.id),
    },
      h('span', { className: 'nav-icon' }, t.icon),
      h('span', { className: 'nav-label' }, t.label)
    ))
  )
);

/* ---------- Vista Home ---------- */
const HomeView = ({ config }) => {
  const stats = [
    { label: 'Creator',       value: config.apiSettings.creator, icon: '👤' },
    { label: 'API Key',       value: config.apiSettings.key,     icon: '🔑' },
    { label: 'Límite diario', value: config.apiSettings.limit.toLocaleString(), icon: '📊' },
    { label: 'Count',         value: config.apiSettings.count,   icon: '🆔' },
  ];

  return h('section', { className: 'home-view' },
    h('div', { className: 'hero-card' },
      h('div', { className: 'hero-image-wrap' },
        h('img', { className: 'hero-image', src: config.header.imageSrc, alt: 'Nexu Light' }),
        h('div', { className: 'hero-overlay' },
          h('span', {
            className: 'status-badge ' + (config.header.status === 'ONLINE' ? 's-ok' : 's-err'),
          }, '● ' + config.header.status)
        )
      ),
      h('div', { className: 'hero-body' },
        h('h2', { className: 'hero-title' },
          config.name,
          h('span', { className: 'version-badge' }, config.version)
        ),
        h('p', { className: 'hero-desc' }, config.description)
      )
    ),
    h('div', { className: 'stats-grid' },
      stats.map(s => h('div', { key: s.label, className: 'stat-card' },
        h('span', { className: 'stat-label' }, s.icon + ' ' + s.label),
        h('span', { className: 'stat-value', title: s.value }, s.value)
      ))
    ),
    h('div', { className: 'card' },
      h('div', { className: 'card-header' },
        h('h3', { className: 'card-title' }, 'Access Keys'),
        h('span', { className: 'badge' }, config.apiSettings.requireApikey ? 'REQUIRED' : 'FREE')
      ),
      h('div', { className: 'keys-grid' },
        Object.entries(config.apiSettings.apikey).map(([k, d]) =>
          h('div', { key: k, className: 'key-row' + (d.enabled ? '' : ' is-off') },
            h('div', { className: 'key-info' },
              h('span', { className: 'key-name' }, d.name || k),
              h('span', {
                className: 'key-tag ' + (d.category === 'premium' ? 'tag-premium' : 'tag-free'),
              }, d.category || 'free')
            ),
            h('span', { className: 'key-limit' }, d.rateLimit)
          )
        )
      )
    ),
    h('div', { className: 'links-grid' },
      config.links.map(l => h('a', {
        key: l.name, className: 'link-card',
        href: l.url, target: '_blank', rel: 'noopener noreferrer',
      },
        h('span', { className: 'link-name' }, l.name),
        h('span', { className: 'link-arrow' }, '↗')
      ))
    )
  );
};

/* ---------- Vista Colaboradores ---------- */
const ColaboradoresView = ({ config }) => h('section', { className: 'colab-view' },
  h('div', { className: 'section-head' },
    h('h2', { className: 'section-title' }, 'COLABORADORES'),
    h('p', { className: 'section-sub' }, "The team behind Nexu's Light API")
  ),
  h('div', { className: 'colab-grid' },
    config.colaborador.map(p => h('a', {
      key: p.name, className: 'colab-card',
      href: p.redes, target: '_blank', rel: 'noopener noreferrer',
    },
      h('img', { className: 'colab-avatar', src: p.icon, alt: p.name }),
      h('div', { className: 'colab-body' },
        h('h3', { className: 'colab-name' }, p.name),
        h('p', { className: 'colab-type' }, p.type),
        h('span', { className: 'colab-link' }, p.redes.replace('https://', ''))
      )
    ))
  )
);

/* ---------- Tabs de método ---------- */
const MethodTabs = ({ value, onChange }) => h('div', { className: 'method-tabs' },
  METODOS.map(m => h('button', {
    key: m, type: 'button',
    className: `method-tab method-${m.toLowerCase()}${value === m ? ' is-active' : ''}`,
    onClick: () => onChange(m),
  }, m))
);

/* ---------- Editor de Headers ---------- */
const HeadersEditor = ({ headers, setHeaders }) => {
  const update = (id, patch) => setHeaders(headers.map(x => x.id === id ? { ...x, ...patch } : x));
  const remove = id => setHeaders(headers.filter(x => x.id !== id));
  const add = () => setHeaders([...headers, { id: uid(), key: '', value: '', enabled: true }]);

  return h('div', { className: 'card' },
    h('div', { className: 'card-header' },
      h('h3', { className: 'card-title' }, 'Headers'),
      h('button', { className: 'btn-ghost', onClick: add, type: 'button' }, '+ Add')
    ),
    h('div', { className: 'headers-list' },
      headers.length === 0 && h('p', { className: 'empty' }, 'Sin headers'),
      headers.map(r => h('div', { className: 'header-row', key: r.id },
        h('input', {
          type: 'checkbox', className: 'chk', checked: r.enabled,
          onChange: e => update(r.id, { enabled: e.target.checked }),
        }),
        h('input', {
          className: 'input', placeholder: 'Key', value: r.key,
          onChange: e => update(r.id, { key: e.target.value }),
        }),
        h('input', {
          className: 'input', placeholder: 'Value', value: r.value,
          onChange: e => update(r.id, { value: e.target.value }),
        }),
        h('button', { className: 'btn-x', onClick: () => remove(r.id), type: 'button' }, '×')
      ))
    )
  );
};

/* ---------- Editor de Body ---------- */
const BodyEditor = ({ body, setBody, metodo }) => {
  const off = metodo === 'GET';
  return h('div', { className: 'card' + (off ? ' is-disabled' : '') },
    h('div', { className: 'card-header' },
      h('h3', { className: 'card-title' }, 'Body'),
      h('span', { className: 'badge' }, 'JSON')
    ),
    h('textarea', {
      className: 'textarea', value: body, spellCheck: false,
      onChange: e => setBody(e.target.value),
      placeholder: off ? 'GET no envía body' : '{ "hello": "world" }',
      disabled: off,
    })
  );
};

/* ---------- Visor de respuesta ---------- */
const ResponseViewer = ({ respuesta, cargando }) => {
  if (cargando) return h('div', { className: 'card response-card' },
    h('div', { className: 'loading' },
      h('span', { className: 'dot' }), h('span', { className: 'dot' }),
      h('span', { className: 'dot' }), h('span', null, 'Enviando...')
    )
  );
  if (!respuesta) return h('div', { className: 'card response-card' },
    h('div', { className: 'empty-state' }, 'La respuesta aparecerá aquí ✨')
  );

  const { status, statusText, ms, size, data } = respuesta;
  const cls = status === 0 ? 's-err' : status < 300 ? 's-ok' : status < 400 ? 's-warn' : 's-err';
  let texto;
  try { texto = typeof data === 'string' ? data : JSON.stringify(data, null, 2); }
  catch { texto = String(data); }

  return h('div', { className: 'card response-card' },
    h('div', { className: 'response-meta' },
      h('span', { className: 'status-pill ' + cls }, status === 0 ? 'ERR' : `${status} ${statusText}`),
      h('span', { className: 'meta-item' }, `${ms} ms`),
      h('span', { className: 'meta-item' }, `${size} B`)
    ),
    h('pre', { className: 'response-body' }, texto)
  );
};

/* ---------- Panel de historial ---------- */
const HistoryPanel = ({ historial, setHistorial, onPick }) => h('aside', { className: 'card history-card' },
  h('div', { className: 'card-header' },
    h('h3', { className: 'card-title' }, 'History'),
    historial.length > 0 && h('button', {
      className: 'btn-ghost', onClick: () => setHistorial([]),
    }, 'Clear')
  ),
  h('div', { className: 'history-list' },
    historial.length === 0 && h('p', { className: 'empty' }, 'Aún no hay peticiones'),
    historial.map(item => h('button', {
      key: item.id, className: 'history-item', type: 'button',
      onClick: () => onPick(item),
    },
      h('div', { className: 'history-method method-' + item.method.toLowerCase() }, item.method),
      h('div', { className: 'history-url' }, item.url),
      h('div', { className: 'history-status ' + (item.status < 400 ? 's-ok' : 's-err') }, item.status)
    ))
  )
);

/* =========================================================
 *  APP PRINCIPAL
 * ========================================================= */
function App() {
  /* Config desde settings.json */
  const [config, setConfig] = useState(null);
  const [errorConfig, setErrorConfig] = useState(null);

  /* Navegación */
  const [vista, setVista] = useState('home');

  /* Estado del cliente REST */
  const [metodo, setMetodo] = useState('GET');
  const [url, setUrl] = useState('');
  const [headers, setHeaders] = useState(headersIniciales);
  const [body, setBody] = useState('');
  const [cargando, setCargando] = useState(false);
  const [respuesta, setRespuesta] = useState(null);
  const [historial, setHistorial] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CLAVE_HISTORIAL)) || []; }
    catch { return []; }
  });

  /* Descarga config al montar */
  useEffect(() => {
    fetch(RUTA_CONFIG)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(setConfig)
      .catch(e => setErrorConfig(e.message));
  }, []);

  /* Persistencia del historial */
  useEffect(() => {
    try { localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial.slice(0, 30))); } catch {}
  }, [historial]);

  /* Envía la petición */
  const enviar = useCallback(async () => {
    if (!url.trim() || cargando) return;
    setCargando(true);
    setRespuesta(null);
    const inicio = performance.now();

    const reqHeaders = {};
    headers.forEach(x => { if (x.enabled && x.key.trim()) reqHeaders[x.key.trim()] = x.value; });

    const opt = { method: metodo, url: url.trim(), headers: reqHeaders, validateStatus: () => true };

    if (!['GET', 'HEAD'].includes(metodo) && body.trim()) {
      try { opt.data = JSON.parse(body); }
      catch { opt.data = body; }
    }

    try {
      const res = await axios(opt);
      const ms = Math.round(performance.now() - inicio);
      let size = 0;
      try { size = JSON.stringify(res.data)?.length || 0; } catch {}

      setRespuesta({ status: res.status, statusText: res.statusText || '', ms, size, data: res.data });

      setHistorial(prev => [
        { id: uid(), method: metodo, url: url.trim(), body, headers, at: Date.now(), status: res.status },
        ...prev,
      ].slice(0, 30));
    } catch (err) {
      setRespuesta({
        status: 0,
        statusText: 'Error de red',
        ms: Math.round(performance.now() - inicio),
        size: 0,
        data: { error: err.message },
      });
    } finally {
      setCargando(false);
    }
  }, [url, metodo, headers, body, cargando]);

  /* Ctrl/Cmd + Enter para enviar */
  useEffect(() => {
    const onKey = e => {
      if (vista !== 'endpoints') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); enviar(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enviar, vista]);

  /* Pantalla: cargando config */
  if (!config && !errorConfig) return h('div', { className: 'app' },
    h(Header),
    h('div', { className: 'loading-screen' },
      h('div', { className: 'loading' },
        h('span', { className: 'dot' }), h('span', { className: 'dot' }),
        h('span', { className: 'dot' }), h('span', null, 'Cargando configuración...')
      )
    )
  );

  /* Pantalla: error al cargar config */
  if (errorConfig) return h('div', { className: 'app' },
    h(Header),
    h('div', { className: 'error-screen' },
      h('h2', null, '⚠️ Error al cargar'),
      h('p', null, errorConfig),
      h('p', { className: 'error-help' }, 'Verifica que /src/settings.json exista y sea accesible.'),
      h('button', { className: 'btn-ghost', onClick: () => location.reload() }, 'Reintentar')
    )
  );

  /* Render normal */
  return h('div', { className: 'app' },
    h(Header),
    h('main', { className: 'main-content' },
      vista === 'home' && h(HomeView, { config }),
      vista === 'endpoints' && h('div', { className: 'layout' },
        h('section', { className: 'builder' },
          h('div', { className: 'url-bar' },
            h(MethodTabs, { value: metodo, onChange: setMetodo }),
            h('input', {
              className: 'url-input', value: url,
              onChange: e => setUrl(e.target.value),
              placeholder: 'https://tu-api.com/endpoint',
              spellCheck: false,
            }),
            h('button', {
              className: 'send-btn', onClick: enviar,
              disabled: cargando || !url.trim(),
            }, cargando ? h('span', { className: 'spinner' }) : 'Send ↵')
          ),
          h(HeadersEditor, { headers, setHeaders }),
          h(BodyEditor, { body, setBody, metodo }),
          h(ResponseViewer, { respuesta, cargando })
        ),
        h(HistoryPanel, {
          historial, setHistorial,
          onPick: item => {
            setMetodo(item.method);
            setUrl(item.url);
            setBody(item.body || '');
            setHeaders(item.headers?.length ? item.headers : headersIniciales());
          },
        })
      ),
      vista === 'colaboradores' && h(ColaboradoresView, { config })
    ),
    h(BottomNav, { vista, setVista })
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));