// 某一天：查看 / 编辑 / 复制 / 删除
import { h, humanDate, fmtVol, fmtDuration, num, todayStr, uid } from '../util.js';
import { S, saveWorkout, workoutsOf, removeWorkout } from '../repo.js';
import { go, back } from '../router.js';
import { icon, sheet, toast, confirmSheet, backBtn } from '../ui.js';
import { workoutCapacity, workoutSets, workoutDuration, cloneWorkout } from '../logic.js';
import { startEmptyWorkout, pickDate } from '../actions.js';
import { shareCardSheet } from '../shareCard.js';
import { compactSets } from './session.js';

export async function copyDayTo(fromDate, toDate) {
  const list = workoutsOf(fromDate);
  if (!list.length) { toast('这天没有训练'); return; }
  for (const w of list) await saveWorkout(cloneWorkout(w, uid('w'), toDate));
  toast(`已复制 ${list.length} 次训练到 ${humanDate(toDate)}`);
  go('/day/' + toDate);
}

export default function dayView([date]) {
  const page = h('div', { class: 'page' });
  const list = workoutsOf(date);

  page.append(h('div', { class: 'nav' },
    backBtn(() => back()),
    h('div', { class: 'title grow' }, humanDate(date)),
    h('button', { class: 'nav-btn', onclick: () => menu() }, icon('more', 20))));

  if (date === todayStr() && !list.length) { /* 空状态照常显示 */ }

  if (!list.length) {
    page.append(h('div', { class: 'card', style: { marginTop: '10px', textAlign: 'center', padding: '28px 16px' } },
      h('div', { style: { fontSize: '15px', fontWeight: '600' } }, '这天还没有记录'),
      h('div', { class: 'small muted', style: { marginTop: '6px' } }, '忘了记？现在补录也是一样的'),
      h('div', { style: { marginTop: '16px' } },
        h('button', { class: 'btn primary', style: { width: '100%' }, onclick: () => startEmptyWorkout(date) }, '记录这一天'))));
    if (S.templates.length) {
      page.append(h('div', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '用模版开始')),
        ...S.templates.map((t) => h('div', {
          class: 'plan-card', onclick: async () => {
            const { startFromTemplate } = await import('../actions.js');
            startFromTemplate(t, date);
          },
        },
          h('div', { class: 'dot', style: { background: t.color || 'var(--primary)' } }),
          h('div', { class: 'grow' }, h('div', { class: 'name' }, t.name),
            h('div', { class: 'meta' }, `${t.items.length} 个动作`)),
          icon('right', 18)))));
    }
    return page;
  }

  const total = list.reduce((a, w) => a + workoutCapacity(w), 0);
  const totalSets = list.reduce((a, w) => a + workoutSets(w), 0);
  page.append(h('div', { class: 'stat-cards', style: { marginTop: '10px' } },
    h('div', { class: 'stat-card' }, h('div', { class: 'k' }, '总容量'), h('div', { class: 'v' }, fmtVol(total), h('span', { class: 'u' }, 'kg'))),
    h('div', { class: 'stat-card' }, h('div', { class: 'k' }, '总组数'), h('div', { class: 'v' }, String(totalSets), h('span', { class: 'u' }, '组')))));

  for (const w of list) {
    const cap = workoutCapacity(w);
    page.append(h('div', { class: 'card', style: { marginTop: '10px' } },
      h('div', { class: 'row' },
        h('div', { class: 'grow' },
          h('div', { style: { fontSize: '17px', fontWeight: '700' } }, w.name || '训练'),
          h('div', { class: 'small muted', style: { marginTop: '3px' } },
            `${fmtDuration(workoutDuration(w))} · ${w.items.length} 个动作 · ${workoutSets(w)} 组 · ${fmtVol(cap)}kg`)),
        h('button', { class: 'nav-btn', onclick: () => wMenu(w) }, icon('more', 20))),
      h('div', { style: { marginTop: '10px' } },
        ...w.items.map((it) => h('div', { class: 'row', style: { padding: '6px 0', borderTop: '1px solid var(--line-2)' } },
          h('span', { class: 'grow', style: { fontSize: '13px' } }, it.name),
          h('span', { class: 'small muted' },
            compactSets((it.sets || []).filter((s) => !s.warmup && num(s.reps) > 0)))))),
      h('div', { style: { marginTop: '10px' } },
        h('button', { class: 'btn ghost', style: { width: '100%', height: '38px', background: '#F6F7F9', fontSize: '14px' }, onclick: () => go('/session/' + w.id) }, w.done ? '查看 / 编辑' : '继续训练'))));
  }

  function wMenu(w) {
    const body = h('div', null,
      h('div', { class: 'sheet-item', onclick: () => { s.close(); go('/session/' + w.id); } },
        icon('edit', 19), h('span', { class: 'grow' }, '编辑这次训练')),
      h('div', { class: 'sheet-item', onclick: async () => { s.close(); const d = await pickDate({ title: '复制到哪一天' }); if (d) { await saveWorkout(cloneWorkout(w, uid('w'), d)); toast('已复制到 ' + humanDate(d)); go('/day/' + d); } } },
        icon('copy', 19), h('span', { class: 'grow' }, '复制到其他日期')),
      h('div', { class: 'sheet-item', onclick: () => { s.close(); shareCardSheet(w); } },
        icon('share', 19), h('span', { class: 'grow' }, '生成分享图')),
      h('div', { class: 'sheet-item danger', onclick: async () => {
        s.close();
        const ok = await confirmSheet({ title: '删除这次训练？', message: w.name, okText: '删除', danger: true });
        if (ok) { await removeWorkout(w.id); toast('已删除'); go('/day/' + date); }
      } }, icon('trash', 19), h('span', { class: 'grow' }, '删除')));
    const s = sheet({ title: w.name || '训练', body });
  }

  function menu() {
    const body = h('div', null,
      h('div', { class: 'sheet-item', onclick: async () => {
        s.close();
        const to = await pickDate({ title: '复制到哪一天', base: date });
        if (!to) return;
        if (to === date) { toast('目标日期相同'); return; }
        await copyDayTo(date, to);
      } },
        icon('copy', 19), h('span', { class: 'grow' }, '复制整天训练')),
      h('div', { class: 'sheet-item', onclick: () => { s.close(); startEmptyWorkout(date); } },
        icon('plus', 19), h('span', { class: 'grow' }, '再补录一次训练')));
    const s = sheet({ title: humanDate(date), body });
  }

  return page;
}
