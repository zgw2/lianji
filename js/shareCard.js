// 训练分享图（Canvas 本地绘制，高度按内容自适应，不会截断）
import { h, fmtVol, fmtDuration, humanDate } from './util.js';
import { sheet, toast } from './ui.js';
import { workoutCapacity, workoutSets, workoutByBody, workoutDuration } from './logic.js';

const W = 750;
const PAD = 40;

/** 同一重量次数合并成 "60×8 ×3" */
function compact(list) {
  const out = [];
  for (const s of list) {
    const label = `${s.weight ? s.weight : '自重'}×${s.reps}`;
    const prev = out[out.length - 1];
    if (prev && prev.label === label) prev.n++;
    else out.push({ label, n: 1 });
  }
  return out.slice(0, 4).map((x) => (x.n > 1 ? `${x.label} ×${x.n}` : x.label)).join('  ');
}

export function renderCard(w) {
  const cap = workoutCapacity(w);
  const sets = workoutSets(w);
  const byBody = Object.entries(workoutByBody(w)).sort((a, b) => b[1].sets - a[1].sets).slice(0, 6);
  const items = (w.items || []).filter((it) => (it.sets || []).some((s) => !s.warmup && Number(s.reps) > 0)).slice(0, 8);

  // ---------- 先算高度 ----------
  const heroY = PAD, heroH = 420;
  const cardsY = heroY + heroH + 26, cardsH = 150;
  const bodyTitleY = cardsY + cardsH + 70;
  const bodyRowsY = bodyTitleY + 38;
  const bodyRowsH = Math.max(1, byBody.length) * 52;
  const actTitleY = bodyRowsY + bodyRowsH + 46;
  const actRowsY = actTitleY + 44;
  const actRowsH = Math.max(1, items.length) * 44;
  const H = actRowsY + actRowsH + 70;

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');

  // ---------- 背景 ----------
  x.fillStyle = '#F2F3F5'; x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, heroY, W, heroY + heroH);
  g.addColorStop(0, '#2E7CF6'); g.addColorStop(1, '#5B9BFF');
  x.fillStyle = g;
  roundRect(x, PAD, heroY, W - PAD * 2, heroH, 32); x.fill();

  x.fillStyle = 'rgba(255,255,255,.78)';
  x.font = '500 26px -apple-system,"PingFang SC",sans-serif';
  x.fillText('练记 · 训练记录', PAD + 44, heroY + 78);

  x.fillStyle = '#fff';
  x.font = '800 58px -apple-system,"PingFang SC",sans-serif';
  x.fillText(clip(x, w.name || '训练', W - PAD * 2 - 80, 58), PAD + 44, heroY + 156);

  x.font = '500 28px -apple-system,"PingFang SC",sans-serif';
  x.fillStyle = 'rgba(255,255,255,.86)';
  x.fillText(`${humanDate(w.date)} · ${fmtDuration(workoutDuration(w))}`, PAD + 44, heroY + 206);

  x.fillStyle = '#fff';
  x.font = '800 108px -apple-system,"PingFang SC",sans-serif';
  const volText = fmtVol(cap);
  const cw = x.measureText(volText).width;
  x.fillText(volText, PAD + 44, heroY + 332);
  x.fillStyle = 'rgba(255,255,255,.82)';
  x.font = '600 30px -apple-system,"PingFang SC",sans-serif';
  x.fillText('kg 容量', PAD + 44 + cw + 18, heroY + 326);

  // ---------- 三格数据 ----------
  const cards = [
    ['总组数', `${sets} 组`],
    ['动作数', `${(w.items || []).length} 个`],
    ['日期', w.date.slice(5)],
  ];
  const cw2 = (W - PAD * 2 - 40) / 3;
  cards.forEach(([k, v], i) => {
    const cx = PAD + i * (cw2 + 20);
    x.fillStyle = '#fff';
    roundRect(x, cx, cardsY, cw2, cardsH, 24); x.fill();
    x.fillStyle = '#8E939B';
    x.font = '500 24px -apple-system,"PingFang SC",sans-serif';
    x.fillText(k, cx + 26, cardsY + 48);
    x.fillStyle = '#121417';
    x.font = '700 40px -apple-system,"PingFang SC",sans-serif';
    x.fillText(v, cx + 26, cardsY + 110);
  });

  // ---------- 部位分布 ----------
  x.fillStyle = '#121417';
  x.font = '700 32px -apple-system,"PingFang SC",sans-serif';
  x.fillText('部位分布', PAD, bodyTitleY);
  x.fillStyle = '#8E939B';
  x.font = '500 22px -apple-system,"PingFang SC",sans-serif';
  x.textAlign = 'right';
  x.fillText('按组数', W - PAD, bodyTitleY);
  x.textAlign = 'left';

  const maxSets = Math.max(1, ...byBody.map(([, v]) => v.sets));
  if (!byBody.length) {
    x.fillStyle = '#A8ADB5';
    x.font = '500 26px -apple-system,"PingFang SC",sans-serif';
    x.fillText('这次没有记录组数', PAD, bodyRowsY + 20);
  }
  byBody.forEach(([body, v], i) => {
    const y = bodyRowsY + i * 52;
    x.fillStyle = '#5B6069';
    x.font = '500 26px -apple-system,"PingFang SC",sans-serif';
    x.fillText(body, PAD, y + 20);
    x.fillStyle = '#E7E9EC';
    roundRect(x, 200, y, 400, 26, 13); x.fill();
    x.fillStyle = '#2E7CF6';
    roundRect(x, 200, y, Math.max(26, (400 * v.sets) / maxSets), 26, 13); x.fill();
    x.fillStyle = '#8E939B';
    x.font = '500 24px -apple-system,"PingFang SC",sans-serif';
    x.fillText(`${v.sets} 组`, 620, y + 20);
  });

  // ---------- 动作明细 ----------
  x.fillStyle = '#121417';
  x.font = '700 32px -apple-system,"PingFang SC",sans-serif';
  x.fillText('动作明细', PAD, actTitleY);

  items.forEach((it, i) => {
    const y = actRowsY + i * 44;
    const done = (it.sets || []).filter((s) => !s.warmup && Number(s.reps) > 0);
    x.fillStyle = '#121417';
    x.font = '600 26px -apple-system,"PingFang SC",sans-serif';
    x.fillText(clip(x, it.name, 300, 26), PAD, y);
    x.fillStyle = '#5B6069';
    x.font = '500 24px -apple-system,"PingFang SC",sans-serif';
    x.textAlign = 'right';
    x.fillText(compact(done), W - PAD, y);
    x.textAlign = 'left';
  });

  // ---------- 页脚 ----------
  x.fillStyle = '#B4B8BF';
  x.font = '500 22px -apple-system,"PingFang SC",sans-serif';
  x.fillText('练记 · 数据只存本机', PAD, H - 36);

  return c;
}

function clip(x, text, maxW, size) {
  x.font = `700 ${size}px -apple-system,"PingFang SC",sans-serif`;
  if (x.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function roundRect(x, left, top, w, h, r) {
  x.beginPath();
  x.moveTo(left + r, top);
  x.arcTo(left + w, top, left + w, top + h, r);
  x.arcTo(left + w, top + h, left, top + h, r);
  x.arcTo(left, top + h, left, top, r);
  x.arcTo(left, top, left + w, top, r);
  x.closePath();
}

export function shareCardSheet(w) {
  const canvas = renderCard(w);
  const dataUrl = canvas.toDataURL('image/png');
  const img = h('img', { src: dataUrl, style: { width: '100%', borderRadius: '14px', display: 'block' } });
  const a = h('a', {
    href: dataUrl, download: `lianji-${w.date}.png`,
    class: 'btn primary grow', style: { textDecoration: 'none' },
    onclick: () => toast('已保存（iOS 可长按图片保存到相册）'),
  }, '保存图片');
  const body = h('div', null, img,
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn ghost', onclick: () => s.close() }, '关闭'),
      a));
  const s = sheet({ title: '分享这次训练', body });
}
