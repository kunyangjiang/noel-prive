// 第 1 关 · 窗台（正面视角，机关盒子）
// 规则：你只能移动光，碰不到任何东西。
//   猫：光在地上留下的光斑静止下来，它就扑过去；光斑暗了，过一会儿它回到凳子上睡觉。
//   鸟：灯靠近就飞走，飞向“离灯最远、而且离猫不近”的栖点。
//   窗帘：拉绳末端的环被往下拉，窗帘就会拉开（猫在凳子上会拍它，鸟落在横杆上它会晃）。
// 目标：拉开窗帘，看见窗台上的雪景球；再用灯的热融掉球上的霜。
import { W, H, clamp, dist, lerp, approach, smooth, glow, poly, circle, drawLantern } from './kit.js';

const FLOOR = 780;
const STOOL = { x: 305, w: 52, top: 700 };
const CAT_HOME = 330;
const PERCH = [
  { x: 100, y: 132, rod: true },   // A 横杆左
  { x: 288, y: 132, rod: true },   // B 横杆右
  { x: 63, y: 465 },               // C 画框顶
  { x: 338, y: 296 },              // D 壁灯托
  { x: 318, y: 566, ring: true },  // E 拉绳的环
];
const RING = 4, AVOID = 230;
const GLOBE = { x: 195, y: 372, r: 28 };

