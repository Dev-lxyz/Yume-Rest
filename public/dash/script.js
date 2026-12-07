/* =========================================================
 *  Nexu's Light — Cliente REST (un solo archivo)
 *  - CSS inyectado con temas light/dark
 *  - Config desde /src/settings.json
 *  - Endpoints desde /src/endpoint.json
 *  - Fix de baseUrl inválido → usa window.location.origin
 *  - JSON syntax highlighting + copy URL + open URL
 * ========================================================= */

/* ================== 0) TEMA INICIAL ================== */
(function aplicarTemaInicial() {
  let tema = 'light';
  try { tema = localStorage.getItem('nexu_api_theme') || 'light'; } catch {}
  document.documentElement.setAttribute('data-theme', tema);
})();

/* ================== 1) INYECCIÓN DEL CSS ================== */
(function inyectarEstilos() {
  const CSS = `
:root, [data-theme="light"] {
  --bg-gradient:
    radial-gradient(1200px 800px at 80% -10%, rgba(126,224,255,0.35), transparent 60%),
    radial-gradient(900px 600px at 0% 100%, rgba(167,139,250,0.20), transparent 60%),
    linear-gradient(180deg, #e0f9ff 0%, #eefaff 45%, #ffffff 100%);
  --bg-2: #ffffff;
  --panel: rgba(255,255,255,0.72);
  --panel-2: rgba(230,248,255,0.95);
  --border: rgba(2,60,90,0.10);
  --border-strong: rgba(2,132,199,0.45);
  --text: #0f172a;
  --text-dim: #475569;
  --text-faint: #94a3b8;
  --accent: #0284c7;
  --accent-2: #7c3aed;
  --ok: #16a34a;
  --warn: #d97706;
  --err: #dc2626;
  --get: #16a34a; --post: #ca8a04; --put: #0284c7; --patch: #7c3aed; --delete: #dc2626;
  --btn-fg: #ffffff;
  --shadow-card: 0 1px 3px rgba(2,60,90,0.06);
  --shadow-pop:  0 8px 24px rgba(2,60,90,0.12);
  --nav-bg: rgba(255,255,255,0.92);
  --scroll: rgba(2,132,199,0.35);

  /* JSON colors (light) */
  --json-key: #8b5cf6;
  --json-string: #16a34a;
  --json-number: #ea580c;
  --json-boolean: #db2777;
  --json-null: #94a3b8;
}
[data-theme="dark"] {
  --bg-gradient:
    radial-gradient(1200px 800px at 80% -10%, rgba(126,224,255,0.10), transparent 60%),
    radial-gradient(900px 600px at 0% 100%, rgba(167,139,250,0.10), transparent 60%),
    #07070d;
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
  --ok: #4ade80; --warn: #fbbf24; --err: #f87171;
  --get: #4ade80; --post: #fbbf24; --put: #38bdf8; --patch: #a78bfa; --delete: #f87171;
  --btn-fg: #07070d;
  --shadow-card: none;
  --shadow-pop:  0 8px 24px rgba(0,0,0,0.3);
  --nav-bg: rgba(7,7,13,0.92);
  --scroll: rgba(126,224,255,0.35);

  /* JSON colors (dark) */
  --json-key: #a78bfa;
  --json-string: #86efac;
  --json-number: #fbbf24;
  --json-boolean: #f472b6;
  --json-null: #64748b;
}

:root {
  --font-display: 'Bebas Neue', sans-serif;
  --font-mono: 'Syne Mono', monospace;
  --font-body: 'Syne', sans-serif;
  --radius: 10px;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: var(--font-body);
  background: var(--bg-gradient);
  background-attachment: fixed;
  color: var(--text);
  min-height: 100vh;
  -webkit-font-smoothing: antialiased;
  font-size: 14px;
  transition: background .35s ease, color .35s ease;
}

/* LAYOUT */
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
.header-right { display: flex; align-items: center; gap: 12px; }
.brand-meta {
  font-family: var(--font-mono); font-size: 11px;
  color: var(--text-faint); letter-spacing: 1px;
}
.theme-toggle {
  background: var(--panel); border: 1px solid var(--border); color: var(--text);
  width: 40px; height: 40px; border-radius: 50%; cursor: pointer; font-size: 18px;
  display: flex; align-items: center; justify-content: center;
  transition: all .2s ease; box-shadow: var(--shadow-card);
}
.theme-toggle:hover {
  border-color: var(--border-strong); background: var(--panel-2);
  transform: rotate(20deg) scale(1.05);
}

/* CARDS BASE */
.card {
  background: var(--panel); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 14px;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
}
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

/* HOME */
.home-view { display: flex; flex-direction: column; gap: 16px; }
.hero-card {
  position: relative;
  background: var(--panel); border: 1px solid var(--border);
  border-radius: var(--radius); overflow: hidden;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
}
.hero-image-wrap { position: relative; }
.hero-image { width: 100%; max-height: 320px; object-fit: cover; display: block; }
.hero-overlay {
  position: absolute; top: 12px; right: 12px; display: flex; gap: 8px; align-items: center;
}
.hero-body { padding: 20px; }
.hero-title {
  font-family: var(--font-display); font-size: 32px; letter-spacing: 2px; margin: 0 0 4px;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  -webkit-background-clip: text; background-clip: text; color: transparent;
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
}
.version-badge {
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1px;
  padding: 2px 8px; border-radius: 20px;
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  color: var(--accent);
  border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  -webkit-text-fill-color: initial; background-clip: initial;
}
.hero-desc {
  font-family: var(--font-body); font-size: 13.5px; line-height: 1.7;
  color: var(--text-dim); margin: 12px 0 0;
}
.status-badge {
  display: inline-flex; align-items: center; gap: 6px;
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1.5px; font-weight: 700;
  padding: 5px 10px; border-radius: 20px;
  background: color-mix(in srgb, var(--ok) 20%, transparent);
  color: var(--ok);
  border: 1px solid color-mix(in srgb, var(--ok) 40%, transparent);
  backdrop-filter: blur(8px);
}
.status-badge.s-err {
  background: color-mix(in srgb, var(--err) 20%, transparent);
  color: var(--err);
  border-color: color-mix(in srgb, var(--err) 40%, transparent);
}
.stats-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;
}
.stat-card {
  background: var(--panel); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 14px;
  display: flex; flex-direction: column; gap: 4px; min-width: 0;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
}
.stat-label {
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1px;
  color: var(--text-faint); text-transform: uppercase;
}
.stat-value {
  font-family: var(--font-mono); font-size: 14px; color: var(--text); font-weight: 700;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.links-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px;
}
.link-card {
  display: flex; justify-content: space-between; align-items: center;
  padding: 14px 16px;
  background: var(--panel); border: 1px solid var(--border); border-radius: var(--radius);
  color: var(--text); text-decoration: none;
  transition: all .2s ease; font-family: var(--font-body); font-size: 13px;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
}
.link-card:hover {
  border-color: var(--border-strong); background: var(--panel-2); transform: translateY(-1px);
}
.link-arrow { font-family: var(--font-mono); color: var(--accent); font-size: 16px; }

/* COLABORADORES */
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
  box-shadow: var(--shadow-card); backdrop-filter: blur(8px);
}
.colab-card:hover {
  border-color: var(--border-strong); background: var(--panel-2);
  transform: translateY(-2px); box-shadow: var(--shadow-pop);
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
.colab-type { font-family: var(--font-mono); font-size: 11px; color: var(--text-dim); margin: 0; }
.colab-link {
  font-family: var(--font-mono); font-size: 10px; color: var(--text-faint);
  display: block; margin-top: 6px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* ================== ENDPOINTS VIEW ================== */
.endpoints-view { display: flex; flex-direction: column; gap: 16px; }

.endpoints-header {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
  display: flex; flex-direction: column; gap: 14px;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
}
.endpoints-title-row {
  display: flex; justify-content: space-between; align-items: center;
  flex-wrap: wrap; gap: 10px;
}
.endpoints-title {
  font-family: var(--font-display); font-size: 26px; letter-spacing: 2px; margin: 0;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.endpoints-stats {
  display: flex; gap: 14px; flex-wrap: wrap;
  font-family: var(--font-mono); font-size: 11px; color: var(--text-dim);
}
.endpoints-stats strong { color: var(--accent); font-weight: 700; }

.search-input {
  width: 100%;
  font-family: var(--font-mono); font-size: 13px;
  background: var(--bg-2);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 8px;
  padding: 10px 14px;
  outline: none;
  transition: border-color .15s;
}
.search-input:focus { border-color: var(--border-strong); }
.search-input::placeholder { color: var(--text-faint); }

.categorias-list { display: flex; flex-direction: column; gap: 10px; }

.categoria-card {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
  transition: border-color .2s;
}
.categoria-card.is-open { border-color: var(--border-strong); }

.categoria-header {
  display: flex; align-items: center; gap: 10px;
  width: 100%; padding: 14px 16px;
  background: transparent; border: none;
  color: var(--text); cursor: pointer;
  text-align: left; font-family: inherit;
  transition: background .15s;
}
.categoria-header:hover { background: var(--panel-2); }

.categoria-arrow {
  font-family: var(--font-mono); font-size: 12px;
  color: var(--accent); width: 16px; flex-shrink: 0;
}
.categoria-nombre {
  font-family: var(--font-display); font-size: 18px; letter-spacing: 1.5px;
  flex: 1; color: var(--text);
}
.categoria-count {
  font-family: var(--font-mono); font-size: 11px; font-weight: 700;
  padding: 2px 8px; border-radius: 12px;
  background: color-mix(in srgb, var(--accent) 15%, transparent);
  color: var(--accent);
}
.categoria-warn { font-size: 14px; }

.categoria-body {
  display: flex; flex-direction: column; gap: 8px;
  padding: 4px 12px 12px;
  animation: fadeSlideIn .25s ease;
}
@keyframes fadeSlideIn {
  from { opacity: 0; transform: translateY(-6px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* ENDPOINT CARD */
.endpoint-card {
  background: var(--bg-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  transition: border-color .15s;
}
.endpoint-card:hover { border-color: var(--border-strong); }
.endpoint-card.is-off { opacity: 0.5; }
.endpoint-card.is-open { border-color: var(--border-strong); }

.endpoint-head {
  display: grid;
  grid-template-columns: 1fr auto;
  grid-template-areas: "main arrow" "desc arrow";
  gap: 4px 12px;
  align-items: center;
  width: 100%; padding: 10px 12px;
  background: transparent; border: none;
  color: var(--text); cursor: pointer;
  text-align: left; font-family: inherit;
}
.endpoint-head:hover { background: var(--panel); }

.endpoint-head-main {
  grid-area: main;
  display: flex; align-items: center; gap: 8px;
  flex-wrap: wrap; min-width: 0;
}
.endpoint-method {
  font-family: var(--font-mono); font-size: 9px; font-weight: 700;
  padding: 2px 6px; border-radius: 4px; letter-spacing: 0.5px;
  background: var(--panel-2); flex-shrink: 0;
}
.endpoint-method.method-get    { color: var(--get); }
.endpoint-method.method-post   { color: var(--post); }
.endpoint-method.method-put    { color: var(--put); }
.endpoint-method.method-patch  { color: var(--patch); }
.endpoint-method.method-delete { color: var(--delete); }

.endpoint-name {
  font-family: var(--font-body); font-size: 13px; font-weight: 700;
  color: var(--text); overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; min-width: 0;
}
.endpoint-off-badge {
  font-family: var(--font-mono); font-size: 9px;
  padding: 1px 6px; letter-spacing: 0.5px;
  background: color-mix(in srgb, var(--err) 20%, transparent);
  color: var(--err); border-radius: 4px;
}
.endpoint-desc {
  grid-area: desc;
  font-family: var(--font-mono); font-size: 10.5px; color: var(--text-dim);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.endpoint-arrow {
  grid-area: arrow;
  font-family: var(--font-mono); font-size: 12px; color: var(--text-faint);
}

.endpoint-body {
  padding: 8px 12px 12px;
  border-top: 1px solid var(--border);
  display: flex; flex-direction: column; gap: 10px;
  animation: fadeSlideIn .2s ease;
}

.endpoint-form { display: flex; flex-direction: column; gap: 8px; }
.param-field { display: flex; flex-direction: column; gap: 4px; }
.param-label {
  font-family: var(--font-mono); font-size: 10px; color: var(--text-dim);
  letter-spacing: 0.5px; text-transform: uppercase;
}
.param-input {
  font-family: var(--font-mono); font-size: 12px;
  background: var(--bg-2);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px; padding: 8px 10px;
  outline: none; width: 100%;
}
.param-input:focus { border-color: var(--border-strong); }
.param-input::placeholder { color: var(--text-faint); }

/* ===== NUEVO: URL bar con botones ===== */
.endpoint-url-bar {
  display: flex; align-items: center; gap: 6px;
  padding: 6px 6px 6px 10px;
  background: var(--panel);
  border: 1px dashed var(--border);
  border-radius: 6px;
}
.endpoint-url-bar code {
  flex: 1;
  font-family: var(--font-mono); font-size: 10.5px;
  color: var(--accent);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  min-width: 0;
}
.url-icon-btn {
  flex-shrink: 0;
  width: 26px; height: 26px;
  display: flex; align-items: center; justify-content: center;
  background: var(--bg-2);
  border: 1px solid var(--border);
  border-radius: 5px;
  color: var(--text-dim);
  cursor: pointer;
  transition: all .15s ease;
  padding: 0;
}
.url-icon-btn:hover {
  color: var(--accent);
  border-color: var(--border-strong);
  background: var(--panel-2);
}
.url-icon-btn.is-copied {
  color: var(--ok);
  border-color: color-mix(in srgb, var(--ok) 40%, transparent);
  background: color-mix(in srgb, var(--ok) 15%, transparent);
}
.url-icon-btn svg { display: block; }

.endpoint-actions { display: flex; gap: 8px; }
.endpoint-execute-btn {
  font-family: var(--font-mono); font-size: 11px; font-weight: 700;
  letter-spacing: 1px; padding: 8px 16px;
  border: none; border-radius: 6px;
  color: var(--btn-fg);
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  cursor: pointer; transition: all .15s;
}
.endpoint-execute-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px color-mix(in srgb, var(--accent) 40%, transparent);
}
.endpoint-execute-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.endpoint-response { display: flex; flex-direction: column; gap: 6px; }
.endpoint-response-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.status-pill {
  font-family: var(--font-mono); font-size: 11px; font-weight: 700;
  letter-spacing: 1px; padding: 4px 10px; border-radius: 6px;
}
.status-pill.s-ok   { background: color-mix(in srgb, var(--ok) 15%, transparent);  color: var(--ok); }
.status-pill.s-warn { background: color-mix(in srgb, var(--warn) 15%, transparent); color: var(--warn); }
.status-pill.s-err  { background: color-mix(in srgb, var(--err) 15%, transparent);  color: var(--err); }

.response-meta-item {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-dim);
  letter-spacing: 0.5px;
}

.copy-btn {
  margin-left: auto;
  width: 28px; height: 28px;
  display: flex; align-items: center; justify-content: center;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
  color: var(--text-dim);
  transition: all .15s ease;
  padding: 0;
}
.copy-btn:hover {
  border-color: var(--border-strong);
  background: var(--panel-2);
  color: var(--accent);
  transform: translateY(-1px);
}
.copy-btn.is-copied {
  background: color-mix(in srgb, var(--ok) 20%, transparent);
  border-color: color-mix(in srgb, var(--ok) 40%, transparent);
  color: var(--ok);
}
.copy-btn:active { transform: scale(0.94); }
.copy-btn svg { display: block; }

.response-body {
  font-family: var(--font-mono); font-size: 12px; line-height: 1.6;
  color: var(--text); background: var(--bg-2); border: 1px solid var(--border);
  border-radius: 8px; padding: 12px; margin: 0;
  max-height: 300px; overflow: auto; white-space: pre-wrap; word-break: break-word;
}

/* ===== NUEVO: JSON highlighting colors ===== */
.json-key     { color: var(--json-key); }
.json-string  { color: var(--json-string); }
.json-number  { color: var(--json-number); }
.json-boolean { color: var(--json-boolean); }
.json-null    { color: var(--json-null); font-style: italic; }

.endpoints-empty {
  text-align: center; padding: 40px 20px;
  color: var(--text-faint); font-family: var(--font-mono); font-size: 12px;
}
.endpoint-loading {
  display: inline-block; width: 12px; height: 12px;
  border: 2px solid rgba(0,0,0,0.2); border-top-color: var(--btn-fg);
  border-radius: 50%; animation: spin .7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* LOADING / ERROR SCREENS */
.loading-screen { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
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
.error-screen {
  max-width: 480px; margin: 60px auto; padding: 24px;
  background: var(--panel);
  border: 1px solid color-mix(in srgb, var(--err) 40%, transparent);
  border-radius: var(--radius); text-align: center;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
}
.error-screen h2 {
  font-family: var(--font-display); font-size: 24px; letter-spacing: 2px;
  color: var(--err); margin: 0 0 12px;
}
.error-screen p { font-family: var(--font-mono); font-size: 12px; color: var(--text-dim); margin: 6px 0; }
.error-screen .error-help { color: var(--text-faint); margin-bottom: 16px; }

/* BOTTOM NAV */
.bottom-nav {
  position: fixed; bottom: 0; left: 0; right: 0; z-index: 100;
  background: var(--nav-bg);
  backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
  border-top: 1px solid var(--border);
  padding: 6px 12px calc(6px + env(safe-area-inset-bottom, 0px));
  transition: background .35s ease;
}
.bottom-nav-inner {
  display: flex; justify-content: center; gap: 4px; max-width: 480px; margin: 0 auto;
}
.bottom-nav-item {
  flex: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 3px; padding: 8px 6px 6px;
  border: none; background: transparent; color: var(--text-dim);
  cursor: pointer; border-radius: 10px;
  transition: all .2s ease; position: relative;
  font-family: var(--font-mono); overflow: hidden;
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

::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--scroll); border-radius: 4px; }
`;

  const style = document.createElement('style');
  style.id = 'nexu-light-styles';
  style.textContent = CSS;
  document.head.appendChild(style);
})();

