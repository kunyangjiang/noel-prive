// 垂直切片入口：?slice（可加 &seg=1..4 直接进某段；&playtest 显示试玩记录）
// 一段连续的体验：灯笼特写 → 拉出房间 → 推向窗台上的雪景球 → 第 3 关 → （落雪换景）→ 第 4 关三段 → 镜头穿过玻璃，飞向冰湖上的树。
import * as THREE from 'three';
import { X, Y, dx, dy, clamp, approach, C } from './geom.js';
import { buildRoom, buildLantern, buildGlobeShell, buildGlobeInterior, makeFir, FLOOR_Y, SILL_Y } from './world.js';
import { createLogic3 } from './logic3.js';
import { createLogic4 } from './logic4.js';
import { buildDio3 } from './dio3.js';
import { buildDio4 } from './dio4.js';
import { createSfx } from './sfx.js';
import { createLog, showSummary } from '../greybox/log.js';
import { snowMaterial } from './mat.js';

const SEGS = [
  { name: '3 它们的天空', kind: 3 },
  { name: '4-1 倾斜·倒雪', kind: 4, stage: 0 },
  { name: '4-2 倾斜·黏雪', kind: 4, stage: 1 },
  { name: '4-3 倾斜·雪球', kind: 4, stage: 2 },
];
const HINT_AT = [30, 55, 85];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export function startSlice() {
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  document.getElementById('stage') && (document.getElementById('stage').style.display = 'none');
  document.body.style.cssText += ';margin:0;background:#06080c;overflow:hidden;touch-action:none';
  injectCss();

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false;
  const cv = renderer.domElement; cv.className = 'sl-cv'; document.body.appendChild(cv);
  const camera = new THREE.PerspectiveCamera(32, 1, .05, 60);

  const room = buildRoom();
  const lantern = buildLantern(); room.scene.add(lantern.group);
  const shell = buildGlobeShell(); room.scene.add(shell.base);
  const interior = buildGlobeInterior();
  const glassScene = new THREE.Scene(); glassScene.add(shell.glass);
  const sfx = createSfx();
  const log = createLog(); window.__sl = { log };

  // 终章的远景：冰湖上的大树（第 5 关的入口），平时不在场景里
  const finale = (() => {
    const g = new THREE.Group();
    const lake = new THREE.Mesh(new THREE.CircleGeometry(.92, 64), new THREE.MeshStandardMaterial({ color: 0xa9c8dc, roughness: .15, metalness: .05 })); lake.rotation.x = -Math.PI / 2; lake.position.y = FLOOR_Y + .002; lake.receiveShadow = true; g.add(lake);
    const shore = new THREE.Mesh(new THREE.RingGeometry(.6, .93, 64), snowMaterial()); shore.rotation.x = -Math.PI / 2; shore.position.y = FLOOR_Y + .006; g.add(shore);
    const TZ = -.34, TH = .6, TR = .22;
    const tree = makeFir(TH, TR, 77); tree.group.position.set(0, FLOOR_Y, TZ); g.add(tree.group);
    const dots = [];
    for (let i = 0; i < 26; i++) { const a = i * 2.39, h = .1 + (i / 26) * TH * .8, r = TR * (1 - h / (TH * 1.05)) + .02; const m = new THREE.Mesh(new THREE.SphereGeometry(.007, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .25 })); m.position.set(Math.cos(a) * r, FLOOR_Y + h, TZ + Math.sin(a) * r); g.add(m); dots.push(m); }
    return { group: g, dots };
  })();

  // ---------- 状态 ----------
  let segI = clamp((+q.get('seg') || 1) - 1, 0, SEGS.length - 1);
  let lg = null, dio = null, mode = 'start', modeT = 0, hintN = 0;
  let shakeTilt = 0, shakeT = 0, shakeVel = 0, everRocked = false, everTilted = false;
  let lampPos = { x: 195, y: 212 };
  const tiltNow = () => lg && lg.W ? lg.W.tilt : shakeTilt;

  function startSeg(i) {
    segI = i;
    if (dio) { interior.inner.remove(dio.group); dio.dispose(); }
    const seg = SEGS[i];
    log.begin(i + 1, seg.name);
    const fx = { freezeDone: () => sfx.freezeDone(), hop: () => sfx.hop(), refill: () => { sfx.refill(); interior.stirFlakes(2.2); }, wet: w => w && sfx.wetHiss(), splash: () => sfx.splash(), treeFall: () => sfx.treeFall(), bump: () => sfx.bump() };
    // 第 3 关是木雕彩漆的世界；摇一摇落雪之后，第 4 关换成羊毛毡与针织
    const style = seg.kind === 4 ? 'felt' : 'wood';
    interior.setStyle(style);
    if (seg.kind === 3) { lg = createLogic3({ log, fx }); dio = buildDio3(); }
    else { lg = createLogic4({ log, fx }); lg.setStage(seg.stage); dio = buildDio4(lg.S, { style }); }
    lg.L.x = lg.L.tx = lampPos.x; lg.L.y = lg.L.ty = lampPos.y;
    interior.inner.add(dio.group);
    hintN = 0; tipState.key = ''; ballFocus = 0; segDots();
  }

  // ---------- 镜头 ----------
  const cam = { pos: new THREE.Vector3(0, 1.6, 1), look: new THREE.Vector3(0, 1.5, 0), dPos: new THREE.Vector3(), dLook: new THREE.Vector3(), rate: 3, frozenAt: null };
  let blockedT = 0, ballFocus = 0;
  function gameShot(out) {
    const a = camera.aspect, v = THREE.MathUtils.degToRad(camera.fov);
    const t2 = Math.tan(v / 2);
    // 竖屏：让雪径（±0.95）几乎占满宽度，球的两侧可以稍微出画；横屏：上方留出灯笼的天空
    let dist = Math.max(1.6 / t2, 1.12 / (t2 * a));
    const deerX = lg ? X(lg.deer.x) : 0;
    const why = lg && lg.deer.why;
    const focus = why && blockedT > 1.5 ? .2 : 0;
    const sky = lg && (lg.S.sky || (lg.W && lg.W.sky));
    if (sky && sky.d > 250) dist *= 1.04;
    dist *= 1 - focus * .4;
    let lx = deerX * .1 + (focus ? (deerX + .25 - deerX * .1) * focus : 0), ly = .12 - focus * .2;
    // 毛线球（雪球）滚起来时，镜头推近跟着它，看得清越缠越大的线
    if (ballFocus > .001 && lg && lg.S.ball) {
      const bx = X(lg.S.ball.x);
      lx += (bx * .85 - lx) * ballFocus; ly += (-.18 - ly) * ballFocus; dist *= 1 - .45 * ballFocus;
    }
    const yaw = deerX * .06 - tiltNow() * .05, pitch = .1 + ballFocus * .08;
    out.look.set(lx, ly, 0);
    out.pos.set(out.look.x + Math.sin(yaw) * Math.cos(pitch) * dist, out.look.y + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    return out;
  }
  const shotTmp = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  function introShot(t, out) {
    const L0 = new THREE.Vector3(X(lampPos.x), Y(lampPos.y), 0);
    const k1 = { pos: L0.clone().add(new THREE.Vector3(.08, .02, .6)), look: L0.clone() };
    const k2 = { pos: new THREE.Vector3(2.2, 1.6, 8.5), look: new THREE.Vector3(.1, .2, -1.2) };
    const k3 = gameShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() });
    if (t < 2.4) { out.pos.copy(k1.pos).add(new THREE.Vector3(Math.sin(t) * .02, 0, -t * .03)); out.look.copy(k1.look); }
    else if (t < 5) { const u = ease((t - 2.4) / 2.6); out.pos.lerpVectors(k1.pos, k2.pos, u); out.look.lerpVectors(k1.look, k2.look, u); }
    else { const u = ease((t - 5) / 2.4); const arc = new THREE.Vector3(-1.5 * Math.sin(u * Math.PI), .4 * Math.sin(u * Math.PI), 0); out.pos.lerpVectors(k2.pos, k3.pos, u).add(arc); out.look.lerpVectors(k2.look, k3.look, u); }
    return out;
  }

  // ---------- 输入 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
  let gesture = null;
  function toPlane(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
  }
  function pickProp(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const targets = [interior.props, dio ? dio.deer.root : null].filter(Boolean);
    const hits = ray.intersectObjects(targets, true);
    for (const h of hits) {
      let o = h.object;
      while (o) {
        if (dio && o === dio.deer.root) return { kind: 'deer' };
        const fi = interior.firs.findIndex(f => f.group === o); if (fi >= 0) return { kind: 'fir', f: interior.firs[fi] };
        if (o === interior.cabin.group) return { kind: 'cabin' };
        o = o.parent;
      }
    }
    return null;
  }
  cv.addEventListener('pointerdown', e => {
    sfx.unlock();
    if (mode === 'start') { mode = 'intro'; modeT = 0; document.querySelector('.sl-start').classList.add('gone'); setTimeout(() => sfx.ignite(), 350); return; }
    if (mode === 'intro') { if (modeT > .8) { mode = 'play'; modeT = 0; } return; }
    if (mode !== 'play' && mode !== 'end') return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* 指针已经不在了 */ }
    const p = toPlane(e); if (!p) return;
    if (mode === 'end') { interior.stirFlakes(.8); return; }
    if (p.y < -.92 && Math.abs(p.x) < 1.3) { gesture = { kind: 'tilt', x0: p.x, t0: tiltNow(), sx: e.clientX, sy: e.clientY }; return; }
    cam.frozenAt = true; // 只有拖灯时镜头不动；按住底座时镜头可以去跟雪球
    const prop = pickProp(e);
    gesture = { kind: 'lamp', sx: e.clientX, sy: e.clientY, prop, moved: false };
    if (!prop) setLamp(p);
  });
  cv.addEventListener('pointermove', e => {
    if (!gesture) return;
    const p = toPlane(e); if (!p) return;
    if (gesture.kind === 'tilt') {
      // 用屏幕距离算倾斜：镜头在动（跟着雪球）时，手感也不变
      const v = gesture.t0 + (e.clientX - gesture.sx) / Math.min(innerWidth, innerHeight) * 2.8;
      if (lg.W) { lg.hold(v); if (Math.abs(v) > .1 && !everTilted) { everTilted = true; log.state('第一次倾斜球'); } }
      else { shakeT = clamp(v, -.32, .32); if (Math.abs(v) > .08 && !everRocked) { everRocked = true; log.state('摇了摇雪景球（玩具）'); } }
      return;
    }
    if (Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) > 8) gesture.moved = true;
    if (gesture.moved || !gesture.prop) setLamp(p);
  });
  const end = e => {
    if (!gesture) return;
    if (gesture.kind === 'tilt') { if (lg.W) lg.release(); else shakeT = 0; }
    else if (gesture.prop && !gesture.moved) tapProp(gesture.prop);
    gesture = null; cam.frozenAt = null; sfx.unlock();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  function setLamp(p) { if (!lg) return; lg.L.tx = dx(p.x); lg.L.ty = dy(p.y) - 40; }

  // 非任务互动
  function tapProp(p) {
    if (p.kind === 'fir') { if (p.f.capT > .7) { p.f.capT = 0; p.f.shake = 1; sfx.flump(); interior.stirFlakes(.25); log.state('点树，积雪落下（玩具）'); } }
    if (p.kind === 'cabin') { interior.cabin.smoke.forEach((s, i) => { s.userData.t = -i * .25; }); interior.cabin.flicker = 1.2; sfx.smoke(); log.state('点小屋，冒烟（玩具）'); }
    if (p.kind === 'deer') { dio.lookAtCam(); sfx.hop(); log.state('点鹿，它看你（玩具）'); }
  }

  // ---------- 界面 ----------
  const ui = document.createElement('div'); ui.className = 'sl-ui';
  ui.innerHTML = `
    <div class="sl-start"><div class="sl-lamp"></div><div class="sl-hint">轻触，点亮灯笼</div></div>
    <button class="sl-reset" aria-label="重来这一段"></button>
    <div class="sl-dots"></div>
    <button class="sl-bulb" aria-label="提示"></button>
    ${PLAYTEST ? '<button class="sl-pt" aria-label="试玩记录">≡</button>' : ''}
    <div class="sl-tip"></div>
    <div class="sl-hand"></div>
    <div class="sl-end"><div>垂直切片到这里结束</div><small>下一段：穹顶之下（还未制作）</small><button class="sl-again">从头再玩</button>${PLAYTEST ? '<button class="sl-sum">查看试玩记录</button>' : ''}</div>`;
  document.body.appendChild(ui);
  const $ = s => ui.querySelector(s);
  $('.sl-reset').onclick = () => { if (mode === 'play') { log.retry(); const keep = lampPos; startSeg(segI); } };
  const tipState = { key: '', n: 0, hold: 0 };
  $('.sl-bulb').onclick = () => {
    if (!lg) return;
    const list = lg.tips(); if (list[0] !== tipState.key) { tipState.key = list[0]; tipState.n = 0; }
    if (tipState.hold > 0 && tipState.n >= list.length) { tipState.hold = 0; return; }
    tipState.n = Math.min(list.length, tipState.n + 1); tipState.hold = 11;
    $('.sl-tip').textContent = list[tipState.n - 1]; log.bulb(tipState.n, list[tipState.n - 1]);
  };
  if (PLAYTEST) $('.sl-pt').onclick = () => showSummary(log);
  $('.sl-again').onclick = () => { $('.sl-end').classList.remove('on'); interior.inner.remove(finale.group); mode = 'play'; lampPos = { x: 195, y: 212 }; startSeg(0); };
  if (PLAYTEST && $('.sl-sum')) $('.sl-sum').onclick = () => showSummary(log);
  function segDots() {
    $('.sl-dots').innerHTML = SEGS.map((s, i) => `<i class="${i === segI ? 'on' : i < segI ? 'past' : ''}" data-i="${i}"></i>`).join('');
    $('.sl-dots').querySelectorAll('i').forEach(el => el.onclick = () => { if (mode === 'play' || mode === 'end') { $('.sl-end').classList.remove('on'); interior.inner.remove(finale.group); mode = 'play'; log.save(); startSeg(+el.dataset.i); } });
  }

  // ---------- 换景（摇一摇，小世界换一副样子） ----------
  let trans = null;
  function beginTransition(next) { trans = { t: 0, next, swapped: false }; mode = 'trans'; log.finish(); log.save(); sfx.swell(); }
  function beginOutro() { trans = { t: 0, next: -1, swapped: false }; mode = 'outro'; log.finish(); log.save(); sfx.swell(); }

  // ---------- 主循环 ----------
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); interior.fmat.uniforms.uPix.value = renderer.getPixelRatio() * innerHeight / 800; }
  addEventListener('resize', resize); resize();
  startSeg(segI);
  gameShot(cam); cam.pos.copy(cam.pos); introShot(0, cam);

  let last = performance.now(), stepT = 0;
  const sunDir = new THREE.Vector3(), cWarm = new THREE.Color(1, .84, .62), cCold = new THREE.Color(.58, .7, 1), tmpC = new THREE.Color();
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; const t = ms / 1000;
    modeT += dt;

    // 镜头可见范围 → 灯笼能去的地方（设计坐标）
    const bounds = lampBounds();
    const operable = mode === 'play';
    log.tick(dt, { down: !!gesture, operable });
    if (lg) lg.update(mode === 'play' || mode === 'end' ? dt : dt * .5, bounds);
    lampPos = { x: lg.L.x, y: lg.L.y };

    // 摇一摇（第 3 关是纯玩具；第 4 关由规则接管）
    if (!lg.W) { const s0 = shakeTilt; shakeVel += ((shakeT - shakeTilt) * 60 - shakeVel * 7) * dt; shakeTilt += shakeVel * dt; }
    const tilt = tiltNow(), tiltVel = lg.W ? (lg.W.tiltVel || 0) : shakeVel;
    interior.inner.rotation.z = -tilt; shell.base.rotation.z = -tilt;
    const flurryE = interior.updateFlakes(dt, t, -tiltVel * .5);

    // 段落推进
    if (mode === 'play') {
      if ((lg.S.done && !lg.W) || (lg.W && lg.W.stageDone)) { if (segI < SEGS.length - 1) beginTransition(segI + 1); else beginOutro(); }
      if (log.sinceState > HINT_AT[hintN] && hintN < HINT_AT.length) { hintN++; log.hint(hintN); dio.hint(hintN, lg.W ? lg : lg.deer.why); }
      if (log.sinceState < 1) hintN = 0;
      blockedT = lg.deer.why ? blockedT + dt : 0;
      const B = lg.W && lg.S.ball, rolling = B && B.sink <= 0 && Math.abs(B.v) > 14;
      ballFocus = approach(ballFocus, rolling ? 1 : 0, rolling ? 2.2 : .7, dt);
    }
    if (trans) {
      trans.t += dt;
      if (trans.t > .3 && trans.t < .4) interior.stirFlakes(3);
      if (!trans.swapped && trans.t > 1.7) {
        trans.swapped = true;
        if (trans.next >= 0) startSeg(trans.next);
        else { interior.inner.remove(dio.group); dio.dispose(); dio = null; interior.inner.add(finale.group); }
      }
      if (trans.next >= 0 && trans.t > 3.3) { trans = null; mode = 'play'; }
      if (trans && trans.next < 0 && trans.t > 7.5) { trans = null; mode = 'end'; $('.sl-end').classList.add('on'); }
    }

    // ---- 镜头 ----
    if (mode === 'start' || mode === 'intro') { introShot(mode === 'start' ? 0 : modeT, shotTmp); cam.pos.copy(shotTmp.pos); cam.look.copy(shotTmp.look); if (mode === 'intro' && modeT > 7.4) { mode = 'play'; modeT = 0; } }
    else {
      if (!cam.frozenAt) gameShot(shotTmp);
      if (trans && trans.next >= 0) { const u = Math.sin(Math.min(1, trans.t / 3.3) * Math.PI); const yaw = u * .85; const L = shotTmp.look, d = shotTmp.pos.clone().sub(L); d.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); d.multiplyScalar(1 - u * .25); shotTmp.pos.copy(L).add(d); }
      if (mode === 'outro' || mode === 'end') {
        const tt = trans ? trans.t : 9;
        const u = ease((tt - 2.2) / 4.2);
        const inside = new THREE.Vector3(.12, -.12, .8), lookIn = new THREE.Vector3(0, -.14, -.34);
        gameShot(shotTmp); shotTmp.pos.lerp(inside, u); shotTmp.look.lerp(lookIn, u);
      }
      if (!cam.frozenAt || mode !== 'play') { cam.pos.x = approach(cam.pos.x, shotTmp.pos.x, 2.2, dt); cam.pos.y = approach(cam.pos.y, shotTmp.pos.y, 2.2, dt); cam.pos.z = approach(cam.pos.z, shotTmp.pos.z, 2.2, dt); cam.look.x = approach(cam.look.x, shotTmp.look.x, 2.6, dt); cam.look.y = approach(cam.look.y, shotTmp.look.y, 2.6, dt); cam.look.z = approach(cam.look.z, shotTmp.look.z, 2.6, dt); }
    }
    camera.position.copy(cam.pos); camera.lookAt(cam.look);

    // ---- 灯笼与日月 ----
    const L = lg.L;
    lantern.group.position.set(X(L.x), Y(L.y), 0);
    const T = lg.W ? lg.W.T : lg.S.T, sky = (lg.W ? lg.W.sky : lg.S.sky) || { dir: [0, -1], up: true, d: 258 };
    const lit = mode !== 'start';
    lantern.flame.material.uniforms.uTime.value = t; lantern.flame.material.uniforms.uLit.value = lit ? 1 : 0;
    lantern.light.intensity = lit ? 2.4 + Math.sin(t * 13) * .12 + Math.sin(t * 7.3) * .1 : 0; lantern.halo.material.uniforms.uA.value = lit ? .28 : 0;
    sunDir.set(sky.dir[0], -sky.dir[1], 0).normalize();
    interior.sun.position.copy(sunDir).multiplyScalar(3); interior.sun.target.position.set(0, 0, 0);
    const up = sky.up && lit, warm = T;
    const dayAmt = up ? clamp((T + 1) / 2, .05, 1) : .03;
    interior.sun.intensity = up ? (T > 0 ? 1.5 + T * 1.6 : .7 + .2 * (1 + T)) : 0;
    interior.sun.color.copy(cCold).lerp(cWarm, clamp((T + 1) / 2, 0, 1));
    interior.sky.color.setRGB(.12 + .65 * dayAmt, .15 + .66 * dayAmt, .26 + .64 * dayAmt); interior.sky.intensity = .28 + .5 * dayAmt;
    interior.ambient.intensity = .14 + .12 * dayAmt;
    const bd = interior.backdrop.material.uniforms;
    bd.uSun.value.set(sky.dir[0], -sky.dir[1]); bd.uDay.value = dayAmt; bd.uWarm.value = T; bd.uUp.value = up ? 1 : 0; bd.uTime.value = t;
    const gu = shell.glass.material.uniforms; gu.uT.value = T; gu.uTime.value = t; gu.uLamp.value.copy(lantern.group.position); gu.uLampWarm.value = 1;
    const night = 1 - dayAmt;
    interior.cabin.flicker = Math.max(0, interior.cabin.flicker - dt);
    const cabinOn = clamp((night - .35) * 2, 0, 1) * (1 - (interior.cabin.flicker > 0 ? .6 * Math.abs(Math.sin(t * 30)) : 0));
    interior.cabin.winM.emissiveIntensity = cabinOn * 1.8; interior.cabin.lamp.intensity = cabinOn * .5;
    interior.cabin.smoke.forEach(s => { const u = s.userData.t; if (u < 0) { s.userData.t += dt; s.material.opacity = 0; return; } if (u > 2.4) { s.material.opacity = 0; return; } s.userData.t += dt; s.position.set(.05 + Math.sin(u * 2) * .01 + u * .02, .27 + u * .09, -.03); s.scale.setScalar(1 + u * 1.4); s.material.opacity = .5 * (1 - u / 2.4); });
    interior.firs.forEach(f => { f.capT = Math.min(1, f.capT + dt / 8); f.shake = Math.max(0, f.shake - dt * 2); f.caps.forEach(c => c.scale.setScalar((c.userData.base || 1) * (.25 + .75 * ease(f.capT)))); f.group.rotation.z = Math.sin(t * 30) * f.shake * .05; });
    if (finale.group.parent) finale.dots.forEach((d, i) => d.material.opacity = .2 + .15 * Math.sin(t * 2 + i));
    // 球里的东西
    const sunAmt = up && T > -.3 ? 1 : 0;
    if (dio) dio.update(lg, dt, t, sunAmt);
    shell.knobGlow.material.opacity = ((!everRocked && segI === 0 && modeT > 20) || (!everTilted && segI === 1)) && mode === 'play' ? .12 + .1 * Math.sin(t * 3.5) : 0;
    $('.sl-hand').classList.toggle('on', mode === 'play' && segI === 1 && !everTilted && modeT > 8);
    if (mode === 'play' && segI === 1 && !everTilted && $('.sl-hand').classList.contains('on')) placeHand();

    // ---- 声音 ----
    const d = sky.d;
    sfx.beds({ wind: (up ? clamp(-T, 0, 1) * .8 : .6) * (lit ? 1 : 0), flow: lg.W ? lg.W.flow : 0, flurry: flurryE / 2, flame: lit ? clamp((265 - d) / 80, .15, 1) : 0 });
    if (lg.S && lg.S.melting && Math.random() < dt * 3) sfx.drip();
    if (lg.S && lg.S.freezing && Math.random() < dt * 4) sfx.crackle(2);
    if (lg.deer.moving) { stepT += dt; if (stepT > .32) { stepT = 0; sfx.step(.25); } }

    // ---- 提示卡 ----
    tipState.hold = Math.max(0, tipState.hold - dt);
    $('.sl-tip').classList.toggle('on', tipState.hold > 0);
    $('.sl-bulb').classList.toggle('glow', hintN >= 1);
    ui.classList.toggle('playing', mode === 'play');

    // ---- 画 ----
    room.outside.material.uniforms.uTime.value = t;
    renderer.clear();
    renderer.render(room.scene, camera);
    renderer.render(interior.scene, camera);
    renderer.render(glassScene, camera);
  }
  requestAnimationFrame(frame);

  function lampBounds() {
    const v = THREE.MathUtils.degToRad(camera.fov), dist = camera.position.distanceTo(cam.look);
    const hh = Math.tan(v / 2) * dist * .9, hw = hh * camera.aspect;
    const cx = cam.look.x, cy = cam.look.y;
    return { x0: dx(cx - hw), x1: dx(cx + hw), y0: dy(cy + hh * .95), y1: dy(Math.max(SILL_Y + .25, cy - hh)) };
  }
  function placeHand() {
    const p = new THREE.Vector3(0, -1.0, .76).applyMatrix4(shell.base.matrixWorld).project(camera);
    const el = $('.sl-hand'); el.style.left = ((p.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - p.y) / 2 * innerHeight) + 'px';
  }
  window.__sl.dbg = { get lg() { return lg; }, get dio() { return dio; }, renderer, get mode() { return mode; }, get seg() { return segI; }, cam, camera, lampBounds };
}

