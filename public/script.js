'use strict';

/* ══════════════════════════════════════════════════════
   NEXUS LIGHT · GLASS · API STATUS DASHBOARD
   ══════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', () => {

  /* ══════════════════════════════════════════════════════
     BANNER SLIDES · cambia cada 5s
  ══════════════════════════════════════════════════════ */
  const BG_SLIDES = [
    'https://cdn.takahasii.my.id/file/29b8bff0-d23c-444a-8b2f-5e5d51fe383a?mode=attachment&exp=0&sig=7870d211921a71f13c0b94b2ad6e909e89c797cdfd3c9ab2279d39c3b0304d89',
    'https://cdn.takahasii.my.id/file/7a8f32b8-690e-4c61-bc2b-387120a060af?mode=attachment&exp=0&sig=8e2dc6a6e721ed4fafc934b55619595151e6f73014c3367dccdd132577a4f7b4',
    'https://cdn.takahasii.my.id/file/0b1c849a-089e-4898-b6d1-67b4fcada436?mode=attachment&exp=0&sig=2de7c6139a064db9299d88c5e0d666512be0a0f18712846bc39230d61810800d',
    'https://cdn.takahasii.my.id/file/fd99119c-c6c7-4c9b-845a-8bfae41e43b5?mode=attachment&exp=0&sig=3b590c60ef24ba593efa764596e38bfdfb769845a72541664eb1c6a4831fa229'
  ]

  /* ══════════════════════════════════════════════════════
     SHELL
  ══════════════════════════════════════════════════════ */
  document.body.innerHTML = `
<div id="app">
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark">N</div>
      <div>
        <div class="brand-name">NEXUS LIGHT</div>
        <div class="brand-sub">REST · API</div>
      </div>
    </div>
    <nav class="topnav">
      <span class="status-chip" id="nav-status"><i></i>CONNECTING</span>
      <a href="/docs" class="btn-glass">DOCS <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M17 7H8M17 7V16"/></svg></a>
    </nav>
  </header>

  <!-- BANNER -->
  <section class="banner">
    <div class="banner-slide" id="banner-slide"></div>
    <div class="banner-overlay"></div>
    <div class="banner-content">
      <div class="banner-tag">LIVE · V3.5.0</div>
      <h1 class="banner-title">NEXUS<span>LIGHT</span></h1>
      <div class="banner-meta">
        <span class="status-chip" id="hero-status"><i></i>CONNECTING…</span>
        <span class="meta-item" id="live-clock">--:--:--</span>
      </div>
    </div>
  </section>

  <!-- MARQUEE YOUR INFO -->
  <div class="marquee-wrap">
    <div class="marquee-track" id="marquee-track"></div>
  </div>

  <main>

    <!-- 01 · VITALS -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">01</span>
        <span class="block-title">VITALS</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-3">
        <article class="card span2">
          <div class="card-head">
            <span class="card-tag">UPTIME</span>
            <span class="card-ico">◷</span>
          </div>
          <div class="uptime">
            <div class="uptime-cell"><span class="uptime-num" id="up-d">0</span><span class="uptime-lbl">DAYS</span></div>
            <span class="uptime-slash">/</span>
            <div class="uptime-cell"><span class="uptime-num" id="up-h">00</span><span class="uptime-lbl">HRS</span></div>
            <span class="uptime-slash">:</span>
            <div class="uptime-cell"><span class="uptime-num" id="up-m">00</span><span class="uptime-lbl">MIN</span></div>
            <span class="uptime-slash">:</span>
            <div class="uptime-cell"><span class="uptime-num" id="up-s">00</span><span class="uptime-lbl">SEC</span></div>
          </div>
        </article>

        <article class="card">
          <div class="card-head"><span class="card-tag">LATENCY</span><span class="card-ico">⚡</span></div>
          <div class="value-line">
            <span class="value-big" id="v-latency">—</span>
            <span class="value-unit">MS</span>
          </div>
          <div class="bar"><div class="bar-fill" id="lat-bar"></div></div>
        </article>

        <article class="card">
          <div class="card-head"><span class="card-tag">CREATOR</span><span class="card-ico">★</span></div>
          <span class="value-md" id="v-creator">—</span>
        </article>
      </div>
    </section>

    <!-- 02 · TRAFFIC -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">02</span>
        <span class="block-title">TRAFFIC</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-3">
        <article class="card span2">
          <div class="card-head"><span class="card-tag">TOTAL REQUESTS</span><span class="card-ico">↻</span></div>
          <span class="value-xl" id="v-requests">—</span>
        </article>
        <article class="card"><div class="card-head"><span class="card-tag">ENDPOINTS</span><span class="card-ico">◆</span></div><span class="value-md" id="v-endpoints">—</span></article>
        <article class="card"><div class="card-head"><span class="card-tag">RATE LIMIT</span><span class="card-ico">◉</span></div><span class="value-md" id="v-limit">—</span></article>
      </div>
    </section>

    <!-- 03 · RAM -->
    <section class="block">
      <div class="block-head"><span class="block-num">03</span><span class="block-title">MEMORY · RAM</span><span class="block-line"></span></div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">RSS</span></div><span class="value-sm" id="v-ram-rss">—</span><span class="value-note">REAL PROC</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">HEAP USED</span></div><span class="value-sm" id="v-heap-used">—</span><span class="value-note">V8 ACTIVE</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">HEAP TOTAL</span></div><span class="value-sm" id="v-heap-total">—</span><span class="value-note">V8 TOTAL</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USAGE</span></div><span class="value-sm" id="v-ram-usage">—</span><div class="bar"><div class="bar-fill" id="ram-bar"></div></div></article>
      </div>
    </section>

    <!-- 04 · SYSTEM MEM -->
    <section class="block">
      <div class="block-head"><span class="block-num">04</span><span class="block-title">SYSTEM MEMORY</span><span class="block-line"></span></div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">TOTAL</span></div><span class="value-sm" id="v-sys-total">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USED</span></div><span class="value-sm" id="v-sys-used">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">FREE</span></div><span class="value-sm" id="v-sys-free">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USAGE</span></div><span class="value-sm" id="v-sys-usage">—</span><div class="bar"><div class="bar-fill" id="sysmem-bar"></div></div></article>
      </div>
    </section>

    <!-- 05 · DISK -->
    <section class="block">
      <div class="block-head"><span class="block-num">05</span><span class="block-title">DISK · STORAGE</span><span class="block-line"></span></div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">TOTAL</span></div><span class="value-sm" id="v-disk-total">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USED</span></div><span class="value-sm" id="v-disk-used">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">FREE</span></div><span class="value-sm" id="v-disk-free">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USAGE</span></div><span class="value-sm" id="v-disk-usage">—</span><div class="bar"><div class="bar-fill" id="disk-bar"></div></div></article>
      </div>
    </section>

    <!-- 06 · RUNTIME -->
    <section class="block">
      <div class="block-head"><span class="block-num">06</span><span class="block-title">SYSTEM · RUNTIME</span><span class="block-line"></span></div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">NODE</span></div><span class="value-sm" id="v-node">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">PID</span></div><span class="value-sm" id="v-pid">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">PLATFORM</span></div><span class="value-sm" id="v-platform">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">ARCH</span></div><span class="value-sm" id="v-arch">—</span></article>
      </div>
    </section>

    <!-- 07 · HOST -->
    <section class="block">
      <div class="block-head"><span class="block-num">07</span><span class="block-title">HOST · HARDWARE</span><span class="block-line"></span></div>
      <div class="grid g-4">
        <article class="card mini span2"><div class="card-head"><span class="card-tag">HOSTNAME</span></div><span class="value-sm" id="v-hostname">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">RELEASE</span></div><span class="value-sm" id="v-release">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">CPU CORES</span></div><span class="value-sm" id="v-cpus">—</span></article>
        <article class="card mini span2"><div class="card-head"><span class="card-tag">CPU MODEL</span></div><span class="value-sm" id="v-cpu-model">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">LOAD 1M</span></div><span class="value-sm" id="v-load-1">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">LOAD 5M</span></div><span class="value-sm" id="v-load-5">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">LOAD 15M</span></div><span class="value-sm" id="v-load-15">—</span></article>
      </div>
    </section>

    <!-- 08 · YOUR INFO -->
    <section class="block">
      <div class="block-head"><span class="block-num">08</span><span class="block-title">YOUR INFO</span><span class="block-line"></span></div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">SCREEN</span></div><span class="value-sm" id="u-screen">—</span><span class="value-note">VIEWPORT</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">LANGUAGE</span></div><span class="value-sm" id="u-lang">—</span><span class="value-note">BROWSER</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">CORES</span></div><span class="value-sm" id="u-cores">—</span><span class="value-note">CPU</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">PLATFORM</span></div><span class="value-sm" id="u-platform">—</span><span class="value-note">OS</span></article>
        <article class="card mini span2"><div class="card-head"><span class="card-tag">CONNECTION</span></div><span class="value-sm" id="u-conn">—</span><span class="value-note">NETWORK</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">BATTERY</span></div><span class="value-sm" id="u-batt">—</span><div class="bar"><div class="bar-fill" id="u-batt-bar"></div></div></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">LOAD TIME</span></div><span class="value-sm" id="u-load">—</span><span class="value-note">SINCE PAGE LOAD</span></article>
      </div>
    </section>

    <!-- 09 · DATABASE -->
    <section class="block">
      <div class="block-head"><span class="block-num">09</span><span class="block-title">DATABASE · STATS</span><span class="block-line"></span></div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">TOTAL REQ</span></div><span class="value-md" id="db-total">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USERS</span></div><span class="value-md" id="db-users">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">ENDPOINTS</span></div><span class="value-md" id="db-eps">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">ERRORS</span></div><span class="value-md" id="db-errs">—</span></article>
      </div>
    </section>

    <!-- 10 · TOP 10 ENDPOINTS -->
    <section class="block">
      <div class="block-head"><span class="block-num">10</span><span class="block-title">TOP 10 ENDPOINTS</span><span class="block-line"></span></div>
      <div class="list-card">
        <div class="list-head">
          <span>RANK</span><span>PATH</span><span>REQ</span><span>ERR</span><span>MS</span><span>STATUS</span>
        </div>
        <div class="list-body" id="top-endpoints">
          <div class="list-empty">// cargando...</div>
        </div>
      </div>
    </section>

    <!-- 11 · ACTIVE USERS -->
    <section class="block">
      <div class="block-head"><span class="block-num">11</span><span class="block-title">ACTIVE USERS</span><span class="block-line"></span></div>
      <div class="list-card">
        <div class="list-head">
          <span>RANK</span><span>IP ADDRESS</span><span>REQUESTS</span><span>DATE</span>
        </div>
        <div class="list-body" id="top-users">
          <div class="list-empty">// cargando...</div>
        </div>
      </div>
    </section>

    <!-- 12 · SANDBOX -->
    <section class="block">
      <div class="block-head"><span class="block-num">12</span><span class="block-title">SANDBOX · TEST</span><span class="block-line"></span></div>
      <div class="sandbox">
        <div class="sandbox-head">
          <span class="sandbox-method" id="sb-method">GET</span>
          <input class="sandbox-url" id="sb-url" type="text" value="/search/spotify?q=slowed&limit=1" spellcheck="false">
          <button class="sandbox-btn" id="sb-run">▶ RUN</button>
        </div>
        <div class="sandbox-resp">
          <div class="sandbox-resp-head">
            <span id="sb-status">READY</span>
            <span id="sb-time">—</span>
          </div>
          <pre class="sandbox-json" id="sb-json"><span class="sb-empty">// Presiona RUN para ejecutar el endpoint...</span></pre>
        </div>
      </div>
    </section>

    <!-- 13 · META -->
    <section class="block">
      <div class="block-head"><span class="block-num">13</span><span class="block-title">META · INFO</span><span class="block-line"></span></div>
      <div class="grid g-3">
        <article class="card span2 card-link" onclick="location.href='/docs'">
          <div class="card-head"><span class="card-tag">DOCUMENTATION</span><span class="card-ico">↗</span></div>
          <span class="value-link">VIEW DOCS →</span>
          <span class="value-note">/DOCS</span>
        </article>
        <article class="card"><div class="card-head"><span class="card-tag">VERSION</span></div><span class="value-md" id="v-version">—</span></article>
        <article class="card"><div class="card-head"><span class="card-tag">MEMORY LEAK</span></div><span class="value-md" id="v-leak">—</span></article>
      </div>
    </section>

  </main>

  <footer class="foot">
    <span>POWERED BY <strong>I'M SHADOW</strong></span>
    <span>◆</span>
    <span id="footer-time">--:--:--</span>
    <span>◆</span>
    <span>© 2025 — 2026 I'AM SHADOW / NIGHT LIGHT</span>
  </footer>
</div>
`

  /* ══════════════════════════════════════════════════════
     STYLES · GLASS DARK
  ══════════════════════════════════════════════════════ */
  const style = document.createElement('style')
  style.textContent = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap');

