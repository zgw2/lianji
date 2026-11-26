// 纯逻辑层：容量 / 组数 / 统计 / 日历 —— 与 DOM 无关，可单独测试
import { dateStr, parseDate, addDays, num } from './util.js';

/* ---------------- 单次训练 ---------------- */
export function effectiveSets(w) {
  const out = [];
  for (const it of w.items || []) {
    for (const s of it.sets || []) {
      if (s.warmup) continue;
      if (num(s.reps) <= 0) continue;
      if (s.done || w.done) out.push({ item: it, set: s });
    }
  }
  return out;
}

/** 训练容量 = Σ 重量 × 次数（热身组不计；自重不计重量） */
export function workoutCapacity(w) {
  return effectiveSets(w).reduce((a, { item, set }) => a + num(set.weight) * num(set.reps), 0);
}

export function workoutSets(w) {
  return effectiveSets(w).length;
}

/** 按「部位」汇总：{ 胸: {sets, volume}, ... } */
export function workoutByBody(w) {
  const m = {};
  for (const { item, set } of effectiveSets(w)) {
    const b = item.body || '其他';
    m[b] = m[b] || { sets: 0, volume: 0 };
    m[b].sets++;
    m[b].volume += num(set.weight) * num(set.reps);
  }
  return m;
}

/** 按「肌群」汇总（用于热力图）：{ chest: {sets, volume}, ... } */
export function workoutByMuscle(w, exMap) {
  const m = {};
  for (const { item, set } of effectiveSets(w)) {
    const ex = exMap ? exMap.get(item.exId) : null;
    const muscles = (ex && ex.muscles && ex.muscles.length) ? ex.muscles : [];
    for (const mu of muscles) {
      m[mu] = m[mu] || { sets: 0, volume: 0 };
      m[mu].sets += 1;
      m[mu].volume += num(set.weight) * num(set.reps);
    }
  }
  return m;
}

export function workoutDuration(w) {
  if (w.startedAt && w.endedAt) return Math.max(0, Math.round((w.endedAt - w.startedAt) / 1000));
  if (w.startedAt) return Math.max(0, Math.round((Date.now() - w.startedAt) / 1000));
  return num(w.durationSec);
}

