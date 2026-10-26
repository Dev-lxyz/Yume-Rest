'use strict';

const BASE = window.location.origin;
const $    = id => document.getElementById(id);

let DATA         = null;
let SETTINGS     = null;
let NOTIFS       = [];
let DB           = null;
let lastResp     = {};
let uptimeTimer  = null;
let apiStartTime = null;
let ADMIN_OPEN   = false;

let FAVORITES = new Set(JSON.parse(localStorage.getItem('favs')||'[]'));
let HISTORY   = JSON.parse(localStorage.getItem('history')||'[]');
let FILTER_FAV = false;

const REQ_LOG = [];
let CLIENT_IP = '—';
fetch('https://api.ipify.org?format=json').then(r=>r.json()).then(d=>{ CLIENT_IP=d.ip||'—'; }).catch(()=>{});
const getIp = () => CLIENT_IP;

const CAT_COLORS = {
  search:'#22d3ee',random:'#a78bfa',canvas:'#fb923c',tools:'#22d3ee',
  anime:'#f472b6',nsfw:'#f43f5e',stalking:'#c084fc',download:'#34d399',
  reaction:'#f472b6',play:'#fb923c',api:'#22d3ee',ai:'#a78bfa',
  sticker:'#f472b6','api status':'#22d3ee',all:'#8b5cf6',
  maker:'#fbbf24',manga:'#c084fc',
};
const CAT_ICONS = {
  search:'fa-magnifying-glass',random:'fa-shuffle',canvas:'fa-palette',
  tools:'fa-screwdriver-wrench',anime:'fa-film',nsfw:'fa-lock',
  stalking:'fa-user-secret',download:'fa-download',reaction:'fa-face-smile',
  play:'fa-play',api:'fa-code',ai:'fa-brain',sticker:'fa-image',
  'api status':'fa-server',all:'fa-layer-group',
  maker:'fa-wand-magic-sparkles',manga:'fa-book-open',
};
const catColor = n => CAT_COLORS[n?.toLowerCase()] || '#8b5cf6';
const catIcon  = n => CAT_ICONS[n?.toLowerCase()]  || 'fa-folder';
const pad  = n => String(n).padStart(2,'0');
const esc  = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmtN = n => Number.isFinite(+n) ? (+n).toLocaleString() : '—';

/* BOOTSTRAP */
document.addEventListener('DOMContentLoaded', () => {
  document.documentElement.setAttribute('data-theme', localStorage.getItem('theme') || 'dark');
  injectStyles();
  injectShell();
  loaderProgress(10,'Conectando…');
  Promise.all([
    fetch('/src/endpoint.json').then(r=>{loaderProgress(25,'Endpoints…');return r.json();}),
    fetch('/src/settings.json').then(r=>{loaderProgress(45,'Settings…');return r.json();}),
    fetch('/notifications.json').then(r=>r.json()).catch(()=>[]),
    fetch('/src/database.json').then(r=>r.json()).catch(()=>null),
  ]).then(([ep,st,nf,db])=>{
    DATA=ep; SETTINGS=st;
    NOTIFS=Array.isArray(nf)?nf.map(n=>({...n,enabled:n.enabled!==false})):[];
    DB=db;
    const name=SETTINGS.name||'Nexus', first=name.split(' ')[0];
    $('logo-mark').textContent=(first[0]||'N').toUpperCase();
    $('logo-name').textContent=first;
    $('status-text').textContent=SETTINGS.header?.status||'Online';
    apiStartTime=SETTINGS.startTime?new Date(SETTINGS.startTime).getTime()
      :(SETTINGS.uptime?Date.now()-SETTINGS.uptime*1000:Date.now());
    loaderProgress(90,'Renderizando…');
    renderAll();
    updateNotifBadge();
    updateFavBadge();
    loaderDone();
    initKeyboard();
  }).catch(err=>{
    console.error('[Nexus]',err);
    const lt=$('loader-txt'),lb=$('loader-bar');
    if(lt)lt.textContent='⚠ Error al cargar';
    if(lb)lb.style.background='var(--acc3)';
    loaderProgress(100);
  });
});

