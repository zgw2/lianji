// 我的：设置 / 数据备份 / 关于
import { h, fmtVol } from '../util.js';
import {
  S, saveSettings, exportData, importData, wipeAll,
  saveSnapshot, listSnapshots, restoreSnapshot, deleteSnapshot,
} from '../repo.js';
import { go, refresh } from '../router.js';
import { icon, sheet, actionSheet, promptSheet, toast, confirmSheet } from '../ui.js';
import { requestPersist } from '../idb.js';
import { APP_VERSION, DATA_VERSION } from '../schema.js';

export default function meView() {
  const page = h('div', { class: 'page' });

  page.append(h('div', { class: 'head' }, h('div', { class: 'h1' }, '我的')));

  // 概览
  const totalWorkouts = S.workouts.length;
  const customCount = S.exercises.filter((e) => e.custom).length;
  page.append(h('div', { class: 'card' },
    h('div', { class: 'row' },
      h('div', { style: { width: '52px', height: '52px', borderRadius: '50%', background: 'var(--primary-weak)', display: 'grid', placeItems: 'center', color: 'var(--primary)' } }, icon('user', 26)),
      h('div', { class: 'grow' },
        h('div', { style: { fontSize: '17px', fontWeight: '700' } }, '本机训练日志'),
        h('div', { class: 'small muted', style: { marginTop: '2px' } }, `${totalWorkouts} 次训练 · 模版 ${S.templates.length} 个 · 动作库 ${S.exercises.length} 个`)))));

  // 训练设置
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '训练设置')),
    h('div', { class: 'card', style: { padding: '2px 14px' } },
      row('默认组间休息', `${S.settings.restSec || 90} 秒`, async () => {
        const v = await promptSheet({ title: '默认组间休息（秒）', value: String(S.settings.restSec || 90) });
        if (v != null) { await saveSettings({ restSec: Math.max(10, Number(v) || 90) }); refresh(); }
      }),
      row('打勾后自动计时', S.settings.autoRest ? '开启' : '关闭', async () => {
        await saveSettings({ autoRest: !S.settings.autoRest }); refresh();
      }),
      row('重量单位', 'kg', async () => toast('当前版本统一使用 kg')),
      row('动作库动作数', String(S.exercises.length), async () => go('/exercises')),
    )));

  // 数据
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '数据'),
      h('span', { class: 'small muted', style: { color: needsBackup() ? 'var(--danger)' : 'var(--sub)' } },
        needsBackup() ? '该备份了' : '只存在这台设备')),
    h('div', { class: 'card', style: { padding: '2px 14px' } },
      row('导出备份（JSON）', lastExportText(), () => doExport()),
      row('导入备份', '', () => doImport()),
      row('本地快照', '自动 / 手动', () => snapshotsSheet()),
      row('载入示例数据', '看看长什么样', async () => {
        const ok = await confirmSheet({ title: '载入示例数据？', message: '会写入 3 个模版和 3 周训练记录，方便先体验。之后可以在「清空所有数据」里删掉。' });
        if (!ok) return;
        const { loadDemo } = await import('../demo.js');
        const done = await loadDemo();
        toast(done ? '示例数据已载入' : '已有训练数据，未载入');
        go('/home');
      }),
      h('div', { class: 'me-row' },
        h('span', { class: 'k', style: { color: 'var(--danger)' } }, '清空所有数据'),
        h('button', {
          class: 'btn small danger', style: { background: '#FEE4E2' },
          onclick: async () => {
            const ok = await confirmSheet({ title: '清空所有数据？', message: '训练记录、模版、自建动作都会被删除，且无法恢复。建议先导出备份。', okText: '清空', danger: true });
            if (ok) { await saveSnapshot('清空之前'); await wipeAll(); toast('已清空（可在快照里找回）'); go('/home'); }
          },
        }, '清空')))));

  // 关于
  page.append(h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '关于')),
    h('div', { class: 'card', style: { padding: '2px 14px' } },
      row('添加到主屏幕', '像 App 一样用', () => installHint()),
      row('数据存储', 'IndexedDB · 本机', async () => {
        const ok = await requestPersist();
        toast(ok ? '已申请持久化存储，浏览器不会自动清理' : '浏览器未授予持久化，建议定期导出备份');
      }),
      row('检查更新', 'v' + APP_VERSION, () => doCheckUpdate()),
      row('版本与说明', 'v' + APP_VERSION, () => aboutSheet()),
      h('div', { class: 'me-row' },
        h('span', { class: 'k small', style: { color: 'var(--sub)' } }, '动作库名称参考公开的训记动作表；人体肌群图形来自 react-body-highlighter (MIT)。本应用与训记官方无关。')))));

  return page;
}

function row(k, v, onClick) {
  return h('div', { class: 'me-row', onclick: onClick },
    h('span', { class: 'k' }, k),
    v ? h('span', { class: 'v' }, v) : null,
    h('span', { style: { color: '#C6C9CF', marginLeft: '4px' } }, '›'));
}

function lastExportText() {
  const t = S.settings.lastExportAt;
  if (!t) return '从未备份';
  const days = Math.floor((Date.now() - t) / 86400000);
  return days <= 0 ? '今天' : `${days} 天前`;
}

function needsBackup() {
  const t = S.settings.lastExportAt;
  return !t || Date.now() - t > 14 * 86400000;
}

