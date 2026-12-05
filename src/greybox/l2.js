// 第 2 关 · 热的机器（侧视的架子）
// 规则：鹿是从转盘上挣脱出来的影子，只能走在影子里；被光照到就退回最近的影子，无处可退就散掉、回到起点。
//   灯（点光源）的位置决定每件东西的影子：灯越低、越偏，影子越长。灯挂在链子上，不能低于一条高度。
//   第 3 段：灯的热让转盘上的风车转动，每转一格换一个剪影，剪影的形状决定影子的形状。
// 三段：长影（一个变量）→ 书桥下的安全处（两步、两个方向）→ 选剪影（形状 + 方向 + 热）。
import { W, H, clamp, dist, approach, glow, poly, circle, rectPoly, segPoly, drawLantern, drawDeer } from './kit.js';

const SHELF = 620, L_MAXY = 400, L_MINY = 70, HOP = 10;
const box = (x0, x1, h, color = '#4c4136') => ({ poly: rectPoly(x0, SHELF - h, x1 - x0, h), x0, x1, color });

// 转盘的四个剪影：羊（矮）、孩子拿着铁环（有洞）、冷杉（高）、空位（鹿原来站的地方）
const FIG = [
  { name: '羊', parts: [rectPoly(136, 562, 38, 38)] },
  { name: '孩子', parts: [rectPoly(150, 545, 8, 55), rectPoly(160, 530, 20, 4), rectPoly(160, 562, 20, 4), rectPoly(160, 530, 4, 36), rectPoly(176, 530, 4, 36)] },
  { name: '冷杉', parts: [[[138, 600], [155, 480], [172, 600]]] },
  { name: '空', parts: [] },
];

function stageDef(i) {
  if (i === 0) return {
    start: 45, goal: 340,
    objs: [box(20, 70, 70, '#5a4632'), box(100, 116, 165, '#3f5560')],
    lamp: [220, 160],
  };
  if (i === 1) return {
    start: 40, goal: 310,
    objs: [box(20, 60, 60), box(86, 102, 110, '#3f5560'), box(186, 192, 15), box(258, 264, 15),
      { poly: rectPoly(186, 600, 78, 5), x0: 0, x1: 0, color: '#6a5640' }, box(312, 332, 110, '#55465a')],
    lamp: [200, 140],
  };
  return {
    start: 40, goal: 345, carousel: true,
    objs: [box(20, 60, 60), box(78, 122, 30, '#6a5640'), box(125, 185, 20, '#7a6040')],
    lamp: [300, 150],
  };
}