/* STYLES · CYBER GLASS */
function injectStyles(){
  const s=document.createElement('style');
  s.textContent=`
:root{
  /* Palette · Cyber Glass */
  --acc:#8b5cf6; --acc-lt:#a78bfa; --acc-dk:#7c3aed;
  --acc2:#22d3ee; --acc2-lt:#67e8f9;
  --acc3:#f43f5e; --acc3-lt:#fb7185;
  --ok:#10b981; --ok-lt:#34d399;
  --warn:#f59e0b; --warn-lt:#fbbf24;
  --pink:#f472b6;
  --lime:#a3e635;

  /* Backgrounds */
  --bg:#05060e;
  --bg1:#0a0c18;
  --bg2:rgba(20,24,42,.55);
  --bg3:rgba(30,36,60,.55);
  --bg4:rgba(40,48,78,.6);
  --bg-glass:rgba(20,24,42,.4);

  /* Text */
  --t1:#eef2ff;
  --t2:#a5aec9;
  --t3:#5a6383;
  --t4:#3a4260;

  /* Borders */
  --bdr:rgba(139,92,246,.1);
  --bdr2:rgba(139,92,246,.22);
  --bdr-soft:rgba(255,255,255,.055);
  --bdr-hi:rgba(167,139,250,.35);

  /* Radii */
  --r4:6px; --r8:10px; --r12:14px; --r16:20px; --r20:24px;

  /* Shadows · colored */
  --sh-sm:0 2px 8px rgba(0,0,0,.4);
  --sh:0 8px 28px rgba(0,0,0,.35), 0 0 0 1px rgba(255,255,255,.03);
  --sh-lg:0 20px 60px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.04);
  --sh-glow:0 0 40px rgba(139,92,246,.35);
  --sh-glow2:0 0 40px rgba(34,211,238,.3);

  --ease:cubic-bezier(.4,0,.2,1);
  --ease-bounce:cubic-bezier(.34,1.56,.64,1);
}

html[data-theme=light]{
  --bg:#f4f5fb;
  --bg1:#ffffff;
  --bg2:rgba(255,255,255,.7);
  --bg3:rgba(240,242,255,.8);
  --bg4:rgba(230,234,255,.9);
  --bg-glass:rgba(255,255,255,.6);
  --t1:#0a0f2a;
  --t2:#3d4663;
  --t3:#7a829c;
  --t4:#a8b0c8;
  --bdr:rgba(139,92,246,.15);
  --bdr2:rgba(139,92,246,.3);
  --bdr-soft:rgba(0,0,0,.06);
  --bdr-hi:rgba(139,92,246,.45);
  --sh-sm:0 2px 8px rgba(20,24,60,.08);
  --sh:0 8px 28px rgba(20,24,60,.1), 0 0 0 1px rgba(0,0,0,.03);
  --sh-lg:0 20px 60px rgba(20,24,60,.15), 0 0 0 1px rgba(0,0,0,.04);
  --sh-glow:0 0 40px rgba(139,92,246,.2);
  --sh-glow2:0 0 40px rgba(34,211,238,.2);
}

*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{
  font-family:'Plus Jakarta Sans','Outfit',sans-serif;
  background:var(--bg);
  color:var(--t1);
  overflow-x:hidden;
  -webkit-font-smoothing:antialiased;
  font-feature-settings:"ss01","cv01","cv11";
  letter-spacing:-.01em;
}

/* Animated mesh background */
body::before{
  content:'';
  position:fixed;inset:0;z-index:0;pointer-events:none;
  background:
    radial-gradient(ellipse 80% 60% at 15% 0%,rgba(139,92,246,.15),transparent 60%),
    radial-gradient(ellipse 70% 50% at 85% 10%,rgba(34,211,238,.1),transparent 55%),
    radial-gradient(ellipse 60% 40% at 50% 100%,rgba(244,114,182,.08),transparent 55%);
  opacity:1;
  animation:meshShift 20s ease-in-out infinite alternate;
}
@keyframes meshShift{
  0%{transform:scale(1) translate(0,0)}
  100%{transform:scale(1.1) translate(-2%,-2%)}
}
body::after{
  content:'';position:fixed;inset:0;z-index:0;pointer-events:none;
  background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.035'/%3E%3C/svg%3E");
  opacity:.6;mix-blend-mode:overlay;
}

.glow-blob{position:fixed;border-radius:50%;filter:blur(140px);pointer-events:none;z-index:0;opacity:.35;}
.glow-blob.a{width:600px;height:600px;background:radial-gradient(circle,var(--acc),transparent 70%);top:-250px;left:-200px;animation:float1 18s ease-in-out infinite;}
.glow-blob.b{width:500px;height:500px;background:radial-gradient(circle,var(--acc2),transparent 70%);bottom:-200px;right:-180px;animation:float2 22s ease-in-out infinite;}
.glow-blob.c{width:400px;height:400px;background:radial-gradient(circle,var(--pink),transparent 70%);top:40%;left:60%;opacity:.15;animation:float1 25s ease-in-out infinite reverse;}
@keyframes float1{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(40px,60px) scale(1.1)}}
@keyframes float2{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(-50px,-40px) scale(.95)}}

/* Loader */
#loader{position:fixed;inset:0;z-index:9999;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;transition:opacity .5s var(--ease);}
#loader.out{opacity:0;pointer-events:none;}
.loader-logo{
  width:72px;height:72px;border-radius:20px;
  background:linear-gradient(135deg,var(--acc),var(--acc2));
  display:grid;place-items:center;
  font-weight:800;font-size:32px;color:#fff;
  box-shadow:0 0 60px rgba(139,92,246,.6), inset 0 1px 0 rgba(255,255,255,.2);
  animation:logoPulse 1.6s ease-in-out infinite;
  position:relative;
}
.loader-logo::after{
  content:'';position:absolute;inset:-4px;border-radius:24px;
  background:conic-gradient(from 0deg,transparent,var(--acc2),var(--acc),transparent);
  z-index:-1;animation:spin 3s linear infinite;
}
@keyframes logoPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
@keyframes spin{to{transform:rotate(360deg)}}
.loader-bar-wrap{width:220px;height:3px;background:var(--bg3);border-radius:99px;overflow:hidden;position:relative;}
.loader-bar{height:100%;width:0%;background:linear-gradient(90deg,var(--acc),var(--acc2),var(--acc));background-size:200% 100%;border-radius:99px;transition:width .3s var(--ease);animation:barShine 1.5s linear infinite;}
@keyframes barShine{to{background-position:-200% 0}}
.loader-txt{font-size:11px;color:var(--t3);letter-spacing:.3em;text-transform:uppercase;font-weight:600;}

/* Header */
.header{
  position:fixed;inset:0 0 auto 0;height:64px;
  background:rgba(10,12,24,.75);
  backdrop-filter:blur(28px) saturate(180%);
  -webkit-backdrop-filter:blur(28px) saturate(180%);
  border-bottom:1px solid var(--bdr-soft);
  display:flex;align-items:center;justify-content:space-between;
  padding:0 22px;z-index:900;
  box-shadow:0 4px 30px rgba(0,0,0,.3);
}
html[data-theme=light] .header{background:rgba(255,255,255,.75);box-shadow:0 4px 20px rgba(20,24,60,.06);}

.logo{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--t1);cursor:pointer;user-select:none;}
.logo-mark{
  width:38px;height:38px;border-radius:12px;flex-shrink:0;
  background:linear-gradient(135deg,var(--acc),var(--acc2));
  display:grid;place-items:center;
  font-weight:800;font-size:17px;color:#fff;
  box-shadow:0 6px 20px rgba(139,92,246,.45), inset 0 1px 0 rgba(255,255,255,.25);
  transition:transform .3s var(--ease-bounce);
}
.logo:hover .logo-mark{transform:rotate(-8deg) scale(1.05);}
.logo-text{
  font-weight:800;font-size:17px;letter-spacing:-.02em;
  background:linear-gradient(90deg,var(--t1),var(--acc-lt),var(--acc2));
  background-size:200% 100%;
  -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
  animation:logoShine 4s ease infinite;
}
@keyframes logoShine{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
.hdr-right{display:flex;align-items:center;gap:6px;}

.pill{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:99px;font-size:10px;font-weight:700;letter-spacing:.02em;}
.pill-ok{
  background:linear-gradient(135deg,rgba(16,185,129,.14),rgba(52,211,153,.08));
  border:1px solid rgba(52,211,153,.28);
  color:var(--ok-lt);
  box-shadow:0 0 16px rgba(16,185,129,.15);
}
.pill-dot{width:6px;height:6px;border-radius:50%;background:var(--ok-lt);box-shadow:0 0 10px var(--ok-lt);animation:blink 2s infinite;}
@keyframes blink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.4;transform:scale(.85)}}

.icon-btn{
  width:36px;height:36px;border-radius:10px;
  border:1px solid var(--bdr-soft);
  background:rgba(255,255,255,.02);
  color:var(--t2);cursor:pointer;
  display:grid;place-items:center;font-size:13px;
  transition:all .25s var(--ease);
  position:relative;
}
.icon-btn:hover{
  background:linear-gradient(135deg,var(--acc),var(--acc-dk));
  color:#fff;border-color:var(--acc);
  transform:translateY(-2px);
  box-shadow:0 8px 20px rgba(139,92,246,.4);
}
.icon-btn.admin-btn.unlocked{background:linear-gradient(135deg,rgba(139,92,246,.2),rgba(34,211,238,.15));border-color:var(--bdr-hi);color:var(--acc-lt);}
.icon-btn.fav-active{background:linear-gradient(135deg,rgba(251,191,36,.18),rgba(245,158,11,.1));border-color:rgba(251,191,36,.4);color:var(--warn-lt);}

.notif-badge{
  position:absolute;top:-4px;right:-4px;
  min-width:17px;height:17px;padding:0 4px;border-radius:99px;
  background:linear-gradient(135deg,var(--acc3),var(--acc3-lt));
  color:#fff;font-size:9px;font-weight:800;
  display:none;align-items:center;justify-content:center;
  border:2px solid var(--bg1);
  box-shadow:0 0 10px rgba(244,63,94,.5);
}
.notif-badge.show{display:flex;}
.fav-badge{background:linear-gradient(135deg,var(--warn),var(--warn-lt));box-shadow:0 0 10px rgba(245,158,11,.5);}

/* Layout */
.layout{display:flex;margin-top:64px;min-height:calc(100vh - 64px);position:relative;z-index:1;}

/* Sidebar */
.sidebar{
  width:240px;flex-shrink:0;
  background:rgba(10,12,24,.55);
  backdrop-filter:blur(24px) saturate(160%);
  -webkit-backdrop-filter:blur(24px) saturate(160%);
  border-right:1px solid var(--bdr-soft);
  padding:16px 12px;overflow-y:auto;
  position:fixed;top:64px;left:0;bottom:0;z-index:800;
  display:flex;flex-direction:column;gap:18px;
  transition:transform .3s var(--ease);
}
html[data-theme=light] .sidebar{background:rgba(255,255,255,.65);}

.sb-label{
  font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.18em;
  color:var(--t4);padding:0 10px;margin-bottom:4px;
}
.sb-item{
  display:flex;align-items:center;gap:9px;
  padding:9px 11px;border-radius:10px;
  font-size:12.5px;font-weight:500;
  color:var(--t2);cursor:pointer;border:none;
  background:none;width:100%;text-align:left;text-decoration:none;
  transition:all .2s var(--ease);position:relative;
  letter-spacing:-.005em;
}
.sb-item::before{
  content:'';position:absolute;left:0;top:50%;transform:translateY(-50%) scaleY(0);
  width:3px;height:60%;border-radius:0 3px 3px 0;
  background:linear-gradient(180deg,var(--acc),var(--acc2));
  transition:transform .25s var(--ease);
}
.sb-item:hover{background:rgba(139,92,246,.08);color:var(--t1);}
.sb-item:hover::before{transform:translateY(-50%) scaleY(1);}
.sb-item.active{background:linear-gradient(90deg,rgba(139,92,246,.15),rgba(34,211,238,.05));color:var(--acc-lt);font-weight:600;}
.sb-item.active::before{transform:translateY(-50%) scaleY(1);}
.sb-item i{width:16px;text-align:center;font-size:13px;flex-shrink:0;}
.sb-badge{
  margin-left:auto;font-size:9px;font-weight:700;
  background:rgba(139,92,246,.15);color:var(--acc-lt);
  padding:2px 7px;border-radius:99px;letter-spacing:.02em;
}
.sb-off{opacity:.35;pointer-events:none;}
.sb-divider{height:1px;background:linear-gradient(90deg,transparent,var(--bdr-soft),transparent);margin:4px 0;}

/* Main */
.main{margin-left:240px;flex:1;display:flex;flex-direction:column;min-width:0;}
.content{flex:1;padding:36px 36px 28px;}

/* Intro rule */
.intro-rule{display:flex;align-items:center;gap:14px;margin-bottom:32px;animation:fadeDown .6s var(--ease) both;}
.intro-line{flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--bdr2),transparent);}
.intro-label{
  font-size:9px;font-weight:800;letter-spacing:.3em;text-transform:uppercase;
  color:var(--t3);white-space:nowrap;display:flex;align-items:center;gap:6px;
  padding:6px 14px;border-radius:99px;
  background:rgba(139,92,246,.06);border:1px solid var(--bdr-soft);
}
@keyframes fadeDown{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}

/* Hero */
.hero{text-align:center;margin-bottom:36px;position:relative;}
.hero-img{
  width:100%;max-width:400px;height:auto;
  border-radius:var(--r20);margin:0 auto 22px;display:block;
  box-shadow:0 30px 80px rgba(139,92,246,.3), 0 0 0 1px var(--bdr2);
  transition:transform .5s var(--ease);
}
.hero-img:hover{transform:translateY(-4px) scale(1.01);}
.hero-eyebrow{
  font-size:10px;font-weight:800;letter-spacing:.24em;text-transform:uppercase;
  background:linear-gradient(90deg,var(--acc-lt),var(--acc2));
  -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
  margin-bottom:9px;
}
.hero-title{
  font-size:clamp(32px,5vw,44px);font-weight:800;line-height:1.05;
  margin-bottom:11px;letter-spacing:-.03em;
  background:linear-gradient(135deg,var(--t1),var(--t2) 60%,var(--acc-lt));
  -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
}
.hero-sub{font-size:13.5px;color:var(--t2);max-width:540px;margin:0 auto;line-height:1.75;}

/* Stats row */
.stats-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin-bottom:28px;}
.stat-card{
  background:var(--bg-glass);
  backdrop-filter:blur(20px) saturate(160%);
  -webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r12);
  padding:15px 17px;
  display:flex;align-items:center;gap:13px;
  transition:all .3s var(--ease);
  position:relative;overflow:hidden;
}
.stat-card::after{
  content:'';position:absolute;top:0;left:0;right:0;height:1px;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.1),transparent);
}
.stat-card:hover{
  border-color:var(--bdr2);
  transform:translateY(-3px);
  box-shadow:var(--sh-lg), var(--sh-glow);
}
.stat-icon{
  width:42px;height:42px;border-radius:11px;
  display:grid;place-items:center;font-size:16px;flex-shrink:0;
  color:#fff;position:relative;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 4px 12px rgba(0,0,0,.3);
}
.stat-icon.g{background:linear-gradient(135deg,var(--ok),var(--ok-lt));}
.stat-icon.b{background:linear-gradient(135deg,var(--acc2),var(--acc2-lt));}
.stat-icon.p{background:linear-gradient(135deg,var(--acc),var(--acc-lt));}
.stat-icon.r{background:linear-gradient(135deg,var(--acc3),var(--acc3-lt));}
.stat-icon.y{background:linear-gradient(135deg,var(--warn),var(--warn-lt));}
.stat-val{font-size:18px;font-weight:800;line-height:1.1;letter-spacing:-.02em;}
.stat-lbl{font-size:9px;color:var(--t3);text-transform:uppercase;letter-spacing:.14em;margin-top:4px;font-weight:700;}

/* Meta grid */
.meta-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:28px;}
.meta-card{
  background:var(--bg-glass);
  backdrop-filter:blur(20px) saturate(160%);
  -webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r12);
  padding:16px 12px;text-align:center;
  transition:all .3s var(--ease);
  position:relative;overflow:hidden;
}
.meta-card::before{
  content:'';position:absolute;inset:0;
  background:radial-gradient(ellipse at 50% 0%,var(--acc),transparent 70%);
  opacity:0;transition:opacity .3s;
}
.meta-card:hover{border-color:var(--bdr2);transform:translateY(-3px);box-shadow:var(--sh);}
.meta-card:hover::before{opacity:.06;}
.meta-card i{font-size:18px;display:block;margin-bottom:8px;position:relative;}
.meta-title{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.14em;color:var(--t3);margin-bottom:5px;position:relative;}
.meta-val{font-size:12px;color:var(--t2);font-family:'JetBrains Mono',monospace;position:relative;letter-spacing:0;}
.meta-val.big{font-size:14px;font-weight:700;color:var(--t1);}

/* DB card */
.db-card{
  background:var(--bg-glass);
  backdrop-filter:blur(20px) saturate(160%);
  -webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r16);
  padding:22px 24px;margin-bottom:28px;
  box-shadow:var(--sh);
}
.db-card-title{
  font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.2em;
  color:var(--t3);margin-bottom:16px;display:flex;align-items:center;gap:8px;
}
.db-card-title i{color:var(--acc-lt);}
.db-summary{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-bottom:18px;}
.db-stat{
  background:rgba(255,255,255,.02);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r8);padding:12px 14px;
  transition:border-color .2s;
}
.db-stat:hover{border-color:var(--bdr2);}
.db-stat-key{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--t3);margin-bottom:4px;}
.db-stat-val{font-size:17px;font-weight:800;color:var(--t1);letter-spacing:-.02em;}
.db-stat-val.ok{color:var(--ok-lt);text-shadow:0 0 20px rgba(52,211,153,.4);}
.db-stat-val.err{color:var(--acc3-lt);text-shadow:0 0 20px rgba(244,63,94,.35);}
.db-stat-val.warn{color:var(--warn-lt);text-shadow:0 0 20px rgba(245,158,11,.35);}
.db-top-label{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.14em;color:var(--t3);margin-bottom:8px;display:flex;align-items:center;gap:6px;}
.db-top-list{display:flex;flex-direction:column;gap:5px;}
.db-top-row{
  display:flex;align-items:center;gap:9px;
  padding:9px 12px;
  background:rgba(255,255,255,.02);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r8);
  transition:all .2s;
}
.db-top-row:hover{border-color:var(--bdr2);background:rgba(139,92,246,.05);}
.db-top-rank{
  width:22px;height:22px;border-radius:50%;
  background:linear-gradient(135deg,var(--acc),var(--acc2));
  color:#fff;font-size:9px;font-weight:800;
  display:grid;place-items:center;flex-shrink:0;
  box-shadow:0 0 12px rgba(139,92,246,.4);
}
.db-top-path{flex:1;font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--t1);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.db-pill{font-size:9px;font-weight:700;padding:2px 8px;border-radius:99px;flex-shrink:0;letter-spacing:.02em;}
.db-pill.req{background:rgba(52,211,153,.12);color:var(--ok-lt);border:1px solid rgba(52,211,153,.2);}
.db-pill.err{background:rgba(244,63,94,.12);color:var(--acc3-lt);border:1px solid rgba(244,63,94,.2);}
.db-pill.ms{background:rgba(245,158,11,.12);color:var(--warn-lt);border:1px solid rgba(245,158,11,.2);}

/* API info */
.api-info-card{
  background:var(--bg-glass);
  backdrop-filter:blur(20px) saturate(160%);
  -webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r16);
  padding:22px 24px;margin-bottom:28px;
}
.api-info-title{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.2em;color:var(--t3);margin-bottom:14px;display:flex;align-items:center;gap:8px;}
.api-info-title i{color:var(--acc2-lt);}
.api-info-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;}
.api-info-item{
  display:flex;flex-direction:column;gap:4px;
  padding:11px 14px;
  background:rgba(255,255,255,.02);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r8);
  transition:all .25s var(--ease);
}
.api-info-item:hover{border-color:var(--bdr2);background:rgba(139,92,246,.04);}
.api-info-key{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--t3);}
.api-info-val{font-size:12px;color:var(--t1);font-family:'JetBrains Mono',monospace;word-break:break-all;letter-spacing:0;}
.api-info-val.ok{color:var(--ok-lt);}
.api-info-val.warn{color:var(--warn-lt);}
.api-info-val.err{color:var(--acc3-lt);}

/* Section title */
.sec-title{
  font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.2em;
  color:var(--t3);margin-bottom:14px;display:flex;align-items:center;gap:10px;
}
.sec-title::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,var(--bdr-soft),transparent);}

/* Creator */
.creator-wrap{
  background:linear-gradient(135deg,rgba(139,92,246,.06),rgba(34,211,238,.04));
  border:1px solid var(--bdr);
  border-radius:var(--r16);
  padding:18px 20px;display:flex;align-items:center;gap:16px;margin-bottom:24px;
  transition:all .3s var(--ease);
}
.creator-wrap:hover{border-color:var(--bdr2);box-shadow:var(--sh-glow);}
.creator-img{
  width:52px;height:52px;border-radius:50%;
  border:2px solid transparent;
  background:linear-gradient(var(--bg1),var(--bg1)) padding-box,
             linear-gradient(135deg,var(--acc),var(--acc2)) border-box;
  object-fit:cover;flex-shrink:0;
  box-shadow:0 0 24px rgba(139,92,246,.4);
}
.creator-name{font-size:16px;font-weight:700;letter-spacing:-.01em;}
.creator-role{font-size:10px;color:var(--t3);text-transform:uppercase;letter-spacing:.14em;margin-top:3px;font-weight:600;}
.creator-link{
  margin-left:auto;display:inline-flex;align-items:center;gap:6px;
  padding:8px 14px;border-radius:10px;
  background:linear-gradient(135deg,rgba(139,92,246,.15),rgba(34,211,238,.1));
  border:1px solid var(--bdr2);
  color:var(--acc-lt);font-size:11.5px;font-weight:700;
  text-decoration:none;transition:all .25s var(--ease);white-space:nowrap;
}
.creator-link:hover{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border-color:transparent;box-shadow:0 8px 24px rgba(139,92,246,.5);transform:translateY(-2px);}

/* Collabs */
.collabs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:32px;}
.collab-card{
  background:var(--bg-glass);
  backdrop-filter:blur(16px);
  -webkit-backdrop-filter:blur(16px);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r12);
  padding:16px;text-align:center;
  transition:all .3s var(--ease);
}
.collab-card:hover{
  border-color:var(--bdr-hi);
  transform:translateY(-4px);
  box-shadow:var(--sh-lg), var(--sh-glow2);
}
.collab-img{width:46px;height:46px;border-radius:50%;border:2px solid var(--bdr2);object-fit:cover;margin:0 auto 10px;box-shadow:0 4px 12px rgba(0,0,0,.3);}
.collab-name{font-size:12.5px;font-weight:700;margin-bottom:3px;}
.collab-role{font-size:9.5px;color:var(--t3);text-transform:uppercase;letter-spacing:.1em;margin-bottom:10px;font-weight:600;}
.collab-link{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--acc-lt);text-decoration:none;font-weight:600;transition:color .2s;}
.collab-link:hover{color:var(--acc2-lt);}

/* Quick access */
.quick-grid{display:flex;flex-direction:column;gap:9px;margin-bottom:36px;}
.quick-card{
  display:flex;align-items:center;gap:15px;
  padding:14px 18px;
  background:var(--bg-glass);
  backdrop-filter:blur(20px) saturate(160%);
  -webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r12);
  cursor:pointer;
  transition:all .3s var(--ease);
  position:relative;overflow:hidden;
}
.quick-card::before{
  content:'';position:absolute;left:0;top:0;bottom:0;width:3px;
  background:linear-gradient(180deg,var(--qc,var(--acc)),var(--acc2));
  transform:scaleY(0);transform-origin:center;
  transition:transform .3s var(--ease);
}
.quick-card::after{
  content:'';position:absolute;inset:0;
  background:radial-gradient(ellipse at left,var(--qc,var(--acc)),transparent 60%);
  opacity:0;transition:opacity .3s;pointer-events:none;
}
.quick-card:hover{
  border-color:var(--qc,var(--acc));
  transform:translateX(6px);
  box-shadow:var(--sh-lg);
}
.quick-card:hover::before{transform:scaleY(1);}
.quick-card:hover::after{opacity:.06;}
.quick-card.quick-off{opacity:.4;pointer-events:none;}
.quick-card.quick-more{border-style:dashed;border-color:var(--bdr2);}
.quick-ico{
  width:40px;height:40px;border-radius:11px;
  display:grid;place-items:center;
  font-size:16px;color:#fff;flex-shrink:0;
  background:linear-gradient(135deg,var(--qc,var(--acc)),var(--acc2));
  box-shadow:0 6px 16px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.2);
  position:relative;z-index:1;
}
.quick-info{flex:1;min-width:0;position:relative;z-index:1;}
.quick-name{font-size:13.5px;font-weight:700;margin-bottom:3px;letter-spacing:-.01em;}
.quick-sub{font-size:10.5px;color:var(--t3);}
.quick-arr{color:var(--t3);font-size:12px;transition:all .25s var(--ease);flex-shrink:0;position:relative;z-index:1;}
.quick-card:hover .quick-arr{color:var(--qc,var(--acc));transform:translateX(4px);}

/* Category section */
.cat-section{display:none;}
.cat-section.active{display:block;}
.sec-head{
  display:flex;align-items:center;gap:14px;
  margin-bottom:20px;padding-bottom:16px;
  border-bottom:1px solid var(--bdr-soft);flex-wrap:wrap;
}
.sec-icon{
  width:44px;height:44px;border-radius:12px;
  display:grid;place-items:center;
  font-size:19px;color:#fff;
  background:linear-gradient(135deg,var(--acc),var(--acc2));
  flex-shrink:0;
  box-shadow:0 8px 24px rgba(139,92,246,.4), inset 0 1px 0 rgba(255,255,255,.2);
}
.sec-name{font-size:22px;font-weight:800;letter-spacing:-.02em;}
.sec-sub{font-size:11.5px;color:var(--t2);margin-top:2px;}
.back-btn{
  margin-left:auto;
  display:inline-flex;align-items:center;gap:7px;
  padding:8px 14px;border-radius:10px;
  border:1px solid var(--bdr2);
  background:rgba(255,255,255,.02);
  color:var(--t2);font-size:11.5px;font-weight:700;
  cursor:pointer;transition:all .25s var(--ease);white-space:nowrap;
}
.back-btn:hover{
  background:linear-gradient(135deg,var(--acc),var(--acc-dk));
  color:#fff;border-color:transparent;
  box-shadow:0 8px 20px rgba(139,92,246,.4);
  transform:translateY(-2px);
}
.run-all-btn{
  display:inline-flex;align-items:center;gap:7px;
  padding:8px 14px;border-radius:10px;
  border:1px solid rgba(52,211,153,.35);
  background:linear-gradient(135deg,rgba(16,185,129,.12),rgba(52,211,153,.06));
  color:var(--ok-lt);font-size:11.5px;font-weight:700;
  cursor:pointer;transition:all .25s var(--ease);white-space:nowrap;
  font-family:inherit;
}
.run-all-btn:hover{
  background:linear-gradient(135deg,var(--ok),var(--ok-lt));
  color:#fff;border-color:transparent;
  box-shadow:0 8px 20px rgba(16,185,129,.4);
  transform:translateY(-2px);
}
.run-all-btn.loading{opacity:.55;pointer-events:none;}

/* Search */
.search-bar{
  display:flex;align-items:center;gap:10px;
  padding:10px 14px;
  background:var(--bg-glass);
  backdrop-filter:blur(16px);
  -webkit-backdrop-filter:blur(16px);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r12);
  margin-bottom:16px;
  transition:all .25s var(--ease);
}
.search-bar:focus-within{
  border-color:var(--acc);
  box-shadow:0 0 0 4px rgba(139,92,246,.12);
  background:var(--bg3);
}
.search-bar i{color:var(--t3);font-size:13px;}
.search-bar input{
  flex:1;background:none;border:none;outline:none;
  color:var(--t1);font-family:inherit;font-size:13px;
  letter-spacing:-.005em;
}
.search-bar input::placeholder{color:var(--t4);}

/* Endpoints list */
.eps-list{display:flex;flex-direction:column;gap:8px;}
.ep{
  background:var(--bg-glass);
  backdrop-filter:blur(20px) saturate(160%);
  -webkit-backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r12);
  overflow:hidden;
  transition:all .3s var(--ease);
  position:relative;
}
.ep::before{
  content:'';position:absolute;left:0;top:0;bottom:0;width:3px;
  background:linear-gradient(180deg,var(--acc),var(--acc2));
  transform:scaleY(0);transform-origin:top;
  transition:transform .3s var(--ease);
}
.ep:hover:not(.disabled){
  border-color:var(--bdr2);
  box-shadow:var(--sh-lg);
  transform:translateY(-1px);
}
.ep:hover:not(.disabled)::before{transform:scaleY(1);}
.ep.favorite{
  border-color:rgba(251,191,36,.3);
  background:linear-gradient(135deg,rgba(251,191,36,.04),transparent 60%);
}
.ep.favorite::before{background:linear-gradient(180deg,var(--warn),var(--warn-lt));transform:scaleY(1);}
.ep.disabled{opacity:.35;pointer-events:none;}
.ep.hidden{display:none;}
.ep-head{display:flex;align-items:center;gap:12px;padding:13px 16px;cursor:pointer;user-select:none;}

.ep-method{
  display:inline-flex;align-items:center;justify-content:center;
  min-width:54px;height:24px;padding:0 8px;
  border-radius:6px;
  font-family:'JetBrains Mono',monospace;
  font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;
  flex-shrink:0;border:1px solid;position:relative;
}
.ep-method.get{background:linear-gradient(135deg,rgba(59,130,246,.15),rgba(96,165,250,.08));color:#7dd3fc;border-color:rgba(96,165,250,.35);}
.ep-method.post{background:linear-gradient(135deg,rgba(34,197,94,.15),rgba(74,222,128,.08));color:#86efac;border-color:rgba(74,222,128,.35);}
.ep-method.put{background:linear-gradient(135deg,rgba(249,115,22,.15),rgba(251,146,60,.08));color:#fdba74;border-color:rgba(251,146,60,.35);}
.ep-method.delete{background:linear-gradient(135deg,rgba(244,63,94,.15),rgba(251,113,133,.08));color:#fda4af;border-color:rgba(251,113,133,.35);}
.ep-method.patch{background:linear-gradient(135deg,rgba(168,85,247,.15),rgba(192,132,252,.08));color:#d8b4fe;border-color:rgba(192,132,252,.35);}

.ep-info{flex:1;min-width:0;}
.ep-path{font-family:'JetBrains Mono',monospace;font-size:11.5px;color:var(--t1);word-break:break-all;font-weight:500;letter-spacing:-.01em;}
.ep-name{font-size:10.5px;color:var(--t3);margin-top:3px;font-weight:500;}
.ep-badge{
  font-size:8.5px;padding:3px 8px;border-radius:99px;
  font-weight:800;text-transform:uppercase;letter-spacing:.06em;flex-shrink:0;
}
.ep-badge.on{background:rgba(52,211,153,.12);color:var(--ok-lt);border:1px solid rgba(52,211,153,.25);}
.ep-badge.off{background:rgba(244,63,94,.12);color:var(--acc3-lt);border:1px solid rgba(244,63,94,.25);}
.ep-hits{
  font-size:9px;padding:3px 8px;border-radius:99px;font-weight:700;
  background:rgba(34,211,238,.12);color:var(--acc2-lt);
  border:1px solid rgba(34,211,238,.25);flex-shrink:0;
}
.ep-fav{
  width:26px;height:26px;border-radius:8px;
  background:rgba(255,255,255,.02);
  border:1px solid var(--bdr-soft);
  color:var(--t3);cursor:pointer;
  display:grid;place-items:center;font-size:11px;
  transition:all .25s var(--ease);flex-shrink:0;
}
.ep-fav:hover{border-color:var(--warn);color:var(--warn-lt);transform:scale(1.1);}
.ep-fav.on{background:linear-gradient(135deg,rgba(251,191,36,.15),rgba(245,158,11,.1));border-color:var(--warn);color:var(--warn-lt);box-shadow:0 0 12px rgba(251,191,36,.3);}
.ep-chev{
  width:26px;height:26px;border-radius:8px;
  background:rgba(255,255,255,.02);
  border:1px solid var(--bdr-soft);
  color:var(--t3);cursor:pointer;
  display:grid;place-items:center;font-size:10px;
  transition:all .25s var(--ease);flex-shrink:0;
}
.ep-chev:hover{background:linear-gradient(135deg,var(--acc),var(--acc-dk));color:#fff;border-color:transparent;}
.ep-chev.open{transform:rotate(180deg);background:linear-gradient(135deg,var(--acc),var(--acc-dk));color:#fff;border-color:transparent;}

.ep-body{display:none;padding:16px 18px;border-top:1px solid var(--bdr-soft);background:rgba(0,0,0,.15);}
html[data-theme=light] .ep-body{background:rgba(255,255,255,.5);}
.ep-body.open{display:block;}
.ep-desc{
  padding:10px 14px;
  background:linear-gradient(90deg,rgba(139,92,246,.08),rgba(34,211,238,.03));
  border-left:3px solid var(--acc);
  border-radius:0 var(--r8) var(--r8) 0;
  font-size:12px;color:var(--t2);line-height:1.65;margin-bottom:12px;
}
.ep-db-stats{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;}
.ep-db-pill{
  font-size:10px;padding:3px 10px;border-radius:99px;font-weight:700;
  display:flex;align-items:center;gap:4px;
  border:1px solid transparent;letter-spacing:.02em;
}
.ep-db-pill.req{background:rgba(34,211,238,.1);color:var(--acc2-lt);border-color:rgba(34,211,238,.2);}
.ep-db-pill.err{background:rgba(244,63,94,.1);color:var(--acc3-lt);border-color:rgba(244,63,94,.2);}
.ep-db-pill.ms{background:rgba(245,158,11,.1);color:var(--warn-lt);border-color:rgba(245,158,11,.2);}
.ep-db-pill.st{background:rgba(52,211,153,.1);color:var(--ok-lt);border-color:rgba(52,211,153,.2);}

.url-row{
  display:flex;align-items:center;gap:8px;
  padding:9px 12px;
  background:rgba(0,0,0,.3);
  border:1px solid var(--bdr-soft);
  border-radius:10px;margin-bottom:12px;
  font-family:'JetBrains Mono',monospace;
  font-size:10.5px;color:var(--t2);word-break:break-all;
}
html[data-theme=light] .url-row{background:rgba(240,242,255,.6);}
.url-copy{
  flex-shrink:0;padding:4px 8px;border-radius:6px;
  background:rgba(255,255,255,.04);
  border:1px solid var(--bdr-soft);
  color:var(--t3);font-size:10px;cursor:pointer;
  transition:all .2s;
}
.url-copy:hover{background:linear-gradient(135deg,var(--acc),var(--acc-dk));color:#fff;border-color:transparent;}

/* Form */
.ep-form{display:flex;flex-direction:column;gap:10px;}
.f-group{display:flex;flex-direction:column;gap:5px;}
.f-label{
  font-size:9.5px;font-weight:800;text-transform:uppercase;
  letter-spacing:.12em;color:var(--t3);
}
.f-input,.f-select{
  padding:9px 12px;
  background:rgba(0,0,0,.3);
  border:1px solid var(--bdr-soft);
  border-radius:10px;
  color:var(--t1);font-family:inherit;font-size:12.5px;
  outline:none;transition:all .25s var(--ease);letter-spacing:-.005em;
}
html[data-theme=light] .f-input,html[data-theme=light] .f-select{background:rgba(240,242,255,.6);}
.f-input:focus,.f-select:focus{
  border-color:var(--acc);
  box-shadow:0 0 0 4px rgba(139,92,246,.12);
  background:rgba(139,92,246,.04);
}
.f-input::placeholder{color:var(--t4);}
.f-select{
  cursor:pointer;appearance:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%23a5aec9' d='M6 9L1 4h10z'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 12px center;padding-right:32px;
}
.no-params{font-size:11.5px;color:var(--t3);margin-bottom:8px;font-style:italic;}

.btn-run{
  display:inline-flex;align-items:center;justify-content:center;gap:8px;
  padding:11px 20px;border-radius:11px;border:none;
  background:linear-gradient(135deg,var(--acc),var(--acc2));
  background-size:200% 100%;
  color:#fff;font-weight:700;font-size:12.5px;
  cursor:pointer;width:100%;font-family:inherit;
  transition:all .3s var(--ease);letter-spacing:.01em;
  box-shadow:0 6px 20px rgba(139,92,246,.35), inset 0 1px 0 rgba(255,255,255,.2);
  position:relative;overflow:hidden;
}
.btn-run::before{
  content:'';position:absolute;inset:0;
  background:linear-gradient(135deg,var(--acc2),var(--acc));
  opacity:0;transition:opacity .3s;
}
.btn-run:hover{
  box-shadow:0 12px 32px rgba(139,92,246,.55);
  transform:translateY(-2px);
  background-position:100% 0;
}
.btn-run:hover::before{opacity:1;}
.btn-run:active{transform:translateY(0);}
.btn-run>*{position:relative;z-index:1;}
.btn-run.loading{opacity:.6;pointer-events:none;}

/* Response */
.resp-panel{
  display:none;margin-top:12px;
  background:rgba(0,0,0,.35);
  border:1px solid var(--bdr-soft);
  border-radius:12px;overflow:hidden;
}
html[data-theme=light] .resp-panel{background:rgba(240,242,255,.7);}
.resp-panel.open{display:block;animation:fadeDown .3s var(--ease);}
.resp-head{
  display:flex;align-items:center;justify-content:space-between;
  padding:10px 14px;
  background:rgba(139,92,246,.06);
  border-bottom:1px solid var(--bdr-soft);
  flex-wrap:wrap;gap:8px;
}
.resp-status{display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;color:var(--t2);font-family:'JetBrains Mono',monospace;}
.resp-dot{width:7px;height:7px;border-radius:50%;background:var(--ok-lt);box-shadow:0 0 10px var(--ok-lt);}
.resp-dot.err{background:var(--acc3-lt);box-shadow:0 0 10px var(--acc3-lt);}
.resp-actions{display:flex;gap:5px;flex-wrap:wrap;}
.btn-sm{
  padding:5px 10px;border-radius:7px;
  border:1px solid var(--bdr-soft);
  background:rgba(255,255,255,.02);
  color:var(--t2);font-size:10.5px;font-weight:600;
  cursor:pointer;transition:all .2s;letter-spacing:.02em;
  display:inline-flex;align-items:center;gap:5px;
}
.btn-sm:hover{background:linear-gradient(135deg,var(--acc),var(--acc-dk));color:#fff;border-color:transparent;box-shadow:0 4px 12px rgba(139,92,246,.35);}

/* Response tabs */
.resp-tabs{
  display:flex;gap:3px;padding:8px 10px 0;
  background:rgba(139,92,246,.04);
  border-bottom:1px solid var(--bdr-soft);
}
.resp-tab{
  padding:7px 13px;border-radius:8px 8px 0 0;
  border:1px solid transparent;border-bottom:none;
  background:none;color:var(--t3);
  font-size:11px;font-weight:700;cursor:pointer;
  transition:all .2s;font-family:inherit;
  display:inline-flex;align-items:center;gap:6px;
  letter-spacing:.01em;
}
.resp-tab:hover{color:var(--t1);background:rgba(255,255,255,.03);}
.resp-tab.active{
  background:rgba(139,92,246,.12);
  color:var(--acc-lt);
  border-color:var(--bdr2);
  border-bottom-color:transparent;
  box-shadow:inset 0 2px 0 var(--acc);
}
.resp-body{
  padding:14px;max-height:480px;overflow-y:auto;
  contain:content;
}
.resp-body::-webkit-scrollbar{width:8px;height:8px;}
.resp-body::-webkit-scrollbar-track{background:transparent;}
.resp-body::-webkit-scrollbar-thumb{background:rgba(139,92,246,.3);border-radius:8px;}
.resp-body::-webkit-scrollbar-thumb:hover{background:rgba(139,92,246,.5);}
.resp-body.tab-json,.resp-body.tab-raw{
  font-family:'JetBrains Mono',monospace;
  font-size:11.5px;white-space:pre-wrap;word-break:break-all;line-height:1.75;
  letter-spacing:0;
}
.resp-body.tab-json{color:#fde68a;}
.resp-body.tab-raw{color:#93c5fd;}
.resp-body.tab-preview{padding:16px;}

/* JSON colors */
.jk{color:#fbbf24}.js{color:#a7f3d0}.jn{color:#fdba74}.jb{color:#c4b5fd}.jnull{color:#94a3b8}

/* Preview */
.pv-wrap{display:flex;flex-direction:column;gap:12px;}
.pv-img{max-width:100%;border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.5);display:block;margin:0 auto;}
.pv-video{max-width:100%;border-radius:10px;display:block;margin:0 auto;box-shadow:0 12px 32px rgba(0,0,0,.5);}
.pv-audio{width:100%;border-radius:10px;}
.pv-iframe{width:100%;min-height:320px;border:none;border-radius:10px;background:#fff;}
.pv-text{
  background:rgba(0,0,0,.3);border:1px solid var(--bdr-soft);
  border-radius:10px;padding:14px;font-size:12.5px;color:var(--t2);
  line-height:1.7;white-space:pre-wrap;word-break:break-word;max-height:420px;overflow-y:auto;
}
.pv-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;}
.pv-card{
  background:rgba(139,92,246,.05);
  border:1px solid var(--bdr-soft);
  border-radius:10px;padding:12px 14px;
  transition:all .25s var(--ease);
}
.pv-card:hover{border-color:var(--bdr2);background:rgba(139,92,246,.08);}
.pv-card-key{font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--t3);margin-bottom:5px;}
.pv-card-val{font-size:12.5px;color:var(--t1);word-break:break-word;letter-spacing:-.005em;}
.pv-card-val.num{color:#fdba74;font-family:'JetBrains Mono',monospace;}
.pv-card-val.bool{color:#c4b5fd;font-family:'JetBrains Mono',monospace;}
.pv-card-val.null{color:#94a3b8;font-family:'JetBrains Mono',monospace;font-style:italic;}
.pv-card-val.url{color:#67e8f9;word-break:break-all;}
.pv-list{display:flex;flex-direction:column;gap:8px;}
.pv-list-item{
  background:rgba(139,92,246,.05);
  border:1px solid var(--bdr-soft);
  border-radius:10px;padding:12px 14px;
  font-size:12px;color:var(--t1);
  transition:all .2s;
}
.pv-list-item:hover{border-color:var(--bdr2);}
.pv-list-item-num{font-size:10px;font-weight:800;color:var(--acc-lt);margin-right:8px;font-family:'JetBrains Mono',monospace;letter-spacing:.02em;}
.pv-empty{text-align:center;padding:36px 20px;color:var(--t3);font-size:13px;}
.pv-badge{
  display:inline-block;padding:4px 10px;border-radius:99px;
  font-size:10px;font-weight:700;margin-bottom:10px;letter-spacing:.04em;
}
.pv-badge.ok{background:rgba(52,211,153,.12);color:var(--ok-lt);border:1px solid rgba(52,211,153,.25);}
.pv-badge.err{background:rgba(244,63,94,.12);color:var(--acc3-lt);border:1px solid rgba(244,63,94,.25);}

/* Admin */
.admin-overlay{
  position:fixed;inset:0;z-index:1100;
  background:rgba(5,6,14,.75);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
  display:none;align-items:center;justify-content:center;
}
.admin-overlay.open{display:flex;}
.admin-panel{
  background:linear-gradient(180deg,var(--bg1),rgba(10,12,24,.98));
  border:1px solid var(--bdr2);
  border-radius:var(--r20);
  width:min(760px,96vw);max-height:92vh;
  overflow:hidden;display:flex;flex-direction:column;
  box-shadow:0 40px 100px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.04), 0 0 80px rgba(139,92,246,.15);
  animation:modalIn .3s var(--ease-bounce);
}
@keyframes modalIn{from{opacity:0;transform:scale(.95) translateY(10px)}to{opacity:1;transform:none}}
.admin-header{
  display:flex;align-items:center;justify-content:space-between;
  padding:20px 24px;border-bottom:1px solid var(--bdr-soft);
  background:linear-gradient(135deg,rgba(139,92,246,.06),transparent);
}
.admin-title{font-size:16px;font-weight:800;display:flex;align-items:center;gap:10px;letter-spacing:-.01em;}
.admin-title i{color:var(--acc-lt);filter:drop-shadow(0 0 8px rgba(139,92,246,.6));}
.admin-close{
  width:32px;height:32px;border-radius:10px;
  border:1px solid var(--bdr-soft);
  background:rgba(255,255,255,.02);
  color:var(--t2);cursor:pointer;
  display:grid;place-items:center;font-size:13px;
  transition:all .2s;
}
.admin-close:hover{background:linear-gradient(135deg,var(--acc3),var(--acc3-lt));color:#fff;border-color:transparent;transform:rotate(90deg);}
.admin-body{padding:20px 24px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:16px;}

.admin-login{display:flex;flex-direction:column;gap:16px;align-items:center;padding:24px 0;}
.admin-login-icon{
  width:68px;height:68px;border-radius:20px;
  background:linear-gradient(135deg,var(--acc),var(--acc2));
  display:grid;place-items:center;font-size:28px;color:#fff;
  box-shadow:0 0 50px rgba(139,92,246,.5), inset 0 1px 0 rgba(255,255,255,.2);
}
.admin-login h3{font-size:19px;font-weight:800;letter-spacing:-.02em;}
.admin-login p{font-size:12.5px;color:var(--t3);}
.admin-login .f-input{width:100%;max-width:300px;}
.btn-admin-login{
  padding:11px 28px;border-radius:11px;border:none;
  background:linear-gradient(135deg,var(--acc),var(--acc2));
  color:#fff;font-weight:700;font-size:13.5px;cursor:pointer;
  transition:all .25s var(--ease);font-family:inherit;
  box-shadow:0 8px 24px rgba(139,92,246,.4);
  letter-spacing:.01em;
}
.btn-admin-login:hover{transform:translateY(-2px);box-shadow:0 12px 32px rgba(139,92,246,.6);}
.admin-login-err{font-size:11.5px;color:var(--acc3-lt);display:none;}
.admin-login-err.show{display:block;}

.admin-tabs{display:flex;gap:5px;border-bottom:1px solid var(--bdr-soft);padding-bottom:14px;flex-wrap:wrap;}
.admin-tab{
  padding:7px 13px;border-radius:9px;font-size:11.5px;font-weight:700;
  cursor:pointer;border:1px solid var(--bdr-soft);
  background:rgba(255,255,255,.02);color:var(--t2);
  transition:all .25s var(--ease);font-family:inherit;
  display:inline-flex;align-items:center;gap:6px;
}
.admin-tab:hover{color:var(--t1);border-color:var(--bdr2);background:rgba(139,92,246,.06);}
.admin-tab.active{
  background:linear-gradient(135deg,var(--acc),var(--acc-dk));
  color:#fff;border-color:transparent;
  box-shadow:0 6px 18px rgba(139,92,246,.4);
}
.admin-section{display:none;}
.admin-section.active{display:flex;flex-direction:column;gap:12px;}
.admin-info-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
.admin-info-card{
  background:rgba(139,92,246,.05);
  border:1px solid var(--bdr-soft);
  border-radius:10px;padding:13px 15px;
  transition:all .2s;
}
.admin-info-card:hover{border-color:var(--bdr2);background:rgba(139,92,246,.08);}
.admin-info-key{font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.12em;color:var(--t3);margin-bottom:5px;}
.admin-info-val{font-size:13px;color:var(--t1);font-family:'JetBrains Mono',monospace;word-break:break-all;font-weight:600;letter-spacing:-.005em;}
.admin-info-val.ok{color:var(--ok-lt);}
.admin-info-val.warn{color:var(--warn-lt);}
.admin-sec-title{font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.14em;color:var(--t3);}

/* Admin tables */
.admin-req-table{width:100%;border-collapse:collapse;font-size:11px;}
.admin-req-table th{
  text-align:left;padding:8px 10px;
  color:var(--t3);font-size:9.5px;text-transform:uppercase;
  letter-spacing:.12em;font-weight:800;
  border-bottom:1px solid var(--bdr2);
  background:rgba(139,92,246,.04);
}
.admin-req-table td{
  padding:8px 10px;
  border-bottom:1px solid var(--bdr-soft);
  color:var(--t2);font-family:'JetBrains Mono',monospace;font-size:10.5px;
  letter-spacing:0;
}
.admin-req-table tr:last-child td{border:none;}
.admin-req-table tbody tr:hover{background:rgba(139,92,246,.04);}
.admin-req-table td.ok{color:var(--ok-lt);}
.admin-req-table td.err{color:var(--acc3-lt);}
.req-table-wrap{
  overflow-x:auto;max-height:320px;overflow-y:auto;
  border:1px solid var(--bdr-soft);border-radius:11px;
}
.req-table-wrap::-webkit-scrollbar{width:8px;height:8px;}
.req-table-wrap::-webkit-scrollbar-thumb{background:rgba(139,92,246,.3);border-radius:8px;}
.req-stats-row{display:flex;gap:8px;flex-wrap:wrap;}
.req-stat-pill{
  padding:5px 12px;border-radius:99px;font-size:10.5px;font-weight:700;
  background:rgba(255,255,255,.03);border:1px solid var(--bdr-soft);
  display:inline-flex;align-items:center;gap:6px;letter-spacing:.02em;
}
.req-stat-pill.ok{background:rgba(52,211,153,.1);border-color:rgba(52,211,153,.25);color:var(--ok-lt);}
.req-stat-pill.err{background:rgba(244,63,94,.1);border-color:rgba(244,63,94,.25);color:var(--acc3-lt);}
.req-stat-pill.neutral{color:var(--t2);}
.req-filter-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}
.req-filter-bar input{
  flex:1;min-width:140px;padding:8px 12px;
  background:rgba(0,0,0,.3);border:1px solid var(--bdr-soft);
  border-radius:9px;color:var(--t1);
  font-family:'JetBrains Mono',monospace;font-size:11px;outline:none;
  transition:all .2s;
}
.req-filter-bar input:focus{border-color:var(--acc);box-shadow:0 0 0 4px rgba(139,92,246,.12);}
.req-filter-bar select{
  padding:8px 12px;background:rgba(0,0,0,.3);
  border:1px solid var(--bdr-soft);border-radius:9px;
  color:var(--t1);font-size:11.5px;outline:none;cursor:pointer;
  font-family:inherit;transition:all .2s;
}
.req-filter-bar select:focus{border-color:var(--acc);}
.ip-tag{
  display:inline-block;padding:2px 8px;border-radius:6px;
  background:linear-gradient(135deg,rgba(34,211,238,.15),rgba(139,92,246,.1));
  color:var(--acc2-lt);font-family:'JetBrains Mono',monospace;
  font-size:10px;font-weight:700;letter-spacing:.02em;
  border:1px solid rgba(34,211,238,.2);
}

/* Toggle */
.toggle-sw{position:relative;display:inline-block;width:38px;height:22px;flex-shrink:0;}
.toggle-sw input{opacity:0;width:0;height:0;}
.toggle-slider{
  position:absolute;cursor:pointer;inset:0;
  background:rgba(255,255,255,.08);
  border:1px solid var(--bdr-soft);
  border-radius:99px;transition:.25s;
}
.toggle-slider:before{
  content:'';position:absolute;width:16px;height:16px;left:2px;top:2px;
  background:#fff;border-radius:50%;transition:.3s var(--ease-bounce);
  box-shadow:0 2px 6px rgba(0,0,0,.3);
}
.toggle-sw input:checked+.toggle-slider{
  background:linear-gradient(135deg,var(--ok),var(--ok-lt));
  border-color:transparent;
  box-shadow:0 0 12px rgba(52,211,153,.4);
}
.toggle-sw input:checked+.toggle-slider:before{transform:translateX(16px);}

/* Ep Manager */
.cat-mgr-row{
  display:flex;align-items:center;gap:10px;
  padding:10px 13px;
  background:rgba(139,92,246,.05);
  border:1px solid var(--bdr-soft);
  border-radius:10px;margin-bottom:6px;font-size:12.5px;
  transition:all .2s;
}
.cat-mgr-row:hover{border-color:var(--bdr2);background:rgba(139,92,246,.08);}
.cat-mgr-row .cmr-name{flex:1;font-weight:700;display:flex;align-items:center;gap:8px;}
.cat-mgr-row .cmr-count{font-size:10px;color:var(--t3);font-weight:600;padding:3px 9px;background:rgba(255,255,255,.04);border-radius:99px;letter-spacing:.02em;}
.cat-collapse-btn{
  background:rgba(255,255,255,.02);border:1px solid var(--bdr-soft);
  color:var(--t3);cursor:pointer;font-size:11px;
  width:26px;height:26px;border-radius:8px;
  display:grid;place-items:center;
  transition:all .2s;
}
.cat-collapse-btn:hover{color:var(--acc-lt);border-color:var(--bdr2);background:rgba(139,92,246,.08);}
.cat-eps-sub{display:none;margin-left:12px;margin-top:6px;padding-left:12px;border-left:2px solid var(--bdr2);}
.cat-eps-sub.open{display:block;}
.ep-mgr-row{
  display:flex;align-items:center;gap:9px;
  padding:8px 12px;
  background:rgba(255,255,255,.02);
  border:1px solid var(--bdr-soft);
  border-radius:9px;margin-bottom:5px;font-size:11.5px;
  transition:all .2s;
}
.ep-mgr-row:hover{border-color:var(--bdr2);}
.ep-mgr-row .method-tag{
  font-family:'JetBrains Mono',monospace;font-size:8.5px;font-weight:700;
  padding:3px 7px;border-radius:5px;
  background:linear-gradient(135deg,rgba(34,211,238,.15),rgba(34,211,238,.06));
  color:var(--acc2-lt);flex-shrink:0;letter-spacing:.02em;
  border:1px solid rgba(34,211,238,.2);
}
.ep-mgr-row .ep-mgr-path{
  flex:1;font-family:'JetBrains Mono',monospace;font-size:10.5px;
  color:var(--t1);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:0;
}
.ep-mgr-row .ep-mgr-name{font-size:10px;color:var(--t3);width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

/* Notifs */
.notif-list{display:flex;flex-direction:column;gap:10px;}
.notif-card{
  background:var(--bg-glass);
  backdrop-filter:blur(20px);
  -webkit-backdrop-filter:blur(20px);
  border:1px solid var(--bdr-soft);
  border-radius:var(--r12);
  overflow:hidden;transition:all .25s var(--ease);
}
.notif-card:hover{border-color:var(--bdr2);}
.notif-card.disabled{opacity:.5;}
.notif-card-head{display:flex;align-items:center;gap:12px;padding:14px 16px;cursor:pointer;}
.notif-card-icon{
  width:38px;height:38px;border-radius:11px;
  background:linear-gradient(135deg,var(--warn),var(--warn-lt));
  display:grid;place-items:center;font-size:15px;color:#fff;flex-shrink:0;
  box-shadow:0 6px 16px rgba(245,158,11,.35), inset 0 1px 0 rgba(255,255,255,.2);
}
.notif-card-info{flex:1;min-width:0;}
.notif-card-title{font-size:13.5px;font-weight:700;margin-bottom:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:-.01em;}
.notif-card-meta{font-size:10px;color:var(--t3);display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.notif-card-body{
  display:none;padding:0 16px 14px;font-size:12.5px;
  color:var(--t2);line-height:1.7;border-top:1px solid var(--bdr-soft);
}
.notif-card-body.open{display:block;padding-top:14px;}
.notif-empty{text-align:center;padding:50px 20px;color:var(--t3);font-size:13px;}
.notif-empty i{font-size:36px;margin-bottom:14px;display:block;opacity:.3;}

/* Footer */
.footer{
  margin-left:240px;padding:16px 36px;
  border-top:1px solid var(--bdr-soft);
  background:rgba(10,12,24,.4);
  backdrop-filter:blur(16px);
  -webkit-backdrop-filter:blur(16px);
  font-size:10.5px;color:var(--t3);text-align:center;
  letter-spacing:.02em;
}
.footer a{color:var(--acc-lt);text-decoration:none;transition:color .2s;}
.footer a:hover{color:var(--acc2-lt);text-decoration:underline;}

/* Toast */
#toast{
  position:fixed;bottom:20px;right:20px;z-index:9998;
  display:flex;align-items:center;gap:9px;
  padding:12px 18px;
  background:linear-gradient(135deg,rgba(20,24,42,.95),rgba(30,36,60,.92));
  border:1px solid var(--bdr2);
  border-radius:12px;font-size:12px;font-weight:700;
  box-shadow:0 20px 60px rgba(0,0,0,.6), 0 0 40px rgba(139,92,246,.3);
  transform:translateY(120px);opacity:0;pointer-events:none;
  transition:all .4s var(--ease-bounce);
  backdrop-filter:blur(20px);
  -webkit-backdrop-filter:blur(20px);
  max-width:calc(100vw - 40px);
}
#toast.show{transform:none;opacity:1;}
#toast i{color:var(--ok-lt);filter:drop-shadow(0 0 8px var(--ok-lt));}

/* Command palette */
.cmd-overlay{
  position:fixed;inset:0;z-index:1200;
  background:rgba(5,6,14,.75);
  backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);
  display:none;align-items:flex-start;justify-content:center;padding-top:12vh;
}
.cmd-overlay.open{display:flex;}
.cmd-panel{
  background:linear-gradient(180deg,rgba(20,24,42,.98),rgba(10,12,24,.98));
  border:1px solid var(--bdr2);
  border-radius:var(--r16);
  width:min(620px,92vw);max-height:66vh;overflow:hidden;
  display:flex;flex-direction:column;
  box-shadow:0 40px 100px rgba(0,0,0,.7), 0 0 80px rgba(139,92,246,.2);
  animation:modalIn .25s var(--ease-bounce);
}
.cmd-input-wrap{
  display:flex;align-items:center;gap:12px;
  padding:16px 20px;border-bottom:1px solid var(--bdr-soft);
  background:linear-gradient(135deg,rgba(139,92,246,.06),transparent);
}
.cmd-input-wrap i{color:var(--acc-lt);font-size:15px;filter:drop-shadow(0 0 6px rgba(139,92,246,.6));}
.cmd-input{
  flex:1;background:none;border:none;outline:none;
  color:var(--t1);font-family:inherit;font-size:15px;font-weight:500;
  letter-spacing:-.01em;
}
.cmd-input::placeholder{color:var(--t3);}
.cmd-kbd{
  font-family:'JetBrains Mono',monospace;font-size:9.5px;
  color:var(--t3);padding:4px 8px;
  background:rgba(255,255,255,.04);
  border:1px solid var(--bdr-soft);
  border-radius:6px;letter-spacing:.05em;
}
.cmd-results{overflow-y:auto;max-height:calc(66vh - 64px);padding:8px;}
.cmd-results::-webkit-scrollbar{width:6px;}
.cmd-results::-webkit-scrollbar-thumb{background:rgba(139,92,246,.3);border-radius:6px;}
.cmd-group-label{
  font-size:9.5px;font-weight:800;text-transform:uppercase;
  letter-spacing:.18em;color:var(--t3);padding:12px 12px 6px;
}
.cmd-item{
  display:flex;align-items:center;gap:12px;
  padding:11px 13px;border-radius:10px;cursor:pointer;
  transition:all .15s var(--ease);color:var(--t2);
  position:relative;
}
.cmd-item:hover,.cmd-item.selected{
  background:linear-gradient(90deg,rgba(139,92,246,.15),rgba(34,211,238,.05));
  color:var(--t1);
}
.cmd-item.selected::before{
  content:'';position:absolute;left:0;top:50%;transform:translateY(-50%);
  width:3px;height:60%;border-radius:0 3px 3px 0;
  background:linear-gradient(180deg,var(--acc),var(--acc2));
}
.cmd-item-ico{
  width:32px;height:32px;border-radius:9px;
  display:grid;place-items:center;font-size:12px;flex-shrink:0;
  border:1px solid var(--bdr-soft);
}
.cmd-item-info{flex:1;min-width:0;}
.cmd-item-title{font-size:12.5px;font-weight:700;margin-bottom:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:-.01em;}
.cmd-item-sub{font-size:10.5px;color:var(--t3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:'JetBrains Mono',monospace;letter-spacing:0;}
.cmd-empty{text-align:center;padding:40px 20px;color:var(--t3);font-size:13px;}

/* History */
.hist-overlay{
  position:fixed;inset:0;z-index:1150;
  background:rgba(5,6,14,.75);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
  display:none;align-items:center;justify-content:center;padding:20px;
}
.hist-overlay.open{display:flex;}
.hist-panel{
  background:linear-gradient(180deg,var(--bg1),rgba(10,12,24,.98));
  border:1px solid var(--bdr2);
  border-radius:var(--r20);
  width:min(740px,96vw);max-height:84vh;
  display:flex;flex-direction:column;
  box-shadow:0 40px 100px rgba(0,0,0,.7), 0 0 80px rgba(139,92,246,.15);
  overflow:hidden;
  animation:modalIn .3s var(--ease-bounce);
}
.hist-head{
  display:flex;align-items:center;justify-content:space-between;
  padding:18px 22px;border-bottom:1px solid var(--bdr-soft);
  gap:12px;flex-wrap:wrap;
  background:linear-gradient(135deg,rgba(139,92,246,.06),transparent);
}
.hist-head-left{display:flex;align-items:center;gap:12px;}
.hist-title{font-size:15px;font-weight:800;display:flex;align-items:center;gap:9px;letter-spacing:-.01em;}
.hist-title i{color:var(--acc-lt);filter:drop-shadow(0 0 8px rgba(139,92,246,.6));}
.hist-actions{display:flex;gap:7px;flex-wrap:wrap;}
.hist-body{overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;}
.hist-body::-webkit-scrollbar{width:6px;}
.hist-body::-webkit-scrollbar-thumb{background:rgba(139,92,246,.3);border-radius:6px;}
.hist-row{
  display:flex;align-items:center;gap:12px;
  padding:12px 14px;
  background:rgba(255,255,255,.02);
  border:1px solid var(--bdr-soft);
  border-radius:11px;transition:all .25s var(--ease);cursor:pointer;
}
.hist-row:hover{
  border-color:var(--bdr2);
  background:rgba(139,92,246,.06);
  transform:translateX(3px);
}
.hist-dot{
  width:9px;height:9px;border-radius:50%;
  background:var(--ok-lt);flex-shrink:0;
  box-shadow:0 0 10px var(--ok-lt);
}
.hist-dot.err{background:var(--acc3-lt);box-shadow:0 0 10px var(--acc3-lt);}
.hist-info{flex:1;min-width:0;}
.hist-url{font-family:'JetBrains Mono',monospace;font-size:11.5px;color:var(--t1);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;letter-spacing:-.005em;}
.hist-meta{font-size:10px;color:var(--t3);margin-top:4px;font-family:'JetBrains Mono',monospace;display:flex;gap:10px;flex-wrap:wrap;letter-spacing:0;}
.hist-meta span{display:inline-flex;align-items:center;gap:4px;}
.hist-status{
  font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:700;
  padding:4px 10px;border-radius:7px;
  background:rgba(52,211,153,.12);color:var(--ok-lt);
  flex-shrink:0;border:1px solid rgba(52,211,153,.25);letter-spacing:.02em;
}
.hist-status.err{background:rgba(244,63,94,.12);color:var(--acc3-lt);border-color:rgba(244,63,94,.25);}
.hist-empty{text-align:center;padding:50px 20px;color:var(--t3);font-size:13px;}
.hist-empty i{font-size:36px;opacity:.3;display:block;margin-bottom:14px;}

/* Keyboard shortcuts */
.kbd-list{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:6px 0;}
.kbd-row{
  display:flex;align-items:center;justify-content:space-between;
  padding:10px 13px;
  background:rgba(139,92,246,.05);
  border:1px solid var(--bdr-soft);
  border-radius:10px;font-size:11.5px;
  transition:all .2s;
}
.kbd-row:hover{border-color:var(--bdr2);background:rgba(139,92,246,.08);}
.kbd-keys{display:flex;gap:5px;}
.kbd-key{
  font-family:'JetBrains Mono',monospace;font-size:9.5px;
  color:var(--t1);padding:3px 8px;
  background:rgba(255,255,255,.05);
  border:1px solid var(--bdr2);
  border-radius:6px;font-weight:600;letter-spacing:.02em;
  box-shadow:0 2px 0 rgba(0,0,0,.3);
}

/* Fix audio in resp-content */
.resp-content audio{display:block;width:100%;margin-top:10px;border-radius:10px;}

/* Responsive */
@media(max-width:1024px){
  .sidebar{transform:translateX(-100%);}
  .sidebar.open{transform:none;box-shadow:24px 0 60px rgba(0,0,0,.5);}
  .main,.footer{margin-left:0;}
}
@media(max-width:768px){
  .content{padding:20px 16px 24px;}
  .hero-title{font-size:28px;}
  .hero-sub{font-size:12.5px;}
  .meta-grid{grid-template-columns:repeat(2,1fr);}
  .footer{margin-left:0;}
  .admin-info-grid{grid-template-columns:1fr;}
  .resp-tabs{overflow-x:auto;}
  .kbd-list{grid-template-columns:1fr;}
  .logo-text{font-size:15px;}
  .sec-name{font-size:18px;}
}
@media(max-width:520px){
  .header{padding:0 14px;height:58px;}
  .layout{margin-top:58px;}
  .sidebar{top:58px;}
  .content{padding:16px 12px 20px;}
  .icon-btn{width:32px;height:32px;font-size:12px;}
  .stats-row,.meta-grid{grid-template-columns:1fr 1fr;gap:10px;}
  .stat-card{padding:12px 14px;}
  .hero-img{max-width:100%;}
}
`;
  document.head.appendChild(s);
  const lk=document.createElement('link');lk.rel='stylesheet';
  lk.href='https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap';
  document.head.appendChild(lk);
  const fa=document.createElement('link');fa.rel='stylesheet';
  fa.href='https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css';
  document.head.appendChild(fa);
}

