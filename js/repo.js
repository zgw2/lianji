// 应用状态 + 持久化（IndexedDB）。所有视图通过这里读写数据。
import { dbGetAll, dbPut, dbPutMany, dbDel, dbGetKV, dbSetKV, dbClear } from './idb.js';
import { uid } from './util.js';
import { APP_VERSION, DATA_VERSION, DATA_MIGRATIONS } from './schema.js';

export const S = {
  ready: false,
  exercises: [],
  exIndex: new Map(),
  templates: [],
  workouts: [],
  schedule: {},          // { 'YYYY-MM-DD': templateId }
  settings: { restSec: 90, autoRest: true, unit: 'kg', showWarmup: true, firstRun: true },
  seeded: false,
};

const DEFAULT_SETTINGS = { restSec: 90, autoRest: true, unit: 'kg', showWarmup: true };

export async function loadAll() {
  const [exers, tpls, wks, settings, schedule] = await Promise.all([
    dbGetAll('exercises'), dbGetAll('templates'), dbGetAll('workouts'),
    dbGetKV('settings', null), dbGetKV('schedule', {}),
  ]);
  S.exercises = exers || [];
  S.templates = tpls || [];
  S.workouts = wks || [];
  S.settings = Object.assign({}, DEFAULT_SETTINGS, settings || {});
  S.schedule = schedule || {};
  rebuildIndex();
  await migrateData();
  S.ready = true;
}

/** 数据（JSON 结构）迁移：只在 DATA_VERSION 提升后才会真正做事 */
async function migrateData() {
  const stored = Number(await dbGetKV('schemaVersion', 0)) || 0;
  if (stored === DATA_VERSION) return;
  if (stored > DATA_VERSION) {
    console.warn(`数据版本(${stored})比当前代码(${DATA_VERSION})新，可能来自更新的版本，跳过迁移`);
    return;
  }
  let state = {
    workouts: S.workouts, templates: S.templates, exercises: S.exercises,
    schedule: S.schedule, settings: S.settings,
  };
  for (let v = stored + 1; v <= DATA_VERSION; v++) {
    const fn = DATA_MIGRATIONS[v];
    if (typeof fn === 'function') {
      try {
        state = (await fn(state)) || state;
        console.info(`数据迁移完成 → v${v}`);
      } catch (e) { console.error(`数据迁移失败 v${v}`, e); }
    }
  }
  S.workouts = state.workouts; S.templates = state.templates;
  S.exercises = state.exercises; S.schedule = state.schedule; S.settings = state.settings;
  rebuildIndex();
  await Promise.all([
    dbPutMany('workouts', S.workouts),
    dbPutMany('templates', S.templates),
    dbClear('exercises').then(() => dbPutMany('exercises', S.exercises)),
    saveSchedule(),
    saveSettings({}),
  ]);
  await dbSetKV('schemaVersion', DATA_VERSION);
}

export function rebuildIndex() {
  S.exIndex = new Map(S.exercises.map((e) => [e.id, e]));
}

export async function seedExercises(list) {
  if (S.exercises.length) { S.seeded = true; return; }
  const rows = list.map((e) => ({ ...e, custom: false }));
  S.exercises = rows;
  rebuildIndex();
  await dbPutMany('exercises', rows);
  S.seeded = true;
}

// ---------- 动作 ----------
export const findEx = (id) => S.exIndex.get(id) || null;

export async function addExercise(ex) {
  const row = { id: 'c' + uid(), body: '其他', equip: '其他', type: 'weight', muscles: [], custom: true, ...ex };
  S.exercises.push(row);
  S.exIndex.set(row.id, row);
  await dbPut('exercises', row);
  return row;
}

export async function removeExercise(id) {
  S.exercises = S.exercises.filter((e) => e.id !== id);
  S.exIndex.delete(id);
  await dbDel('exercises', id);
}

export async function updateExercise(ex) {
  const i = S.exercises.findIndex((e) => e.id === ex.id);
  if (i >= 0) S.exercises[i] = ex;
  S.exIndex.set(ex.id, ex);
  await dbPut('exercises', ex);
}

/** 该动作被练过多少次（按训练场次计） */
export function exerciseCount(exId) {
  let n = 0;
  for (const w of S.workouts) {
    if ((w.items || []).some((it) => it.exId === exId && (it.sets || []).some((s) => s.done || w.done))) n++;
  }
  return n;
}

// ---------- 训练 ----------
export const workoutsOf = (date) => S.workouts.filter((w) => w.date === date);

export async function saveWorkout(w) {
  const i = S.workouts.findIndex((x) => x.id === w.id);
  if (i >= 0) S.workouts[i] = w; else S.workouts.push(w);
  await dbPut('workouts', w);
}

