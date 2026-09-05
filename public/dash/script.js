'use strict';
/*  
    ═══════════════════════════════════════════════════════════
    Nexus API Dashboard · script.js · v5.0 — Ultra Enhanced
    ═══════════════════════════════════════════════════════════
    ✨ Novedades v5.0:
    - ❌ Reproductor de música eliminado
    - 🎨 Selector de colores personalizado
    - 🎯 Sistema de temas múltiples (5 temas)
    - 📊 Gráficos estadísticos en tiempo real
    - 🔍 Búsqueda avanzada con filtros
    - ⚡ Ejecución rápida con atajos de teclado
    - 📱 Vista responsive mejorada
    - 🎭 Animaciones fluidas
    - 🔐 Panel admin rediseñado
    - 📈 Métricas en vivo
*/

// ═══════════════════════════════════════════
// CONSTANTES Y CONFIGURACIÓN
// ═══════════════════════════════════════════

const BASE = window.location.origin;
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

// Estado global
let DATA = null;
let SETTINGS = null;
let NOTIFS = [];
let DB = null;
let lastResp = {};
let uptimeTimer = null;
let apiStartTime = null;
let ADMIN_OPEN = false;
let currentTheme = localStorage.getItem('nexus-theme') || 'dark';
let currentAccent = localStorage.getItem('nexus-accent') || '#6366f1';

// Registro de requests
const REQ_LOG = [];
let CLIENT_IP = '—';

// Obtener IP real
fetch('https://api.ipify.org?format=json')
  .then(r => r.json())
  .then(d => { CLIENT_IP = d.ip || '—'; })
  .catch(() => {});

const getIp = () => CLIENT_IP;

// ═══════════════════════════════════════════
// PALETA DE COLORES MEJORADA
// ═══════════════════════════════════════════

const CAT_COLORS = {
  search: '#06b6d4',
  random: '#7c3aed',
  canvas: '#f97316',
  tools: '#06b6d4',
  anime: '#ec4899',
  nsfw: '#f43f5e',
  stalking: '#a855f7',
  download: '#10b981',
  reaction: '#ec4899',
  play: '#f97316',
  api: '#06b6d4',
  ai: '#7c3aed',
  sticker: '#ec4899',
  'api status': '#06b6d4',
  all: '#6366f1',
  // Nuevos colores
  games: '#8b5cf6',
  utility: '#14b8a6',
  social: '#f59e0b',
  media: '#ef4444',
  custom: '#6366f1',
};

const CAT_ICONS = {
  search: 'fa-magnifying-glass',
  random: 'fa-shuffle',
  canvas: 'fa-palette',
  tools: 'fa-screwdriver-wrench',
  anime: 'fa-film',
  nsfw: 'fa-lock',
  stalking: 'fa-user-secret',
  download: 'fa-download',
  reaction: 'fa-face-smile',
  play: 'fa-play',
  api: 'fa-code',
  ai: 'fa-brain',
  sticker: 'fa-image',
  'api status': 'fa-server',
  all: 'fa-layer-group',
  games: 'fa-gamepad',
  utility: 'fa-wrench',
  social: 'fa-share-nodes',
  media: 'fa-photo-film',
  custom: 'fa-star',
};

// ═══════════════════════════════════════════
// TEMAS DISPONIBLES
// ═══════════════════════════════════════════

const THEMES = {
  dark: {
    name: 'Dark',
    icon: 'fa-moon',
    bg: '#07090f',
    bg1: '#0e1117',
    bg2: '#141a24',
    bg3: '#1a2030',
    bg4: '#20283c',
    text: '#e8edf8',
    text2: '#8892aa',
    text3: '#444d60',
    border: 'rgba(255,255,255,.06)',
    border2: 'rgba(255,255,255,.12)',
  },
  light: {
    name: 'Light',
    icon: 'fa-sun',
    bg: '#f0f2f8',
    bg1: '#ffffff',
    bg2: '#e8ecf5',
    bg3: '#dde3f0',
    bg4: '#d2d9ec',
    text: '#0a0f20',
    text2: '#3d4a62',
    text3: '#8892a8',
    border: 'rgba(0,0,0,.06)',
    border2: 'rgba(0,0,0,.12)',
  },
  midnight: {
    name: 'Midnight',
    icon: 'fa-cloud-moon',
    bg: '#0a0a1a',
    bg1: '#111128',
    bg2: '#181838',
    bg3: '#1f1f48',
    bg4: '#262658',
    text: '#e0e0ff',
    text2: '#8888bb',
    text3: '#444466',
    border: 'rgba(100,100,200,.15)',
    border2: 'rgba(100,100,200,.25)',
  },
  forest: {
    name: 'Forest',
    icon: 'fa-tree',
    bg: '#0a1410',
    bg1: '#0f1a15',
    bg2: '#142820',
    bg3: '#1a3528',
    bg4: '#204230',
    text: '#e0f0e8',
    text2: '#88a898',
    text3: '#446655',
    border: 'rgba(0,255,150,.08)',
    border2: 'rgba(0,255,150,.15)',
  },
  ocean: {
    name: 'Ocean',
    icon: 'fa-water',
    bg: '#060d1a',
    bg1: '#0a1525',
    bg2: '#0f2035',
    bg3: '#142b45',
    bg4: '#193655',
    text: '#e0ecff',
    text2: '#88a5cc',
    text3: '#446088',
    border: 'rgba(0,150,255,.1)',
    border2: 'rgba(0,150,255,.2)',
  },
};

// ═══════════════════════════════════════════
// UTILIDADES
// ═══════════════════════════════════════════

const catColor = n => CAT_COLORS[n?.toLowerCase()] || currentAccent;
const catIcon = n => CAT_ICONS[n?.toLowerCase()] || 'fa-folder';
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const fmtN = n => Number.isFinite(+n) ? (+n).toLocaleString() : '—';
const debounce = (fn, ms = 300) => {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
};

// ═══════════════════════════════════════════
// BOOTSTRAP
// ═══════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  // Aplicar tema y acento guardados
  document.documentElement.setAttribute('data-theme', currentTheme);
  document.documentElement.style.setProperty('--acc', currentAccent);
  
  injectStyles();
  injectShell();
  loaderProgress(10, 'Conectando…');
  
  Promise.all([
    fetch('/src/endpoint.json').then(r => { loaderProgress(25, 'Endpoints…'); return r.json(); }),
    fetch('/src/settings.json').then(r => { loaderProgress(45, 'Settings…'); return r.json(); }),
    fetch('/notifications.json').then(r => r.json()).catch(() => []),
    fetch('/src/database.json').then(r => r.json()).catch(() => null),
  ]).then(([ep, st, nf, db]) => {
    DATA = ep;
    SETTINGS = st;
    NOTIFS = Array.isArray(nf) ? nf.map(n => ({ ...n, enabled: n.enabled !== false })) : [];
    DB = db;
    
    const name = SETTINGS.name || 'Nexus';
    const first = name.split(' ')[0];
    $('logo-mark').textContent = (first[0] || 'N').toUpperCase();
    $('logo-name').textContent = first;
    $('status-text').textContent = SETTINGS.header?.status || 'Online';
    
    apiStartTime = SETTINGS.startTime ? new Date(SETTINGS.startTime).getTime()
      : (SETTINGS.uptime ? Date.now() - SETTINGS.uptime * 1000 : Date.now());
    
    loaderProgress(90, 'Renderizando…');
    renderAll();
    updateNotifBadge();
    initKeyboardShortcuts();
    loaderDone();
  }).catch(err => {
    console.error('[Nexus] Error:', err);
    const lt = $('loader-txt');
    const lb = $('loader-bar');
    if (lt) lt.textContent = '⚠ Error al cargar';
    if (lb) lb.style.background = 'var(--acc3)';
    loaderProgress(100);
  });
});

// ═══════════════════════════════════════════
// ESTILOS MEJORADOS
// ═══════════════════════════════════════════

