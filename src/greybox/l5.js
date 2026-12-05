// 第 5 关 · 穹顶之下（进到球里）
// 你站在冰湖上，抬头：玻璃穹顶外面那盏巨大的灯，就是你刚才手里的灯笼。
// 规则：在天上拖动 → 那个“太阳”沿穹顶移动。
//   穹顶像透镜：把光聚成冰面上的一个光斑（在太阳那一侧）；光斑停留处冰会化开。
//   光束被树冠挡住时，光斑就没有了（所以树脚下永远照不到）。
//   冰下冻着光点；冰化开，光点浮起来悬着；拖动太阳时能看到它们的路线；松手 → 朝太阳直线飞，碰到还暗着的枝就把它点亮。
//   没碰到的会落回冰里，不会浪费。
// 目标：点亮树冠最下面靠近树干的两处（光只在太阳那一侧浮起，要把太阳换到另一侧的地平线，光才会横穿树底）；
//       光一路穿过，沿途的枝全部点亮——一次想通、一两次放飞就够，不靠重复。
//       树从里面亮起来以后，它自己的热会化开树根下的冰——最后一颗光（你灯笼的火）从那里升上树顶。
// 其他枝点亮哪些、先点哪边，由你决定（树的样子每次不同）。
import { W, H, clamp, dist, approach, glow, poly, circle, segPoly, drawLantern, drawDeer } from './kit.js';

const ICE = 640, DC = { x: 195, y: ICE }, DR = 330, TRUNK = 195;
const TIERS = [[330, 400, 40], [372, 450, 58], [420, 505, 76], [470, 560, 94], [520, 604, 112]];   // [顶 y, 底 y, 半宽]
const CANOPY = TIERS.map(([a, b, w]) => [[TRUNK, a], [TRUNK + w, b], [TRUNK - w, b]]);

function makeNodes() {
  const n = [];
  TIERS.forEach(([a, b, w], ti) => {
    [-1, -.5, .5, 1].forEach(f => n.push({ x: TRUNK + f * w * .92, y: b - 3 - (1 - Math.abs(f)) * 6, lit: 0, inner: false, tier: ti }));
    if (ti === 4) [-1, 1].forEach(f => n.push({ x: TRUNK + f * 15, y: b - 4, lit: 0, inner: true, tier: ti }));
    n.push({ x: TRUNK + (ti % 2 ? -1 : 1) * w * .3, y: (a + b) / 2 + 6, lit: 0, inner: false, tier: ti });
  });
  return n;
}