/** 估算 1RM（Epley） */
export function estimate1RM(weight, reps) {
  const w = num(weight), r = num(reps);
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

export function bestSetOfItem(item) {
  let best = null;
  for (const s of item.sets || []) {
    if (num(s.reps) <= 0) continue;
    const e = estimate1RM(s.weight, s.reps);
    if (!best || e > best.e1rm) best = { weight: num(s.weight), reps: num(s.reps), e1rm: e, warmup: !!s.warmup };
  }
  return best;
}

export function workoutHasExercise(w, exId) {
  return (w.items || []).some((it) => it.exId === exId);
}

/* ---------------- 跨训练查询 ---------------- */
const byDateAsc = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** 某动作的历史（按日期升序），每场取最佳一组 */
export function exerciseHistory(workouts, exId) {
  const out = [];
  for (const w of workouts) {
    for (const it of w.items || []) {
      if (it.exId !== exId) continue;
      const best = bestSetOfItem(it);
      if (!best) continue;
      out.push({
        date: w.date, workoutId: w.id,
        weight: best.weight, reps: best.reps, e1rm: best.e1rm,
        capacity: (it.sets || []).reduce((a, s) => a + (s.warmup ? 0 : num(s.weight) * num(s.reps)), 0),
        sets: (it.sets || []).filter((s) => num(s.reps) > 0 && !s.warmup).length,
      });
    }
  }
  return out.sort(byDateAsc);
}

/** 上次练这个动作（严格早于 beforeDate） */
export function lastPerformance(workouts, exId, beforeDate) {
  let best = null;
  for (const w of workouts) {
    if (w.date >= beforeDate) continue;
    for (const it of w.items || []) {
      if (it.exId !== exId) continue;
      if (!best || w.date > best.date) {
        best = {
          date: w.date,
          sets: (it.sets || []).filter((s) => num(s.reps) > 0 && !s.warmup).map((s) => ({ weight: num(s.weight), reps: num(s.reps) })),
        };
      }
    }
  }
  return best;
}

export function personalRecord(workouts, exId) {
  const hist = exerciseHistory(workouts, exId);
  if (!hist.length) return null;
  let top = hist[0];
  for (const x of hist) if (x.e1rm > top.e1rm) top = x;
  return top;
}

/* ---------------- 日历 ---------------- */
/** 周一起始的月份矩阵：6 行 × 7 列，返回 'YYYY-MM-DD' 或 null */
export function monthMatrix(year, month /* 1-12 */) {
  const first = new Date(year, month - 1, 1);
  const offset = (first.getDay() + 6) % 7; // 周一=0
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

export function weekStartOf(date) {
  const d = parseDate(date);
  const off = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - off);
  return dateStr(d);
}

/** 统计区间：type = 'week' | 'month' | 'year' */
export function rangeOf(type, anchor) {
  const d = parseDate(anchor);
  if (type === 'week') {
    const start = weekStartOf(anchor);
    const end = addDays(start, 6);
    return {
      start, end,
      label: `${parseDate(start).getMonth() + 1}月${parseDate(start).getDate()}日 - ${parseDate(end).getMonth() + 1}月${parseDate(end).getDate()}日`,
      prev: { start: addDays(start, -7), end: addDays(start, -1) },
      next: { start: addDays(start, 7), end: addDays(end, 7) },
    };
  }
  if (type === 'month') {
    const y = d.getFullYear(), m = d.getMonth();
    const start = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const end = dateStr(new Date(y, m + 1, 0));
    const py = m === 0 ? y - 1 : y, pm = m === 0 ? 12 : m;
    const pstart = `${py}-${String(pm).padStart(2, '0')}-01`;
    const pend = dateStr(new Date(py, pm, 0));
    return {
      start, end, label: `${y}年${m + 1}月`,
      prev: { start: pstart, end: pend },
      next: { start: dateStr(new Date(m === 11 ? y + 1 : y, (m + 1) % 12, 1)), end: dateStr(new Date(m === 11 ? y + 1 : y, (m + 2) % 12, 0)) },
    };
  }
  const y = d.getFullYear();
  return {
    start: `${y}-01-01`, end: `${y}-12-31`, label: `${y}年`,
    prev: { start: `${y - 1}-01-01`, end: `${y - 1}-12-31` },
    next: { start: `${y + 1}-01-01`, end: `${y + 1}-12-31` },
  };
}

export function inRange(w, start, end) { return w.date >= start && w.date <= end; }

/* ---------------- 区间聚合 ---------------- */
export function aggregate(workouts, start, end, exMap) {
  const list = workouts.filter((w) => inRange(w, start, end) && (workoutSets(w) > 0 || w.done));
  const byBody = {};
  const byMuscle = {};
  const byExercise = {};
  let capacity = 0, sets = 0, duration = 0;
  for (const w of list) {
    capacity += workoutCapacity(w);
    sets += workoutSets(w);
    duration += workoutDuration(w);
    for (const [b, v] of Object.entries(workoutByBody(w))) {
      byBody[b] = byBody[b] || { sets: 0, volume: 0 };
      byBody[b].sets += v.sets; byBody[b].volume += v.volume;
    }
    for (const [m, v] of Object.entries(workoutByMuscle(w, exMap))) {
      byMuscle[m] = byMuscle[m] || { sets: 0, volume: 0 };
      byMuscle[m].sets += v.sets; byMuscle[m].volume += v.volume;
    }
    for (const it of w.items || []) {
      const n = (it.sets || []).filter((s) => !s.warmup && num(s.reps) > 0).length;
      if (!n) continue;
      byExercise[it.exId] = byExercise[it.exId] || { name: it.name, body: it.body, sets: 0, capacity: 0 };
      byExercise[it.exId].sets += n;
      byExercise[it.exId].capacity += (it.sets || []).reduce((a, s) => a + (s.warmup ? 0 : num(s.weight) * num(s.reps)), 0);
    }
  }
  return { sessions: list.length, capacity, sets, duration, byBody, byMuscle, byExercise, list };
}

/** 按天容量序列（用于趋势图） */
export function dailyVolumes(workouts, start, end) {
  const map = new Map();
  for (const w of workouts) {
    if (!inRange(w, start, end)) continue;
    map.set(w.date, (map.get(w.date) || 0) + workoutCapacity(w));
  }
  const out = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push({ date: d, volume: map.get(d) || 0 });
  return out;
}

/** 连续训练天数（含今天或昨天起算） */
export function streak(workouts) {
  const days = new Set(workouts.filter((w) => workoutSets(w) > 0).map((w) => w.date));
  let n = 0, cur = dateStr(new Date());
  if (!days.has(cur)) cur = addDays(cur, -1);
  while (days.has(cur)) { n++; cur = addDays(cur, -1); }
  return n;
}

/** 训练日集合：按日期聚合容量与名称 */
export function daySummaries(workouts) {
  const m = new Map();
  for (const w of workouts) {
    const s = m.get(w.date) || { date: w.date, workouts: [], capacity: 0, names: [], rest: false };
    s.workouts.push(w);
    s.capacity += workoutCapacity(w);
    if (w.name) s.names.push(w.name);
    if (w.rest) s.rest = true;
    m.set(w.date, s);
  }
  return m;
}

/* ---------------- 计划模版 ---------------- */
export function templateToWorkout(tpl, date, id) {
  return {
    id,
    date,
    name: tpl.name,
    note: tpl.note || '',
    color: tpl.color || null,
    startedAt: null,
    endedAt: null,
    done: false,
    pausedSec: 0,
    pausedAt: null,
    items: (tpl.items || []).map((it) => ({
      id: 'i' + Math.random().toString(36).slice(2, 9),
      exId: it.exId, name: it.name, body: it.body, equip: it.equip, type: it.type || 'weight',
      note: '', restSec: it.restSec || 90,
      sets: (it.sets || [{ weight: 0, reps: 10 }]).map((s) => ({
        id: 's' + Math.random().toString(36).slice(2, 9),
        weight: num(s.weight), reps: num(s.reps), done: false, warmup: !!s.warmup,
      })),
    })),
  };
}

export function cloneWorkout(w, newId, newDate) {
  const c = JSON.parse(JSON.stringify(w));
  c.id = newId;
  c.date = newDate;
  c.done = false;
  c.startedAt = null; c.endedAt = null;
  c.pausedSec = 0; c.pausedAt = null;
  for (const it of c.items) {
    it.id = 'i' + Math.random().toString(36).slice(2, 9);
    for (const s of it.sets) { s.id = 's' + Math.random().toString(36).slice(2, 9); s.done = false; }
  }
  return c;
}

/** 模版概要：动作数 / 总组数 / 预估容量 */
export function templateSummary(tpl) {
  let sets = 0, vol = 0;
  for (const it of tpl.items || []) {
    for (const s of it.sets || []) { sets++; vol += num(s.weight) * num(s.reps); }
  }
  return { exercises: (tpl.items || []).length, sets, volume: vol };
}
