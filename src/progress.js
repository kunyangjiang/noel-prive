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
export function clear() { try { localStorage.removeItem(KEY); } catch { /* 无妨 */ } }

// 上一关：第 1 关的上一步就是窗前（等于从头开始）；第 5 关回到第 4 关的第一段
export function previous(p) {
  const i = ORDER.indexOf(p.at);
  if (i <= 0) return null;
  const at = ORDER[i - 1];
  return { at, sub: at === 'L4' ? 1 : 0 };
}
export function goTo(p) {
  if (p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 无妨 */ } } else clear();
  location.replace(location.pathname);
}
