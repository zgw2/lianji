// 示例数据（用于首屏预览 / 演示）：三套模版 + 三周训练历史
import { S, saveTemplate, saveWorkout, scheduleTemplate } from './repo.js';
import { uid, addDays, todayStr } from './util.js';

function findByName(name) {
  const exact = S.exercises.find((e) => e.name === name);
  if (exact) return exact;
  const kw = name.replace(/[杠铃哑铃器械绳索坐姿站姿]/, '');
  return S.exercises.find((e) => e.name.includes(kw)) || S.exercises.find((e) => e.name.includes(name.slice(0, 2))) || null;
}

const PUSH = [
  ['杠铃卧推', 5, 8, 60, 2.5],
  ['上斜哑铃卧推', 4, 10, 20, 1],
  ['哑铃飞鸟', 3, 12, 10, 0.5],
  ['侧平举', 4, 15, 8, 0.5],
  ['坐姿锤式推举', 3, 10, 15, 0.5],
  ['绳索下压', 3, 12, 25, 1],
];
const PULL = [
  ['杠铃划船', 4, 8, 60, 2.5],
  ['宽距高位下拉', 4, 10, 55, 2],
  ['坐姿绳索划船', 3, 12, 45, 1.5],
  ['哑铃弯举', 3, 12, 12, 0.5],
  ['锤式弯举', 3, 12, 12, 0.5],
  ['面拉', 3, 15, 20, 1],
];
const LEG = [
  ['杠铃深蹲', 5, 6, 80, 2.5],
  ['罗马尼亚硬拉', 4, 8, 70, 2.5],
  ['腿举', 4, 12, 120, 5],
  ['腿弯举', 3, 12, 35, 1],
  ['坐姿器械提踵', 4, 15, 40, 1],
  ['卷腹', 3, 15, 0, 0],
];

function makeItems(defs, week) {
  return defs.map(([name, sets, reps, base, step]) => {
    const ex = findByName(name);
    if (!ex) return null;
    return {
      id: uid('i'), exId: ex.id, name: ex.name, body: ex.body, equip: ex.equip, type: ex.type || 'weight',
      note: '', restSec: 90,
      sets: Array.from({ length: sets }, () => ({
        id: uid('s'), weight: base ? Math.round((base + step * week) * 2) / 2 : 0,
        reps, done: true, warmup: false,
      })),
    };
  }).filter(Boolean);
}

function buildTemplate(name, color, defs, week = 0) {
  return {
    id: uid('t'), name, color, note: '', updatedAt: Date.now(),
    items: makeItems(defs, week).map((it) => ({
      exId: it.exId, name: it.name, body: it.body, equip: it.equip, type: it.type,
      restSec: 90, sets: it.sets.map((s) => ({ weight: s.weight, reps: s.reps })),
    })),
  };
}

function makeWorkout(date, name, defs, week, ids) {
  const items = makeItems(defs, week);
  if (!items.length) return null;
  const start = new Date(date + 'T19:10:00');
  const minutes = 62 + (week % 2) * 8;
  return {
    id: uid('w'), date, name, note: week === 2 ? '状态不错，卧推最后一组有点顶。' : '',
    startedAt: start.getTime(), endedAt: start.getTime() + minutes * 60000,
    done: true, pausedSec: 0, pausedAt: null, restEndsAt: null, restTotal: 0,
    items,
  };
}

export async function loadDemo() {
  if (S.workouts.length) return false;
  const tplPush = buildTemplate('推日 · 胸肩三头', '#2E7CF6', PUSH, 0);
  const tplPull = buildTemplate('拉日 · 背二头', '#12B76A', PULL, 0);
  const tplLeg = buildTemplate('腿日 · 蹲拉腿举', '#F79009', LEG, 0);
  for (const t of [tplPush, tplPull, tplLeg]) await saveTemplate(t);

  const today = todayStr();
  // 三周历史：周一推 / 周三拉 / 周五腿
  for (let back = 20; back >= 1; back--) {
    const date = addDays(today, -back);
    const dow = new Date(date + 'T12:00:00').getDay();
    const week = Math.floor((20 - back) / 7);
    let defs = null, name = '';
    if (dow === 1) { defs = PUSH; name = '推日 · 胸肩三头'; }
    else if (dow === 3) { defs = PULL; name = '拉日 · 背二头'; }
    else if (dow === 5) { defs = LEG; name = '腿日 · 蹲拉腿举'; }
    if (!defs) continue;
    const w = makeWorkout(date, name, defs, week);
    if (w) await saveWorkout(w);
  }

  // 安排接下来的训练
  const dow = new Date(today + 'T12:00:00').getDay();
  const nextPush = dow <= 1 ? addDays(today, (1 - dow + 7) % 7) : addDays(today, (8 - dow) % 7);
  await scheduleTemplate(nextPush, tplPush.id);
  await scheduleTemplate(addDays(nextPush, 2), tplPull.id);
  await scheduleTemplate(addDays(nextPush, 4), tplLeg.id);
  return true;
}