function doExport() {
  const data = exportData();
  saveSettings({ lastExportAt: Date.now() });
  const json = JSON.stringify(data, null, 2);
  const name = `练记备份-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  a.remove();
  // iOS Safari 对 download 支持不好：再给一个「新窗口打开」的兜底
  const fallback = h('div', {
    class: 'sheet-item', style: { color: 'var(--primary)' },
    onclick: () => window.open(url, '_blank'),
  }, '没反应？点这里在新窗口打开备份文件');
  const body = h('div', null,
    h('div', { class: 'small muted', style: { lineHeight: '1.7' } },
      `备份文件：${name}\n文件里是你全部的模版、训练记录和自建动作。\n把它存到「文件」App 或网盘，换手机时用「导入备份」还原。`),
    h('div', { style: { marginTop: '10px' } }, fallback),
    h('div', { class: 'sheet-item', style: { color: 'var(--primary)' }, onclick: async () => {
      try {
        await navigator.clipboard.writeText(json);
        toast('JSON 已复制到剪贴板');
      } catch (e) { toast('复制失败，请用下载'); }
    } }, '复制 JSON 到剪贴板'),
    h('div', { class: 'sheet-actions' }, h('button', { class: 'btn primary', onclick: () => s.close() }, '好')));
  const s = sheet({ title: '已生成备份', body });
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function doImport() {
  const input = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  input.onchange = async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    try {
      const text = await f.text();
      const obj = JSON.parse(text);
      if (!obj || obj.app !== 'lianji') throw new Error('不是练记的备份文件');
      const mode = await actionSheet('导入方式', [
        { label: `合并导入（现有 ${S.workouts.length} 次训练 + 备份里的记录）`, value: 'merge' },
        { label: '覆盖导入（先清空现有训练和模版）', value: 'overwrite', danger: true },
      ]);
      if (!mode) return;
      await saveSnapshot('导入之前');
      const res = await importData(obj, { merge: mode === 'merge' });
      toast(`已导入 ${res.workouts} 次训练、${res.templates} 个模版`);
      refresh();
    } catch (e) {
      toast('导入失败：' + e.message);
    }
    input.remove();
  };
  document.body.append(input);
  input.click();
}

async function doCheckUpdate() {
  const btnMsg = toast('正在检查…', 1200);
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.update();
  } catch (e) { /* ignore */ }
  const { checkUpdate } = await import('../app.js');
  const found = await checkUpdate({ silent: false });
  if (!found) toast(`已是最新版本 v${APP_VERSION}`);
}

function fmtAt(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function snapshotsSheet() {
  const list = await listSnapshots();
  const body = h('div', null,
    h('div', { class: 'small muted', style: { lineHeight: '1.75', marginBottom: '10px' } },
      '每次完成训练会自动留一份快照，保留最近 3 份，只存在本机。误删/误改可以从这里还原。'),
    list.length
      ? h('div', null, ...list.map((snap) => h('div', { class: 'me-row' },
        h('div', { class: 'grow' },
          h('div', { style: { fontSize: '14px' } }, fmtAt(snap.at)),
          h('div', { class: 'small muted' }, `${snap.reason} · v${snap.version} · ${Math.round(snap.bytes / 1024)}KB · ${(snap.data.workouts || []).length} 次训练`)),
        h('button', {
          class: 'btn small', style: { background: 'var(--primary-weak)', color: 'var(--primary)' },
          onclick: async () => {
            const ok = await confirmSheet({
              title: '还原到这份快照？',
              message: `会用 ${fmtAt(snap.at)} 的数据覆盖当前训练和模版（自建动作会合并）。当前状态会先自动存一份。`,
              okText: '还原',
            });
            if (!ok) return;
            await saveSnapshot('还原之前');
            try {
              await restoreSnapshot(snap.at);
              toast('已还原');
              s.close();
              go('/home');
            } catch (e) { toast('还原失败：' + e.message); }
          },
        }, '还原'))))
      : h('div', { class: 'empty' }, '还没有快照，完成一次训练就有了'),
    h('div', { class: 'sheet-actions' },
      h('button', {
        class: 'btn ghost',
        onclick: async () => { await saveSnapshot('手动'); toast('已备份一份'); s.close(); snapshotsSheet(); },
      }, '现在备份一份'),
      h('button', { class: 'btn primary', onclick: () => s.close() }, '关闭')));
  const s = sheet({ title: '本地快照', body });
}

function aboutSheet() {
  const body = h('div', null,
    h('div', { style: { fontSize: '15px', fontWeight: '700', marginBottom: '8px' } }, `练记 ${APP_VERSION}`),
    h('div', { class: 'small muted', style: { lineHeight: '1.9' } },
      '本地优先的力量训练日志，复刻训记的训练记录 / 计划模版 / 历史 / 统计四个模块。\n\n' +
      '· 技术：原生 ES Modules + IndexedDB，无后端、无依赖、无埋点\n' +
      '· 数据：只存在你这台设备的浏览器里，卸载或清缓存会丢，请定期导出备份\n' +
      '· 动作库：1162 个动作，名称参考社区公开的训记动作清单，可按需自建/改名/删除\n' +
      '· 人体肌群图形：react-body-highlighter (MIT, © GV79)\n\n' +
      '本项目与训记官方无关，仅作个人使用的形态复刻。'),
    h('div', { class: 'sheet-actions' }, h('button', { class: 'btn primary', onclick: () => s.close() }, '好')));
  const s = sheet({ title: '关于', body });
}

function installHint() {
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua);
  const body = h('div', null,
    h('div', { class: 'small muted', style: { lineHeight: '1.7' } },
      isIOS
        ? 'Safari 打开本页 → 点底部「分享」→「添加到主屏幕」。\n装到桌面后是全屏无地址栏的，并且数据更不容易被系统清理。'
        : 'Chrome 打开本页 → 右上角菜单 →「添加到主屏幕 / 安装应用」。'),
    h('div', { class: 'sheet-actions' }, h('button', { class: 'btn primary', onclick: () => s.close() }, '知道了')));
  const s = sheet({ title: '添加到主屏幕', body });
}