/* SHELL (mismo, con iconos actualizados) */
function injectShell(){
  document.body.innerHTML=`
<div id="loader"><div class="loader-logo" id="loader-mark">⚡</div>
  <div class="loader-bar-wrap"><div class="loader-bar" id="loader-bar"></div></div>
  <div class="loader-txt" id="loader-txt">Conectando…</div></div>
<div class="glow-blob a"></div><div class="glow-blob b"></div><div class="glow-blob c"></div>
<header class="header">
  <a class="logo" href="#" onclick="goHome();return false;">
    <div class="logo-mark" id="logo-mark">N</div>
    <span class="logo-text" id="logo-name">Nexus</span>
  </a>
  <div class="hdr-right">
    <div class="pill pill-ok"><div class="pill-dot"></div><span id="status-text">Online</span></div>
    <button class="icon-btn" onclick="openCmdPalette()" title="Buscar (Ctrl+K)"><i class="fas fa-magnifying-glass"></i></button>
    <button class="icon-btn" onclick="openHistory()" title="Historial (Ctrl+H)"><i class="fas fa-clock-rotate-left"></i></button>
    <button class="icon-btn" onclick="toggleFavFilter()" id="fav-btn" title="Favoritos"><i class="fas fa-star"></i><span class="notif-badge fav-badge" id="fav-badge">0</span></button>
    <button class="icon-btn" onclick="toggleTheme()" title="Tema"><i class="fas fa-circle-half-stroke"></i></button>
    <button class="icon-btn" onclick="goNotifs()" title="Notificaciones"><i class="fas fa-bell"></i><span class="notif-badge" id="notif-badge">0</span></button>
    <button class="icon-btn admin-btn" id="admin-btn" onclick="openAdmin()" title="Admin"><i class="fas fa-lock"></i></button>
    <button class="icon-btn" onclick="toggleSidebar()" title="Menú"><i class="fas fa-bars"></i></button>
  </div>
</header>
<div class="layout">
  <aside class="sidebar" id="sidebar">
    <div>
      <div class="sb-label">Navegación</div>
      <button class="sb-item" id="nav-home" onclick="goHome()"><i class="fas fa-house"></i> Home</button>
      <button class="sb-item" id="nav-favs" onclick="showFavorites()"><i class="fas fa-star"></i> Favoritos<span class="sb-badge" id="sb-fav-count">0</span></button>
      <button class="sb-item" id="nav-notifs" onclick="goNotifs()"><i class="fas fa-bell"></i> Notificaciones</button>
      <button class="sb-item" onclick="selectAll()"><i class="fas fa-layer-group"></i> All Endpoints<span class="sb-badge" id="sb-all-count">0</span></button>
      <a class="sb-item" href="/status" target="_blank"><i class="fas fa-circle-check"></i> Status</a>
      <a class="sb-item" href="/perfil" target="_blank"><i class="fas fa-user-circle"></i> Perfil</a>
      <div class="sb-divider"></div>
    </div>
    <div id="sb-cats"></div>
    <div id="sb-links"></div>
  </aside>
  <main class="main">
    <div class="content" id="content"></div>
    <footer class="footer" id="footer">
      © 2026 Nexus API · <a href="/status">Status</a> · <a href="/perfil">Perfil</a> · <a href="#">Docs</a>
    </footer>
  </main>
</div>
<div id="toast"><i class="fas fa-check"></i><span id="toast-msg">OK</span></div>

<div class="admin-overlay" id="admin-overlay">
  <div class="admin-panel">
    <div class="admin-header">
      <div class="admin-title"><i class="fas fa-shield-halved"></i> Panel Admin</div>
      <button class="admin-close" onclick="closeAdmin()"><i class="fas fa-xmark"></i></button>
    </div>
    <div class="admin-body" id="admin-body"></div>
  </div>
</div>

<div class="cmd-overlay" id="cmd-overlay">
  <div class="cmd-panel">
    <div class="cmd-input-wrap">
      <i class="fas fa-magnifying-glass"></i>
      <input class="cmd-input" id="cmd-input" placeholder="Buscar endpoints, categorías, acciones…" oninput="filterCmd()" onkeydown="cmdKey(event)">
      <span class="cmd-kbd">ESC</span>
    </div>
    <div class="cmd-results" id="cmd-results"></div>
  </div>
</div>

<div class="hist-overlay" id="hist-overlay">
  <div class="hist-panel">
    <div class="hist-head">
      <div class="hist-head-left">
        <div class="hist-title"><i class="fas fa-clock-rotate-left"></i> Historial de ejecuciones</div>
        <span class="hist-status" id="hist-count">0</span>
      </div>
      <div class="hist-actions">
        <button class="btn-sm" onclick="exportHistory()"><i class="fas fa-download"></i> Exportar</button>
        <button class="btn-sm" onclick="clearHistory()"><i class="fas fa-trash"></i> Limpiar</button>
        <button class="btn-sm" onclick="closeHistory()"><i class="fas fa-xmark"></i></button>
      </div>
    </div>
    <div class="hist-body" id="hist-body"></div>
  </div>
</div>
`;
}

