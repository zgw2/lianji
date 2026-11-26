// 极简 hash 路由
let renderer = null;

export function setRenderer(fn) { renderer = fn; }

export function currentRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  const query = {};
  if (queryPart) for (const kv of queryPart.split('&')) { const [k, v] = kv.split('='); query[decodeURIComponent(k)] = decodeURIComponent(v || ''); }
  return { name: segs[0] || 'home', params: segs.slice(1), query, path: raw };
}

export function go(path, { replace = false } = {}) {
  const target = '#' + (path.startsWith('/') ? path : '/' + path);
  if (location.hash === target) { renderer && renderer(); return; }
  if (replace) history.replaceState(null, '', target);
  else location.hash = target;
  if (replace && renderer) renderer();
}

export function back() {
  if (history.length > 1) history.back();
  else go('/home', { replace: true });
}

export function refresh() { renderer && renderer(); }

window.addEventListener('hashchange', () => renderer && renderer());
