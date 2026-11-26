// 计划模版详情 / 编辑
import { h, fmtVol, num, humanDate, todayStr } from '../util.js';
import { saveTemplate, getTemplate, removeTemplate } from '../repo.js';
import { go, back, refresh } from '../router.js';
import { icon, sheet, actionSheet, promptSheet, toast, confirmSheet, backBtn } from '../ui.js';
import { templateSummary } from '../logic.js';
import { openPicker } from '../picker.js';
import { startFromTemplate, pickDate } from '../actions.js';
import { scheduleTemplate } from '../repo.js';

export function itemScheme(it) {
  const sets = (it.sets || []).filter((s) => num(s.reps) > 0);
  if (!sets.length) return '未设置';
  const reps = num(sets[0].reps);
  const weight = num(sets[0].weight);
  const uniformReps = sets.every((s) => num(s.reps) === reps);
  const uniformWeight = sets.every((s) => num(s.weight) === weight);
  let out = `${sets.length} × ${uniformReps ? reps : sets.map((s) => num(s.reps)).join('/')}`;
  if (weight > 0) out += ` × ${uniformWeight ? weight : sets.map((s) => num(s.weight)).join('/')}kg`;
  return out;
}

export default function planView([id]) {
  const tpl = getTemplate(id);
  if (!tpl) return h('div', { class: 'page' }, h('div', { class: 'empty' }, '模版不存在'), h('button', { class: 'btn primary', onclick: () => go('/home') }, '回首页'));
  const sum = templateSummary(tpl);
  const page = h('div', { class: 'page', style: { paddingBottom: '110px' } });

  page.append(h('div', { class: 'nav' },
    backBtn(() => back()),
    h('div', { class: 'title grow' }, '计划'),
    h('button', { class: 'nav-btn', onclick: () => tplMenu() }, icon('more', 20)),
    h('button', { class: 'nav-btn', onclick: () => rename() }, icon('edit', 19))));

  // hero
  page.append(h('div', {
    class: 'card',
    style: {
      background: `linear-gradient(135deg,${tpl.color || '#2E7CF6'},${shade(tpl.color || '#2E7CF6')})`,
      color: '#fff', padding: '18px 16px',
    },
  },
    h('div', { style: { fontSize: '13px', opacity: .82 } }, '训练计划'),
    h('div', { style: { fontSize: '26px', fontWeight: '800', letterSpacing: '-.5px', marginTop: '2px' } }, tpl.name),
    h('div', { style: { fontSize: '12px', opacity: .88, marginTop: '6px' } },
      `${sum.exercises} 个动作 · ${sum.sets} 组${sum.volume ? ' · 预计容量 ' + fmtVol(sum.volume) + ' kg' : ''}`)));

  // 小贴士
  page.append(h('div', { class: 'card', onclick: () => editNote() },
    h('div', { class: 'row' }, h('div', { class: 'grow' },
      h('div', { class: 'small', style: { fontWeight: '600', color: 'var(--sub)' } }, '小贴士'),
      h('div', { style: { fontSize: '13px', marginTop: '4px', color: tpl.note ? 'var(--text)' : 'var(--sub)' } },
        tpl.note || '点这里写点提醒，例如「哑铃重量不统一，请四舍五入」。')))));

  // 动作列表
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' },
      h('div', { class: 'sec-title' }, '动作'),
      h('button', { class: 'sec-more', style: { color: 'var(--primary)' }, onclick: () => addItem() }, '＋ 添加动作')),
    tpl.items.length
      ? h('div', { class: 'card', style: { padding: '4px 14px' } },
        ...tpl.items.map((it, idx) => h('div', {
          class: 'row', style: { padding: '13px 0', borderBottom: idx === tpl.items.length - 1 ? '0' : '1px solid var(--line-2)' },
          onclick: () => editSets(idx),
        },
          h('div', { class: 'grow' },
            h('div', { style: { fontSize: '15px', fontWeight: '500' } }, it.name),
            h('div', { class: 'small muted', style: { marginTop: '2px' } }, itemScheme(it))),
          h('button', {
            class: 'nav-btn',
            onclick: async (e) => {
              e.stopPropagation();
              const act = await actionSheet(it.name, [
                { label: '修改组数/重量', icon: 'edit', value: 'sets' },
                { label: '替换动作', icon: 'copy', value: 'replace' },
                { label: '上移', icon: 'right', value: 'up' },
                { label: '下移', icon: 'right', value: 'down' },
                { label: '删除', icon: 'trash', value: 'del', danger: true },
              ]);
              if (act === 'sets') editSets(idx);
              else if (act === 'replace') {
                const ex = await openPicker({ title: '替换为' });
                if (ex) { tpl.items[idx] = await makeItem(ex, tpl.items[idx].sets.length); save(); }
              } else if (act === 'up' && idx > 0) { const a = tpl.items; [a[idx - 1], a[idx]] = [a[idx], a[idx - 1]]; save(); }
              else if (act === 'down' && idx < tpl.items.length - 1) { const a = tpl.items; [a[idx + 1], a[idx]] = [a[idx], a[idx + 1]]; save(); }
              else if (act === 'del') { tpl.items.splice(idx, 1); save(); }
            },
          }, icon('more', 19)))))
      : h('div', { class: 'card' }, h('div', { class: 'empty', style: { padding: '26px 0' } }, '还没有动作，点右上角添加'))));

  // 底部操作
  page.append(h('div', { class: 'sess-bar' },
    h('div', { class: 'inner' },
      h('button', {
        class: 'btn ghost', style: { flex: '0 0 44%' },
        onclick: async () => {
          const d = await pickDate({ title: '安排到哪一天', base: todayStr() });
          if (d) { await scheduleTemplate(d, tpl.id); toast('已安排到 ' + humanDate(d)); go('/home'); }
        },
      }, '安排到日历'),
      h('button', {
        class: 'btn primary grow',
        onclick: () => (tpl.items.length ? startFromTemplate(tpl) : addItem()),
      }, tpl.items.length ? '开始训练' : '先添加动作'))));

  async function makeItem(ex, sets = 3) {
    return {
      exId: ex.id, name: ex.name, body: ex.body, equip: ex.equip, type: ex.type || 'weight',
      restSec: 90,
      sets: Array.from({ length: sets }, () => ({ weight: 0, reps: 10, warmup: false })),
    };
  }

  async function save() {
    tpl.updatedAt = Date.now();
    await saveTemplate(tpl);
    refresh();
  }

  async function addItem() {
    const ex = await openPicker({ title: '添加到计划' });
    if (!ex) return;
    tpl.items.push(await makeItem(ex, 3));
    await save();
  }

  async function tplMenu() {
    const act = await actionSheet(tpl.name, [
      { label: '改名', icon: 'edit', value: 'rename' },
      { label: '复制一份', icon: 'copy', value: 'dup' },
      { label: '删除这个计划', icon: 'trash', value: 'del', danger: true },
    ]);
    if (act === 'rename') return rename();
    if (act === 'dup') {
      const copy = JSON.parse(JSON.stringify(tpl));
      copy.id = 't' + Date.now().toString(36);
      copy.name = tpl.name + ' 副本';
      copy.updatedAt = Date.now();
      await saveTemplate(copy);
      toast('已复制');
      go('/plan/' + copy.id);
      return;
    }
    if (act === 'del') {
      const ok = await confirmSheet({ title: '删除这个计划？', message: tpl.name + ' 会被删除，已经练过的记录不受影响。', okText: '删除', danger: true });
      if (!ok) return;
      await removeTemplate(tpl.id);
      toast('已删除');
      go('/home');
    }
  }

  async function rename() {
    const name = await promptSheet({ title: '计划名称', value: tpl.name, okText: '保存' });
    if (name != null && name.trim()) { tpl.name = name.trim(); await save(); }
  }

  async function editNote() {
    const v = await promptSheet({ title: '小贴士', value: tpl.note || '', multiline: true, okText: '保存' });
    if (v != null) { tpl.note = v; await save(); }
  }

  function editSets(idx) {
    const it = tpl.items[idx];
    const draft = JSON.parse(JSON.stringify(it.sets));
    const list = h('div');
    const draw = () => {
      list.replaceChildren(...draft.map((s, i) => h('div', { class: 'set-row' },
        h('div', { class: 'set-idx' }, i + 1),
        h('div', { class: 'set-cell' }, h('input', {
          inputmode: 'decimal', value: String(s.weight || ''), placeholder: '0',
          oninput: (e) => { draft[i].weight = num(e.target.value); }, onfocus: (e) => e.target.select(),
        }), h('span', { class: 'set-unit' }, 'kg')),
        h('div', { class: 'set-cell' }, h('input', {
          inputmode: 'numeric', value: String(s.reps || ''), placeholder: '次',
          oninput: (e) => { draft[i].reps = num(e.target.value); }, onfocus: (e) => e.target.select(),
        }), h('span', { class: 'set-unit' }, '次')),
        h('button', { class: 'nav-btn', onclick: () => { draft.splice(i, 1); draw(); } }, icon('close', 17)))));
      list.append(h('div', { class: 'add-set', onclick: () => { draft.push({ ...draft[draft.length - 1] || { weight: 0, reps: 10 } }); draw(); } }, icon('plus', 18), '添加一组'));
    };
    draw();

    // 统一填充
    const uSets = h('input', { inputmode: 'numeric', value: draft.length, class: 'note-input', style: { width: '56px', textAlign: 'center', padding: '6px', minHeight: '34px' } });
    const uReps = h('input', { inputmode: 'numeric', value: draft[0] ? draft[0].reps : 10, class: 'note-input', style: { width: '56px', textAlign: 'center', padding: '6px', minHeight: '34px' } });
    const uWeight = h('input', { inputmode: 'decimal', value: draft[0] ? draft[0].weight : 0, class: 'note-input', style: { width: '64px', textAlign: 'center', padding: '6px', minHeight: '34px' } });
    const uniform = h('div', { class: 'card', style: { background: '#F7F8FA', marginBottom: '10px' } },
      h('div', { class: 'row', style: { gap: '6px', fontSize: '13px', color: 'var(--sub)' } },
        uSets, h('span', null, '组 ×'), uReps, h('span', null, '次 ×'), uWeight, h('span', null, 'kg'),
        h('button', {
          class: 'btn small', style: { marginLeft: 'auto', background: 'var(--primary)', color: '#fff' },
          onclick: () => {
            const n = Math.max(1, num(uSets.value) || 1);
            const r = num(uReps.value) || 10;
            const w = num(uWeight.value) || 0;
            draft.length = 0;
            for (let i = 0; i < n; i++) draft.push({ weight: w, reps: r });
            draw();
          },
        }, '统一')));

    const body = h('div', null, uniform,
      h('div', { class: 'set-row head', style: { border: '0' } },
        h('div', { class: 'set-idx' }, '组'),
        h('div', { class: 'set-cell', style: { background: 'none', fontSize: '11px', color: 'var(--sub)' } }, '重量'),
        h('div', { class: 'set-cell', style: { background: 'none', fontSize: '11px', color: 'var(--sub)' } }, '次数'),
        h('div', { style: { width: '34px' } })),
      list,
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', onclick: () => s.close() }, '取消'),
        h('button', {
          class: 'btn primary', onclick: async () => {
            tpl.items[idx].sets = draft.filter((x) => num(x.reps) > 0 || num(x.weight) > 0);
            await save(); s.close();
          },
        }, '保存')));

    const s = sheet({ title: it.name, body });
  }

  return page;
}

function shade(hex) {
  try {
    const n = parseInt(hex.replace('#', ''), 16);
    const r = Math.min(255, ((n >> 16) & 255) + 20);
    const g = Math.min(255, ((n >> 8) & 255) + 10);
    const b = Math.min(255, (n & 255) + 40);
    return `rgb(${r},${g},${b})`;
  } catch (e) { return hex; }
}