function injectCss() {
  if (document.getElementById('sl-css')) return;
  const s = document.createElement('style'); s.id = 'sl-css';
  s.textContent = `
  .sl-cv{position:fixed;inset:0;width:100vw;height:100vh;display:block;touch-action:none}
  .sl-ui{position:fixed;inset:0;pointer-events:none;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#ece6da}
  .sl-ui button{pointer-events:auto;background:none;border:0;padding:0;cursor:pointer}
  .sl-reset,.sl-bulb,.sl-pt{position:absolute;top:calc(14px + env(safe-area-inset-top));width:40px;height:40px;opacity:0;transition:opacity .6s}
  .sl-ui.playing .sl-reset,.sl-ui.playing .sl-bulb,.sl-ui.playing .sl-pt{opacity:.55}
  .sl-reset{left:12px}.sl-reset::before{content:"";position:absolute;inset:11px;border:1.6px solid #9aa3b0;border-radius:50%;border-top-color:transparent}
  .sl-bulb{right:12px}.sl-bulb::before{content:"";position:absolute;left:13px;top:8px;width:13px;height:16px;border:1.6px solid #9aa3b0;border-radius:50% 50% 40% 40%}
  .sl-bulb::after{content:"";position:absolute;left:16px;top:27px;width:8px;height:2px;background:#9aa3b0}
  .sl-bulb.glow{opacity:.95!important;filter:drop-shadow(0 0 6px #ffd98a)}.sl-bulb.glow::before{border-color:#ffd98a}.sl-bulb.glow::after{background:#ffd98a}
  .sl-pt{right:56px;color:#9aa3b0;font-size:20px}
  .sl-dots{position:absolute;top:calc(28px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;gap:10px;pointer-events:auto;opacity:0;transition:opacity .6s}
  .sl-ui.playing .sl-dots{opacity:.6}
  .sl-dots i{width:6px;height:6px;border-radius:50%;background:#4a5260;display:block;padding:4px;background-clip:content-box}.sl-dots i.past{background-color:#9a8452}.sl-dots i.on{background-color:#d8b56a}
  .sl-tip{position:absolute;left:16px;right:16px;top:calc(64px + env(safe-area-inset-top));padding:12px 14px;background:rgba(14,18,26,.88);border:1px solid rgba(255,217,138,.45);border-radius:10px;font-size:15px;line-height:1.55;opacity:0;transform:translateY(-6px);transition:all .3s}
  .sl-tip.on{opacity:1;transform:none}
  .sl-start{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#06080c;pointer-events:none;transition:opacity 1.6s}
  .sl-start.gone{opacity:0}
  .sl-lamp{width:16px;height:22px;border:1.5px solid #c9a45a;border-radius:3px;opacity:.7;animation:slb 2.4s ease-in-out infinite}
  .sl-hint{font-size:13px;letter-spacing:.2em;color:#8f8a80;opacity:.8}
  @keyframes slb{50%{opacity:.25}}
  .sl-hand{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(242,236,226,.28);border:1.5px solid rgba(242,236,226,.75);opacity:0;transition:opacity .4s}
  .sl-hand.on{opacity:1;animation:slh 2.6s ease-in-out infinite}
  @keyframes slh{0%{transform:translateX(-30px)}50%{transform:translateX(60px)}100%{transform:translateX(-30px)}}
  .sl-end{position:absolute;left:0;right:0;bottom:calc(36px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:8px;opacity:0;transition:opacity 2s;pointer-events:none}
  .sl-end.on{opacity:1}.sl-end.on button{pointer-events:auto}
  .sl-end div{font-size:17px}.sl-end small{color:#9aa3b0;font-size:12px}
  .sl-end button{margin-top:6px;padding:9px 22px;border:1px solid rgba(255,217,138,.55)!important;border-radius:20px;color:#ece6da;font-size:14px}
  `;
  document.head.appendChild(s);
}
