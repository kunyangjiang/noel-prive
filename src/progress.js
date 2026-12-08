// 旅程进度：只记"到了哪一关、哪一段"，存在这台手机的浏览器里，不上传。
// 浏览器刷新：回到这一关（这一段）的开头；「从头开始」：清空，回到窗前点灯。
// 只在正常的整条旅程里记（boot 设 window.__noelJourney）；?theatre 这类调试入口不记。
const KEY = 'noel-journey';
export const ORDER = ['L1', 'L2', 'L3', 'L4', 'L5', 'epi'];

export function load() {
  try { const p = JSON.parse(localStorage.getItem(KEY)); return p && ORDER.includes(p.at) ? p : null; } catch { return null; }
}
export function save(at, sub = 0) {
  if (!window.__noelJourney) return;
  try { localStorage.setItem(KEY, JSON.stringify({ at, sub })); } catch { /* 隐私模式下存不了：刷新就从头 */ }
  dispatchEvent(new CustomEvent('noel-progress', { detail: { at, sub } }));
}
// 完整走完一遍（看到谢幕）以后记一个"已通关"：菜单里从此可以直接跳到任意一段。「从头开始」不清它
const DONE = 'noel-cleared';
export function cleared() { try { return localStorage.getItem(DONE) === '1'; } catch { return false; } }
export function markCleared() {
  if (!window.__noelJourney) return;
  try { localStorage.setItem(DONE, '1'); } catch { /* 无妨 */ }
  dispatchEvent(new CustomEvent('noel-progress', { detail: load() || {} }));
}
export function clear() { try { localStorage.removeItem(KEY); } catch { /* 无妨 */ } }

// 上一关：第 1 关的上一步就是窗前（等于从头开始）。玻璃球（L3 木雕 + L4 毛毡）对玩家是同一关：
// 在玻璃球里任何一段 → 回到第 2 关；彩色玻璃（L5）→ 回到玻璃球的开头
export function previous(p) {
  const i = ORDER.indexOf(p.at);
  if (i <= 0) return null;
  if (p.at === 'L4') return { at: 'L2', sub: 0 };
  if (p.at === 'L5') return { at: 'L3', sub: 0 };
  return { at: ORDER[i - 1], sub: 0 };
}
export function goTo(p) {
  if (p) { try { localStorage.setItem(KEY, JSON.stringify(p)); sessionStorage.setItem('noel-jump', '1'); } catch { /* 无妨 */ } } else clear();   // 跳到某一关：下一次打开不放耳机提示
  location.replace(location.pathname + location.search);   // 带着 ?perf=1 等调试参数（换场后测速不断）
}