/* ================== 2) APP REACT ================== */
const { useState, useEffect, useCallback, useMemo } = React;
const h = React.createElement;

/* ---------- Constantes ---------- */
const CLAVE_TEMA = 'nexu_api_theme';
const RUTA_CONFIG = '/src/settings.json';
const RUTA_ENDPOINTS = '/src/endpoint.json';
const TABS = [
  { id: 'home',          label: 'Home',          icon: '🏠' },
  { id: 'endpoints',     label: 'Endpoints',     icon: '⚡' },
  { id: 'colaboradores', label: 'Colaboradores', icon: '👥' },
];

/* =========================================================
 *  HELPERS
 * ========================================================= */

function resolverBaseUrl(configBase) {
  try {
    const u = new URL(configBase);
    if (u.hostname) return configBase.replace(/\/+$/, '');
  } catch {}
  return window.location.origin;
}

function formatBytes(n) {
  if (!n && n !== 0) return '—';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

async function copiarTexto(texto) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

function construirUrl(baseUrl, path, qs) {
  const base = (baseUrl || '').replace(/\/+$/, '');
  const ruta = path.startsWith('/') ? path : '/' + path;
  const query = qs && qs.toString() ? '?' + qs.toString() : '';
  return base + ruta + query;
}

/* Resalta sintaxis JSON → HTML seguro (escapa primero, luego envuelve tokens) */
function highlightJSON(json) {
  const esc = String(json)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return esc.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      let cls = 'json-number';
      if (/^"/.test(match)) {
        if (/:$/.test(match)) cls = 'json-key';
        else cls = 'json-string';
      } else if (/true|false/.test(match)) {
        cls = 'json-boolean';
      } else if (/null/.test(match)) {
        cls = 'json-null';
      }
      return '<span class="' + cls + '">' + match + '</span>';
    }
  );
}

