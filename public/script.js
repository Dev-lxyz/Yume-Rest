'use strict';

/* ══════════════════════════════════════════════════════
   NEXUS LIGHT · NEO-BRUTALISM STATUS DASHBOARD
   ══════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', () => {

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
      <a href="/docs" class="btn-brut">DOCS ↗</a>
    </nav>
  </header>

  <section class="hero">
    <div class="hero-inner">
      <div class="hero-tag">LIVE / V3.5.0</div>
      <h1 class="hero-title">
        <span>API</span>
        <span class="accent">STATUS<span class="dot">.</span></span>
      </h1>
      <div class="hero-meta">
        <span class="status-chip" id="hero-status"><i></i>CONNECTING…</span>
        <span class="meta-item">◆ LIVE METRICS</span>
        <span class="meta-item">◆ REFRESH 1S</span>
        <span class="meta-item" id="live-clock">--:--:--</span>
      </div>
    </div>
  </section>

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
          <div class="card-head">
            <span class="card-tag">LATENCY</span>
            <span class="card-ico">⚡</span>
          </div>
          <div class="value-line">
            <span class="value-big" id="v-latency">—</span>
            <span class="value-unit">MS</span>
          </div>
          <div class="bar"><div class="bar-fill" id="lat-bar"></div></div>
        </article>

        <article class="card">
          <div class="card-head">
            <span class="card-tag">CREATOR</span>
            <span class="card-ico">★</span>
          </div>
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
          <div class="card-head">
            <span class="card-tag">TOTAL REQUESTS</span>
            <span class="card-ico">↻</span>
          </div>
          <span class="value-xl" id="v-requests">—</span>
        </article>
        <article class="card">
          <div class="card-head"><span class="card-tag">ENDPOINTS</span><span class="card-ico">◆</span></div>
          <span class="value-md" id="v-endpoints">—</span>
        </article>
        <article class="card">
          <div class="card-head"><span class="card-tag">RATE LIMIT</span><span class="card-ico">◉</span></div>
          <span class="value-md" id="v-limit">—</span>
        </article>
      </div>
    </section>

    <!-- 03 · RAM -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">03</span>
        <span class="block-title">MEMORY · RAM</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">RSS</span></div><span class="value-sm" id="v-ram-rss">—</span><span class="value-note">REAL PROC</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">HEAP USED</span></div><span class="value-sm" id="v-heap-used">—</span><span class="value-note">V8 ACTIVE</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">HEAP TOTAL</span></div><span class="value-sm" id="v-heap-total">—</span><span class="value-note">V8 TOTAL</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USAGE</span></div><span class="value-sm" id="v-ram-usage">—</span><div class="bar"><div class="bar-fill" id="ram-bar"></div></div></article>
      </div>
    </section>

    <!-- 04 · SYSTEM MEM -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">04</span>
        <span class="block-title">SYSTEM MEMORY</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">TOTAL</span></div><span class="value-sm" id="v-sys-total">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USED</span></div><span class="value-sm" id="v-sys-used">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">FREE</span></div><span class="value-sm" id="v-sys-free">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USAGE</span></div><span class="value-sm" id="v-sys-usage">—</span><div class="bar"><div class="bar-fill" id="sysmem-bar"></div></div></article>
      </div>
    </section>

    <!-- 05 · DISK -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">05</span>
        <span class="block-title">DISK · STORAGE</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">TOTAL</span></div><span class="value-sm" id="v-disk-total">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USED</span></div><span class="value-sm" id="v-disk-used">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">FREE</span></div><span class="value-sm" id="v-disk-free">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">USAGE</span></div><span class="value-sm" id="v-disk-usage">—</span><div class="bar"><div class="bar-fill" id="disk-bar"></div></div></article>
      </div>
    </section>

    <!-- 06 · SYSTEM RUNTIME -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">06</span>
        <span class="block-title">SYSTEM · RUNTIME</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-4">
        <article class="card mini"><div class="card-head"><span class="card-tag">NODE</span></div><span class="value-sm" id="v-node">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">PID</span></div><span class="value-sm" id="v-pid">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">PLATFORM</span></div><span class="value-sm" id="v-platform">—</span></article>
        <article class="card mini"><div class="card-head"><span class="card-tag">ARCH</span></div><span class="value-sm" id="v-arch">—</span></article>
      </div>
    </section>

    <!-- 07 · HOST -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">07</span>
        <span class="block-title">HOST · HARDWARE</span>
        <span class="block-line"></span>
      </div>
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

    <!-- 08 · META -->
    <section class="block">
      <div class="block-head">
        <span class="block-num">08</span>
        <span class="block-title">META · INFO</span>
        <span class="block-line"></span>
      </div>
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

    <div id="api-stats-container"></div>
    <div id="user-info-container"></div>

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
     STYLES · NEO-BRUTALISM
  ══════════════════════════════════════════════════════ */
  const style = document.createElement('style')
  style.textContent = `
@import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Space+Mono:wght@400;700&family=Inter:wght@400;500;700;800&display=swap');

*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

:root{
  --bg:#f4f1e8;
  --bg-1:#fffdf5;
  --bg-2:#ffe9a8;
  --bg-3:#ffd166;
  --fg:#0a0a0a;
  --fg-2:#2b2b2b;
  --acc:#ff5a1f;
  --acc-2:#00b4d8;
  --acc-3:#ffd60a;
  --err:#e63946;
  --ok:#06d6a0;
  --bdr:#0a0a0a;
  --bdr-w:3px;
  --shadow:6px 6px 0 var(--bdr);
  --shadow-sm:4px 4px 0 var(--bdr);
  --shadow-lg:8px 8px 0 var(--bdr);
  --mono:'Space Mono',monospace;
  --disp:'Bebas Neue',sans-serif;
  --ui:'Inter',sans-serif;
}

html,body{
  min-height:100%;
  background:var(--bg);
  color:var(--fg);
  font-family:var(--ui);
  -webkit-font-smoothing:antialiased;
  background-image:
    linear-gradient(0deg,transparent 23px,var(--bdr) 24px),
    linear-gradient(90deg,transparent 23px,var(--bdr) 24px);
  background-size:24px 24px;
  background-position:-1px -1px;
}
body::before{
  content:'';
  position:fixed;inset:0;
  background:var(--bg);
  opacity:.9;
  z-index:0;
  pointer-events:none;
}
#app{
  position:relative;
  z-index:1;
  min-height:100vh;
  display:flex;
  flex-direction:column;
}

/* ═════════ TOPBAR ═════════ */
.topbar{
  display:flex;
  align-items:center;
  justify-content:space-between;
  padding:20px 40px;
  background:var(--bg-1);
  border-bottom:var(--bdr-w) solid var(--bdr);
  position:sticky;
  top:0;
  z-index:100;
  gap:20px;
}
.brand{display:flex;align-items:center;gap:14px;}
.brand-mark{
  width:48px;height:48px;
  background:var(--fg);
  color:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  display:grid;place-items:center;
  font-family:var(--disp);
  font-size:1.9rem;
  line-height:1;
  box-shadow:var(--shadow-sm);
  transition:transform .15s var(--ease);
}
.brand-mark:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--bdr);}
.brand-name{
  font-family:var(--disp);
  font-size:1.9rem;
  letter-spacing:.06em;
  line-height:1;
  color:var(--fg);
}
.brand-sub{
  font-family:var(--mono);
  font-size:.6rem;
  letter-spacing:.35em;
  color:var(--fg-2);
  margin-top:2px;
}
.topnav{display:flex;align-items:center;gap:14px;}
.status-chip{
  display:inline-flex;
  align-items:center;
  gap:9px;
  padding:8px 14px;
  background:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  font-family:var(--mono);
  font-size:.7rem;
  font-weight:700;
  letter-spacing:.14em;
  box-shadow:var(--shadow-sm);
}
.status-chip i{
  width:10px;height:10px;
  border-radius:50%;
  background:var(--fg-2);
  border:2px solid var(--bdr);
  flex-shrink:0;
  transition:background .2s;
}
.status-chip i.ok{background:var(--ok);animation:pulse 1.6s infinite;}
.status-chip i.err{background:var(--err);}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}

.btn-brut{
  display:inline-flex;align-items:center;gap:8px;
  padding:10px 20px;
  background:var(--acc);
  color:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  font-family:var(--mono);
  font-size:.72rem;
  font-weight:700;
  letter-spacing:.16em;
  text-decoration:none;
  box-shadow:var(--shadow-sm);
  transition:transform .15s var(--ease),box-shadow .15s var(--ease);
  cursor:pointer;
}
.btn-brut:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--bdr);}
.btn-brut:active{transform:translate(2px,2px);box-shadow:2px 2px 0 var(--bdr);}

/* ═════════ HERO ═════════ */
.hero{
  padding:60px 40px 40px;
  border-bottom:var(--bdr-w) solid var(--bdr);
  background:var(--bg-2);
  position:relative;
  overflow:hidden;
}
.hero::after{
  content:'///';
  position:absolute;
  right:40px;
  bottom:20px;
  font-family:var(--disp);
  font-size:9rem;
  color:var(--fg);
  opacity:.08;
  line-height:1;
  pointer-events:none;
  letter-spacing:-.05em;
}
.hero-inner{
  max-width:1180px;
  margin:0 auto;
  width:100%;
  position:relative;
  z-index:1;
}
.hero-tag{
  display:inline-block;
  padding:6px 14px;
  background:var(--fg);
  color:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  font-family:var(--mono);
  font-size:.65rem;
  font-weight:700;
  letter-spacing:.22em;
  margin-bottom:22px;
  box-shadow:var(--shadow-sm);
}
.hero-title{
  font-family:var(--disp);
  font-size:clamp(4rem,13vw,9rem);
  line-height:.85;
  letter-spacing:.01em;
  color:var(--fg);
  display:flex;
  flex-direction:column;
  text-transform:uppercase;
  margin-bottom:22px;
}
.hero-title .accent{color:var(--acc);}
.hero-title .dot{color:var(--fg);}
.hero-meta{
  display:flex;align-items:center;gap:16px;
  flex-wrap:wrap;
  font-family:var(--mono);
  font-size:.68rem;
  font-weight:700;
  letter-spacing:.16em;
  color:var(--fg-2);
}
.meta-item{
  padding:7px 12px;
  background:var(--bg-1);
  border:2px solid var(--bdr);
  box-shadow:3px 3px 0 var(--bdr);
}

/* ═════════ MAIN ═════════ */
main{
  padding:40px;
  max-width:1180px;
  margin:0 auto;
  width:100%;
  flex:1;
}

/* ═════════ BLOCK ═════════ */
.block{margin-bottom:44px;animation:fadeUp .5s var(--ease) both;}
.block:nth-child(1){animation-delay:.02s}
.block:nth-child(2){animation-delay:.06s}
.block:nth-child(3){animation-delay:.10s}
.block:nth-child(4){animation-delay:.14s}
.block:nth-child(5){animation-delay:.18s}
.block:nth-child(6){animation-delay:.22s}
.block:nth-child(7){animation-delay:.26s}
.block:nth-child(8){animation-delay:.30s}
@keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}

.block-head{
  display:flex;align-items:center;gap:14px;
  margin-bottom:16px;
}
.block-num{
  padding:5px 11px;
  background:var(--fg);
  color:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  font-family:var(--mono);
  font-size:.75rem;
  font-weight:700;
  letter-spacing:.1em;
  box-shadow:3px 3px 0 var(--bdr);
}
.block-title{
  font-family:var(--disp);
  font-size:1.7rem;
  letter-spacing:.1em;
  color:var(--fg);
  text-transform:uppercase;
  line-height:1;
}
.block-line{
  flex:1;
  height:var(--bdr-w);
  background:var(--bdr);
}

/* ═════════ GRID ═════════ */
.grid{
  display:grid;
  gap:14px;
}
.g-3{grid-template-columns:repeat(3,1fr);}
.g-4{grid-template-columns:repeat(4,1fr);}
.span2{grid-column:span 2;}

/* ═════════ CARD ═════════ */
.card{
  background:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  padding:18px 20px;
  box-shadow:var(--shadow);
  display:flex;
  flex-direction:column;
  gap:12px;
  transition:transform .15s var(--ease),box-shadow .15s var(--ease);
  min-height:120px;
  position:relative;
}
.card:hover{transform:translate(-2px,-2px);box-shadow:8px 8px 0 var(--bdr);}
.card.mini{padding:14px 16px;gap:9px;min-height:96px;}

.card-head{
  display:flex;align-items:center;justify-content:space-between;
  gap:10px;
  padding-bottom:10px;
  border-bottom:2px solid var(--bdr);
}
.card-tag{
  font-family:var(--mono);
  font-size:.62rem;
  font-weight:700;
  letter-spacing:.2em;
  color:var(--fg);
  text-transform:uppercase;
}
.card-ico{
  width:26px;height:26px;
  background:var(--bg-3);
  border:2px solid var(--bdr);
  display:grid;place-items:center;
  font-family:var(--mono);
  font-size:.8rem;
  font-weight:700;
  color:var(--fg);
  flex-shrink:0;
}

/* ═════════ VALUES ═════════ */
.value-xl{
  font-family:var(--disp);
  font-size:4.6rem;
  line-height:.88;
  color:var(--fg);
  letter-spacing:.01em;
  word-break:break-word;
}
.value-big{
  font-family:var(--disp);
  font-size:3rem;
  line-height:.9;
  color:var(--fg);
}
.value-md{
  font-family:var(--mono);
  font-size:1rem;
  color:var(--fg);
  font-weight:700;
  word-break:break-word;
  line-height:1.35;
}
.value-sm{
  font-family:var(--mono);
  font-size:.9rem;
  color:var(--fg);
  font-weight:700;
  word-break:break-all;
  line-height:1.35;
}
.value-unit{
  font-family:var(--mono);
  font-size:.72rem;
  color:var(--fg-2);
  letter-spacing:.18em;
  font-weight:700;
}
.value-note{
  font-family:var(--mono);
  font-size:.55rem;
  color:var(--fg-2);
  letter-spacing:.2em;
  text-transform:uppercase;
  font-weight:700;
}
.value-line{display:flex;align-items:baseline;gap:10px;}

.value-link{
  display:inline-flex;align-items:center;gap:8px;
  font-family:var(--disp);
  font-size:1.9rem;
  letter-spacing:.06em;
  color:var(--fg);
  padding:6px 14px;
  background:var(--bg-3);
  border:var(--bdr-w) solid var(--bdr);
  align-self:flex-start;
  box-shadow:3px 3px 0 var(--bdr);
  transition:transform .15s var(--ease);
}
.card-link{cursor:pointer;}
.card-link:hover .value-link{transform:translate(-2px,-2px);box-shadow:5px 5px 0 var(--bdr);}

/* ═════════ UPTIME ═════════ */
.uptime{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap;}
.uptime-cell{
  display:flex;flex-direction:column;align-items:center;gap:6px;
  min-width:72px;
  padding:10px 8px;
  background:var(--bg-3);
  border:2px solid var(--bdr);
  box-shadow:3px 3px 0 var(--bdr);
}
.uptime-num{
  font-family:var(--disp);
  font-size:2.6rem;
  line-height:1;
  color:var(--fg);
}
.uptime-lbl{
  font-family:var(--mono);
  font-size:.55rem;
  color:var(--fg);
  letter-spacing:.2em;
  font-weight:700;
}
.uptime-slash{
  font-family:var(--disp);
  font-size:2rem;
  color:var(--fg);
  line-height:1;
  margin-bottom:20px;
}

/* ═════════ BAR ═════════ */
.bar{
  height:14px;
  background:var(--bg-2);
  border:2px solid var(--bdr);
  overflow:hidden;
  position:relative;
}
.bar-fill{
  height:100%;
  width:0%;
  background:var(--acc);
  transition:width .4s var(--ease);
}

/* ═════════ STATS ═════════ */
#api-stats-container, #user-info-container{
  margin-bottom:44px;
}
.stats-section{
  background:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  padding:22px 24px;
  box-shadow:var(--shadow-lg);
  animation:fadeUp .4s var(--ease) both;
}
.section-head{
  display:flex;align-items:center;gap:14px;
  padding-bottom:16px;
  margin-bottom:20px;
  border-bottom:2px solid var(--bdr);
}
.section-icon{
  width:38px;height:38px;
  background:var(--bg-3);
  border:2px solid var(--bdr);
  display:grid;place-items:center;
  font-family:var(--mono);
  font-size:1rem;
  font-weight:700;
  color:var(--fg);
  box-shadow:3px 3px 0 var(--bdr);
  flex-shrink:0;
}
.section-title{
  font-family:var(--disp);
  font-size:1.5rem;
  letter-spacing:.1em;
  color:var(--fg);
  text-transform:uppercase;
  line-height:1;
}
.section-sub{
  font-family:var(--mono);
  font-size:.6rem;
  color:var(--fg-2);
  letter-spacing:.18em;
  margin-left:auto;
  text-transform:uppercase;
  font-weight:700;
}

/* ═════════ STAT BOXES ═════════ */
.stats-grid{
  display:grid;
  grid-template-columns:repeat(auto-fill,minmax(180px,1fr));
  gap:12px;
}
.stat-box{
  background:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  padding:14px 16px;
  box-shadow:var(--shadow-sm);
  transition:transform .15s var(--ease),box-shadow .15s var(--ease);
}
.stat-box:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--bdr);}
.stat-box-icon{
  width:30px;height:30px;
  background:var(--bg-3);
  border:2px solid var(--bdr);
  display:grid;place-items:center;
  font-family:var(--mono);
  font-size:.9rem;
  font-weight:700;
  color:var(--fg);
  margin-bottom:12px;
}
.stat-lbl{
  font-family:var(--mono);
  font-size:.58rem;
  letter-spacing:.18em;
  color:var(--fg-2);
  text-transform:uppercase;
  margin-bottom:8px;
  font-weight:700;
}
.stat-num{
  font-family:var(--disp);
  font-size:2.2rem;
  line-height:1;
  color:var(--fg);
  letter-spacing:.02em;
}

/* ═════════ ENDPOINTS ═════════ */
.ep-scroll{
  max-height:560px;
  overflow-y:auto;
  display:flex;
  flex-direction:column;
  gap:12px;
  padding-right:8px;
}
.ep-scroll::-webkit-scrollbar{width:10px;}
.ep-scroll::-webkit-scrollbar-track{background:var(--bg-2);border:2px solid var(--bdr);}
.ep-scroll::-webkit-scrollbar-thumb{background:var(--fg);border:2px solid var(--bdr);}

.ep-card{
  background:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  padding:14px 16px;
  display:grid;
  grid-template-columns:auto 1fr;
  gap:14px;
  align-items:start;
  box-shadow:var(--shadow-sm);
  transition:transform .15s var(--ease),box-shadow .15s var(--ease);
}
.ep-card:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--bdr);}
.ep-rank{
  width:44px;height:44px;
  background:var(--bg-3);
  border:var(--bdr-w) solid var(--bdr);
  display:grid;place-items:center;
  font-family:var(--disp);
  font-size:1.5rem;
  color:var(--fg);
  flex-shrink:0;
  box-shadow:3px 3px 0 var(--bdr);
}
.ep-rank.gold{background:var(--acc-3);}
.ep-rank.silver{background:var(--bg-2);}
.ep-rank.bronze{background:var(--acc);color:var(--bg-1);}

.ep-path{
  font-family:var(--mono);
  font-size:.78rem;
  color:var(--fg);
  margin-bottom:10px;
  word-break:break-all;
  line-height:1.5;
  font-weight:700;
  padding:6px 10px;
  background:var(--bg-2);
  border:2px solid var(--bdr);
  display:inline-block;
}
.ep-meta{display:flex;flex-wrap:wrap;gap:6px;}
.ep-pill{
  display:inline-flex;align-items:center;gap:5px;
  font-family:var(--mono);
  font-size:.6rem;
  padding:4px 9px;
  border:2px solid var(--bdr);
  background:var(--bg-1);
  color:var(--fg);
  letter-spacing:.04em;
  font-weight:700;
  box-shadow:2px 2px 0 var(--bdr);
}
.ep-pill.p-req{background:var(--acc-2);color:var(--bg-1);}
.ep-pill.p-err{background:var(--err);color:var(--bg-1);}
.ep-pill.p-ms{background:var(--acc-3);}
.ep-pill.p-st{background:var(--ok);color:var(--bg-1);}
.ep-pill.p-method{background:var(--fg);color:var(--bg-1);}
.ep-pill.p-cat{background:var(--bg-3);}

/* ═════════ USER CARDS ═════════ */
.users-grid{
  display:grid;
  grid-template-columns:repeat(auto-fill,minmax(260px,1fr));
  gap:14px;
}
.user-card{
  background:var(--bg-1);
  border:var(--bdr-w) solid var(--bdr);
  padding:16px;
  box-shadow:var(--shadow-sm);
  transition:transform .15s var(--ease),box-shadow .15s var(--ease);
  display:flex;
  flex-direction:column;
  gap:12px;
}
.user-card:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--bdr);}
.user-head{
  display:flex;align-items:center;gap:10px;
  padding-bottom:10px;
  border-bottom:2px solid var(--bdr);
}
.user-avatar{
  width:34px;height:34px;
  background:var(--fg);
  color:var(--bg-1);
  border:2px solid var(--bdr);
  display:grid;place-items:center;
  font-family:var(--disp);
  font-size:1.1rem;
  flex-shrink:0;
}
.user-ip{
  font-family:var(--mono);
  font-size:.72rem;
  color:var(--fg);
  font-weight:700;
  word-break:break-all;
  line-height:1.2;
}
.user-ip-sub{
  font-family:var(--mono);
  font-size:.58rem;
  color:var(--fg-2);
  margin-top:2px;
  letter-spacing:.1em;
}
.user-count-block{
  display:flex;align-items:baseline;gap:8px;
}
.user-count{
  font-family:var(--disp);
  font-size:2.4rem;
  color:var(--fg);
  line-height:1;
}
.user-count-lbl{
  font-family:var(--mono);
  font-size:.6rem;
  color:var(--fg-2);
  letter-spacing:.16em;
  font-weight:700;
}
.user-meta-grid{
  display:grid;
  grid-template-columns:1fr 1fr;
  gap:6px;
}
.user-meta-item{
  padding:6px 8px;
  background:var(--bg-2);
  border:2px solid var(--bdr);
  display:flex;
  flex-direction:column;
  gap:3px;
}
.user-meta-key{
  font-family:var(--mono);
  font-size:.5rem;
  letter-spacing:.16em;
  color:var(--fg-2);
  font-weight:700;
  text-transform:uppercase;
}
.user-meta-val{
  font-family:var(--mono);
  font-size:.68rem;
  color:var(--fg);
  font-weight:700;
  word-break:break-word;
}

/* Battery bar */
.batt-bar{
  height:10px;
  border:2px solid var(--bdr);
  background:var(--bg-2);
  position:relative;
  overflow:hidden;
}
.batt-fill{
  height:100%;
  background:var(--ok);
  transition:width .4s var(--ease);
}
.batt-fill.warn{background:var(--acc-3);}
.batt-fill.err{background:var(--err);}

/* ═════════ FOOTER ═════════ */
.foot{
  display:flex;align-items:center;justify-content:center;
  gap:16px;
  padding:24px 40px;
  background:var(--fg);
  color:var(--bg-1);
  font-family:var(--mono);
  font-size:.65rem;
  letter-spacing:.18em;
  text-transform:uppercase;
  font-weight:700;
  border-top:var(--bdr-w) solid var(--bdr);
  flex-wrap:wrap;
}
.foot strong{color:var(--acc-3);}

/* ═════════ RESPONSIVE ═════════ */
@media(max-width:900px){
  .topbar{padding:14px 20px;}
  .hero{padding:40px 20px 28px;}
  main{padding:24px 20px;}
  .g-3,.g-4{grid-template-columns:repeat(2,1fr);}
  .stats-grid{grid-template-columns:1fr 1fr;}
  .brand-name{font-size:1.5rem;}
  .hero-title{font-size:clamp(3rem,16vw,5rem);}
}
@media(max-width:560px){
  .topbar{padding:12px 14px;flex-wrap:wrap;gap:10px;}
  .hero{padding:32px 16px 20px;}
  .hero::after{display:none;}
  main{padding:18px 14px;}
  .g-3,.g-4{grid-template-columns:1fr;}
  .span2{grid-column:span 1;}
  .stats-grid{grid-template-columns:1fr;}
  .users-grid{grid-template-columns:1fr;}
  .value-xl{font-size:3rem;}
  .value-big{font-size:2.2rem;}
  .uptime-num{font-size:1.8rem;}
  .uptime-cell{min-width:56px;padding:8px 6px;}
  .uptime-slash{margin-bottom:14px;font-size:1.5rem;}
  .brand-name{font-size:1.3rem;}
  .brand-mark{width:38px;height:38px;font-size:1.5rem;}
  .hero-meta{font-size:.58rem;gap:8px;}
}
`
  document.head.appendChild(style)

  /* ══════════════════════════════════════════════════════
     HELPERS
  ══════════════════════════════════════════════════════ */
  const $id = id => document.getElementById(id)
  const set = (id,val) => { const e=$id(id); if(e) e.textContent=val }
  const setHTML = (id,html) => { const e=$id(id); if(e) e.innerHTML=html }
  const parseNum = s => {
    if(typeof s==='number')return s
    const m=String(s||'').match(/(\d+\.?\d*)/)
    return m?parseFloat(m[1]):0
  }

  function setBar(id, pct){
    const el=$id(id); if(!el) return
    el.style.width=Math.min(Math.max(pct,0),100)+'%'
  }

  function setStatus(ok){
    const navDot = document.querySelector('#nav-status i')
    const navChip = $id('nav-status')
    const heroChip = $id('hero-status')
    if(navDot) navDot.className = ok?'ok':'err'
    if(navChip) navChip.innerHTML = `<i class="${ok?'ok':'err'}"></i>${ok?'OPERATIONAL':'DEGRADED'}`
    if(heroChip) heroChip.innerHTML = `<i class="${ok?'ok':'err'}"></i>${ok?'ALL SYSTEMS OPERATIONAL':'SYSTEM DEGRADED'}`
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
     USER INFO · BATTERY · CONNECTION · SCREEN
  ══════════════════════════════════════════════════════ */
  let USER_BATTERY = { level:'—', charging:'—', supported:false }
  let USER_CONN    = '—'
  let USER_SCREEN  = `${window.innerWidth}x${window.innerHeight}`
  let USER_AGENT   = navigator.userAgent
  let USER_LANG    = navigator.language || '—'
  let USER_PLATFORM= navigator.platform || '—'
  let USER_CORES   = navigator.hardwareConcurrency || '—'
  let USER_LOAD_START = performance.now()

  function detectConnection(){
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection
    if(!c){ USER_CONN='UNKNOWN'; return }
    const type = c.effectiveType || c.type || '—'
    const dl   = c.downlink ? c.downlink+'Mb/s' : ''
    const rtt  = c.rtt ? c.rtt+'ms' : ''
    USER_CONN = `${String(type).toUpperCase()}${dl?' · '+dl:''}${rtt?' · '+rtt:''}`
    if(c.addEventListener) c.addEventListener('change', detectConnection)
  }
  detectConnection()

  async function detectBattery(){
    if(!navigator.getBattery){ USER_BATTERY.supported=false; return }
    try{
      const b = await navigator.getBattery()
      USER_BATTERY.supported = true
      const update = () => {
        USER_BATTERY.level    = Math.round(b.level*100)+'%'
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
    const el = $id('user-info-container')
    if(!el) return

    const battPct = parseNum(USER_BATTERY.level)
    const battCls = battPct<=20?'err':battPct<=50?'warn':''
    const loadMs  = Math.round(performance.now() - USER_LOAD_START)

    el.innerHTML = `
<div class="stats-section" style="animation-delay:.05s">
  <div class="section-head">
    <div class="section-icon">◉</div>
    <span class="section-title">YOUR INFO</span>
    <span class="section-sub">CLIENT SIDE</span>
  </div>
  <div class="users-grid">
    <div class="user-card">
      <div class="user-head">
        <div class="user-avatar">U</div>
        <div>
          <div class="user-ip">YOU</div>
          <div class="user-ip-sub">THIS DEVICE</div>
        </div>
      </div>
      <div class="user-meta-grid">
        <div class="user-meta-item">
          <span class="user-meta-key">SCREEN</span>
          <span class="user-meta-val">${USER_SCREEN}</span>
        </div>
        <div class="user-meta-item">
          <span class="user-meta-key">LANG</span>
          <span class="user-meta-val">${USER_LANG}</span>
        </div>
        <div class="user-meta-item">
          <span class="user-meta-key">CORES</span>
          <span class="user-meta-val">${USER_CORES}</span>
        </div>
        <div class="user-meta-item">
          <span class="user-meta-key">PLATFORM</span>
          <span class="user-meta-val">${USER_PLATFORM}</span>
        </div>
        <div class="user-meta-item" style="grid-column:span 2">
          <span class="user-meta-key">CONNECTION</span>
          <span class="user-meta-val">${USER_CONN}</span>
        </div>
      </div>
    </div>

    <div class="user-card">
      <div class="user-head">
        <div class="user-avatar">🔋</div>
        <div>
          <div class="user-ip">BATTERY</div>
          <div class="user-ip-sub">${USER_BATTERY.supported?'SUPPORTED':'NOT AVAILABLE'}</div>
        </div>
      </div>
      <div class="user-count-block">
        <span class="user-count">${USER_BATTERY.level}</span>
        <span class="user-count-lbl">${USER_BATTERY.charging}</span>
      </div>
      <div class="batt-bar"><div class="batt-fill ${battCls}" style="width:${battPct}%"></div></div>
    </div>

    <div class="user-card">
      <div class="user-head">
        <div class="user-avatar">⌛</div>
        <div>
          <div class="user-ip">LOAD TIME</div>
          <div class="user-ip-sub">SINCE PAGE LOAD</div>
        </div>
      </div>
      <div class="user-count-block">
        <span class="user-count">${loadMs}</span>
        <span class="user-count-lbl">MS</span>
      </div>
    </div>
  </div>
</div>`
  }
  setInterval(renderUserInfo, 1000)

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
      set('v-limit',      d.limit !== undefined ? d.limit.toLocaleString()+' / DÍA' : '—')
      set('v-endpoints',  d.endpoints || '—')
      set('v-leak',       d.status?.memoryLeak ? 'DETECTED ⚠' : 'NONE ✓')

      if(d.uptime) renderUptime(d.uptime)

      // RAM
      const ram = d.ram || {}
      set('v-ram-rss',    ram.rss || '—')
      set('v-heap-used',  ram.heapUsed || '—')
      set('v-heap-total', ram.heapTotal || '—')
      set('v-ram-usage',  ram.usage || '—')
      setBar('ram-bar', parseNum(ram.usage))

      // System memory
      const sys = d.system || {}
      set('v-sys-total', sys.totalmem || '—')
      set('v-sys-used',  sys.usedmem  || '—')
      set('v-sys-free',  sys.freemem  || '—')
      set('v-sys-usage', sys.memUsage || '—')
      setBar('sysmem-bar', parseNum(sys.memUsage))

      // Disk
      const disk = d.disk || {}
      set('v-disk-total', disk.total || '—')
      set('v-disk-used',  disk.used  || '—')
      set('v-disk-free',  disk.free  || '—')
      set('v-disk-usage', disk.usage || '—')
      setBar('disk-bar', parseNum(disk.usage))

      // Process
      const proc = d.process || {}
      set('v-node',     proc.node     || '—')
      set('v-pid',      proc.pid !== undefined ? proc.pid : '—')
      set('v-platform', proc.platform || '—')
      set('v-arch',     proc.arch     || '—')

      // Host
      set('v-hostname',  sys.hostname || '—')
      set('v-release',   sys.release  || '—')
      set('v-cpus',      sys.cpus ? sys.cpus+' CORES' : '—')
      set('v-cpu-model', sys.model    || '—')
      set('v-load-1',    sys.load?.['1m']  || '—')
      set('v-load-5',    sys.load?.['5m']  || '—')
      set('v-load-15',   sys.load?.['15m'] || '—')

      // Total requests (fallback al DB)
      if(!$id('v-requests')?.dataset.filled){
        // se llena desde fetchDB
      }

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
      renderStats(await r.json())
    }catch{}
  }

  function renderStats(data){
    const container = $id('api-stats-container')
    if(!container || !data) return

    const eps   = data.endpoints || {}
    const users = data.users || {}
    const epKeys = Object.keys(eps)

    let totalReq = 0, totalErr = 0, totalMs = 0
    Object.values(eps).forEach(e=>{
      totalReq += e.count || 0
      totalErr += e.errors || 0
      totalMs  += e.ms     || 0
    })
    const epCount = epKeys.length
    const avgMs   = epCount > 0 ? (totalMs/epCount).toFixed(1) : 0
    const errRate = totalReq > 0 ? ((totalErr/totalReq)*100).toFixed(1) : 0
    const succRate= (100 - +errRate).toFixed(1)

    // Update TOTAL REQUESTS card
    const vr = $id('v-requests')
    if(vr){ vr.textContent = totalReq.toLocaleString(); vr.dataset.filled='1' }

    // Sort endpoints by count
    const sorted = Object.entries(eps)
      .sort((a,b)=> (b[1].count||0) - (a[1].count||0))

    // Sort users by count
    const sortedUsers = Object.entries(users)
      .sort((a,b)=> (b[1].count||0) - (a[1].count||0))

    const rankClass = i => i===0?'gold':i===1?'silver':i===2?'bronze':'';

    // Detect method/category from pathname if available in DB
    const detectMethod = (entry) => {
      const v = entry?.[1] || {}
      return v.method || (v.status === 'ok' ? 'GET' : 'GET')
    }

    container.innerHTML = `
<div class="stats-section" style="animation-delay:.02s;margin-bottom:20px">
  <div class="section-head">
    <div class="section-icon">◉</div>
    <span class="section-title">OVERVIEW</span>
    <span class="section-sub">${new Date().toLocaleTimeString()}</span>
  </div>
  <div class="stats-grid">
    <div class="stat-box"><div class="stat-box-icon">↻</div><div class="stat-lbl">TOTAL REQUESTS</div><div class="stat-num">${totalReq.toLocaleString()}</div></div>
    <div class="stat-box"><div class="stat-box-icon">✕</div><div class="stat-lbl">TOTAL ERRORS</div><div class="stat-num">${totalErr.toLocaleString()}</div></div>
    <div class="stat-box"><div class="stat-box-icon">✓</div><div class="stat-lbl">SUCCESS RATE</div><div class="stat-num">${succRate}%</div></div>
    <div class="stat-box"><div class="stat-box-icon">⚠</div><div class="stat-lbl">ERROR RATE</div><div class="stat-num">${errRate}%</div></div>
    <div class="stat-box"><div class="stat-box-icon">⚡</div><div class="stat-lbl">AVG RESPONSE</div><div class="stat-num">${avgMs}MS</div></div>
    <div class="stat-box"><div class="stat-box-icon">◆</div><div class="stat-lbl">ENDPOINTS</div><div class="stat-num">${epCount}</div></div>
  </div>
</div>

<div class="stats-section" style="animation-delay:.06s">
  <div class="section-head">
    <div class="section-icon">▲</div>
    <span class="section-title">TOP ENDPOINTS</span>
    <span class="section-sub">${sorted.length} ROUTES</span>
  </div>
  <div class="ep-scroll">
    ${sorted.map((entry,i)=>{
      const path = entry[0], st = entry[1] || {}
      const errPct = st.count > 0 ? ((st.errors/st.count)*100).toFixed(1) : 0
      const statusOk = String(st.status||'').toLowerCase().includes('200') || st.status === 'ok' || st.status === 200
      const method = (st.method || 'GET').toUpperCase()
      return `<div class="ep-card">
        <div class="ep-rank ${rankClass(i)}">${String(i+1).padStart(2,'0')}</div>
        <div>
          <div class="ep-path">${path}</div>
          <div class="ep-meta">
            <span class="ep-pill p-method">${method}</span>
            <span class="ep-pill p-req">↻ ${(st.count||0).toLocaleString()} REQ</span>
            <span class="ep-pill p-err">✕ ${st.errors||0} ERR · ${errPct}%</span>
            <span class="ep-pill p-ms">⚡ ${st.ms??'—'}MS</span>
            <span class="ep-pill p-st">${statusOk?'✓':'⚠'} ${st.status??'—'}</span>
            ${st.category?`<span class="ep-pill p-cat">◆ ${st.category}</span>`:''}
          </div>
        </div>
      </div>`
    }).join('')}
  </div>
</div>

<div class="stats-section" style="animation-delay:.10s">
  <div class="section-head">
    <div class="section-icon">◉</div>
    <span class="section-title">ACTIVE USERS</span>
    <span class="section-sub">${sortedUsers.length} IPS</span>
  </div>
  <div class="users-grid">
    ${sortedUsers.map(([ip,info])=>{
      const count = (info.count||0).toLocaleString()
      const date  = info.date || '—'
      const flag  = info.country ? info.country : '◉'
      const conn  = info.connection || '—'
      const batt  = info.battery || '—'
      const sc    = info.screen || '—'
      return `<div class="user-card">
        <div class="user-head">
          <div class="user-avatar">${flag}</div>
          <div>
            <div class="user-ip">${ip}</div>
            <div class="user-ip-sub">LAST · ${date}</div>
          </div>
        </div>
        <div class="user-count-block">
          <span class="user-count">${count}</span>
          <span class="user-count-lbl">REQUESTS</span>
        </div>
        <div class="user-meta-grid">
          <div class="user-meta-item">
            <span class="user-meta-key">CONN</span>
            <span class="user-meta-val">${conn}</span>
          </div>
          <div class="user-meta-item">
            <span class="user-meta-key">BATT</span>
            <span class="user-meta-val">${batt}</span>
          </div>
          <div class="user-meta-item" style="grid-column:span 2">
            <span class="user-meta-key">SCREEN</span>
            <span class="user-meta-val">${sc}</span>
          </div>
        </div>
      </div>`
    }).join('')}
  </div>
</div>

<p style="text-align:center;font-family:var(--mono);font-size:.6rem;color:var(--fg-2);margin-top:14px;letter-spacing:.2em;text-transform:uppercase;font-weight:700;padding-bottom:6px">
  AUTO-REFRESH · 1S · LAST UPDATE ${new Date().toLocaleTimeString()}
</p>`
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