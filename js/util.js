// 通用小工具：DOM 构造、日期、数值
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class' || k === 'className') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v);
    }
  }
  for (const kid of kids.flat(9)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const frag = (...kids) => {
  const f = document.createDocumentFragment();
  for (const k of kids.flat(9)) if (k != null && k !== false) f.append(k.nodeType ? k : document.createTextNode(String(k)));
  return f;
};

export function uid(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---- 日期 ----
export const pad = (n) => String(n).padStart(2, '0');
export function dateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return dateStr(d);
}
export function todayStr() { return dateStr(new Date()); }
export const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
export function weekdayCN(s) { return '周' + WEEK_CN[parseDate(s).getDay()]; }
export function monthLabel(s) { const d = parseDate(s); return `${d.getFullYear()}年${d.getMonth() + 1}月`; }
export function humanDate(s) {
  const d = parseDate(s);
  const t = todayStr();
  if (s === t) return '今天';
  if (s === addDays(t, -1)) return '昨天';
  if (s === addDays(t, 1)) return '明天';
  return `${d.getMonth() + 1}月${d.getDate()}日 ${weekdayCN(s)}`;
}

// ---- 数值 ----
export function num(v) {
  const n = Number(v);
  if (!isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}
export function fmt(v) {
  const n = num(v);
  return Number.isInteger(n) ? String(n) : String(n);
}
export function fmtVol(v) {
  const n = Math.round(num(v));
  if (n >= 10000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}
export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

export function debounce(fn, ms = 150) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
export function deepClone(o) { return JSON.parse(JSON.stringify(o)); }
export function sum(arr, f = (x) => x) { return arr.reduce((a, b) => a + (Number(f(b)) || 0), 0); }
export function groupBy(arr, f) {
  const m = new Map();
  for (const x of arr) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
}