export function level5({ audio, log, done }) {
  let ang = -1.15;                 // 太阳的方位角（相对冰面中心，-π…0）
  let angT = ang;
  const nodes = makeNodes();
  const heat = new Float32Array(98);                     // 冰面每 4px 一格
  const open = new Uint8Array(98);
  let embers = [];                                       // 冰下的光点
  let floats = [];                                       // 浮起来的光点
  for (let i = 0; i < 30; i++) { const side = i % 2 ? 1 : -1, x = TRUNK + side * (122 + (i * 37 % 64)); embers.push({ x, y: ICE + 14 + (i * 23 % 80), kind: i % 7 === 0 ? 'star' : 'dot' }); }
  let phase = 'play', rootT = 0, flame = null, cut = 0, pulse = 0, innerPulse = 0, spotLog = 0, starLit = 0, intro = 1.6;
  const seen = new Set(); const once = (k, m) => { if (!seen.has(k)) { seen.add(k); log.state(m); } };

  const sunPos = () => [DC.x + Math.cos(ang) * (DR + 40), DC.y + Math.sin(ang) * (DR + 40)];
  const aimPos = () => [DC.x + Math.cos(angT) * (DR + 40), DC.y + Math.sin(angT) * (DR + 40)];   // 手指指向的位置（太阳正往那里去）：瞄准和放飞都按它算
  const entry = () => [DC.x + Math.cos(ang) * DR, DC.y + Math.sin(ang) * DR];
  const spotX = () => DC.x + Math.cos(ang) * 192;          // 光斑落在太阳那一侧的冰面上（树冠正下方永远照不到）

  // 试玩后改为“瞄准—松手”：浮起来的光点先悬在冰面上方等着；你拖动太阳时，能看到每颗光会沿哪条直线飞、会先点亮哪一枝；
  // 松开手指，悬着的光一起朝太阳直线飞出去。（原来光点一边上浮一边追太阳，路径看不懂，手机上也很难操作）
  const HOVER = ICE - 36, SPEED = 70, HIT = 11;
  let dragging = false;
  function aim(x, y) { angT = clamp(Math.atan2(Math.min(y, ICE - 30) - DC.y, x - DC.x), -Math.PI + .08, -.08); }
  function down(x, y) { aim(x, y); dragging = true; }
  function move(x, y, d) { if (d) aim(x, y); }
  function up() {
    dragging = false;
    const ready = floats.filter(f => f.st === 'hover');
    if (!ready.length) return;
    const [px, py] = aimPos();
    ready.forEach(f => { const dx = px - f.x, dy = py - f.y, d = Math.hypot(dx, dy) || 1; f.vx = dx / d * SPEED; f.vy = dy / d * SPEED; f.st = 'fly'; });
    log.attempt('松手，放飞 ' + ready.length + ' 颗光');
    audio.silk && audio.silk();
  }
  // 从 (x,y) 朝太阳直线飞，一路会点亮哪些枝；返回 [终点x, 终点y, 沿途的暗枝[]]
  function trace(x, y) {
    const [px, py] = aimPos(), dx = px - x, dy = py - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const hits = new Set();
    for (let s = 0; s < 700; s += 3) {
      const qx = x + ux * s, qy = y + uy * s;
      for (const n of nodes) if (!n.lit && Math.hypot(n.x - qx, n.y - qy) < HIT) hits.add(n);
      if (Math.hypot(qx - DC.x, qy - DC.y) > DR - 6 || qx < 2 || qx > W - 2) return [qx, qy, [...hits]];
    }
    return [x, y, [...hits]];
  }

  function update(dt, t) {
    intro = Math.max(0, intro - dt);
    const a0 = ang; ang = approach(ang, angT, 5, dt);
    if (Math.abs(ang - a0) > .002) spotLog += Math.abs(ang - a0);
    if (spotLog > .6) { spotLog = 0; log.state('移动太阳'); }
    pulse = Math.max(0, pulse - dt); innerPulse = Math.max(0, innerPulse - dt * .6);
    if (cut > 0) { cut -= dt; if (cut <= 0) done(); }

    // 光斑：被树冠挡住就没有
    const [ex, ey] = entry(), sx = spotX();
    const blocked = CANOPY.some(p => segPoly(ex, ey, sx, ICE, p)) || sx < 4 || sx > W - 4;
    if (!blocked && phase === 'play') {
      for (let k = 0; k < heat.length; k++) {
        const x = k * 4 + 2, d = Math.abs(x - sx);
        if (d < 22) { heat[k] += dt * 1.4 * (1 - d / 22); if (heat[k] >= 1 && !open[k]) { open[k] = 1; once('hole-' + (k >> 3), '冰化开一个洞'); audio.step(.25); } }
      }
    }
    // 冰洞里的光点浮起来
    embers = embers.filter(e => {
      const k = clamp(Math.floor(e.x / 4), 0, 97);
      if (open[k]) { floats.push({ x: e.x, y: ICE - 2, vx: 0, vy: 0, life: 0, kind: e.kind, st: 'rise' }); once('first-float', '第一颗光浮起来'); audio.pluck(Math.floor(e.x / 60) % 7, .25); return false; }
      return true;
    });
    // 光点：先浮到冰面上方悬着；松手后朝太阳直线飞
    floats = floats.filter(f => {
      f.life += dt;
      if (f.st === 'rise') { f.y = Math.max(HOVER, f.y - 34 * dt); if (f.y <= HOVER) f.st = 'hover'; return true; }
      if (f.st === 'hover') return true;
      f.x += f.vx * dt; f.y += f.vy * dt;
      // 光一路穿过去，沿途经过的枝全部点亮（试玩后改：原来一颗光只点一枝，反复操作很无聊）
      for (const n of nodes) if (!n.lit && Math.hypot(n.x - f.x, n.y - f.y) < HIT) {
        n.lit = .01; audio.pluck((n.tier + 2) % 7, .45);
        log.state(n.inner ? '点亮了树根旁最低的一枝' : '点亮了一枝');
      }
      // 碰到穹顶：落回冰里，变回冰下的光点（落在光斑够得着的地方）
      const out = Math.hypot(f.x - DC.x, f.y - DC.y) > DR - 6 || f.x < 2 || f.x > W - 2;
      // 试玩发现：从穹顶顶上落回来的光会冻在树冠正下方，光斑永远照不到 → 卡死。改为顺着穹顶滑到它那一侧的边上
      if (out) { const side = f.x < TRUNK ? -1 : 1; embers.push({ x: TRUNK + side * (128 + Math.random() * 50), y: ICE + 16 + Math.random() * 40, kind: f.kind }); return false; }
      return true;
    });
    nodes.forEach(n => { if (n.lit > 0) n.lit = Math.min(1, n.lit + dt * 2); });

    // 树从里面亮起来 → 自己的热化开树根下的冰 → 最后一颗光（你的灯笼的火）升上树顶
    const inner = nodes.filter(n => n.inner);
    if (phase === 'play' && inner.every(n => n.lit >= 1)) { phase = 'root'; rootT = 0; log.state('树冠深处全亮了：树开始自己发热'); audio.swell(); }
    if (phase === 'root') {
      rootT += dt;
      if (rootT > 2.2 && !flame) { flame = { y: ICE + 6 }; log.state('树根下的冰化开，最后一颗光升起'); audio.ignite(); }
      if (flame) {
        flame.y -= dt * 80;
        nodes.forEach(n => { if (!n.lit && n.y > flame.y - 4) n.lit = .01; });     // 光沿树干升上去，整棵树一层层亮起来
        if (flame.y < 322) { phase = 'star'; log.state('顶星亮了'); audio.wick(1.3); audio.swell(); }
      }
    }
    if (phase === 'star') { starLit = Math.min(1, starLit + dt / 1.5); if (starLit >= 1 && cut <= 0 && !seen.has('end')) { seen.add('end'); cut = 3.2; } }
  }

  function hint(n) {
    pulse = 1;
    if (n >= 2) innerPulse = 1;
  }

  function draw(g, t) {
    // 天空（穹顶外是房间的暗处；那盏巨大的灯）
    g.fillStyle = '#0a0e16'; g.fillRect(0, 0, W, H);
    const [px, py] = sunPos();
    glow(g, px, py, 210, 'rgba(255,190,110,A)', .35);
    // 穹顶玻璃
    g.save(); g.beginPath(); g.arc(DC.x, DC.y, DR, Math.PI, 0); g.lineTo(W + 10, ICE); g.lineTo(-10, ICE); g.closePath(); g.clip();
    const gr = g.createLinearGradient(0, ICE - DR, 0, ICE); gr.addColorStop(0, '#10192a'); gr.addColorStop(1, '#1d2b40');
    g.fillStyle = gr; g.fillRect(0, 0, W, ICE);
    for (let i = 0; i < 40; i++) circle(g, (i * 97) % W, 330 + (i * 53) % 280, .8, 'rgba(220,230,255,.35)');
    // 光束：从入射处聚向光斑
    const [ex, ey] = entry(), sx = spotX();
    const blocked = CANOPY.some(p => segPoly(ex, ey, sx, ICE, p)) || sx < 4 || sx > W - 4;
    g.globalAlpha = blocked ? .12 : .35 + pulse * .3;
    poly(g, [[ex - 26 * Math.sin(ang), ey + 26 * Math.cos(ang)], [ex + 26 * Math.sin(ang), ey - 26 * Math.cos(ang)], [sx, ICE]], 'rgba(255,210,140,.5)');
    g.globalAlpha = 1;
    g.restore();
    g.strokeStyle = 'rgba(210,225,255,.45)'; g.lineWidth = 2; g.beginPath(); g.arc(DC.x, DC.y, DR, Math.PI, 0); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 5; g.beginPath(); g.arc(DC.x, DC.y, DR - 8, -2.5, -2.1); g.stroke();
    // 那盏巨大的灯（如果在画面里）
    if (px > -60 && px < W + 60 && py > -60) { g.save(); g.translate(px, py); g.scale(3.2, 3.2); drawLantern(g, 0, 0, t, 1); g.restore(); }
    // 冰面与冰下
    g.fillStyle = '#16253a'; g.fillRect(0, ICE, W, H - ICE);
    embers.forEach(e => { glow(g, e.x, e.y, e.kind === 'star' ? 10 : 7, 'rgba(255,200,120,A)', .35 + pulse * .3); circle(g, e.x, e.y, e.kind === 'star' ? 2.4 : 1.4, '#ffd9a0'); });
    g.fillStyle = 'rgba(190,220,245,.55)'; g.fillRect(0, ICE, W, 5);
    for (let k = 0; k < heat.length; k++) {
      if (open[k]) { g.fillStyle = '#0c1a2a'; g.fillRect(k * 4, ICE - 1, 4.5, 7); }
      else if (heat[k] > .05) { g.fillStyle = `rgba(255,190,120,${Math.min(1, heat[k]) * .6})`; g.fillRect(k * 4, ICE, 4.5, 3); }
    }
    // 根下最后一颗光
    glow(g, TRUNK, ICE + 18, 16, 'rgba(255,110,60,A)', .5 + (phase === 'root' ? Math.min(1, rootT / 2) * .5 : 0));
    circle(g, TRUNK, ICE + 18, 3, '#ff8a55');
    if (!blocked && phase === 'play') glow(g, sx, ICE, 24, 'rgba(255,230,170,A)', .9);
    // 树
    g.fillStyle = '#4a3a2c'; g.fillRect(TRUNK - 5, 320, 10, ICE - 320);
    CANOPY.forEach(p => poly(g, p, '#1c3326', 'rgba(60,90,70,.5)'));
    nodes.forEach(n => {
      if (n.lit > 0) { glow(g, n.x, n.y, 16, 'rgba(255,205,130,A)', .6 * n.lit); circle(g, n.x, n.y, 2.6, '#ffe2a8'); }
      else circle(g, n.x, n.y, 2.4, n.inner && innerPulse > 0 ? `rgba(255,220,160,${.3 + innerPulse * .5})` : '#2c4536');
    });
    if (flame) { glow(g, TRUNK, flame.y, 26, 'rgba(255,120,70,A)', .8); circle(g, TRUNK, flame.y, 4, '#ffb080'); }
    // 顶星
    glow(g, TRUNK, 318, 30 + starLit * 40, 'rgba(255,225,150,A)', .2 + starLit * .8);
    poly(g, [[TRUNK, 304], [TRUNK + 4, 314], [TRUNK + 14, 318], [TRUNK + 4, 322], [TRUNK, 332], [TRUNK - 4, 322], [TRUNK - 14, 318], [TRUNK - 4, 314]], starLit > 0 ? '#ffe9b0' : '#3a4a40');
    // 悬着的光点：虚线 = 松手后它会飞的路线；小圈 = 它会点亮的那一枝
    const hov = floats.filter(f => f.st === 'hover');
    if (hov.length) {
      const a = dragging ? .75 : .3 + .15 * Math.sin(t * 2.5);
      g.save(); g.setLineDash([3, 5]); g.lineWidth = 1.2;
      hov.forEach(f => {
        const [qx, qy, hits] = trace(f.x, f.y);
        g.strokeStyle = `rgba(255,225,160,${a})`; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(qx, qy); g.stroke();
        g.setLineDash([]); g.strokeStyle = `rgba(255,235,180,${a + .2})`;
        hits.forEach(n => { g.beginPath(); g.arc(n.x, n.y, 7 + Math.sin(t * 6) * 1.2, 0, Math.PI * 2); g.stroke(); });
        g.setLineDash([3, 5]);
      });
      g.restore();
    }
    floats.forEach(f => { const b = f.st === 'hover' ? Math.sin(t * 3 + f.x) * 1.5 : 0; glow(g, f.x, f.y + b, 9, 'rgba(255,215,140,A)', .7); circle(g, f.x, f.y + b, 1.8, '#fff0c8'); });
    // 小鹿在树下
    drawDeer(g, 120, ICE, .7, '#5a3d2a', 1, 0);
    if (intro > 0) { g.fillStyle = `rgba(6,8,12,${intro / 1.6})`; g.fillRect(0, 0, W, H); }
  }

  const dbg = { aim(a) { angT = a; }, get nodes() { return nodes; }, get phase() { return phase; }, get embers() { return embers.length; }, get floats() { return floats.length; }, get hovering() { return floats.filter(f => f.st === 'hover').length; },
    preview(a) { const k = angT; angT = a; const r = floats.filter(f => f.st === 'hover').map(f => [Math.round(f.x), trace(f.x, f.y)[2].map(h => [Math.round(h.x), Math.round(h.y), h.inner])]); angT = k; return r; } };
  function tips() {
    return ['拖动手指移动太阳。光斑停在冰面上会融冰，冻住的光点会浮起来、悬着等你。', '按住拖动时，虚线是光的路线，小圈是它一路会点亮的枝。松手，光就朝太阳飞过去。目标是树干两旁最低的那两处。', '光点总是在太阳那一侧浮起来。放出来以后，把太阳拖到另一侧、贴近地平线，光会贴着冰面横穿树底。'];
  }
  return { dbg, update, draw, down, move, up, hint, tips, get operable() { return cut <= 0 && intro <= .4; } };
}