*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

:root{
  --bg:#05060a;
  --bg-1:rgba(20,22,32,.55);
  --bg-2:rgba(30,34,48,.55);
  --bg-3:rgba(255,255,255,.04);
  --fg:#f2f5ff;
  --fg-2:#9aa4bd;
  --fg-3:#666f88;
  --acc:#7c5cff;
  --acc-2:#22d3ee;
  --acc-3:#fbbf24;
  --ok:#34d399;
  --err:#f87171;
  --bdr:rgba(255,255,255,.08);
  --bdr-2:rgba(255,255,255,.14);
  --shadow:0 8px 32px rgba(0,0,0,.4);
  --mono:'JetBrains Mono',monospace;
  --ui:'Space Grotesk',sans-serif;
  --r:14px;
}

html,body{
  min-height:100%;
  background:var(--bg);
  color:var(--fg);
  font-family:var(--ui);
  -webkit-font-smoothing:antialiased;
  overflow-x:hidden;
}
body::before{
  content:'';
  position:fixed;inset:0;
  background:
    radial-gradient(circle at 15% 10%,rgba(124,92,255,.15),transparent 45%),
    radial-gradient(circle at 85% 90%,rgba(34,211,238,.12),transparent 45%),
    radial-gradient(circle at 50% 50%,rgba(251,191,36,.05),transparent 60%);
  z-index:0;
  pointer-events:none;
}