/* 
   LOADER
 */
function loaderProgress(pct,txt){
  const b=$('loader-bar');if(b)b.style.width=pct+'%';
  const t=$('loader-txt');if(t&&txt)t.textContent=txt;
}
function loaderDone(){
  const l=$('loader');if(!l)return;
  loaderProgress(100,'Listo ✓');
  setTimeout(()=>{l.classList.add('out');setTimeout(()=>l.remove(),500);},300);
}

/* 
   UTILS
 */
function calcStats(){
  if(!DATA)return{cats:0,eps:0,active:0};
  let eps=0,active=0;
  DATA.categories.forEach(c=>{eps+=c.items.length;active+=c.items.filter(e=>e.status!==false).length;});
  return{cats:DATA.categories.length,eps,active};
}
function startUptime(){
  if(uptimeTimer)clearInterval(uptimeTimer);
  uptimeTimer=setInterval(tickUptime,1000);tickUptime();
}
function tickUptime(){
  const el=$('uptime-val');if(!el)return;
  const s=Math.floor((Date.now()-(apiStartTime||Date.now()))/1000);
  const d=Math.floor(s/86400),h=Math.floor((s%86400)/3600),m=Math.floor((s%3600)/60);
  el.textContent=`${d}d ${pad(h)}h ${pad(m)}m ${pad(s%60)}s`;
}
async function measureLatency(){
  const el=$('latency-val');if(!el)return;
  try{
    const t0=performance.now();
    const r=await fetch('/src/settings.json',{cache:'no-store'});
    const ms=Math.round(performance.now()-t0);
    if(!r.ok)throw 0;
    el.textContent=ms+' ms';
    el.style.color=ms<120?'var(--ok)':ms<350?'var(--warn)':'var(--acc3)';
  }catch{el.textContent='error';el.style.color='var(--acc3)';}
}
function updateNotifBadge(){
  const b=$('notif-badge');if(!b)return;
  const n=NOTIFS.filter(x=>x.enabled!==false).length;
  b.textContent=n;b.classList.toggle('show',n>0);
}
function updateFavBadge(){
  const b=$('fav-badge');if(!b)return;
  const n=FAVORITES.size;
  b.textContent=n;b.classList.toggle('show',n>0);
  const sb=$('sb-fav-count');if(sb)sb.textContent=n;
}
function saveFavs(){localStorage.setItem('favs',JSON.stringify([...FAVORITES]));updateFavBadge();}
function saveHistory(){
  // Mantener solo 100 últimas
  HISTORY=HISTORY.slice(-100);
  localStorage.setItem('history',JSON.stringify(HISTORY));
}
function hl(json){
  json=json.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return json.replace(
    /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    m=>{
      if(/^"/.test(m))return`<span class="${/:$/.test(m)?'jk':'js'}">${m}</span>`;
      if(/true|false/.test(m))return`<span class="jb">${m}</span>`;
      if(/null/.test(m))return`<span class="jnull">${m}</span>`;
      return`<span class="jn">${m}</span>`;
    }
  );
}
function isUrl(s){return typeof s==='string'&&/^https?:\/\/\S+$/i.test(s);}
function isImgUrl(s){return isUrl(s)&&/\.(png|jpe?g|gif|webp|svg|bmp|avif)(\?.*)?$/i.test(s);}
function isVidUrl(s){return isUrl(s)&&/\.(mp4|webm|ogg|mov|mkv)(\?.*)?$/i.test(s);}
function isAudUrl(s){return isUrl(s)&&/\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i.test(s);}

/* 
   KEYBOARD
 */
function initKeyboard(){
  document.addEventListener('keydown', e => {
    // Ctrl+K → palette
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k'){
      e.preventDefault(); openCmdPalette(); return;
    }
    // Ctrl+H → history
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='h'){
      e.preventDefault(); openHistory(); return;
    }
    // Ctrl+Shift+F → favoritos
    if((e.ctrlKey||e.metaKey) && e.shiftKey && e.key.toLowerCase()==='f'){
      e.preventDefault(); toggleFavFilter(); return;
    }
    // Esc → cerrar todo
    if(e.key==='Escape'){
      closeCmdPalette();
      closeHistory();
      closeAdmin();
    }
    // / → palette si no está en input
    if(e.key==='/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){
      e.preventDefault(); openCmdPalette();
    }
  });
}