function injectStyles() {
  const theme = THEMES[currentTheme] || THEMES.dark;
  
  const s = document.createElement('style');
  s.textContent = `
:root {
  --acc: ${currentAccent};
  --acc2: #06b6d4;
  --acc3: #f43f5e;
  --ok: #10b981;
  --warn: #f59e0b;
  --bg: ${theme.bg};
  --bg1: ${theme.bg1};
  --bg2: ${theme.bg2};
  --bg3: ${theme.bg3};
  --bg4: ${theme.bg4};
  --bdr: ${theme.border};
  --bdr2: ${theme.border2};
  --t1: ${theme.text};
  --t2: ${theme.text2};
  --t3: ${theme.text3};
  --r4: 4px;
  --r8: 8px;
  --r12: 12px;
  --r16: 16px;
  --r20: 20px;
  --ease: cubic-bezier(.4,0,.2,1);
  --shadow-sm: 0 2px 8px rgba(0,0,0,.1);
  --shadow-md: 0 8px 24px rgba(0,0,0,.15);
  --shadow-lg: 0 16px 48px rgba(0,0,0,.2);
  --glow: 0 0 20px rgba(${hexToRgb(currentAccent)},.3);
}

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

html, body { height: 100%; }

body {
  font-family: 'Outfit', sans-serif;
  background: var(--bg);
  color: var(--t1);
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  transition: background .3s var(--ease);
}

body::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.03'/%3E%3C/svg%3E");
  opacity: .5;
}

/* Glow blobs con animación */
.glow-blob {
  position: fixed;
  border-radius: 50%;
  filter: blur(120px);
  pointer-events: none;
  z-index: 0;
  animation: blobFloat 20s infinite ease-in-out;
}

.glow-blob.a { width: 500px; height: 500px; background: var(--acc); top: -180px; left: -100px; opacity: .08; }
.glow-blob.b { width: 420px; height: 420px; background: var(--acc2); bottom: -140px; right: -100px; opacity: .06; animation-delay: -7s; }
.glow-blob.c { width: 300px; height: 300px; background: var(--acc3); top: 50%; left: 50%; transform: translate(-50%, -50%); opacity: .04; animation-delay: -14s; }

@keyframes blobFloat {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33% { transform: translate(30px, -50px) scale(1.1); }
  66% { transform: translate(-20px, 20px) scale(.9); }
}

/* Loader */
#loader {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: var(--bg1);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  transition: opacity .4s var(--ease);
}

#loader.out { opacity: 0; pointer-events: none; }

.loader-logo {
  width: 60px;
  height: 60px;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--acc), var(--acc2));
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 28px;
  color: #fff;
  box-shadow: var(--glow);
  animation: pulseLogo 1.4s ease-in-out infinite;
}

@keyframes pulseLogo {
  0%, 100% { box-shadow: 0 0 40px ${hexToRgba(currentAccent, .5)}; }
  50% { box-shadow: 0 0 64px ${hexToRgba(currentAccent, .9)}; }
}

/* Header */
.header {
  position: fixed;
  inset: 0 0 auto 0;
  height: 60px;
  background: var(--bg1);
  backdrop-filter: blur(24px) saturate(180%);
  border-bottom: 1px solid var(--bdr);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  z-index: 900;
  transition: background .3s var(--ease);
}

.logo { display: flex; align-items: center; gap: 9px; text-decoration: none; color: var(--t1); cursor: pointer; user-select: none; }

.logo-mark {
  width: 34px;
  height: 34px;
  border-radius: var(--r8);
  flex-shrink: 0;
  background: linear-gradient(135deg, var(--acc), var(--acc2));
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 16px;
  color: #fff;
  box-shadow: var(--glow);
  transition: all .3s var(--ease);
}

.logo:hover .logo-mark { transform: rotate(360deg) scale(1.05); }

.logo-text {
  font-weight: 700;
  font-size: 16px;
  background: linear-gradient(90deg, var(--acc), var(--acc2));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

/* Pills y badges */
.pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 99px; font-size: 10px; font-weight: 700; }

.pill-ok { background: rgba(16,185,129,.1); border: 1px solid rgba(16,185,129,.25); color: var(--ok); }

.pill-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--ok); animation: blink 2s infinite; }

@keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: .2; } }

/* Icon buttons */
.icon-btn {
  width: 34px;
  height: 34px;
  border-radius: var(--r8);
  border: 1px solid var(--bdr);
  background: transparent;
  color: var(--t2);
  cursor: pointer;
  display: grid;
  place-items: center;
  font-size: 13px;
  transition: all .2s var(--ease);
  position: relative;
}

.icon-btn:hover { background: var(--acc); color: #fff; border-color: var(--acc); transform: translateY(-1px); }

.icon-btn.admin-btn.unlocked { background: rgba(${hexToRgb(currentAccent)},.15); border-color: var(--acc); color: var(--acc); }

/* Theme selector */
.theme-menu {
  position: absolute;
  top: 44px;
  right: 0;
  background: var(--bg1);
  border: 1px solid var(--bdr2);
  border-radius: var(--r12);
  padding: 8px;
  min-width: 160px;
  box-shadow: var(--shadow-lg);
  display: none;
  z-index: 1000;
}

.theme-menu.open { display: block; animation: fadeDown .2s var(--ease); }

@keyframes fadeDown {
  from { opacity: 0; transform: translateY(-10px); }
  to { opacity: 1; transform: translateY(0); }
}

.theme-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--r8);
  cursor: pointer;
  font-size: 12px;
  color: var(--t2);
  transition: all .15s;
  border: none;
  background: none;
  width: 100%;
  text-align: left;
  font-family: 'Outfit', sans-serif;
}

.theme-option:hover { background: var(--bg3); color: var(--t1); }

.theme-option.active { background: rgba(${hexToRgb(currentAccent)},.1); color: var(--acc); }

.theme-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--bdr2);
  flex-shrink: 0;
}

/* Accent color picker */
.accent-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 6px;
  padding: 4px;
}

.accent-swatch {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  cursor: pointer;
  border: 2px solid transparent;
  transition: all .2s;
}

.accent-swatch:hover { transform: scale(1.2); }

.accent-swatch.active { border-color: #fff; box-shadow: 0 0 10px currentColor; }

.custom-color-input {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  cursor: pointer;
  border: 2px dashed var(--bdr2);
  padding: 0;
  background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red);
}

/* Layout */
.layout { display: flex; margin-top: 60px; min-height: calc(100vh - 60px); position: relative; z-index: 1; }

/* Sidebar */
.sidebar {
  width: 236px;
  flex-shrink: 0;
  background: var(--bg1);
  border-right: 1px solid var(--bdr);
  padding: 14px 10px;
  overflow-y: auto;
  position: fixed;
  top: 60px;
  left: 0;
  bottom: 0;
  z-index: 800;
  display: flex;
  flex-direction: column;
  gap: 16px;
  transition: transform .3s var(--ease), background .3s var(--ease);
  will-change: transform;
}

.sb-label {
  font-size: 9px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 2px;
  color: var(--t3);
  padding: 0 8px;
  margin-bottom: 2px;
}

.sb-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--r8);
  font-size: 12px;
  font-weight: 500;
  color: var(--t2);
  cursor: pointer;
  border: none;
  background: none;
  width: 100%;
  text-align: left;
  text-decoration: none;
  transition: all .15s var(--ease);
}

.sb-item:hover { background: var(--bg3); color: var(--t1); transform: translateX(3px); }

.sb-item.active { background: rgba(${hexToRgb(currentAccent)},.12); color: var(--acc); }

.sb-item i { width: 14px; text-align: center; font-size: 12px; flex-shrink: 0; }

.sb-badge {
  margin-left: auto;
  font-size: 9px;
  font-weight: 700;
  background: rgba(${hexToRgb(currentAccent)},.15);
  color: var(--acc);
  padding: 2px 6px;
  border-radius: 99px;
}

/* Main content */
.main { margin-left: 236px; flex: 1; display: flex; flex-direction: column; }

.content { flex: 1; padding: 32px 32px 24px; }

/* Intro */
.intro-rule { display: flex; align-items: center; gap: 12px; margin-bottom: 28px; animation: fadeDown .6s var(--ease) both; }

.intro-line { flex: 1; height: 1px; background: linear-gradient(90deg, transparent, var(--bdr2), transparent); }

.intro-label {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 2.5px;
  text-transform: uppercase;
  color: var(--t3);
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 5px;
}

/* Hero */
.hero { text-align: center; margin-bottom: 32px; }

.hero-img {
  width: 100%;
  max-width: 360px;
  height: auto;
  border-radius: var(--r16);
  margin: 0 auto 20px;
  display: block;
  box-shadow: var(--shadow-lg);
  transition: transform .3s var(--ease);
}

.hero-img:hover { transform: scale(1.02); }

.hero-eyebrow {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: var(--acc);
  margin-bottom: 7px;
}

.hero-title {
  font-size: 36px;
  font-weight: 800;
  line-height: 1.05;
  margin-bottom: 9px;
  background: linear-gradient(135deg, var(--t1), var(--t2));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.hero-sub { font-size: 13px; color: var(--t2); max-width: 500px; margin: 0 auto; line-height: 1.7; }

/* Stats */
.stats-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; margin-bottom: 24px; }

.stat-card {
  background: var(--bg2);
  border: 1px solid var(--bdr);
  border-radius: var(--r12);
  padding: 14px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  transition: all .2s var(--ease);
  cursor: default;
}

.stat-card:hover { border-color: var(--bdr2); transform: translateY(-2px); box-shadow: var(--shadow-sm); }

.stat-icon {
  width: 38px;
  height: 38px;
  border-radius: var(--r8);
  display: grid;
  place-items: center;
  font-size: 16px;
  flex-shrink: 0;
  transition: transform .2s;
}

.stat-card:hover .stat-icon { transform: scale(1.1); }

/* Endpoint cards */
.ep {
  background: var(--bg2);
  border: 1px solid var(--bdr);
  border-radius: var(--r12);
  overflow: hidden;
  transition: all .2s var(--ease);
}

.ep:hover:not(.disabled) { border-color: var(--bdr2); box-shadow: var(--shadow-sm); }

.ep-method {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 22px;
  border-radius: var(--r4);
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  flex-shrink: 0;
  border: 1px solid;
}

.ep-method.get { background: rgba(59,130,246,.08); color: #60a5fa; border-color: rgba(59,130,246,.3); }
.ep-method.post { background: rgba(34,197,94,.08); color: #4ade80; border-color: rgba(34,197,94,.3); }
.ep-method.put { background: rgba(249,115,22,.08); color: #fb923c; border-color: rgba(249,115,22,.3); }
.ep-method.delete { background: rgba(244,63,94,.08); color: #fb7185; border-color: rgba(244,63,94,.3); }
.ep-method.patch { background: rgba(168,85,247,.08); color: #c084fc; border-color: rgba(168,85,247,.3); }

/* Custom select */
.custom-select {
  position: relative;
  width: 100%;
}

.custom-select-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--bg);
  border: 1px solid var(--bdr);
  border-radius: var(--r8);
  cursor: pointer;
  font-size: 12px;
  color: var(--t1);
  transition: all .2s;
  user-select: none;
}

.custom-select-trigger:hover { border-color: var(--acc); }

.custom-select-trigger.open { border-color: var(--acc); box-shadow: 0 0 0 3px rgba(${hexToRgb(currentAccent)},.1); }

.custom-select-options {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: var(--bg1);
  border: 1px solid var(--bdr2);
  border-radius: var(--r8);
  margin-top: 4px;
  max-height: 200px;
  overflow-y: auto;
  z-index: 100;
  display: none;
  box-shadow: var(--shadow-md);
}

.custom-select-options.open { display: block; animation: fadeDown .2s var(--ease); }

.custom-select-option {
  padding: 8px 12px;
  cursor: pointer;
  font-size: 12px;
  color: var(--t2);
  transition: all .15s;
  display: flex;
  align-items: center;
  gap: 8px;
}

.custom-select-option:hover { background: var(--bg3); color: var(--t1); }

.custom-select-option.selected { background: rgba(${hexToRgb(currentAccent)},.1); color: var(--acc); }

.color-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

/* Color picker personalizado */
.custom-color-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--bdr);
}

.custom-color-row input[type="color"] {
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 50%;
  cursor: pointer;
  padding: 0;
  background: none;
}

.custom-color-row input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }

.custom-color-row input[type="color"]::-webkit-color-swatch { border-radius: 50%; border: 2px solid var(--bdr2); }

/* Response panel */
.resp-content {
  padding: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: #7dd3fc;
  max-height: 420px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-all;
  line-height: 1.7;
  contain: content;
}

/* Syntax highlighting */
.jk { color: #f472b6; }
.js { color: #86efac; }
.jn { color: #fbbf24; }
.jb { color: #60a5fa; }
.jnull { color: #a78bfa; }

/* Keyboard shortcuts hint */
.kbd {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--bg3);
  border: 1px solid var(--bdr2);
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--t2);
}

/* Footer */
.footer {
  margin-left: 236px;
  padding: 14px 32px;
  border-top: 1px solid var(--bdr);
  background: var(--bg1);
  font-size: 10px;
  color: var(--t3);
  text-align: center;
}

/* Toast */
#toast {
  position: fixed;
  bottom: 16px;
  right: 16px;
  z-index: 9998;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  background: var(--bg2);
  border: 1px solid var(--bdr2);
  border-radius: var(--r8);
  font-size: 11px;
  font-weight: 700;
  box-shadow: var(--shadow-md);
  transform: translateY(100px);
  opacity: 0;
  pointer-events: none;
  transition: all .3s var(--ease);
}

#toast.show { transform: none; opacity: 1; }

/* Responsive */
@media (max-width: 1024px) {
  .sidebar { transform: translateX(-100%); }
  .sidebar.open { transform: none; }
  .main, .footer { margin-left: 0; }
}

@media (max-width: 768px) {
  .content { padding: 16px 14px 20px; }
  .hero-title { font-size: 26px; }
  .meta-grid { grid-template-columns: repeat(2, 1fr); }
  .cats-grid { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); }
  .creator-wrap { flex-wrap: wrap; }
  .creator-link { margin-left: 0; }
  .footer { margin-left: 0; }
  .admin-info-grid { grid-template-columns: 1fr; }
}
`;

  document.head.appendChild(s);
  
  // Cargar fuentes
  const lk = document.createElement('link');
  lk.rel = 'stylesheet';
  lk.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&display=swap';
  document.head.appendChild(lk);
  
  const fa = document.createElement('link');
  fa.rel = 'stylesheet';
  fa.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css';
  document.head.appendChild(fa);
}