#app{position:relative;z-index:1;min-height:100vh;display:flex;flex-direction:column;}

/* TOPBAR */
.topbar{
  display:flex;align-items:center;justify-content:space-between;
  padding:16px 32px;
  background:rgba(10,12,20,.6);
  backdrop-filter:blur(20px) saturate(160%);
  -webkit-backdrop-filter:blur(20px) saturate(160%);
  border-bottom:1px solid var(--bdr);
  position:sticky;top:0;z-index:100;gap:20px;
}
.brand{display:flex;align-items:center;gap:12px;}
.brand-mark{
  width:40px;height:40px;
  background:linear-gradient(135deg,var(--acc),var(--acc-2));
  color:#fff;border-radius:12px;display:grid;place-items:center;
  font-family:var(--ui);font-weight:800;font-size:1.3rem;
  box-shadow:0 6px 20px rgba(124,92,255,.35);
}
.brand-name{font-family:var(--ui);font-weight:700;font-size:1.1rem;letter-spacing:.02em;line-height:1;color:var(--fg);}
.brand-sub{font-family:var(--mono);font-size:.6rem;letter-spacing:.3em;color:var(--fg-3);margin-top:3px;}
.topnav{display:flex;align-items:center;gap:10px;}

.status-chip{
  display:inline-flex;align-items:center;gap:8px;padding:8px 14px;
  background:var(--bg-1);border:1px solid var(--bdr);border-radius:99px;
  font-family:var(--mono);font-size:.68rem;font-weight:600;letter-spacing:.1em;
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
}
.status-chip i{width:8px;height:8px;border-radius:50%;background:var(--fg-3);flex-shrink:0;transition:background .2s,box-shadow .2s;}
.status-chip i.ok{background:var(--ok);box-shadow:0 0 10px var(--ok);animation:pulse 1.6s infinite;}
.status-chip i.err{background:var(--err);box-shadow:0 0 10px var(--err);}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}

.btn-glass{
  display:inline-flex;align-items:center;gap:8px;padding:10px 18px;
  background:linear-gradient(135deg,rgba(124,92,255,.9),rgba(34,211,238,.75));
  color:#fff;border:1px solid var(--bdr-2);border-radius:99px;
  font-family:var(--ui);font-size:.78rem;font-weight:600;letter-spacing:.06em;
  text-decoration:none;cursor:pointer;transition:transform .2s,box-shadow .2s;
  box-shadow:0 6px 20px rgba(124,92,255,.3);
}
.btn-glass:hover{transform:translateY(-1px);box-shadow:0 10px 26px rgba(124,92,255,.45);}

/* BANNER */
.banner{position:relative;height:340px;overflow:hidden;border-bottom:1px solid var(--bdr);}
.banner-slide{position:absolute;inset:0;background-size:cover;background-position:center;transition:opacity .8s ease;will-change:opacity,background-image;}
.banner-overlay{position:absolute;inset:0;
  background:
    linear-gradient(180deg,rgba(5,6,10,.35) 0%,rgba(5,6,10,.85) 70%,rgba(5,6,10,.98) 100%),
    linear-gradient(90deg,rgba(5,6,10,.75) 0%,transparent 60%);}
