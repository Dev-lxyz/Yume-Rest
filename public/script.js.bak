document.addEventListener('DOMContentLoaded', () => {

  /* ══════════════════════════════════════════════════════
     SHELL · MONOCHROME EDITORIAL
  ══════════════════════════════════════════════════════ */
  document.body.innerHTML = `
<div id="app">
  <canvas id="bg"></canvas>

  <header class="topbar">
    <div class="brand">
      <div class="brand-mark">
        <svg viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" stroke="currentColor" stroke-width="1.5"/><path d="M7 12h10M12 7v10" stroke="currentColor" stroke-width="1.5"/></svg>
      </div>
      <div class="brand-text">
        <span class="brand-name">NEXUS LIGHT</span>
        <span class="brand-sub">REST · API</span>
      </div>
    </div>
    <nav class="topnav">
      <span class="topnav-item" id="nav-status"><i></i>CONNECTING</span>
      <a href="/docs" class="topnav-link">
        DOCS
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none"><path d="M4 12L12 4M12 4H6M12 4v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
      </a>
    </nav>
  </header>

  <section class="hero">
    <img class="hero-bg" src="https://i.pinimg.com/originals/f1/7c/be/f17cbe559b0eb996bbc43f876ad0ea6f.jpg" alt="banner"/>
    <div class="hero-mask"></div>
    <div class="hero-grid"></div>
    <div class="hero-content">
      <div class="hero-line"></div>
      <h1 class="hero-title">
        <span class="line-1">API</span>
        <span class="line-2">STATUS<span class="dot-acc">.</span></span>
      </h1>
      <div class="hero-meta">
        <span class="meta-chip" id="hero-status"><i></i>CONNECTING…</span>
        <span class="meta-sep">/</span>
        <span class="meta-item">LIVE METRICS</span>
        <span class="meta-sep">/</span>
        <span class="meta-item">REFRESH 3S</span>
      </div>
    </div>
    <div class="hero-clock">
      <span class="clock-label">LOCAL TIME</span>
      <span class="clock-value" id="live-clock">--:--:--</span>
    </div>
  </section>

  <main>
    <!-- BLOQUE 01 · VITALES -->
    <div class="block">
      <div class="block-head">
        <span class="block-num">01</span>
        <span class="block-title">VITALS</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-vitals">
        <article class="panel span2">
          <div class="panel-head">
            <span class="panel-tag">UPTIME</span>
            <svg class="panel-ico" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7.5" stroke="currentColor" stroke-width="1.3"/><path d="M10 6v4l3 2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
          </div>
          <div class="uptime">
            <div class="uptime-cell"><span class="uptime-num" id="up-d">0</span><span class="uptime-lbl">DAYS</span></div>
            <div class="uptime-slash">/</div>
            <div class="uptime-cell"><span class="uptime-num" id="up-h">00</span><span class="uptime-lbl">HRS</span></div>
            <div class="uptime-slash">:</div>
            <div class="uptime-cell"><span class="uptime-num" id="up-m">00</span><span class="uptime-lbl">MIN</span></div>
            <div class="uptime-slash">:</div>
            <div class="uptime-cell"><span class="uptime-num" id="up-s">00</span><span class="uptime-lbl">SEC</span></div>
          </div>
        </article>

        <article class="panel">
          <div class="panel-head">
            <span class="panel-tag">LATENCY</span>
            <svg class="panel-ico" viewBox="0 0 20 20" fill="none"><path d="M3 12h3l2-6 3 10 2-5 2 2h2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
          <div class="value-line">
            <span class="value-big" id="v-latency">—</span>
            <span class="value-unit">MS</span>
          </div>
          <div class="bar"><div class="bar-fill" id="lat-bar"></div></div>
        </article>

        <article class="panel">
          <div class="panel-head">
            <span class="panel-tag">CREATOR</span>
            <svg class="panel-ico" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="7" r="3.5" stroke="currentColor" stroke-width="1.3"/><path d="M3 17c0-3.3 3.1-6 7-6s7 2.7 7 6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
          </div>
          <span class="value-md" id="v-creator">—</span>
        </article>
      </div>
    </div>

    <!-- BLOQUE 02 · TRÁFICO -->
    <div class="block">
      <div class="block-head">
        <span class="block-num">02</span>
        <span class="block-title">TRAFFIC</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-traffic">
        <article class="panel span2">
          <div class="panel-head">
            <span class="panel-tag">TOTAL REQUESTS</span>
            <svg class="panel-ico" viewBox="0 0 20 20" fill="none"><path d="M10 2v3M10 15v3M2 10h3M15 10h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="10" cy="10" r="4" stroke="currentColor" stroke-width="1.3"/></svg>
          </div>
          <span class="value-xl" id="v-requests">—</span>
        </article>

        <article class="panel">
          <div class="panel-head">
            <span class="panel-tag">ROUTERS</span>
            <svg class="panel-ico" viewBox="0 0 20 20" fill="none"><rect x="2" y="2" width="6" height="6" stroke="currentColor" stroke-width="1.3"/><rect x="12" y="2" width="6" height="6" stroke="currentColor" stroke-width="1.3"/><rect x="7" y="12" width="6" height="6" stroke="currentColor" stroke-width="1.3"/></svg>
          </div>
          <span class="value-md" id="v-routers">—</span>
        </article>

        <article class="panel">
          <div class="panel-head">
            <span class="panel-tag">ENDPOINTS</span>
            <svg class="panel-ico" viewBox="0 0 20 20" fill="none"><path d="M4 6h12M4 10h8M4 14h5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
          </div>
          <span class="value-md" id="v-endpoints">—</span>
        </article>
      </div>
    </div>

    <!-- BLOQUE 03 · MEMORIA -->
    <div class="block">
      <div class="block-head">
        <span class="block-num">03</span>
        <span class="block-title">MEMORY · RAM</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-quad">
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">RSS</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="2" y="4" width="12" height="8" stroke="currentColor" stroke-width="1.3"/><path d="M5 4V2M8 4V2M11 4V2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg></div>
          <span class="value-sm" id="v-ram-rss">—</span>
          <span class="value-note">REAL PROC</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">HEAP USED</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="2" y="4" width="12" height="8" stroke="currentColor" stroke-width="1.3"/><path d="M5 8h6" stroke="currentColor" stroke-width="1.3"/></svg></div>
          <span class="value-sm" id="v-heap-used">—</span>
          <span class="value-note">V8 ACTIVE</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">HEAP TOTAL</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="2" y="4" width="12" height="8" stroke="currentColor" stroke-width="1.3"/><path d="M5 8h3M5 10.5h5" stroke="currentColor" stroke-width="1.3"/></svg></div>
          <span class="value-sm" id="v-heap-total">—</span>
          <span class="value-note">V8 TOTAL</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">USAGE</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3"/><path d="M8 5v3l2 1.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg></div>
          <span class="value-sm" id="v-ram-usage">—</span>
          <div class="bar thin"><div class="bar-fill solid" id="ram-bar"></div></div>
        </article>
      </div>
    </div>

    <!-- BLOQUE 04 · DISCO -->
    <div class="block">
      <div class="block-head">
        <span class="block-num">04</span>
        <span class="block-title">DISK · STORAGE</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-quad">
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">TOTAL</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.3"/><circle cx="11.5" cy="11" r="1" fill="currentColor"/></svg></div>
          <span class="value-sm" id="v-disk-total">—</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">USED</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.3"/><path d="M5 9h4" stroke="currentColor" stroke-width="1.3"/></svg></div>
          <span class="value-sm" id="v-disk-used">—</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">FREE</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.3"/><path d="M5 9h6" stroke="currentColor" stroke-width="1.3"/></svg></div>
          <span class="value-sm" id="v-disk-free">—</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">USAGE</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3"/><path d="M8 5v6M5 8h6" stroke="currentColor" stroke-width="1.3"/></svg></div>
          <span class="value-sm" id="v-disk-usage">—</span>
          <div class="bar thin"><div class="bar-fill solid" id="disk-bar"></div></div>
        </article>
      </div>
    </div>

    <!-- BLOQUE 05 · SISTEMA -->
    <div class="block">
      <div class="block-head">
        <span class="block-num">05</span>
        <span class="block-title">SYSTEM · RUNTIME</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-quad">
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">NODE</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><path d="M8 2L3 4.5v7L8 14l5-2.5v-7L8 2z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg></div>
          <span class="value-sm" id="v-node">—</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">PID</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="3" y="3" width="10" height="10" stroke="currentColor" stroke-width="1.3"/><path d="M6 8h4M8 6v4" stroke="currentColor" stroke-width="1.3"/></svg></div>
          <span class="value-sm" id="v-pid">—</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">PLATFORM</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="9" stroke="currentColor" stroke-width="1.3"/><path d="M5 14h6M8 11v3" stroke="currentColor" stroke-width="1.3"/></svg></div>
          <span class="value-sm" id="v-platform">—</span>
        </article>
        <article class="panel mini">
          <div class="panel-head"><span class="panel-tag">ARCH</span><svg class="panel-ico" viewBox="0 0 16 16" fill="none"><path d="M8 2v12M3 5l5-3 5 3M3 11l5 3 5-3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
          <span class="value-sm" id="v-arch">—</span>
        </article>
      </div>
    </div>

    <!-- BLOQUE 06 · META -->
    <div class="block">
      <div class="block-head">
        <span class="block-num">06</span>
        <span class="block-title">META · INFO</span>
        <span class="block-line"></span>
      </div>
      <div class="grid g-meta">
        <article class="panel span2 panel-link" onclick="location.href='/docs'">
          <div class="panel-head">
            <span class="panel-tag">DOCUMENTATION</span>
            <svg class="panel-ico" viewBox="0 0 20 20" fill="none"><path d="M5 3h7l4 4v11H5V3z" stroke="currentColor" stroke-width="1.3"/><path d="M12 3v4h4M8 10h5M8 13h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
          </div>
          <span class="value-link">
            VIEW DOCS
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </span>
          <span class="value-note">/DOCS</span>
        </article>
        <article class="panel">
          <div class="panel-head"><span class="panel-tag">VERSION</span><svg class="panel-ico" viewBox="0 0 20 20" fill="none"><path d="M10 2l2 6h6l-5 4 2 6-5-4-5 4 2-6-5-4h6z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg></div>
          <span class="value-md" id="v-version">—</span>
        </article>
        <article class="panel">
          <div class="panel-head"><span class="panel-tag">RATE LIMIT</span><svg class="panel-ico" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7.5" stroke="currentColor" stroke-width="1.3"/><path d="M10 6v5M10 13v.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></div>
          <span class="value-md" id="v-limit">—</span>
        </article>
      </div>
    </div>
  </main>

  <div id="api-stats-container"></div>

  <footer class="foot">
    <div class="foot-line"></div>
    <div class="foot-inner">
      <span class="foot-item">POWERED BY <em>I'M SHADOW</em></span>
      <span class="foot-sep">◆</span>
      <span class="foot-item" id="footer-time">--:--:--</span>
      <span class="foot-sep">◆</span>
      <span class="foot-item">© 2025 - 2026 I'AM SHADOW / NIGHT LIGHT</span>
    </div>
  </footer>
</div>
`

  /* ══════════════════════════════════════════════════════
     STYLES · MONOCHROME
  ══════════════════════════════════════════════════════ */
  const style = document.createElement('style')
  style.textContent = `
@import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Space+Mono:wght@400;700&family=Inter:wght@300;400;500;600;700&display=swap');

*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

:root{
  --bg:#000;
  --bg-1:#0a0a0a;
  --bg-2:#101010;
  --bg-3:#161616;
  --fg:#fff;
  --fg-2:#b8b8b8;
  --fg-3:#707070;
  --fg-4:#404040;
  --line:#1e1e1e;
  --line-2:#2a2a2a;
  --line-3:#3a3a3a;
  --ease:cubic-bezier(.25,.8,.25,1);
  --mono:'Space Mono',monospace;
  --disp:'Bebas Neue',sans-serif;
  --ui:'Inter',sans-serif;
}

html,body{
  height:100%;
  background:var(--bg);
  color:var(--fg);
  font-family:var(--ui);
  overflow-x:hidden;
  -webkit-font-smoothing:antialiased;
  font-feature-settings:"ss01","cv01";
}

#bg{position:fixed;inset:0;z-index:0;pointer-events:none;opacity:.55;}
#app{position:relative;z-index:1;min-height:100vh;display:flex;flex-direction:column;}

/* ═════════ TOPBAR ═════════ */
.topbar{
  display:flex;align-items:center;justify-content:space-between;
  padding:18px 42px;
  border-bottom:1px solid var(--line);
  background:rgba(0,0,0,.85);
  backdrop-filter:blur(20px) saturate(180%);
  position:sticky;top:0;z-index:100;
}
.brand{display:flex;align-items:center;gap:14px;}
.brand-mark{
  width:38px;height:38px;
  border:1px solid var(--fg);
  display:grid;place-items:center;
  color:var(--fg);
  background:var(--bg);
  transition:all .3s var(--ease);
}
.brand-mark svg{width:18px;height:18px;}
.brand-mark:hover{background:var(--fg);color:var(--bg);}
.brand-name{
  display:block;
  font-family:var(--disp);
  font-size:1.4rem;
  letter-spacing:.14em;
  color:var(--fg);
  line-height:1;
}
.brand-sub{
  display:block;
  font-size:.55rem;
  letter-spacing:.4em;
  color:var(--fg-3);
  margin-top:2px;
  font-weight:500;
}
.topnav{display:flex;align-items:center;gap:22px;}
.topnav-item{
  display:inline-flex;align-items:center;gap:8px;
  font-family:var(--mono);
  font-size:.65rem;
  letter-spacing:.15em;
  color:var(--fg-2);
  font-weight:400;
}
.topnav-item i{
  width:7px;height:7px;
  border-radius:50%;
  background:var(--fg-3);
  transition:background .3s;
  flex-shrink:0;
}
.topnav-item i.ok{background:#fff;box-shadow:0 0 8px #fff;animation:pulseDot 2s infinite;}
.topnav-item i.err{background:#ff4444;box-shadow:0 0 8px #ff4444;}
@keyframes pulseDot{0%,100%{opacity:1}50%{opacity:.25}}
.topnav-link{
  display:inline-flex;align-items:center;gap:7px;
  padding:9px 18px;
  border:1px solid var(--fg);
  background:var(--bg);
  color:var(--fg);
  font-family:var(--mono);
  font-size:.62rem;
  letter-spacing:.18em;
  text-decoration:none;
  font-weight:700;
  transition:all .25s var(--ease);
}
.topnav-link:hover{background:var(--fg);color:var(--bg);}
.topnav-link:hover svg{transform:translate(2px,-2px);}
.topnav-link svg{transition:transform .25s var(--ease);}

/* ═════════ HERO ═════════ */
.hero{
  position:relative;
  height:340px;
  overflow:hidden;
  border-bottom:1px solid var(--line);
}
.hero-bg{
  position:absolute;inset:0;
  width:100%;height:100%;
  object-fit:cover;
  object-position:center 30%;
  filter:grayscale(1) contrast(1.15) brightness(.5);
  transition:transform 12s ease, filter .6s;
}
.hero:hover .hero-bg{transform:scale(1.05);filter:grayscale(1) contrast(1.2) brightness(.55);}
.hero-mask{
  position:absolute;inset:0;
  background:
    linear-gradient(to top,rgba(0,0,0,.98) 0%,rgba(0,0,0,.55) 45%,rgba(0,0,0,.35) 100%),
    repeating-linear-gradient(0deg,transparent 0,transparent 3px,rgba(255,255,255,.015) 3px,rgba(255,255,255,.015) 4px);
}
.hero-grid{
  position:absolute;inset:0;
  background-image:
    linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),
    linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);
  background-size:48px 48px;
  pointer-events:none;
  mask-image:linear-gradient(to top,#000 0%,transparent 80%);
  -webkit-mask-image:linear-gradient(to top,#000 0%,transparent 80%);
}
.hero-content{
  position:absolute;
  left:42px;right:42px;bottom:32px;
}
.hero-line{
  width:56px;height:2px;
  background:var(--fg);
  margin-bottom:18px;
}
.hero-title{
  font-family:var(--disp);
  font-size:clamp(3.2rem,9vw,7rem);
  line-height:.82;
  letter-spacing:.02em;
  color:var(--fg);
  display:flex;flex-direction:column;
  gap:0;
  text-transform:uppercase;
}
.hero-title .line-1{color:var(--fg-2);font-weight:400;}
.hero-title .line-2{color:var(--fg);}
.hero-title .dot-acc{color:var(--fg);}
.hero-meta{
  display:flex;align-items:center;gap:14px;
  margin-top:18px;
  font-family:var(--mono);
  font-size:.6rem;
  letter-spacing:.2em;
  color:var(--fg-3);
  text-transform:uppercase;
  flex-wrap:wrap;
}
.meta-chip{
  display:inline-flex;align-items:center;gap:8px;
  padding:5px 12px;
  border:1px solid var(--line-2);
  background:rgba(255,255,255,.02);
  color:var(--fg-2);
}
.meta-chip i{
  width:7px;height:7px;border-radius:50%;
  background:var(--fg-3);
  transition:background .3s;
}
.meta-chip i.ok{background:#fff;box-shadow:0 0 8px #fff;animation:pulseDot 2s infinite;}
.meta-chip i.err{background:#ff4444;box-shadow:0 0 8px #ff4444;}
.meta-sep{color:var(--fg-4);}
.meta-item{color:var(--fg-3);}

.hero-clock{
  position:absolute;
  top:26px;right:42px;
  display:flex;flex-direction:column;align-items:flex-end;gap:4px;
  padding:11px 16px;
  background:rgba(0,0,0,.75);
  border:1px solid var(--line-2);
  backdrop-filter:blur(10px);
}
.clock-label{
  font-family:var(--mono);
  font-size:.52rem;
  letter-spacing:.22em;
  color:var(--fg-3);
  font-weight:700;
}
.clock-value{
  font-family:var(--mono);
  font-size:.85rem;
  color:var(--fg);
  font-weight:700;
  letter-spacing:.05em;
}

/* ═════════ MAIN ═════════ */
main{
  padding:34px 42px 10px;
  max-width:1180px;
  margin:0 auto;
  width:100%;
}

/* ═════════ BLOCKS ═════════ */
.block{margin-bottom:34px;}
.block-head{
  display:flex;align-items:center;gap:14px;
  margin-bottom:16px;
}
.block-num{
  font-family:var(--mono);
  font-size:.62rem;
  color:var(--fg-3);
  letter-spacing:.12em;
  font-weight:700;
  padding:3px 8px;
  border:1px solid var(--line-2);
}
.block-title{
  font-family:var(--disp);
  font-size:1.05rem;
  letter-spacing:.24em;
  color:var(--fg);
  text-transform:uppercase;
}
.block-line{
  flex:1;
  height:1px;
  background:linear-gradient(90deg,var(--line-2) 0%,transparent 100%);
}

/* ═════════ GRIDS ═════════ */
.grid{
  display:grid;
  gap:1px;
  background:var(--line);
  border:1px solid var(--line);
}
.g-vitals,
.g-traffic,
.g-quad,
.g-meta{
  grid-template-columns:repeat(4,1fr);
}
.span2{grid-column:span 2;}

/* ═════════ PANELS ═════════ */
.panel{
  background:var(--bg-1);
  padding:20px 20px 18px;
  display:flex;
  flex-direction:column;
  gap:12px;
  position:relative;
  transition:background .25s var(--ease);
  min-height:112px;
}
.panel::after{
  content:'';
  position:absolute;
  top:0;left:0;
  width:0;height:2px;
  background:var(--fg);
  transition:width .35s var(--ease);
}
.panel:hover{background:var(--bg-2);}
.panel:hover::after{width:100%;}
.panel.mini{min-height:auto;padding:16px 18px 14px;gap:8px;}

.panel-head{
  display:flex;align-items:center;justify-content:space-between;
  gap:10px;
}
.panel-tag{
  font-family:var(--mono);
  font-size:.58rem;
  font-weight:700;
  letter-spacing:.22em;
  color:var(--fg-3);
  text-transform:uppercase;
}
.panel-ico{
  width:15px;height:15px;
  color:var(--fg-4);
  transition:color .25s var(--ease);
  flex-shrink:0;
}
.panel:hover .panel-ico{color:var(--fg-2);}

/* ═════════ VALUES ═════════ */
.value-xl{
  font-family:var(--disp);
  font-size:3.4rem;
  line-height:.9;
  color:var(--fg);
  letter-spacing:.02em;
  word-break:break-word;
}
.value-big{
  font-family:var(--disp);
  font-size:2.6rem;
  line-height:1;
  color:var(--fg);
  letter-spacing:.02em;
}
.value-md{
  font-family:var(--mono);
  font-size:1.15rem;
  color:var(--fg);
  font-weight:700;
  letter-spacing:.01em;
  word-break:break-word;
  line-height:1.3;
}
.value-sm{
  font-family:var(--mono);
  font-size:.95rem;
  color:var(--fg);
  font-weight:700;
  letter-spacing:.01em;
  word-break:break-all;
  line-height:1.3;
}
.value-unit{
  font-family:var(--mono);
  font-size:.68rem;
  color:var(--fg-3);
  letter-spacing:.18em;
  font-weight:400;
}
.value-note{
  font-family:var(--mono);
  font-size:.52rem;
  color:var(--fg-4);
  letter-spacing:.18em;
  text-transform:uppercase;
}
.value-line{display:flex;align-items:baseline;gap:8px;}

.value-link{
  display:inline-flex;align-items:center;gap:8px;
  font-family:var(--mono);
  font-size:.9rem;
  font-weight:700;
  color:var(--fg);
  letter-spacing:.12em;
  transition:gap .25s var(--ease);
}
.panel-link{cursor:pointer;}
.panel-link:hover .value-link{gap:14px;}

/* ═════════ UPTIME ═════════ */
.uptime{
  display:flex;align-items:flex-end;gap:6px;
  flex-wrap:wrap;
}
.uptime-cell{
  display:flex;flex-direction:column;align-items:center;gap:4px;
  min-width:56px;
}
.uptime-num{
  font-family:var(--disp);
  font-size:2.6rem;
  line-height:1;
  color:var(--fg);
  letter-spacing:.02em;
  transition:color .2s;
}
.uptime-lbl{
  font-family:var(--mono);
  font-size:.5rem;
  color:var(--fg-3);
  letter-spacing:.22em;
  font-weight:700;
}
.uptime-slash{
  font-family:var(--mono);
  font-size:1.6rem;
  color:var(--fg-4);
  line-height:1;
  margin-bottom:14px;
}

/* ═════════ BARS ═════════ */
.bar{
  height:2px;
  background:var(--line-2);
  overflow:hidden;
  margin-top:4px;
  position:relative;
}
.bar.thin{height:2px;margin-top:6px;}
.bar-fill{
  height:100%;
  width:0%;
  background:var(--fg);
  transition:width .55s var(--ease),background .3s;
}
.bar-fill.solid{background:var(--fg);}

/* ═════════ STATS CONTAINER ═════════ */
#api-stats-container{
  max-width:1180px;
  margin:0 auto;
  width:100%;
  padding:0 42px 34px;
}

.stats-section{
  background:var(--bg-1);
  border:1px solid var(--line);
  padding:24px 26px;
  margin-bottom:16px;
  animation:fadeUp .5s var(--ease) both;
  position:relative;
}
.stats-section::before{
  content:'';
  position:absolute;
  top:0;left:0;right:0;
  height:2px;
  background:var(--fg);
  opacity:.85;
}

.section-head{
  display:flex;align-items:center;gap:14px;
  padding-bottom:16px;
  margin-bottom:20px;
  border-bottom:1px solid var(--line);
}
.section-icon{
  width:32px;height:32px;
  border:1px solid var(--line-3);
  display:grid;place-items:center;
  color:var(--fg-2);
  background:var(--bg-3);
  flex-shrink:0;
}
.section-icon svg{width:15px;height:15px;}
.section-title{
  font-family:var(--disp);
  font-size:1rem;
  letter-spacing:.22em;
  color:var(--fg);
  text-transform:uppercase;
}
.section-sub{
  font-family:var(--mono);
  font-size:.58rem;
  color:var(--fg-3);
  letter-spacing:.14em;
  margin-left:auto;
  text-transform:uppercase;
}

/* ═════════ STAT BOXES ═════════ */
.stats-grid{
  display:grid;
  grid-template-columns:repeat(auto-fill,minmax(168px,1fr));
  gap:1px;
  background:var(--line);
  border:1px solid var(--line);
}
.stat-box{
  background:var(--bg-1);
  padding:16px 18px;
  transition:background .25s var(--ease);
  position:relative;
}
.stat-box::after{
  content:'';
  position:absolute;
  top:0;left:0;
  width:0;height:2px;
  background:var(--fg);
  transition:width .35s var(--ease);
}
.stat-box:hover{background:var(--bg-2);}
.stat-box:hover::after{width:100%;}
.stat-box-icon{
  width:26px;height:26px;
  border:1px solid var(--line-3);
  display:grid;place-items:center;
  color:var(--fg-2);
  margin-bottom:12px;
  background:var(--bg-3);
}
.stat-box-icon svg{width:12px;height:12px;}
.stat-lbl{
  font-family:var(--mono);
  font-size:.55rem;
  letter-spacing:.18em;
  color:var(--fg-3);
  text-transform:uppercase;
  margin-bottom:8px;
  font-weight:700;
}
.stat-num{
  font-family:var(--disp);
  font-size:2rem;
  line-height:1;
  color:var(--fg);
  letter-spacing:.02em;
}
.stat-num.c-yellow,
.stat-num.c-red,
.stat-num.c-green,
.stat-num.c-blue,
.stat-num.c-cyan{color:var(--fg);}

/* ═════════ ENDPOINT CARDS ═════════ */
.ep-scroll{
  max-height:420px;
  overflow-y:auto;
  padding-right:6px;
  display:flex;flex-direction:column;gap:1px;
  background:var(--line);
  border:1px solid var(--line);
}
.ep-scroll::-webkit-scrollbar{width:2px;}
.ep-scroll::-webkit-scrollbar-track{background:transparent;}
.ep-scroll::-webkit-scrollbar-thumb{background:var(--fg-4);}

.ep-card{
  background:var(--bg-1);
  padding:14px 16px;
  display:grid;
  grid-template-columns:auto 1fr;
  gap:14px;
  align-items:start;
  transition:background .25s var(--ease);
}
.ep-card:hover{background:var(--bg-2);}
.ep-rank{
  width:30px;height:30px;
  border:1px solid var(--line-3);
  display:grid;place-items:center;
  font-family:var(--disp);
  font-size:.95rem;
  color:var(--fg-2);
  background:var(--bg-3);
  flex-shrink:0;
  letter-spacing:.04em;
}
.ep-rank.gold{background:var(--fg);color:var(--bg);border-color:var(--fg);}
.ep-rank.silver{background:var(--bg-3);color:var(--fg);border-color:var(--line-3);}
.ep-rank.bronze{background:var(--bg-2);color:var(--fg-2);}

.ep-path{
  font-family:var(--mono);
  font-size:.68rem;
  color:var(--fg);
  margin-bottom:9px;
  word-break:break-all;
  line-height:1.5;
  font-weight:700;
}
.ep-meta{display:flex;flex-wrap:wrap;gap:6px;}
.ep-pill{
  display:inline-flex;align-items:center;gap:5px;
  font-family:var(--mono);
  font-size:.56rem;
  padding:3px 9px;
  border:1px solid var(--line-2);
  background:var(--bg-3);
  color:var(--fg-2);
  letter-spacing:.05em;
  font-weight:400;
}
.ep-pill svg{width:9px;height:9px;flex-shrink:0;color:var(--fg-3);}
.ep-pill.p-req{border-color:var(--line-3);color:var(--fg);}
.ep-pill.p-req svg{color:var(--fg);}
.ep-pill.p-err{border-color:#3a1414;color:#ff8888;}
.ep-pill.p-err svg{color:#ff8888;}
.ep-pill.p-ms{border-color:var(--line-2);}
.ep-pill.p-st{border-color:var(--line-2);}

/* ═════════ USER CARDS ═════════ */
.user-card{
  background:var(--bg-1);
  padding:16px 18px;
  transition:background .25s var(--ease);
  position:relative;
}
.user-card:hover{background:var(--bg-2);}
.user-ip{
  display:flex;align-items:center;gap:9px;
  margin-bottom:10px;
}
.user-ip-icon{
  width:22px;height:22px;
  border:1px solid var(--line-3);
  display:grid;place-items:center;
  color:var(--fg-2);
  background:var(--bg-3);
  flex-shrink:0;
}
.user-ip-icon svg{width:10px;height:10px;}
.user-ip-text{
  font-family:var(--mono);
  font-size:.64rem;
  color:var(--fg);
  font-weight:700;
  word-break:break-all;
}
.user-count{
  font-family:var(--disp);
  font-size:1.8rem;
  color:var(--fg);
  line-height:1;
  letter-spacing:.02em;
}
.user-date{
  font-family:var(--mono);
  font-size:.55rem;
  color:var(--fg-3);
  margin-top:6px;
  letter-spacing:.1em;
}

/* ═════════ FOOTER ═════════ */
.foot{
  margin-top:auto;
  padding:0;
}
.foot-line{
  height:1px;
  background:linear-gradient(90deg,transparent 0%,var(--line-2) 50%,transparent 100%);
}
.foot-inner{
  display:flex;align-items:center;justify-content:center;
  gap:16px;
  padding:22px 42px;
  font-family:var(--mono);
  font-size:.58rem;
  letter-spacing:.2em;
  color:var(--fg-3);
  text-transform:uppercase;
  flex-wrap:wrap;
}
.foot-item em{
  color:var(--fg);
  font-style:normal;
  font-weight:700;
}
.foot-sep{color:var(--fg-4);font-size:.5rem;}

/* ═════════ ANIMATIONS ═════════ */
@keyframes fadeUp{
  from{opacity:0;transform:translateY(16px);}
  to{opacity:1;transform:none;}
}

/* ═════════ RESPONSIVE ═════════ */
@media(max-width:900px){
  .g-vitals,
  .g-traffic,
  .g-quad,
  .g-meta{grid-template-columns:repeat(2,1fr);}
  .span2{grid-column:span 2;}
  .topbar,main,#api-stats-container{padding-left:22px;padding-right:22px;}
  .hero-content{left:22px;right:22px;}
  .hero-clock{right:22px;}
  .stats-grid{grid-template-columns:repeat(2,1fr);}
}
@media(max-width:560px){
  .topbar{padding:14px 18px;}
  main,#api-stats-container{padding-left:18px;padding-right:18px;}
  .hero{height:260px;}
  .hero-content{left:18px;right:18px;bottom:22px;}
  .hero-clock{right:18px;top:18px;padding:8px 12px;}
  .hero-meta{font-size:.54rem;gap:8px;}
  .g-vitals,
  .g-traffic,
  .g-quad,
  .g-meta{grid-template-columns:1fr;}
  .span2{grid-column:span 1;}
  .value-xl{font-size:2.4rem;}
  .value-big{font-size:2rem;}
  .uptime-num{font-size:2rem;}
  .uptime-cell{min-width:44px;}
  .stats-grid{grid-template-columns:1fr 1fr;}
  .brand-name{font-size:1.15rem;}
  .foot-inner{gap:10px;padding:18px;}
}
`
  document.head.appendChild(style)

  /* ══════════════════════════════════════════════════════
     CANVAS · MONOCHROME NOISE GRID
  ══════════════════════════════════════════════════════ */
  const canvas = document.getElementById('bg')
  const ctx    = canvas.getContext('2d')
  let W, H
  function resize(){ W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight }
  const orbs = Array.from({length:5},(_,i)=>({
    x:Math.random()*800, y:Math.random()*600,
    r:200+i*70, vx:(Math.random()-.5)*.15, vy:(Math.random()-.5)*.15,
  }))
  function drawBg(){
    ctx.clearRect(0,0,W,H)
    orbs.forEach(o=>{
      o.x+=o.vx; o.y+=o.vy
      if(o.x<-o.r)o.x=W+o.r; if(o.x>W+o.r)o.x=-o.r
      if(o.y<-o.r)o.y=H+o.r; if(o.y>H+o.r)o.y=-o.r
      const g=ctx.createRadialGradient(o.x,o.y,0,o.x,o.y,o.r)
      g.addColorStop(0,'rgba(255,255,255,.028)')
      g.addColorStop(1,'rgba(255,255,255,0)')
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(o.x,o.y,o.r,0,Math.PI*2); ctx.fill()
    })
    requestAnimationFrame(drawBg)
  }
  resize(); drawBg()
  window.addEventListener('resize',resize)

  /* ══════════════════════════════════════════════════════
     HELPERS
  ══════════════════════════════════════════════════════ */
  const set = (id,val) => { const e=document.getElementById(id); if(e) e.textContent=val }

  function parseUptime(uptimeStr) {
    const match = uptimeStr.match(/(\d+)D[, ]+(\d+)H[, ]+(\d+)M[, ]+(\d+)S/i)
    if (match) {
      return {
        d: parseInt(match[1],10), h: parseInt(match[2],10),
        m: parseInt(match[3],10), s: parseInt(match[4],10)
      }
    }
    return { d:0, h:0, m:0, s:0 }
  }

  function renderUptime(data) {
    const u = parseUptime(data.uptime || '0D 0H 0M 0S')
    set('up-d', u.d)
    set('up-h', String(u.h).padStart(2,'0'))
    set('up-m', String(u.m).padStart(2,'0'))
    set('up-s', String(u.s).padStart(2,'0'))
  }

  function renderClock(){
    const t = new Date().toLocaleTimeString()
    set('live-clock', t)
    set('footer-time', t)
  }

  function renderLatency(ms){
    const el  = document.getElementById('v-latency')
    const bar = document.getElementById('lat-bar')
    if(!el||!bar) return
    el.textContent = ms
    const w = Math.min((ms/500)*100, 100)
    bar.style.width = w + '%'
  }

  function setStatus(ok){
    const dot = document.querySelector('#nav-status i')
    const navTxt = document.getElementById('nav-status')
    const heroChip = document.getElementById('hero-status')
    if(dot){
      dot.className = ok ? 'ok' : 'err'
    }
    if(navTxt){
      navTxt.innerHTML = `<i class="${ok?'ok':'err'}"></i>${ok?'OPERATIONAL':'DEGRADED'}`
    }
    if(heroChip){
      heroChip.innerHTML = `<i class="${ok?'ok':'err'}"></i>${ok?'ALL SYSTEMS OPERATIONAL':'DEGRADED'}`
    }
  }

  function setBar(id, pctStr){
    const el = document.getElementById(id)
    if(!el) return
    const pct = parseFloat(pctStr) || 0
    el.style.width = Math.min(pct,100) + '%'
  }

  function extractPercent(str){
    const m = (str||'').match(/(\d+\.?\d*)/)
    return m ? parseFloat(m[1]) : 0
  }

  /* ══════════════════════════════════════════════════════
     FETCH /api/info
  ══════════════════════════════════════════════════════ */
  async function fetchStatus(){
    try{
      const t0 = performance.now()
      const r  = await fetch('/api/info',{cache:'no-store'})
      const ms = Math.round(performance.now() - t0)
      const response = await r.json()
      const d = response.data || response

      renderLatency(ms)
      setStatus(r.ok)

      set('v-creator',   d.creator || '—')
      set('v-version',   d.version || '—')
      set('v-limit',     d.limit !== undefined ? d.limit + ' / DÍA' : '—')
      set('v-routers',   d.routers   || '—')
      set('v-endpoints', d.endpoints || '—')

      if(d.uptime) renderUptime(d)

      const ram = d.ram || {}
      set('v-ram-rss',    ram.rss       || '—')
      set('v-heap-used',  ram.heapUsed  || '—')
      set('v-heap-total', ram.heapTotal || '—')
      set('v-ram-usage',  ram.usage     || '—')
      setBar('ram-bar', extractPercent(ram.usage))

      const disk = d.disk || {}
      set('v-disk-total', disk.total || '—')
      set('v-disk-used',  disk.used  || '—')
      set('v-disk-free',  disk.free  || '—')
      set('v-disk-usage', disk.usage || '—')
      setBar('disk-bar', extractPercent(disk.usage))

      const proc = d.process || {}
      set('v-node',     proc.node     || d.node     || '—')
      set('v-pid',      proc.pid !== undefined ? proc.pid : '—')
      set('v-platform', proc.platform || d.platform || '—')
      set('v-arch',     proc.arch     || d.arch     || '—')

    }catch(e){
      console.error('Error fetching status:', e)
      setStatus(false)
      renderLatency(999)
    }
  }

  /* ══════════════════════════════════════════════════════
     FETCH database.json
  ══════════════════════════════════════════════════════ */
  async function fetchDB(){
    try{
      const r = await fetch('/src/database.json',{cache:'no-store'})
      if(!r.ok) return
      renderStats(await r.json())
    }catch{}
  }

  function renderStats(data){
    const container = document.getElementById('api-stats-container')
    if(!container || !data) return

    const eps   = data.endpoints || {}
    const users = data.users || {}

    let totalReq = 0, totalErr = 0, totalMs = 0
    const epCount = Object.keys(eps).length
    Object.values(eps).forEach(e=>{
      totalReq += e.count || 0
      totalErr += e.errors || 0
      totalMs  += e.ms     || 0
    })

    const avgMs    = epCount > 0 ? (totalMs/epCount).toFixed(1) : 0
    const errRate  = totalReq > 0 ? ((totalErr/totalReq)*100).toFixed(1) : 0
    const succRate = (100 - +errRate).toFixed(1)
    const top10    = Object.entries(eps)
      .sort((a,b)=> b[1].count - a[1].count)
      .slice(0,10)

    const svgReq  = `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3"/><path d="M8 5v3l2 1.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`
    const svgErr  = `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3"/><path d="M8 5v4M8 11v.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`
    const svgOk   = `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 8l2 2 3-3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    const svgMs   = `<svg viewBox="0 0 16 16" fill="none"><path d="M2 10h3l2-4 2 7 2-4 1.5 2H14" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    const svgEps  = `<svg viewBox="0 0 16 16" fill="none"><path d="M3 5h10M3 8h7M3 11h5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`
    const svgPct  = `<svg viewBox="0 0 16 16" fill="none"><path d="M3 13L13 3M6 4.5A1.5 1.5 0 114.5 6M11.5 12A1.5 1.5 0 1113 10.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`
    const svgUser = `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="5.5" r="2.5" stroke="currentColor" stroke-width="1.3"/><path d="M2.5 14c0-3 2.5-5 5.5-5s5.5 2 5.5 5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`

    const rankClass = i => i===0 ? 'gold' : i===1 ? 'silver' : i===2 ? 'bronze' : ''

    container.innerHTML = `
<div class="stats-section" style="animation-delay:.05s">
  <div class="section-head">
    <div class="section-icon">${svgReq}</div>
    <span class="section-title">OVERVIEW STATS</span>
    <span class="section-sub">${new Date().toLocaleTimeString()}</span>
  </div>
  <div class="stats-grid">
    <div class="stat-box"><div class="stat-box-icon">${svgReq}</div><div class="stat-lbl">TOTAL REQUESTS</div><div class="stat-num">${totalReq.toLocaleString()}</div></div>
    <div class="stat-box"><div class="stat-box-icon">${svgErr}</div><div class="stat-lbl">TOTAL ERRORS</div><div class="stat-num">${totalErr.toLocaleString()}</div></div>
    <div class="stat-box"><div class="stat-box-icon">${svgOk}</div><div class="stat-lbl">SUCCESS RATE</div><div class="stat-num">${succRate}%</div></div>
    <div class="stat-box"><div class="stat-box-icon">${svgPct}</div><div class="stat-lbl">ERROR RATE</div><div class="stat-num">${errRate}%</div></div>
    <div class="stat-box"><div class="stat-box-icon">${svgMs}</div><div class="stat-lbl">AVG RESPONSE</div><div class="stat-num">${avgMs}MS</div></div>
    <div class="stat-box"><div class="stat-box-icon">${svgEps}</div><div class="stat-lbl">ENDPOINTS</div><div class="stat-num">${epCount}</div></div>
  </div>
</div>

<div class="stats-section" style="animation-delay:.12s">
  <div class="section-head">
    <div class="section-icon">${svgMs}</div>
    <span class="section-title">TOP 10 ENDPOINTS</span>
    <span class="section-sub">${top10.length} SHOWN</span>
  </div>
  <div class="ep-scroll">
    ${top10.map(([path,st],i)=>{
      const errPct = st.count > 0 ? ((st.errors/st.count)*100).toFixed(1) : 0
      return `<div class="ep-card">
        <div class="ep-rank ${rankClass(i)}">${String(i+1).padStart(2,'0')}</div>
        <div>
          <div class="ep-path">${path}</div>
          <div class="ep-meta">
            <span class="ep-pill p-req">${svgReq} ${st.count.toLocaleString()} REQ</span>
            <span class="ep-pill p-err">${svgErr} ${st.errors} ERR · ${errPct}%</span>
            <span class="ep-pill p-ms">${svgMs} ${st.ms}MS</span>
            <span class="ep-pill p-st">${svgOk} ${st.status}</span>
          </div>
        </div>
      </div>`
    }).join('')}
  </div>
</div>

<div class="stats-section" style="animation-delay:.19s">
  <div class="section-head">
    <div class="section-icon">${svgUser}</div>
    <span class="section-title">ACTIVE USERS</span>
    <span class="section-sub">${Object.keys(users).length} IPs</span>
  </div>
  <div class="stats-grid">
    ${Object.entries(users).map(([ip,info])=>`
    <div class="user-card">
      <div class="user-ip">
        <div class="user-ip-icon">${svgUser}</div>
        <span class="user-ip-text">${ip}</span>
      </div>
      <div class="user-count">${(info.count||0).toLocaleString()}</div>
      <div class="user-date">${info.date || '—'}</div>
    </div>`).join('')}
  </div>
</div>

<p style="text-align:center;font-family:var(--mono);font-size:.54rem;color:var(--fg-3);margin-top:10px;letter-spacing:.22em;text-transform:uppercase;padding-bottom:8px">
  AUTO-REFRESH · 3S · LAST UPDATE ${new Date().toLocaleTimeString()}
</p>`
  }

  /* ══════════════════════════════════════════════════════
     TICK
  ══════════════════════════════════════════════════════ */
  setInterval(renderClock, 1000)
  renderClock()

  fetchStatus()
  fetchDB()
  setInterval(fetchStatus, 3000)
  setInterval(fetchDB,     3000)
})


mano dale fix 

.



diseño 
Neo-Brutalism / Brutalist Web Design* pap

aslo también tiene mucha mmd 