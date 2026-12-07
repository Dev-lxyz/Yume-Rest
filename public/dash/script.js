/* Nexu's Light - REST API Client */
const { useState, useEffect, useCallback } = React;
const h = React.createElement;

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const STORAGE_KEY = 'nexu_api_history_v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const DEFAULT_HEADERS = () => ([
  { id: uid(), key: 'Content-Type', value: 'application/json', enabled: true },
]);

/* ============ Header ============ */
function Header() {
  return h('header', { className: 'app-header' },
    h('div', { className: 'brand' },
      h('span', { className: 'brand-mark' }, '🥢'),
      h('div', null,
        h('h1', { className: 'brand-title' }, "Nexu's Light"),
        h('p', { className: 'brand-sub' }, 'REST API CLIENT')
      )
    ),
    h('div', { className: 'brand-meta' }, "by Miku Sakura & I'm Shadow")
  );
}

/* ============ Method tabs ============ */
function MethodTabs({ value, onChange }) {
  return h('div', { className: 'method-tabs' },
    METHODS.map((m) =>
      h('button', {
        key: m, type: 'button',
        className: `method-tab method-${m.toLowerCase()}${value === m ? ' is-active' : ''}`,
        onClick: () => onChange(m),
      }, m)
    )
  );
}

/* ============ Headers editor ============ */
function HeadersEditor({ headers, setHeaders }) {
  const update = (id, patch) => setHeaders(headers.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const remove = (id) => setHeaders(headers.filter((x) => x.id !== id));
  const add = () => setHeaders([...headers, { id: uid(), key: '', value: '', enabled: true }]);

  return h('div', { className: 'card' },
    h('div', { className: 'card-header' },
      h('h3', { className: 'card-title' }, 'Headers'),
      h('button', { className: 'btn-ghost', onClick: add, type: 'button' }, '+ Add')
    ),
    h('div', { className: 'headers-list' },
      headers.length === 0 && h('p', { className: 'empty' }, 'Sin headers'),
      headers.map((row) =>
        h('div', { className: 'header-row', key: row.id },
          h('input', {
            type: 'checkbox', className: 'chk', checked: row.enabled,
            onChange: (e) => update(row.id, { enabled: e.target.checked }),
          }),
          h('input', {
            className: 'input', placeholder: 'Key', value: row.key,
            onChange: (e) => update(row.id, { key: e.target.value }),
          }),
          h('input', {
            className: 'input', placeholder: 'Value', value: row.value,
            onChange: (e) => update(row.id, { value: e.target.value }),
          }),
          h('button', { className: 'btn-x', onClick: () => remove(row.id), type: 'button' }, '×')
        )
      )
    )
  );
}

/* ============ Body editor ============ */
function BodyEditor({ body, setBody, method }) {
  const disabled = method === 'GET';
  return h('div', { className: 'card' + (disabled ? ' is-disabled' : '') },
    h('div', { className: 'card-header' },
      h('h3', { className: 'card-title' }, 'Body'),
      h('span', { className: 'badge' }, 'JSON')
    ),
    h('textarea', {
      className: 'textarea', value: body, spellCheck: false,
      onChange: (e) => setBody(e.target.value),
      placeholder: disabled ? 'GET no envía body' : '{ "hello": "world" }',
      disabled,
    })
  );
}

/* ============ Response viewer ============ */
function ResponseViewer({ response, loading }) {
  if (loading) {
    return h('div', { className: 'card response-card' },
      h('div', { className: 'loading' },
        h('span', { className: 'dot' }),
        h('span', { className: 'dot' }),
        h('span', { className: 'dot' }),
        h('span', null, 'Enviando...')
      )
    );
  }
  if (!response) {
    return h('div', { className: 'card response-card' },
      h('div', { className: 'empty-state' }, 'La respuesta aparecerá aquí ✨')
    );
  }
  const { status, statusText, ms, size, data } = response;
  const cls = status === 0 ? 's-err' : status < 300 ? 's-ok' : status < 400 ? 's-warn' : 's-err';
  let text;
  try { text = typeof data === 'string' ? data : JSON.stringify(data, null, 2); }
  catch { text = String(data); }

  return h('div', { className: 'card response-card' },
    h('div', { className: 'response-meta' },
      h('span', { className: 'status-pill ' + cls }, status === 0 ? 'ERR' : `${status} ${statusText}`),
      h('span', { className: 'meta-item' }, `${ms} ms`),
      h('span', { className: 'meta-item' }, `${size} B`)
    ),
    h('pre', { className: 'response-body' }, text)
  );
}

/* ============ History panel ============ */
function HistoryPanel({ history, setHistory, onPick }) {
  return h('aside', { className: 'card history-card' },
    h('div', { className: 'card-header' },
      h('h3', { className: 'card-title' }, 'History'),
      history.length > 0 && h('button', { className: 'btn-ghost', onClick: () => setHistory([]) }, 'Clear')
    ),
    h('div', { className: 'history-list' },
      history.length === 0 && h('p', { className: 'empty' }, 'Aún no hay peticiones'),
      history.map((item) =>
        h('button', {
          key: item.id, className: 'history-item',
          onClick: () => onPick(item),
        },
          h('div', { className: 'history-method method-' + item.method.toLowerCase() }, item.method),
          h('div', { className: 'history-url' }, item.url),
          h('div', { className: 'history-status ' + (item.status < 400 ? 's-ok' : 's-err') }, item.status)
        )
      )
    )
  );
}

/* ============ App ============ */
function App() {
  const [method, setMethod] = useState('GET');
  const [url, setUrl] = useState('');
  const [headers, setHeaders] = useState(DEFAULT_HEADERS);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
  });

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, 30))); } catch {}
  }, [history]);

  const send = useCallback(async () => {
    if (!url.trim() || loading) return;
    setLoading(true);
    setResponse(null);
    const start = performance.now();

    const reqHeaders = {};
    headers.forEach((x) => { if (x.enabled && x.key.trim()) reqHeaders[x.key.trim()] = x.value; });

    const config = { method, url: url.trim(), headers: reqHeaders, validateStatus: () => true };
    if (!['GET', 'HEAD'].includes(method) && body.trim()) {
      try { config.data = JSON.parse(body); }
      catch { config.data = body; }
    }

    try {
      const res = await axios(config);
      const ms = Math.round(performance.now() - start);
      let size = 0;
      try { size = JSON.stringify(res.data)?.length || 0; } catch {}
      setResponse({
        status: res.status, statusText: res.statusText || '',
        ms, size, data: res.data,
      });
      setHistory((prev) => [
        { id: uid(), method, url: url.trim(), body, headers, at: Date.now(), status: res.status },
        ...prev,
      ].slice(0, 30));
    } catch (err) {
      const ms = Math.round(performance.now() - start);
      setResponse({
        status: 0, statusText: 'Network Error',
        ms, size: 0, data: { error: err.message },
      });
    } finally {
      setLoading(false);
    }
  }, [url, method, headers, body, loading]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [send]);

  return h('div', { className: 'app' },
    h(Header),
    h('main', { className: 'layout' },
      h('section', { className: 'builder' },
        h('div', { className: 'url-bar' },
          h(MethodTabs, { value: method, onChange: setMethod }),
          h('input', {
            className: 'url-input',
            value: url,
            onChange: (e) => setUrl(e.target.value),
            placeholder: 'https://tu-api.com/endpoint',
            spellCheck: false,
          }),
          h('button', {
            className: 'send-btn', onClick: send,
            disabled: loading || !url.trim(),
          }, loading ? h('span', { className: 'spinner' }) : 'Send ↵')
        ),
        h(HeadersEditor, { headers, setHeaders }),
        h(BodyEditor, { body, setBody, method }),
        h(ResponseViewer, { response, loading })
      ),
      h(HistoryPanel, {
        history, setHistory,
        onPick: (item) => {
          setMethod(item.method);
          setUrl(item.url);
          setBody(item.body || '');
          setHeaders(item.headers && item.headers.length ? item.headers : DEFAULT_HEADERS());
        },
      })
    ),
    h('footer', { className: 'app-footer' }, "Ctrl+Enter para enviar • Nexu's Light API Client")
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));