.banner-content{position:absolute;left:40px;right:40px;bottom:32px;z-index:2;}
.banner-tag{
  display:inline-block;padding:5px 12px;
  background:rgba(255,255,255,.08);border:1px solid var(--bdr-2);border-radius:99px;
  font-family:var(--mono);font-size:.62rem;font-weight:600;letter-spacing:.2em;color:var(--fg);
  margin-bottom:16px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
}
.banner-title{
  font-family:var(--ui);font-size:clamp(2.6rem,7vw,4.8rem);font-weight:800;line-height:.95;
  letter-spacing:-.02em;color:#fff;margin-bottom:16px;text-shadow:0 4px 30px rgba(0,0,0,.5);
}
.banner-title span{
  background:linear-gradient(135deg,var(--acc),var(--acc-2));
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;margin-left:12px;
}
.banner-meta{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.meta-item{
  padding:7px 14px;background:rgba(255,255,255,.06);border:1px solid var(--bdr-2);border-radius:99px;
  font-family:var(--mono);font-size:.68rem;font-weight:600;letter-spacing:.1em;color:var(--fg);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
}

/* MARQUEE */
.marquee-wrap{
  position:relative;overflow:hidden;background:rgba(10,12,20,.55);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
  border-bottom:1px solid var(--bdr);padding:12px 0;
  mask-image:linear-gradient(90deg,transparent 0%,#000 8%,#000 92%,transparent 100%);
  -webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 8%,#000 92%,transparent 100%);
}
.marquee-track{display:flex;gap:36px;white-space:nowrap;animation:marquee 40s linear infinite;will-change:transform;}
@keyframes marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.mq-item{display:inline-flex;align-items:center;gap:9px;font-family:var(--mono);font-size:.72rem;color:var(--fg-2);letter-spacing:.08em;flex-shrink:0;}
.mq-item strong{color:var(--fg);font-weight:700;}
.mq-dot{width:6px;height:6px;border-radius:50%;background:var(--acc-2);flex-shrink:0;box-shadow:0 0 8px var(--acc-2);}

/* MAIN */
main{padding:34px 40px 20px;max-width:1220px;margin:0 auto;width:100%;flex:1;}

/* BLOCK */
.block{margin-bottom:36px;animation:fadeUp .5s ease both;}
@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.block-head{display:flex;align-items:center;gap:14px;margin-bottom:14px;}
.block-num{
  padding:4px 10px;background:var(--bg-1);border:1px solid var(--bdr);border-radius:8px;
  font-family:var(--mono);font-size:.68rem;font-weight:700;color:var(--acc-2);letter-spacing:.1em;
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
}
.block-title{font-family:var(--ui);font-size:1rem;font-weight:700;letter-spacing:.16em;color:var(--fg);text-transform:uppercase;}
.block-line{flex:1;height:1px;background:linear-gradient(90deg,var(--bdr-2),transparent);}

/* GRID */
.grid{display:grid;gap:12px;}
.g-3{grid-template-columns:repeat(3,1fr);}
.g-4{grid-template-columns:repeat(4,1fr);}
.span2{grid-column:span 2;}

/* CARD */
.card{
  background:var(--bg-1);backdrop-filter:blur(20px) saturate(160%);-webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr);border-radius:var(--r);padding:18px 20px;box-shadow:var(--shadow);
  display:flex;flex-direction:column;gap:12px;
  transition:border-color .25s,transform .25s,box-shadow .25s;
  min-height:120px;position:relative;overflow:hidden;
}
.card::before{content:'';position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent,var(--bdr-2),transparent);}
.card:hover{border-color:var(--bdr-2);transform:translateY(-2px);box-shadow:0 14px 40px rgba(0,0,0,.5),0 0 0 1px rgba(124,92,255,.15);}
.card.mini{padding:14px 16px;gap:8px;min-height:100px;}

.card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.card-tag{font-family:var(--mono);font-size:.6rem;font-weight:600;letter-spacing:.18em;color:var(--fg-3);text-transform:uppercase;}
.card-ico{
  width:28px;height:28px;background:var(--bg-3);border:1px solid var(--bdr);border-radius:8px;
  display:grid;place-items:center;color:var(--acc-2);font-size:.85rem;flex-shrink:0;
}

/* VALUES */
.value-xl{font-family:var(--ui);font-size:3.6rem;font-weight:800;line-height:.9;color:var(--fg);letter-spacing:-.02em;word-break:break-word;}
.value-big{font-family:var(--ui);font-size:2.4rem;font-weight:800;line-height:.95;color:var(--fg);letter-spacing:-.02em;}
.value-md{font-family:var(--mono);font-size:.9rem;color:var(--fg);font-weight:600;word-break:break-word;line-height:1.4;}
.value-sm{font-family:var(--mono);font-size:.82rem;color:var(--fg);font-weight:600;word-break:break-all;line-height:1.4;}
.value-unit{font-family:var(--mono);font-size:.68rem;color:var(--fg-3);letter-spacing:.16em;font-weight:600;}
.value-note{font-family:var(--mono);font-size:.55rem;color:var(--fg-3);letter-spacing:.18em;text-transform:uppercase;font-weight:600;}
.value-line{display:flex;align-items:baseline;gap:10px;}
.value-link{display:inline-flex;align-items:center;gap:8px;font-family:var(--ui);font-size:1.05rem;font-weight:700;color:var(--acc-2);letter-spacing:.02em;transition:gap .25s;align-self:flex-start;}
.card-link{cursor:pointer;}
.card-link:hover .value-link{gap:14px;}

/* UPTIME */
.uptime{display:flex;align-items:flex-end;gap:6px;flex-wrap:wrap;}
.uptime-cell{
  display:flex;flex-direction:column;align-items:center;gap:4px;min-width:60px;padding:8px 6px;
  background:var(--bg-3);border:1px solid var(--bdr);border-radius:10px;
}
.uptime-num{font-family:var(--ui);font-size:1.9rem;font-weight:800;line-height:1;color:var(--fg);letter-spacing:-.02em;}
.uptime-lbl{font-family:var(--mono);font-size:.5rem;color:var(--fg-3);letter-spacing:.2em;font-weight:600;}
.uptime-slash{font-family:var(--ui);font-size:1.4rem;color:var(--fg-3);line-height:1;margin-bottom:18px;font-weight:300;}

