// 第 1 关 · 窗台（纸剧场）的规则：从 greybox/l1.js 移植，不含画面。
// 规则：你只能移动光，碰不到任何东西。
//   猫：醒着时伏低身子一路跟着地上移动的光斑（光斑在哪它就跟到哪），光斑停下来它就扑上去；光斑暗了，它就蜷在被灯烤暖的那块地板上睡（不回凳子，不限时）。
//   鸟：灯靠近就飞走，飞向“离灯最远、而且离猫不近”的栖点；最想去的拉环被猫守着时，先扑过去再被吓开。
//   窗帘：鸟落到拉绳末端的环上，环被拉下，窗帘拉开。
// 第二段：灯的热融掉雪景球上的霜；霜化开后，球里的小太阳亮起来跟着灯，随即进球里（不再要求绕球半圈）。
import { clamp, approach, lampRate } from './geom.js';

export const FLOOR = 780;
export const STOOL = { x: 305, w: 52, top: 700 };
export const CAT_HOME = 330;
export const PERCH = [
  { x: 100, y: 132, rod: true, name: '横杆左' },
  { x: 288, y: 132, rod: true, name: '横杆右' },
  { x: 63, y: 465, name: '画框顶' },
  { x: 338, y: 296, name: '壁灯托' },
  { x: 318, y: 566, ring: true, name: '拉环' },
];
export const RING = 4, AVOID = 230;
export const GLOBE = { x: 195, y: 372, r: 28 };
export const SILL = 400;
const RING_Y = 566;

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function createLogic1({ log, fx = {} }) {
  const F = name => (...a) => fx[name] && fx[name](...a);
  const L = { x: 195, y: 430, tx: 195, ty: 430, lit: 0 };
  const cat = { x: CAT_HOME, y: STOOL.top, stool: true, mode: 'sleep', face: -1, dim: 0, jump: 0, look: 0, pounced: false, target: CAT_HOME, run: 0, batT: 3, stalk: 0, swipe: 0, gait: 'sleep', gaitHold: 0, stepT: 0 };
  const bird = { p: 1, mode: 'sleep', fly: null, cool: 0, head: 0, lookRing: 0, x: PERCH[1].x, y: PERCH[1].y, flap: 0 };
  const S = { phase: 'room', ringA: 0, ringV: 0, pull: 0, curtain: 0, rodDip: 0, frost: 1, sunSweep: 0, lastAng: null, globeT: 0, poolStill: 0, pool: 0, finished: false, glint: 0, speed: 0 };
  const perch = PERCH.map(p => ({ ...p }));
  const REACT = .15, seen = { now: 0, q: [] };

  const swing = v => { S.ringV += v; };

  function light() { if (!L.lit) { L.lit = .01; F('ignite')(); log.state('点亮灯笼'); } }

  function chooseFlight() {
    const others = perch.map((p, i) => i).filter(i => i !== bird.p);
    const far = i => dist(perch[i].x, perch[i].y, L.x, L.y);
    const ok = others.filter(i => dist(perch[i].x, perch[i].y, cat.x, cat.y) > AVOID);
    const best = (ok.length ? ok : others).sort((a, b) => far(b) - far(a))[0];
    const wantRing = others.slice().sort((a, b) => far(b) - far(a))[0] === RING && best !== RING;
    const from = { x: bird.x, y: bird.y }, to = perch[best];
    bird.fly = { from, to, via: wantRing ? { x: perch[RING].x - 26, y: perch[RING].y - 34 } : null, u: 0, dur: wantRing ? 1.7 : 1.1, target: best, scared: false };
    bird.mode = 'fly'; F('wings')(1);
    log.attempt('鸟起飞');
    if (wantRing) { cat.look = 1.6; log.state('鸟想落到环上，被猫吓开'); }
  }

  function update(dt, { hold = false } = {}) {
    // 灯：跟着手指走，限制在台口里
    L.tx = clamp(L.tx, 16, 374); L.ty = clamp(L.ty, 70, FLOOR - 100);   // 灯最低停在猫头上方，不挡住猫
    const ox = L.x, oy = L.y;
    { const k = lampRate(L, 10); L.x = approach(L.x, L.tx, k, dt); L.y = approach(L.y, L.ty, k, dt); }
    S.speed = dt > 0 ? dist(ox, oy, L.x, L.y) / dt : 0;
    if (L.lit > 0) L.lit = Math.min(1, L.lit + dt * 2);
    S.pool = L.lit * smooth(330, 620, L.y);                 // 地上光斑的亮度：灯越低越亮
    S.glint = Math.max(0, S.glint - dt * .4);
    cat.look = Math.max(0, cat.look - dt);
    bird.lookRing = Math.max(0, bird.lookRing - dt);
    if (cat.jump > 0) cat.jump = Math.max(0, cat.jump - dt * 2.4);
    if (hold || dt === 0) return;
    S.poolStill = S.speed < 30 && S.pool > .45 ? S.poolStill + dt : 0;

    // ---- 猫 ----
    // 猫的反应慢半拍：它看到的是 0.15 秒前的光斑，再加上换姿势的 0.12 秒，合起来约 0.3 秒才动（位置、亮度、动没动）
    seen.q.push({ t: seen.now += dt, x: L.x, pool: S.pool, still: S.poolStill });
    while (seen.q.length > 1 && seen.q[1].t <= seen.now - REACT) seen.q.shift();
    const V = seen.q[0];
    if (V.pool < .3) cat.dim += dt; else cat.dim = 0;
    const near = Math.abs(V.x - cat.x) < 170;
    if (cat.mode === 'sleep') {
      if (V.still > .5 && near) { cat.mode = 'chase'; cat.target = clamp(V.x, 20, 370); cat.meowed = true; F('wake')(); log.state('猫醒了'); }
    } else {
      // 被鸟惊醒的猫是不出声坐起来的：灯照过来时它还没叫过，照样叫一声（业主：先碰鸟、马上再碰猫，猫叫没了）
      if (!cat.meowed && V.still > .5 && near && V.pool > .45) { cat.meowed = true; F('wake')(); }
      // 醒着、地上的光斑够亮：目标一直是光斑（不必等它停下）
    if (V.pool > .45) { cat.mode = 'chase'; cat.target = clamp(V.x, 20, 370); }
      // 光斑暗下去一会儿：猫在原地蜷起来睡（地板被灯烤暖了）。不回凳子，所以不用抢时间。
      if (cat.mode === 'chase' && cat.dim > 1.6 && Math.abs(cat.target - cat.x) < 3) {
        cat.mode = 'sleep'; cat.meowed = false; F('purr')(true); setTimeout(() => F('purr')(false), 2500);
        log.state(cat.stool ? '猫在凳子上睡回去' : '猫蜷在暖地板上睡着');
      }
    }
    cat.swipe = Math.max(0, cat.swipe - dt * 2.2);
    // 步态：先算"想要"的姿势，同一个想法持续 0.12 秒才真的换剪影，免得两种姿势来回闪
    let want = cat.mode === 'sleep' ? 'sleep' : 'sit';
    if (cat.mode === 'chase') {
      const moving = V.pool > .45 && V.still < .3;   // 光斑还在动：伏低一步步跟；停下：冲过去扑
      const goX = cat.target;
      if (cat.stool && Math.abs(goX - CAT_HOME) > 10) { cat.stool = false; cat.jump = 1; F('hop')(); }   // 跳下凳子
      if (!cat.stool) {
        const ddx = goX - cat.x;
        want = moving ? 'stalk' : Math.abs(ddx) > 2 ? 'run' : 'sit';
        if (Math.abs(ddx) > 2 && cat.gait !== 'sit') {
          let sp = 150;
          if (cat.gait === 'stalk') {       // 伏低：一步一蹭，迈腿时往前、落脚时几乎停住
            cat.stepT += dt * 2.6; const s1 = Math.sin(cat.stepT * Math.PI);
            sp = 120 * (.12 + s1 * s1);
          }
          cat.face = Math.sign(ddx); cat.x += Math.sign(ddx) * Math.min(Math.abs(ddx), sp * dt);
          if (Math.abs(ddx) > 14) cat.pounced = false;
        }
        else if (Math.abs(ddx) <= 2 && !cat.pounced && !moving) { cat.pounced = true; cat.jump = .7; F('pounce')(); if (Math.abs(cat.x - CAT_HOME) > 120) log.state('猫被光斑引开'); }
        // 跑回凳子底下：跳上去
        if (Math.abs(cat.x - CAT_HOME) < 3 && Math.abs(goX - CAT_HOME) < 10 && !cat.stool) { cat.stool = true; cat.jump = 1; }
      }
    }
    if (want === cat.gait || want === 'sleep') { cat.gait = want; cat.gaitHold = 0; }
    else if ((cat.gaitHold += dt) > .12) { if (want === 'stalk' && cat.gait !== 'stalk') cat.stepT = 0; cat.gait = want; cat.gaitHold = 0; }
    cat.run = cat.gait === 'run' ? 1 : 0; cat.stalk = cat.gait === 'stalk' ? 1 : 0;
    cat.y = cat.stool ? STOOL.top : FLOOR;
    // 猫在凳子上醒着，偶尔拍一下拉环（窗帘只动一点点）
    if (cat.stool && cat.mode !== 'sleep') { cat.batT -= dt; if (cat.batT < 0) { cat.batT = 3 + Math.random() * 2; swing(2.2); F('bat')(); } }

    // ---- 鸟 ----
    bird.cool = Math.max(0, bird.cool - dt);
    bird.head = approach(bird.head, bird.lookRing > 0 ? 1 : 0, 4, dt);
    if (bird.mode === 'fly') {
      const f = bird.fly; f.u += dt / f.dur; bird.flap += dt;
      const u = Math.min(1, f.u), e = u * u * (3 - 2 * u);
      if (f.via) {           // 先扑向拉环，被猫吓开，再转去别处
        const k = Math.min(1, e * 2), k2 = Math.max(0, e * 2 - 1);
        bird.x = k2 ? lerp(f.via.x, f.to.x, k2) : lerp(f.from.x, f.via.x, k);
        bird.y = k2 ? lerp(f.via.y, f.to.y, k2) - Math.sin(k2 * Math.PI) * 50 : lerp(f.from.y, f.via.y, k) - Math.sin(k * Math.PI) * 30;
        if (k2 > 0 && !f.scared) {
          f.scared = true; F('scared')();
          // 猫守着拉环：抬身朝鸟扑一爪，让人看见是谁把鸟吓开的
          if (cat.mode === 'sleep') { cat.mode = 'chase'; cat.target = cat.x; cat.dim = 0; cat.pounced = true; cat.meowed = true; F('wake')(); }   // 业主：被鸟惊醒也叫一声   // 睡着的也会被惊醒坐起来，地板暗着，过一会儿再睡回去
          cat.gait = 'sit'; cat.gaitHold = 0;
          cat.swipe = 1; cat.face = Math.sign(perch[RING].x - cat.x) || cat.face; F('bat')();
        }
      } else { bird.x = lerp(f.from.x, f.to.x, e); bird.y = lerp(f.from.y, f.to.y, e) - Math.sin(e * Math.PI) * 60; }
      bird.dir = Math.sign((f.via && e < .5 ? f.via.x : f.to.x) - f.from.x) || 1;
      if (f.u >= 1) {
        bird.p = f.target; bird.mode = 'sit'; bird.cool = .7; F('land')();
        const P = perch[bird.p];
        if (P.rod) { S.rodDip = 1; swing(1.6); }
        log.state('鸟落在' + P.name);
        if (P.ring && S.phase === 'room' && S.pull === 0) { S.pull = .01; log.state('窗帘被拉开'); F('curtain')(); }
      }
    } else if (L.lit && bird.cool === 0 && dist(L.x, L.y, bird.x, bird.y) < 90 && !(perch[bird.p].ring && S.pull > 0)) {
      chooseFlight();
    }
    if (bird.mode !== 'fly') { const P = perch[bird.p]; bird.x = P.x; bird.y = P.y; }
    S.rodDip = approach(S.rodDip, 0, 3, dt);
    S.ringV += (-S.ringA * 40 - S.ringV * 2.2) * dt; S.ringA += S.ringV * dt;
    if (S.pull > 0) { S.pull = Math.min(1, S.pull + dt * 1.2); S.curtain = Math.min(1, S.curtain + dt * .75); }
    if (S.pull >= 1 && bird.mode === 'sit' && perch[bird.p].ring && bird.cool === 0 && S.phase === 'room') {
      // 鸟拉开窗帘后飞回横杆
      bird.fly = { from: { x: bird.x, y: bird.y }, to: perch[0], via: null, u: 0, dur: 1.3, target: 0 }; bird.mode = 'fly'; F('wings')(.7);
      S.phase = 'globe';
    }
    const twitch = Math.min(.06, Math.abs(S.ringA) * .03);       // 拍环时窗帘也跟着动一点
    S.curtainShow = Math.max(S.curtain, twitch);
    perch[RING].x = 318 + Math.sin(S.ringA) * 18; perch[RING].y = RING_Y + S.pull * 34;

    // ---- 雪景球：灯的热融化霜；霜化开后，球里的小太阳跟着灯 ----
    if (S.phase === 'globe' && S.curtain > .9) {
      const d = dist(L.x, L.y, GLOBE.x, GLOBE.y);
      if (d < 95) { const f0 = S.frost; S.frost = Math.max(0, S.frost - dt * .5 * (1.2 - d / 95)); if (f0 > .5 && S.frost <= .5) { log.state('球上的霜化开'); F('frost')(); } }
      if (S.frost < .45) {
        S.globeT += dt;
        const a = Math.atan2(L.y - GLOBE.y, L.x - GLOBE.x);
        if (S.lastAng !== null) { let da = a - S.lastAng; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; S.sunSweep += Math.abs(da); }
        S.lastAng = a;
        // 霜一化开就进球里（试玩反馈：窗帘开了，大家就以为该进球了，再要绕球半圈太麻烦）。小太阳仍会跟着灯动一下
        if (!S.finished && S.globeT > 1.4) {
          S.finished = true; log.state('霜化开，进球里');
          F('done')();
        }
      }
    }
  }

  // 世界里的提示：由浅到深
  function hint(n) {
    if (S.phase === 'room') {
      S.glint = 1; swing(1.5 + n);
      if (n >= 2) { bird.lookRing = 2.5; F('land')(); }
      if (n >= 3) cat.look = 2;
    } else S.glint = 1;
  }

  function tips() {   // 业主 2026-12-07 定稿：短、只说怎么做
    if (S.phase === 'globe') return ['把灯笼拿到雪景球旁边', '靠近一点，停一停'];
    if (!L.lit) return ['点一下灯笼'];
    return ['鸟怕灯，猫追光斑', '灯放低，把猫引到左边', '灯拿高猫就睡了，再拿灯吓鸟，它会落到拉环上'];
  }
  // 跳过这一段（提示都看完还过不去）：鸟自己飞到拉环上拉开窗帘；雪景球那一步，霜自己化开——照常往下演
  const skip = {
    can: () => L.lit && ((S.phase === 'room' && S.pull === 0 && !(bird.fly && bird.fly.target === RING)) || (S.phase === 'globe' && !S.finished)),
    go() {
      if (S.phase === 'room') { bird.fly = { from: { x: bird.x, y: bird.y }, to: perch[RING], via: null, u: 0, dur: 1.6, target: RING }; bird.mode = 'fly'; bird.cool = 0; F('wings')(.7); }
      else if (S.frost >= .45) { S.frost = .44; log.state('球上的霜化开'); F('frost')(); }
    },
  };


  function reset() {
    Object.assign(L, { x: 195, y: 430, tx: 195, ty: 430 });
    Object.assign(cat, { x: CAT_HOME, y: STOOL.top, stool: true, mode: 'sleep', face: -1, dim: 0, jump: 0, look: 0, pounced: false, target: CAT_HOME, gait: 'sleep', gaitHold: 0, swipe: 0 });
    Object.assign(bird, { p: 1, mode: 'sleep', fly: null, cool: 0, x: PERCH[1].x, y: PERCH[1].y });
    if (S.phase === 'room') Object.assign(S, { ringA: 0, ringV: 0, pull: 0, curtain: 0 });
  }

  return { L, cat, bird, S, perch, light, update, hint, tips, reset, skip };
}
