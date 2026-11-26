// 训练中：记组、打勾、组间休息、备注、替换/排序/超级组
import { h, uid, num, fmtDuration, fmtVol, humanDate } from '../util.js';
import { S, getWorkout, saveWorkout, findEx } from '../repo.js';
import { go, back, refresh } from '../router.js';
import { icon, sheet, actionSheet, promptSheet, toast, beep, keepAwake, confirmSheet, backBtn } from '../ui.js';
import { onLeave } from '../lifecycle.js';
import { openPicker } from '../picker.js';
import { workoutCapacity, workoutSets, lastPerformance } from '../logic.js';
import { MUSCLE_LABEL } from '../data/muscles.js';
import { finishWorkout } from '../actions.js';
import { shareCardSheet } from '../shareCard.js';

function elapsedSec(w) {
  if (!w.startedAt) return 0;
  if (w.isBackfill) return Math.max(0, Math.round(((w.endedAt || w.startedAt) - w.startedAt) / 1000));
  const end = w.done && w.endedAt ? w.endedAt : (w.pausedAt || Date.now());
  return Math.max(0, Math.round((end - w.startedAt - (w.pausedSec || 0)) / 1000));
}

export default function sessionView([id]) {
  const w = getWorkout(id);
  if (!w) {
    return h('div', { class: 'page' },
      h('div', { class: 'empty' }, '这次训练不存在了'),
      h('button', { class: 'btn primary', onclick: () => go('/home') }, '回首页'));
  }

  if (!w.startedAt) { w.startedAt = Date.now(); saveWorkout(w); }

  const page = h('div', { class: 'page session' });
  const refs = { sets: new Map(), items: new Map() };   // 局部更新用

  /* ---------------- 头部 ---------------- */
  const timerText = h('span', null, w.isBackfill ? '补录' : fmtDuration(elapsedSec(w)));
  const timerChip = h('button', {
    class: 'timer-chip' + (w.pausedAt ? ' paused' : ''),
    onclick: () => {
      if (w.done || w.isBackfill) return;
      if (w.pausedAt) { w.pausedSec = (w.pausedSec || 0) + (Date.now() - w.pausedAt); w.pausedAt = null; }
      else w.pausedAt = Date.now();
      timerChip.classList.toggle('paused', !!w.pausedAt);
      saveWorkout(w);
    },
  }, icon('timer', 15), timerText);

  const statsLine = h('div', { class: 'row', style: { gap: '14px', marginTop: '6px', fontSize: '12px', color: 'var(--sub)' } });
  function paintStats() {
    const nodes = [
      h('span', null, `${w.items.length} 个动作`),
      h('span', null, `${workoutSets(w)} 组`),
      h('span', null, `容量 ${fmtVol(workoutCapacity(w))} kg`),
    ];
    if (w.done) nodes.push(h('span', { class: 'pill', style: { color: 'var(--green)' } }, '已完成'));
    statsLine.replaceChildren(...nodes);
  }

  page.append(h('div', { class: 'sess-head' },
    h('div', { class: 'row' },
      backBtn(async () => { await saveWorkout(w); back(); }),
      h('div', { class: 'grow' }),
      timerChip,
      h('button', {
        class: 'btn small',
        style: { background: w.done ? '#E7F6EE' : 'var(--primary)', color: w.done ? 'var(--green)' : '#fff', marginLeft: '8px' },
        onclick: () => finish(),
      }, w.done ? '已完成' : '完成')),
    h('div', {
      class: 'sess-name', style: { marginTop: '8px' },
      onclick: () => nameMenu(),
    }, w.name, h('span', { style: { fontSize: '13px', color: 'var(--sub)', fontWeight: '400', marginLeft: '6px' } }, humanDate(w.date))),
    statsLine));

  /* ---------------- 名称 / 更多 ---------------- */
  async function nameMenu() {
    const act = await actionSheet(w.name, [
      { label: '改个名字', icon: 'edit', value: 'rename' },
      { label: '复制到其他日期', icon: 'copy', value: 'copy' },
      { label: '删除这次训练', icon: 'trash', value: 'del', danger: true },
    ]);
    if (act === 'rename') {
      const name = await promptSheet({ title: '训练名称', value: w.name, okText: '保存' });
      if (name != null) { w.name = name.trim() || w.name; await saveWorkout(w); refresh(); }
    } else if (act === 'copy') {
      const { pickDate } = await import('../actions.js');
      const d = await pickDate({ title: '复制到哪一天', base: w.date });
      if (!d) return;
      const { cloneWorkout } = await import('../logic.js');
      const copy = cloneWorkout(w, 'w' + Date.now().toString(36), d);
      copy.done = !!w.done;
      if (copy.done) { copy.endedAt = copy.startedAt ? copy.startedAt + 3600000 : Date.now(); }
      await saveWorkout(copy);
      toast('已复制到 ' + humanDate(d));
      go('/day/' + d);
    } else if (act === 'del') {
      const ok = await confirmSheet({ title: '删除这次训练？', message: `${w.date} · ${w.name}，删除后无法恢复。`, okText: '删除', danger: true });
      if (!ok) return;
      const { removeWorkout } = await import('../repo.js');
      await removeWorkout(w.id);
      toast('已删除');
      go('/home');
    }
  }

  /* ---------------- 备注 ---------------- */
  const noteInput = h('textarea', {
    class: 'note-input', placeholder: '今天的备注（状态、感受、打算…）', rows: 1,
    oninput: (e) => { w.note = e.target.value; autoGrow(e.target); saveSoon(); },
  });
  noteInput.value = w.note || '';
  page.append(h('div', { style: { marginTop: '10px' } }, noteInput));
  setTimeout(() => autoGrow(noteInput), 0);

  /* ---------------- 动作列表 ---------------- */
  const listHost = h('div');
  page.append(listHost);

  const addCard = h('div', { class: 'card', style: { marginTop: '12px', textAlign: 'center' } });
  page.append(addCard);
  function paintList() {
    refs.sets.clear();
    refs.items.clear();
    listHost.replaceChildren(...w.items.map((it, idx) => buildItem(it, idx)));
    if (!w.items.length) {
      addCard.replaceChildren(
        h('div', { class: 'empty', style: { padding: '24px 0 18px' } }, '还没有动作，点下面添加第一个'),
        h('button', { class: 'btn primary', onclick: () => addExercise() }, '＋ 添加动作'));
    } else {
      addCard.replaceChildren(h('button', {
        class: 'btn', style: { width: '100%', color: 'var(--primary)', fontWeight: '600' }, onclick: () => addExercise(),
      }, '＋ 添加动作'));
    }
    paintStats();
  }

  /* ---------------- 底部操作 ---------------- */
  page.append(h('div', { class: 'sess-bar' },
    h('div', { class: 'inner' },
      w.done
        ? h('button', { class: 'btn ghost', style: { flex: '1' }, onclick: () => go('/home') }, '回首页')
        : h('button', { class: 'btn ghost', style: { flex: '0 0 40%' }, onclick: () => finish() }, '完成训练'),
      w.done
        ? h('button', { class: 'btn primary grow', onclick: () => shareCardSheet(w) }, '生成分享图')
        : h('button', { class: 'btn primary grow', onclick: () => addExercise() }, '＋ 添加动作'))));

  /* ---------------- 休息浮条 ---------------- */
  const restHost = h('div');
  page.append(restHost);

  let restEls = null;
  function paintRest() {
    if (!w.restEndsAt) {
      if (restEls) { restHost.replaceChildren(); restEls = null; }
      keepAwake(false);
      return;
    }
    const total = w.restTotal || 90;
    const remain = Math.ceil((w.restEndsAt - Date.now()) / 1000);
    const over = remain <= 0;

    if (!restEls) {
      // 只创建一次，避免每 500ms 重建导致整条闪烁
      const time = h('div', { class: 'rest-time' }, '00:00');
      const label = h('div', { class: 'rest-label' });
      const plus = h('button', { onclick: () => {
        w.restEndsAt = Date.now() + 30000;
        if (w.restTotal < 30) w.restTotal = 30;
        w.__beeped = false;
        saveWorkout(w); paintRest();
      } }, '+30s');
      const skip = h('button', { class: 'solid', onclick: () => {
        w.restEndsAt = null; saveWorkout(w); paintRest();
      } }, '跳过');
      const bar = h('div', { class: 'rest-bar' },
        h('div', null, time, label),
        h('div', { class: 'rest-actions' }, plus, skip));
      restHost.replaceChildren(bar);
      restEls = { bar, time, label, skip };
    }

    restEls.bar.classList.toggle('over', over);
    restEls.time.textContent = over ? '00:00' : fmtDuration(remain);
    restEls.label.textContent = over ? '休息结束，开始下一组' : `休息中 · 共 ${total}s`;
    restEls.skip.textContent = over ? '好' : '跳过';
    if (over && !w.__beeped) { w.__beeped = true; beep(2); }
  }

  /* ---------------- 单个动作 ---------------- */
  function buildItem(it, idx) {
    const last = lastPerformance(S.workouts.filter((x) => x.id !== w.id), it.exId, w.date);
    const ex = findEx(it.exId);
    const block = h('div', { class: 'ex-block' });
    if (it.supersetId) block.style.borderLeft = '3px solid #F79009';

    block.append(h('div', { class: 'ex-head' },
      h('div', { class: 'grow' },
        h('div', { class: 'ex-title', onclick: () => showExerciseInfo(it) },
          (it.supersetId ? (idx > 0 && w.items[idx - 1].supersetId === it.supersetId ? 'A2 ' : 'A1 ') : '') + it.name),
        h('div', { class: 'ex-sub' },
          `${it.body || '其他'} · ${it.equip || '其他'}${it.type === 'bodyweight' ? ' · 自重' : ''} · 休息 ${it.restSec || 90}s`),
        it.note ? h('div', { class: 'last-line', style: { color: '#B4802F' } }, '备注：' + it.note) : null,
        last ? h('div', { class: 'last-line' }, '上次 ' + last.date.slice(5) + '：' + compactSets(last.sets)) : null),
      h('button', { class: 'ex-more', onclick: () => itemMenu(it, idx) }, icon('more', 20))));

    const table = h('div', { class: 'set-table' },
      h('div', { class: 'set-row head' },
        h('div', { class: 'set-idx' }, '组'),
        h('div', { class: 'set-cell', style: { background: 'none', fontSize: '11px', color: 'var(--sub)' } }, '重量 kg'),
        h('div', { class: 'set-cell', style: { background: 'none', fontSize: '11px', color: 'var(--sub)' } }, '次数'),
        h('div', { style: { width: '40px' } })));

    it.sets.forEach((s, si) => table.append(buildSetRow(it, s, si)));

    block.append(table);
    block.append(h('button', { class: 'add-set', onclick: () => addSet(it) }, icon('plus', 18), '添加一组'));
    refs.items.set(it.id, { block, table });
    return block;
  }

  function buildSetRow(it, s, si) {
    const row = h('div', { class: 'set-row' + (s.done ? ' done' : '') });
    const idxBtn = h('button', {
      class: 'set-idx' + (s.warmup ? ' warm' : ''),
      style: { border: 0, background: 'none' },
      onclick: () => setMenu(it, s),
    }, s.warmup ? '热' : String(si + 1));

    const wInput = h('input', {
      inputmode: 'decimal', placeholder: it.type === 'bodyweight' ? '-' : '0',
      value: s.weight ? String(s.weight) : '',
      oninput: (e) => { s.weight = num(e.target.value); saveSoon(); },
      onfocus: (e) => e.target.select(),
    });
    const rInput = h('input', {
      inputmode: 'numeric', placeholder: '次', value: s.reps ? String(s.reps) : '',
      oninput: (e) => { s.reps = num(e.target.value); saveSoon(); },
      onfocus: (e) => e.target.select(),
    });
    const check = h('button', {
      class: 'set-check' + (s.done ? ' done' : ''),
      onclick: () => toggleSet(it, s),
    }, icon('check', 20, 2.4));

    // 外接键盘 / iPad：重量回车上次数，次数回车打勾
    wInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); rInput.focus(); rInput.select(); }
    });
    rInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); toggleSet(it, s); rInput.blur(); }
    });

    row.append(idxBtn,
      h('div', { class: 'set-cell' }, wInput),
      h('div', { class: 'set-cell' }, rInput),
      check);
    refs.sets.set(s.id, { row, check, idxBtn });
    return row;
  }

  /* ---------------- 交互 ---------------- */
  function toggleSet(it, s) {
    if (!s.done) {
      if (!num(s.reps)) { toast('先填次数'); return; }
      s.done = true;
      const r = refs.sets.get(s.id);
      if (r) { r.row.classList.add('done'); r.check.classList.add('done'); }
      if (S.settings.autoRest) {
        const sec = it.restSec || S.settings.restSec || 90;
        w.restEndsAt = Date.now() + sec * 1000;
        w.restTotal = sec;
        w.__beeped = false;
        keepAwake(true);
        paintRest();
      }
    } else {
      s.done = false;
      const r = refs.sets.get(s.id);
      if (r) { r.row.classList.remove('done'); r.check.classList.remove('done'); }
    }
    paintStats();
    saveWorkout(w);
  }

  function addSet(it) {
    const prev = it.sets[it.sets.length - 1];
    const s = { id: uid('s'), weight: prev ? prev.weight : 0, reps: prev ? prev.reps : 10, done: false, warmup: false };
    it.sets.push(s);
    const holder = refs.items.get(it.id);
    if (holder && holder.table) holder.table.append(buildSetRow(it, s, it.sets.length - 1));
    saveWorkout(w);
    paintStats();
  }

  async function setMenu(it, s) {
    const act = await actionSheet('这一组', [
      { label: s.warmup ? '取消热身组' : '设为热身组', icon: 'flame', value: 'warm' },
      { label: '复制这一组', icon: 'copy', value: 'dup' },
      { label: '删除这一组', icon: 'trash', value: 'del', danger: true },
    ]);
    if (!act) return;
    if (act === 'warm') s.warmup = !s.warmup;
    else if (act === 'dup') it.sets.splice(it.sets.indexOf(s) + 1, 0, { ...s, id: uid('s'), done: false });
    else if (act === 'del') it.sets.splice(it.sets.indexOf(s), 1);
    await saveWorkout(w);
    rebuildAll();
  }

  async function itemMenu(it, idx) {
    const act = await actionSheet(it.name, [
      { label: '替换动作', icon: 'copy', value: 'replace' },
      { label: '添加一组', icon: 'plus', value: 'add' },
      { label: '动作备注', icon: 'edit', value: 'note' },
      { label: '设置组间休息', icon: 'timer', value: 'rest' },
      { label: '上移', icon: 'right', value: 'up' },
      { label: '下移', icon: 'right', value: 'down' },
      { label: it.supersetId ? '解除超级组' : '与上一个组成超级组', icon: 'grid', value: 'superset' },
      { label: '删除动作', icon: 'trash', value: 'del', danger: true },
    ]);
    if (!act) return;
    if (act === 'replace') {
      const ex = await openPicker({ title: '替换为' });
      if (ex) { it.exId = ex.id; it.name = ex.name; it.body = ex.body; it.equip = ex.equip; it.type = ex.type; }
    } else if (act === 'add') { addSet(it); return; }
    else if (act === 'note') {
      const v = await promptSheet({ title: '动作备注', value: it.note || '', multiline: true, placeholder: '例如：今天肩有点紧，下放慢一点' });
      if (v != null) it.note = v;
    } else if (act === 'rest') {
      const v = await promptSheet({ title: '组间休息（秒）', value: String(it.restSec || 90) });
      if (v != null) it.restSec = Math.max(10, num(v) || 90);
    } else if (act === 'up' && idx > 0) {
      [w.items[idx - 1], w.items[idx]] = [w.items[idx], w.items[idx - 1]];
    } else if (act === 'down' && idx < w.items.length - 1) {
      [w.items[idx + 1], w.items[idx]] = [w.items[idx], w.items[idx + 1]];
    } else if (act === 'superset') {
      if (it.supersetId) it.supersetId = null;
      else if (idx > 0) {
        const prev = w.items[idx - 1];
        if (!prev.supersetId) prev.supersetId = 'ss' + uid();
        it.supersetId = prev.supersetId;
      } else { toast('需要先有一个上一个动作'); return; }
    } else if (act === 'del') {
      w.items.splice(idx, 1);
    }
    await saveWorkout(w);
    rebuildAll();
  }

  async function addExercise() {
    const ex = await openPicker({ title: '添加动作' });
    if (!ex) return;
    const last = lastPerformance(S.workouts, ex.id, w.date);
    const n = last ? Math.max(1, last.sets.length) : 3;
    w.items.push({
      id: uid('i'), exId: ex.id, name: ex.name, body: ex.body, equip: ex.equip,
      type: ex.type || 'weight', note: '', restSec: S.settings.restSec || 90,
      sets: Array.from({ length: n }, (_, i) => ({
        id: uid('s'),
        weight: last && last.sets[i] ? last.sets[i].weight : (last && last.sets[0] ? last.sets[0].weight : 0),
        reps: last && last.sets[i] ? last.sets[i].reps : (last && last.sets[0] ? last.sets[0].reps : 10),
        done: false, warmup: false,
      })),
    });
    await saveWorkout(w);
    rebuildAll();
    // 滚到新加的动作
    requestAnimationFrame(() => {
      const blocks = listHost.querySelectorAll('.ex-block');
      const lastBlock = blocks[blocks.length - 1];
      if (lastBlock) lastBlock.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }

  /** 结构性变化（增删改动作/组）后整块重绘，但保持滚动位置 */
  function rebuildAll() {
    const y = window.scrollY;
    paintList();
    paintStats();
    window.scrollTo(0, y);
    requestAnimationFrame(() => window.scrollTo(0, y));
  }

  function showExerciseInfo(it) {
    const ex = findEx(it.exId);
    const hist = S.workouts.filter((x) => x.id !== w.id && (x.items || []).some((i) => i.exId === it.exId));
    const body = h('div', null,
      h('div', { class: 'small muted' }, `${it.body || '其他'} · ${it.equip || '其他'}`),
      ex && ex.muscles && ex.muscles.length
        ? h('div', { style: { marginTop: '8px', fontSize: '13px', color: 'var(--text-2)' } },
          '主要刺激：' + ex.muscles.map((m) => MUSCLE_LABEL[m] || m).join(' · '))
        : null,
      h('div', { style: { marginTop: '14px', fontWeight: '600' } }, '历史'),
      hist.length
        ? h('div', null, ...hist.slice(-8).reverse().map((x) => {
          const i = x.items.find((i) => i.exId === it.exId);
          return h('div', { class: 'row', style: { padding: '8px 0', borderBottom: '1px solid var(--line-2)' } },
            h('span', { class: 'grow small' }, x.date),
            h('span', { class: 'small muted' }, compactSets((i.sets || []).filter((s) => !s.warmup && num(s.reps) > 0))));
        }))
        : h('div', { class: 'empty' }, '第一次练这个动作'),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', onclick: () => s.close() }, '关闭')));
    const s = sheet({ title: it.name, body });
  }

  /* ---------------- 完成 ---------------- */
  async function finish() {
    if (w.done) {
      const act = await actionSheet('这次训练已完成', [
        { label: '生成分享图', icon: 'share', value: 'share' },
        { label: '重新打开继续编辑', icon: 'edit', value: 'reopen' },
      ]);
      if (act === 'share') shareCardSheet(w);
      else if (act === 'reopen') {
        w.done = false; w.endedAt = null;
        await saveWorkout(w); toast('已重新打开'); refresh();
      }
      return;
    }
    if (!w.items.length) { toast('先添加动作'); return; }
    if (!workoutSets(w)) { toast('至少记录一组'); return; }
    const unchecked = w.items.reduce((a, it) => a + (it.sets || []).filter((x) => !x.done && num(x.reps) > 0).length, 0);
    if (unchecked > 0) {
      const ok = await confirmSheet({
        title: '还有组没打勾',
        message: `有 ${unchecked} 组填了次数但没打勾，完成后会一并计入容量。`,
        okText: '完成',
      });
      if (!ok) return;
    }
    const duration = elapsedSec(w);
    w.restEndsAt = null;
    await finishWorkout(w);
    keepAwake(false);
    const cap = workoutCapacity(w);
    const sets = workoutSets(w);
    const body = h('div', null,
      h('div', { style: { textAlign: 'center', padding: '4px 0 14px' } },
        h('div', { style: { fontSize: '40px' } }, '💪'),
        h('div', { style: { fontSize: '17px', fontWeight: '700', marginTop: '4px' } }, '训练完成'),
        h('div', { class: 'small muted', style: { marginTop: '2px' } }, `${humanDate(w.date)} · ${w.name}`)),
      h('div', { class: 'stat-cards' },
        miniStat('容量', fmtVol(cap), 'kg'),
        miniStat('总组数', String(sets), '组'),
        miniStat('时长', fmtDuration(duration), ''),
        miniStat('动作', String(w.items.length), '个')),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', onclick: () => { s.close(); shareCardSheet(w); } }, '生成分享图'),
        h('button', { class: 'btn primary', onclick: () => { s.close(); go('/day/' + w.date); } }, '查看')));
    const s = sheet({ title: '', body });
  }

  /* ---------------- 计时 ---------------- */
  const tick = () => {
    timerText.textContent = w.isBackfill ? '补录' : fmtDuration(elapsedSec(w));
    if (w.restEndsAt) paintRest();
  };
  const iv = (w.done || w.isBackfill) ? null : setInterval(tick, 500);
  onLeave(() => { if (iv) clearInterval(iv); keepAwake(false); clearTimeout(saveTimer); });

  let saveTimer = null;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveWorkout(w), 300);
  }

  paintList();
  paintRest();
  if (w.restEndsAt) keepAwake(true);
  return page;
}

function miniStat(k, v, u) {
  return h('div', { class: 'stat-card' },
    h('div', { class: 'k' }, k),
    h('div', { class: 'v', style: { fontSize: '22px' } }, v, u ? h('span', { class: 'u' }, u) : null));
}

/** 把重复的组压成 "65×8 ×5" */
export function compactSets(sets) {
  const out = [];
  for (const s of sets) {
    const label = `${s.weight ? s.weight : '自重'}×${s.reps}`;
    const prev = out[out.length - 1];
    if (prev && prev.label === label) prev.n++;
    else out.push({ label, n: 1 });
  }
  return out.slice(0, 4).map((x) => (x.n > 1 ? `${x.label} ×${x.n}` : x.label)).join('  ');
}

function autoGrow(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(140, el.scrollHeight) + 'px';
}
