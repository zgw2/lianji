import test from 'node:test';
import assert from 'node:assert/strict';
import {
  effectiveSets, workoutCapacity, workoutSets, workoutByBody, workoutByMuscle,
  estimate1RM, lastPerformance, personalRecord, monthMatrix, weekStartOf, rangeOf,
  aggregate, streak, daySummaries, templateToWorkout, cloneWorkout, dailyVolumes,
} from '../js/logic.js';

const mk = (over = {}) => ({
  id: 'w1', date: '2026-11-20', name: '胸 · 三头', done: true,
  startedAt: 1000, endedAt: 3_601_000,
  items: [], ...over,
});

const item = (over = {}) => ({
  id: 'i1', exId: 'm0001', name: '杠铃卧推', body: '胸', equip: '杠铃', type: 'weight',
  restSec: 90,
  sets: [
    { id: 's1', weight: 60, reps: 10, done: true },
    { id: 's2', weight: 60, reps: 8, done: true },
  ],
  ...over,
});

test('容量 = 重量 × 次数，热身组不计', () => {
  const w = mk({ items: [item({ sets: [
    { id: 'w', weight: 40, reps: 10, warmup: true, done: true },
    { id: 'a', weight: 60, reps: 10, done: true },
    { id: 'b', weight: 70, reps: 5, done: true },
  ] })] });
  assert.equal(workoutCapacity(w), 60 * 10 + 70 * 5);
  assert.equal(workoutSets(w), 2);
});

test('未完成的组不计入容量；但训练标记完成后全部计入', () => {
  const items = [item({ sets: [{ id: 'a', weight: 100, reps: 5, done: false }] })];
  assert.equal(workoutCapacity(mk({ done: false, items })), 0);
  assert.equal(workoutCapacity(mk({ done: true, items })), 500);
});

test('自重动作容量为 0，但计组数', () => {
  const w = mk({ items: [item({ type: 'bodyweight', sets: [{ id: 'a', weight: 0, reps: 12, done: true }] })] });
  assert.equal(workoutCapacity(w), 0);
  assert.equal(workoutSets(w), 1);
});

test('按部位与肌群汇总', () => {
  const w = mk({ items: [
    item(),
    item({ id: 'i2', exId: 'm0010', body: '手臂', sets: [{ id: 's3', weight: 20, reps: 12, done: true }] }),
  ] });
  const byBody = workoutByBody(w);
  assert.equal(byBody['胸'].sets, 2);
  assert.equal(byBody['胸'].volume, 60 * 10 + 60 * 8);
  assert.equal(byBody['手臂'].sets, 1);

  const exMap = new Map([['m0001', { muscles: ['chest', 'triceps'] }], ['m0010', { muscles: ['biceps'] }]]);
  const byMuscle = workoutByMuscle(w, exMap);
  assert.equal(byMuscle['chest'].sets, 2);
  assert.equal(byMuscle['triceps'].sets, 2);
  assert.equal(byMuscle['biceps'].sets, 1);
});

test('1RM 估算（Epley）', () => {
  assert.equal(estimate1RM(100, 1), 100);
  assert.equal(estimate1RM(100, 5), 116.7);
  assert.equal(estimate1RM(0, 10), 0);
});

test('上月同动作查询：严格早于当天，取更近的一场', () => {
  const w1 = mk({ id: 'a', date: '2026-11-10', items: [item({ sets: [{ id: 's', weight: 60, reps: 8, done: true }] })] });
  const w2 = mk({ id: 'b', date: '2026-11-17', items: [item({ sets: [{ id: 's', weight: 65, reps: 8, done: true }] })] });
  const same = mk({ id: 'c', date: '2026-11-20', items: [item({ sets: [{ id: 's', weight: 70, reps: 8, done: true }] })] });
  const last = lastPerformance([w1, w2, same], 'm0001', '2026-11-20');
  assert.equal(last.date, '2026-11-17');
  assert.deepEqual(last.sets, [{ weight: 65, reps: 8 }]);
});

test('个人纪录按估算 1RM 取最大', () => {
  const w1 = mk({ id: 'a', date: '2026-11-10', items: [item({ sets: [{ id: 's', weight: 100, reps: 1, done: true }] })] });
  const w2 = mk({ id: 'b', date: '2026-11-12', items: [item({ sets: [{ id: 's', weight: 90, reps: 8, done: true }] })] });
  const pr = personalRecord([w1, w2], 'm0001');
  assert.equal(pr.weight, 90);      // 90×8 的 1RM = 114 > 100
  assert.equal(pr.e1rm, 114);
});

