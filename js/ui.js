import { h } from './util.js';

const P = {
  train: 'M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.2 2',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  user: 'M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5zM4.5 20.5c.9-3.6 3.8-5.5 7.5-5.5s6.6 1.9 7.5 5.5',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 19l-7-7 7-7',
  right: 'M9 5l7 7-7 7',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  check: 'M4.5 12.5l5 5 10-11',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  share: 'M12 15V4M8 8l4-4 4 4M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5',
  gear: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.2a1.9 1.9 0 1 1-3.8 0v-.1a1.6 1.6 0 0 0-2.8-1.1l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1A1.6 1.6 0 0 0 3.9 15H3.7a1.9 1.9 0 1 1 0-3.8h.2A1.6 1.6 0 0 0 5 8.4l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1A1.6 1.6 0 0 0 10.5 4.6V4.4a1.9 1.9 0 1 1 3.8 0v.2a1.6 1.6 0 0 0 2.7 1.1l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.2a1.9 1.9 0 1 1 0 3.8h-.2a1.6 1.6 0 0 0-1.4 1z',
  calendar: 'M4 6.5h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  play: 'M7 4.5l12 7.5-12 7.5z',
  dumbbell2: 'M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12',
  edit: 'M4 20h4l10-10-4-4L4 16v4zM14.5 5.5l4 4',
  timer: 'M12 8v5M9 2h6M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  download: 'M12 4v11M8 11l4 4 4-4M5 20h14',
  upload: 'M12 16V5M8 9l4-4 4 4M5 20h14',
  flame: 'M12 3s5 4.2 5 9a5 5 0 0 1-10 0c0-1.7.6-3 1.4-4.2C9.6 6.6 12 6 12 3z',
};

/** 带文字的返回按钮：比光秃秃的箭头好认 */
export function backBtn(onClick, label = '返回') {
  return h('button', { class: 'nav-back', onclick: onClick, 'aria-label': label },
    icon('back', 20), h('span', null, label));
}

export function icon(name, size = 22, stroke = 1.8) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', stroke);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', P[name] || P.grid);
  svg.append(p);
  return svg;
}

// ---------- toast ----------
export function toast(msg, ms = 1800) {
  const root = document.getElementById('toast-root');
  const el = h('div', { class: 'toast' }, msg);
  root.append(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(() => el.remove(), 260); }, ms);
}

// ---------- 底部弹层 ----------
export function sheet({ title, body, actions = [], onClose, dismissible = true } = {}) {
  const root = document.getElementById('sheet-root');
  const mask = h('div', { class: 'sheet-mask' });
  const content = h('div', { class: 'sheet' },
    h('div', { class: 'sheet-handle' }),
    title ? h('div', { class: 'sheet-title' }, title) : null,
    typeof body === 'function' ? body(close) : body,
  );
  mask.append(content);
  let closed = false;
  function close() {
    if (closed) return; closed = true;
    mask.style.opacity = '0'; mask.style.transition = 'opacity .16s';
    setTimeout(() => mask.remove(), 170);
    onClose && onClose();
  }
  if (dismissible) {
    mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
    const onKey = (e) => { if (e.key === 'Escape') { close(); window.removeEventListener('keydown', onKey); } };
    window.addEventListener('keydown', onKey);
  }
  root.append(mask);
  return { close, el: content };
}

export function actionSheet(title, items) {
  return new Promise((resolve) => {
    const body = h('div', null, ...items.map((it) =>
      h('div', {
        class: 'sheet-item' + (it.danger ? ' danger' : ''),
        onclick: () => { resolve(it.value !== undefined ? it.value : it.label); s.close(); },
      }, it.icon ? icon(it.icon, 19) : null, h('span', { class: 'grow' }, it.label),
        it.right ? h('span', { class: 'right' }, it.right) : null)));
    const s = sheet({ title, body, onClose: () => resolve(null) });
  });
}

export function promptSheet({ title, value = '', placeholder = '', multiline = false, okText = '确定' }) {
  return new Promise((resolve) => {
    const input = multiline
      ? h('textarea', { class: 'note-input', placeholder, rows: 3, style: { minHeight: '76px' } })
      : h('input', { class: 'note-input', placeholder, value });
    input.value = value;
    setTimeout(() => input.focus(), 120);
    const body = h('div', null, input,
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', onclick: () => { resolve(null); s.close(); } }, '取消'),
        h('button', {
          class: 'btn primary', onclick: () => { const v = input.value; resolve(v); s.close(); },
        }, okText)));
    const s = sheet({ title, body, onClose: () => resolve(null) });
  });
}

export function confirmSheet({ title = '确认', message = '', okText = '确定', danger = false }) {
  return new Promise((resolve) => {
    const body = h('div', null,
      message ? h('div', { style: { color: 'var(--text-2)', fontSize: '14px', padding: '0 4px 6px' } }, message) : null,
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', onclick: () => { resolve(false); s.close(); } }, '取消'),
        h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), style: danger ? { background: '#FEE4E2' } : null, onclick: () => { resolve(true); s.close(); } }, okText)));
    const s = sheet({ title, body, onClose: () => resolve(false) });
  });
}

// ---------- 小控件 ----------
export function segControl(options, value, onPick) {
  return h('div', { class: 'seg' }, ...options.map((o) =>
    h('button', { class: value === o.value ? 'on' : '', onclick: () => onPick(o.value) }, o.label)));
}
export function plainTabs(options, value, onPick) {
  return h('div', { class: 'seg plain' }, ...options.map((o) =>
    h('button', { class: value === o.value ? 'on' : '', onclick: () => onPick(o.value) }, o.label)));
}
export function btn(label, opts = {}) {
  return h('button', { class: 'btn ' + (opts.kind || 'primary'), onclick: opts.onClick }, label);
}

// 轻提示音 + 震动（iOS 无 vibrate，自动忽略）
let audioCtx = null;
export function beep(times = 3) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    for (let i = 0; i < times; i++) {
      const t0 = audioCtx.currentTime + i * 0.28;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.28, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + 0.24);
    }
  } catch (e) { /* 静默 */ }
  try { navigator.vibrate && navigator.vibrate([180, 90, 180, 90, 180]); } catch (e) { /* ignore */ }
}
export function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) { /* ignore */ }
}
export async function keepAwake(on) {
  try {
    if (on && navigator.wakeLock && !window.__wakeLock) {
      window.__wakeLock = await navigator.wakeLock.request('screen');
      window.__wakeLock.addEventListener('release', () => { window.__wakeLock = null; });
    } else if (!on && window.__wakeLock) {
      await window.__wakeLock.release(); window.__wakeLock = null;
    }
  } catch (e) { /* 不支持就算了 */ }
}