export function level2({ audio, log, done }) {
  let si = 0, S = stageDef(0);
  const L = { x: 0, y: 0, tx: 0, ty: 0 };
  const deer = { x: 0, max: 0, logged: 0, fade: 1, flee: false, walk: 0, face: 1, look: 0, jump: 0 };
  let fig = 0, heat = 0, rot = 0, cut = 0, finale = 0, goalPulse = 0, propSpin = 0;
  function reset(i) {
    si = i; S = stageDef(i);
    L.x = L.tx = S.lamp[0]; L.y = L.ty = S.lamp[1];
    deer.x = deer.max = deer.logged = S.start; deer.fade = 1; deer.hop = null; deer.hy = 0;
    fig = 0; heat = 0; rot = 0;
    log.state('第 ' + (i + 1) + ' 段开始');
  }
  reset(0);

  const occluders = () => {
    const o = S.objs.map(b => b.poly);
    if (S.carousel) FIG[fig].parts.forEach(p => o.push(p));
    return o;
  };
  // 架子上某点是否在影子里：在物件脚下，或者到灯的连线被挡住
  function darkAt(x, occ) {
    for (const b of S.objs) if (b.x1 > b.x0 && x >= b.x0 && x <= b.x1) return true;
    if (S.carousel && x >= 125 && x <= 185) return true;
    for (const p of occ) if (segPoly(x, SHELF - .5, L.x, L.y, p)) return true;
    return false;
  }
  let samples = [];
  function computeLight() {
    const occ = occluders(); samples = [];
    for (let x = 20; x <= 370; x += 2) samples.push(darkAt(x, occ));
  }
  const darkS = x => { const i = Math.round((clamp(x, 20, 370) - 20) / 2); return samples[i]; };

  function down(x, y) { L.tx = x; L.ty = y - 40; }
  function move(x, y, d) { if (d) { L.tx = x; L.ty = y - 40; } }

  function update(dt, t) {
    L.tx = clamp(L.tx, 10, W - 10); L.ty = clamp(L.ty, L_MINY, L_MAXY);
    L.x = approach(L.x, L.tx, 9, dt); L.y = approach(L.y, L.ty, 9, dt);
    goalPulse = Math.max(0, goalPulse - dt * .5);
    deer.look = Math.max(0, deer.look - dt);
    if (cut > 0) {                       // 段间过场
      cut -= dt;
      if (cut <= 0) { if (si < 2) reset(si + 1); else { finale = .001; } }
      return;
    }
    if (finale > 0) { finale += dt; deer.jump = Math.min(1, finale / 1.4); if (finale > 2.2) { finale = -1; done(); } return; }
    if (finale < 0) return;

    // 热：灯靠近风车，风车转；每攒够一下热，转盘转一格
    if (S.carousel) {
      const near = dist(L.x, L.y, 155, 462) < 78;
      heat = near ? heat + dt : Math.max(0, heat - dt * .6);
      propSpin += dt * (near ? 9 : 0);
      if (heat > 1.1) { heat = 0; rot = 1; audio.wick(.5); }
      if (rot > 0) { rot -= dt * 2.2; if (rot <= .5 && rot + dt * 2.2 > .5) { fig = (fig + 1) % 4; log.state('转盘转到' + FIG[fig].name); audio.pluck(fig + 2, .5); } if (rot < 0) rot = 0; }
    }
    computeLight();

    // 鹿
    if (deer.fade < 1) {                 // 散掉之后在起点重新聚起来
      deer.fade += dt * .8;
      if (deer.fade >= 1) deer.fade = 1;
      return;
    }
    if (deer.hop) {                     // 跳过一小段光：跳的时候不怕光
      deer.hop.u += dt / .3; deer.x = deer.hop.a + (deer.hop.b - deer.hop.a) * Math.min(1, deer.hop.u); deer.hy = -Math.sin(Math.min(1, deer.hop.u) * Math.PI) * 10;
      if (deer.hop.u >= 1) { deer.hop = null; deer.hy = 0; }
      return;
    }
    if (!darkS(deer.x)) {
      // 被光照到：找最近的影子
      let best = null;
      for (let d = 2; d <= 46; d += 2) { if (darkS(deer.x + d)) { best = deer.x + d; break; } if (darkS(deer.x - d)) { best = deer.x - d; break; } }
      if (best !== null) { deer.face = Math.sign(best - deer.x); deer.x += Math.sign(best - deer.x) * Math.min(Math.abs(best - deer.x), 140 * dt); deer.walk += dt * 20; if (!deer.flee) { deer.flee = true; log.attempt('鹿被光逼退'); audio.step(.3); } }
      else { deer.fade = 0; deer.x = S.start; deer.flee = false; log.attempt('鹿被光照散，回到起点'); audio.ruffle(); }
      return;
    }
    deer.flee = false;
    // 往前看：前面是影子就走；隔着不到 HOP 的一小段光可以跳过去
    let can = darkS(deer.x + 4);
    if (!can && deer.x < S.goal) { for (let d = 4; d <= HOP + 4; d += 2) if (darkS(deer.x + 4 + d)) { deer.hop = { a: deer.x, b: deer.x + 8 + d, u: 0 }; audio.step(.2); break; } }
    if (can && deer.x < S.goal) { deer.face = 1; deer.x += 38 * dt; deer.walk += dt * 9; }
    else if (!can) deer.look = .3;
    if (deer.x > deer.max) deer.max = deer.x;
    if (deer.max - deer.logged > 30) { deer.logged = deer.max; log.state('鹿走到 ' + Math.round(deer.max)); }
    if (deer.x >= S.goal) { log.state('第 ' + (si + 1) + ' 段完成'); audio.pluck(4 + si, .7); audio.swell(); cut = 1.3; }
  }

  function hint(n) {
    goalPulse = 1; deer.look = 1.5;
    if (S.carousel && n >= 2 && fig !== 2) propSpin += 6;
  }

  function draw(g, t) {
    g.fillStyle = '#1a2130'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#121822'; g.fillRect(0, SHELF + 22, W, H);
    // 灯的链子和可挂的高度
    g.strokeStyle = 'rgba(150,140,110,.35)'; g.lineWidth = 1; g.setLineDash([2, 4]);
    g.beginPath(); g.moveTo(L.x, 40); g.lineTo(L.x, L.y - 20); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#3a3226'; g.fillRect(0, 34, W, 6);
    // 影子：每个遮挡物从灯的方向投到架子上（只是为了看清楚；判定用的是逐点射线）
    const occ = occluders();
    g.fillStyle = 'rgba(0,0,0,.45)';
    occ.forEach(p => {
      const proj = ([x, y]) => { if (y >= SHELF - .5) return [x, SHELF]; const k = (SHELF - L.y) / Math.max(.01, y - L.y); return k > 0 && y > L.y ? [L.x + (x - L.x) * k, SHELF] : [x + Math.sign(x - L.x) * 900, SHELF]; };
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; poly(g, [a, b, proj(b), proj(a)], 'rgba(0,0,0,.28)'); });
    });
    // 架子
    g.fillStyle = '#4a3a2a'; g.fillRect(14, SHELF, 362, 22);
    samples.forEach((dk, i) => { const x = 20 + i * 2; g.fillStyle = dk ? '#0b0d14' : `rgba(240,200,130,${.85 - Math.min(.5, Math.abs(x - L.x) / 600)})`; g.fillRect(x - 1, SHELF, 2.2, 4); });
    // 目标：窗台上的雪景球
    glow(g, S.goal + 12, SHELF - 24, 34, 'rgba(190,215,255,A)', .25 + goalPulse * .5);
    circle(g, S.goal + 12, SHELF - 22, 14, 'rgba(170,200,235,.35)', 'rgba(220,235,255,.7)', 1.2);
    g.fillStyle = '#5b4a38'; g.fillRect(S.goal + 2, SHELF - 9, 20, 9);
    // 物件
    S.objs.forEach(b => poly(g, b.poly, b.color));
    if (S.carousel) {
      g.strokeStyle = '#8a7444'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(155, 600); g.lineTo(155, 466); g.stroke();
      const sp = propSpin; g.fillStyle = '#c9a45a';
      for (let k = 0; k < 4; k++) { const a = sp + k * Math.PI / 2; g.save(); g.translate(155, 462); g.scale(Math.cos(a), 1); g.fillRect(0, -2, 20, 4); g.restore(); }
      if (heat > 0) glow(g, 155, 462, 40, 'rgba(255,160,90,A)', heat * .5);
      const s = rot > .5 ? 1 - (1 - rot) * 2 : rot > 0 ? 1 - rot * 2 : 1;
      g.save(); g.translate(155, 600); g.scale(Math.max(.05, Math.abs(s)), 1); g.translate(-155, -600);
      FIG[fig].parts.forEach(p => poly(g, p, '#2d3a2e'));
      g.restore();
    }
    // 鹿（影子做的）
    const jy = deer.jump ? -Math.sin(deer.jump * Math.PI) * 60 : 0, jx = deer.jump * 12;
    g.globalAlpha = deer.fade * (1 - Math.max(0, deer.jump - .8) * 5);
    drawDeer(g, deer.x + jx, SHELF + jy + (deer.hy || 0), 1, '#050508', deer.face, deer.walk);
    g.globalAlpha = 1;
    if (deer.look > 0) circle(g, deer.x + 18, SHELF - 30, 2, 'rgba(200,200,255,.4)');
    // 暗角 + 灯
    const gr = g.createRadialGradient(L.x, L.y, 20, L.x, L.y, 460);
    gr.addColorStop(0, 'rgba(255,220,160,.10)'); gr.addColorStop(.5, 'rgba(4,6,10,.12)'); gr.addColorStop(1, 'rgba(4,6,10,.45)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    drawLantern(g, L.x, L.y, t, 1);
    // 段数（不是文字，是小点）
    [0, 1, 2].forEach(i => circle(g, W / 2 + (i - 1) * 10, 44, 2, i <= si ? '#c9a45a' : '#3a4250'));
  }

  const dbg = { lamp(x, y) { L.tx = L.x = x; L.ty = L.y = y; }, get deer() { return deer; }, get stage() { return si; }, get fig() { return fig; } };
  function tips() {
    if (si === 0) return ['鹿是影子，只能走在影子里。灯越低、越偏，影子越长。', '把灯拖到最左边、尽量放低，瓶子的影子就能一直铺到右边。'];
    if (si === 1) return ['一个灯位不够，要分两步。书搭的桥洞下面永远是暗的。', '先从左边低处照，让鹿走进桥洞下；等它躲好，再把灯移到右边低处，用罐子的影子接到终点。'];
    return ['灯的热会让转盘转动：把灯靠近风车停一会儿，它会转一格，换一个剪影。', '羊的影子太短，孩子的铁环中间漏光。转到冷杉，再从左边低处照，长三角影子能铺到终点。'];
  }
  return { dbg, update, draw, down, move, hint, tips, get operable() { return cut <= 0 && finale === 0; } };
}
