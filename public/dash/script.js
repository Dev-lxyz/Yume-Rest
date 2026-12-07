/* =========================================================
 *  Nexu's Light — Cliente REST (un solo archivo)
 *  - CSS inyectado con temas light/dark
 *  - Config desde /src/settings.json
 *  - Endpoints desde /src/endpoint.json
 *  - Notificaciones desde /notifications.json (NUEVO)
 *  - API Info con polling cada 1s (NUEVO)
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
.brand { display: flex; align-items: center; gap: 14px; min-width: 0; }
.brand-mark {
  display: flex; align-items: center; justify-content: center;
  color: var(--accent);
  filter: drop-shadow(0 0 12px rgba(126,224,255,0.5));
  flex-shrink: 0;
}
.brand-info { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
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
  font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.5px;
  color: var(--text-faint); margin: 2px 0 0;
}
@media (max-width: 640px) { .brand-meta { display: none; } }

.header-right {
  display: flex; align-items: center;
  margin-left: auto;
  padding-right: 4px;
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
.status-dot {
  width: 7px; height: 7px; border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 8px currentColor;
}

/* STATS */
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
.stat-head { display: flex; align-items: center; gap: 6px; }
.stat-icon {
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--accent); flex-shrink: 0;
}
.stat-label {
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1px;
  color: var(--text-faint); text-transform: uppercase;
}
.stat-value {
  font-family: var(--font-mono); font-size: 14px; color: var(--text); font-weight: 700;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* LINKS */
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
.link-arrow { color: var(--accent); display: flex; align-items: center; }

/* INFO CARD */
.info-card {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
}
.info-card-header {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 12px;
}
.info-card-title {
  font-family: var(--font-display);
  font-size: 16px;
  letter-spacing: 2px;
  color: var(--text-dim);
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}
.info-card-title-icon { color: var(--accent); display: flex; }
.refresh-btn {
  width: 28px; height: 28px;
  display: flex; align-items: center; justify-content: center;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
  color: var(--text-dim);
  transition: all .15s;
  padding: 0;
}
.refresh-btn:hover {
  color: var(--accent);
  border-color: var(--border-strong);
  background: var(--panel-2);
}
.refresh-btn:active { transform: scale(0.94); }
.refresh-btn.is-loading svg { animation: spin .8s linear infinite; }

.info-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--err) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--err) 30%, transparent);
  color: var(--err);
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.info-loading-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
}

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

/* ================== NOTIFICACIONES VIEW (NUEVO) ================== */
.notifs-view { display: flex; flex-direction: column; gap: 16px; }
.notifs-list { display: flex; flex-direction: column; gap: 10px; }

.notif-card {
  background: var(--panel);
  border: 1px solid var(--border);
  border-left: 3px solid var(--border);
  border-radius: var(--radius);
  padding: 14px 16px;
  box-shadow: var(--shadow-card);
  backdrop-filter: blur(8px);
  position: relative;
  transition: border-color .2s, transform .15s;
}
.notif-card:hover {
  border-color: var(--border-strong);
  border-left-color: var(--accent);
  transform: translateY(-1px);
}
.notif-card.is-new {
  border-left-color: var(--accent-2);
  background: color-mix(in srgb, var(--accent-2) 4%, var(--panel));
}
.notif-card.is-new::before {
  content: 'NEW';
  position: absolute;
  top: 10px; right: 12px;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1px;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--accent-2);
  color: #fff;
}
.notif-head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.notif-id {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  color: var(--accent);
  padding: 1px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}