test('月历矩阵：周一起始，2026-11 从周日开始', () => {
  const m = monthMatrix(2026, 11);
  assert.equal(m[0][0], null, '11/1 是周日，前面应空 6 格');
  assert.equal(m[0][6], '2026-11-01');
  assert.equal(m[1][0], '2026-11-02');
  const flat = m.flat().filter(Boolean);
  assert.equal(flat.length, 30);
});

test('周起点为周一', () => {
  assert.equal(weekStartOf('2026-11-26'), '2026-11-23'); // 2026-11-26 是周四
  assert.equal(weekStartOf('2026-11-23'), '2026-11-23');
  assert.equal(weekStartOf('2026-11-22'), '2026-11-16'); // 周日属于上一周
});

test('区间：周/月/年的上一期与下一期', () => {
  const w = rangeOf('week', '2026-11-26');
  assert.equal(w.start, '2026-11-23');
  assert.equal(w.end, '2026-11-29');
  assert.equal(w.prev.start, '2026-11-16');

  const m = rangeOf('month', '2026-11-26');
  assert.equal(m.start, '2026-11-01');
  assert.equal(m.end, '2026-11-30');
  assert.equal(m.prev.start, '2026-10-01');
  assert.equal(m.next.start, '2026-12-01');

  const y = rangeOf('year', '2026-11-26');
  assert.equal(y.start, '2026-01-01');
  assert.equal(y.end, '2026-12-31');
  assert.equal(y.prev.start, '2025-01-01');
});

test('区间聚合：次数 / 容量 / 部位 / 动作', () => {
  const a = mk({ id: 'a', date: '2026-11-24', items: [item()] });
  const b = mk({ id: 'b', date: '2026-11-25', items: [item({ sets: [{ id: 'x', weight: 80, reps: 5, done: true }] })] });
  const out = mk({ id: 'c', date: '2026-12-05', items: [item()] });
  const agg = aggregate([a, b, out], '2026-11-23', '2026-11-29', new Map());
  assert.equal(agg.sessions, 2);
  assert.equal(agg.capacity, 60 * 10 + 60 * 8 + 80 * 5);
  assert.equal(agg.sets, 3);
  assert.equal(agg.byBody['胸'].sets, 3);
  assert.equal(agg.byExercise['m0001'].sets, 3);
});

test('连续训练天数：今天没练则从昨天起算', () => {
  const d = new Date();
  const iso = (n) => {
    const x = new Date(d); x.setDate(x.getDate() - n);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  const ws = [0, 1, 2].map((n) => mk({ id: 'w' + n, date: iso(n), items: [item()] }));
  assert.equal(streak(ws), 3);
  const gap = [0, 2, 3].map((n) => mk({ id: 'g' + n, date: iso(n), items: [item()] }));
  assert.equal(streak(gap), 1);
});

test('模版生成训练：所有组重置为未完成、id 唯一', () => {
  const tpl = { id: 't1', name: '推日', items: [item()] };
  const w = templateToWorkout(tpl, '2026-11-27', 'new1');
  assert.equal(w.id, 'new1');
  assert.equal(w.date, '2026-11-27');
  assert.equal(w.done, false);
  assert.equal(w.startedAt, null);
  assert.equal(w.items[0].sets.length, 2);
  assert.ok(w.items[0].sets.every((s) => s.done === false));
  assert.notEqual(w.items[0].id, 'i1');
});

test('复制训练：新日期、新 id、重置完成状态', () => {
  const src = mk({ items: [item()] });
  const c = cloneWorkout(src, 'w9', '2026-11-28');
  assert.equal(c.id, 'w9');
  assert.equal(c.date, '2026-11-28');
  assert.equal(c.done, false);
  assert.notEqual(c.items[0].id, src.items[0].id);
  assert.ok(c.items[0].sets.every((s) => !s.done));
  assert.equal(c.items[0].sets[0].weight, 60); // 重量保留
});

test('按天容量序列覆盖区间内每一天', () => {
  const w = mk({ date: '2026-11-24', items: [item()] });
  const days = dailyVolumes([w], '2026-11-23', '2026-11-29');
  assert.equal(days.length, 7);
  assert.equal(days[1].date, '2026-11-24');
  assert.equal(days[1].volume, 60 * 10 + 60 * 8);
  assert.equal(days[0].volume, 0);
});

test('一天多次训练会被正确合并', () => {
  const a = mk({ id: 'a', items: [item()] });
  const b = mk({ id: 'b', name: '有氧', items: [] });
  const sums = daySummaries([a, b]);
  const s = sums.get('2026-11-20');
  assert.equal(s.workouts.length, 2);
  assert.equal(s.capacity, 60 * 10 + 60 * 8);
});