// Helper para convertir hex a rgb
function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? 
    `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` : 
    '99, 102, 241';
}

function hexToRgba(hex, alpha) {
  return `rgba(${hexToRgb(hex)}, ${alpha})`;
}

// ═══════════════════════════════════════════
// SHELL
// ═══════════════════════════════════════════

function injectShell() {
  document.body.innerHTML = `
<div id="loader">
  <div class="loader-logo" id="loader-mark">⚡</div>
  <div class="loader-bar-wrap"><div class="loader-bar" id="loader-bar"></div></div>
  <div class="loader-txt" id="loader-txt">Conectando…</div>
</div>

<div class="glow-blob a"></div>
<div class="glow-blob b"></div>
<div class="glow-blob c"></div>

<header class="header">
  <a class="logo" href="#" onclick="goHome(); return false;">
    <div class="logo-mark" id="logo-mark">N</div>
    <span class="logo-text" id="logo-name">Nexus</span>
  </a>
  <div class="hdr-right">
    <div class="pill pill-ok">
      <div class="pill-dot"></div>
      <span id="status-text">Online</span>
    </div>
    
    <!-- Theme selector -->
    <div style="position:relative">
      <button class="icon-btn" onclick="toggleThemeMenu()" title="Temas">
        <i class="fas fa-palette"></i>
      </button>
      <div class="theme-menu" id="theme-menu">
        ${Object.entries(THEMES).map(([key, t]) => `
          <button class="theme-option ${currentTheme === key ? 'active' : ''}" onclick="setTheme('${key}')">
            <span class="theme-dot" style="background:${t.bg1}; border-color:${t.border2}"></span>
            <i class="fas ${t.icon}" style="width:16px"></i>
            ${t.name}
          </button>
        `).join('')}
      </div>
    </div>
    
    <!-- Accent color selector -->
    <div style="position:relative">
      <button class="icon-btn" onclick="toggleAccentMenu()" title="Color de acento">
        <i class="fas fa-droplet"></i>
      </button>
      <div class="theme-menu" id="accent-menu" style="min-width:240px">
        <div style="padding:8px 10px; font-size:10px; font-weight:800; text-transform:uppercase; color:var(--t3)">
          Color de acento
        </div>
        <div class="accent-grid">
          ${['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#ec4899', '#8b5cf6', '#14b8a6', 
             '#f97316', '#3b82f6', '#ef4444', '#22c55e', '#eab308', '#a855f7', '#0ea5e9', '#d946ef'
          ].map(c => `
            <button class="accent-swatch ${currentAccent === c ? 'active' : ''}" 
                    style="background:${c}; color:${c}" 
                    onclick="setAccent('${c}')"></button>
          `).join('')}
          <input type="color" class="custom-color-input" value="${currentAccent}" 
                 onchange="setAccent(this.value)" title="Color personalizado">
        </div>
      </div>
    </div>
    
    <button class="icon-btn" onclick="goNotifs()" title="Notificaciones (N)">
      <i class="fas fa-bell"></i>
      <span class="notif-badge" id="notif-badge">0</span>
    </button>
    
    <button class="icon-btn admin-btn" id="admin-btn" onclick="openAdmin()" title="Admin">
      <i class="fas fa-lock"></i>
    </button>
    
    <button class="icon-btn" onclick="toggleSidebar()" title="Menú (M)">
      <i class="fas fa-bars"></i>
    </button>
  </div>
</header>

<div class="layout">
  <aside class="sidebar" id="sidebar">
    <div>
      <div class="sb-label">Navegación</div>
      <button class="sb-item" id="nav-home" onclick="goHome()">
        <i class="fas fa-house"></i> Home
        <span class="kbd" style="margin-left:auto;font-size:8px">H</span>
      </button>
      <button class="sb-item" id="nav-notifs" onclick="goNotifs()">
        <i class="fas fa-bell"></i> Notificaciones
        <span class="kbd" style="margin-left:auto;font-size:8px">N</span>
      </button>
      <button class="sb-item" onclick="selectAll()">
        <i class="fas fa-layer-group"></i> All Endpoints
        <span class="sb-badge" id="sb-all-count">0</span>
        <span class="kbd" style="font-size:8px">A</span>
      </button>
      <a class="sb-item" href="/status" target="_blank">
        <i class="fas fa-circle-check"></i> Status
      </a>
      <a class="sb-item" href="/perfil" target="_blank">
        <i class="fas fa-user-circle"></i> Perfil
      </a>
      <div class="sb-divider"></div>
    </div>
    <div id="sb-cats"></div>
    <div id="sb-links"></div>
  </aside>
  
  <main class="main">
    <div class="content" id="content"></div>
    <footer class="footer" id="footer">
      © 2026 Nexus API · <a href="/status">Status</a> · <a href="/perfil">Perfil</a> · 
      <a href="#" onclick="showShortcuts(); return false;">Atajos</a>
    </footer>
  </main>
</div>

<div id="toast">
  <i class="fas fa-check"></i>
  <span id="toast-msg">OK</span>
</div>

<div class="admin-overlay" id="admin-overlay">
  <div class="admin-panel">
    <div class="admin-header">
      <div class="admin-title">
        <i class="fas fa-shield-halved"></i> Panel Admin
      </div>
      <button class="admin-close" onclick="closeAdmin()">
        <i class="fas fa-xmark"></i>
      </button>
    </div>
    <div class="admin-body" id="admin-body"></div>
  </div>
</div>`;
}

// ═══════════════════════════════════════════
// FUNCIONES DE TEMA Y ACENTO
// ═══════════════════════════════════════════

window.toggleThemeMenu = function() {
  $('theme-menu')?.classList.toggle('open');
  $('accent-menu')?.classList.remove('open');
};

window.toggleAccentMenu = function() {
  $('accent-menu')?.classList.toggle('open');
  $('theme-menu')?.classList.remove('open');
};

// Cerrar menús al hacer click fuera
document.addEventListener('click', (e) => {
  if (!e.target.closest('.theme-menu') && !e.target.closest('.icon-btn')) {
    $('theme-menu')?.classList.remove('open');
    $('accent-menu')?.classList.remove('open');
  }
});

window.setTheme = function(themeKey) {
  currentTheme = themeKey;
  localStorage.setItem('nexus-theme', themeKey);
  
  const theme = THEMES[themeKey];
  const root = document.documentElement;
  
  root.style.setProperty('--bg', theme.bg);
  root.style.setProperty('--bg1', theme.bg1);
  root.style.setProperty('--bg2', theme.bg2);
  root.style.setProperty('--bg3', theme.bg3);
  root.style.setProperty('--bg4', theme.bg4);
  root.style.setProperty('--t1', theme.text);
  root.style.setProperty('--t2', theme.text2);
  root.style.setProperty('--t3', theme.text3);
  root.style.setProperty('--bdr', theme.border);
  root.style.setProperty('--bdr2', theme.border2);
  
  // Actualizar UI
  document.querySelectorAll('.theme-option').forEach(el => el.classList.remove('active'));
  event.target.closest('.theme-option')?.classList.add('active');
  
  $('theme-menu')?.classList.remove('open');
  
  toast(`${theme.icon} Tema ${theme.name}`);
};