function escaparHtml(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/* =========================================================
 *  ICONOS SVG (Lucide style)
 * ========================================================= */
const IconCopy = ({ size = 14 }) => h('svg', {
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
},
  h('rect', { x: 9, y: 9, width: 13, height: 13, rx: 2, ry: 2 }),
  h('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' })
);

const IconCheck = ({ size = 14 }) => h('svg', {
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round',
},
  h('polyline', { points: '20 6 9 17 4 12' })
);

const IconExternal = ({ size = 14 }) => h('svg', {
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
},
  h('path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }),
  h('polyline', { points: '15 3 21 3 21 9' }),
  h('line', { x1: 10, y1: 14, x2: 21, y2: 3 })
);

/* =========================================================
 *  COMPONENTES
 * ========================================================= */

const Header = ({ tema, toggleTema }) => h('header', { className: 'app-header' },
  h('div', { className: 'brand' },
    h('span', { className: 'brand-mark' }, '🥢'),
    h('div', null,
      h('h1', { className: 'brand-title' }, "Nexu's Light"),
      h('p', { className: 'brand-sub' }, 'REST API CLIENT')
    )
  ),
  h('div', { className: 'header-right' },
    h('div', { className: 'brand-meta' }, "by Miku Sakura & I'm Shadow"),
    h('button', {
      className: 'theme-toggle',
      onClick: toggleTema,
      'aria-label': 'Cambiar tema',
      title: tema === 'dark' ? 'Cambiar a claro' : 'Cambiar a oscuro',
    }, tema === 'dark' ? '☀️' : '🌙')
  )
);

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

/* ---------- Endpoint Card (con copy URL + open URL + JSON highlight) ---------- */
const EndpointCard = ({ item, baseUrl, apiKeyDefault }) => {
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [respuesta, setRespuesta] = useState(null);
  const [copiado, setCopiado] = useState(false);      // copiar respuesta
  const [urlCopiada, setUrlCopiada] = useState(false); // copiar URL
  const inactivo = item.status === false;

  const valsIniciales = useMemo(() => {
    const v = {};
    Object.entries(item.params || {}).forEach(([k, def]) => {
      const nombre = (def && typeof def === 'object') ? def.name : k;
      if (nombre === 'key' && apiKeyDefault) v[nombre] = apiKeyDefault;
    });
    return v;
  }, [item, apiKeyDefault]);

  const [vals, setVals] = useState(valsIniciales);

  const params = item.params || {};
  const paramEntries = Object.entries(params);
  const esPost = (item.method || 'GET').toUpperCase() === 'POST';

  const urlPreview = useMemo(() => {
    const qs = new URLSearchParams();
    if (!esPost) {
      paramEntries.forEach(([k, def]) => {
        const nombre = (def && typeof def === 'object') ? def.name : k;
        if (vals[nombre]) qs.append(nombre, vals[nombre]);
      });
    }
    return construirUrl(baseUrl, item.path, qs);
  }, [vals, paramEntries, baseUrl, item.path, esPost]);

  const ejecutar = async () => {
    setCargando(true);
    setRespuesta(null);
    setCopiado(false);
    const opt = { method: esPost ? 'POST' : 'GET', validateStatus: () => true };

    if (esPost) {
      const body = {};
      paramEntries.forEach(([k, def]) => {
        const nombre = (def && typeof def === 'object') ? def.name : k;
        if (vals[nombre]) body[nombre] = vals[nombre];
      });
      opt.url = construirUrl(baseUrl, item.path);
      opt.data = body;
      opt.headers = { 'Content-Type': 'application/json' };
    } else {
      const qs = new URLSearchParams();
      paramEntries.forEach(([k, def]) => {
        const nombre = (def && typeof def === 'object') ? def.name : k;
        if (vals[nombre]) qs.append(nombre, vals[nombre]);
      });
      opt.url = construirUrl(baseUrl, item.path, qs);
    }

    const inicio = performance.now();
    try {
      const res = await axios(opt);
      const ms = Math.round(performance.now() - inicio);

      let textoCrudo;
      try {
        textoCrudo = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      } catch { textoCrudo = String(res.data); }
      const size = new Blob([textoCrudo || '']).size;

      setRespuesta({ status: res.status, data: res.data, ms, size });
    } catch (e) {
      const ms = Math.round(performance.now() - inicio);
      setRespuesta({ status: 0, data: { error: e.message }, ms, size: 0 });
    } finally {
      setCargando(false);
    }
  };

  const copiarRespuesta = async () => {
    if (!respuesta) return;
    let texto;
    try {
      texto = typeof respuesta.data === 'string'
        ? respuesta.data
        : JSON.stringify(respuesta.data, null, 2);
    } catch { texto = String(respuesta.data); }
    const ok = await copiarTexto(texto);
    if (ok) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    }
  };

  const copiarUrl = async () => {
    const ok = await copiarTexto(urlPreview);
    if (ok) {
      setUrlCopiada(true);
      setTimeout(() => setUrlCopiada(false), 1500);
    }
  };

  const abrirEnNavegador = () => {
    window.open(urlPreview, '_blank', 'noopener,noreferrer');
  };

  const renderParam = ([k, def]) => {
    const esSelect = def && typeof def === 'object' && Array.isArray(def.options);
    const nombre = esSelect ? def.name : k;

    if (esSelect) {
      return h('div', { className: 'param-field', key: k },
        h('label', { className: 'param-label' }, def.label || nombre),
        h('select', {
          className: 'param-input',
          value: vals[nombre] || '',
          onChange: e => setVals({ ...vals, [nombre]: e.target.value }),
        },
          h('option', { value: '' }, '-- Seleccionar --'),
          def.options.map(o => h('option', { key: o.value, value: o.value }, o.label || o.value))
        )
      );
    }
    return h('div', { className: 'param-field', key: k },
      h('label', { className: 'param-label' }, k),
      h('input', {
        className: 'param-input', type: 'text',
        placeholder: typeof def === 'string' ? def : '',
        value: vals[k] || '',
        onChange: e => setVals({ ...vals, [k]: e.target.value }),
      })
    );
  };

  /* Prepara respuesta (texto plano + HTML resaltado si es JSON válido) */
  let textoResp = '';
  let htmlResp = '';
  if (respuesta) {
    try {
      textoResp = typeof respuesta.data === 'string'
        ? respuesta.data
        : JSON.stringify(respuesta.data, null, 2);
    } catch { textoResp = String(respuesta.data); }

    let esJsonValido = false;
    try { JSON.parse(textoResp); esJsonValido = true; } catch {}

    htmlResp = esJsonValido ? highlightJSON(textoResp) : escaparHtml(textoResp);
  }

  const respuestaCls = respuesta
    ? (respuesta.status === 0 ? 's-err' : respuesta.status < 300 ? 's-ok' : respuesta.status < 400 ? 's-warn' : 's-err')
    : '';

  return h('div', {
    className: 'endpoint-card' + (inactivo ? ' is-off' : '') + (abierto ? ' is-open' : ''),
  },
    h('button', {
      className: 'endpoint-head', type: 'button',
      onClick: () => setAbierto(!abierto),
    },
      h('div', { className: 'endpoint-head-main' },
        h('span', { className: 'endpoint-method method-' + (item.method || 'GET').toLowerCase() },
          item.method || 'GET'),
        h('span', { className: 'endpoint-name' }, item.name),
        inactivo && h('span', { className: 'endpoint-off-badge' }, 'OFF')
      ),
      h('span', { className: 'endpoint-desc' }, item.desc || 'Sin descripción'),
      h('span', { className: 'endpoint-arrow' }, abierto ? '▾' : '▸')
    ),
    abierto && h('div', { className: 'endpoint-body' },
      paramEntries.length > 0 && h('div', { className: 'endpoint-form' },
        paramEntries.map(renderParam)
      ),

      /* URL bar mejorada: code + copy + open */
      h('div', { className: 'endpoint-url-bar' },
        h('code', { title: urlPreview }, urlPreview),
        h('button', {
          className: 'url-icon-btn' + (urlCopiada ? ' is-copied' : ''),
          onClick: copiarUrl,
          title: urlCopiada ? '¡URL copiada!' : 'Copiar URL',
          type: 'button',
        }, urlCopiada ? h(IconCheck) : h(IconCopy)),
        h('button', {
          className: 'url-icon-btn',
          onClick: abrirEnNavegador,
          title: 'Abrir en navegador',
          type: 'button',
        }, h(IconExternal))
      ),

      h('div', { className: 'endpoint-actions' },
        h('button', {
          className: 'endpoint-execute-btn',
          onClick: ejecutar,
          disabled: inactivo || cargando,
          type: 'button',
        }, cargando ? h('span', { className: 'endpoint-loading' }) : '▶ Ejecutar')
      ),

      respuesta && h('div', { className: 'endpoint-response' },
        h('div', { className: 'endpoint-response-head' },
          h('span', { className: 'status-pill ' + respuestaCls },
            respuesta.status === 0 ? 'ERR' : respuesta.status),
          h('span', { className: 'response-meta-item' }, '⏱ ' + respuesta.ms + ' ms'),
          h('span', { className: 'response-meta-item' }, '📦 ' + formatBytes(respuesta.size)),
          h('button', {
            className: 'copy-btn' + (copiado ? ' is-copied' : ''),
            onClick: copiarRespuesta,
            title: copiado ? '¡Copiado!' : 'Copiar JSON',
            type: 'button',
          }, copiado ? h(IconCheck) : h(IconCopy))
        ),
        h('pre', {
          className: 'response-body',
          dangerouslySetInnerHTML: { __html: htmlResp },
        })
      )
    )
  );
};