export function level1({ audio, log, done }) {
  const L = { x: 195, y: 650, tx: 195, ty: 650, lit: 0, vx: 0, vy: 0 };
  const cat = { x: CAT_HOME, y: STOOL.top, stool: true, mode: 'sleep', face: -1, still: 0, dim: 0, jump: 0, look: 0, sit: 0 };
  const bird = { p: 1, mode: 'sleep', fly: null, cool: 0, head: 0, x: PERCH[1].x, y: PERCH[1].y };
  let ringA = 0, ringV = 0, pull = 0, curtain = 0, rodDip = 0;
  let phase = 'room', frost = 1, sunSweep = 0, lastAng = null, globeT = 0, poolStill = 0, finished = false, batT = 3;
  let glint = 0, pressed = false;

  const catPos = () => [cat.x, cat.y];
  const swing = v => { ringV += v; };

  function down(x, y) {
    pressed = true;
    if (!L.lit) { L.lit = .01; audio.ignite(); log.state('点亮灯笼'); }
    L.tx = x; L.ty = y - 46;
  }
  function move(x, y, isDown) { if (isDown) { L.tx = x; L.ty = y - 46; } }
  function up() { pressed = false; }

  function chooseFlight() {
    const others = PERCH.map((p, i) => i).filter(i => i !== bird.p);
    const far = i => dist(PERCH[i].x, PERCH[i].y, L.x, L.y);
    const [cx, cy] = catPos();
    const ok = others.filter(i => dist(PERCH[i].x, PERCH[i].y, cx, cy) > AVOID);
    const best = (ok.length ? ok : others).sort((a, b) => far(b) - far(a))[0];
    const wantRing = others.sort((a, b) => far(b) - far(a))[0] === RING && best !== RING;
    const from = { x: bird.x, y: bird.y }, to = PERCH[best];
    bird.fly = { from, to, via: wantRing ? { x: PERCH[RING].x - 26, y: PERCH[RING].y - 34 } : null, u: 0, dur: wantRing ? 1.7 : 1.1, target: best };
    bird.mode = 'fly'; audio.wings(1);
    log.attempt('鸟起飞');
    if (wantRing) { cat.look = 1.6; log.state('鸟想落到环上，被猫吓开'); }
  }

  function update(dt, t) {
    // 灯：跟着手指走，限制在房间里
    L.tx = clamp(L.tx, 16, W - 16); L.ty = clamp(L.ty, 70, FLOOR - 24);
    const ox = L.x, oy = L.y;
    L.x = approach(L.x, L.tx, 10, dt); L.y = approach(L.y, L.ty, 10, dt);
    const speed = dist(ox, oy, L.x, L.y) / dt;
    if (L.lit > 0) L.lit = Math.min(1, L.lit + dt * 2);
    const pool = L.lit * smooth(330, 620, L.y);          // 地上光斑的亮度：灯越低越亮
    poolStill = speed < 30 && pool > .45 ? poolStill + dt : 0;

    // 猫
    cat.look = Math.max(0, cat.look - dt);
    if (cat.jump > 0) { cat.jump = Math.max(0, cat.jump - dt * 2.4); }
    if (pool < .3) cat.dim += dt; else cat.dim = 0;
    const near = Math.abs(L.x - cat.x) < 170;
    if (cat.mode === 'sleep') {
      if (poolStill > .5 && near) { cat.mode = 'chase'; audio.purr(false); log.state('猫醒了'); }
    } else {
      if (poolStill > .45) { cat.mode = 'chase'; cat.target = clamp(L.x, 20, W - 20); }
      if (cat.mode === 'chase' && cat.dim > 4.5) { cat.mode = 'home'; }
    }
    const goX = cat.mode === 'chase' ? cat.target : cat.mode === 'home' || cat.mode === 'settle' ? CAT_HOME : cat.x;
    if (cat.mode === 'chase' || cat.mode === 'home') {
      if (cat.stool && Math.abs(goX - CAT_HOME) > 10) { cat.stool = false; cat.jump = 1; }   // 跳下凳子
      const dx = goX - cat.x;
      if (Math.abs(dx) > 2) { cat.face = Math.sign(dx); cat.x += Math.sign(dx) * Math.min(Math.abs(dx), 150 * dt); }
      else if (cat.mode === 'chase' && !cat.pounced) { cat.pounced = true; cat.jump = .7; audio.step(.4); if (Math.abs(cat.x - CAT_HOME) > 120) log.state('猫被光斑引开'); }
      if (Math.abs(dx) > 2) cat.pounced = false;
      if (cat.mode === 'home' && Math.abs(cat.x - CAT_HOME) < 3) { cat.stool = true; cat.jump = 1; cat.mode = 'settle'; cat.sit = 0; }
    }
    if (cat.mode === 'settle') {
      cat.sit += dt;
      if (cat.sit > .8 && cat.sit - dt <= .8) { swing(2.6); audio.ruffle(); }     // 回到凳子上，顺手拍一下拉环
      if (cat.sit > 2.4) { cat.mode = 'sleep'; audio.purr(true); setTimeout(() => audio.purr(false), 2500); }
    }
    cat.y = cat.stool ? STOOL.top : FLOOR;
    // 猫在凳子上醒着的时候，偶尔拍一下拉环
    if (cat.stool && cat.mode !== 'sleep') { batT -= dt; if (batT < 0) { batT = 3 + Math.random() * 2; swing(2.2); } }

    // 鸟
    bird.cool = Math.max(0, bird.cool - dt);
    bird.head = approach(bird.head, bird.lookRing ? 1 : 0, 4, dt);
    if (bird.mode === 'fly') {
      const f = bird.fly; f.u += dt / f.dur;
      const u = Math.min(1, f.u), e = u * u * (3 - 2 * u);
      let x, y;
      if (f.via) {           // 先扑向拉环，被猫吓开，再转去别处
        const k = Math.min(1, e * 2), k2 = Math.max(0, e * 2 - 1);
        x = k2 ? lerp(f.via.x, f.to.x, k2) : lerp(f.from.x, f.via.x, k);
        y = k2 ? lerp(f.via.y, f.to.y, k2) - Math.sin(k2 * Math.PI) * 50 : lerp(f.from.y, f.via.y, k) - Math.sin(k * Math.PI) * 30;
      } else { x = lerp(f.from.x, f.to.x, e); y = lerp(f.from.y, f.to.y, e) - Math.sin(e * Math.PI) * 60; }
      bird.x = x; bird.y = y;
      if (f.u >= 1) {
        bird.p = f.target; bird.mode = 'sit'; bird.cool = .7; audio.ruffle();
        const P = PERCH[bird.p];
        if (P.rod) { rodDip = 1; swing(1.6); }
        log.state('鸟落在' + 'ABCDE'[bird.p]);
        if (P.ring) { pull = .01; log.state('窗帘被拉开'); audio.silk(); }
      }
    } else if (L.lit && bird.cool === 0 && dist(L.x, L.y, bird.x, bird.y) < 90 && !(PERCH[bird.p].ring && pull > 0)) {
      chooseFlight();
    }
    rodDip = approach(rodDip, 0, 3, dt);
    ringV += (-ringA * 40 - ringV * 2.2) * dt; ringA += ringV * dt;
    if (pull > 0) { pull = Math.min(1, pull + dt * 1.2); curtain = Math.min(1, curtain + dt * .75); }
    if (pull >= 1 && bird.mode === 'sit' && PERCH[bird.p].ring && bird.cool === 0 && phase === 'room') {
      // 鸟拉开窗帘后飞回横杆
      bird.fly = { from: { x: bird.x, y: bird.y }, to: PERCH[0], via: null, u: 0, dur: 1.3, target: 0 }; bird.mode = 'fly'; audio.wings(.7);
      phase = 'globe';
    }
    curtain = Math.max(curtain, Math.min(.06, Math.abs(ringA) * .03));       // 拍环时窗帘也跟着动一点

    // 雪景球：灯的热融化球上的霜；霜化开后，球里的小太阳跟着你的灯
    if (phase === 'globe' && curtain > .9) {
      const d = dist(L.x, L.y, GLOBE.x, GLOBE.y);
      if (d < 95) { const f0 = frost; frost = Math.max(0, frost - dt * .5 * (1.2 - d / 95)); if (f0 > .5 && frost <= .5) log.state('球上的霜化开'); }
      if (frost < .45) {
        globeT += dt;
        const a = Math.atan2(L.y - GLOBE.y, L.x - GLOBE.x);
        if (lastAng !== null) { let da = a - lastAng; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; sunSweep += Math.abs(da); }
        lastAng = a;
        if (!finished && (sunSweep > 1.8 || globeT > 25)) {
          finished = true; log.state(sunSweep > 1.8 ? '发现球里的太阳跟着灯' : '（没绕球就结束了）');
          setTimeout(done, 2200);
        }
      }
    }
    glint = Math.max(0, glint - dt * .4);
  }

  function hint(n) {
    if (phase === 'room') {
      glint = 1; swing(1.5 + n);
      if (n >= 2) { bird.lookRing = true; audio.ruffle(); setTimeout(() => (bird.lookRing = false), 2500); }
      if (n >= 3 && cat.mode === 'sleep') { cat.look = 2; }
    } else glint = 1;
  }

  function drawCat(g, t) {
    const lift = Math.sin(cat.jump * Math.PI) * 26;
    const x = cat.x, y = cat.y - lift, f = cat.face;
    const asleep = cat.mode === 'sleep';
    g.fillStyle = '#2b2f38';
    g.beginPath(); g.ellipse(x, y - 13, asleep ? 22 : 18, asleep ? 11 : 13, 0, 0, Math.PI * 2); g.fill();
    const hx = x + f * (asleep ? 14 : 16), hy = y - (asleep ? 16 : 30) - (cat.look > 0 ? 6 : 0);
    g.beginPath(); g.arc(hx, hy, 9, 0, Math.PI * 2); g.fill();
    poly(g, [[hx - 8, hy - 4], [hx - 6, hy - 15], [hx - 1, hy - 7]], '#2b2f38');
    poly(g, [[hx + 8, hy - 4], [hx + 6, hy - 15], [hx + 1, hy - 7]], '#2b2f38');
    g.strokeStyle = '#2b2f38'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - f * 16, y - 8); g.quadraticCurveTo(x - f * 30, y - 18 - Math.sin(t * 2) * 6, x - f * 26, y - 30); g.stroke();
    if (!asleep) {
      const eye = .4 + .6 * smooth(260, 60, dist(L.x, L.y, hx, hy)) * L.lit;
      circle(g, hx - 3.5, hy - 1, 1.8, `rgba(200,230,120,${eye})`); circle(g, hx + 3.5, hy - 1, 1.8, `rgba(200,230,120,${eye})`);
    } else { g.strokeStyle = '#5a6070'; g.lineWidth = 1; g.beginPath(); g.moveTo(hx - 5, hy); g.lineTo(hx - 2, hy); g.moveTo(hx + 2, hy); g.lineTo(hx + 5, hy); g.stroke(); }
  }
  function drawBird(g) {
    const { x, y } = bird; const asleep = bird.mode === 'sleep';
    const fly = bird.mode === 'fly';
    g.fillStyle = '#8a7a66';
    g.beginPath(); g.ellipse(x, y - 7, 8, 6.5, 0, 0, Math.PI * 2); g.fill();
    const hx = x + (bird.head > .5 ? 4 : -3), hy = y - 13 + (asleep ? 3 : 0);
    g.beginPath(); g.arc(hx, hy, 4.2, 0, Math.PI * 2); g.fill();
    poly(g, [[hx + (bird.head > .5 ? 4 : -4), hy], [hx + (bird.head > .5 ? 8 : -8), hy + 1], [hx + (bird.head > .5 ? 4 : -4), hy + 2]], '#d0a050');
    if (fly) { g.strokeStyle = '#8a7a66'; g.lineWidth = 3; const w = Math.sin(performance.now() / 40) * 9; g.beginPath(); g.moveTo(x - 2, y - 8); g.lineTo(x - 12, y - 8 - w); g.moveTo(x + 2, y - 8); g.lineTo(x + 12, y - 8 - w); g.stroke(); }
    if (asleep) { g.fillStyle = 'rgba(200,210,230,.5)'; g.font = '9px serif'; g.fillText('z', x + 6, y - 20); }
  }

  function draw(g, t) {
    // 墙、地板
    g.fillStyle = '#1b2230'; g.fillRect(0, 0, W, FLOOR);
    g.fillStyle = '#141a22'; g.fillRect(0, FLOOR, W, H - FLOOR);
    // 窗外：夜、月亮
    g.fillStyle = '#0c1626'; g.fillRect(95, 150, 200, 250);
    circle(g, 250, 200, 16, '#dfe6f0');
    g.fillStyle = '#1d2b3e'; g.beginPath(); g.moveTo(95, 330); g.quadraticCurveTo(180, 290, 295, 320); g.lineTo(295, 400); g.lineTo(95, 400); g.fill();
    g.strokeStyle = '#3a4456'; g.lineWidth = 4; g.strokeRect(95, 150, 200, 250); g.beginPath(); g.moveTo(195, 150); g.lineTo(195, 400); g.moveTo(95, 275); g.lineTo(295, 275); g.stroke();
    // 窗台、雪景球
    g.fillStyle = '#4a3d30'; g.fillRect(80, 400, 230, 12);
    g.fillStyle = '#5b4a38'; g.fillRect(GLOBE.x - 20, 392, 40, 9);
    g.save(); g.beginPath(); g.arc(GLOBE.x, GLOBE.y, GLOBE.r, 0, Math.PI * 2); g.clip();
    const a = Math.atan2(L.y - GLOBE.y, L.x - GLOBE.x), up = L.y < GLOBE.y + 6;
    g.fillStyle = up ? '#3a5a7a' : '#0e1830'; g.fillRect(GLOBE.x - 30, GLOBE.y - 30, 60, 60);
    if (up && L.lit) { const sx = GLOBE.x + Math.cos(a) * 20, sy = GLOBE.y + Math.sin(a) * 20; glow(g, sx, sy, 12, 'rgba(255,220,140,A)', .8); circle(g, sx, sy, 3.5, '#ffe7b0'); }
    g.fillStyle = '#e8eef5'; g.beginPath(); g.ellipse(GLOBE.x, GLOBE.y + 22, 30, 12, 0, 0, Math.PI * 2); g.fill();
    poly(g, [[GLOBE.x - 6, GLOBE.y + 12], [GLOBE.x - 1, GLOBE.y - 6], [GLOBE.x + 4, GLOBE.y + 12]], '#22402e');
    g.fillStyle = `rgba(215,225,238,${.15 + .8 * frost})`; g.fillRect(GLOBE.x - 30, GLOBE.y - 30, 60, 60);
    g.restore();
    circle(g, GLOBE.x, GLOBE.y, GLOBE.r, null, `rgba(220,235,255,${.35 + glint * .5})`, 1.5);
    // 横杆、窗帘、拉绳
    const dip = rodDip * 3;
    g.strokeStyle = '#c9a45a'; g.lineWidth = 3; g.beginPath(); g.moveTo(70, 138); g.quadraticCurveTo(195, 138 + dip, 322, 138); g.stroke();
    const cw = 214 * (1 - curtain * .82);
    g.fillStyle = '#5e2630'; g.fillRect(88, 140, cw, 260);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; for (let i = 1; i < 8; i++) { const x = 88 + cw * i / 8; g.beginPath(); g.moveTo(x, 142); g.lineTo(x + Math.sin(t + i) * 2, 398); g.stroke(); }
    if (curtain < .5) { glow(g, 195, 398, 50, 'rgba(255,215,150,A)', .25 * (1 - curtain)); }     // 帘下漏出的光
    const rx = 318 + Math.sin(ringA) * 18, ry = PERCH[RING].y + pull * 34;
    g.strokeStyle = '#b8a27a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(318, 140); g.lineTo(rx, ry - 6); g.stroke();
    circle(g, rx, ry, 6.5, null, glint > 0 ? `rgba(255,230,160,${.6 + glint * .4})` : '#c9a45a', 2);
    PERCH[RING].x = rx; PERCH[RING].y = 566 + pull * 34;
    // 画框、壁灯托、凳子
    g.strokeStyle = '#8a7444'; g.lineWidth = 3; g.strokeRect(32, 468, 62, 58); g.fillStyle = '#26303f'; g.fillRect(34, 470, 58, 54);
    g.fillStyle = '#6d5a3e'; g.fillRect(326, 298, 26, 5); g.fillRect(336, 298, 4, 22);
    g.fillStyle = '#4a3d30'; g.fillRect(STOOL.x, STOOL.top, STOOL.w, 8); g.fillRect(STOOL.x + 4, STOOL.top + 8, 5, FLOOR - STOOL.top - 8); g.fillRect(STOOL.x + STOOL.w - 9, STOOL.top + 8, 5, FLOOR - STOOL.top - 8);
    // 地上的光斑
    const pool = L.lit * smooth(330, 620, L.y);
    if (pool > .05) { g.save(); g.translate(L.x, FLOOR + 6); g.scale(1, .22); glow(g, 0, 0, 70 - pool * 25, 'rgba(255,210,140,A)', .55 * pool); g.restore(); }
    drawCat(g, t); drawBird(g);
    // 黑暗：只有灯附近亮；窗帘拉开后月光进来一点
    const amb = .72 - curtain * .2;
    const gr = g.createRadialGradient(L.x, L.y, 10, L.x, L.y, 300 * (L.lit || .3));
    gr.addColorStop(0, 'rgba(4,6,10,0)'); gr.addColorStop(.55, `rgba(4,6,10,${amb * .5})`); gr.addColorStop(1, `rgba(4,6,10,${amb})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    drawLantern(g, L.x, L.y, t, L.lit);
    if (!L.lit) { glow(g, L.x, L.y, 30 + Math.sin(t * 3) * 6, 'rgba(255,210,150,A)', .25); }
  }

  // 灯泡提示：由浅到深
  function tips() {
    if (phase === 'globe') return ['窗帘开了。用灯笼照一照窗台上的雪景球，看看会发生什么。', '把灯笼绕着雪景球慢慢移动半圈，球上的霜会被融掉。'];
    if (!L.lit) return ['点一下灯笼。'];
    return [
      '你只能移动灯光。鸟怕灯，会飞去离灯最远、又不靠近猫的地方。',
      '鸟想落到右下角的拉环上拉开窗帘，可猫守在旁边。先把灯放低、停住不动，地上的光斑会把猫引过去。',
      '把猫引到左边，趁它还没回凳子（几秒内），把灯移到鸟旁边惊它，它就会落到拉环上。',
    ];
  }

  return { update, draw, down, move, up, hint, tips, get operable() { return !finished; } };
}
