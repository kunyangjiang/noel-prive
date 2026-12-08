// 加载中的纸片小鹿（画在 index.html 里，页面一打开就有，不等脚本）。
// 业主：真正需要加载的时候（打开页面、开场的门关上后接着搭窗），一打开就出现，至少跑满 3 秒再淡出——
// 加载其实常常不到一秒，一闪而过反而奇怪。关卡之间的转场不用它。调试入口不显示。
// 3 秒从小鹿"真的完全出现在屏幕上"那一刻算起，不是从挂上去那一刻：挂上去的时候页面常常正忙着在后台搭第 1 关，
// 动画要过一秒多才真正开始，原来按挂上去的时间算，等小鹿出来 2 秒已经快到了，只看得到不到一秒（业主手机上）
const MIN = 3000;
const el = () => document.getElementById('loader');
let fallback = 0, hideT = 0, visibleAt = 0, pending = false, guard = 0;

// 小鹿完全出现的那一刻：第一次是耳机提示之后小鹿那层淡入完（hp-deer）；再出现时是整块淡入完（ld-in）
{ const l0 = el(); l0?.addEventListener('animationend', e => {
  const l = el(); if (!l || l.classList.contains('off')) return;
  if (e.animationName === 'hp-deer' || (e.animationName === 'ld-in' && l.classList.contains('again'))) { if (!visibleAt) { visibleAt = performance.now(); if (pending) schedule(); } }
}); }
// 从菜单跳关时页面一打开就是 .again（不放耳机提示）：淡入只有 0.35 秒，可能这个脚本还没加载完就已经淡入完了
{ const l0 = el(); if (l0?.classList.contains('again') && !l0.classList.contains('off')) { const a = l0.getAnimations?.().find(x => x.animationName === 'ld-in'); if (!a || a.playState === 'finished') visibleAt = performance.now(); } }
function schedule() {
  const l = el(); if (!l) return;
  pending = false; clearTimeout(guard);
  hideT = setTimeout(() => {
    const op = parseFloat(getComputedStyle(l).opacity) || 0;
    l.style.animation = 'none'; l.style.opacity = String(op); void l.offsetWidth;
    l.style.transition = 'opacity .5s ease-in'; l.style.opacity = '0'; l.style.pointerEvents = 'none';
    hideT = setTimeout(() => { l.classList.add('off'); l.dataset.state = ''; }, 520);
  }, Math.max(0, visibleAt + MIN - performance.now()));
}

const HOLD = import.meta.env.DEV && new URLSearchParams(location.search).has('loader');   // ?loader：只看加载动画，一直留着（只在本机开发时）
export function hideLoader() {
  if (HOLD) return;
  const l = el(); if (!l || l.dataset.state === 'hiding' || l.classList.contains('off')) return;
  clearTimeout(fallback);
  l.dataset.state = 'hiding';
  if (visibleAt) { schedule(); return; }
  pending = true;   // 小鹿还没完全出来：等它出来再开始算 3 秒
  guard = setTimeout(() => { if (pending) { visibleAt = performance.now(); schedule(); } }, 8000);   // 保底：万一淡入的事件没来（比如系统关了动画）
}
// 调试入口：马上收起，不等
export function dropLoader() { const l = el(); if (l && !HOLD) { clearTimeout(fallback); l.classList.add('off'); } document.getElementById('hp')?.classList.add('off'); }

// 再出现一次（例如开场前的门关上以后，接着加载窗前）：同样从小鹿真正出现起至少 3 秒
export function showLoader() {
  const l = el(); if (!l) return;
  clearTimeout(hideT); clearTimeout(guard); visibleAt = 0; pending = false;
  l.classList.remove('off'); l.classList.add('again'); document.getElementById('hp')?.classList.add('off'); l.dataset.state = '';
  l.style.transition = ''; l.style.opacity = ''; l.style.pointerEvents = ''; l.style.animation = 'none'; void l.offsetWidth; l.style.animation = '';
  clearTimeout(fallback); fallback = setTimeout(hideLoader, 20000);   // 保底：出了意外也不会一直盖着
}

// 接着上次的进度打开某一关：那一关把自己的画布放进页面、画出两帧以后收起
export function hideOnCanvas() {
  const done = () => { mo.disconnect(); requestAnimationFrame(() => requestAnimationFrame(hideLoader)); };
  const mo = new MutationObserver(recs => { if (recs.some(r => [...r.addedNodes].some(n => n.nodeName === 'CANVAS'))) done(); });
  mo.observe(document.body, { childList: true });
  clearTimeout(fallback); fallback = setTimeout(() => { mo.disconnect(); hideLoader(); }, 20000);
}
