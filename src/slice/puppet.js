// 第 2 关 · 皮影戏台。入口：?puppet（可加 &stage=1..3 直接进某段；&playtest 显示试玩记录）
// 镜头：从暗处的戏台远景推近 → 幕布占满画面；换段时灯暗下来，道具沉到台下、新的道具升上来（皮影戏的换景）；
// 最后一段完成，影子鹿跳进雪景球，镜头跟着推进球里。
import * as THREE from 'three';
import { onTap } from '../icons.js';
import { tipBox } from './tipui.js';
import { save as saveProgress } from '../progress.js';
import { attachExtras } from '../extras.js';
import { showIntro } from './intro.js';
import { leaveEmber, toScreen } from './ember.js';
import { X, Y, dx, dy, clamp, approach } from './geom.js';
import { createLogic2, SHELF } from './logic2.js';
import { buildDio2 } from './dio2.js';
import { createSfx } from './sfx.js';
import { createLog, showSummary } from '../greybox/log.js';
import { injectCss, startSlice } from './main.js';

const NAMES = ['2-1 长影', '2-2 桥下', '2-3 转盘'];
const HINT_AT = [30, 55, 85];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export function startPuppet(opts = {}) {
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  const ARRIVE = !!opts.arrive;            // 从第 1 关接过来：不显示开场，镜头从幕上那团灯光里退出来
  document.getElementById('stage') && (document.getElementById('stage').style.display = 'none');
  document.body.style.cssText += ';margin:0;background:#06080c;overflow:hidden;touch-action:none';
  injectCss();

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const cv = renderer.domElement; cv.className = 'sl-cv'; document.body.appendChild(cv);
  const camera = new THREE.PerspectiveCamera(32, 1, .05, 60);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07060a);
  const sfx = opts.sfx || createSfx();
  const log = opts.log || createLog(); window.__pp = { log };

  const fx = {
    flee: () => sfx.step(.3), scatter: () => sfx.smoke(), hop: () => sfx.hop(),
    turnStart: () => sfx.wetHiss(), turn: () => { sfx.crackle(3); sfx.bump(); },
    stageDone: si => beginCut(si),
  };
  const lg = createLogic2({ log, fx });
  const dio = buildDio2(); scene.add(dio.group);
  const ext = attachExtras('L2', { THREE, group: dio.group, screen: dio.screenCenter });

  let mode = 'start', modeT = 0, hintN = 0, cut = null, lit = 0, dim = 1, tb = null, playT = 0, said = false;
  const startStage = clamp(opts.stage ?? ((+q.get('stage') || 1) - 1), 0, 2);
  function enterStage(i, keepLamp) {
    lg.setStage(i, keepLamp); saveProgress('L2', i);
    log.begin(i + 1, NAMES[i]);
    hintN = 0; playT = 0; tb && tb.reset(); segDots();
  }

  // ---------- 镜头 ----------
  const cam = { pos: new THREE.Vector3(0, .7, 12), look: new THREE.Vector3(0, .7, 0) };
  const SC = dio.screenCenter;
  function gameShot(out) {
    const a = camera.aspect, t2 = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const hh = SC.h / 2 + .32, hw = SC.w / 2 + .12;
    let dist = Math.max(hh / t2, hw / (t2 * a));
    const deerX = X(lg.deer.x), lampX = X(lg.L.x);
    // 镜头轻轻地跟着鹿和灯：横向一点点平移、一点点转
    const lx = SC.x + (deerX * .5 + lampX * .5) * .06, ly = SC.y - .05;
    const yaw = (deerX - SC.x) * .025 + (lampX - SC.x) * .012, pitch = .03;
    out.look.set(lx, ly, 0);
    out.pos.set(lx + Math.sin(yaw) * dist, ly + Math.sin(pitch) * dist, Math.cos(yaw) * dist);
    return out;
  }
  const shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  function introShot(t, out) {
    gameShot(out);
    const far = { pos: new THREE.Vector3(2.6, -.2, out.pos.z * 2.1), look: new THREE.Vector3(SC.x, SC.y - .5, 0) };
    const u = ease((t - .6) / 4.2);
    out.pos.lerpVectors(far.pos, out.pos.clone(), u); out.look.lerpVectors(far.look, out.look.clone(), u);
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
    sfx.unlock(); sfx.music(true, undefined, 2);   // 关卡背景音乐（已经在放就接着放；第几层乐器）
    if (mode === 'start') { mode = 'intro'; modeT = 0; document.querySelector('.sl-start').classList.add('gone'); setTimeout(() => sfx.ignite(), 300); showIntro('puppet', { delay: 1 }); return; }
    if (mode === 'intro') { if (modeT > 1) { mode = 'play'; modeT = 0; } return; }
    if (mode !== 'play') return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* 指针已经不在了 */ }
    const p = toPlane(e); if (!p) return;
    // 点鹿：它回头看你一眼（玩具）
    if (Math.abs(p.x - lg.deer.x) < 18 && p.y > SHELF - 50 && p.y < SHELF + 6) { gesture = { tapDeer: true, sx: e.clientX, sy: e.clientY }; return; }
    gesture = { sx: e.clientX, sy: e.clientY };
    setLamp(p);
  });
  cv.addEventListener('pointermove', e => {
    if (!gesture) return;
    if (gesture.tapDeer) { if (Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) > 8) gesture.tapDeer = false; else return; }
    const p = toPlane(e); if (p) setLamp(p);
  });
  const end = () => {
    if (gesture && gesture.tapDeer && !lg.deer.hop && lg.deer.fade >= 1) { lg.deer.look = 1.2; lg.deer.face *= -1; setTimeout(() => { lg.deer.face = 1; }, 700); sfx.hop(); log.state('点鹿，它回头看（玩具）'); }
    gesture = null;
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  // 手指在灯的下面一点：灯不被手指挡住
  function setLamp(p) { lg.L.tx = p.x; lg.L.ty = p.y - 40; }

  // ---------- 界面 ----------
  const ui = document.createElement('div'); ui.className = 'sl-ui';
  ui.innerHTML = `
    <div class="sl-start"><div class="sl-lamp"></div><div class="sl-hint">轻触，点亮油灯</div></div>
    <button class="sl-reset" aria-label="重来这一段"></button>
    <div class="sl-dots"></div>
    <button class="sl-bulb" aria-label="提示"></button>
    ${PLAYTEST ? '<button class="sl-pt" aria-label="试玩记录">≡</button>' : ''}
    <div class="sl-tip"><span></span><button class="sl-tip-x" aria-label="关上提示">×</button></div>
    <div class="sl-end"><div>第 2 关到这里结束</div><small>下一段：影子落进光里（转场还未接上）</small><button class="sl-again">从头再玩</button>${PLAYTEST ? '<button class="sl-sum">查看试玩记录</button>' : ''}</div>`;
  document.body.appendChild(ui);
  const $ = s => ui.querySelector(s);
  tb = tipBox(ui, { tips: () => lg.tips(), log, skip: { can: () => mode === 'play' && lg.skip.can(), go: () => lg.skip.go() } });
  onTap($('.sl-reset'), () => { if (mode === 'play') { log.retry(); lg.setStage(lg.S.si, true); tb.restart(); } });
  if (PLAYTEST) $('.sl-pt').onclick = () => showSummary(log);
  $('.sl-again').onclick = () => { if (mode !== 'end') return; $('.sl-end').classList.remove('on'); mode = 'play'; modeT = 0; dim = 1; enterStage(0, false); };
  if (PLAYTEST && $('.sl-sum')) $('.sl-sum').onclick = () => showSummary(log);
  function segDots() {
    $('.sl-dots').innerHTML = NAMES.map((s, i) => `<i class="${i === lg.S.si ? 'on' : i < lg.S.si ? 'past' : ''}" data-i="${i}"></i>`).join('');
    $('.sl-dots').querySelectorAll('i').forEach(el => el.onclick = () => { if (mode === 'play' || mode === 'end') { $('.sl-end').classList.remove('on'); mode = 'play'; dim = 1; log.save(); enterStage(+el.dataset.i, false); } });
  }

  // ---------- 换段：灯暗下来，道具沉到台下，新的升上来 ----------
  function beginCut(si) {
    log.finish(); log.save(); sfx.swell();
    cut = { t: 0, si, last: si >= 2, swapped: false, bumps: 0 };
    mode = 'cut';
    if (cut.last) {
      // 油灯里分出一小团火（影偏深琥珀），先一步落进鹿要跳进去的雪景球：球从里面亮起来的时候它还在里头
      const tv = new THREE.Vector3(), [gx, gy] = lg.S.def.globe;
      ember = leaveEmber({ kind: 'shadow', fly: 1.1, from: () => toScreen(tv.set(X(lg.L.x), Y(lg.L.y), 0), camera, tv), to: () => toScreen(tv.set(X(gx), Y(gy - 22), 0), camera, tv) });
    }
  }
  function updateCut(dt) {
    const c = cut; c.t += dt; const t = c.t;
    if (!c.last) {
      dim = t < .9 ? 1 : t < 1.5 ? 1 - .82 * ease((t - .9) / .6) : t < 2.5 ? .18 : .18 + .82 * ease((t - 2.5) / .7);
      dio.offset = t < 1.1 ? 0 : t < 1.8 ? 320 * ease((t - 1.1) / .7) ** 1.5 : t < 2.6 ? 320 * (1 - ease((t - 1.8) / .8)) : 0;
      if (t > 1.1 && c.bumps === 0) { c.bumps = 1; sfx.bump(); }
      if (!c.swapped && t > 1.8) { c.swapped = true; enterStage(c.si + 1, true); const d = lg.S.def; lg.L.tx = d.lamp[0]; lg.L.ty = d.lamp[1]; }
      if (t > 2.55 && c.bumps === 1) { c.bumps = 2; sfx.bump(); }
      if (t > 3.3) { cut = null; mode = 'play'; modeT = 0; dim = 1; dio.offset = 0; }
    } else {
      // 终章：鹿跳进雪景球
      const D = lg.deer, [gx, gy] = lg.S.def.globe;
      if (c.x0 == null) { c.x0 = D.x; }
      const u = ease((t - .5) / 1.2);
      D.x = c.x0 + (gx - c.x0) * u; D.hy = (gy - 22 - SHELF) * u - Math.sin(u * Math.PI) * 60;
      D.fade = 1 - ease((t - 1.3) / .5);
      lg.S.goalPulse = Math.min(1, t / 1.5);
      if (t > 1.6 && !c.flash) { c.flash = true; sfx.flump(); }
      // 球里的光铺满画面之后，交给第 3 关：一层同色的光盖住，戏台在光后面收走，球里的世界在光后面亮起来
      flashEl.style.opacity = String(ease((t - 3.4) / 1.0));
      if (t > 4.5) { cut = null; handOff(); }
    }
  }

  // ---------- 交给第 3 关（同一个页面里接着走，声音和试玩记录也接着用） ----------
  const flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:fixed;inset:0;background:#e4ecf6;opacity:0;pointer-events:none;z-index:5';
  document.body.appendChild(flashEl);
  let alive = true, ember = null;
  function handOff() {
    alive = false; mode = 'gone';
    removeEventListener('resize', resize);
    ui.remove(); cv.remove(); if (ember) ember.remove();
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.uniforms && o.material.uniforms.map && o.material.uniforms.map.value) o.material.uniforms.map.value.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    renderer.dispose(); renderer.forceContextLoss();   // 立刻交还 WebGL 画布（Safari 不会马上回收）
    log.save();
    startSlice({ arrive: true, sfx, log, flash: flashEl });
  }

  // ---------- 主循环 ----------
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  enterStage(startStage, false);
  introShot(0, shot); cam.pos.copy(shot.pos); cam.look.copy(shot.look);
  const flashIn = opts.flash || null;
  function arriveShot(t, out) {
    gameShot(out);
    // 一开始贴着幕，正对着幕后那团灯光（和第 1 关最后推进去的那块亮窗格接上）
    const L = new THREE.Vector3(X(lg.L.x), Y(lg.L.y), 0);
    const close = { pos: L.clone().add(new THREE.Vector3(0, 0, .55)), look: L };
    const u = ease((t - .5) / 3.4);
    out.pos.lerpVectors(close.pos, out.pos.clone(), u); out.look.lerpVectors(close.look, out.look.clone(), u);
    return out;
  }
  if (ARRIVE) {
    mode = 'intro'; modeT = 0; lit = 1; showIntro('puppet', { delay: 2 });
    ui.querySelector('.sl-start').style.display = 'none';
    arriveShot(0, shot); cam.pos.copy(shot.pos); cam.look.copy(shot.look);
  }

  let last = performance.now(), stepT = 0, virtualMs = q.has('freeze') ? performance.now() : null;   // &freeze：只用于截图检查
  function loop(ms) { if (!alive) return; requestAnimationFrame(loop); if (virtualMs === null) frame(ms); }
  function frame(ms) {
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; const t = ms / 1000;
    modeT += dt;
    log.tick(dt, { down: !!gesture, operable: mode === 'play' });
    lg.update(mode === 'play' ? dt : dt * .5, { hold: mode !== 'play' });
    if (cut) updateCut(dt);
    if (ember) ember.update(dt);

    if (mode === 'play') {
      if (log.sinceState > HINT_AT[hintN] && hintN < HINT_AT.length) { hintN++; log.hint(hintN); dio.hint(hintN, lg); }
      if (log.sinceState < 1) hintN = 0;
    }
    // 油灯：点亮时慢慢亮起来
    lit = approach(lit, mode === 'start' ? 0 : 1, 1.6, dt);

    // ---- 镜头 ----
    if (ARRIVE && mode === 'intro') {
      arriveShot(modeT, shot);
      if (flashIn) { flashIn.style.opacity = String(1 - ease(modeT / 1.1)); if (modeT > 1.2) { flashIn.remove(); } }
      if (modeT > 4) { mode = 'play'; modeT = 0; }
    } else if (mode === 'start' || mode === 'intro') { introShot(mode === 'start' ? 0 : modeT, shot); if (mode === 'intro' && modeT > 5) { mode = 'play'; modeT = 0; } }
    else gameShot(shot);
    if (cut && !cut.last) {
      // 换景时镜头往台口压低一点，像观众往前探身
      const u = Math.sin(clamp(cut.t / 3.3, 0, 1) * Math.PI);
      shot.pos.lerp(shot.look, u * .12); shot.pos.y -= u * .35; shot.look.y -= u * .25;
    }
    if (cut && cut.last || mode === 'end') {
      const [gx, gy] = lg.S.def.globe, G = new THREE.Vector3(X(gx), Y(gy - 22), 0);
      const u = ease(((cut ? cut.t : 6) - 1.2) / 3.4);
      shot.look.lerp(G, u); shot.pos.lerp(G.clone().add(new THREE.Vector3(.05, .02, 1.1)), u);
    }
    const r = mode === 'start' || mode === 'intro' ? 50 : 2.2;
    ['x', 'y', 'z'].forEach(k => { cam.pos[k] = approach(cam.pos[k], shot.pos[k], r, dt); cam.look[k] = approach(cam.look[k], shot.look[k], r === 50 ? 50 : 2.6, dt); });
    camera.position.copy(cam.pos); camera.lookAt(cam.look);

    const fin = cut && cut.last ? ease((cut.t - 1.6) / 1.8) : mode === 'end' ? 1 : 0;
    const jump = cut && cut.last ? ease((cut.t - .5) / 1.2) : mode === 'end' ? 1 : 0;
    dio.update(lg, dt, t, { dim, lit, finale: fin, jump });
    ext.update(dt, t, { dim });

    // ---- 声音 ----
    if (lg.deer.moving && mode === 'play') { stepT += dt; if (stepT > .3) { stepT = 0; sfx.step(.2); } }

    // ---- 提示卡 ----
    // 业主（朋友问"为啥鹿只能在影子里走"）：第一段开演 10 秒还没过，不等灯泡，直接说一句
    if (mode === 'play') playT += dt;
    // 业主（2026-12-08）：开场介绍已经说了"鹿只肯走在影子里"，不再在 10 秒时自动弹提示
    tb.update(dt, { show: mode === 'play' });
    ui.classList.toggle('playing', mode === 'play');

    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  const advance = sec => { if (virtualMs === null) virtualMs = last; const n = Math.round(sec * 60); for (let i = 0; i < n && alive; i++) { virtualMs += 1000 / 60; frame(virtualMs); } };
  const realtime = () => { virtualMs = null; last = performance.now(); };
  window.__pp.dbg = { lg, dio, renderer, camera, advance, realtime, get mode() { return mode; } };
}
