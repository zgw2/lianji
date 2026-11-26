// 统计：部位热力图 / 组数对比 / 容量趋势 / 动作进步
import { h, todayStr, fmtVol, addDays, parseDate } from '../util.js';
import { S } from '../repo.js';
import { go, refresh } from '../router.js';
import { icon, plainTabs, sheet, toast } from '../ui.js';
import { rangeOf, aggregate, dailyVolumes, exerciseHistory, workoutCapacity } from '../logic.js';
import { ANTERIOR, POSTERIOR, MUSCLE_LABEL } from '../data/muscles.js';

let statType = 'week';
let anchor = todayStr();

export default function statsView() {
  const page = h('div', { class: 'page' });
  const r = rangeOf(statType, anchor);
  const cur = aggregate(S.workouts, r.start, r.end, S.exIndex);
  const prev = aggregate(S.workouts, r.prev.start, r.prev.end, S.exIndex);

  page.append(h('div', { class: 'head' },
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('div', { class: 'h1' }, '训练统计')),
      h('button', { class: 'nav-btn', onclick: () => go('/me') }, icon('gear', 20))),
    h('div', { style: { marginTop: '12px' } },
      plainTabs([{ value: 'history', label: '历史' }, { value: 'stats', label: '统计' }], 'stats', (v) => go('/' + v)))));

  // 周期切换
  page.append(h('div', { style: { marginTop: '14px' } },
    h('div', { class: 'seg' }, ...[['week', '周'], ['month', '月'], ['year', '年']].map(([v, l]) =>
      h('button', { class: statType === v ? 'on' : '', onclick: () => { statType = v; anchor = todayStr(); refresh(); } }, l)))));
  page.append(h('div', { class: 'cal-head', style: { paddingTop: '14px' } },
    h('button', { class: 'nav-btn', onclick: () => shift(-1) }, icon('back', 20)),
    h('div', { class: 'grow', style: { textAlign: 'center', fontSize: '14px', fontWeight: '600' } }, r.label),
    h('button', { class: 'nav-btn', onclick: () => shift(1) }, icon('right', 20))));

  // 概览数字
  page.append(h('div', { class: 'stat-cards' },
    card('训练次数', cur.sessions, '次', prev.sessions),
    card('训练容量', cur.capacity, 'kg', prev.capacity, fmtVol),
    card('总组数', cur.sets, '组', prev.sets),
    card('训练时长', mins(cur.duration), '分钟', prev.duration > 60 ? mins(prev.duration) : 0)));

  // 部位热力图
  const maxMuscle = Math.max(1, ...Object.values(cur.byMuscle).map((v) => v.sets));
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '部位概览'),
      h('span', { class: 'small muted' }, '按组数着色')),
    h('div', { class: 'card' },
      h('div', { class: 'body-map' },
        bodySvg(ANTERIOR, cur.byMuscle, maxMuscle),
        bodySvg(POSTERIOR, cur.byMuscle, maxMuscle)),
      h('div', { class: 'legend' },
        h('span', null, h('i', { style: { background: '#DCE0E8' } }), '未练'),
        h('span', null, h('i', { style: { background: '#C7DAFF' } }), '少'),
        h('span', null, h('i', { style: { background: '#4E8DF5' } }), '多'),
        h('span', null, h('i', { style: { background: '#1F5FD0' } }), '很多')),
      muscleList(cur.byMuscle, maxMuscle))));

  // 组数对比
  const bodies = [...new Set([...Object.keys(cur.byBody), ...Object.keys(prev.byBody)])];
  bodies.sort((a, b) => (cur.byBody[b] ? cur.byBody[b].sets : 0) - (cur.byBody[a] ? cur.byBody[a].sets : 0));
  const maxB = Math.max(1, ...bodies.map((b) => Math.max(cur.byBody[b] ? cur.byBody[b].sets : 0, prev.byBody[b] ? prev.byBody[b].sets : 0)));
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '组数对比'),
      h('div', { class: 'small muted' },
        h('span', { style: { color: '#C9D6EA' } }, '■ 上期 '), h('span', { style: { color: 'var(--primary)' } }, '■ 本期'))),
    h('div', { class: 'card' },
      bodies.length ? h('div', { class: 'bar-list' }, ...bodies.map((b) => {
        const cs = cur.byBody[b] ? cur.byBody[b].sets : 0;
        const ps = prev.byBody[b] ? prev.byBody[b].sets : 0;
        return h('div', { class: 'bar-item' },
          h('div', { class: 'top' }, h('span', null, b), h('span', null, `${cs} 组${ps ? ' / ' + ps : ''}`)),
          h('div', { class: 'bar-track' },
            h('div', { class: 'bar-fill prev', style: { width: (ps / maxB * 100) + '%' } }),
            h('div', { class: 'bar-fill', style: { width: (cs / maxB * 100) + '%', marginLeft: ps ? '-2px' : '0' } })));
      })) : h('div', { class: 'empty' }, '这个区间还没有训练'))));

  // 容量趋势
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '容量趋势')),
    h('div', { class: 'card' }, trendChart(r, cur))));

  // 动作排行
  const topEx = Object.entries(cur.byExercise).sort((a, b) => b[1].sets - a[1].sets).slice(0, 6);
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '动作排行')),
    h('div', { class: 'card' },
      topEx.length ? h('div', null, ...topEx.map(([id, v]) => h('div', {
        class: 'row', style: { padding: '11px 0', borderBottom: '1px solid var(--line-2)' },
        onclick: () => showExercise(id, v),
      },
        h('div', { class: 'grow' },
          h('div', { style: { fontSize: '14px', fontWeight: '500' } }, v.name),
          h('div', { class: 'small muted' }, `${v.body || '其他'} · ${v.sets} 组 · ${fmtVol(v.capacity)}kg`)),
        icon('right', 17)))) : h('div', { class: 'empty' }, '还没有数据'))));

  function shift(dir) {
    if (statType === 'week') {
      anchor = addDays(r.start, dir * 7);
    } else if (statType === 'month') {
      const [yy, mm] = r.start.split('-').map(Number);
      let m2 = mm + dir, y2 = yy;
      if (m2 < 1) { m2 = 12; y2--; }
      if (m2 > 12) { m2 = 1; y2++; }
      anchor = `${y2}-${String(m2).padStart(2, '0')}-01`;
    } else {
      anchor = `${parseDate(r.start).getFullYear() + dir}-06-01`;
    }
    refresh();
  }

  function showExercise(exId, v) {
    const hist = exerciseHistory(S.workouts, exId).slice(-12);
    const body = h('div', null,
      h('div', { class: 'small muted', style: { marginBottom: '10px' } }, `${v.body || '其他'} · 共 ${v.sets} 组`),
      hist.length ? sparkline(hist.map((x) => x.e1rm), { height: 90, color: '#2E7CF6' }) : h('div', { class: 'empty' }, '没有历史'),
      h('div', { style: { marginTop: '8px' } }, ...hist.slice().reverse().slice(0, 8).map((x) =>
        h('div', { class: 'row', style: { padding: '8px 0', borderTop: '1px solid var(--line-2)' } },
          h('span', { class: 'grow small' }, x.date),
          h('span', { class: 'small muted' }, `最佳 ${x.weight || '自重'}×${x.reps} · 估算1RM ${x.e1rm}kg`)))),
      h('div', { class: 'sheet-actions' }, h('button', { class: 'btn primary', onclick: () => s.close() }, '好')));
    const s = sheet({ title: v.name, body });
  }

  return page;
}

