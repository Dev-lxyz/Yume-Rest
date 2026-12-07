/* =========================================================
 *  Nexu's Light — Cliente REST
 *  La configuración de la API se carga desde /src/settings.json
 * ========================================================= */

const { useState, useEffect, useCallback } = React;
const h = React.createElement;

/* ========== CONSTANTES ========== */
const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const CLAVE_HISTORIAL = 'nexu_api_history_v1';
const RUTA_CONFIG = '/src/settings.json'; // ← aquí vive el JSON
const TABS = [
  { id: 'home',          label: 'Home',          icon: '🏠' },
  { id: 'endpoints',     label: 'Endpoints',     icon: '⚡' },
  { id: 'colaboradores', label: 'Colaboradores', icon: '👥' },
];

/* ID corto para keys de React */
const uid = () => Math.random().toString(36).slice(2, 9);

/* Headers por defecto al abrir la app */
const headersIniciales = () => [
  { id: uid(), key: 'Content-Type', value: 'application/json', enabled: true },
];

/* ========== HEADER ========== */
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

/* ========== BOTTOM NAV ========== */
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

/* ========== VISTA HOME ========== */
const HomeView = ({ config }) => {
  /* Tarjetas con datos rápidos de la API */
  const stats = [
    { label: 'Creator',       value: config.apiSettings.creator, icon: '👤' },
    { label: 'API Key',       value: config.apiSettings.key,     icon: '🔑' },
    { label: 'Límite diario', value: config.apiSettings.limit.toLocaleString(), icon: '📊' },
    { label: 'Count',         value: config.apiSettings.count,   icon: '🆔' },
  ];

  return h('section', { className: 'home-view' },
    /* Hero con imagen y estado ONLINE */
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

    /* Estadísticas en grid */
    h('div', { className: 'stats-grid' },
      stats.map(s => h('div', { key: s.label, className: 'stat-card' },
        h('span', { className: 'stat-label' }, s.icon + ' ' + s.label),
        h('span', { className: 'stat-value', title: s.value }, s.value)
      ))
    ),

    /* Access Keys con sus límites */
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

    /* Links externos (source, contacto, etc.) */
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

/* ========== VISTA COLABORADORES ========== */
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

/* ========== TABS DE MÉTODO (GET/POST/...) ========== */
const MethodTabs = ({ value, onChange }) => h('div', { className: 'method-tabs' },
  METODOS.map(m => h('button', {
    key: m, type: 'button',
    className: `method-tab method-${m.toLowerCase()}${value === m ? ' is-active' : ''}`,
    onClick: () => onChange(m),
  }, m))
);

/* ========== EDITOR DE HEADERS ========== */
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

/* ========== EDITOR DE BODY ========== */
const BodyEditor = ({ body, setBody, metodo }) => {
  const off = metodo === 'GET'; // GET no envía body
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

/* ========== VISOR DE RESPUESTA ========== */
const ResponseViewer = ({ respuesta, cargando }) => {
  /* Mientras carga: animación de puntos */
  if (cargando) return h('div', { className: 'card response-card' },
    h('div', { className: 'loading' },
      h('span', { className: 'dot' }), h('span', { className: 'dot' }),
      h('span', { className: 'dot' }), h('span', null, 'Enviando...')
    )
  );
  /* Sin respuesta todavía */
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

/* ========== HISTORIAL (localStorage) ========== */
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
  /* --- Config remota (settings.json) --- */
  const [config, setConfig] = useState(null);
  const [errorConfig, setErrorConfig] = useState(null);

  /* --- Navegación entre tabs --- */
  const [vista, setVista] = useState('home');

  /* --- Estado del cliente de endpoints --- */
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

  /* Al montar: descarga settings.json una sola vez */
  useEffect(() => {
    fetch(RUTA_CONFIG)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(setConfig)
      .catch(e => setErrorConfig(e.message));
  }, []);

  /* Persistencia del historial (máx. 30 entradas) */
  useEffect(() => {
    try { localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial.slice(0, 30))); } catch {}
  }, [historial]);

  /* Envía la petición HTTP con axios */
  const enviar = useCallback(async () => {
    if (!url.trim() || cargando) return;
    setCargando(true);
    setRespuesta(null);
    const inicio = performance.now();

    /* Solo headers habilitados con key no vacía */
    const reqHeaders = {};
    headers.forEach(x => { if (x.enabled && x.key.trim()) reqHeaders[x.key.trim()] = x.value; });

    const opt = { method: metodo, url: url.trim(), headers: reqHeaders, validateStatus: () => true };

    /* GET y HEAD no llevan body */
    if (!['GET', 'HEAD'].includes(metodo) && body.trim()) {
      try { opt.data = JSON.parse(body); }
      catch { opt.data = body; } // si no es JSON válido, lo manda como texto
    }

    try {
      const res = await axios(opt);
      const ms = Math.round(performance.now() - inicio);
      let size = 0;
      try { size = JSON.stringify(res.data)?.length || 0; } catch {}

      setRespuesta({ status: res.status, statusText: res.statusText || '', ms, size, data: res.data });

      /* Guarda en el historial */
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

  /* Atajo: Ctrl/Cmd + Enter para enviar (solo en Endpoints) */
  useEffect(() => {
    const onKey = e => {
      if (vista !== 'endpoints') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); enviar(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enviar, vista]);

  /* --- Pantalla 1: cargando settings.json --- */
  if (!config && !errorConfig) return h('div', { className: 'app' },
    h(Header),
    h('div', { className: 'loading-screen' },
      h('div', { className: 'loading' },
        h('span', { className: 'dot' }), h('span', { className: 'dot' }),
        h('span', { className: 'dot' }), h('span', null, 'Cargando configuración...')
      )
    )
  );

  /* --- Pantalla 2: error al cargar settings.json --- */
  if (errorConfig) return h('div', { className: 'app' },
    h(Header),
    h('div', { className: 'error-screen' },
      h('h2', null, '⚠️ Error al cargar'),
      h('p', null, errorConfig),
      h('p', { className: 'error-help' }, 'Verifica que /src/settings.json exista y sea accesible.'),
      h('button', { className: 'btn-ghost', onClick: () => location.reload() }, 'Reintentar')
    )
  );

  /* --- Render normal --- */
  return h('div', { className: 'app' },
    h(Header),
    h('main', { className: 'main-content' },

      /* Tab: Home */
      vista === 'home' && h(HomeView, { config }),

      /* Tab: Endpoints (cliente REST) */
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

      /* Tab: Colaboradores */
      vista === 'colaboradores' && h(ColaboradoresView, { config })
    ),
    h(BottomNav, { vista, setVista })
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));