/* 
   FAVORITES
 */
window.toggleFavorite=function(ci,ei,isAll){
  const key=(isAll?'a':'')+ci+'-'+ei;
  if(FAVORITES.has(key)){FAVORITES.delete(key);toast('☆ Removido de favoritos');}
  else{FAVORITES.add(key);toast('⭐ Añadido a favoritos');}
  saveFavs();
  const btn=$('fav-'+key);if(btn)btn.classList.toggle('on',FAVORITES.has(key));
  const ep=$('ep-'+key);if(ep)ep.classList.toggle('favorite',FAVORITES.has(key));
};
window.toggleFavFilter=function(){
  FILTER_FAV=!FILTER_FAV;
  $('fav-btn')?.classList.toggle('fav-active',FILTER_FAV);
  document.querySelectorAll('.ep').forEach(ep=>{
    if(FILTER_FAV){
      const key=ep.id.replace('ep-','');
      ep.classList.toggle('hidden',!FAVORITES.has(key));
    }else{
      ep.classList.remove('hidden');
    }
  });
  toast(FILTER_FAV?'⭐ Mostrando favoritos':'Mostrando todos');
};
window.showFavorites=function(){
  hideAll();
  const v=$('all-view');if(v)v.style.display='';
  if(!FILTER_FAV)toggleFavFilter();
  $('nav-favs')?.classList.add('active');
  window.scrollTo({top:0,behavior:'smooth'});
};

/* 
   HISTORY
 */
window.openHistory=function(){
  $('hist-overlay')?.classList.add('open');
  renderHistoryList();
};
window.closeHistory=function(){$('hist-overlay')?.classList.remove('open');};
document.addEventListener('click',e=>{if(e.target===$('hist-overlay'))closeHistory();});

function renderHistoryList(){
  const el=$('hist-body');if(!el)return;
  const cnt=$('hist-count');if(cnt)cnt.textContent=HISTORY.length;
  if(!HISTORY.length){
    el.innerHTML='<div class="hist-empty"><i class="fas fa-clock-rotate-left"></i>Sin historial todavía.<br><span style="font-size:10px;opacity:.6">Ejecuta algún endpoint para empezar.</span></div>';
    return;
  }
  const reversed=HISTORY.slice().reverse();
  el.innerHTML=reversed.map(h=>`
    <div class="hist-row" onclick="rerunHistory(${h.id})">
      <div class="hist-dot ${h.err?'err':''}"></div>
      <div class="hist-info">
        <div class="hist-url">${esc(h.url)}</div>
        <div class="hist-meta">
          <span><i class="fas fa-code"></i> ${esc(h.method||'GET')}</span>
          <span><i class="fas fa-bolt"></i> ${h.ms}ms</span>
          <span><i class="fas fa-clock"></i> ${esc(h.time)}</span>
        </div>
      </div>
      <div class="hist-status ${h.err?'err':''}">${h.status}</div>
    </div>
  `).join('');
}
window.rerunHistory=function(id){
  const h=HISTORY.find(x=>x.id===id);if(!h)return;
  closeHistory();
  // Buscar el endpoint correspondiente
  const url=new URL(h.url);
  const path=url.pathname + url.search;
  let found=false;
  DATA.categories.forEach((cat,ci)=>{
    cat.items.forEach((ep,ei)=>{
      if(ep.path===url.pathname){
        selectCategory(ci);
        setTimeout(()=>{
          toggleEp(ci+'-'+ei);
          const form=$('form-'+ci+'-'+ei);
          if(form)form.dispatchEvent(new Event('submit',{cancelable:true}));
        },150);
        found=true;
      }
    });
  });
  if(!found)toast('⚠ Endpoint no encontrado');
};
window.clearHistory=function(){
  if(!confirm('¿Borrar todo el historial?'))return;
  HISTORY=[];saveHistory();renderHistoryList();toast('🗑 Historial limpiado');
};
window.exportHistory=function(){
  const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([JSON.stringify(HISTORY,null,2)],{type:'application/json'})),download:'history-'+Date.now()+'.json'});
  a.click();toast('📥 Historial exportado');
};

/* 
   COMMAND PALETTE
 */
let CMD_SEL=0,CMD_ITEMS=[];
window.openCmdPalette=function(){
  $('cmd-overlay')?.classList.add('open');
  const inp=$('cmd-input');if(inp){inp.value='';inp.focus();}
  CMD_SEL=0;filterCmd();
};
window.closeCmdPalette=function(){$('cmd-overlay')?.classList.remove('open');};
document.addEventListener('click',e=>{if(e.target===$('cmd-overlay'))closeCmdPalette();});

function buildCmdItems(q){
  const items=[];
  if(!DATA)return items;
  const ql=q.toLowerCase();

  // Acciones
  const actions=[
    {icon:'fa-house',color:'#6366f1',title:'Ir a Home',sub:'goHome()',action:()=>goHome()},
    {icon:'fa-star',color:'#f59e0b',title:'Mostrar favoritos',sub:'showFavorites()',action:()=>showFavorites()},
    {icon:'fa-bell',color:'#f59e0b',title:'Ir a Notificaciones',sub:'goNotifs()',action:()=>goNotifs()},
    {icon:'fa-clock-rotate-left',color:'#06b6d4',title:'Ver historial',sub:'openHistory()',action:()=>openHistory()},
    {icon:'fa-moon',color:'#a855f7',title:'Cambiar tema',sub:'toggleTheme()',action:()=>toggleTheme()},
  ];
  actions.forEach(a=>{
    if(!ql||a.title.toLowerCase().includes(ql)||a.sub.toLowerCase().includes(ql))
      items.push({type:'action',...a});
  });

  // Categorías
  DATA.categories.forEach((cat,ci)=>{
    if(!ql||cat.name.toLowerCase().includes(ql))
      items.push({
        type:'cat',icon:catIcon(cat.name),color:catColor(cat.name),
        title:cat.name,sub:`${cat.items.length} endpoints`,
        action:()=>selectCategory(ci)
      });
  });

  // Endpoints
  DATA.categories.forEach((cat,ci)=>{
    cat.items.forEach((ep,ei)=>{
      const path=ep.path.toLowerCase(),name=(ep.name||'').toLowerCase();
      if(!ql||path.includes(ql)||name.includes(ql)){
        items.push({
          type:'ep',icon:'fa-code',color:catColor(cat.name),
          method:(ep.method||'GET').toUpperCase(),
          title:ep.path,sub:ep.name||cat.name,
          action:()=>{
            selectCategory(ci);
            setTimeout(()=>{
              const epEl=$('ep-'+ci+'-'+ei);
              if(epEl&&!epEl.querySelector('.ep-body.open'))toggleEp(ci+'-'+ei);
              setTimeout(()=>{
                const body=$('body-'+ci+'-'+ei);
                body?.scrollIntoView({behavior:'smooth',block:'center'});
                const form=$('form-'+ci+'-'+ei);
                if(form)form.dispatchEvent(new Event('submit',{cancelable:true}));
              },200);
            },100);
          }
        });
      }
    });
  });

  return items.slice(0,60);
}
window.filterCmd=function(){
  const q=$('cmd-input')?.value||'';
  CMD_ITEMS=buildCmdItems(q);
  CMD_SEL=0;
  renderCmdResults();
};
function renderCmdResults(){
  const el=$('cmd-results');if(!el)return;
  if(!CMD_ITEMS.length){
    el.innerHTML='<div class="cmd-empty">Sin resultados<br><span style="font-size:10px;opacity:.6">Prueba con otro término</span></div>';
    return;
  }
  // Agrupar
  const groups={action:'Acciones',cat:'Categorías',ep:'Endpoints'};
  const byGroup={};
  CMD_ITEMS.forEach((it,i)=>{
    if(!byGroup[it.type])byGroup[it.type]=[];
    byGroup[it.type].push({...it,idx:i});
  });

  let html='';
  Object.keys(groups).forEach(g=>{
    if(!byGroup[g])return;
    html+=`<div class="cmd-group-label">${groups[g]}</div>`;
    byGroup[g].forEach(it=>{
      const sel=it.idx===CMD_SEL?'selected':'';
      const ico=it.type==='ep'
        ? `<span style="font-family:'JetBrains Mono',monospace;font-size:8px;font-weight:700">${it.method}</span>`
        : `<i class="fas ${it.icon}" style="font-size:12px"></i>`;
      html+=`<div class="cmd-item ${sel}" data-idx="${it.idx}" onclick="execCmd(${it.idx})" onmouseenter="hoverCmd(${it.idx})">
        <div class="cmd-item-ico" style="background:${it.color}20;color:${it.color}">${ico}</div>
        <div class="cmd-item-info">
          <div class="cmd-item-title">${esc(it.title)}</div>
          <div class="cmd-item-sub">${esc(it.sub||'')}</div>
        </div>
      </div>`;
    });
  });
  el.innerHTML=html;
}
window.hoverCmd=function(idx){CMD_SEL=idx;renderCmdResults();};
window.execCmd=function(idx){
  const it=CMD_ITEMS[idx];if(!it)return;
  closeCmdPalette();
  setTimeout(()=>it.action(),80);
};
window.cmdKey=function(e){
  if(e.key==='ArrowDown'){e.preventDefault();CMD_SEL=Math.min(CMD_SEL+1,CMD_ITEMS.length-1);renderCmdResults();}
  else if(e.key==='ArrowUp'){e.preventDefault();CMD_SEL=Math.max(CMD_SEL-1,0);renderCmdResults();}
  else if(e.key==='Enter'){e.preventDefault();execCmd(CMD_SEL);}
};

/* 
   SPA
 */
