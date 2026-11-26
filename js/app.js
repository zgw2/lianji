import { loadAll, seedExercises, S } from './repo.js';
import { loadDemo } from './demo.js';
import { requestPersist } from './idb.js';
import { setRenderer, currentRoute, go, back } from './router.js';
import { h } from './util.js';
import { icon, unlockAudio } from './ui.js';
import { runLeave } from './lifecycle.js';
import { startOrResume } from './actions.js';

import homeView from './views/home.js';
import exercisesView from './views/exercises.js';
import sessionView from './views/session.js';
import historyView from './views/history.js';
import statsView from './views/stats.js';
import meView from './views/me.js';
import planView from './views/plan.js';
import dayView from './views/day.js';

const VIEWS = {
  home: homeView,
  exercises: exercisesView,
  session: sessionView,
  history: historyView,
  stats: statsView,
  me: meView,
  plan: planView,
  day: dayView,
};

const root = document.getElementById('app');
let tabbar = null;
let lastKey = '';

const TABS = [
  { key: 'home', icon: 'train', label: '训练' },
  { key: 'exercises', icon: 'grid', label: '动作' },
  { key: 'fab', icon: 'plus', label: '' },
  { key: 'history', icon: 'clock', label: '历史' },
  { key: 'me', icon: 'user', label: '我的' },
];

function activeTab(route) {
  if (route.name === 'exercises') return 'exercises';
  if (['history', 'stats', 'day', 'plan'].includes(route.name)) return 'history';
  if (route.name === 'me') return 'me';
  return 'home';
}

function buildTabbar() {
  const el = h('div', { class: 'tabbar' });
  for (const t of TABS) {
    if (t.key === 'fab') {
      el.append(h('div', { class: 'tab-fab' },
        h('button', {
          'aria-label': '开始训练',
          onclick: () => { unlockAudio(); startOrResume(); },
        }, icon('plus', 26, 2.2))));
      continue;
    }
    el.append(h('button', {
      class: 'tab', dataset: { key: t.key },
      onclick: () => go('/' + t.key),
    }, icon(t.icon, 22), t.label));
  }
  return el;
}

function updateTabbar(route) {
  if (!tabbar) return;
  const active = activeTab(route);
  tabbar.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.key === active));
  // 沉浸页隐藏 tabbar
  tabbar.style.display = ['session', 'plan', 'day'].includes(route.name) ? 'none' : 'flex';
}

function render() {
  const route = currentRoute();
  const key = route.name + '/' + (route.params || []).join('/');
  // 同一页面内的局部刷新（打勾、改组数…）不要跳回顶部
  const sameView = key === lastKey;
  const scrollY = window.scrollY;
  lastKey = key;

  const view = VIEWS[route.name] || VIEWS.home;
  runLeave();
  let node;
  try {
    node = view(route.params, route.query);
  } catch (err) {
    console.error(err);
    node = h('div', { class: 'page' }, h('div', { class: 'empty' }, '页面出错了：' + err.message));
  }
  root.replaceChildren(node);
  updateTabbar(route);
  if (!sameView) node.classList.add('enter');
  if (sameView) {
    // 等新 DOM 布局完成后再还原，避免被 clamp 到更小的位置
    window.scrollTo(0, scrollY);
    requestAnimationFrame(() => window.scrollTo(0, scrollY));
  } else {
    window.scrollTo(0, 0);
  }
}

let booted = false;
async function boot() {
  if (booted) return;
  booted = true;
  root.replaceChildren(h('div', { class: 'page' }, h('div', { class: 'empty' }, '加载中…')));
  try {
    await loadAll();
  } catch (e) {
    root.replaceChildren(h('div', { class: 'page' }, h('div', { class: 'empty' }, '数据库打不开：' + e.message)));
    return;
  }
  if (!S.exercises.length) {
    try {
      const res = await fetch('data/exercises.json');
      const list = await res.json();
      await seedExercises(list);
    } catch (e) { console.error('动作库加载失败', e); }
  }
  // ?demo=1 时载入示例数据（空库才会写）
  try {
    if (new URLSearchParams(location.search).get('demo') === '1') await loadDemo();
  } catch (e) { console.error(e); }
  requestPersist();
  tabbar = buildTabbar();
  document.body.append(tabbar);       // 固定定位，挂在 body 上，避免每次渲染重建
  setRenderer(render);
  render();
  setupEdgeSwipe();
  registerSW();
  // 首次解锁音频（iOS 需用户手势）
  document.addEventListener('touchstart', () => unlockAudio(), { once: true });
  document.addEventListener('click', () => unlockAudio(), { once: true });
}

// 从左边缘向右滑 = 返回（子页面才行，模拟 iOS 手势）
function setupEdgeSwipe() {
  const SUB = ['plan', 'day', 'session'];
  let start = null;
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { start = null; return; }
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, edge: t.clientX <= 30 && !document.querySelector('.sheet-mask') };
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!start || !start.edge) { start = null; return; }
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    start = null;
    if (dx > 70 && dy < 70 && SUB.includes(currentRoute().name)) back();
  }, { passive: true });
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

window.addEventListener('DOMContentLoaded', boot);
if (document.readyState !== 'loading') boot();
