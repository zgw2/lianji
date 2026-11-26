// 动作库：左侧部位导航 + 右侧按器械分组
import { h } from '../util.js';
import { S, addExercise, updateExercise, removeExercise, saveWorkout, exerciseCount, findEx } from '../repo.js';
import { go } from '../router.js';
import { icon, sheet, actionSheet, promptSheet, toast, confirmSheet } from '../ui.js';

import { activeWorkout, newEmptyWorkout } from '../actions.js';
import { uid } from '../util.js';
import { exerciseHistory } from '../logic.js';

const BODIES = ['全部', '胸', '背', '肩', '腿', '臀', '手臂', '小腿', '腹部', '斜方肌', '拉伸', '其他'];
let curBody = '全部';
let kw = '';

export default function exercisesView() {
  const page = h('div', { class: 'page', style: { paddingBottom: 0 } });

  page.append(h('div', { class: 'head', style: { paddingBottom: '6px' } },
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('div', { class: 'h1' }, '动作库')),
      h('button', { class: 'nav-btn', onclick: () => createCustom() }, icon('plus', 22)))));

  const search = h('input', {
    placeholder: '输入动作名字搜索', value: kw,
    oninput: (e) => { kw = e.target.value.trim(); draw(); },
  });
  page.append(h('div', { class: 'search', style: { marginBottom: '10px' } }, icon('search', 18), search));

  const nav = h('div', { class: 'lib-nav' });
  const bodyBox = h('div', { class: 'lib-body' });
  page.append(h('div', { class: 'lib' }, nav, bodyBox));

  function drawNav() {
    nav.replaceChildren(...BODIES.map((b) => h('button', {
      class: curBody === b ? 'on' : '',
      onclick: () => { curBody = b; drawNav(); draw(); bodyBox.scrollTop = 0; },
    }, b)));
  }

  function draw() {
    if (kw) {
      const rows = S.exercises.filter((e) => e.name.includes(kw)).slice(0, 80);
      bodyBox.replaceChildren(...rows.map((e) => rowOf(e)));
      if (!rows.length) bodyBox.replaceChildren(h('div', { class: 'empty' }, '没找到，可以新建自定义动作'));
      return;
    }
    const list = S.exercises.filter((e) => curBody === '全部' || e.body === curBody);
    const groups = new Map();
    for (const e of list) {
      const k = e.equip || '其他';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    const order = ['杠铃', '哑铃', '器械', '悍马机', '史密斯', '绳索', '弹力带', '自重', '其他'];
    const keys = [...groups.keys()].sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    const kids = [];
    for (const k of keys) {
      kids.push(h('div', { class: 'sec-head', style: { margin: '10px 0 8px' } },
        h('div', { style: { fontSize: '15px', fontWeight: '700' } }, k),
        h('span', { class: 'small muted' }, `${groups.get(k).length}`)));
      kids.push(h('div', { class: 'ex-grid' }, ...groups.get(k).slice(0, 60).map((e) => cardOf(e))));
    }
    bodyBox.replaceChildren(...(kids.length ? kids : [h('div', { class: 'empty' }, '这个部位还没有动作')]));
  }

  function cardOf(e) {
    const cnt = exerciseCount(e.id);
    const glyph = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#9FB2CC" stroke-width="1.6" stroke-linecap="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>';
    return h('div', { class: 'ex-card', onclick: () => detail(e) },
      h('div', { class: 'thumb', html: glyph }),
      cnt ? h('div', { class: 'cnt' }, `${cnt}次`) : null,
      e.type === 'bodyweight' ? h('div', { class: 'tag' }, '自重') : null,
      h('div', { class: 'nm' }, e.name));
  }

  function rowOf(e) {
    return h('div', { class: 'ex-row', onclick: () => detail(e) },
      h('div', { class: 'grow' },
        h('div', { style: { fontSize: '15px', fontWeight: '500' } }, e.name),
        h('div', { class: 'small muted' }, `${e.body || '其他'} · ${e.equip || '其他'}`)),
      exerciseCount(e.id) ? h('span', { class: 'pill' }, `${exerciseCount(e.id)}次`) : null);
  }

  async function detail(e) {
    const hist = exerciseHistory(S.workouts, e.id).slice(-5).reverse();
    const body = h('div', null,
      h('div', { class: 'small muted' }, `${e.body || '其他'} · ${e.equip || '其他'}${e.type === 'bodyweight' ? ' · 自重' : ''}`),
      hist.length ? h('div', { style: { marginTop: '12px' } },
        h('div', { style: { fontWeight: '600', marginBottom: '4px' } }, '最近记录'),
        ...hist.map((x) => h('div', { class: 'row', style: { padding: '7px 0', borderTop: '1px solid var(--line-2)' } },
          h('span', { class: 'grow small' }, x.date),
          h('span', { class: 'small muted' }, `${x.weight || '自重'}×${x.reps} · ${x.sets}组`)))) : h('div', { class: 'empty' }, '还没有练过'),
      e.custom ? h('div', { class: 'sheet-item', style: { marginTop: '8px' }, onclick: async () => {
        s.close();
        const v = await promptSheet({ title: '重命名动作', value: e.name, okText: '保存' });
        if (v && v.trim()) { const row = findEx(e.id); row.name = v.trim(); await updateExercise(row); toast('已改名'); kw = v.trim(); draw(); }
      } }, icon('edit', 18), h('span', { class: 'grow' }, '重命名这个动作')) : null,
      e.custom ? h('div', { class: 'sheet-item danger', onclick: async () => {
        s.close();
        const used = exerciseCount(e.id);
        const ok = await confirmSheet({
          title: '删除这个动作？',
          message: used ? `它在 ${used} 次训练里出现过，历史记录会保留，只是动作库里没有了。` : '动作库里将不再显示它。',
          okText: '删除', danger: true,
        });
        if (!ok) return;
        await removeExercise(e.id);
        toast('已删除');
        kw = ''; draw();
      } }, icon('trash', 18), h('span', { class: 'grow' }, '删除这个动作')) : null,
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', onclick: () => { s.close(); editMeta(e); } }, '改分类'),
        h('button', { class: 'btn primary', onclick: async () => { s.close(); await addToToday(e); } }, '加入今天训练')));
    const s = sheet({ title: e.name, body });
  }

  async function addToToday(e) {
    let w = activeWorkout();
    if (!w) { w = newEmptyWorkout(); await saveWorkout(w); }
    if (w.items.some((it) => it.exId === e.id)) {
      w.items.push({ ...blankItem(e), sets: blankItem(e).sets });
    } else {
      w.items.push(blankItem(e));
    }
    await saveWorkout(w);
    go('/session/' + w.id);
  }

  async function editMeta(e) {
    const b = await actionSheet('部位', BODIES.slice(1).map((x) => ({ label: x })));
    if (!b) return;
    const row = findEx(e.id);
    row.body = b;
    await updateExercise(row);
    toast('已更新');
    go('/exercises');
  }

  async function createCustom() {
    const name = await promptSheet({ title: '新建动作', placeholder: '动作名称', okText: '下一步' });
    if (!name) return;
    const b = await actionSheet('部位', BODIES.slice(1).map((x) => ({ label: x })));
    await addExercise({ name: name.trim(), body: b || '其他' });
    toast('已添加');
    kw = name.trim();
    draw();
  }

  drawNav();
  draw();
  return page;
}

function blankItem(e, n = 3) {
  return {
    id: uid('i'), exId: e.id, name: e.name, body: e.body, equip: e.equip, type: e.type || 'weight',
    note: '', restSec: S.settings.restSec || 90,
    sets: Array.from({ length: n }, () => ({ id: uid('s'), weight: 0, reps: 10, done: false, warmup: false })),
  };
}