function hideAll(){
  ['home-view','cats-view','all-view','notif-view'].forEach(id=>{
    const el=$(id);if(el)el.style.display='none';
  });
  document.querySelectorAll('.cat-section').forEach(s=>s.classList.remove('active'));
  document.querySelectorAll('#sidebar .sb-item').forEach(el=>el.classList.remove('active'));
}
window.goHome=function(){hideAll();const v=$('home-view');if(v)v.style.display='';$('nav-home')?.classList.add('active');window.scrollTo({top:0,behavior:'smooth'});};
window.selectCategory=function(idx){
  hideAll();const cv=$('cats-view');if(cv)cv.style.display='';
  const sec=$('cat-'+idx);
  if(sec){sec.classList.add('active');setTimeout(()=>sec.scrollIntoView({behavior:'smooth',block:'start'}),80);}
  const sbItems=document.querySelectorAll('#sb-cats .sb-item');
  if(sbItems[idx])sbItems[idx].classList.add('active');
};
window.selectAll=function(){hideAll();const v=$('all-view');if(v)v.style.display='';window.scrollTo({top:0,behavior:'smooth'});};
window.goNotifs=function(){hideAll();const v=$('notif-view');if(v)v.style.display='';$('nav-notifs')?.classList.add('active');window.scrollTo({top:0,behavior:'smooth'});};
window.toggleTheme=function(){
  const h=document.documentElement,n=h.getAttribute('data-theme')==='dark'?'light':'dark';
  h.setAttribute('data-theme',n);localStorage.setItem('theme',n);toast(n==='dark'?'🌙 Dark':'☀️ Light');
};
window.toggleSidebar=function(){$('sidebar')?.classList.toggle('open');};
window.toast=function(msg){
  const el=$('toast');if(!el)return;
  $('toast-msg').textContent=msg;el.classList.add('show');
  clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('show'),2800);
};

/* 
   ADMIN
 */
window.openAdmin=function(){$('admin-overlay')?.classList.add('open');ADMIN_OPEN?renderAdminContent():renderAdminLogin();};
window.closeAdmin=function(){$('admin-overlay')?.classList.remove('open');};
document.addEventListener('click',e=>{if(e.target===$('admin-overlay'))closeAdmin();});

function renderAdminLogin(){
  const b=$('admin-body');if(!b)return;
  b.innerHTML=`<div class="admin-login">
    <div class="admin-login-icon"><i class="fas fa-lock"></i></div>
    <h3>Acceso Admin</h3><p>Ingresa la contraseña para continuar</p>
    <input class="f-input" id="admin-pw" type="password" placeholder="Contraseña…" onkeydown="if(event.key==='Enter')tryAdminLogin()">
    <div class="admin-login-err" id="admin-login-err">Contraseña incorrecta</div>
    <button class="btn-admin-login" onclick="tryAdminLogin()"><i class="fas fa-unlock"></i> Ingresar</button>
  </div>`;
  setTimeout(()=>$('admin-pw')?.focus(),80);
}
window.tryAdminLogin=function(){
  const pw=$('admin-pw')?.value||'',real=SETTINGS?.apiSettings?.count||'admin';
  const errEl=$('admin-login-err');
  if(pw===real){
    ADMIN_OPEN=true;$('admin-btn')?.classList.add('unlocked');
    $('admin-btn').querySelector('i').className='fas fa-unlock';
    renderAdminContent();toast('✓ Admin desbloqueado');
  }else{
    errEl?.classList.add('show');setTimeout(()=>errEl?.classList.remove('show'),2500);
    const inp=$('admin-pw');if(inp){inp.style.borderColor='var(--acc3)';setTimeout(()=>inp.style.borderColor='',1500);}
  }
};

function renderAdminContent(){
  const b=$('admin-body');if(!b||!DATA||!SETTINGS)return;
  const {cats,eps,active}=calcStats();
  const errors=REQ_LOG.filter(r=>r.err).length;
  const avgMs=REQ_LOG.length?Math.round(REQ_LOG.reduce((a,r)=>a+r.ms,0)/REQ_LOG.length):0;
  const dbTotal=DB?.total_requests??'—';
  const dbUsers=DB?Object.keys(DB.users||{}).length:'—';

  b.innerHTML=`
<div class="admin-tabs">
  <button class="admin-tab active" onclick="adminTab('overview',this)"><i class="fas fa-chart-bar"></i> Overview</button>
  <button class="admin-tab" onclick="adminTab('endpoints',this)"><i class="fas fa-code"></i> Endpoints</button>
  <button class="admin-tab" onclick="adminTab('requests',this)"><i class="fas fa-list"></i> Requests</button>
  <button class="admin-tab" onclick="adminTab('database',this)"><i class="fas fa-database"></i> Database</button>
  <button class="admin-tab" onclick="adminTab('notifs',this)"><i class="fas fa-bell"></i> Notifs</button>
  <button class="admin-tab" onclick="adminTab('shortcuts',this)"><i class="fas fa-keyboard"></i> Atajos</button>
  <button class="admin-tab" onclick="adminTab('raw',this)"><i class="fas fa-gear"></i> Raw</button>
</div>

<div class="admin-section active" id="atab-overview">
  <div class="admin-sec-title">Estadísticas</div>
  <div class="admin-info-grid">
    <div class="admin-info-card"><div class="admin-info-key">Endpoints</div><div class="admin-info-val">${eps}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Activos</div><div class="admin-info-val ok">${active}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Categorías</div><div class="admin-info-val">${cats}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Favoritos</div><div class="admin-info-val warn">${FAVORITES.size}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Requests sesión</div><div class="admin-info-val">${REQ_LOG.length}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Historial</div><div class="admin-info-val">${HISTORY.length}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Errores sesión</div><div class="admin-info-val ${errors?'warn':'ok'}">${errors}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Avg ms sesión</div><div class="admin-info-val">${avgMs} ms</div></div>
    <div class="admin-info-card"><div class="admin-info-key">DB total requests</div><div class="admin-info-val ok">${fmtN(dbTotal)}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">DB usuarios únicos</div><div class="admin-info-val">${dbUsers}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Versión</div><div class="admin-info-val">${esc(String(SETTINGS.version||'—'))}</div></div>
    <div class="admin-info-card"><div class="admin-info-key">Rate limit</div><div class="admin-info-val warn">${esc(String(SETTINGS.apiSettings?.limit||'—'))}</div></div>
  </div>
  <div class="admin-sec-title" style="margin-top:8px">Acciones rápidas</div>
  <div style="display:flex;gap:6px;flex-wrap:wrap">
    <button class="btn-sm" onclick="exportFavs()"><i class="fas fa-star"></i> Exportar favoritos</button>
    <button class="btn-sm" onclick="exportHistory()"><i class="fas fa-clock-rotate-left"></i> Exportar historial</button>
    <button class="btn-sm" onclick="exportReqLog()"><i class="fas fa-file-export"></i> Exportar sesión</button>
  </div>
</div>

<div class="admin-section" id="atab-endpoints">
  <div style="display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap;">
    <div class="admin-sec-title" style="margin:0">Gestión de Endpoints</div>
    <button class="btn-sm" onclick="adminExportJson()"><i class="fas fa-download"></i> Exportar JSON</button>
  </div>
  <div class="search-bar" style="margin-bottom:8px">
    <i class="fas fa-magnifying-glass"></i>
    <input type="text" id="ep-mgr-search" placeholder="Buscar…" oninput="filterEpMgr()">
  </div>
  <div id="ep-mgr-list">${buildEpMgrHTML()}</div>
</div>

<div class="admin-section" id="atab-requests">
  <div class="req-stats-row">
    <span class="req-stat-pill neutral"><i class="fas fa-list"></i> ${REQ_LOG.length} total</span>
    <span class="req-stat-pill ok"><i class="fas fa-check"></i> ${REQ_LOG.filter(r=>!r.err).length} ok</span>
    <span class="req-stat-pill err"><i class="fas fa-xmark"></i> ${errors} err</span>
    <span class="req-stat-pill neutral"><i class="fas fa-clock"></i> avg ${avgMs}ms</span>
  </div>
  <div class="req-filter-bar">
    <input type="text" id="req-search" placeholder="URL, IP, status…" oninput="filterReqs()">
    <select id="req-filter-status" onchange="filterReqs()">
      <option value="">Todos</option><option value="ok">OK</option><option value="err">Error</option>
    </select>
    <button class="btn-sm" onclick="clearReqLog()"><i class="fas fa-trash"></i> Limpiar</button>
    <button class="btn-sm" onclick="exportReqLog()"><i class="fas fa-download"></i> Exportar</button>
  </div>
  <div class="req-table-wrap">
    <table class="admin-req-table">
      <thead><tr><th>IP</th><th>Status</th><th>Method</th><th>ms</th><th>URL</th><th>Hora</th></tr></thead>
      <tbody id="req-tbody">${buildReqRows(REQ_LOG)}</tbody>
    </table>
  </div>
  ${REQ_LOG.length===0?'<p style="font-size:11px;color:var(--t3);text-align:center;padding:14px">Sin requests todavía.</p>':''}
</div>

<div class="admin-section" id="atab-database">
  ${DB?buildAdminDbHTML():'<p style="font-size:11px;color:var(--t3)">No se cargó database.json — crea /src/database.json</p>'}
</div>

<div class="admin-section" id="atab-notifs">
  <div class="admin-sec-title">Gestión de Notificaciones</div>
  <div id="admin-notif-list">${buildAdminNotifRows()}</div>
</div>

<div class="admin-section" id="atab-shortcuts">
  <div class="admin-sec-title">Atajos de teclado</div>
  <div class="kbd-list">
    <div class="kbd-row"><span>Buscar / Command palette</span><div class="kbd-keys"><span class="kbd-key">Ctrl</span><span class="kbd-key">K</span></div></div>
    <div class="kbd-row"><span>Historial</span><div class="kbd-keys"><span class="kbd-key">Ctrl</span><span class="kbd-key">H</span></div></div>
    <div class="kbd-row"><span>Filtro favoritos</span><div class="kbd-keys"><span class="kbd-key">Ctrl</span><span class="kbd-key">Shift</span><span class="kbd-key">F</span></div></div>
    <div class="kbd-row"><span>Búsqueda rápida</span><div class="kbd-keys"><span class="kbd-key">/</span></div></div>
    <div class="kbd-row"><span>Cerrar modales</span><div class="kbd-keys"><span class="kbd-key">Esc</span></div></div>
    <div class="kbd-row"><span>Navegar resultados</span><div class="kbd-keys"><span class="kbd-key">↑</span><span class="kbd-key">↓</span></div></div>
    <div class="kbd-row"><span>Ejecutar seleccionado</span><div class="kbd-keys"><span class="kbd-key">Enter</span></div></div>
  </div>
</div>

<div class="admin-section" id="atab-raw">
  <div class="admin-sec-title">settings.json</div>
  <div style="background:var(--bg);border:1px solid var(--bdr);border-radius:var(--r8);padding:12px;font-family:'JetBrains Mono',monospace;font-size:10px;color:#fef3c7;max-height:280px;overflow-y:auto;white-space:pre-wrap;word-break:break-all;line-height:1.65">${hl(JSON.stringify(SETTINGS,null,2))}</div>
</div>`;
}

window.exportFavs=function(){
  const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([JSON.stringify([...FAVORITES],null,2)],{type:'application/json'})),download:'favorites-'+Date.now()+'.json'});
  a.click();toast('⭐ Favoritos exportados');
};
window.exportReqLog=function(){
  const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([JSON.stringify(REQ_LOG,null,2)],{type:'application/json'})),download:'requests-session-'+Date.now()+'.json'});
  a.click();toast('📥 Sesión exportada');
};

function buildAdminDbHTML(){
  const eps=Object.entries(DB.endpoints||{}).sort((a,b)=>b[1].count-a[1].count);
  const users=Object.entries(DB.users||{}).sort((a,b)=>b[1].count-a[1].count).slice(0,8);
  const totalErr=Object.values(DB.endpoints||{}).reduce((a,e)=>a+(e.errors||0),0);
  return`
<div class="admin-sec-title">Top Endpoints</div>
<div class="req-table-wrap">
<table class="admin-req-table">
  <thead><tr><th>#</th><th>Path</th><th>Reqs</th><th>Errors</th><th>Avg ms</th><th>Status</th></tr></thead>
  <tbody>${eps.slice(0,20).map(([p,d],i)=>`<tr>
    <td style="color:var(--t3)">${i+1}</td>
    <td style="font-family:'JetBrains Mono',monospace;font-size:9px;color:var(--t1);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.split('?')[0])}</td>
    <td class="ok">${fmtN(d.count)}</td>
    <td class="${d.errors>0?'err':'ok'}">${d.errors||0}</td>
    <td style="color:var(--warn)">${d.ms??'—'}</td>
    <td>${d.status??'—'}</td>
  </tr>`).join('')}</tbody>
</table>
</div>
<div class="admin-sec-title" style="margin-top:10px">Top Usuarios</div>
<div class="req-table-wrap">
<table class="admin-req-table">
  <thead><tr><th>IP</th><th>Fecha</th><th>Requests</th></tr></thead>
  <tbody>${users.map(([ip,d])=>`<tr>
    <td><span class="ip-tag">${esc(ip)}</span></td>
    <td>${esc(d.date||'—')}</td>
    <td class="ok">${fmtN(d.count)}</td>
  </tr>`).join('')}</tbody>
</table>
</div>`;
}

function buildEpMgrHTML(){
  let h='';
  DATA.categories.forEach((cat,ci)=>{
    const on=cat.status!==false;
    h+=`<div class="cat-mgr-row" id="cmr-${ci}">
      <div class="cmr-name"><i class="fas ${catIcon(cat.name)}" style="color:${catColor(cat.name)};margin-right:5px"></i>${esc(cat.name)}</div>
      <div class="cmr-count">${cat.items.length} eps</div>
      <label class="toggle-sw"><input type="checkbox" ${on?'checked':''} onchange="adminToggleCat(${ci},this.checked)"><span class="toggle-slider"></span></label>
      <button class="cat-collapse-btn" onclick="toggleCatSub(${ci})"><i class="fas fa-chevron-down"></i></button>
    </div>
    <div class="cat-eps-sub" id="cat-sub-${ci}">
      ${cat.items.map((ep,ei)=>{const eon=ep.status!==false;return`<div class="ep-mgr-row">
        <span class="method-tag">${esc((ep.method||'GET').toUpperCase())}</span>
        <span class="ep-mgr-path">${esc(ep.path)}</span>
        <span class="ep-mgr-name">${esc(ep.name||'')}</span>
        <label class="toggle-sw"><input type="checkbox" ${eon?'checked':''} onchange="adminToggleEp(${ci},${ei},this.checked)"><span class="toggle-slider"></span></label>
      </div>`}).join('')}
    </div>`;
  });
  return h;
}
window.toggleCatSub=function(ci){$('cat-sub-'+ci)?.classList.toggle('open');};
window.adminToggleCat=function(ci,val){
  DATA.categories[ci].status=val?undefined:false;
  toast((val?'✓ Activada':'✗ Desactivada')+': '+DATA.categories[ci].name);
  renderAll();renderAdminContent();adminTab('endpoints',document.querySelector('.admin-tab:nth-child(2)'));
};
window.adminToggleEp=function(ci,ei,val){
  DATA.categories[ci].items[ei].status=val?undefined:false;
  toast((val?'✓ Activo':'✗ Offline')+': '+DATA.categories[ci].items[ei].path);
  renderAll();renderAdminContent();adminTab('endpoints',document.querySelector('.admin-tab:nth-child(2)'));
};
window.filterEpMgr=function(){
  const q=$('ep-mgr-search')?.value.toLowerCase()||'';
  document.querySelectorAll('.ep-mgr-row').forEach(r=>{r.style.display=(!q||r.textContent.toLowerCase().includes(q))?'':'none';});
  document.querySelectorAll('.cat-mgr-row').forEach((r,i)=>{
    const sub=$('cat-sub-'+i);if(!q){r.style.display='';return;}
    const m=r.textContent.toLowerCase().includes(q)||(sub&&[...sub.querySelectorAll('.ep-mgr-row')].some(x=>x.style.display!=='none'));
    r.style.display=m?'':'none';if(m&&sub)sub.classList.add('open');
  });
};
window.adminExportJson=function(){
  const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([JSON.stringify(DATA,null,2)],{type:'application/json'})),download:'endpoint.json'});
  a.click();toast('📥 endpoint.json exportado');
};
function buildReqRows(rows){
  if(!rows.length)return'';
  return rows.slice().reverse().map(r=>`<tr>
    <td><span class="ip-tag">${esc(r.ip||'—')}</span></td>
    <td class="${r.err?'err':'ok'}">${r.status}</td>
    <td style="color:var(--acc2)">${esc(r.method||'GET')}</td>
    <td>${r.ms}</td>
    <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--t2)">${esc(r.url)}</td>
    <td>${r.ts}</td>
  </tr>`).join('');
}
window.filterReqs=function(){
  const q=$('req-search')?.value.toLowerCase()||'',st=$('req-filter-status')?.value||'';
  ($('req-tbody')?.querySelectorAll('tr')||[]).forEach(row=>{
    const txt=row.textContent.toLowerCase(),isErr=row.querySelector('td.err')!==null;
    let show=!q||txt.includes(q);
    if(st==='ok')show=show&&!isErr;if(st==='err')show=show&&isErr;
    row.style.display=show?'':'none';
  });
};
window.clearReqLog=function(){REQ_LOG.length=0;renderAdminContent();adminTab('requests',document.querySelector('.admin-tab:nth-child(3)'));toast('🗑 Historial limpiado');};
function buildAdminNotifRows(){
  if(!NOTIFS.length)return'<p style="font-size:11px;color:var(--t3)">Sin notificaciones.</p>';
  return NOTIFS.map((n,i)=>`
<div style="display:flex;align-items:center;gap:10px;padding:9px 12px;background:var(--bg2);border:1px solid var(--bdr);border-radius:var(--r8);margin-bottom:5px;">
  <div style="flex:1;min-width:0"><div style="font-size:12px;font-weight:700">${esc(n.title)}</div>
  <div style="font-size:9px;color:var(--t3)">${esc(n.id)} · ${esc(n.date)}</div></div>
  <label class="toggle-sw"><input type="checkbox" ${n.enabled!==false?'checked':''} onchange="adminToggleNotif(${i},this.checked)"><span class="toggle-slider"></span></label>
</div>`).join('');
}
window.adminToggleNotif=function(i,val){
  NOTIFS[i].enabled=val;toast(val?'🔔 Notif activada':'🔕 Notif desactivada');
  updateNotifBadge();renderNotifsView();
  const el=$('admin-notif-list');if(el)el.innerHTML=buildAdminNotifRows();
};
window.adminTab=function(name,btn){
  document.querySelectorAll('.admin-section').forEach(s=>s.classList.remove('active'));
  document.querySelectorAll('.admin-tab').forEach(b=>b.classList.remove('active'));
  $('atab-'+name)?.classList.add('active');if(btn)btn.classList.add('active');
};