export async function removeWorkout(id) {
  S.workouts = S.workouts.filter((w) => w.id !== id);
  await dbDel('workouts', id);
}

export function getWorkout(id) { return S.workouts.find((w) => w.id === id) || null; }

// ---------- 模版 ----------
export async function saveTemplate(t) {
  const i = S.templates.findIndex((x) => x.id === t.id);
  if (i >= 0) S.templates[i] = t; else S.templates.push(t);
  await dbPut('templates', t);
}

export async function removeTemplate(id) {
  S.templates = S.templates.filter((t) => t.id !== id);
  for (const [d, tid] of Object.entries(S.schedule)) if (tid === id) delete S.schedule[d];
  await Promise.all([dbDel('templates', id), saveSchedule()]);
}

export const getTemplate = (id) => S.templates.find((t) => t.id === id) || null;

// ---------- 设置 / 日程 ----------
export async function saveSettings(patch) {
  S.settings = Object.assign({}, S.settings, patch || {});
  await dbSetKV('settings', S.settings);
}

export async function saveSchedule() { await dbSetKV('schedule', S.schedule); }

export async function scheduleTemplate(date, templateId) {
  S.schedule[date] = templateId;
  await saveSchedule();
}
export async function unschedule(date) {
  delete S.schedule[date];
  await saveSchedule();
}

// ---------- 导入导出 ----------
export function exportData() {
  return {
    app: 'lianji', version: 1, exportedAt: new Date().toISOString(),
    settings: S.settings,
    schedule: S.schedule,
    templates: S.templates,
    workouts: S.workouts,
    exercises: S.exercises.filter((e) => e.custom),
  };
}

export async function importData(obj, { merge = true } = {}) {
  if (!obj || obj.app !== 'lianji') throw new Error('文件格式不对');
  if (!merge) {
    await Promise.all([dbClear('workouts'), dbClear('templates')]);
    S.workouts = []; S.templates = [];
  }
  const tplIds = new Set(S.templates.map((t) => t.id));
  for (const t of obj.templates || []) if (!tplIds.has(t.id)) { S.templates.push(t); await dbPut('templates', t); }

  const wkIds = new Set(S.workouts.map((w) => w.id));
  for (const w of obj.workouts || []) if (!wkIds.has(w.id)) { S.workouts.push(w); await dbPut('workouts', w); }

  const exIds = new Set(S.exercises.map((e) => e.id));
  for (const e of obj.exercises || []) if (!exIds.has(e.id)) { S.exercises.push(e); S.exIndex.set(e.id, e); await dbPut('exercises', e); }

  if (obj.schedule) { S.schedule = Object.assign({}, S.schedule, obj.schedule); await saveSchedule(); }
  if (obj.settings) await saveSettings(obj.settings);
  return {
    templates: (obj.templates || []).length,
    workouts: (obj.workouts || []).length,
  };
}

/* ---------------- 本地快照（自动备份） ---------------- */
const SNAP_PREFIX = 'snap:';

export async function saveSnapshot(reason = '自动') {
  try {
    const data = exportData();
    const at = Date.now();
    const bytes = JSON.stringify(data).length;
    await dbPut('kv', { key: SNAP_PREFIX + at, value: { at, reason, version: APP_VERSION, bytes, data } });
    await pruneSnapshots(3);
    return at;
  } catch (e) {
    console.warn('快照失败', e);
    return null;
  }
}

export async function listSnapshots() {
  const all = await dbGetAll('kv');
  return all.filter((r) => r.key.startsWith(SNAP_PREFIX))
    .map((r) => r.value)
    .sort((a, b) => b.at - a.at);
}

export async function pruneSnapshots(keep = 3) {
  const all = await dbGetAll('kv');
  const snaps = all.filter((r) => r.key.startsWith(SNAP_PREFIX)).sort((a, b) => b.value.at - a.value.at);
  for (const s of snaps.slice(keep)) await dbDel('kv', SNAP_PREFIX + s.value.at);
}

export async function restoreSnapshot(at) {
  const rec = await dbGetKV(SNAP_PREFIX + at, null);
  if (!rec) throw new Error('快照不存在');
  await importData(rec.data, { merge: false });
  return rec;
}

export async function deleteSnapshot(at) {
  await dbDel('kv', SNAP_PREFIX + at);
}

export async function wipeAll() {
  await Promise.all([dbClear('workouts'), dbClear('templates'), dbClear('kv')]);
  S.workouts = []; S.templates = []; S.schedule = {};
  S.settings = Object.assign({}, DEFAULT_SETTINGS);
}