.notif-date {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-faint);
  letter-spacing: 0.5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.notif-title {
  font-family: var(--font-body);
  font-size: 15px;
  font-weight: 700;
  margin: 0 0 6px;
  color: var(--text);
  padding-right: 44px;
}
.notif-message {
  font-family: var(--font-body);
  font-size: 13px;
  line-height: 1.6;
  margin: 0;
  color: var(--text-dim);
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
.endpoints-title-wrap { display: flex; align-items: center; gap: 8px; }
.endpoints-title-icon { color: var(--accent); display: flex; }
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
.categoria-warn { color: var(--warn); display: flex; align-items: center; }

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
  display: inline-flex; align-items: center; gap: 6px;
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
  display: inline-flex;
  align-items: center;
  gap: 4px;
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
  display: flex; justify-content: center; gap: 4px; max-width: 540px; margin: 0 auto;
}
.bottom-nav-item {
  flex: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 3px; padding: 8px 4px 6px;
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
.nav-icon {
  display: flex; align-items: center; justify-content: center;
  line-height: 1;
  position: relative;
}
.nav-badge {
  position: absolute;
  top: -5px; right: -7px;
  min-width: 15px; height: 15px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--err);
  color: #fff;
  font-family: var(--font-mono);
  font-size: 8.5px;
  font-weight: 700;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 0 0 2px var(--nav-bg);
  animation: popIn .3s ease;
}
@keyframes popIn {
  from { transform: scale(0); }
  to   { transform: scale(1); }
}
.nav-label {
  text-transform: uppercase; font-size: 9px; letter-spacing: 0.3px;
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

/* ========== CONSTANTES ========== */
const CLAVE_TEMA = 'nexu_api_theme';
const CLAVE_NOTIFS_LEIDAS = 'nexu_notifs_leidas';
const RUTA_CONFIG = '/src/settings.json';
const RUTA_ENDPOINTS = '/src/endpoint.json';
const RUTA_NOTIFICACIONES = '/notifications.json';
const POLLING_INTERVAL_MS = 1000;

/* ========== HELPERS ========== */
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

function fmtNum(n) {
  const num = Number(n);
  return isNaN(num) ? String(n ?? '—') : num.toLocaleString();
}

function formatFecha(iso) {
  try {
    const [y, m, d] = String(iso).split('-');
    const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    return `${d} ${meses[parseInt(m) - 1]} ${y}`;
  } catch { return iso; }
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

/* ========== ICONOS SVG (Lucide) ========== */
const iconBase = (size) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
});

const IconHome = ({ size = 18 }) => h('svg', iconBase(size),
  h('path', { d: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }),
  h('polyline', { points: '9 22 9 12 15 12 15 22' })
);

