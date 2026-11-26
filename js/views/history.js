// 历史：月历（容量 + 计划标签）→ 点某天看详情
import { h, todayStr, monthLabel, fmtVol } from '../util.js';
import { S } from '../repo.js';
import { go } from '../router.js';
import { icon, plainTabs, sheet } from '../ui.js';
import { monthMatrix, daySummaries, aggregate } from '../logic.js';
import { startEmptyWorkout, pickDate } from '../actions.js';
import { refresh } from '../router.js';
import { copyDayTo } from './day.js';

let curMonth = todayStr().slice(0, 7);

export function setMonth(ym) { curMonth = ym; }

export default function historyView() {
  const [y, m] = curMonth.split('-').map(Number);
  const page = h('div', { class: 'page' });

  page.append(h('div', { class: 'head' },
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('div', { class: 'h1' }, '训练记录')),
      h('button', { class: 'nav-btn', onclick: () => go('/me') }, icon('gear', 20))),
    h('div', { style: { marginTop: '12px' } },
      plainTabs([{ value: 'history', label: '历史' }, { value: 'stats', label: '统计' }], 'history', (v) => go('/' + v)))));

  // 月份切换
  page.append(h('div', { class: 'cal-head' },
    h('button', { class: 'nav-btn', onclick: () => shift(-1) }, icon('back', 20)),
    h('div', { class: 'cal-month' }, monthLabel(curMonth + '-01')),
    h('button', { class: 'nav-btn', onclick: () => shift(1) }, icon('right', 20)),
    h('div', { class: 'grow' }),
    curMonth === todayStr().slice(0, 7) ? null : h('button', {
      class: 'sec-more', style: { color: 'var(--primary)', marginRight: '10px' },
      onclick: () => { curMonth = todayStr().slice(0, 7); refresh(); },
    }, '回到本月'),
    h('button', { class: 'sec-more', style: { color: 'var(--primary)', marginRight: '10px' }, onclick: () => reportSheet() }, '月报'),
    h('button', { class: 'sec-more', onclick: () => manageSheet() }, '管理')));

  // 日历
  page.append(h('div', { class: 'cal-week' }, ...['一', '二', '三', '四', '五', '六', '日'].map((d) => h('div', null, d))));
  const grid = h('div', { class: 'cal-grid' });
  const matrix = monthMatrix(y, m);
  const sums = daySummaries(S.workouts);
  const today = todayStr();
  for (const row of matrix) {
    for (const cell of row) {
      if (!cell) { grid.append(h('div', { class: 'cal-cell empty' })); continue; }
      const s = sums.get(cell);
      const has = s && s.workouts.length;
      const el = h('div', { class: 'cal-cell' + (has ? ' has' : '') + (cell === today ? ' today' : '') },
        h('div', { class: 'd' }, String(Number(cell.slice(-2)))),
        has ? h('div', { class: 'vol' }, fmtVol(s.capacity)) : null,
        has ? h('div', { class: 'tag' + (s.rest ? ' rest' : '') }, shortName(s.names[0] || (s.rest ? '休息日' : '训练'))) : null);
      el.onclick = () => go('/day/' + cell);
      grid.append(el);
    }
  }
  page.append(grid);

  // 本月小结
  const start = curMonth + '-01';
  const end = new Date(y, m, 0);
  const endStr = `${y}-${String(m).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  const agg = aggregate(S.workouts, start, endStr, S.exIndex);
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '本月小结')),
    h('div', { class: 'stat-cards' },
      card('训练', agg.sessions, '次'),
      card('总容量', fmtVol(agg.capacity), 'kg'),
      card('总组数', agg.sets, '组'),
      card('训练时长', Math.round(agg.duration / 60), '分钟'))));

  function shift(delta) {
    let [yy, mm] = curMonth.split('-').map(Number);
    mm += delta;
    if (mm < 1) { mm = 12; yy--; }
    if (mm > 12) { mm = 1; yy++; }
    curMonth = `${yy}-${String(mm).padStart(2, '0')}`;
    refresh();
  }

  function reportSheet() {
    const byBody = Object.entries(agg.byBody).sort((a, b) => b[1].sets - a[1].sets);
    const maxSets = Math.max(1, ...byBody.map(([, v]) => v.sets));
    const body = h('div', null,
      h('div', { style: { fontSize: '13px', color: 'var(--sub)', marginBottom: '10px' } }, `${monthLabel(start)} · 共 ${agg.sessions} 次训练`),
      ...byBody.map(([b, v]) => h('div', { class: 'bar-item' },
        h('div', { class: 'top' }, h('span', null, b), h('span', null, `${v.sets} 组 · ${fmtVol(v.volume)}kg`)),
        h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: (v.sets / maxSets * 100) + '%' } })))),
      byBody.length ? null : h('div', { class: 'empty' }, '本月还没有训练'),
      h('div', { class: 'sheet-actions' }, h('button', { class: 'btn primary', onclick: () => s.close() }, '好')));
    const s = sheet({ title: '月报', body });
  }

  function manageSheet() {
    const body = h('div', null,
      h('div', { class: 'sheet-item', onclick: async () => { s.close(); const d = await pickDate({ title: '补录哪一天' }); if (d) startEmptyWorkout(d); } },
        icon('plus', 19), h('span', { class: 'grow' }, '补录某一天'), h('span', { class: 'right' }, '›')),
      h('div', { class: 'sheet-item', onclick: async () => {
        s.close();
        const from = await pickDate({ title: '复制哪一天的训练' });
        if (!from) return;
        const to = await pickDate({ title: '复制到哪一天', base: todayStr() });
        if (!to) return;
        copyDayTo(from, to);
      } },
        icon('copy', 19), h('span', { class: 'grow' }, '复制某天训练'), h('span', { class: 'right' }, '›')),
      h('div', { class: 'sheet-item', onclick: () => { s.close(); go('/me'); } },
        icon('download', 19), h('span', { class: 'grow' }, '数据备份 / 导出'), h('span', { class: 'right' }, '›')));
    const s = sheet({ title: '管理', body });
  }

  return page;
}

function card(k, v, u) {
  return h('div', { class: 'stat-card' },
    h('div', { class: 'k' }, k),
    h('div', { class: 'v' }, String(v), h('span', { class: 'u' }, u)));
}
export function shortName(n) {
  if (!n) return '训练';
  const first = n.split(/[·・\-—\s]/)[0] || n;
  return first.length > 4 ? first.slice(0, 4) : first;
}
