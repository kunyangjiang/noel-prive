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
    font-size:clamp(12px,3.8vw,19px);line-height:2.05;letter-spacing:.08em;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 12px rgba(0,0,0,.9),0 0 24px rgba(0,0,0,.6);
    opacity:0;transition:opacity 1.5s cubic-bezier(.33,0,.25,1)}
  /* 业主（2026-12-09 精致化）：暗底原来一加进页面就整块出现，字过一会儿才浮出来，节奏不对。现在暗底和虚化跟着容器一起慢慢起来，
     字晚 0.35 秒、从微微的虚影里浮出来、往上落定；收起时暗底和字一起淡 */
  .lv-intro.on{opacity:1}
  .lv-intro p{margin:0;opacity:0;transform:translateY(6px);filter:blur(2.5px);transition:opacity 1.8s cubic-bezier(.33,0,.25,1) .35s,transform 2.4s cubic-bezier(.2,.6,.2,1) .35s,filter 1.8s cubic-bezier(.33,0,.25,1) .35s}
  .lv-intro p.on{opacity:1;transform:none;filter:none}
  .lv-intro p:last-child{margin-top:.5em;color:#ffe2ad}
  .lv-intro::before{content:'';position:absolute;left:-8vw;right:-8vw;top:-2.6em;bottom:-2.6em;z-index:-1;
    background:radial-gradient(ellipse 60% 52% at 50% 50%,rgba(10,7,4,.82),rgba(10,7,4,.62) 50%,rgba(10,7,4,0) 100%);
    -webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);
    -webkit-mask-image:radial-gradient(ellipse 60% 52% at 50% 50%,#000 45%,transparent 100%);mask-image:radial-gradient(ellipse 60% 52% at 50% 50%,#000 45%,transparent 100%)}
  .lv-intro.on.out{opacity:0;transition:opacity 2s ease}`;
  document.head.appendChild(st);
}

// 镜头停稳后调用：三行同时慢慢浮出，从开始浮现算起一共停 hold 秒（业主 2026-12-08：先定三秒，又说太短，改五秒，再改六秒）；背后压一团更深的暗底并把背景虚化，字不被画面干扰，再淡出；点一下屏幕提前收起
export function showIntro(key, { delay = 0, hold = 6, onGone = null } = {}) {
  const lines = INTRO[key]; if (!lines) { if (onGone) onGone(); return { dismiss() {} }; }
  injectCss();
  const el = document.createElement('div'); el.className = 'lv-intro';
  el.innerHTML = lines.map(s => `<p>${s}</p>`).join('');
  document.body.appendChild(el);
  void el.offsetWidth;   // 先按“看不见”排一次版：否则马上加上 on 时没有淡入，字直接蹦出来
  const timers = [];
  let gone = false;
  const dismiss = () => {
    if (gone) return; gone = true; timers.forEach(clearTimeout); removeEventListener('pointerdown', early, true);
    el.classList.add('out'); setTimeout(() => el.remove(), 2100);
    if (onGone) setTimeout(onGone, 1600);   // 字淡得差不多了再叫下一段（关里的操作提示），两段字不抢在一起
  };
  // 字刚出来就被点掉太可惜（开场那一下点击常常就是"开幕"本身）：出来 1.2 秒以后的点击才算
  let armed = false;
  const early = () => { if (armed) dismiss(); };
  addEventListener('pointerdown', early, true);
  const ps = [...el.children];
  timers.push(setTimeout(() => el.classList.add('on'), delay * 1000));
  ps.forEach(p => timers.push(setTimeout(() => p.classList.add('on'), delay * 1000)));   // 业主（2026-12-08）：三行同时浮现，淡入淡出都慢一点（1.6 秒淡入、2 秒淡出）
  timers.push(setTimeout(() => { armed = true; }, (delay + 1.2) * 1000));
  timers.push(setTimeout(dismiss, (delay + hold) * 1000));
  return { dismiss };
}