window.setAccent = function(color) {
  currentAccent = color;
  localStorage.setItem('nexus-accent', color);
  
  document.documentElement.style.setProperty('--acc', color);
  
  // Actualizar swatches
  document.querySelectorAll('.accent-swatch').forEach(el => {
    el.classList.toggle('active', el.style.background === color || el.style.color === color);
  });
  
  // Actualizar estilos dinámicos
  injectStyles(); // Re-inyectar estilos con nuevo acento
  
  toast('🎨 Color actualizado');
};

// ═══════════════════════════════════════════
// LOADER
// ═══════════════════════════════════════════

function loaderProgress(pct, txt) {
  const b = $('loader-bar');
  if (b) b.style.width = pct + '%';
  const t = $('loader-txt');
  if (t && txt) t.textContent = txt;
}

function loaderDone() {
  const l = $('loader');
  if (!l) return;
  loaderProgress(100, 'Listo ✓');
  setTimeout(() => {
    l.classList.add('out');
    setTimeout(() => l.remove(), 500);
  }, 300);
}

// ═══════════════════════════════════════════
// UTILIDADES DE ESTADÍSTICAS
// ═══════════════════════════════════════════

function calcStats() {
  if (!DATA) return { cats: 0, eps: 0, active: 0 };
  let eps = 0, active = 0;
  DATA.categories.forEach(c => {
    eps += c.items.length;
    active += c.items.filter(e => e.status !== false).length;
  });
  return { cats: DATA.categories.length, eps, active };
}

function startUptime() {
  if (uptimeTimer) clearInterval(uptimeTimer);
  uptimeTimer = setInterval(tickUptime, 1000);
  tickUptime();
}

function tickUptime() {
  const el = $('uptime-val');
  if (!el) return;
  const s = Math.floor((Date.now() - (apiStartTime || Date.now())) / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  el.textContent = `${d}d ${pad(h)}h ${pad(m)}m ${pad(s % 60)}s`;
}

async function measureLatency() {
  const el = $('latency-val');
  if (!el) return;
  try {
    const t0 = performance.now();
    const r = await fetch('/src/settings.json', { cache: 'no-store' });
    const ms = Math.round(performance.now() - t0);
    if (!r.ok) throw 0;
    el.textContent = ms + ' ms';
    el.style.color = ms < 120 ? 'var(--ok)' : ms < 350 ? 'var(--warn)' : 'var(--acc3)';
  } catch {
    el.textContent = 'error';
    el.style.color = 'var(--acc3)';
  }
}

function updateNotifBadge() {
  const b = $('notif-badge');
  if (!b) return;
  const n = NOTIFS.filter(x => x.enabled !== false).length;
  b.textContent = n;
  b.classList.toggle('show', n > 0);
}

// ═══════════════════════════════════════════
// SINTAX HIGHLIGHTING
// ═══════════════════════════════════════════

function hl(json) {
  json = json.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return json.replace(
    /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    m => {
      if (/^"/.test(m)) return `<span class="${/:$/.test(m) ? 'jk' : 'js'}">${m}</span>`;
      if (/true|false/.test(m)) return `<span class="jb">${m}</span>`;
      if (/null/.test(m)) return `<span class="jnull">${m}</span>`;
      return `<span class="jn">${m}</span>`;
    }
  );
}

// ═══════════════════════════════════════════
// NAVEGACIÓN SPA
// ═══════════════════════════════════════════

function hideAll() {
  ['home-view', 'cats-view', 'all-view', 'notif-view'].forEach(id => {
    const el = $(id);
    if (el) el.style.display = 'none';
  });
  document.querySelectorAll('.cat-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('#sidebar .sb-item').forEach(el => el.classList.remove('active'));
}

window.goHome = function() {
  hideAll();
  const v = $('home-view');
  if (v) v.style.display = '';
  $('nav-home')?.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.selectCategory = function(idx) {
  hideAll();
  const cv = $('cats-view');
  if (cv) cv.style.display = '';
  const sec = $('cat-' + idx);
  if (sec) {
    sec.classList.add('active');
    setTimeout(() => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }
  const sbItems = document.querySelectorAll('#sb-cats .sb-item');
  if (sbItems[idx]) sbItems[idx].classList.add('active');
};

window.selectAll = function() {
  hideAll();
  const v = $('all-view');
  if (v) v.style.display = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.goNotifs = function() {
  hideAll();
  const v = $('notif-view');
  if (v) v.style.display = '';
  $('nav-notifs')?.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.toggleSidebar = function() {
  $('sidebar')?.classList.toggle('open');
};

window.toast = function(msg) {
  const el = $('toast');
  if (!el) return;
  $('toast-msg').textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2800);
};

// ═══════════════════════════════════════════
// ATAJOS DE TECLADO
// ═══════════════════════════════════════════

function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Ignorar si está en un input
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    
    switch(e.key.toLowerCase()) {
      case 'h': goHome(); break;
      case 'n': goNotifs(); break;
      case 'a': selectAll(); break;
      case 'm': toggleSidebar(); break;
      case 'escape': closeAdmin(); break;
      case '?': showShortcuts(); break;
    }
  });
}

window.showShortcuts = function() {
  const shortcuts = [
    ['H', 'Ir al Home'],
    ['N', 'Ver notificaciones'],
    ['A', 'Ver todos los endpoints'],
    ['M', 'Abrir/cerrar menú'],
    ['?', 'Mostrar este panel'],
    ['Esc', 'Cerrar panel admin'],
  ];
  
  const html = shortcuts.map(([key, desc]) => `
    <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--bdr)">
      <span class="kbd">${key}</span>
      <span style="font-size:12px;color:var(--t2)">${desc}</span>
    </div>
  `).join('');
  
  // Crear modal de atajos
  const modal = document.createElement('div');
  modal.style.cssText = `
    position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.7);
    display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px);
  `;
  modal.innerHTML = `
    <div style="background:var(--bg1);border:1px solid var(--bdr2);border-radius:var(--r16);
                padding:24px;width:min(400px,90vw);box-shadow:var(--shadow-lg)">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
        <h3 style="font-size:16px;font-weight:800">
          <i class="fas fa-keyboard" style="color:var(--acc)"></i> Atajos de teclado
        </h3>
        <button onclick="this.closest('div[style]').parentElement.remove()" 
                style="background:none;border:none;color:var(--t3);cursor:pointer;font-size:18px">×</button>
      </div>
      ${html}
    </div>
  `;
  
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.remove();
  });
};

// ═══════════════════════════════════════════
// CUSTOM SELECT COMPONENT
// ═══════════════════════════════════════════

function buildCustomSelect(options, placeholder) {
  const colors = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', 
                  '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#3b82f6',
                  '#ef4444', '#22c55e', '#eab308', '#a855f7', '#0ea5e9'];
  
  const optionsHtml = options.map((opt, i) => `
    <div class="custom-select-option" data-value="${esc(opt.value)}" 
         style="--opt-color: ${colors[i % colors.length]}">
      <span class="color-dot" style="background:${colors[i % colors.length]}"></span>
      ${esc(opt.label || opt.value)}
    </div>
  `).join('');
  
  return `
    <div class="custom-select" onclick="toggleCustomSelect(this)">
      <div class="custom-select-trigger">
        <span>${esc(placeholder || 'Seleccionar…')}</span>
        <i class="fas fa-chevron-down" style="font-size:10px"></i>
      </div>
      <div class="custom-select-options">
        ${optionsHtml}
        <div class="custom-color-row">
          <span style="font-size:10px;color:var(--t3)">Personalizado:</span>
          <input type="color" value="#6366f1" 
                 onclick="event.stopPropagation()"
                 onchange="selectCustomColor(this, '${esc(placeholder || '')}')">
        </div>
      </div>
    </div>
  `;
}

window.toggleCustomSelect = function(container) {
  const trigger = container.querySelector('.custom-select-trigger');
  const options = container.querySelector('.custom-select-options');
  
  // Cerrar otros selects
  document.querySelectorAll('.custom-select').forEach(s => {
    if (s !== container) {
      s.querySelector('.custom-select-trigger')?.classList.remove('open');
      s.querySelector('.custom-select-options')?.classList.remove('open');
    }
  });
  
  trigger.classList.toggle('open');
  options.classList.toggle('open');
};

// Seleccionar opción
document.addEventListener('click', (e) => {
  const option = e.target.closest('.custom-select-option');
  if (option) {
    const container = option.closest('.custom-select');
    const trigger = container.querySelector('.custom-select-trigger span');
    const value = option.dataset.value;
    
    if (trigger) trigger.textContent = option.textContent.trim();
    
    // Marcar como seleccionado
    container.querySelectorAll('.custom-select-option').forEach(o => o.classList.remove('selected'));
    option.classList.add('selected');
    
    // Guardar valor
    container.dataset.value = value;
    
    // Cerrar
    container.querySelector('.custom-select-trigger').classList.remove('open');
    container.querySelector('.custom-select-options').classList.remove('open');
    
    // Disparar evento de cambio
    const event = new CustomEvent('select-change', { detail: { value } });
    container.dispatchEvent(event);
  }
});

window.selectCustomColor = function(input, placeholder) {
  const container = input.closest('.custom-select');
  const trigger = container.querySelector('.custom-select-trigger span');
  const color = input.value;
  
  if (trigger) trigger.textContent = `🎨 ${color}`;
  container.dataset.value = color;
  
  // Cerrar
  container.querySelector('.custom-select-trigger').classList.remove('open');
  container.querySelector('.custom-select-options').classList.remove('open');
  
  toast(`Color personalizado: ${color}`);
};