/* BAR */
.bar{height:6px;background:var(--bg-3);border-radius:99px;overflow:hidden;position:relative;}
.bar-fill{height:100%;width:0%;background:linear-gradient(90deg,var(--acc),var(--acc-2));border-radius:99px;transition:width .4s ease;}

/* LIST CARD (Top endpoints / users) */
.list-card{
  background:var(--bg-1);backdrop-filter:blur(20px) saturate(160%);-webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr);border-radius:var(--r);box-shadow:var(--shadow);overflow:hidden;
}
.list-head,.list-row{
  display:grid;
  grid-template-columns:56px 1fr 100px 80px 90px 100px;
  align-items:center;
  padding:12px 18px;
  gap:10px;
  font-family:var(--mono);
  font-size:.7rem;
}
.list-head{
  background:rgba(0,0,0,.3);
  border-bottom:1px solid var(--bdr);
  color:var(--fg-3);
  font-weight:700;
  letter-spacing:.14em;
  font-size:.62rem;
  text-transform:uppercase;
}
.list-body{max-height:520px;overflow-y:auto;}
.list-body::-webkit-scrollbar{width:8px;}
.list-body::-webkit-scrollbar-track{background:rgba(0,0,0,.3);}
.list-body::-webkit-scrollbar-thumb{background:rgba(124,92,255,.35);border-radius:8px;}
.list-body::-webkit-scrollbar-thumb:hover{background:rgba(124,92,255,.6);}

.list-row{
  border-bottom:1px solid var(--bdr);
  color:var(--fg-2);
  transition:background .2s;
}
.list-row:last-child{border-bottom:none;}
.list-row:hover{background:rgba(124,92,255,.06);}
.list-empty{padding:24px;text-align:center;color:var(--fg-3);font-family:var(--mono);font-size:.75rem;}

.lr-rank{
  font-family:var(--ui);font-weight:800;font-size:.85rem;
  color:var(--fg-3);
  display:inline-flex;align-items:center;justify-content:center;
  width:32px;height:32px;border-radius:8px;
  background:var(--bg-3);border:1px solid var(--bdr);
}
.lr-rank.gold{color:#fbbf24;border-color:rgba(251,191,36,.4);background:rgba(251,191,36,.08);}
.lr-rank.silver{color:#cbd5e1;border-color:rgba(203,213,225,.3);background:rgba(203,213,225,.06);}
.lr-rank.bronze{color:#fb923c;border-color:rgba(251,146,60,.35);background:rgba(251,146,60,.07);}

.lr-path{
  font-family:var(--mono);font-size:.72rem;color:var(--fg);
  font-weight:600;word-break:break-all;line-height:1.4;
}
.lr-num{
  font-family:var(--mono);font-size:.72rem;font-weight:700;color:var(--fg);
  text-align:right;
}
.lr-num.ok{color:var(--ok);}
.lr-num.err{color:var(--err);}
.lr-num.warn{color:var(--acc-3);}
.lr-tag{
  display:inline-block;padding:3px 8px;border-radius:6px;
  font-family:var(--mono);font-size:.62rem;font-weight:700;letter-spacing:.06em;
  background:var(--bg-3);border:1px solid var(--bdr);color:var(--fg-2);
  text-align:center;
}
.lr-tag.ok{background:rgba(52,211,153,.12);border-color:rgba(52,211,153,.3);color:var(--ok);}
.lr-tag.err{background:rgba(248,113,113,.12);border-color:rgba(248,113,113,.3);color:var(--err);}
.lr-tag.warn{background:rgba(251,191,36,.12);border-color:rgba(251,191,36,.3);color:var(--acc-3);}

/* SANDBOX */
.sandbox{
  background:var(--bg-1);backdrop-filter:blur(20px) saturate(160%);-webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr);border-radius:var(--r);overflow:hidden;box-shadow:var(--shadow);
}
.sandbox-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--bdr);background:rgba(0,0,0,.25);}
.sandbox-method{
  font-family:var(--mono);font-size:.7rem;font-weight:700;color:var(--ok);
  padding:5px 10px;background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.25);
  border-radius:6px;letter-spacing:.1em;flex-shrink:0;
}
.sandbox-url{
  flex:1;padding:8px 14px;background:rgba(0,0,0,.35);border:1px solid var(--bdr);border-radius:8px;
  color:var(--fg);font-family:var(--mono);font-size:.78rem;outline:none;
  transition:border-color .2s,box-shadow .2s;min-width:0;
}
.sandbox-url:focus{border-color:var(--acc);box-shadow:0 0 0 3px rgba(124,92,255,.15);}
.sandbox-btn{
  padding:9px 18px;background:linear-gradient(135deg,var(--acc),var(--acc-2));color:#fff;border:none;
  border-radius:8px;font-family:var(--ui);font-size:.78rem;font-weight:700;letter-spacing:.08em;
  cursor:pointer;transition:transform .15s,box-shadow .15s,opacity .15s;flex-shrink:0;
  box-shadow:0 6px 18px rgba(124,92,255,.3);
}
.sandbox-btn:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(124,92,255,.5);}
.sandbox-btn:active{transform:none;}
.sandbox-btn.loading{opacity:.6;pointer-events:none;}
.sandbox-resp-head{
  display:flex;align-items:center;justify-content:space-between;padding:10px 16px;
  border-bottom:1px solid var(--bdr);font-family:var(--mono);font-size:.68rem;
  color:var(--fg-3);letter-spacing:.1em;
}
#sb-status.ok{color:var(--ok);}
#sb-status.err{color:var(--err);}
#sb-time{color:var(--acc-3);}
.sandbox-json{
  padding:16px 18px;margin:0;font-family:var(--mono);font-size:.76rem;line-height:1.7;
  color:#c9d1e6;max-height:480px;overflow:auto;background:rgba(0,0,0,.35);
  white-space:pre-wrap;word-break:break-word;
}
.sandbox-json::-webkit-scrollbar{width:10px;height:10px;}
.sandbox-json::-webkit-scrollbar-track{background:rgba(0,0,0,.3);}
.sandbox-json::-webkit-scrollbar-thumb{background:rgba(124,92,255,.4);border-radius:10px;}
.sandbox-json::-webkit-scrollbar-thumb:hover{background:rgba(124,92,255,.7);}
.sb-empty{color:var(--fg-3);font-style:italic;}