/* ---------- Categoría Card ---------- */
const CategoriaCard = ({ cat, expandida, onToggle, baseUrl, apiKeyDefault, filtro }) => {
  const items = cat.items || [];

  const itemsVisibles = useMemo(() => {
    if (!filtro) return items;
    const q = filtro.toLowerCase();
    const nombreCatMatch = cat.name.toLowerCase().includes(q);
    if (nombreCatMatch) return items;
    return items.filter(it =>
      (it.name || '').toLowerCase().includes(q) ||
      (it.desc || '').toLowerCase().includes(q)
    );
  }, [items, filtro, cat.name]);

  if (filtro && itemsVisibles.length === 0) return null;

  return h('div', { className: 'categoria-card' + (expandida ? ' is-open' : '') },
    h('button', { className: 'categoria-header', onClick: onToggle, type: 'button' },
      h('span', { className: 'categoria-arrow' }, expandida ? '▼' : '▶'),
      h('span', { className: 'categoria-nombre' }, cat.name),
      cat.warning && h('span', { className: 'categoria-warn', title: cat.warning }, '⚠️'),
      h('span', { className: 'categoria-count' }, itemsVisibles.length)
    ),
    expandida && h('div', { className: 'categoria-body' },
      itemsVisibles.map(item =>
        h(EndpointCard, {
          key: item.name + item.path,
          item,
          baseUrl,
          apiKeyDefault,
        })
      )
    )
  );
};

