// 动作选择器（底部弹层）：搜索 + 部位筛选 + 最近使用 + 自建
import { h } from './util.js';
import { S, findEx, addExercise, exerciseCount } from './repo.js';
import { sheet, toast, promptSheet, actionSheet } from './ui.js';

const BODIES = ['胸', '背', '肩', '腿', '臀', '手臂', '小腿', '腹部', '斜方肌', '拉伸', '其他'];

export function recentExercises(limit = 12) {
  const seen = new Set();
  const out = [];
  const ws = [...S.workouts].sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const w of ws) {
    for (const it of w.items || []) {
      if (seen.has(it.exId)) continue;
      seen.add(it.exId);
      const ex = findEx(it.exId);
      if (ex) out.push(ex);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export function openPicker({ title = '选择动作', presetBody = null } = {}) {
  return new Promise((resolve) => {
    let body = presetBody;
    let kw = '';
    const list = h('div', { style: { paddingBottom: '6px' } });
    const chips = h('div', { class: 'chips' });
    const input = h('input', { placeholder: '输入动作名字搜索', oninput: (e) => { kw = e.target.value.trim(); draw(); } });

    function drawChips() {
      chips.replaceChildren(
        h('button', { class: 'chip' + (body === null ? ' on' : ''), onclick: () => { body = null; drawChips(); draw(); } }, '最近'),
        ...BODIES.map((b) => h('button', {
          class: 'chip' + (body === b ? ' on' : ''),
          onclick: () => { body = b; drawChips(); draw(); },
        }, b)),
      );
    }

    function draw() {
      let rows;
      if (kw) {
        rows = S.exercises.filter((e) => e.name.includes(kw)).slice(0, 60);
      } else if (body === null) {
        const recent = recentExercises(12);
        rows = recent.length ? recent : S.exercises.slice(0, 40);
      } else {
        rows = S.exercises.filter((e) => e.body === body).slice(0, 80);
      }
      if (!rows.length) {
        list.replaceChildren(h('div', { class: 'empty' }, '没找到，换个词试试'));
        return;
      }
      list.replaceChildren(...rows.map((e) => h('div', {
        class: 'ex-row',
        onclick: () => { resolve(e); inst.close(); },
      },
        h('div', { class: 'grow' },
          h('div', { style: { fontSize: '15px', fontWeight: '500' } }, e.name),
          h('div', { class: 'small muted' }, `${e.body || '其他'} · ${e.equip || '其他'}${e.type === 'bodyweight' ? ' · 自重' : ''}`)),
        exerciseCount(e.id) ? h('span', { class: 'pill' }, `${exerciseCount(e.id)}次`) : null,
      )));
    }

    const bodyBox = h('div', null,
      h('div', { class: 'search', style: { marginBottom: '10px' } }, input),
      chips,
      list,
      h('div', {
        class: 'ex-row', style: { justifyContent: 'center', color: 'var(--primary)', fontWeight: '600' },
        onclick: async () => {
          const name = await promptSheet({ title: '新建动作', placeholder: '动作名称，例如：绳索面拉', okText: '下一步' });
          if (!name) return;
          const pickBody = await actionSheet('选择部位', BODIES.map((b) => ({ label: b })));
          const ex = await addExercise({ name: name.trim(), body: pickBody || '其他' });
          toast('已添加');
          resolve(ex);
          inst.close();
        },
      }, '＋ 新建自定义动作'),
    );

    drawChips();
    draw();
    const inst = sheet({ title, body: bodyBox, onClose: () => resolve(null) });
  });
}
