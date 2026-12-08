// 顶部的小按钮：只有线条图标，没有圆底和外圈（试玩反馈）；图标带一圈很淡的暗影，亮的背景上也看得清。点按范围仍是 40×40
export const ICON_INK = '#f4ecdc', ICON_GOLD = '#ffd98a';
const svgUrl = (paths, c) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${c}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${paths}</svg>`)}")`;
export const ICONS = {
  menu: c => svgUrl("<path d='M4 7h16M4 12h16M4 17h16'/>", c),
  restart: c => svgUrl("<path d='M20 4v5h-5'/><path d='M19.2 14.5A7.8 7.8 0 1 1 17.6 6.4L20 9'/>", c),
  hint: c => svgUrl("<path d='M9 18h6M10 21.5h4'/><path d='M8.5 14.5C7 13.3 6 11.6 6 9.6a6 6 0 0 1 12 0c0 2-1 3.7-2.5 4.9-.6.5-.9 1.1-.9 1.8V17H9.4v-.7c0-.7-.3-1.3-.9-1.8z'/>", c),
};
// 手机上点按钮：浏览器只要觉得手指动了一点就会当成滑动、取消 click。这里自己判断按下和抬起，click 只作后备
export function onTap(el, fn) {
  let down = null, last = 0;
  const fire = e => { const now = performance.now(); if (now - last < 450) return; last = now; fn(e); };
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', e => { e.stopPropagation(); down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  el.addEventListener('pointerup', e => { e.stopPropagation(); if (down && down.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 28) fire(e); down = null; });
  el.addEventListener('pointercancel', () => { down = null; });
  el.addEventListener('click', e => { e.stopPropagation(); fire(e); });
}
export const ICON_BTN = `width:40px;height:40px;background-color:transparent;background-position:center;background-repeat:no-repeat;background-size:24px;filter:drop-shadow(0 0 2px rgba(0,0,0,.75)) drop-shadow(0 1px 4px rgba(0,0,0,.45))`;
