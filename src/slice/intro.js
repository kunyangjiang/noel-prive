// 每一关开场的一小段介绍：像一本老童话书翻到新的一页。和提示不同——提示告诉你下一步怎么做，
// 这里只在开场浮出三行字，停一会儿就淡出；点一下屏幕可以提前收起。文案由业主定稿（2026-12-08），行末不加句号。
export const INTRO = {
  theatre: ['一百多年前，圣诞树下常有一座纸剧场', '剪下纸人，点一盏灯，戏便开场了', '今夜猫还睡着，鸟守在窗前'],
  puppet: ['两百多年前，皮影戏从东方一路走到了巴黎', '幕布后点起灯，影子们便跟着星星赶路', '今夜的鹿也是一张皮影，有影子的地方才有它的路'],
  globe: ['从前，维也纳有个人想让一盏灯再亮一些', '他在灯前放了一只盛水的玻璃球，球里却落起了雪', '在这个小世界里，灯便是太阳'],
  cross: ['很久很久以前，人们把故事烧进教堂的玻璃里', '不识字的人抬起头，也能读懂光', '今夜，就用光叠一棵树'],
};

let css = false;
function injectCss() {
  if (css) return; css = true;
  const st = document.createElement('style');
  st.textContent = `
  .lv-intro{position:fixed;left:0;right:0;top:50%;transform:translateY(-50%);z-index:7;pointer-events:none;text-align:center;padding:0 3vw;white-space:nowrap;
    font-family:Georgia,"Songti SC","STSong","Noto Serif SC","Source Han Serif SC","SimSun",serif;color:#f4e6cc;
    font-size:clamp(12px,3.8vw,19px);line-height:2.05;letter-spacing:.08em;text-shadow:0 1px 10px rgba(0,0,0,.85),0 0 2px rgba(0,0,0,.9);transition:opacity 1.2s ease}
  .lv-intro p{margin:0;opacity:0;transform:translateY(5px);transition:opacity 1.3s ease,transform 1.6s ease}
  .lv-intro p.on{opacity:1;transform:none}
  .lv-intro p:last-child{margin-top:.5em;color:#ffe2ad}
  .lv-intro::before{content:'';position:absolute;left:-6vw;right:-6vw;top:-2.2em;bottom:-2.2em;z-index:-1;
    background:radial-gradient(ellipse 58% 50% at 50% 50%,rgba(12,8,5,.55),rgba(12,8,5,.3) 55%,rgba(12,8,5,0) 100%)}
  .lv-intro.out{opacity:0}`;
  document.head.appendChild(st);
}

// 一行一行浮出（间隔 0.9 秒），全部出来以后停 hold 秒，再淡出；点一下屏幕提前收起
export function showIntro(key, { delay = 0, hold = 4.6 } = {}) {
  const lines = INTRO[key]; if (!lines) return { dismiss() {} };
  injectCss();
  const el = document.createElement('div'); el.className = 'lv-intro';
  el.innerHTML = lines.map(s => `<p>${s}</p>`).join('');
  document.body.appendChild(el);
  const timers = [];
  let gone = false;
  const dismiss = () => {
    if (gone) return; gone = true; timers.forEach(clearTimeout); removeEventListener('pointerdown', early, true);
    el.classList.add('out'); setTimeout(() => el.remove(), 1300);
  };
  // 字刚出来就被点掉太可惜（开场那一下点击常常就是"开幕"本身）：出来 1.2 秒以后的点击才算
  let armed = false;
  const early = () => { if (armed) dismiss(); };
  addEventListener('pointerdown', early, true);
  const ps = [...el.children];
  ps.forEach((p, i) => timers.push(setTimeout(() => p.classList.add('on'), (delay + i * .9) * 1000)));
  timers.push(setTimeout(() => { armed = true; }, (delay + 1.2) * 1000));
  timers.push(setTimeout(dismiss, (delay + (ps.length - 1) * .9 + 1.3 + hold) * 1000));
  return { dismiss };
}