// ═══════════════════════════════════════════
// RENDER PRINCIPAL
// ═══════════════════════════════════════════

function renderAll() {
  if (!DATA || !SETTINGS) return;
  
  const { cats, eps, active } = calcStats();
  const content = $('content');
  const sbAll = $('sb-all-count');
  if (sbAll) sbAll.textContent = eps;

  const dbEps = DB?.endpoints || {};
  const topEps = Object.entries(dbEps).sort((a, b) => b[1].count - a[1].count).slice(0, 5);
  const dbTotalReq = DB?.total_requests ?? null;
  const dbUsers = DB ? Object.keys(DB.users || {}).length : null;
  const dbTotalErr = Object.values(dbEps).reduce((a, e) => a + (e.errors || 0), 0);

  let html = `<div class="intro-rule">
    <span class="intro-line"></span>
    <span class="intro-label"><i class="fas fa-bolt"></i>&nbsp;${esc(SETTINGS.name || 'Nexus API')}</span>
    <span class="intro-line"></span>
  </div>`;

  // HOME VIEW
  html += '<div id="home-view">';
  html += `
  <section class="hero">
    <img class="hero-img" src="${esc(SETTINGS.header?.imageSrc || '')}" alt="${esc(SETTINGS.name || '')}">
    <div class="hero-eyebrow">${esc(SETTINGS.header?.status || 'Online')}</div>
    <h1 class="hero-title">${esc(SETTINGS.name || 'Nexus API')}</h1>
    <p class="hero-sub">${esc(SETTINGS.description || '')}</p>
  </section>

  <div class="stats-row">
    <div class="stat-card">
      <div class="stat-icon g"><i class="fas fa-circle-check"></i></div>
      <div><div class="stat-val">${esc(SETTINGS.header?.status || 'Online')}</div><div class="stat-lbl">Estado</div></div>
    </div>
    <div class="stat-card">
      <div class="stat-icon b"><i class="fas fa-folder"></i></div>
      <div><div class="stat-val">${cats}</div><div class="stat-lbl">Categorías</div></div>
    </div>
    <div class="stat-card">
      <div class="stat-icon p"><i class="fas fa-code"></i></div>
      <div><div class="stat-val">${eps}</div><div class="stat-lbl">Endpoints</div></div>
    </div>
    ${dbTotalReq !== null ? `
    <div class="stat-card">
      <div class="stat-icon r"><i class="fas fa-chart-bar"></i></div>
      <div><div class="stat-val">${fmtN(dbTotalReq)}</div><div class="stat-lbl">Requests DB</div></div>
    </div>` : ''}
    ${dbUsers !== null ? `
    <div class="stat-card">
      <div class="stat-icon y"><i class="fas fa-users"></i></div>
      <div><div class="stat-val">${dbUsers}</div><div class="stat-lbl">Usuarios DB</div></div>
    </div>` : ''}
  </div>

  <div class="meta-grid">
    <div class="meta-card"><i class="fas fa-rocket" style="color:var(--acc)"></i><div class="meta-title">Versión</div><div class="meta-val big">${esc(String(SETTINGS.version || '1.0.0'))}</div></div>
    <div class="meta-card"><i class="fas fa-key" style="color:var(--ok)"></i><div class="meta-title">API Key</div><div class="meta-val">${esc(String(SETTINGS.apiSettings?.key || 'N/A'))}</div></div>
    <div class="meta-card"><i class="fas fa-gauge-high" style="color:var(--warn)"></i><div class="meta-title">Rate Limit</div><div class="meta-val big">${esc(String(SETTINGS.apiSettings?.limit || '—'))}</div></div>
    <div class="meta-card"><i class="fas fa-clock" style="color:var(--acc2)"></i><div class="meta-title">Uptime</div><div class="meta-val" id="uptime-val">cargando…</div></div>
    <div class="meta-card"><i class="fas fa-bolt" style="color:var(--acc3)"></i><div class="meta-title">Latencia</div><div class="meta-val big" id="latency-val">—</div></div>
  </div>`;

  // DB card
  if (DB && topEps.length) {
    html += `<div class="db-card">
      <div class="db-card-title"><i class="fas fa-database"></i> Stats de la API</div>
      <div class="db-summary">
        <div class="db-stat"><div class="db-stat-key">Total requests</div><div class="db-stat-val ok">${fmtN(dbTotalReq)}</div></div>
        <div class="db-stat"><div class="db-stat-key">Usuarios únicos</div><div class="db-stat-val">${dbUsers}</div></div>
        <div class="db-stat"><div class="db-stat-key">Endpoints track.</div><div class="db-stat-val">${Object.keys(dbEps).length}</div></div>
        <div class="db-stat"><div class="db-stat-key">Total errores</div><div class="db-stat-val ${dbTotalErr > 0 ? 'err' : 'ok'}">${dbTotalErr}</div></div>
      </div>
      <div class="db-top-label"><i class="fas fa-trophy" style="color:var(--warn)"></i> Top endpoints</div>
      <div class="db-top-list">
        ${topEps.map(([p, d], i) => `
          <div class="db-top-row">
            <div class="db-top-rank">${i + 1}</div>
            <div class="db-top-path">${esc(p.split('?')[0])}</div>
            <span class="db-pill req">${fmtN(d.count)} req</span>
            ${d.errors > 0 ? `<span class="db-pill err">${d.errors} err</span>` : ''}
            <span class="db-pill ms">${d.ms ?? '—'}ms</span>
          </div>
        `).join('')}
      </div>
    </div>`;
  }

  // Quick access
  html += `<div class="sec-title">Acceso rápido</div>
  <div class="quick-grid">
    <div class="quick-card" onclick="selectAll()" style="--qc:var(--acc)">
      <div class="quick-ico"><i class="fas fa-layer-group"></i></div>
      <div class="quick-info">
        <div class="quick-name">All Endpoints</div>
        <div class="quick-sub">${eps} endpoints disponibles</div>
      </div>
      <i class="fas fa-arrow-right quick-arr"></i>
    </div>
    ${DATA.categories.slice(0, 5).map((cat, idx) => {
      const on = cat.status !== false;
      const color = catColor(cat.name);
      return `<div class="quick-card ${on ? '' : 'quick-off'}" style="--qc:${color}" ${on ? `onclick="selectCategory(${idx})"` : ''}>
        <div class="quick-ico"><i class="fas ${catIcon(cat.name)}"></i></div>
        <div class="quick-info">
          <div class="quick-name">${esc(cat.name)}</div>
          <div class="quick-sub">${cat.items.length} endpoints · ${on ? '<span style="color:var(--ok)">Active</span>' : '<span style="color:var(--acc3)">Offline</span>'}</div>
        </div>
        <i class="fas fa-arrow-right quick-arr"></i>
      </div>`;
    }).join('')}
    ${DATA.categories.length > 5 ? `
    <div class="quick-card quick-more" onclick="selectAll()" style="--qc:var(--t3)">
      <div class="quick-ico"><i class="fas fa-ellipsis"></i></div>
      <div class="quick-info">
        <div class="quick-name">Ver todo</div>
        <div class="quick-sub">+${DATA.categories.length - 5} categorías más</div>
      </div>
      <i class="fas fa-arrow-right quick-arr"></i>
    </div>` : ''}
  </div>`;
  
  html += '</div>'; // home-view

  // CATS VIEW
  html += '<div id="cats-view" style="display:none">';
  DATA.categories.forEach((cat, ci) => {
    html += buildCatSection(cat, ci);
  });
  html += '</div>';

  // ALL VIEW
  html += `<div id="all-view" style="display:none">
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
  
  DATA.categories.forEach((cat, ci) => {
    cat.items.forEach((ep, ei) => {
      html += buildEpBase(ep, ci, ei, true, cat.name);
    });
  });
  
  html += `</div></div>`;

  // NOTIF VIEW
  html += '<div id="notif-view" style="display:none"></div>';

  content.innerHTML = html;
  
  renderSidebar();
  renderNotifsView();

  // Attach submit handlers
  DATA.categories.forEach((cat, ci) => {
    cat.items.forEach((ep, ei) => {
      const f = $('form-' + ci + '-' + ei);
      if (f) f.addEventListener('submit', e => execute(e, ci, ei, false));
      const f2 = $('form-all-' + ci + '-' + ei);
      if (f2) f2.addEventListener('submit', e => execute(e, ci, ei, true));
    });
  });

  startUptime();
  measureLatency();
  $('nav-home')?.classList.add('active');
}

// ═══════════════════════════════════════════
// SIDEBAR
// ═══════════════════════════════════════════

function renderSidebar() {
  if (!DATA || !SETTINGS) return;
  
  let h = '<div class="sb-label" style="margin-top:0">Categorías</div>';
  
  DATA.categories.forEach((cat, idx) => {
    const off = cat.status === false;
    h += `<button class="sb-item${off ? ' sb-off' : ''}" ${off ? 'disabled' : `onclick="selectCategory(${idx})"`}>
      <i class="fas ${catIcon(cat.name)}"></i>${esc(cat.name)}
      <span class="sb-badge">${cat.items.length}</span>
    </button>`;
  });
  
  $('sb-cats').innerHTML = h;
  
  let lh = '<div class="sb-label">Support</div>';
  (SETTINGS.links || []).forEach(l => {
    lh += `<a class="sb-item" href="${esc(l.url)}" target="_blank" rel="noopener">
      <i class="fas fa-arrow-up-right-from-square"></i>${esc(l.name)}
    </a>`;
  });
  
  $('sb-links').innerHTML = lh;
}

// ═══════════════════════════════════════════
// BUILDERS DE SECCIONES
// ═══════════════════════════════════════════

function buildCatSection(cat, ci) {
  let h = `<div class="cat-section" id="cat-${ci}">
    <div class="sec-head">
      <div class="sec-icon"><i class="fas ${catIcon(cat.name)}"></i></div>
      <div><div class="sec-name">${esc(cat.name)}</div><div class="sec-sub">${cat.items.length} endpoints</div></div>
      <button class="back-btn" onclick="goHome()"><i class="fas fa-arrow-left"></i> Home</button>
    </div>
    <div class="search-bar">
      <i class="fas fa-magnifying-glass"></i>
      <input class="ep-search" data-cat="${ci}" type="text" placeholder="Buscar endpoint…" oninput="filterEps(${ci})">
    </div>
    <div class="eps-list" id="eps-${ci}">`;
  
  cat.items.forEach((ep, ei) => {
    h += buildEpBase(ep, ci, ei, false, '');
  });
  
  h += '</div></div>';
  return h;
}

function buildEpBase(ep, ci, ei, isAll, catName) {
  const method = (ep.method || 'GET').toLowerCase();
  const on = ep.status !== false;
  const prefix = isAll ? 'a' : '';
  const key = prefix + ci + '-' + ei;
  const formId = 'form-' + (isAll ? 'all-' : '') + ci + '-' + ei;

  const dbEps = DB?.endpoints || {};
  const dbKey = Object.keys(dbEps).find(k => k === ep.path || k.startsWith(ep.path + '?'));
  const dbData = dbKey ? dbEps[dbKey] : null;

  let body = '';
  
  if (on) {
    body = `<div class="ep-body" id="body-${key}">
      ${catName ? `<div style="font-size:9px;color:var(--acc);font-weight:800;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px">
        <i class="fas ${catIcon(catName)}"></i> ${esc(catName)}
      </div>` : ''}
      
      <div class="ep-desc">${esc(ep.desc || 'Sin descripción.')}</div>
      
      ${dbData ? `<div class="ep-db-stats">
        <span class="ep-db-pill req"><i class="fas fa-chart-bar"></i> ${fmtN(dbData.count)} req</span>
        <span class="ep-db-pill err"><i class="fas fa-xmark"></i> ${dbData.errors || 0} err</span>
        <span class="ep-db-pill ms"><i class="fas fa-clock"></i> ${dbData.ms ?? '—'}ms</span>
        <span class="ep-db-pill st"><i class="fas fa-circle-check"></i> ${dbData.status ?? '—'}</span>
      </div>` : ''}
      
      <div class="url-row" id="url-${key}">
        <span class="url-text">${esc(BASE + ep.path)}</span>
        <button type="button" class="url-copy" onclick="copyUrlByKey('${ci}-${ei}','${isAll}')">
          <i class="fas fa-copy"></i>
        </button>
      </div>
      
      <form class="ep-form" id="${formId}">
        ${buildFields(ep.params)}
        <button type="submit" class="btn-run">
          <i class="fas fa-play"></i> Execute
          <span class="kbd" style="font-size:8px;margin-left:4px">↵</span>
        </button>
      </form>
      
      <div class="resp-panel" id="resp-${key}">
        <div class="resp-head">
          <div class="resp-status">
            <div class="resp-dot" id="rdot-${key}"></div>
            <span id="rtxt-${key}">—</span>
          </div>
          <div class="resp-actions">
            <button type="button" class="btn-sm" onclick="copyResp('${key}')"><i class="fas fa-copy"></i></button>
            <button type="button" class="btn-sm" onclick="dlResp('${key}')"><i class="fas fa-download"></i></button>
            <button type="button" class="btn-sm" onclick="clearResp('${key}')"><i class="fas fa-xmark"></i></button>
          </div>
        </div>
        <div class="resp-content" id="rc-${key}"></div>
      </div>
    </div>`;
  }

  return `<div class="ep${on ? '' : ' disabled'}" id="ep-${key}">
    <div class="ep-head" ${on ? `onclick="toggleEp('${key}')"` : ''}>
      <div class="ep-method ${method}">${method.toUpperCase()}</div>
      <div class="ep-info">
        <div class="ep-path">${esc(ep.path)}</div>
        <div class="ep-name">${esc(ep.name || '')}</div>
      </div>
      ${dbData ? `<span class="ep-hits" title="${fmtN(dbData.count)} requests">${fmtN(dbData.count)}</span>` : ''}
      <div class="ep-badge ${on ? 'on' : 'off'}">${on ? 'active' : 'offline'}</div>
      ${on ? `<button class="ep-chev" id="chev-${key}" onclick="event.stopPropagation();toggleEp('${key}')">
        <i class="fas fa-chevron-down"></i>
      </button>` : ''}
    </div>
    ${body}
  </div>`;
}

// ═══════════════════════════════════════════
// FORM FIELDS CON CUSTOM SELECT
// ═══════════════════════════════════════════

function buildFields(params) {
  if (!params) return '<p class="no-params">Sin parámetros requeridos.</p>';
  
  let h = '';
  
  if (Array.isArray(params)) {
    params.forEach(s => {
      if (!s.name || !s.options) return;
      
      h += `<div class="f-group">
        <label class="f-label">${esc(s.label || s.name)}</label>
        ${buildCustomSelect(s.options, s.label || s.name)}
        <input type="hidden" class="ep-param" data-param="${esc(s.name)}" value="">
      </div>`;
    });
  } else {
    Object.entries(params).forEach(([k, v]) => {
      if (v && typeof v === 'object' && v.options) {
        h += `<div class="f-group">
          <label class="f-label">${esc(v.label || k)}</label>
          ${buildCustomSelect(v.options, v.label || k)}
          <input type="hidden" class="ep-param" data-param="${esc(v.name || k)}" value="">
        </div>`;
      } else {
        h += `<div class="f-group">
          <label class="f-label">${esc(k)}</label>
          <input class="f-input ep-param" type="text" data-param="${esc(k)}" placeholder="${esc(String(v || ''))}">
        </div>`;
      }
    });
  }
  
  return h || '<p class="no-params">Sin parámetros.</p>';
}

// ═══════════════════════════════════════════
// TOGGLE Y FILTROS
// ═══════════════════════════════════════════

window.toggleEp = function(key) {
  $('body-' + key)?.classList.toggle('open');
  $('chev-' + key)?.classList.toggle('open');
};

window.filterEps = function(ci) {
  const q = document.querySelector('.ep-search[data-cat="' + ci + '"]')?.value.toLowerCase() || '';
  document.querySelectorAll('#eps-' + ci + ' .ep').forEach(el => {
    const p = el.querySelector('.ep-path')?.textContent.toLowerCase() || '';
    const n = el.querySelector('.ep-name')?.textContent.toLowerCase() || '';
    el.classList.toggle('hidden', q !== '' && !p.includes(q) && !n.includes(q));
  });
};

window.filterAll = function() {
  const q = $('all-search')?.value.toLowerCase() || '';
  document.querySelectorAll('#all-eps-list .ep').forEach(el => {
    const p = el.querySelector('.ep-path')?.textContent.toLowerCase() || '';
    const n = el.querySelector('.ep-name')?.textContent.toLowerCase() || '';
    const c = el.querySelector('[style*="color:var(--acc)"]')?.textContent.toLowerCase() || '';
    el.classList.toggle('hidden', q !== '' && !p.includes(q) && !n.includes(q) && !c.includes(q));
  });
};

// ═══════════════════════════════════════════
// BUILD URL Y EJECUCIÓN
// ═══════════════════════════════════════════

function buildUrl(ci, ei, isAll) {
  const ep = DATA.categories[ci].items[ei];
  const base = BASE + ep.path.split('?')[0];
  const prefix = isAll ? 'all-' : '';
  const params = new URLSearchParams();
  
  document.querySelectorAll('#form-' + prefix + ci + '-' + ei + ' .ep-param').forEach(inp => {
    const v = inp.value.trim();
    if (v) params.append(inp.getAttribute('data-param'), v);
  });
  
  return params.toString() ? base + '?' + params : base;
}

window.copyUrlByKey = function(rawKey, isAll) {
  const [c, e] = rawKey.split('-').map(Number);
  navigator.clipboard.writeText(buildUrl(c, e, isAll === 'true'));
  toast('URL copiada ✓');
};

async function execute(ev, ci, ei, isAll) {
  ev.preventDefault();
  
  const prefix = isAll ? 'a' : '';
  const key = prefix + ci + '-' + ei;
  const btn = ev.target.querySelector('.btn-run');
  const resp = $('resp-' + key);
  const rc = $('rc-' + key);
  const rdot = $('rdot-' + key);
  const rtxt = $('rtxt-' + key);
  const ep = DATA.categories[ci].items[ei];
  const method = (ep.method || 'GET').toUpperCase();

  btn.classList.add('loading');
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Ejecutando…';
  resp.classList.add('open');
  rc.textContent = '';

  const url = buildUrl(ci, ei, isAll);
  const urlText = $('url-' + key)?.querySelector('.url-text');
  if (urlText) urlText.textContent = url;

  const t0 = performance.now();
  
  try {
    const res = await fetch(url);
    const ms = Math.round(performance.now() - t0);
    const ct = res.headers.get('content-type') || '';
    const ok = res.ok;
    
    rdot.className = 'resp-dot' + (ok ? '' : ' err');
    rtxt.textContent = 'HTTP ' + res.status + ' · ' + ms + 'ms';
    
    const now = new Date();
    REQ_LOG.push({
      url,
      status: res.status,
      ms,
      method,
      ip: getIp(),
      ts: pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds()),
      err: !ok
    });

    let rawText = '';
    
    if (ct.includes('application/json')) {
      const raw = await res.text();
      rawText = raw;
      try {
        const p = JSON.parse(raw);
        lastResp[key] = p;
        rc.innerHTML = hl(JSON.stringify(p, null, 2));
      } catch {
        rc.textContent = raw;
      }
    } else if (ct.includes('text/html')) {
      const raw = await res.text();
      rawText = raw;
      rc.innerHTML = (!ok ? `<div style="font-size:10px;color:var(--acc3);margin-bottom:7px">⚠ HTTP ${res.status}</div>` : '') +
        `<iframe sandbox="allow-same-origin" srcdoc="${raw.replace(/"/g, '&quot;')}" 
          style="width:100%;min-height:260px;border:none;border-radius:6px;background:#fff"></iframe>`;
    } else if (ct.includes('image/')) {
      const blob = await res.blob();
      rc.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="img">`;
    } else if (ct.includes('video/')) {
      const blob = await res.blob();
      rc.innerHTML = `<video controls style="width:100%"><source src="${URL.createObjectURL(blob)}"></video>`;
    } else if (ct.includes('audio/')) {
      const blob = await res.blob();
      rc.innerHTML = `<audio controls><source src="${URL.createObjectURL(blob)}"></audio>`;
    } else {
      const raw = await res.text();
      rawText = raw;
      rc.textContent = raw || '(vacío)';
    }

    const lineCount = rawText ? rawText.split('\n').length : 0;
    rtxt.textContent = 'HTTP ' + res.status + ' · ' + ms + 'ms' + (lineCount ? ' · ' + lineCount + ' líneas' : '');
    
    toast((ok ? '✓' : '✗') + ' HTTP ' + res.status + ' · ' + ms + 'ms');
  } catch (err) {
    rdot.className = 'resp-dot err';
    rtxt.textContent = 'Network Error';
    rc.textContent = 'Network Error: ' + err.message;
    REQ_LOG.push({
      url,
      status: 'ERR',
      ms: 0,
      method,
      ip: getIp(),
      ts: '--:--:--',
      err: true
    });
    toast('⚠ Error de red');
  } finally {
    btn.classList.remove('loading');
    btn.innerHTML = '<i class="fas fa-play"></i> Execute';
  }
}

