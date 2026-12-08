// 不息屏（业主：看动画时很久不碰屏幕，手机会照常息屏）：像游戏一样，打开以后屏幕一直亮着。
// 只用浏览器自带的"保持屏幕常亮"（Screen Wake Lock，iPhone 上 iOS 16.4 起的 Safari 有）：第一次触碰屏幕时申请；
// 切到别的应用或锁屏再回来时系统会把它收回，回来后再申请一次。
// 不用"放一段看不见的静音视频"的老办法：夸克、UC、QQ 浏览器会把网页里的视频接管成自己的播放层，
// 盖在页面上吃掉所有触碰（业主用夸克测：票能撕开，之后开场的灯就点不动了）。不支持的浏览器就照常息屏。
export function keepAwake() {
  if (!('wakeLock' in navigator)) return;
  let lock = null, asking = false;
  const req = async () => {
    if (document.visibilityState !== 'visible' || asking || (lock && !lock.released)) return;
    asking = true;
    try { lock = await navigator.wakeLock.request('screen'); } catch { /* 被拒绝（省电模式等）：下次触碰再试 */ }
    asking = false;
  };
  addEventListener('pointerup', req, true); addEventListener('touchend', req, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') req(); });
  req();
}
