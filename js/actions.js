// 业务动作：开始训练、完成、复制、删除、选日期 —— 视图层共用
import { S, saveWorkout, removeWorkout, saveSnapshot } from './repo.js';
import { templateToWorkout } from './logic.js';
import { uid, todayStr, addDays } from './util.js';
import { go, refresh } from './router.js';
import { toast, confirmSheet, sheet } from './ui.js';

export function newEmptyWorkout(date = todayStr(), name = '') {
  const hh = new Date().getHours();
  const fallback = hh < 11 ? '上午训练' : hh < 17 ? '下午训练' : '晚上训练';
  const isBackfill = date !== todayStr();
  let startedAt = null, endedAt = null;
  if (isBackfill) {
    // 补录：默认按当天 20:00 开始、1 小时结束，避免把"现在"算进那天
    const d = new Date(date + 'T20:00:00');
    startedAt = d.getTime();
    endedAt = startedAt + 3600000;
  }
  return {
    id: uid('w'), date, name: name || fallback,
    note: '', startedAt, endedAt, done: false, isBackfill,
    pausedSec: 0, pausedAt: null, restEndsAt: null, restTotal: 0,
    items: [],
  };
}

export async function startEmptyWorkout(date = todayStr()) {
  const w = newEmptyWorkout(date);
  await saveWorkout(w);
  go('/session/' + w.id);
  return w;
}

/** 今天未完成的训练优先继续 */
export function activeWorkout() {
  const fresh = (w) => !w.done && !w.rest && w.date >= addDays(todayStr(), -1);
  return S.workouts.find((w) => fresh(w) && w.date === todayStr())
    || S.workouts.find(fresh) || null;
}

export async function startOrResume() {
  const active = activeWorkout();
  if (active) { go('/session/' + active.id); return; }
  await startEmptyWorkout();
}

export async function startFromTemplate(tpl, date = todayStr()) {
  const w = templateToWorkout(tpl, date, uid('w'));
  w.name = tpl.name;
  await saveWorkout(w);
  go('/session/' + w.id);
  return w;
}

export async function finishWorkout(w) {
  w.done = true;
  w.endedAt = w.endedAt || Date.now();
  for (const it of w.items) for (const s of it.sets) if (Number(s.reps) > 0) s.done = true;
  await saveWorkout(w);
  saveSnapshot('训练完成');   // 自动备份，失败也不影响主流程
  refresh();
}

export async function deleteWorkoutWithConfirm(w) {
  const ok = await confirmSheet({
    title: '删除这次训练？',
    message: `${w.date} · ${w.name || '训练'}，删除后无法恢复。`,
    okText: '删除', danger: true,
  });
  if (!ok) return false;
  await removeWorkout(w.id);
  toast('已删除');
  go('/history', { replace: true });
  return true;
}

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

function shiftMonth(ym, delta) {
  let [y, m] = ym.split('-').map(Number);
  m += delta;
  if (m < 1) { m = 12; y--; }
  if (m > 12) { m = 1; y++; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

/** 日期选择弹层，返回 'YYYY-MM-DD' 或 null */
export function pickDate({ title = '选择日期', base = todayStr() } = {}) {
  return new Promise((resolve) => {
    let month = base.slice(0, 7);
    const box = document.createElement('div');
    let inst = null;
    const done = (v) => { resolve(v); inst && inst.close(); };

    const render = () => {
      const [y, m] = month.split('-').map(Number);
      const off = (new Date(y, m - 1, 1).getDay() + 6) % 7;
      const days = new Date(y, m, 0).getDate();
      const cells = [];
      for (let i = 0; i < off; i++) cells.push(null);
      for (let d = 1; d <= days; d++) cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;gap:10px;margin-top:4px';
      head.innerHTML = `<button class="nav-btn" data-prev>‹</button><div style="flex:1;text-align:center;font-weight:600;font-size:16px">${y}年${m}月</div><button class="nav-btn" data-next>›</button>`;
      head.querySelector('[data-prev]').onclick = () => { month = shiftMonth(month, -1); render(); };
      head.querySelector('[data-next]').onclick = () => { month = shiftMonth(month, 1); render(); };

      const week = document.createElement('div');
      week.className = 'cal-week';
      week.innerHTML = WEEK.map((w) => `<div>${w}</div>`).join('');

      const grid = document.createElement('div');
      grid.className = 'cal-grid';
      for (const c of cells) {
        if (!c) { const e = document.createElement('div'); e.className = 'cal-cell empty'; grid.append(e); continue; }
        const cell = document.createElement('div');
        cell.className = 'cal-cell' + (c === todayStr() ? ' today' : '');
        cell.style.cssText = 'height:46px;cursor:pointer';
        cell.innerHTML = `<div class="d">${Number(c.slice(-2))}</div>`;
        cell.onclick = () => done(c);
        grid.append(cell);
      }
      box.replaceChildren(head, week, grid);
    };

    render();
    inst = sheet({ title, body: box, onClose: () => resolve(null) });
  });
}
