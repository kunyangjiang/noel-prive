// 第 5 关 · 穹顶之下（彩色玻璃）。入口：?glass（&playtest 显示试玩记录；&freeze 只用于截图核对）
// 镜头：从第 4 关穿过球的玻璃进来，先仰头看见彩色玻璃的穹顶，再低头落到冰湖和大树；
// 游玩时轻轻跟着太阳；树点亮、顶星亮起时，整座穹顶一起亮，镜头升到星前。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { X, Y, dx, dy, clamp, approach } from './geom.js';
import { createLogic5, ICE, TRUNK, STAR_Y } from './logic5.js';
import { buildDio5 } from './dio5.js';
import { createSfx } from './sfx.js';
import { createLog, showSummary } from '../greybox/log.js';
import { injectCss } from './main.js';

const HINT_AT = [30, 55, 85];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export function startGlass(opts = {}) {
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  const ARRIVE = !!opts.arrive;
  document.getElementById('stage') && (document.getElementById('stage').style.display = 'none');
  document.body.style.cssText += ';margin:0;background:#05060a;overflow:hidden;touch-action:none';
  injectCss();

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  const cv = renderer.domElement; cv.className = 'sl-cv'; document.body.appendChild(cv);
  const camera = new THREE.PerspectiveCamera(34, 1, .03, 60);
  const sfx = opts.sfx || createSfx();
  const log = opts.log || createLog(); window.__gl5 = { log };

  let mode = ARRIVE ? 'intro' : 'start', modeT = 0, hintN = 0, endT = -1, allT = 0;
  const fx = {
    melt: () => sfx.drip(), rise: x => sfx.pluck(Math.floor(x / 60) % 7, .22), release: () => sfx.silk(),
    lightNode: n => sfx.pluck((n.tier + 2) % 7, .4), fallBack: () => sfx.crackle(1),
    rootWarm: () => sfx.swell(), flame: () => sfx.ignite(), star: () => { sfx.wick(1.3); sfx.swell(); },
    done: () => { endT = 0; log.finish(); log.save(); },
  };
  const lg = createLogic5({ log, fx });
  const dio = buildDio5(lg);
  // 透光：亮的玻璃把光晕开（泛光只在半分辨率上算，手机也撑得住）
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(dio.scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .28, .3, .95);
  composer.addPass(bloom); composer.addPass(new OutputPass());
  log.begin(501, '5 穹顶之下');

  // ---------- 镜头 ----------
  const U = 1 / 165;
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const fit = (hw, hh) => { const t2 = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); return Math.max(hh / t2, hw / (t2 * camera.aspect)); };
  function frameAt(out, cx, cy, hw, hh, yaw, pitch, z = 0) {
    const d = fit(hw, hh);
    out.look.set(cx, cy, z);
    out.pos.set(cx + Math.sin(yaw) * Math.cos(pitch) * d, cy + Math.sin(pitch) * d, z + Math.cos(yaw) * Math.cos(pitch) * d);
    return out;
  }
  function gameShot(out) {
    const c = Math.cos(lg.S.ang);
    // 正面看冰湖和整棵树；镜头稍高一点，看得见冰面；太阳在哪边，镜头就往那边偏一点点
    return frameAt(out, X(195) + c * .38, Y(500), 222 * U, 262 * U, c * .1, .16, -.05);
  }
  function arriveShot(t, out) {
    gameShot(out);
    const g = { pos: out.pos.clone(), look: out.look.clone() };
    // 先站在冰面上仰头：头顶是彩色玻璃的穹顶
    out.pos.set(X(150), Y(ICE) + .28, 1.05); out.look.set(X(205), Y(ICE) + 2.0, -1.2);
    const u = ease((t - 1.2) / 3.6);
    out.pos.lerp(g.pos, u); out.look.lerp(g.look, u);
    return out;
  }
  function endShot(out) {
    gameShot(out);
    // 升到顶星前，整座亮起来的穹顶在它身后
    const u = ease(endT / 3.2), g = { pos: out.pos.clone(), look: out.look.clone() };
    frameAt(out, X(TRUNK), Y(STAR_Y + 90), 150 * U, 190 * U, 0, -.05, 0);
    out.pos.lerpVectors(g.pos, out.pos.clone(), u); out.look.lerpVectors(g.look, out.look.clone(), u);
    return out;
  }

  // ---------- 输入 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
  let gesture = null;
  function toPlane(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? { x: dx(hit.x), y: dy(hit.y) } : null;
  }
  cv.addEventListener('pointerdown', e => {
    sfx.unlock();
    if (mode === 'start') { mode = 'intro'; modeT = 0; $('.sl-start').classList.add('gone'); return; }
    if (mode === 'intro') { if (modeT > 2) { mode = 'play'; modeT = 0; } return; }
    if (mode !== 'play') return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* 指针已经不在了 */ }
    const p = toPlane(e); if (!p) return;
    gesture = true; lg.down(p.x, p.y);
  });
  cv.addEventListener('pointermove', e => { if (!gesture) return; const p = toPlane(e); if (p) lg.move(p.x, p.y); });
  const end = () => { if (gesture) lg.up(); gesture = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  // ---------- 界面 ----------
  const ui = document.createElement('div'); ui.className = 'sl-ui';
  ui.innerHTML = `
    <div class="sl-start"><div class="sl-lamp"></div><div class="sl-hint">轻触，进到球里</div></div>
    <div class="sl-dots"><i class="on"></i></div>
    <button class="sl-bulb" aria-label="提示"></button>
    ${PLAYTEST ? '<button class="sl-pt" aria-label="试玩记录">≡</button>' : ''}
    <div class="sl-tip"><span></span><button class="sl-tip-x" aria-label="关上提示">×</button></div>
    <div class="sl-end"><div>第 5 关到这里结束</div><small>下一段：光从球里透出来，照亮房间（还未制作）</small>${PLAYTEST ? '<button class="sl-sum">查看试玩记录</button>' : ''}</div>`;
  document.body.appendChild(ui);
  function $(s) { return ui.querySelector(s); }
  if (ARRIVE) $('.sl-start').style.display = 'none';
  else $('.sl-start').style.background = 'radial-gradient(ellipse at 50% 55%, rgba(5,6,10,.2), rgba(5,6,10,.85))';
  const tipState = { key: '', n: 0, hold: 0 };
  $('.sl-tip-x').addEventListener('click', () => { tipState.hold = 0; });   // 业主：提示要能手动关
  $('.sl-bulb').onclick = () => {
    const list = lg.tips(); if (list[0] !== tipState.key) { tipState.key = list[0]; tipState.n = 0; }
    if (tipState.hold > 0 && tipState.n >= list.length) { tipState.hold = 0; return; }
    tipState.n = Math.min(list.length, tipState.n + 1); tipState.hold = 12;
    $('.sl-tip span').textContent = list[tipState.n - 1]; log.bulb(tipState.n, list[tipState.n - 1]);
  };
  if (PLAYTEST) { $('.sl-pt').onclick = () => showSummary(log); $('.sl-sum').onclick = () => showSummary(log); }

  // ---------- 主循环 ----------
  function resize() {
    renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    dio.sparks.u.uScale.value = innerHeight * renderer.getPixelRatio() * camera.projectionMatrix.elements[5] / 2;
  }
  addEventListener('resize', resize); resize();
  (ARRIVE ? arriveShot(0, shot) : arriveShot(0, shot)); cam.pos.copy(shot.pos); cam.look.copy(shot.look);
  const flash = opts.flash || null;

  let last = performance.now(), virtualMs = q.has('freeze') ? performance.now() : null;
  function loop(ms) { requestAnimationFrame(loop); if (virtualMs === null) frame(ms); }
  function frame(ms) {
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; const t = ms / 1000;
    modeT += dt;
    log.tick(dt, { down: !!gesture, operable: mode === 'play' });
    if (mode === 'intro' && modeT > 5.2) { mode = 'play'; modeT = 0; }
    lg.update(dt, { hold: mode !== 'play' && mode !== 'finale' });
    if (endT >= 0) { endT += dt; if (mode === 'play') mode = 'finale'; if (endT > 6 && mode === 'finale') { mode = 'end'; $('.sl-end').classList.add('on'); } }
    allT = endT >= 0 ? ease(endT / 2.5) : lg.S.phase === 'star' ? .3 : 0;

    if (mode === 'play') {
      if (log.sinceState > HINT_AT[hintN] && hintN < HINT_AT.length) { hintN++; log.hint(hintN); lg.hint(hintN); }
      if (log.sinceState < 1) hintN = 0;
    }
    // ---- 镜头 ----
    if (mode === 'start' || mode === 'intro') arriveShot(mode === 'start' ? 0 : modeT, shot);
    else if (endT >= 0) endShot(shot);
    else gameShot(shot);
    const r = mode === 'start' || mode === 'intro' ? 50 : 2.2;
    ['x', 'y', 'z'].forEach(k => { cam.pos[k] = approach(cam.pos[k], shot.pos[k], r, dt); cam.look[k] = approach(cam.look[k], shot.look[k], r === 50 ? 50 : 2.6, dt); });
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    if (flash) { flash.style.opacity = String(1 - ease(modeT / 1.2)); if (mode !== 'intro' || modeT > 1.3) flash.style.display = 'none'; }

    dio.update(dt, t, { all: allT, hint: 0 });

    tipState.hold = Math.max(0, tipState.hold - dt);
    $('.sl-tip').classList.toggle('on', tipState.hold > 0);
    $('.sl-bulb').classList.toggle('glow', hintN >= 1);
    ui.classList.toggle('playing', mode === 'play');
    composer.render(dt);
  }
  requestAnimationFrame(loop);
  const advance = sec => { if (virtualMs === null) virtualMs = last; const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { virtualMs += 1000 / 60; frame(virtualMs); } };
  const realtime = () => { virtualMs = null; last = performance.now(); };
  window.__gl5.dbg = { lg, dio, renderer, bloom, camera, advance, realtime, get mode() { return mode; } };
}