/* ---------- Endpoints View ---------- */
const EndpointsView = ({ data, error, config }) => {
  const [busqueda, setBusqueda] = useState('');
  const [abiertas, setAbiertas] = useState(() => new Set());

  const categorias = data?.categories || [];
  const baseUrl = resolverBaseUrl(config?.baseUrl);
  const apiKeyDefault = config?.apiSettings?.key || '';

  const { totalCats, totalEndpoints } = useMemo(() => {
    const cats = categorias.filter(c => c.status !== false);
    const items = cats.flatMap(c => (c.items || []).filter(i => i.status !== false));
    return { totalCats: cats.length, totalEndpoints: items.length };
  }, [categorias]);

  const toggleCat = (nombre) => {
    setAbiertas(prev => {
      const nuevo = new Set(prev);
      if (nuevo.has(nombre)) nuevo.delete(nombre);
      else nuevo.add(nombre);
      return nuevo;
    });
  };

  if (error) return h('div', { className: 'endpoints-view' },
    h('div', { className: 'error-screen' },
      h('h2', null, '⚠️ Error al cargar endpoints'),
      h('p', null, error),
      h('p', { className: 'error-help' }, 'Verifica que /src/endpoint.json exista y sea accesible.'),
      h('button', { className: 'btn-ghost', onClick: () => location.reload() }, 'Reintentar')
    )
  );

  if (!data) return h('div', { className: 'endpoints-view' },
    h('div', { className: 'loading-screen' },
      h('div', { className: 'loading' },
        h('span', { className: 'dot' }), h('span', { className: 'dot' }),
        h('span', { className: 'dot' }), h('span', null, 'Cargando endpoints...')
      )
    )
  );

  return h('section', { className: 'endpoints-view' },
    h('div', { className: 'endpoints-header' },
      h('div', { className: 'endpoints-title-row' },
        h('h2', { className: 'endpoints-title' }, '⚡ ENDPOINTS'),
        h('div', { className: 'endpoints-stats' },
          h('span', null, 'Categorías: ', h('strong', null, totalCats)),
          h('span', null, 'Endpoints: ', h('strong', null, totalEndpoints))
        )
      ),
      h('input', {
        className: 'search-input', type: 'search',
        placeholder: '🔍 Buscar categorías o endpoints...',
        value: busqueda,
        onChange: e => setBusqueda(e.target.value),
      })
    ),
    h('div', { className: 'categorias-list' },
      categorias.filter(c => c.status !== false).map(cat =>
        h(CategoriaCard, {
          key: cat.name,
          cat,
          expandida: abiertas.has(cat.name),
          onToggle: () => toggleCat(cat.name),
          baseUrl,
          apiKeyDefault,
          filtro: busqueda.trim(),
        })
      ),
      busqueda.trim() && categorias.filter(c => c.status !== false).every(cat => {
        const q = busqueda.toLowerCase();
        return !cat.name.toLowerCase().includes(q) &&
          !(cat.items || []).some(it =>
            (it.name || '').toLowerCase().includes(q) ||
            (it.desc || '').toLowerCase().includes(q)
          );
      }) && h('div', { className: 'endpoints-empty' },
        '🔎 No se encontraron endpoints para "' + busqueda + '"'
      )
    )
  );
};