function mins(sec) {
  if (!sec) return 0;
  const m = sec / 60;
  const v = m < 10 ? Math.round(m * 10) / 10 : Math.round(m);
  return v || 0.1;   // 极短训练也别显示成 0
}

function card(k, v, u, prevVal, fmtFn = String) {
  const hasPrev = Number(prevVal) > 0;
  const pct = hasPrev ? Math.round(((Number(v) - Number(prevVal)) / Number(prevVal)) * 100) : 0;
  return h('div', { class: 'stat-card' },
    h('div', { class: 'k' }, k),
    h('div', { class: 'v' }, fmtFn(v), h('span', { class: 'u' }, u)),
    hasPrev
      ? h('div', { class: 'small', style: { marginTop: '4px', color: pct >= 0 ? 'var(--green)' : 'var(--danger)' } },
        `${pct >= 0 ? '↑' : '↓'} ${Math.abs(pct)}% 较上期`)
      : h('div', { class: 'small', style: { marginTop: '4px', color: 'var(--sub)' } }, '上期无数据'));
}

function colorFor(sets, max) {
  if (!sets) return '#DCE0E8';
  const t = Math.min(1, sets / Math.max(1, max));
  const stops = ['#DCE8FD', '#C7DAFF', '#8EB6FA', '#4E8DF5', '#1F5FD0'];
  return stops[Math.min(stops.length - 1, Math.floor(t * stops.length))];
}

function bodySvg(data, byMuscle, max) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 200');
  svg.setAttribute('width', '118');
  svg.setAttribute('height', '236');
  for (const grp of data) {
    const sets = byMuscle[grp.m] ? byMuscle[grp.m].sets : 0;
    for (const pts of grp.p) {
      const poly = document.createElementNS(NS, 'polygon');
      poly.setAttribute('points', pts);
      poly.setAttribute('fill', colorFor(sets, max));
      poly.setAttribute('stroke', '#FFFFFF');
      poly.setAttribute('stroke-width', '0.35');
      poly.addEventListener('click', () => {
        if (!sets) return;
        toast(`${MUSCLE_LABEL[grp.m] || grp.m}：${sets} 组`);
      });
      svg.append(poly);
    }
  }
  return svg;
}