// ═══════════════════════════════════════════
// ACCIONES DE RESPUESTA
// ═══════════════════════════════════════════

window.copyResp = function(key) {
  navigator.clipboard.writeText($('rc-' + key)?.textContent || '');
  toast('Copiado ✓');
};

window.dlResp = function(key) {
  const d = lastResp[key];
  if (!d) {
    toast('Sin datos JSON');
    return;
  }
  
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })),
    download: 'resp-' + key + '.json'
  });
  
  a.click();
  toast('Descargado ✓');
};

window.clearResp = function(key) {
  $('resp-' + key)?.classList.remove('open');
  const rc = $('rc-' + key);
  if (rc) rc.innerHTML = '';
  delete lastResp[key];
};

// ═══════════════════════════════════════════
// NOTIFICACIONES
// ═══════════════════════════════════════════

function renderNotifsView() {
  const el = $('notif-view');
  if (!el) return;
  
  const active = NOTIFS.filter(n => n.enabled !== false);
  
  el.innerHTML = `
    <div class="sec-head">
      <div class="sec-icon" style="background:linear-gradient(135deg,var(--warn),#fb923c)">
        <i class="fas fa-bell"></i>
      </div>
      <div>
        <div class="sec-name">Notificaciones</div>
        <div class="sec-sub">${active.length} activa${active.length !== 1 ? 's' : ''} · ${NOTIFS.length} total</div>
      </div>
    </div>
    ${NOTIFS.length === 0 ? `
      <div class="notif-empty">
        <i class="fas fa-bell-slash"></i>No hay notificaciones
      </div>` : `
    <div class="notif-list">
      ${NOTIFS.map((n, i) => {
        const on = n.enabled !== false;
        return `
        <div class="notif-card ${on ? '' : 'disabled'}">
          <div class="notif-card-head" onclick="toggleNotifCard(${i})">
            <div class="notif-card-icon" style="${on ? '' : 'background:var(--bg3);color:var(--t3)'}">
              <i class="fas ${on ? 'fa-bell' : 'fa-bell-slash'}"></i>
            </div>
            <div class="notif-card-info">
              <div class="notif-card-title">${esc(n.title)}</div>
              <div class="notif-card-meta">
                <span>${esc(n.id)}</span><span>·</span><span>${esc(n.date)}</span>
                ${on ? '<span style="color:var(--ok);font-weight:700">● Activa</span>' : '<span style="color:var(--acc3);font-weight:700">○ Off</span>'}
              </div>
            </div>
            <i class="fas fa-chevron-down" style="color:var(--t3);font-size:11px;transition:transform .2s" id="nchev-${i}"></i>
          </div>
          <div class="notif-card-body" id="nbody-${i}">
            <p>${esc(n.message || '')}</p>
            <div style="margin-top:10px">
              <button class="btn-sm" onclick="adminToggleNotif(${i},${!on})">
                <i class="fas ${on ? 'fa-bell-slash' : 'fa-bell'}"></i> ${on ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>`}`;
}

window.toggleNotifCard = function(i) {
  const b = $('nbody-' + i);
  b?.classList.toggle('open');
  const c = $('nchev-' + i);
  if (c) c.style.transform = b?.classList.contains('open') ? 'rotate(180deg)' : '';
};

// ═══════════════════════════════════════════
// PANEL ADMIN
// ═══════════════════════════════════════════

window.openAdmin = function() {
  $('admin-overlay')?.classList.add('open');
  ADMIN_OPEN ? renderAdminContent() : renderAdminLogin();
};

window.closeAdmin = function() {
  $('admin-overlay')?.classList.remove('open');
};

document.addEventListener('click', e => {
  if (e.target === $('admin-overlay')) closeAdmin();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeAdmin();
});

function renderAdminLogin() {
  const b = $('admin-body');
  if (!b) return;
  
  b.innerHTML = `
    <div class="admin-login">
      <div class="admin-login-icon"><i class="fas fa-lock"></i></div>
      <h3>Acceso Admin</h3>
      <p>Ingresa la contraseña para continuar</p>
      <input class="f-input" id="admin-pw" type="password" placeholder="Contraseña…" 
             onkeydown="if(event.key==='Enter')tryAdminLogin()">
      <div class="admin-login-err" id="admin-login-err">Contraseña incorrecta</div>
      <button class="btn-admin-login" onclick="tryAdminLogin()">
        <i class="fas fa-unlock"></i> Ingresar
      </button>
    </div>`;
  
  setTimeout(() => $('admin-pw')?.focus(), 80);
}

window.tryAdminLogin = function() {
  const pw = $('admin-pw')?.value || '';
  const real = SETTINGS?.apiSettings?.count || 'admin';
  const errEl = $('admin-login-err');
  
  if (pw === real) {
    ADMIN_OPEN = true;
    $('admin-btn')?.classList.add('unlocked');
    $('admin-btn').querySelector('i').className = 'fas fa-unlock';
    renderAdminContent();
    toast('✓ Admin desbloqueado');
  } else {
    errEl?.classList.add('show');
    setTimeout(() => errEl?.classList.remove('show'), 2500);
    const inp = $('admin-pw');
    if (inp) {
      inp.style.borderColor = 'var(--acc3)';
      setTimeout(() => inp.style.borderColor = '', 1500);
    }
  }
};

function renderAdminContent() {
  const b = $('admin-body');
  if (!b || !DATA || !SETTINGS) return;
  
  const { cats, eps, active } = calcStats();
  const errors = REQ_LOG.filter(r => r.err).length;
  const avgMs = REQ_LOG.length ? Math.round(REQ_LOG.reduce((a, r) => a + r.ms, 0) / REQ_LOG.length) : 0;
  const dbTotal = DB?.total_requests ?? '—';
  const dbUsers = DB ? Object.keys(DB.users || {}).length : '—';

  b.innerHTML = `
    <div class="admin-tabs">
      <button class="admin-tab active" onclick="adminTab('overview',this)">
        <i class="fas fa-chart-bar"></i> Overview
      </button>
      <button class="admin-tab" onclick="adminTab('endpoints',this)">
        <i class="fas fa-code"></i> Endpoints
      </button>
      <button class="admin-tab" onclick="adminTab('requests',this)">
        <i class="fas fa-list"></i> Requests
      </button>
      <button class="admin-tab" onclick="adminTab('database',this)">
        <i class="fas fa-database"></i> Database
      </button>
      <button class="admin-tab" onclick="adminTab('notifs',this)">
        <i class="fas fa-bell"></i> Notifs
      </button>
      <button class="admin-tab" onclick="adminTab('raw',this)">
        <i class="fas fa-gear"></i> Raw
      </button>
    </div>

    <div class="admin-section active" id="atab-overview">
      <div class="admin-sec-title">Estadísticas</div>
      <div class="admin-info-grid">
        <div class="admin-info-card"><div class="admin-info-key">Endpoints</div><div class="admin-info-val">${eps}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">Activos</div><div class="admin-info-val ok">${active}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">Categorías</div><div class="admin-info-val">${cats}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">Requests sesión</div><div class="admin-info-val">${REQ_LOG.length}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">Errores sesión</div><div class="admin-info-val ${errors ? 'warn' : 'ok'}">${errors}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">Avg ms sesión</div><div class="admin-info-val">${avgMs} ms</div></div>
        <div class="admin-info-card"><div class="admin-info-key">DB total requests</div><div class="admin-info-val ok">${fmtN(dbTotal)}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">DB usuarios únicos</div><div class="admin-info-val">${dbUsers}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">Versión</div><div class="admin-info-val">${esc(String(SETTINGS.version || '—'))}</div></div>
        <div class="admin-info-card"><div class="admin-info-key">Rate limit</div><div class="admin-info-val warn">${esc(String(SETTINGS.apiSettings?.limit || '—'))}</div></div>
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
        <span class="req-stat-pill ok"><i class="fas fa-check"></i> ${REQ_LOG.filter(r => !r.err).length} ok</span>
        <span class="req-stat-pill err"><i class="fas fa-xmark"></i> ${errors} err</span>
        <span class="req-stat-pill neutral"><i class="fas fa-clock"></i> avg ${avgMs}ms</span>
      </div>
      <div class="req-filter-bar">
        <input type="text" id="req-search" placeholder="URL, IP, status…" oninput="filterReqs()">
        <select id="req-filter-status" onchange="filterReqs()">
          <option value="">Todos</option>
          <option value="ok">OK</option>
          <option value="err">Error</option>
        </select>
        <button class="btn-sm" onclick="clearReqLog()"><i class="fas fa-trash"></i> Limpiar</button>
      </div>
      <div class="req-table-wrap">
        <table class="admin-req-table">
          <thead><tr><th>IP</th><th>Status</th><th>Method</th><th>ms</th><th>URL</th><th>Hora</th></tr></thead>
          <tbody id="req-tbody">${buildReqRows(REQ_LOG)}</tbody>
        </table>
      </div>
      ${REQ_LOG.length === 0 ? '<p style="font-size:11px;color:var(--t3);text-align:center;padding:14px">Sin requests todavía.</p>' : ''}
    </div>

    <div class="admin-section" id="atab-database">
      ${DB ? buildAdminDbHTML() : '<p style="font-size:11px;color:var(--t3)">No se cargó database.json — crea /src/database.json</p>'}
    </div>

    <div class="admin-section" id="atab-notifs">
      <div class="admin-sec-title">Gestión de Notificaciones</div>
      <div id="admin-notif-list">${buildAdminNotifRows()}</div>
    </div>

    <div class="admin-section" id="atab-raw">
      <div class="admin-sec-title">settings.json</div>
      <div style="background:var(--bg);border:1px solid var(--bdr);border-radius:var(--r8);padding:12px;
                  font-family:'JetBrains Mono',monospace;font-size:10px;color:#7dd3fc;max-height:280px;
                  overflow-y:auto;white-space:pre-wrap;word-break:break-all;line-height:1.65">
        ${hl(JSON.stringify(SETTINGS, null, 2))}
      </div>
    </div>`;
}

// Funciones admin adicionales
function buildAdminDbHTML() {
  const eps = Object.entries(DB.endpoints || {}).sort((a, b) => b[1].count - a[1].count);
  const users = Object.entries(DB.users || {}).sort((a, b) => b[1].count - a[1].count).slice(0, 8);
  const totalErr = Object.values(DB.endpoints || {}).reduce((a, e) => a + (e.errors || 0), 0);
  
  return `
    <div class="admin-sec-title">Top Endpoints</div>
    <div class="req-table-wrap">
      <table class="admin-req-table">
        <thead><tr><th>#</th><th>Path</th><th>Reqs</th><th>Errors</th><th>Avg ms</th><th>Status</th></tr></thead>
        <tbody>${eps.slice(0, 20).map(([p, d], i) => `
          <tr>
            <td style="color:var(--t3)">${i + 1}</td>
            <td style="font-family:'JetBrains Mono',monospace;font-size:9px;color:var(--t1);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.split('?')[0])}</td>
            <td class="ok">${fmtN(d.count)}</td>
            <td class="${d.errors > 0 ? 'err' : 'ok'}">${d.errors || 0}</td>
            <td style="color:var(--warn)">${d.ms ?? '—'}</td>
            <td>${d.status ?? '—'}</td>
          </tr>
        `).join('')}</tbody>
      </table>
    </div>
    <div class="admin-sec-title" style="margin-top:10px">Top Usuarios</div>
    <div class="req-table-wrap">
      <table class="admin-req-table">
        <thead><tr><th>IP</th><th>Fecha</th><th>Requests</th></tr></thead>
        <tbody>${users.map(([ip, d]) => `
          <tr>
            <td><span class="ip-tag">${esc(ip)}</span></td>
            <td>${esc(d.date || '—')}</td>
            <td class="ok">${fmtN(d.count)}</td>
          </tr>
        `).join('')}</tbody>
      </table>
    </div>`;
}

function buildEpMgrHTML() {
  let h = '';
  
  DATA.categories.forEach((cat, ci) => {
    const on = cat.status !== false;
    
    h += `<div class="cat-mgr-row" id="cmr-${ci}">
      <div class="cmr-name">
        <i class="fas ${catIcon(cat.name)}" style="color:${catColor(cat.name)};margin-right:5px"></i>${esc(cat.name)}
      </div>
      <div class="cmr-count">${cat.items.length} eps</div>
      <label class="toggle-sw">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="adminToggleCat(${ci},this.checked)">
        <span class="toggle-slider"></span>
      </label>
      <button class="cat-collapse-btn" onclick="toggleCatSub(${ci})"><i class="fas fa-chevron-down"></i></button>
    </div>
    <div class="cat-eps-sub" id="cat-sub-${ci}">
      ${cat.items.map((ep, ei) => {
        const eon = ep.status !== false;
        return `<div class="ep-mgr-row">
          <span class="method-tag">${esc((ep.method || 'GET').toUpperCase())}</span>
          <span class="ep-mgr-path">${esc(ep.path)}</span>
          <span class="ep-mgr-name">${esc(ep.name || '')}</span>
          <label class="toggle-sw">
            <input type="checkbox" ${eon ? 'checked' : ''} onchange="adminToggleEp(${ci},${ei},this.checked)">
            <span class="toggle-slider"></span>
          </label>
        </div>`;
      }).join('')}
    </div>`;
  });
  
  return h;
}

window.toggleCatSub = function(ci) {
  $('cat-sub-' + ci)?.classList.toggle('open');
};

window.adminToggleCat = function(ci, val) {
  DATA.categories[ci].status = val ? undefined : false;
  toast((val ? '✓ Activada' : '✗ Desactivada') + ': ' + DATA.categories[ci].name);
  renderAll();
  renderAdminContent();
  adminTab('endpoints', document.querySelector('.admin-tab:nth-child(2)'));
};

window.adminToggleEp = function(ci, ei, val) {
  DATA.categories[ci].items[ei].status = val ? undefined : false;
  toast((val ? '✓ Activo' : '✗ Offline') + ': ' + DATA.categories[ci].items[ei].path);
  renderAll();
  renderAdminContent();
  adminTab('endpoints', document.querySelector('.admin-tab:nth-child(2)'));
};

window.filterEpMgr = function() {
  const q = $('ep-mgr-search')?.value.toLowerCase() || '';
  
  document.querySelectorAll('.ep-mgr-row').forEach(r => {
    r.style.display = (!q || r.textContent.toLowerCase().includes(q)) ? '' : 'none';
  });
  
  document.querySelectorAll('.cat-mgr-row').forEach((r, i) => {
    const sub = $('cat-sub-' + i);
    if (!q) {
      r.style.display = '';
      return;
    }
    
    const m = r.textContent.toLowerCase().includes(q) || 
              (sub && [...sub.querySelectorAll('.ep-mgr-row')].some(x => x.style.display !== 'none'));
    r.style.display = m ? '' : 'none';
    if (m && sub) sub.classList.add('open');
  });
};

window.adminExportJson = function() {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(DATA, null, 2)], { type: 'application/json' })),
    download: 'endpoint.json'
  });
  a.click();
  toast('📥 endpoint.json exportado');
};

function buildReqRows(rows) {
  if (!rows.length) return '';
  
  return rows.slice().reverse().map(r => `
    <tr>
      <td><span class="ip-tag">${esc(r.ip || '—')}</span></td>
      <td class="${r.err ? 'err' : 'ok'}">${r.status}</td>
      <td style="color:var(--acc2)">${esc(r.method || 'GET')}</td>
      <td>${r.ms}</td>
      <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--t2)">${esc(r.url)}</td>
      <td>${r.ts}</td>
    </tr>
  `).join('');
}

window.filterReqs = function() {
  const q = $('req-search')?.value.toLowerCase() || '';
  const st = $('req-filter-status')?.value || '';
  
  ($('req-tbody')?.querySelectorAll('tr') || []).forEach(row => {
    const txt = row.textContent.toLowerCase();
    const isErr = row.querySelector('td.err') !== null;
    let show = !q || txt.includes(q);
    if (st === 'ok') show = show && !isErr;
    if (st === 'err') show = show && isErr;
    row.style.display = show ? '' : 'none';
  });
};

window.clearReqLog = function() {
  REQ_LOG.length = 0;
  renderAdminContent();
  adminTab('requests', document.querySelector('.admin-tab:nth-child(3)'));
  toast('🗑 Historial limpiado');
};

function buildAdminNotifRows() {
  if (!NOTIFS.length) return '<p style="font-size:11px;color:var(--t3)">Sin notificaciones.</p>';
  
  return NOTIFS.map((n, i) => `
    <div style="display:flex;align-items:center;gap:10px;padding:9px 12px;background:var(--bg2);
                border:1px solid var(--bdr);border-radius:var(--r8);margin-bottom:5px;">
      <div style="flex:1;min-width:0">
        <div style="font-size:12px;font-weight:700">${esc(n.title)}</div>
        <div style="font-size:9px;color:var(--t3)">${esc(n.id)} · ${esc(n.date)}</div>
      </div>
      <label class="toggle-sw">
        <input type="checkbox" ${n.enabled !== false ? 'checked' : ''} onchange="adminToggleNotif(${i},this.checked)">
        <span class="toggle-slider"></span>
      </label>
    </div>
  `).join('');
}

window.adminToggleNotif = function(i, val) {
  NOTIFS[i].enabled = val;
  toast(val ? '🔔 Notif activada' : '🔕 Notif desactivada');
  updateNotifBadge();
  renderNotifsView();
  const el = $('admin-notif-list');
  if (el) el.innerHTML = buildAdminNotifRows();
};

window.adminTab = function(name, btn) {
  document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.admin-tab').forEach(b => b.classList.remove('active'));
  $('atab-' + name)?.classList.add('active');
  if (btn) btn.classList.add('active');
};