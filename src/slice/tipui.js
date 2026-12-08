// 右上角的提示灯泡和提示条（每一关共用）。
// 业主（2026-12-07，朋友试玩以后）：卡住 15 秒灯泡就亮，亮的时候画上一圈光芒；提示条下面用小圆点表示"第几条、一共几条"，
// 让人知道可以再点；最后一条也看过了还过不去，提示条里出现「跳过这一段」——不是直接切走，而是让这一段照常"过关"、照常转场。
import { onTap } from '../icons.js';

export const STUCK_GLOW = 15;   // 这一段开始多少秒还没过，灯泡亮
// 业主（2026-12-08）：原来从「最后一次有意义的变化」算起，冷暖一变、冰一结就归零，等 20 秒也可能不亮；
// 改成从这一段开始算（只算能玩的时候），只有换到下一段、点「重来」才归零

// ui：关卡的界面层（里面已经有 .sl-bulb 和 .sl-tip）
// tips()：当前该看的几条提示；log：试玩记录；skip：{ can() → 现在能不能跳, go() → 跳过这一段 }（没有就不出现跳过）
export function tipBox(ui, { tips, log, skip = null }) {
  const bulb = ui.querySelector('.sl-bulb'), tip = ui.querySelector('.sl-tip'), span = tip.querySelector('span');
  const dots = document.createElement('div'); dots.className = 'sl-tip-dots';
  const sk = document.createElement('button'); sk.className = 'sl-skip'; sk.textContent = '跳过这一段 ›'; sk.style.display = 'none';
  tip.append(dots, sk);
  const st = { key: '', n: 0, hold: 0, seenAll: false, t: 0 };
  const sync = list => { if (list[0] !== st.key) { st.key = list[0]; st.n = 0; } };
  const render = list => {
    span.textContent = list[st.n - 1];
    dots.innerHTML = list.length > 1 ? list.map((_, i) => `<i class="${i < st.n ? 'on' : ''}"></i>`).join('') : '';
    if (st.n >= list.length) st.seenAll = true;
    sk.style.display = skip && st.seenAll && skip.can() ? '' : 'none';
  };
  const open = () => {
    const list = tips(); if (!list || !list.length) return;
    sync(list);
    if (st.hold > 0 && st.n >= list.length) { st.hold = 0; return; }
    st.n = Math.min(list.length, st.n + 1); st.hold = st.n >= list.length ? 20 : 12;
    render(list); log && log.bulb && log.bulb(st.n, list[st.n - 1]);
  };
  onTap(bulb, open);
  onTap(tip.querySelector('.sl-tip-x'), () => { st.hold = 0; });   // 业主：提示要能手动关
  onTap(sk, () => { if (!skip || !skip.can() || st.hold <= 0) return; st.hold = 0; st.seenAll = false; sk.style.display = 'none'; log && log.attempt && log.attempt('跳过这一段'); skip.go(); });
  return {
    st,
    // 不点灯泡也直接亮出第一条（例如皮影一开头说明"鹿只能踩着影子走"）
    say() { const list = tips(); if (!list || !list.length) return; sync(list); st.n = Math.max(st.n, 1); st.hold = 12; render(list); },
    // 段落换了：重新从第一条算，跳过也要重新看完提示才出现
    reset() { st.key = ''; st.n = 0; st.hold = 0; st.seenAll = false; st.t = 0; sk.style.display = 'none'; },
    // 点了「重来」：灯泡重新计时（看过的提示和跳过按钮不变）
    restart() { st.t = 0; },
    update(dt, { show = true } = {}) {
      st.hold = Math.max(0, st.hold - dt);
      if (show) st.t += dt;
      tip.classList.toggle('on', st.hold > 0 && show);
      let more = true;
      if (st.t > STUCK_GLOW) { const list = tips() || []; more = list[0] !== st.key || st.n < list.length; }
      bulb.classList.toggle('glow', show && st.t > STUCK_GLOW && more);
      if (st.hold > 0 && skip && st.seenAll) sk.style.display = skip.can() ? '' : 'none';
    },
  };
}