const IconZap = ({ size = 18 }) => h('svg', iconBase(size),
  h('polygon', { points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' })
);

const IconUsers = ({ size = 18 }) => h('svg', iconBase(size),
  h('path', { d: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2' }),
  h('circle', { cx: 9, cy: 7, r: 4 }),
  h('path', { d: 'M23 21v-2a4 4 0 0 0-3-3.87' }),
  h('path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' })
);

const IconBell = ({ size = 18 }) => h('svg', iconBase(size),
  h('path', { d: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9' }),
  h('path', { d: 'M13.73 21a2 2 0 0 1-3.46 0' })
);

const IconUser = ({ size = 14 }) => h('svg', iconBase(size),
  h('path', { d: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2' }),
  h('circle', { cx: 12, cy: 7, r: 4 })
);

const IconKey = ({ size = 14 }) => h('svg', iconBase(size),
  h('path', { d: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4' })
);

const IconChart = ({ size = 14 }) => h('svg', iconBase(size),
  h('line', { x1: 12, y1: 20, x2: 12, y2: 10 }),
  h('line', { x1: 18, y1: 20, x2: 18, y2: 4 }),
  h('line', { x1: 6, y1: 20, x2: 6, y2: 16 })
);

const IconHash = ({ size = 14 }) => h('svg', iconBase(size),
  h('line', { x1: 4, y1: 9, x2: 20, y2: 9 }),
  h('line', { x1: 4, y1: 15, x2: 20, y2: 15 }),
  h('line', { x1: 10, y1: 3, x2: 8, y2: 21 }),
  h('line', { x1: 16, y1: 3, x2: 14, y2: 21 })
);

const IconTag = ({ size = 14 }) => h('svg', iconBase(size),
  h('path', { d: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z' }),
  h('line', { x1: 7, y1: 7, x2: 7.01, y2: 7 })
);

const IconActivity = ({ size = 14 }) => h('svg', iconBase(size),
  h('polyline', { points: '22 12 18 12 15 21 9 3 6 12 2 12' })
);

const IconServer = ({ size = 14 }) => h('svg', iconBase(size),
  h('rect', { x: 2, y: 2, width: 20, height: 8, rx: 2, ry: 2 }),
  h('rect', { x: 2, y: 14, width: 20, height: 8, rx: 2, ry: 2 }),
  h('line', { x1: 6, y1: 6, x2: 6.01, y2: 6 }),
  h('line', { x1: 6, y1: 18, x2: 6.01, y2: 18 })
);

const IconClock = ({ size = 14 }) => h('svg', iconBase(size),
  h('circle', { cx: 12, cy: 12, r: 10 }),
  h('polyline', { points: '12 6 12 12 16 14' })
);

const IconTrendingUp = ({ size = 14 }) => h('svg', iconBase(size),
  h('polyline', { points: '23 6 13.5 15.5 8.5 10.5 1 18' }),
  h('polyline', { points: '17 6 23 6 23 12' })
);

const IconPackage = ({ size = 14 }) => h('svg', iconBase(size),
  h('line', { x1: 16.5, y1: 9.4, x2: 7.5, y2: 4.21 }),
  h('path', { d: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z' }),
  h('polyline', { points: '3.27 6.96 12 12.01 20.73 6.96' }),
  h('line', { x1: 12, y1: 22.08, x2: 12, y2: 12 })
);

const IconCopy = ({ size = 14 }) => h('svg', iconBase(size),
  h('rect', { x: 9, y: 9, width: 13, height: 13, rx: 2, ry: 2 }),
  h('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' })
);

const IconCheck = ({ size = 14 }) => h('svg', { ...iconBase(size), strokeWidth: 2.5 },
  h('polyline', { points: '20 6 9 17 4 12' })
);

const IconExternal = ({ size = 14 }) => h('svg', iconBase(size),
  h('path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }),
  h('polyline', { points: '15 3 21 3 21 9' }),
  h('line', { x1: 10, y1: 14, x2: 21, y2: 3 })
);

const IconRefresh = ({ size = 14 }) => h('svg', iconBase(size),
  h('polyline', { points: '23 4 23 10 17 10' }),
  h('polyline', { points: '1 20 1 14 7 14' }),
  h('path', { d: 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' })
);

const IconAlertTriangle = ({ size = 14 }) => h('svg', iconBase(size),
  h('path', { d: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' }),
  h('line', { x1: 12, y1: 9, x2: 12, y2: 13 }),
  h('line', { x1: 12, y1: 17, x2: 12.01, y2: 17 })
);

const IconCalendar = ({ size = 12 }) => h('svg', iconBase(size),
  h('rect', { x: 3, y: 4, width: 18, height: 18, rx: 2, ry: 2 }),
  h('line', { x1: 16, y1: 2, x2: 16, y2: 6 }),
  h('line', { x1: 8, y1: 2, x2: 8, y2: 6 }),
  h('line', { x1: 3, y1: 10, x2: 21, y2: 10 })
);

const IconInfo = ({ size = 16 }) => h('svg', iconBase(size),
  h('circle', { cx: 12, cy: 12, r: 10 }),
  h('line', { x1: 12, y1: 16, x2: 12, y2: 12 }),
  h('line', { x1: 12, y1: 8, x2: 12.01, y2: 8 })
);

/* TABS (4 tabs ahora) */
const TABS = [
  { id: 'home',           label: 'Home',      Icon: IconHome },
  { id: 'endpoints',      label: 'Endpoints', Icon: IconZap },
  { id: 'colaboradores',  label: 'Colabs',    Icon: IconUsers },
  { id: 'notificaciones', label: 'Notis',     Icon: IconBell },
];

/* ========== COMPONENTES ========== */

const Header = ({ tema, toggleTema }) => h('header', { className: 'app-header' },
  h('div', { className: 'brand' },
    h('span', { className: 'brand-mark' }, h(IconZap, { size: 28 })),
    h('div', { className: 'brand-info' },
      h('h1', { className: 'brand-title' }, "Nexu's Light"),
      h('p', { className: 'brand-sub' }, 'REST API CLIENT'),
      h('p', { className: 'brand-meta' }, "by Miku Sakura & I'm Shadow")
    )
  ),
  h('div', { className: 'header-right' },
    h('button', {
      className: 'theme-toggle',
      onClick: toggleTema,
      'aria-label': 'Cambiar tema',
      title: tema === 'dark' ? 'Cambiar a claro' : 'Cambiar a oscuro',
    }, tema === 'dark' ? '☀' : '☾')
  )
);

const BottomNav = ({ vista, setVista, noLeidas }) => h('nav', { className: 'bottom-nav', role: 'tablist' },
  h('div', { className: 'bottom-nav-inner' },
    TABS.map(t => h('button', {
      key: t.id, type: 'button', role: 'tab',
      'aria-selected': vista === t.id,
      className: 'bottom-nav-item' + (vista === t.id ? ' is-active' : ''),
      onClick: () => setVista(t.id),
    },
      h('span', { className: 'nav-icon' },
        h(t.Icon, { size: 18 }),
        t.id === 'notificaciones' && noLeidas > 0 &&
          h('span', { className: 'nav-badge' }, noLeidas > 9 ? '9+' : noLeidas)
      ),
      h('span', { className: 'nav-label' }, t.label)
    ))
  )
);

/* ---------- API Info (con polling 1s) ---------- */
const ApiInfoCard = ({ baseUrl }) => {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback((silencioso = false) => {
    if (!silencioso) setCargando(true);
    setError(null);
    const url = baseUrl.replace(/\/+$/, '') + '/api/info';
    fetch(url, { headers: { 'Accept': 'application/json' }, cache: 'no-store' })
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(json => {
        if (json && json.status && json.data) setInfo(json.data);
        else setError('Respuesta inválida');
      })
      .catch(e => setError(e.message || 'Error de red'))
      .finally(() => { if (!silencioso) setCargando(false); });
  }, [baseUrl]);

  /* Carga inicial + polling cada segundo (solo cuando está visible) */
  useEffect(() => {
    cargar();
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') cargar(true);
    }, POLLING_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [cargar]);

  const stats = info ? [
    { label: 'Versión',    value: info.version,            Icon: IconTag },
    { label: 'Requests',   value: fmtNum(info.requests),   Icon: IconActivity },
    { label: 'Endpoints',  value: fmtNum(info.endpoints),  Icon: IconServer },
    { label: 'Latencia',   value: info.latency,            Icon: IconClock },
    { label: 'Uptime',     value: info.uptime,             Icon: IconTrendingUp },
    { label: 'IPs únicas', value: fmtNum(info.unique_ips), Icon: IconUsers },
  ] : [];

  return h('div', { className: 'info-card' },
    h('div', { className: 'info-card-header' },
      h('h3', { className: 'info-card-title' },
        h('span', { className: 'info-card-title-icon' }, h(IconActivity, { size: 16 })),
        'API INFO'
      ),
      h('button', {
        className: 'refresh-btn' + (cargando ? ' is-loading' : ''),
        onClick: () => cargar(false),
        disabled: cargando,
        title: 'Refrescar',
        type: 'button',
      }, h(IconRefresh, { size: 14 }))
    ),

    error && h('div', { className: 'info-error' },
      h(IconAlertTriangle, { size: 14 }),
      h('span', null, 'No se pudo cargar /api/info — ' + error)
    ),

    cargando && !info && h('div', { className: 'info-loading-grid' },
      Array.from({ length: 6 }).map((_, i) =>
        h('div', { key: i, className: 'stat-card', style: { opacity: 0.5 } },
          h('div', { className: 'stat-head' },
            h('span', { className: 'stat-icon' }, h(IconActivity, { size: 12 })),
            h('span', { className: 'stat-label' }, '···')
          ),
          h('span', { className: 'stat-value' }, '—')
        )
      )
    ),

    info && h('div', { className: 'stats-grid' },
      stats.map(s => h('div', { key: s.label, className: 'stat-card' },
        h('div', { className: 'stat-head' },
          h('span', { className: 'stat-icon' }, h(s.Icon, { size: 13 })),
          h('span', { className: 'stat-label' }, s.label)
        ),
        h('span', { className: 'stat-value', title: String(s.value) }, s.value ?? '—')
      ))
    )
  );
};

/* ---------- Home ---------- */
const HomeView = ({ config }) => {
  const baseUrl = resolverBaseUrl(config?.baseUrl);

  const stats = [
    { label: 'Creator',       value: config.apiSettings.creator, Icon: IconUser },
    { label: 'API Key',       value: config.apiSettings.key,     Icon: IconKey },
    { label: 'Límite diario', value: config.apiSettings.limit.toLocaleString(), Icon: IconChart },
    { label: 'Count',         value: config.apiSettings.count,   Icon: IconHash },
  ];

  return h('section', { className: 'home-view' },
    h('div', { className: 'hero-card' },
      h('div', { className: 'hero-image-wrap' },
        h('img', { className: 'hero-image', src: config.header.imageSrc, alt: 'Nexu Light' }),
        h('div', { className: 'hero-overlay' },
          h('span', {
            className: 'status-badge ' + (config.header.status === 'ONLINE' ? 's-ok' : 's-err'),
          },
            h('span', { className: 'status-dot' }),
            config.header.status
          )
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
        h('div', { className: 'stat-head' },
          h('span', { className: 'stat-icon' }, h(s.Icon, { size: 13 })),
          h('span', { className: 'stat-label' }, s.label)
        ),
        h('span', { className: 'stat-value', title: s.value }, s.value)
      ))
    ),

    h('div', { className: 'links-grid' },
      config.links.map(l => h('a', {
        key: l.name, className: 'link-card',
        href: l.url, target: '_blank', rel: 'noopener noreferrer',
      },
        h('span', { className: 'link-name' }, l.name),
        h('span', { className: 'link-arrow' }, h(IconExternal, { size: 14 }))
      ))
    ),

    h(ApiInfoCard, { baseUrl })
  );
};

/* ---------- Colaboradores ---------- */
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

/* ---------- Notificaciones View (NUEVO) ---------- */
const NotificacionesView = ({ notifs, error, leidas }) => {
  if (error) return h('section', { className: 'notifs-view' },
    h('div', { className: 'error-screen' },
      h('h2', null, 'Error al cargar notificaciones'),
      h('p', null, error),
      h('p', { className: 'error-help' }, 'Verifica que /notifications.json exista y sea accesible.'),
      h('button', { className: 'btn-ghost', onClick: () => location.reload() }, 'Reintentar')
    )
  );

  if (!notifs) return h('section', { className: 'notifs-view' },
    h('div', { className: 'loading-screen' },
      h('div', { className: 'loading' },
        h('span', { className: 'dot' }), h('span', { className: 'dot' }),
        h('span', { className: 'dot' }), h('span', null, 'Cargando notificaciones...')
      )
    )
  );

  const total = notifs.length;
  const nuevas = notifs.filter(n => !leidas.has(n.id)).length;

  return h('section', { className: 'notifs-view' },
    h('div', { className: 'section-head' },
      h('h2', { className: 'section-title' }, 'NOTIFICACIONES'),
      h('p', { className: 'section-sub' },
        total + ' mensaje' + (total === 1 ? '' : 's') +
        (nuevas > 0 ? ' · ' + nuevas + ' nueva' + (nuevas === 1 ? '' : 's') : '')
      )
    ),
    h('div', { className: 'notifs-list' },
      notifs.map(n => h('article', {
        key: n.id,
        className: 'notif-card' + (!leidas.has(n.id) ? ' is-new' : ''),
      },
        h('div', { className: 'notif-head' },
          h('span', { className: 'notif-id' }, n.id),
          h('span', { className: 'notif-date' },
            h(IconCalendar, { size: 11 }),
            formatFecha(n.date)
          )
        ),
        h('h3', { className: 'notif-title' }, n.title),
        h('p', { className: 'notif-message' }, n.message)
      ))
    )
  );
};

/* ---------- Endpoint Card ---------- */
const EndpointCard = ({ item, baseUrl, apiKeyDefault }) => {
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [respuesta, setRespuesta] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [urlCopiada, setUrlCopiada] = useState(false);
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
    if (ok) { setCopiado(true); setTimeout(() => setCopiado(false), 1500); }
  };

  const copiarUrl = async () => {
    const ok = await copiarTexto(urlPreview);
    if (ok) { setUrlCopiada(true); setTimeout(() => setUrlCopiada(false), 1500); }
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
        }, cargando ? h('span', { className: 'endpoint-loading' }) : h(IconZap, { size: 12 }),
          ' Ejecutar')
      ),
      respuesta && h('div', { className: 'endpoint-response' },
        h('div', { className: 'endpoint-response-head' },
          h('span', { className: 'status-pill ' + respuestaCls },
            respuesta.status === 0 ? 'ERR' : respuesta.status),
          h('span', { className: 'response-meta-item' },
            h(IconClock, { size: 11 }), respuesta.ms + ' ms'
          ),
          h('span', { className: 'response-meta-item' },
            h(IconPackage, { size: 11 }), formatBytes(respuesta.size)
          ),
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
    if (cat.name.toLowerCase().includes(q)) return items;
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
      cat.warning && h('span', { className: 'categoria-warn', title: cat.warning },
        h(IconAlertTriangle, { size: 14 })),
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
      h('h2', null, 'Error al cargar endpoints'),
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
        h('div', { className: 'endpoints-title-wrap' },
          h('span', { className: 'endpoints-title-icon' }, h(IconZap, { size: 22 })),
          h('h2', { className: 'endpoints-title' }, 'ENDPOINTS')
        ),
        h('div', { className: 'endpoints-stats' },
          h('span', null, 'Categorías: ', h('strong', null, totalCats)),
          h('span', null, 'Endpoints: ', h('strong', null, totalEndpoints))
        )
      ),
      h('input', {
        className: 'search-input', type: 'search',
        placeholder: 'Buscar categorías o endpoints...',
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
        'No se encontraron endpoints para "' + busqueda + '"'
      )
    )
  );
};

/* ========== APP PRINCIPAL ========== */
function App() {
  const [tema, setTema] = useState(() => {
    try { return localStorage.getItem(CLAVE_TEMA) || 'light'; } catch { return 'light'; }
  });

  const [config, setConfig] = useState(null);
  const [errorConfig, setErrorConfig] = useState(null);
  const [endpointsData, setEndpointsData] = useState(null);
  const [errorEndpoints, setErrorEndpoints] = useState(null);
  const [notifsData, setNotifsData] = useState(null);
  const [errorNotifs, setErrorNotifs] = useState(null);

  const [leidas, setLeidas] = useState(() => {
    try {
      const raw = localStorage.getItem(CLAVE_NOTIFS_LEIDAS);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch { return new Set(); }
  });

  const [vista, setVista] = useState('home');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', tema);
    try { localStorage.setItem(CLAVE_TEMA, tema); } catch {}
  }, [tema]);
  const toggleTema = () => setTema(t => t === 'dark' ? 'light' : 'dark');

  /* Config */
  useEffect(() => {
    fetch(RUTA_CONFIG)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(setConfig)
      .catch(e => setErrorConfig(e.message));
  }, []);

  /* Endpoints (lazy) */
  useEffect(() => {
    if (vista !== 'endpoints' || endpointsData || errorEndpoints) return;
    fetch(RUTA_ENDPOINTS)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(setEndpointsData)
      .catch(e => setErrorEndpoints(e.message));
  }, [vista, endpointsData, errorEndpoints]);

  /* Notificaciones (eager para mostrar el badge desde el inicio) */
  useEffect(() => {
    fetch(RUTA_NOTIFICACIONES, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(setNotifsData)
      .catch(e => setErrorNotifs(e.message));
  }, []);

  /* Persistencia de notifs leídas */
  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_NOTIFS_LEIDAS, JSON.stringify([...leidas]));
    } catch {}
  }, [leidas]);

  /* Marca como leídas al entrar a la tab (después de 2s para ver los NEW) */
  useEffect(() => {
    if (vista !== 'notificaciones' || !notifsData) return;
    const timeout = setTimeout(() => {
      setLeidas(new Set(notifsData.map(n => n.id)));
    }, 2000);
    return () => clearTimeout(timeout);
  }, [vista, notifsData]);

  const noLeidas = useMemo(() => {
    if (!notifsData) return 0;
    return notifsData.filter(n => !leidas.has(n.id)).length;
  }, [notifsData, leidas]);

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
      h('h2', null, 'Error al cargar'),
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
      vista === 'colaboradores' && h(ColaboradoresView, { config }),
      vista === 'notificaciones' && h(NotificacionesView, {
        notifs: notifsData,
        error: errorNotifs,
        leidas,
      })
    ),
    h(BottomNav, { vista, setVista, noLeidas })
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));