/* 
   NOTIF VIEW
 */
function renderNotifsView(){
  const el=$('notif-view');if(!el)return;
  const active=NOTIFS.filter(n=>n.enabled!==false);
  el.innerHTML=`
<div class="sec-head">
  <div class="sec-icon" style="background:linear-gradient(135deg,var(--warn),#fb923c)"><i class="fas fa-bell"></i></div>
  <div><div class="sec-name">Notificaciones</div><div class="sec-sub">${active.length} activa${active.length!==1?'s':''} · ${NOTIFS.length} total</div></div>
</div>
${NOTIFS.length===0?`<div class="notif-empty"><i class="fas fa-bell-slash"></i>No hay notificaciones</div>`:`
<div class="notif-list">
${NOTIFS.map((n,i)=>{const on=n.enabled!==false;return`
<div class="notif-card ${on?'':'disabled'}">
  <div class="notif-card-head" onclick="toggleNotifCard(${i})">
    <div class="notif-card-icon" style="${on?'':'background:var(--bg3);color:var(--t3)'}"><i class="fas ${on?'fa-bell':'fa-bell-slash'}"></i></div>
    <div class="notif-card-info">
      <div class="notif-card-title">${esc(n.title)}</div>
      <div class="notif-card-meta">
        <span>${esc(n.id)}</span><span>·</span><span>${esc(n.date)}</span>
        ${on?'<span style="color:var(--ok);font-weight:700">● Activa</span>':'<span style="color:var(--acc3);font-weight:700">○ Off</span>'}
      </div>
    </div>
    <i class="fas fa-chevron-down" style="color:var(--t3);font-size:11px;transition:transform .2s" id="nchev-${i}"></i>
  </div>
  <div class="notif-card-body" id="nbody-${i}">
    <p>${esc(n.message||'')}</p>
    <div style="margin-top:10px">
      <button class="btn-sm" onclick="adminToggleNotif(${i},${!on})"><i class="fas ${on?'fa-bell-slash':'fa-bell'}"></i> ${on?'Desactivar':'Activar'}</button>
    </div>
  </div>
</div>`}).join('')}
</div>`}`;
}
window.toggleNotifCard=function(i){
  const b=$('nbody-'+i);b?.classList.toggle('open');
  const c=$('nchev-'+i);if(c)c.style.transform=b?.classList.contains('open')?'rotate(180deg)':'';
};

/* 
   RENDER ALL
 */
function renderAll(){
  if(!DATA||!SETTINGS)return;
  const {cats,eps,active}=calcStats();
  const content=$('content');
  const sbAll=$('sb-all-count');if(sbAll)sbAll.textContent=eps;

  const dbEps=DB?.endpoints||{};
  const topEps=Object.entries(dbEps).sort((a,b)=>b[1].count-a[1].count).slice(0,5);
  const dbTotalReq=DB?.total_requests??null;
  const dbUsers=DB?Object.keys(DB.users||{}).length:null;
  const dbTotalErr=Object.values(dbEps).reduce((a,e)=>a+(e.errors||0),0);

  let html=`<div class="intro-rule">
  <span class="intro-line"></span>
  <span class="intro-label"><i class="fas fa-bolt"></i>&nbsp;${esc(SETTINGS.name||'Nexus API')}</span>
  <span class="intro-line"></span>
</div>`;

  // HOME VIEW
  html+='<div id="home-view">';
  html+=`
<section class="hero">
  <img class="hero-img" src="${esc(SETTINGS.header?.imageSrc||'')}" alt="${esc(SETTINGS.name||'')}">
  <div class="hero-eyebrow">${esc(SETTINGS.header?.status||'Online')}</div>
  <h1 class="hero-title">${esc(SETTINGS.name||'Nexus API')}</h1>
  <p class="hero-sub">${esc(SETTINGS.description||'')}</p>
</section>

<div class="stats-row">
  <div class="stat-card"><div class="stat-icon g"><i class="fas fa-circle-check"></i></div><div><div class="stat-val">${esc(SETTINGS.header?.status||'Online')}</div><div class="stat-lbl">Estado</div></div></div>
  <div class="stat-card"><div class="stat-icon b"><i class="fas fa-folder"></i></div><div><div class="stat-val">${cats}</div><div class="stat-lbl">Categorías</div></div></div>
  <div class="stat-card"><div class="stat-icon p"><i class="fas fa-code"></i></div><div><div class="stat-val">${eps}</div><div class="stat-lbl">Endpoints</div></div></div>
  ${dbTotalReq!==null?`<div class="stat-card"><div class="stat-icon r"><i class="fas fa-chart-bar"></i></div><div><div class="stat-val">${fmtN(dbTotalReq)}</div><div class="stat-lbl">Requests DB</div></div></div>`:''}
  ${dbUsers!==null?`<div class="stat-card"><div class="stat-icon y"><i class="fas fa-users"></i></div><div><div class="stat-val">${dbUsers}</div><div class="stat-lbl">Usuarios DB</div></div></div>`:''}
</div>

<div class="meta-grid">
  <div class="meta-card"><i class="fas fa-rocket" style="color:var(--acc)"></i><div class="meta-title">Versión</div><div class="meta-val big">${esc(String(SETTINGS.version||'1.0.0'))}</div></div>
  <div class="meta-card"><i class="fas fa-key" style="color:var(--ok)"></i><div class="meta-title">API Key</div><div class="meta-val">${esc(String(SETTINGS.apiSettings?.key||'N/A'))}</div></div>
  <div class="meta-card"><i class="fas fa-gauge-high" style="color:var(--warn)"></i><div class="meta-title">Rate Limit</div><div class="meta-val big">${esc(String(SETTINGS.apiSettings?.limit||'—'))}</div></div>
  <div class="meta-card"><i class="fas fa-clock" style="color:var(--acc2)"></i><div class="meta-title">Uptime</div><div class="meta-val" id="uptime-val">cargando…</div></div>
  <div class="meta-card"><i class="fas fa-bolt" style="color:var(--acc3)"></i><div class="meta-title">Latencia</div><div class="meta-val big" id="latency-val">—</div></div>
</div>`;

  // DB card home
  if(DB&&topEps.length){
    html+=`<div class="db-card">
  <div class="db-card-title"><i class="fas fa-database"></i> Stats de la API</div>
  <div class="db-summary">
    <div class="db-stat"><div class="db-stat-key">Total requests</div><div class="db-stat-val ok">${fmtN(dbTotalReq)}</div></div>
    <div class="db-stat"><div class="db-stat-key">Usuarios únicos</div><div class="db-stat-val">${dbUsers}</div></div>
    <div class="db-stat"><div class="db-stat-key">Endpoints track.</div><div class="db-stat-val">${Object.keys(dbEps).length}</div></div>
    <div class="db-stat"><div class="db-stat-key">Total errores</div><div class="db-stat-val ${dbTotalErr>0?'err':'ok'}">${dbTotalErr}</div></div>
  </div>
  <div class="db-top-label"><i class="fas fa-trophy" style="color:var(--warn)"></i> Top endpoints</div>
  <div class="db-top-list">
    ${topEps.map(([p,d],i)=>`<div class="db-top-row">
      <div class="db-top-rank">${i+1}</div>
      <div class="db-top-path">${esc(p.split('?')[0])}</div>
      <span class="db-pill req">${fmtN(d.count)} req</span>
      ${d.errors>0?`<span class="db-pill err">${d.errors} err</span>`:''}
      <span class="db-pill ms">${d.ms??'—'}ms</span>
    </div>`).join('')}
  </div>
</div>`;
  }

  // API info
  const sets=SETTINGS.apiSettings||{},hdr=SETTINGS.header||{};
  const infoItems=[
    ['Base URL',BASE,''],['Activos',active+' / '+eps,'ok'],['Categorías',cats,''],
    sets.prefix&&['Prefijo',sets.prefix,''],sets.method&&['Método',sets.method,''],
    sets.timeout&&['Timeout',sets.timeout+'ms',''],sets.cooldown&&['Cooldown',sets.cooldown+'ms','warn'],
    SETTINGS.author&&['Autor',SETTINGS.author,''],SETTINGS.license&&['Licencia',SETTINGS.license,''],
    hdr.server&&['Servidor',hdr.server,''],(SETTINGS.contact||SETTINGS.email)&&['Contacto',SETTINGS.contact||SETTINGS.email,''],
  ].filter(Boolean);
  html+=`<div class="api-info-card">
  <div class="api-info-title"><i class="fas fa-server"></i> Información de la API</div>
  <div class="api-info-grid">${infoItems.map(([k,v,c])=>`<div class="api-info-item"><div class="api-info-key">${esc(k)}</div><div class="api-info-val ${c}">${esc(String(v))}</div></div>`).join('')}</div>
</div>`;

  // Creator
  const owner=(SETTINGS.colaborador||[]).find(c=>c.type?.includes('Owner'));
  if(owner)html+=`<div class="sec-title">Creator</div>
<div class="creator-wrap">
  <img class="creator-img" src="${esc(owner.icon)}" alt="${esc(owner.name)}">
  <div><div class="creator-name">${esc(owner.name)}</div><div class="creator-role">${esc(owner.type)}</div></div>
  <a class="creator-link" href="${esc(owner.redes)}" target="_blank" rel="noopener"><i class="fab fa-github"></i> GitHub</a>
</div>`;

  // Collabs
  const collabs=(SETTINGS.colaborador||[]).filter(c=>!c.type?.includes('Owner'));
  if(collabs.length){
    html+='<div class="sec-title">Colaboradores</div><div class="collabs-grid">';
    collabs.forEach(c=>{html+=`<div class="collab-card"><img class="collab-img" src="${esc(c.icon)}" alt="${esc(c.name)}">
      <div class="collab-name">${esc(c.name)}</div><div class="collab-role">${esc(c.type)}</div>
      <a class="collab-link" href="${esc(c.redes)}" target="_blank" rel="noopener"><i class="fab fa-github"></i> Perfil</a></div>`;});
    html+='</div>';
  }

  // Quick access
  html+=`<div class="sec-title">Acceso rápido</div>
<div class="quick-grid">
  <div class="quick-card" onclick="selectAll()" style="--qc:var(--acc)">
    <div class="quick-ico"><i class="fas fa-layer-group"></i></div>
    <div class="quick-info">
      <div class="quick-name">All Endpoints</div>
      <div class="quick-sub">${eps} endpoints disponibles</div>
    </div>
    <i class="fas fa-arrow-right quick-arr"></i>
  </div>
  ${DATA.categories.slice(0,5).map((cat,idx)=>{
    const on=cat.status!==false;
    const color=catColor(cat.name);
    return`<div class="quick-card ${on?'':'quick-off'}" style="--qc:${color}" ${on?'onclick="selectCategory('+idx+')"':''}>
      <div class="quick-ico"><i class="fas ${catIcon(cat.name)}"></i></div>
      <div class="quick-info">
        <div class="quick-name">${esc(cat.name)}</div>
        <div class="quick-sub">${cat.items.length} endpoints · ${on?'<span style="color:var(--ok)">Active</span>':'<span style="color:var(--acc3)">Offline</span>'}</div>
      </div>
      <i class="fas fa-arrow-right quick-arr"></i>
    </div>`;
  }).join('')}
  ${DATA.categories.length>5?`<div class="quick-card quick-more" onclick="selectAll()" style="--qc:var(--t3)">
    <div class="quick-ico"><i class="fas fa-ellipsis"></i></div>
    <div class="quick-info">
      <div class="quick-name">Ver todo</div>
      <div class="quick-sub">+${DATA.categories.length-5} categorías más</div>
    </div>
    <i class="fas fa-arrow-right quick-arr"></i>
  </div>`:''}
</div>`;
  html+='</div>'; // home-view

  // CATS VIEW
  html+='<div id="cats-view" style="display:none">';
  DATA.categories.forEach((cat,ci)=>{html+=buildCatSection(cat,ci);});
  html+='</div>';

  // ALL VIEW
  html+=`<div id="all-view" style="display:none">
<div class="sec-head">
  <div class="sec-icon"><i class="fas fa-layer-group"></i></div>
  <div><div class="sec-name">All Endpoints</div><div class="sec-sub">${eps} endpoints · ${cats} categorías</div></div>
  <button class="back-btn" onclick="goHome()"><i class="fas fa-arrow-left"></i> Home</button>
</div>
<div class="search-bar">
  <i class="fas fa-magnifying-glass"></i>
  <input type="text" id="all-search" placeholder="Buscar path, nombre o categoría…" oninput="filterAll()">
</div>
<div class="eps-list" id="all-eps-list">`;
  DATA.categories.forEach((cat,ci)=>{cat.items.forEach((ep,ei)=>{html+=buildEpBase(ep,ci,ei,true,cat.name);});});
  html+=`</div></div>`;

  // NOTIF placeholder
  html+='<div id="notif-view" style="display:none"></div>';

  content.innerHTML=html;
  renderSidebar();renderNotifsView();

  // Attach submit handlers
  DATA.categories.forEach((cat,ci)=>{
    cat.items.forEach((ep,ei)=>{
      const f=$('form-'+ci+'-'+ei);if(f)f.addEventListener('submit',e=>execute(e,ci,ei,false));
      const f2=$('form-all-'+ci+'-'+ei);if(f2)f2.addEventListener('submit',e=>execute(e,ci,ei,true));
    });
  });

  startUptime();measureLatency();
  $('nav-home')?.classList.add('active');
  const nv=$('notif-view');if(nv)nv.style.display='none';
  updateFavBadge();
}

/* ── Sidebar ──────────── */
function renderSidebar(){
  if(!DATA||!SETTINGS)return;
  let h='<div class="sb-label" style="margin-top:0">Categorías</div>';
  DATA.categories.forEach((cat,idx)=>{
    const off=cat.status===false;
    h+=`<button class="sb-item${off?' sb-off':''}" ${off?'disabled':'onclick="selectCategory('+idx+')"'}>
      <i class="fas ${catIcon(cat.name)}"></i>${esc(cat.name)}<span class="sb-badge">${cat.items.length}</span>
    </button>`;
  });
  $('sb-cats').innerHTML=h;
  let lh='<div class="sb-label">Support</div>';
  (SETTINGS.links||[]).forEach(l=>{lh+=`<a class="sb-item" href="${esc(l.url)}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i>${esc(l.name)}</a>`;});
  $('sb-links').innerHTML=lh;
}

/* ── Category section ─── */
function buildCatSection(cat,ci){
  let h=`<div class="cat-section" id="cat-${ci}">
<div class="sec-head">
  <div class="sec-icon"><i class="fas ${catIcon(cat.name)}"></i></div>
  <div><div class="sec-name">${esc(cat.name)}</div><div class="sec-sub">${cat.items.length} endpoints</div></div>
  <button class="run-all-btn" onclick="runAllInCategory(${ci})"><i class="fas fa-play"></i> Ejecutar todos</button>
  <button class="back-btn" onclick="goHome()"><i class="fas fa-arrow-left"></i> Home</button>
</div>
<div class="search-bar">
  <i class="fas fa-magnifying-glass"></i>
  <input class="ep-search" data-cat="${ci}" type="text" placeholder="Buscar endpoint…" oninput="filterEps(${ci})">
</div>
<div class="eps-list" id="eps-${ci}">`;
  cat.items.forEach((ep,ei)=>{h+=buildEpBase(ep,ci,ei,false,'');});
  h+='</div></div>';
  return h;
}

