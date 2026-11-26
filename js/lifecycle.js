// 视图生命周期：离开页面时清理定时器/监听
let fns = [];
export function onLeave(fn) { fns.push(fn); }
export function runLeave() {
  for (const fn of fns) { try { fn(); } catch (e) { /* ignore */ } }
  fns = [];
}