/* JSON colors */
.jk{color:#f472b6;}
.js{color:#a5f3fc;}
.jn{color:#fbbf24;}
.jb{color:#c4b5fd;}
.jnull{color:#94a3b8;}

/* FOOTER */
.foot{
  display:flex;align-items:center;justify-content:center;gap:16px;padding:22px 40px;
  border-top:1px solid var(--bdr);background:rgba(10,12,20,.55);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
  font-family:var(--mono);font-size:.62rem;letter-spacing:.16em;color:var(--fg-3);
  text-transform:uppercase;flex-wrap:wrap;
}
.foot strong{color:var(--acc-2);}

/* RESPONSIVE */
@media(max-width:900px){
  .topbar{padding:14px 20px;}
  .banner{height:260px;}
  .banner-content{left:20px;right:20px;bottom:20px;}
  main{padding:24px 20px;}
  .g-3,.g-4{grid-template-columns:repeat(2,1fr);}
  .brand-name{font-size:1rem;}
  .banner-title{font-size:clamp(2rem,10vw,3rem);}
  .list-head,.list-row{grid-template-columns:44px 1fr 80px 60px;font-size:.62rem;}
  .list-head span:nth-child(5),.list-row>:nth-child(5),
  .list-head span:nth-child(6),.list-row>:nth-child(6){display:none;}
}
@media(max-width:560px){
  .topbar{padding:12px 14px;flex-wrap:wrap;gap:10px;}
  .banner{height:220px;}
  .banner-content{left:16px;right:16px;bottom:16px;}
  main{padding:18px 14px;}
  .g-3,.g-4{grid-template-columns:1fr;}
  .span2{grid-column:span 1;}
  .value-xl{font-size:2.4rem;}
  .value-big{font-size:1.9rem;}
  .uptime-num{font-size:1.5rem;}
  .uptime-cell{min-width:48px;padding:6px 4px;}
  .uptime-slash{margin-bottom:14px;font-size:1.1rem;}
  .brand-name{font-size:.9rem;}
  .brand-mark{width:34px;height:34px;font-size:1.1rem;}
  .banner-meta{font-size:.58rem;gap:8px;}
  .sandbox-head{flex-wrap:wrap;}
  .sandbox-url{width:100%;}
  .list-head,.list-row{grid-template-columns:36px 1fr 70px;gap:6px;padding:10px 12px;font-size:.6rem;}
  .list-head span:nth-child(4),.list-row>:nth-child(4){display:none;}
}
`
  document.head.appendChild(style)

  /* ══════════════════════════════════════════════════════
     BANNER SLIDER
  ══════════════════════════════════════════════════════ */
  const bannerSlide = document.getElementById('banner-slide')
  let bgIndex = 0
  bannerSlide.style.backgroundImage = `url('${BG_SLIDES[0]}')`
  setInterval(() => {
    bgIndex = (bgIndex + 1) % BG_SLIDES.length
    bannerSlide.style.opacity = '0'
    setTimeout(() => {
      bannerSlide.style.backgroundImage = `url('${BG_SLIDES[bgIndex]}')`
      bannerSlide.style.opacity = '1'
    }, 800)
  }, 5000)

  /* ══════════════════════════════════════════════════════
     HELPERS
  ══════════════════════════════════════════════════════ */
  const $id = id => document.getElementById(id)
  const set = (id,val) => { const e=$id(id); if(e) e.textContent=val }
  const parseNum = s => {
    if(typeof s==='number')return s
    const m=String(s||'').match(/(\d+\.?\d*)/)
    return m?parseFloat(m[1]):0
  }
  const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')

  function setBar(id, pct){
    const el=$id(id); if(!el) return
    el.style.width=Math.min(Math.max(pct,0),100)+'%'
  }

  function setStatus(ok){
    const navChip = $id('nav-status')
    const heroChip = $id('hero-status')
    const inner = (label) => `<i class="${ok?'ok':'err'}"></i>${label}`
    if(navChip) navChip.innerHTML = inner(ok?'OPERATIONAL':'DEGRADED')
    if(heroChip) heroChip.innerHTML = inner(ok?'ALL SYSTEMS OPERATIONAL':'SYSTEM DEGRADED')
  }

  function renderClock(){
    const t = new Date().toLocaleTimeString()
    set('live-clock', t)
    set('footer-time', t)
  }

  function renderLatency(ms){
    set('v-latency', ms)
    setBar('lat-bar', Math.min((ms/500)*100,100))
  }

  function parseUptime(str){
    const m = String(str||'').match(/(\d+)D[,\s]+(\d+)H[,\s]+(\d+)M[,\s]+(\d+)S/i)
    if(m) return { d:+m[1], h:+m[2], m:+m[3], s:+m[4] }
    return { d:0, h:0, m:0, s:0 }
  }

  function renderUptime(str){
    const u = parseUptime(str)
    set('up-d', u.d)
    set('up-h', String(u.h).padStart(2,'0'))
    set('up-m', String(u.m).padStart(2,'0'))
    set('up-s', String(u.s).padStart(2,'0'))
  }

  /* ══════════════════════════════════════════════════════
     USER INFO · DETECT
  ══════════════════════════════════════════════════════ */
  let USER_BATTERY = { level:'—', charging:'—', supported:false, pct:0 }
  let USER_CONN    = '—'
  let USER_SCREEN  = `${window.innerWidth}x${window.innerHeight}`
  let USER_LANG    = navigator.language || '—'
  let USER_PLATFORM= navigator.platform || '—'
  let USER_CORES   = navigator.hardwareConcurrency || '—'
  let USER_LOAD_START = performance.now()

  function detectConnection(){
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection
    if(!c){ USER_CONN='UNKNOWN'; renderUserInfo(); return }
    const type = c.effectiveType || c.type || '—'
    const dl   = c.downlink ? c.downlink+'Mb/s' : ''
    const rtt  = c.rtt ? c.rtt+'ms' : ''
    USER_CONN = `${String(type).toUpperCase()}${dl?' · '+dl:''}${rtt?' · '+rtt:''}`
    renderUserInfo()
    if(c.addEventListener) c.addEventListener('change', detectConnection)
  }
  detectConnection()

  async function detectBattery(){
    if(!navigator.getBattery){ USER_BATTERY.supported=false; return }
    try{
      const b = await navigator.getBattery()
      USER_BATTERY.supported = true
      const update = () => {
        USER_BATTERY.pct      = Math.round(b.level*100)
        USER_BATTERY.level    = USER_BATTERY.pct+'%'
        USER_BATTERY.charging = b.charging ? 'CHARGING' : 'DISCHARGING'
        renderUserInfo()
      }
      update()
      b.addEventListener('levelchange', update)
      b.addEventListener('chargingchange', update)
    }catch{ USER_BATTERY.supported=false }
  }
  detectBattery()

  window.addEventListener('resize', () => {
    USER_SCREEN = `${window.innerWidth}x${window.innerHeight}`
    renderUserInfo()
  })

  function renderUserInfo(){
    set('u-screen', USER_SCREEN)
    set('u-lang', USER_LANG)
    set('u-cores', USER_CORES)
    set('u-platform', USER_PLATFORM)
    set('u-conn', USER_CONN)
    set('u-batt', `${USER_BATTERY.level} · ${USER_BATTERY.charging}`)
    setBar('u-batt-bar', USER_BATTERY.pct)
    const loadMs = Math.round(performance.now() - USER_LOAD_START)
    set('u-load', loadMs+' MS')
  }
  setInterval(renderUserInfo, 1000)
  renderUserInfo()

  /* ══════════════════════════════════════════════════════
     MARQUEE
  ══════════════════════════════════════════════════════ */
  function renderMarquee(){
    const track = $id('marquee-track')
    if(!track) return
    const battPct = USER_BATTERY.pct
    const battIcon = battPct<=20?'🔴':battPct<=50?'🟡':'🟢'

    const items = [
      { l:'SCREEN', v:USER_SCREEN },
      { l:'LANG',   v:USER_LANG },
      { l:'CORES',  v:USER_CORES },
      { l:'PLATFORM', v:USER_PLATFORM },
      { l:'CONNECTION', v:USER_CONN },
      { l:'BATTERY', v:`${battIcon} ${USER_BATTERY.level} · ${USER_BATTERY.charging}` },
    ]
    const html = items.map(i=>`
      <span class="mq-item"><span class="mq-dot"></span>${i.l}: <strong>${i.v}</strong></span>
    `).join('')
    track.innerHTML = html + html
  }
  setInterval(renderMarquee, 2000)
  renderMarquee()

  /* ══════════════════════════════════════════════════════
     SANDBOX · endpoint runner
  ══════════════════════════════════════════════════════ */
  const sbRun = $id('sb-run')
  const sbUrl = $id('sb-url')
  const sbJson = $id('sb-json')
  const sbStatus = $id('sb-status')
  const sbTime = $id('sb-time')

  function hl(json){
    json = json.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    return json.replace(
      /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
      m=>{
        if(/^"/.test(m)) return `<span class="${/:$/.test(m)?'jk':'js'}">${m}</span>`
        if(/true|false/.test(m)) return `<span class="jb">${m}</span>`
        if(/null/.test(m)) return `<span class="jnull">${m}</span>`
        return `<span class="jn">${m}</span>`
      }
    )
  }

  async function runSandbox(){
    const url = sbUrl.value.trim()
    if(!url) return
    sbRun.classList.add('loading')
    sbRun.textContent = '⏳ RUNNING'
    sbStatus.textContent = 'FETCHING…'
    sbStatus.className = ''
    sbTime.textContent = '—'
    sbJson.innerHTML = '<span class="sb-empty">// fetching...</span>'

    const fullUrl = url.startsWith('http') ? url : (window.location.origin + (url.startsWith('/')?'':'/') + url)
    const t0 = performance.now()
    try{
      const r = await fetch(fullUrl, { cache:'no-store' })
      const ms = Math.round(performance.now() - t0)
      const ct = r.headers.get('content-type') || ''
      const text = await r.text()

      sbStatus.textContent = `HTTP ${r.status} ${r.statusText || ''}`.trim()
      sbStatus.className = r.ok ? 'ok' : 'err'
      sbTime.textContent = `${ms}ms`

      if(ct.includes('application/json')){
        try{
          const obj = JSON.parse(text)
          sbJson.innerHTML = hl(JSON.stringify(obj, null, 2))
        }catch{
          sbJson.textContent = text
        }
      }else{
        sbJson.textContent = text || '(empty)'
      }
    }catch(err){
      const ms = Math.round(performance.now() - t0)
      sbStatus.textContent = 'NETWORK ERROR'
      sbStatus.className = 'err'
      sbTime.textContent = `${ms}ms`
      sbJson.innerHTML = `<span style="color:var(--err)">${err.message}</span>`
    }finally{
      sbRun.classList.remove('loading')
      sbRun.textContent = '▶ RUN'
    }
  }

  sbRun.addEventListener('click', runSandbox)
  sbUrl.addEventListener('keydown', e => { if(e.key === 'Enter') runSandbox() })

  /* ══════════════════════════════════════════════════════
     FETCH STATUS · /api/info (cada 1s)
  ══════════════════════════════════════════════════════ */
  async function fetchStatus(){
    try{
      const t0 = performance.now()
      const r  = await fetch('/api/info',{cache:'no-store'})
      const clientMs = Math.round(performance.now() - t0)
      const response = await r.json()
      const d = response.data || response

      set('v-latency', d.latency || clientMs+'ms')
      setBar('lat-bar', Math.min(parseNum(d.latency||clientMs)/500*100,100))
      setStatus(r.ok)

      set('v-creator',    d.creator || '—')
      set('v-version',    d.version || '—')
      set('v-limit',      d.limit !== undefined ? d.limit.toLocaleString()+' / DAY' : '—')
      set('v-endpoints',  d.endpoints || '—')
      set('v-leak',       d.status?.memoryLeak ? 'DETECTED' : 'NONE')

      if(d.uptime) renderUptime(d.uptime)

      const ram = d.ram || {}
      set('v-ram-rss',    ram.rss || '—')
      set('v-heap-used',  ram.heapUsed || '—')
      set('v-heap-total', ram.heapTotal || '—')
      set('v-ram-usage',  ram.usage || '—')
      setBar('ram-bar', parseNum(ram.usage))

      const sys = d.system || {}
      set('v-sys-total', sys.totalmem || '—')
      set('v-sys-used',  sys.usedmem  || '—')
      set('v-sys-free',  sys.freemem  || '—')
      set('v-sys-usage', sys.memUsage || '—')
      setBar('sysmem-bar', parseNum(sys.memUsage))

      const disk = d.disk || {}
      set('v-disk-total', disk.total || '—')
      set('v-disk-used',  disk.used  || '—')
      set('v-disk-free',  disk.free  || '—')
      set('v-disk-usage', disk.usage || '—')
      setBar('disk-bar', parseNum(disk.usage))

      const proc = d.process || {}
      set('v-node',     proc.node     || '—')
      set('v-pid',      proc.pid !== undefined ? proc.pid : '—')
      set('v-platform', proc.platform || '—')
      set('v-arch',     proc.arch     || '—')

      set('v-hostname',  sys.hostname || '—')
      set('v-release',   sys.release  || '—')
      set('v-cpus',      sys.cpus ? sys.cpus+' CORES' : '—')
      set('v-cpu-model', sys.model    || '—')
      set('v-load-1',    sys.load?.['1m']  || '—')
      set('v-load-5',    sys.load?.['5m']  || '—')
      set('v-load-15',   sys.load?.['15m'] || '—')

    }catch(e){
      setStatus(false)
      renderLatency(999)
    }
  }

  /* ══════════════════════════════════════════════════════
     FETCH DATABASE · /src/database.json (cada 1s)
  ══════════════════════════════════════════════════════ */
  async function fetchDB(){
    try{
      const r = await fetch('/src/database.json',{cache:'no-store'})
      if(!r.ok) return
      const data = await r.json()
      renderDB(data)
    }catch{}
  }

  function renderDB(data){
    if(!data) return

    const eps   = data.endpoints || {}
    const users = data.users || {}
    const epKeys = Object.keys(eps)
    const userKeys = Object.keys(users)

    let totalReq = 0, totalErr = 0
    Object.values(eps).forEach(e=>{
      totalReq += e.count  || 0
      totalErr += e.errors || 0
    })
    const totalReqGlobal = data.total_requests ?? totalReq

    // Update global traffic
    set('v-requests', totalReqGlobal.toLocaleString())

    // Update DB block
    set('db-total', totalReqGlobal.toLocaleString())
    set('db-users', userKeys.length)
    set('db-eps',   epKeys.length)
    set('db-errs',  totalErr)

    // Top 10 endpoints
    const topEps = Object.entries(eps)
      .sort((a,b)=> (b[1].count||0) - (a[1].count||0))
      .slice(0,10)

    const rankCls = i => i===0?'gold':i===1?'silver':i===2?'bronze':''

    const epHtml = topEps.length ? topEps.map(([path, st], i) => {
      const statusOk = st.status === 200
      return `
      <div class="list-row">
        <span class="lr-rank ${rankCls(i)}">${String(i+1).padStart(2,'0')}</span>
        <span class="lr-path">${esc(path)}</span>
        <span class="lr-num">${(st.count||0).toLocaleString()}</span>
        <span class="lr-num ${st.errors>0?'err':'ok'}">${st.errors||0}</span>
        <span class="lr-num warn">${st.ms??'—'}ms</span>
        <span><span class="lr-tag ${statusOk?'ok':'err'}">${st.status??'—'}</span></span>
      </div>`
    }).join('') : '<div class="list-empty">// sin datos</div>'

    $id('top-endpoints').innerHTML = epHtml

    // Users
    const topUsers = Object.entries(users)
      .sort((a,b)=> (b[1].count||0) - (a[1].count||0))

    const userHtml = topUsers.length ? topUsers.map(([ip, info], i) => `
      <div class="list-row" style="grid-template-columns:56px 1fr 100px 140px;">
        <span class="lr-rank ${rankCls(i)}">${String(i+1).padStart(2,'0')}</span>
        <span class="lr-path">${esc(ip)}</span>
        <span class="lr-num">${(info.count||0).toLocaleString()}</span>
        <span class="lr-num" style="color:var(--fg-3);font-size:.65rem">${esc(info.date||'—')}</span>
      </div>
    `).join('') : '<div class="list-empty">// sin usuarios</div>'

    $id('top-users').innerHTML = userHtml
  }

  /* ══════════════════════════════════════════════════════
     TICK
  ══════════════════════════════════════════════════════ */
  setInterval(renderClock, 1000)
  renderClock()

  fetchStatus()
  fetchDB()
  setInterval(fetchStatus, 1000)
  setInterval(fetchDB,     1000)
})