/* ── Run All ─── */
window.runAllInCategory=async function(ci){
  const cat=DATA.categories[ci];if(!cat)return;
  const btn=document.querySelector('#cat-'+ci+' .run-all-btn');
  if(btn){btn.classList.add('loading');btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Ejecutando…';}
  let ok=0,err=0;
  const active=cat.items.filter(ep=>ep.status!==false);
  toast(`▶ Ejecutando ${active.length} endpoints…`);

  for(let ei=0;ei<cat.items.length;ei++){
    const ep=cat.items[ei];
    if(ep.status===false)continue;
    const form=$('form-'+ci+'-'+ei);
    if(!form)continue;
    const body=$('body-'+ci+'-'+ei);
    if(body&&!body.classList.contains('open'))toggleEp(ci+'-'+ei);
    try{
      form.dispatchEvent(new Event('submit',{cancelable:true}));
      ok++;
      await new Promise(r=>setTimeout(r,450));
    }catch{err++;}
  }
  if(btn){btn.classList.remove('loading');btn.innerHTML='<i class="fas fa-play"></i> Ejecutar todos';}
  toast(`✓ ${ok} ejecutados${err?` · ${err} errores`:''}`);
};

/* ── Endpoint builder ─── */
function buildEpBase(ep,ci,ei,isAll,catName){
  const method=(ep.method||'GET').toLowerCase();
  const on=ep.status!==false;
  const prefix=isAll?'a':'';
  const key=prefix+ci+'-'+ei;
  const formId='form-'+(isAll?'all-':'')+ci+'-'+ei;
  const isFav=FAVORITES.has(key);

  const dbEps=DB?.endpoints||{};
  const dbKey=Object.keys(dbEps).find(k=>k===ep.path||k.startsWith(ep.path+'?'));
  const dbData=dbKey?dbEps[dbKey]:null;

  let body='';
  if(on){
    body=`<div class="ep-body" id="body-${key}">
  ${catName?`<div style="font-size:9px;color:var(--acc);font-weight:800;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px"><i class="fas ${catIcon(catName)}"></i> ${esc(catName)}</div>`:''}
  <div class="ep-desc">${esc(ep.desc||'Sin descripción.')}</div>
  ${dbData?`<div class="ep-db-stats">
    <span class="ep-db-pill req"><i class="fas fa-chart-bar"></i> ${fmtN(dbData.count)} req</span>
    <span class="ep-db-pill err"><i class="fas fa-xmark"></i> ${dbData.errors||0} err</span>
    <span class="ep-db-pill ms"><i class="fas fa-clock"></i> ${dbData.ms??'—'}ms</span>
    <span class="ep-db-pill st"><i class="fas fa-circle-check"></i> ${dbData.status??'—'}</span>
  </div>`:''}
  <div class="url-row" id="url-${key}">
    <span class="url-text">${esc(BASE+ep.path)}</span>
    <button type="button" class="url-copy" onclick="copyUrlByKey('${ci}-${ei}','${isAll}')"><i class="fas fa-copy"></i></button>
  </div>
  <form class="ep-form" id="${formId}">
    ${buildFields(ep.params)}
    <button type="submit" class="btn-run"><i class="fas fa-play"></i> Execute</button>
  </form>
  <div class="resp-panel" id="resp-${key}">
    <div class="resp-head">
      <div class="resp-status"><div class="resp-dot" id="rdot-${key}"></div><span id="rtxt-${key}">—</span></div>
      <div class="resp-actions">
        <button type="button" class="btn-sm" onclick="copyResp('${key}')"><i class="fas fa-copy"></i> Copy</button>
        <button type="button" class="btn-sm" onclick="copyRespJson('${key}')"><i class="fas fa-code"></i> JSON</button>
        <button type="button" class="btn-sm" onclick="dlResp('${key}')"><i class="fas fa-download"></i></button>
        <button type="button" class="btn-sm" onclick="clearResp('${key}')"><i class="fas fa-xmark"></i></button>
      </div>
    </div>
    <div class="resp-tabs" id="rtabs-${key}">
      <button type="button" class="resp-tab active" data-tab="preview" onclick="switchRespTab('${key}','preview')"><i class="fas fa-eye"></i> Preview</button>
      <button type="button" class="resp-tab" data-tab="json" onclick="switchRespTab('${key}','json')"><i class="fas fa-code"></i> JSON</button>
      <button type="button" class="resp-tab" data-tab="raw" onclick="switchRespTab('${key}','raw')"><i class="fas fa-file-lines"></i> Raw</button>
    </div>
    <div class="resp-body tab-preview" id="rc-${key}" data-active-tab="preview"></div>
    <div class="resp-body tab-json" id="rj-${key}" style="display:none"></div>
    <div class="resp-body tab-raw" id="rr-${key}" style="display:none"></div>
  </div>
</div>`;
  }

  return `<div class="ep${on?'':' disabled'}${isFav?' favorite':''}" id="ep-${key}">
  <div class="ep-head" ${on?'onclick="toggleEp(\''+key+'\')"':''}>
    <div class="ep-method ${method}">${method.toUpperCase()}</div>
    <div class="ep-info"><div class="ep-path">${esc(ep.path)}</div><div class="ep-name">${esc(ep.name||'')}</div></div>
    ${dbData?`<span class="ep-hits" title="${fmtN(dbData.count)} requests">${fmtN(dbData.count)}</span>`:''}
    <div class="ep-badge ${on?'on':'off'}">${on?'active':'offline'}</div>
    ${on?`<button class="ep-fav${isFav?' on':''}" id="fav-${key}" title="Favorito" onclick="event.stopPropagation();toggleFavorite(${ci},${ei},${isAll})"><i class="fas fa-star"></i></button>`:''}
    ${on?`<button class="ep-chev" id="chev-${key}" onclick="event.stopPropagation();toggleEp('${key}')"><i class="fas fa-chevron-down"></i></button>`:''}
  </div>
  ${body}
</div>`;
}

/* ── Form fields ──────── */
function buildFields(params){
  if(!params)return'<p class="no-params">Sin parámetros requeridos.</p>';
  let h='';
  if(Array.isArray(params)){
    params.forEach(s=>{if(!s.name||!s.options)return;
      h+=`<div class="f-group"><label class="f-label">${esc(s.label||s.name)}</label>
        <select class="f-select ep-param" data-param="${esc(s.name)}">
          <option value="">— ${esc(s.label||s.name)} —</option>
          ${s.options.map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}
        </select></div>`;
    });
  }else{
    Object.entries(params).forEach(([k,v])=>{
      if(v&&typeof v==='object'&&v.options){
        h+=`<div class="f-group"><label class="f-label">${esc(v.label||k)}</label>
          <select class="f-select ep-param" data-param="${esc(v.name||k)}">
            <option value="">— ${esc(v.label||k)} —</option>
            ${v.options.map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}
          </select></div>`;
      }else{
        h+=`<div class="f-group"><label class="f-label">${esc(k)}</label>
          <input class="f-input ep-param" type="text" data-param="${esc(k)}" placeholder="${esc(String(v||''))}">
        </div>`;
      }
    });
  }
  return h||'<p class="no-params">Sin parámetros.</p>';
}

/* ── Toggle / Filter ──── */
window.toggleEp=function(key){$('body-'+key)?.classList.toggle('open');$('chev-'+key)?.classList.toggle('open');};
window.filterEps=function(ci){
  const q=document.querySelector('.ep-search[data-cat="'+ci+'"]')?.value.toLowerCase()||'';
  document.querySelectorAll('#eps-'+ci+' .ep').forEach(el=>{
    const p=el.querySelector('.ep-path')?.textContent.toLowerCase()||'';
    const n=el.querySelector('.ep-name')?.textContent.toLowerCase()||'';
    el.classList.toggle('hidden',q!==''&&!p.includes(q)&&!n.includes(q));
  });
};
window.filterAll=function(){
  const q=$('all-search')?.value.toLowerCase()||'';
  document.querySelectorAll('#all-eps-list .ep').forEach(el=>{
    const p=el.querySelector('.ep-path')?.textContent.toLowerCase()||'';
    const n=el.querySelector('.ep-name')?.textContent.toLowerCase()||'';
    const c=el.querySelector('[style*="color:var(--acc)"]')?.textContent.toLowerCase()||'';
    el.classList.toggle('hidden',q!==''&&!p.includes(q)&&!n.includes(q)&&!c.includes(q));
  });
};

/* ── Build URL ────────── */
function buildUrl(ci,ei,isAll){
  const ep=DATA.categories[ci].items[ei];
  const base=BASE+ep.path.split('?')[0];
  const prefix=isAll?'all-':'';
  const params=new URLSearchParams();
  document.querySelectorAll('#form-'+prefix+ci+'-'+ei+' .ep-param').forEach(inp=>{
    const v=inp.value.trim();if(v)params.append(inp.getAttribute('data-param'),v);
  });
  return params.toString()?base+'?'+params:base;
}
window.copyUrlByKey=function(rawKey,isAll){
  const[c,e]=rawKey.split('-').map(Number);
  navigator.clipboard.writeText(buildUrl(c,e,isAll==='true'));toast('URL copiada ✓');
};

/* ── Response tab switcher ──── */
window.switchRespTab=function(key,tab){
  const tabs=$('rtabs-'+key);if(!tabs)return;
  tabs.querySelectorAll('.resp-tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===tab));
  const pv=$('rc-'+key),js=$('rj-'+key),rw=$('rr-'+key);
  if(pv){pv.style.display=tab==='preview'?'':'none';pv.dataset.activeTab=tab;}
  if(js)js.style.display=tab==='json'?'':'none';
  if(rw)rw.style.display=tab==='raw'?'':'none';
};

/* ── Preview builder ──── */
function buildPreview(data,rawText,ct,ok){
  const ctLower=(ct||'').toLowerCase();

  if(ctLower.includes('text/html') && rawText){
    return `<div class="pv-wrap">
      <span class="pv-badge ${ok?'ok':'err'}">${ok?'HTML':'HTTP Error'}</span>
      <iframe class="pv-iframe" sandbox="allow-same-origin" srcdoc="${rawText.replace(/"/g,'&quot;')}"></iframe>
    </div>`;
  }

  if(typeof data!=='object'||data===null){
    if(typeof rawText==='string' && rawText.trim()){
      if(isImgUrl(rawText.trim())){
        return `<div class="pv-wrap"><span class="pv-badge ok">Imagen</span><img class="pv-img" src="${esc(rawText.trim())}" alt="preview"></div>`;
      }
      if(isVidUrl(rawText.trim())){
        return `<div class="pv-wrap"><span class="pv-badge ok">Video</span><video class="pv-video" controls src="${esc(rawText.trim())}"></video></div>`;
      }
      if(isAudUrl(rawText.trim())){
        return `<div class="pv-wrap"><span class="pv-badge ok">Audio</span><audio class="pv-audio" controls src="${esc(rawText.trim())}"></audio></div>`;
      }
      if(isUrl(rawText.trim())){
        return `<div class="pv-wrap"><span class="pv-badge ok">URL</span><a href="${esc(rawText.trim())}" target="_blank" rel="noopener" style="color:var(--acc2);word-break:break-all;font-size:12px">${esc(rawText.trim())}</a></div>`;
      }
      return `<div class="pv-wrap"><span class="pv-badge ${ok?'ok':'err'}">Texto</span><div class="pv-text">${esc(rawText)}</div></div>`;
    }
    return `<div class="pv-empty"><i class="fas fa-inbox" style="font-size:24px;opacity:.4;display:block;margin-bottom:8px"></i>Sin contenido</div>`;
  }

  if(Array.isArray(data)){
    return `<div class="pv-wrap">
      <span class="pv-badge ok">Array · ${data.length} items</span>
      <div class="pv-list">
        ${data.slice(0,50).map((item,i)=>`<div class="pv-list-item"><span class="pv-list-item-num">#${i+1}</span>${pvValue(item)}</div>`).join('')}
        ${data.length>50?`<div class="pv-empty" style="padding:10px">... +${data.length-50} items más</div>`:''}
      </div>
    </div>`;
  }

  const keys=Object.keys(data);
  const singleUrl=keys.length<=3?Object.values(data).find(v=>isUrl(v)):null;
  let mediaBlock='';
  if(singleUrl){
    if(isImgUrl(singleUrl))mediaBlock=`<img class="pv-img" src="${esc(singleUrl)}" alt="preview">`;
    else if(isVidUrl(singleUrl))mediaBlock=`<video class="pv-video" controls src="${esc(singleUrl)}"></video>`;
    else if(isAudUrl(singleUrl))mediaBlock=`<audio class="pv-audio" controls src="${esc(singleUrl)}"></audio>`;
  }

  return `<div class="pv-wrap">
    <span class="pv-badge ok">Objeto · ${keys.length} keys</span>
    ${mediaBlock}
    <div class="pv-cards">
      ${keys.map(k=>`<div class="pv-card"><div class="pv-card-key">${esc(k)}</div><div class="pv-card-val">${pvValue(data[k])}</div></div>`).join('')}
    </div>
  </div>`;
}

function pvValue(v){
  if(v===null)return'<span class="pv-card-val null">null</span>';
  if(typeof v==='boolean')return`<span class="pv-card-val bool">${v}</span>`;
  if(typeof v==='number')return`<span class="pv-card-val num">${v}</span>`;
  if(typeof v==='string'){
    if(isImgUrl(v))return`<img src="${esc(v)}" style="max-width:100%;border-radius:6px;margin-top:4px" alt="">`;
    if(isVidUrl(v))return`<video controls style="max-width:100%;border-radius:6px;margin-top:4px" src="${esc(v)}"></video>`;
    if(isAudUrl(v))return`<audio controls style="width:100%;margin-top:4px" src="${esc(v)}"></audio>`;
    if(isUrl(v))return`<span class="pv-card-val url"><a href="${esc(v)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">${esc(v)}</a></span>`;
    return`<span class="pv-card-val">${esc(v)}</span>`;
  }
  if(Array.isArray(v))return`<span class="pv-card-val">[${v.length} items]</span>`;
  if(typeof v==='object')return`<span class="pv-card-val">{${Object.keys(v).length} keys}</span>`;
  return`<span class="pv-card-val">${esc(String(v))}</span>`;
}

/* ── Execute ──────────── */
async function execute(ev,ci,ei,isAll){
  ev.preventDefault();
  const prefix=isAll?'a':'';
  const key=prefix+ci+'-'+ei;
  const btn=ev.target.querySelector('.btn-run');
  const resp=$('resp-'+key),rc=$('rc-'+key),rj=$('rj-'+key),rr=$('rr-'+key),
        rdot=$('rdot-'+key),rtxt=$('rtxt-'+key);
  const ep=DATA.categories[ci].items[ei],method=(ep.method||'GET').toUpperCase();

  btn.classList.add('loading');btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Ejecutando…';
  resp.classList.add('open');
  if(rc)rc.innerHTML='';if(rj)rj.innerHTML='';if(rr)rr.innerHTML='';

  const url=buildUrl(ci,ei,isAll);
  const urlText=$('url-'+key)?.querySelector('.url-text');
  if(urlText)urlText.textContent=url;

  const t0=performance.now();
  try{
    const res=await fetch(url);
    const ms=Math.round(performance.now()-t0),ct=res.headers.get('content-type')||'',ok=res.ok;
    rdot.className='resp-dot'+(ok?'':' err');
    rtxt.textContent='HTTP '+res.status+' · '+ms+'ms';
    const now=new Date();
    REQ_LOG.push({url,status:res.status,ms,method,ip:getIp(),
      ts:pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds()),err:!ok});

    // NUEVO: push al historial persistente
    HISTORY.push({
      id:Date.now()+Math.random(),
      url,
      status:res.status,
      ms,
      method,
      time:now.toLocaleString(),
      err:!ok
    });
    saveHistory();

    let rawText='',jsonData=null;

    if(ct.includes('application/json')){
      const raw=await res.text();rawText=raw;
      try{jsonData=JSON.parse(raw);lastResp[key]=jsonData;}
      catch{jsonData=null;}
    }else if(ct.includes('text/html')){
      rawText=await res.text();
    }else if(ct.includes('image/')){
      const blob=await res.blob();
      const objUrl=URL.createObjectURL(blob);
      if(rc)rc.innerHTML=`<div class="pv-wrap"><span class="pv-badge ok">Imagen · ${ct.split('/')[1]}</span><img class="pv-img" src="${objUrl}" alt="img"></div>`;
      if(rj)rj.textContent='(respuesta binaria — ver pestaña Preview)';
      if(rr)rr.textContent='(respuesta binaria — ver pestaña Preview)';
    }else if(ct.includes('video/')){
      const blob=await res.blob();
      const objUrl=URL.createObjectURL(blob);
      if(rc)rc.innerHTML=`<div class="pv-wrap"><span class="pv-badge ok">Video</span><video class="pv-video" controls src="${objUrl}"></video></div>`;
      if(rj)rj.textContent='(respuesta binaria — ver pestaña Preview)';
      if(rr)rr.textContent='(respuesta binaria — ver pestaña Preview)';
    }else if(ct.includes('audio/')){
      const blob=await res.blob();
      const objUrl=URL.createObjectURL(blob);
      if(rc)rc.innerHTML=`<div class="pv-wrap"><span class="pv-badge ok">Audio</span><audio class="pv-audio" controls src="${objUrl}"></audio></div>`;
      if(rj)rj.textContent='(respuesta binaria — ver pestaña Preview)';
      if(rr)rr.textContent='(respuesta binaria — ver pestaña Preview)';
    }else{
      rawText=await res.text();
    }

    if(rc && !rc.innerHTML.trim()){
      rc.innerHTML=buildPreview(jsonData,rawText,ct,ok);
    }

    if(rj){
      if(jsonData!==null)rj.innerHTML=hl(JSON.stringify(jsonData,null,2));
      else if(ct.includes('application/json')&&rawText)rj.textContent=rawText;
      else rj.innerHTML='<span style="color:var(--t3)">(no es JSON)</span>';
    }

    if(rr){
      rr.textContent=rawText||'(vacío)';
    }

    if(ct.includes('application/json'))switchRespTab(key,'json');
    else if(ct.includes('image/')||ct.includes('video/')||ct.includes('audio/'))switchRespTab(key,'preview');
    else switchRespTab(key,'preview');

    const lineCount=rawText?rawText.split('\n').length:0;
    rtxt.textContent='HTTP '+res.status+' · '+ms+'ms'+(lineCount?' · '+lineCount+' líneas':'');

    toast((ok?'✓':'✗')+' HTTP '+res.status+' · '+ms+'ms');
  }catch(err){
    rdot.className='resp-dot err';rtxt.textContent='Network Error';
    if(rc)rc.innerHTML=`<div class="pv-empty"><i class="fas fa-triangle-exclamation" style="font-size:24px;color:var(--acc3);display:block;margin-bottom:8px"></i><span style="color:var(--acc3)">Network Error: ${esc(err.message)}</span></div>`;
    if(rj)rj.textContent='Network Error: '+err.message;
    if(rr)rr.textContent='Network Error: '+err.message;
    REQ_LOG.push({url,status:'ERR',ms:0,method,ip:getIp(),ts:'--:--:--',err:true});
    HISTORY.push({id:Date.now()+Math.random(),url,status:'ERR',ms:0,method,time:new Date().toLocaleString(),err:true});
    saveHistory();
    toast('⚠ Error de red');
  }finally{
    btn.classList.remove('loading');btn.innerHTML='<i class="fas fa-play"></i> Execute';
  }
}

/* ── Response actions ─── */
window.copyResp=function(key){
  const txt=$('rr-'+key)?.textContent||$('rc-'+key)?.textContent||'';
  navigator.clipboard.writeText(txt);toast('Copiado ✓');
};
window.copyRespJson=function(key){
  const d=lastResp[key];
  if(!d){toast('Sin datos JSON');return;}
  navigator.clipboard.writeText(JSON.stringify(d,null,2));toast('JSON copiado ✓');
};
window.dlResp=function(key){
  const d=lastResp[key];if(!d){toast('Sin datos JSON');return;}
  const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'})),download:'resp-'+key+'.json'});
  a.click();toast('Descargado ✓');
};
window.clearResp=function(key){
  $('resp-'+key)?.classList.remove('open');
  const rc=$('rc-'+key),rj=$('rj-'+key),rr=$('rr-'+key);
  if(rc)rc.innerHTML='';if(rj)rj.innerHTML='';if(rr)rr.innerHTML='';
  delete lastResp[key];
};