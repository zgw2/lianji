// 训练首页：即将到来 / 个人模版 / 本周概览
import { h, todayStr, addDays, humanDate, fmtVol, fmtDuration, weekdayCN, parseDate } from '../util.js';
import { S, saveTemplate, removeTemplate, scheduleTemplate } from '../repo.js';
import { go } from '../router.js';
import { icon, actionSheet, promptSheet, toast, confirmSheet } from '../ui.js';
import { startFromTemplate, activeWorkout, pickDate } from '../actions.js';
import { templateSummary, workoutCapacity, workoutSets, streak, weekStartOf, aggregate } from '../logic.js';

function upcoming() {
  const t = todayStr();
  const end = addDays(t, 13);
  return Object.entries(S.schedule)
    .filter(([d]) => d >= t && d <= end && S.templates.some((x) => x.id === S.schedule[d]))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(0, 4);
}

function weekSummary() {
  const start = weekStartOf(todayStr());
  const end = addDays(start, 6);
  const agg = aggregate(S.workouts, start, end, S.exIndex);
  return { ...agg, streak: streak(S.workouts) };
}

export default function homeView() {
  const page = h('div', { class: 'page' });

  // 顶部
  page.append(h('div', { class: 'head' },
    h('div', { class: 'row' },
      h('div', { class: 'grow' },
        h('div', { class: 'h1' }, '训练'),
        h('div', { class: 'h2' }, `${weekdayCN(todayStr())} ${parseDate(todayStr()).getMonth() + 1}月${parseDate(todayStr()).getDate()}日 · 今天想练点什么`)),
      h('button', { class: 'nav-btn', onclick: () => go('/me') }, icon('gear', 20)))));

  // 继续进行中的训练
  const active = activeWorkout();
  if (active) {
    const dur = active.startedAt ? (Date.now() - active.startedAt) / 1000 : 0;
    page.append(h('div', {
      class: 'card', style: { background: 'linear-gradient(135deg,#2E7CF6,#5B9BFF)', color: '#fff', display: 'flex', alignItems: 'center', gap: '12px' },
      onclick: () => go('/session/' + active.id),
    },
      h('div', { class: 'grow' },
        h('div', { style: { fontSize: '16px', fontWeight: '700' } }, '继续训练 · ' + (active.name || '未命名')),
        h('div', { style: { fontSize: '12px', opacity: .85, marginTop: '3px' } },
          `${active.items.length} 个动作 · 已练 ${fmtDuration(dur)}`)),
      h('div', { style: { background: 'rgba(255,255,255,.22)', borderRadius: '12px', padding: '8px 12px', fontSize: '14px', fontWeight: '600' } }, '继续')));
  }

  // 今天已练成的记录
  const todayDone = S.workouts.filter((x) => x.date === todayStr() && x.done && workoutSets(x) > 0);
  if (!active && todayDone.length) {
    const cap = todayDone.reduce((a, x) => a + workoutCapacity(x), 0);
    const sets = todayDone.reduce((a, x) => a + workoutSets(x), 0);
    page.append(h('div', {
      class: 'card', style: { marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px' },
      onclick: () => go('/day/' + todayStr()),
    },
      h('div', { style: { width: '34px', height: '34px', borderRadius: '50%', background: '#E7F6EE', display: 'grid', placeItems: 'center', color: 'var(--green)', flex: 'none' } }, icon('check', 18, 2.6)),
      h('div', { class: 'grow' },
        h('div', { style: { fontSize: '15px', fontWeight: '600' } }, '今天已经练完了'),
        h('div', { class: 'small muted', style: { marginTop: '2px' } }, `${todayDone.length} 次 · ${sets} 组 · ${fmtVol(cap)} kg`)),
      icon('right', 18)));
  }

  // 即将到来
  const up = upcoming();
  if (up.length) {
    page.append(h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '即将到来')),
      ...up.map(([date, tid]) => {
        const tpl = S.templates.find((t) => t.id === tid);
        const sum = templateSummary(tpl);
        return h('div', {
          class: 'plan-card',
          onclick: () => go('/plan/' + tpl.id),
        },
          h('div', { class: 'dot', style: { background: tpl.color || 'var(--primary)' } }),
          h('div', { class: 'grow' },
            h('div', { class: 'name' }, tpl.name),
            h('div', { class: 'meta' }, `${humanDate(date)} · ${sum.exercises}个动作 · ${sum.sets}组`)),
          h('button', {
            class: 'btn small', style: { background: 'var(--primary-weak)', color: 'var(--primary)' },
            onclick: (e) => { e.stopPropagation(); startFromTemplate(tpl, date < todayStr() ? todayStr() : date); },
          }, '开始'),
        );
      })));
  }

  // 个人模版
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' },
      h('div', { class: 'sec-title' }, '个人模版'),
      h('button', { class: 'sec-more', style: { color: 'var(--primary)' }, onclick: () => createTemplate() }, '＋ 新建')),
    S.templates.length
      ? h('div', null, ...[...S.templates]
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .map((tpl) => {
          const sum = templateSummary(tpl);
          return h('div', { class: 'plan-card', onclick: () => go('/plan/' + tpl.id) },
            h('div', { class: 'dot', style: { background: tpl.color || 'var(--primary)' } }),
            h('div', { class: 'grow' },
              h('div', { class: 'name' }, tpl.name),
              h('div', { class: 'meta' }, `${sum.exercises}个动作 · ${sum.sets}组`)),
            h('button', {
              class: 'nav-btn',
              onclick: async (e) => {
                e.stopPropagation();
                const act = await actionSheet(tpl.name, [
                  { label: '开始这次训练', icon: 'play', value: 'start' },
                  { label: '编辑计划', icon: 'edit', value: 'edit' },
                  { label: '安排到日历', icon: 'calendar', value: 'schedule' },
                  { label: '复制一份', icon: 'copy', value: 'dup' },
                  { label: '删除', icon: 'trash', value: 'del', danger: true },
                ]);
                if (act === 'start') startFromTemplate(tpl);
                else if (act === 'edit') go('/plan/' + tpl.id);
                else if (act === 'schedule') {
                  const d = await pickDate({ title: '安排到哪一天' });
                  if (d) { await scheduleTemplate(d, tpl.id); toast('已安排到 ' + humanDate(d)); go('/home'); }
                } else if (act === 'dup') {
                  const copy = JSON.parse(JSON.stringify(tpl));
                  copy.id = 't' + Date.now().toString(36);
                  copy.name = tpl.name + ' 副本';
                  copy.updatedAt = Date.now();
                  await saveTemplate(copy);
                  toast('已复制');
                  go('/home');
                } else if (act === 'del') {
                  const ok = await confirmSheet({ title: '删除模版？', message: tpl.name, okText: '删除', danger: true });
                  if (ok) { await removeTemplate(tpl.id); toast('已删除'); go('/home'); }
                }
              },
            }, icon('more', 20)),
          );
        }))
      : h('div', { class: 'card' },
        h('div', { class: 'empty', style: { padding: '22px 0 14px' } }, '还没有模版。把常练的组合存成模版，下次一键开始。'),
        h('button', { class: 'btn primary', onclick: () => createTemplate() }, '创建第一个模版'),
        h('button', {
          class: 'btn', style: { width: '100%', marginTop: '8px', color: 'var(--sub)', fontSize: '14px' },
          onclick: async () => {
            const { loadDemo } = await import('../demo.js');
            const ok = await loadDemo();
            toast(ok ? '已载入示例数据，随便看看' : '已有训练数据');
            go('/home');
          },
        }, '或者先载入示例数据看看'))));

  // 本周概览
  const ws = weekSummary();
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' },
      h('div', { class: 'sec-title' }, '本周'),
      h('button', { class: 'sec-more', onclick: () => go('/stats') }, '查看统计 ›')),
    h('div', { class: 'stat-cards' },
      statCard('训练次数', ws.sessions, '次'),
      statCard('训练容量', fmtVol(ws.capacity), 'kg'),
      statCard('总组数', ws.sets, '组'),
      statCard('连续训练', ws.streak, '天'))));

  return page;
}

function statCard(k, v, u) {
  return h('div', { class: 'stat-card' },
    h('div', { class: 'k' }, k),
    h('div', { class: 'v' }, String(v), h('span', { class: 'u' }, u)));
}

async function createTemplate() {
  const name = await promptSheet({ title: '新建模版', placeholder: '例如：推日 / 胸三头 / 腿A', okText: '创建' });
  if (!name) return;
  const tpl = {
    id: 't' + Date.now().toString(36),
    name: name.trim(),
    color: ['#2E7CF6', '#12B76A', '#F79009', '#7A5AF8', '#F04438'][Math.floor(Math.random() * 5)],
    note: '',
    items: [],
    updatedAt: Date.now(),
  };
  await saveTemplate(tpl);
  go('/plan/' + tpl.id);
}