function muscleList(byMuscle, max) {
  const entries = Object.entries(byMuscle).sort((a, b) => b[1].sets - a[1].sets).slice(0, 8);
  if (!entries.length) return h('div', { class: 'empty', style: { padding: '14px 0 4px' } }, '这个区间还没有训练记录');
  return h('div', { style: { marginTop: '10px' } }, ...entries.map(([m, v]) =>
    h('div', { class: 'row', style: { padding: '6px 0' } },
      h('span', { class: 'grow', style: { fontSize: '13px' } }, MUSCLE_LABEL[m] || m),
      h('span', { class: 'small muted' }, `${v.sets} 组`),
      h('div', { style: { width: '64px', height: '6px', borderRadius: '3px', background: '#EFF0F2', overflow: 'hidden', flex: 'none' } },
        h('div', { style: { width: (v.sets / max * 100) + '%', height: '100%', background: colorFor(v.sets, max) } })))));
}

function trendChart(r, agg) {
  const days = dailyVolumes(S.workouts, r.start, r.end);
  let buckets, labels;
  if (statType === 'week') {
    buckets = days.map((d) => ({ label: '周' + '一二三四五六日'[parseDate(d.date).getDay() === 0 ? 6 : parseDate(d.date).getDay() - 1], value: d.volume }));
  } else if (statType === 'month') {
    buckets = [];
    const startD = parseDate(r.start);
    const endD = parseDate(r.end);
    let cur = r.start;
    while (cur <= r.end) {
      const next = addDays(cur, 6) > r.end ? r.end : addDays(cur, 6);
      const v = days.filter((d) => d.date >= cur && d.date <= next).reduce((a, b) => a + b.volume, 0);
      buckets.push({ label: parseDate(cur).getDate() + '', value: v });
      cur = addDays(next, 1);
    }
  } else {
    buckets = Array.from({ length: 12 }, (_, i) => {
      const mm = String(i + 1).padStart(2, '0');
      const v = S.workouts.filter((w) => w.date >= `${r.start.slice(0, 4)}-${mm}-01` && w.date <= `${r.start.slice(0, 4)}-${mm}-31`)
        .reduce((a, w) => a + workoutCapacity(w), 0);
      return { label: (i + 1) + '月', value: v };
    });
  }
  const max = Math.max(1, ...buckets.map((b) => b.value));
  const W = 300, H = 96, bw = W / buckets.length;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H + 18}`);
  svg.setAttribute('class', 'spark');
  svg.setAttribute('style', 'width:100%;height:118px');
  buckets.forEach((b, i) => {
    const bh = Math.max(2, (b.value / max) * H);
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', String(i * bw + bw * 0.18));
    rect.setAttribute('y', String(H - bh));
    rect.setAttribute('width', String(bw * 0.64));
    rect.setAttribute('height', String(bh));
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', b.value ? '#2E7CF6' : '#EDEFF2');
    svg.append(rect);
    const showLabel = statType === 'week' ? true : statType === 'month' ? (i % 2 === 0 || i === buckets.length - 1) : i % 2 === 0;
    if (showLabel) {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', String(i * bw + bw / 2));
      t.setAttribute('y', String(H + 14));
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-size', '8');
      t.setAttribute('fill', '#A8ADB5');
      t.textContent = b.label;
      svg.append(t);
    }
  });
  const total = buckets.reduce((a, b) => a + b.value, 0);
  return h('div', null, svg,
    h('div', { class: 'row small muted', style: { justifyContent: 'space-between', marginTop: '2px' } },
      h('span', null, `合计 ${fmtVol(total)} kg`),
      h('span', null, `峰值 ${fmtVol(max)} kg`)));
}

function sparkline(values, { height = 80, color = '#2E7CF6' } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 300, H = height;
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const span = max - min || 1;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'spark');
  svg.setAttribute('style', `width:100%;height:${height}px`);
  const pts = values.map((v, i) => [values.length === 1 ? W / 2 : (i / (values.length - 1)) * (W - 8) + 4, H - 6 - ((v - min) / span) * (H - 18)]);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '));
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', color);
  path.setAttribute('stroke-width', '2.2');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  pts.forEach((p, i) => {
    if (values.length > 10 && i !== pts.length - 1) return;
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', String(p[0])); c.setAttribute('cy', String(p[1]));
    c.setAttribute('r', '2.6'); c.setAttribute('fill', '#fff'); c.setAttribute('stroke', color); c.setAttribute('stroke-width', '1.8');
    svg.append(c);
  });
  return svg;
}