/* =========================================================
 *  APP PRINCIPAL
 * ========================================================= */
function App() {
  const [tema, setTema] = useState(() => {
    try { return localStorage.getItem(CLAVE_TEMA) || 'light'; } catch { return 'light'; }
  });

  const [config, setConfig] = useState(null);
  const [errorConfig, setErrorConfig] = useState(null);
  const [endpointsData, setEndpointsData] = useState(null);
  const [errorEndpoints, setErrorEndpoints] = useState(null);

  const [vista, setVista] = useState('home');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', tema);
    try { localStorage.setItem(CLAVE_TEMA, tema); } catch {}
  }, [tema]);
  const toggleTema = () => setTema(t => t === 'dark' ? 'light' : 'dark');

  useEffect(() => {
    fetch(RUTA_CONFIG)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(setConfig)
      .catch(e => setErrorConfig(e.message));
  }, []);

  useEffect(() => {
    if (vista !== 'endpoints' || endpointsData || errorEndpoints) return;
    fetch(RUTA_ENDPOINTS)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(setEndpointsData)
      .catch(e => setErrorEndpoints(e.message));
  }, [vista, endpointsData, errorEndpoints]);

  if (!config && !errorConfig) return h('div', { className: 'app' },
    h(Header, { tema, toggleTema }),
    h('div', { className: 'loading-screen' },
      h('div', { className: 'loading' },
        h('span', { className: 'dot' }), h('span', { className: 'dot' }),
        h('span', { className: 'dot' }), h('span', null, 'Cargando configuración...')
      )
    )
  );

  if (errorConfig) return h('div', { className: 'app' },
    h(Header, { tema, toggleTema }),
    h('div', { className: 'error-screen' },
      h('h2', null, '⚠️ Error al cargar'),
      h('p', null, errorConfig),
      h('p', { className: 'error-help' }, 'Verifica que /src/settings.json exista y sea accesible.'),
      h('button', { className: 'btn-ghost', onClick: () => location.reload() }, 'Reintentar')
    )
  );

  return h('div', { className: 'app' },
    h(Header, { tema, toggleTema }),
    h('main', { className: 'main-content' },
      vista === 'home' && h(HomeView, { config }),
      vista === 'endpoints' && h(EndpointsView, {
        data: endpointsData,
        error: errorEndpoints,
        config,
      }),
      vista === 'colaboradores' && h(ColaboradoresView, { config })
    ),
    h(BottomNav, { vista, setVista })
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));