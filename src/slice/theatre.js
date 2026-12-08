// 第 1 关 · 纸剧场。入口：?theatre（&playtest 显示试玩记录；&freeze 只用于截图核对）
// 镜头：开场是桌上的一座纸剧场远景，大幕拉开、灯笼亮起，镜头推进到台口；
// 窗帘拉开时镜头往窗口靠；雪景球那段框得更近；
// 结尾灯笼从窗口飞出去，到了墙后面，印着墙纸的纸被从背后照亮，镜头推进这片暖光，交给第 2 关的皮影幕。
import * as THREE from 'three';
import { onTap } from '../icons.js';
import { tipBox } from './tipui.js';
import { save as saveProgress } from '../progress.js';
import { X, Y, dx, dy, clamp, approach } from './geom.js';
import { createLogic1 } from './logic1.js';
import { buildDio1, Z } from './dio1.js';
import { createSfx } from './sfx.js';
import { createLog, showSummary } from '../greybox/log.js';
import { injectCss } from './main.js';
import { attachExtras } from '../extras.js';
import { showIntro } from './intro.js';
import { leaveEmber, toScreen } from './ember.js';

const NAMES = ['1-1 窗帘', '1-2 雪景球'];
const HINT_AT = [30, 55, 85];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const AMBER = '#e2bd88';          // 和第 2 关幕布贴近灯的颜色一样

// 布景：画布、相机、整座纸剧场（纸板都是现画的，台口那张最大）
function makeStage() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const camera = new THREE.PerspectiveCamera(32, 1, .05, 60);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07060a);
  const dio = buildDio1(); scene.add(dio.group);
  return { renderer, camera, scene, dio };
}
// 整条旅程从窗前开场时，页面还在加载（窗还没画出来）就先把第 1 关搭好：画纸板、编译着色器、传纹理、画一遍阴影。
// 手机上这些要一秒多，而且着色器编译会卡住整个页面（iOS 的"并行编译"其实也是卡着的）；
// 原来是在灯笼走向窗外、门要打开的那一刻做，画面会停一下。
let pre = null;
// 开场时这些都在加载小鹿跑的那 3 秒里做（业主：只用开头那几秒）。一样一样来、每样之间让页面画一帧，
// 不一口气做完——没缓存的手机上一口气要卡 3 秒多，小鹿那几秒里页面整个停住，3 秒也是从卡完才开始算。
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
export async function prepareTheatre() {
  if (pre) return;
  const t0 = performance.now();
  pre = makeStage();
  const { renderer, camera, scene } = pre;
  renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.position.set(0, 0, 8); camera.updateProjectionMatrix();
  scene.updateMatrixWorld(true);
  const mats = new Map(), seen = new Set();
  scene.traverse(o => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => {
    if (!mats.has(m)) mats.set(m, o);
    Object.values(m).forEach(v => { if (v && v.isTexture) seen.add(v); });
  }));
  let worst = 0;
  const step = async f => { await nextFrame(); const a = performance.now(); try { await f(); } catch (e) { console.warn('预备第 1 关', e); } worst = Math.max(worst, performance.now() - a); };
  for (const o of new Set(mats.values())) await step(() => renderer.compileAsync(o, camera, scene));
  for (const v of seen) await step(() => renderer.initTexture(v));
  await step(() => renderer.render(scene, camera));      // 阴影用的着色器和阴影图
  console.info('[预备] 第 1 关 ' + Math.round(performance.now() - t0) + ' ms，最长一下 ' + Math.round(worst) + ' ms');
}

export function startTheatre(opts = {}) {
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  saveProgress('L1');
  if (!opts.keepStage) document.getElementById('stage') && (document.getElementById('stage').style.display = 'none');   // 从窗穿过来时，窗自己收起
  document.body.style.cssText += ';margin:0;background:#06080c;overflow:hidden;touch-action:none';
  injectCss();

  const { renderer, camera, scene, dio } = pre || makeStage(); pre = null;
  const cv = renderer.domElement; cv.className = 'sl-cv'; document.body.appendChild(cv);
  const sfx = createSfx({ ctx: opts.ctx || null });   // 从窗前开场过来时沿用开场那个已经能出声的 AudioContext（iOS 上新建的要等手指抬起才解锁）
  const log = createLog(); window.__th = { log };

  const fx = {
    ignite: () => sfx.ignite(), wake: () => { sfx.purr(false); setTimeout(() => sfx.meow(), 250); },   // 业主：灯把猫叫醒，它叫一声（谢幕那只猫的叫声）
    hop: () => sfx.hop(), pounce: () => sfx.step(.4),
    purr: on => sfx.purr(on), bat: () => sfx.ruffle(), wings: v => sfx.wings(v), land: () => sfx.ruffle(), scared: () => sfx.wings(.5),
    curtain: () => { sfx.silk(); }, frost: () => sfx.crackle(5), done: () => beginFinale(),
  };
  const lg = createLogic1({ log, fx });
  const ext = attachExtras('L1', { THREE, group: dio.group, lamp: () => lg.L });

  let mode = 'start', modeT = 0, hintN = 0, fin = null, segI = 0;
  log.begin(101, NAMES[0]);

  // ---------- 镜头 ----------
  const SC = dio.stageCenter;
  const shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, tmpShot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const fit = (hw, hh) => { const t2 = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); return Math.max(hh / t2, hw / (t2 * camera.aspect)); };
  function frameAt(out, cx, cy, hw, hh, yaw = 0, pitch = .02, z = Z.wall + .4) {
    const d = fit(hw, hh);
    out.look.set(cx, cy, z);
    out.pos.set(cx + Math.sin(yaw) * d, cy + Math.sin(pitch) * d, out.look.z + Math.cos(yaw) * d);
    return out;
  }
  let globeBlend = 0;
  const aimCam = camera.clone(), aimLook = new THREE.Vector3(), aimShot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const peek = { on: false, t: 0, armed: true, dwell: 0, v: 0, quiet: 9 };
  function gameShot(out) {
    const lampX = X(lg.L.x), lampY = Y(lg.L.y);
    // 台口全景；镜头轻轻跟着灯，横向一点点转（层与层之间的视差让纸板的厚度出来）
    frameAt(out, SC.x + lampX * .04, Y(425) + (lampY - Y(425)) * .03, 217 / 165, 435 / 165, lampX * .035, .03, Z.arch - .05);
    if (globeBlend > 0) {
      // 窗帘拉开以后：框到窗和雪景球
      frameAt(tmpShot, X(195) + lampX * .05, Y(330) + (lampY - Y(330)) * .05, 1.45, 1.75, lampX * .05 - .02, .05);
      out.pos.lerp(tmpShot.pos, globeBlend); out.look.lerp(tmpShot.look, globeBlend);
    }
    return out;
  }
  function introShot(t, out) {
    gameShot(out);
    const g = { pos: out.pos.clone(), look: out.look.clone() };
    // 远景：桌上的纸剧场，从右下方斜看
    frameAt(out, SC.x, Y(470), 2.3, 3.6, .42, .1, Z.arch);
    const u = ease((t - 1.2) / 4.2);
    out.pos.lerp(g.pos, u); out.look.lerp(g.look, u);
    return out;
  }

  // ---------- 输入 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -Z.lamp), hit = new THREE.Vector3();
  let gesture = null;
  function toPlane(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, aimCam);   // 用不带推近的参考镜头换算：镜头推近时手指下的灯笼不会被带着跑
    return ray.ray.intersectPlane(plane, hit) ? { x: dx(hit.x), y: dy(hit.y) } : null;
  }
  cv.addEventListener('pointerdown', e => {
    sfx.unlock(); sfx.music(true, undefined, 1);   // 关卡背景音乐（已经在放就接着放；第几层乐器）
    if (mode === 'start') { mode = 'intro'; modeT = 0; $('.sl-start').classList.add('gone'); showIntro('theatre', { delay: 1 }); return; }
    if (mode === 'intro') { if (modeT > 2.6) { mode = 'play'; modeT = 0; } return; }
    if (mode !== 'play') return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* 指针已经不在了 */ }
    const p = toPlane(e); if (!p) return;
    gesture = { sx: e.clientX, sy: e.clientY };
    setLamp(p);
  });
  cv.addEventListener('pointermove', e => { if (!gesture) return; const p = toPlane(e); if (p) setLamp(p); });
  const end = () => { gesture = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  // 手指在灯的下面一点：灯不被手指挡住
  function setLamp(p) { lg.L.tx = p.x; lg.L.ty = p.y - 44; }

  // ---------- 界面 ----------
  const ui = document.createElement('div'); ui.className = 'sl-ui';
  ui.innerHTML = `
    <div class="sl-start"><div class="sl-lamp"></div><div class="sl-hint">轻触，开幕</div></div>
    <button class="sl-reset" aria-label="重来这一段"></button>
    <div class="sl-dots"></div>
    <button class="sl-bulb" aria-label="提示"></button>
    ${PLAYTEST ? '<button class="sl-pt" aria-label="试玩记录">≡</button>' : ''}
    <div class="sl-tip"><span></span><button class="sl-tip-x" aria-label="关上提示">×</button></div>`;
  document.body.appendChild(ui);
  function $(s) { return ui.querySelector(s); }
  $('.sl-start').style.background = 'radial-gradient(ellipse at 50% 55%, rgba(6,8,12,.15), rgba(6,8,12,.8))';   // 开场看得见合着的大幕
  const tb = tipBox(ui, { tips: () => lg.tips(), log, skip: { can: () => mode === 'play' && lg.skip.can(), go: () => lg.skip.go() } });
  onTap($('.sl-reset'), () => { if (mode === 'play') { log.retry(); lg.reset(); tb.restart(); } });
  if (PLAYTEST) $('.sl-pt').onclick = () => showSummary(log);
  // 从开场的窗穿过来：不再等「轻触，开幕」，那片暖光收进台口，大幕直接拉开
  if (opts.arrive) {
    mode = 'intro'; modeT = 0; $('.sl-start').style.display = 'none'; showIntro('theatre', { delay: 2.2 });
    const fl = opts.flash;
    if (fl) {
      const t0 = performance.now(); fl.style.backgroundColor = 'transparent';
      const step = () => {
        const u = Math.min(1, (performance.now() - t0) / 1900), R = Math.max(innerWidth, innerHeight) * 2.2 * (1 - ease(u)) ** 2;
        fl.style.background = u >= 1 ? 'none' : `radial-gradient(circle at 50% 52%, rgba(255,244,226,${1 - u}) 0, rgba(255,214,160,${1 - u}) ${R * .4}px, rgba(255,180,110,0) ${R + 1}px)`;
        if (u < 1) requestAnimationFrame(step); else fl.remove();
      };
      step();
    }
  }
  function segDots() { $('.sl-dots').innerHTML = NAMES.map((s, i) => `<i class="${i === segI ? 'on' : i < segI ? 'past' : ''}"></i>`).join(''); }
  segDots();

  // ---------- 结尾：灯笼从窗口飞出去，墙纸被从背后照亮，推进那片暖光 ----------
  const flashEl = document.createElement('div');
  flashEl.style.cssText = `position:fixed;inset:0;background:${AMBER};opacity:0;pointer-events:none;z-index:5`;
  document.body.appendChild(flashEl);
  function beginFinale() {
    log.finish(); log.save(); fin = { t: 0, x0: null };
    // 灯笼里分出一小团火（纸的奶油色），落进窗台上的雪景球，灯笼飞走以后它还在那儿亮着
    const tv = new THREE.Vector3(), gp = new THREE.Vector3();
    ember = leaveEmber({ kind: 'paper', delay: .3, from: () => toScreen(tv.set(X(lg.L.x), Y(lg.L.y), lampZ), camera, tv), to: () => { dio.globe.group.getWorldPosition(gp); return toScreen(gp, camera, gp); } });
  }
  let ember = null;
  let lampZ = Z.lamp, glow = 0, skyA = 1, room = 1;
  function updateFinale(dt) {
    const f = fin; f.t += dt; const t = f.t;
    if (t > 1.4 && mode === 'play') { mode = 'finale'; sfx.swell(); }
    if (mode !== 'finale') return;
    if (f.x0 === null) { f.x0 = lg.L.x; f.y0 = lg.L.y; }
    const u = ease((t - 1.6) / 1.6);
    lg.L.tx = lg.L.x = f.x0 + (246 - f.x0) * u; lg.L.ty = lg.L.y = f.y0 + (212 - f.y0) * u - Math.sin(u * Math.PI) * 30;   // 从右上那块窗格飞出去
    lampZ = Z.lamp + (-.82 - Z.lamp) * ease((t - 2.3) / 1.4);
    room = 1 - ease((t - 2.8) / 1.4);
    glow = ease((t - 3.0) / 1.6);
    skyA = 1 - ease((t - 2.8) / 1.0);
    flashEl.style.opacity = String(ease((t - 5.4) / 1.0));
    if (t > 6.6 && !f.gone) { f.gone = true; handOff(); }
  }
  let alive = true;
  function handOff() {
    alive = false; mode = 'gone';
    removeEventListener('resize', resize);
    ui.remove(); cv.remove(); if (ember) ember.remove();
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { ['map', 'roughnessMap', 'metalnessMap'].forEach(k => o.material[k] && o.material[k].dispose()); o.material.dispose(); } });
    renderer.dispose(); renderer.forceContextLoss();   // 立刻交还 WebGL 画布（Safari 不会马上回收）
    log.save();
    import('./puppet.js').then(m => m.startPuppet({ arrive: true, sfx, log, flash: flashEl }));
  }

  // ---------- 主循环 ----------
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  introShot(0, shot); cam.pos.copy(shot.pos); cam.look.copy(shot.look);

  let last = performance.now(), show = 0, lit = 0, virtualMs = q.has('freeze') ? performance.now() : null;
  function loop(ms) { if (!alive) return; requestAnimationFrame(loop); if (virtualMs === null) frame(ms); }
  function frame(ms) {
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; const t = ms / 1000;
    if (!(mode === 'intro' && opts.held && !opts.held.go)) modeT += dt;   // 从窗穿过来：门开完之前停在入场第一帧
    log.tick(dt, { down: !!gesture, operable: mode === 'play' });
    // 开场：大幕拉开，灯笼亮起
    if (mode === 'intro') {
      show = ease((modeT - .4) / 2.6);
      if (modeT > 1.3 && !lg.L.lit) { lg.light(); }
      if (modeT > 5.6) { mode = 'play'; modeT = 0; }
    } else if (mode !== 'start') show = 1;
    lit = lg.L.lit;
    lg.update(mode === 'play' || mode === 'finale' ? dt : dt * .5, { hold: mode !== 'play' });
    if (fin) updateFinale(dt);
    if (ember) ember.update(dt);
    if (lg.S.phase === 'globe' && segI === 0) { segI = 1; log.finish(); log.begin(102, NAMES[1]); segDots(); hintN = 0; tb.reset(); }

    if (mode === 'play') {
      if (log.sinceState > HINT_AT[hintN] && hintN < HINT_AT.length) { hintN++; log.hint(hintN); lg.hint(hintN); }
      if (log.sinceState < 1) hintN = 0;
    }

    // ---- 镜头 ----
    globeBlend = approach(globeBlend, lg.S.pull > 0 ? 1 : 0, .9, dt);
    if (mode === 'start' || mode === 'intro') introShot(mode === 'start' ? 0 : modeT, shot);
    else gameShot(shot);
    // 灯笼在墙上那幅油画旁停稳一会儿：镜头慢慢推近看一眼，再慢慢回来。
    // 惊鸟时不推：鸟在附近、灯在快速移动、鸟在飞，都不算"停下来看画"。灯离开后才会再推。
    aimShot.pos.copy(shot.pos); aimShot.look.copy(shot.look);
    let want = 0;
    if (mode === 'play' && lit > .5) {
      const dP = Math.hypot(lg.L.x - 63, lg.L.y - 497);
      peek.quiet = lg.bird.mode === 'fly' ? 0 : peek.quiet + dt;   // 刚惊过鸟，玩家在想下一步，不打扰
      const birdNear = peek.quiet < 3 || Math.hypot(lg.bird.x - lg.L.x, lg.bird.y - lg.L.y) < 150;
      const calm = dP < 82 && lg.S.speed < 25 && !birdNear;
      peek.dwell = calm ? peek.dwell + dt : 0;
      if (peek.armed && peek.dwell > .5) { peek.on = true; peek.t = 0; peek.armed = false; }
      if (dP > 135) peek.armed = true;
      if (peek.on && (dP > 95 || birdNear || lg.S.speed > 60 || peek.t > 5)) peek.on = false;
      if (peek.on) { peek.t += dt; want = 1; }
    }
    peek.v = clamp(peek.v + (want ? dt : -dt) / 1.8, 0, 1);
    if (peek.v > 0) {
      const k = ease(peek.v);
      frameAt(tmpShot, X(70), Y(494), .62, .7, -.1, .02, Z.deco);
      shot.pos.lerp(tmpShot.pos, k); shot.look.lerp(tmpShot.look, k);
    }
    if (mode === 'finale') {
      // 跟着灯笼看向窗口，然后推进到透光的墙上
      const ft = fin.t, k = ease((ft - 1.6) / 2.2), k2 = ease((ft - 3.6) / 2.6);
      frameAt(tmpShot, X(195), Y(285), .95, 1.15, -.05, .04);
      shot.pos.lerp(tmpShot.pos, k); shot.look.lerp(tmpShot.look, k);
      const into = new THREE.Vector3(X(246), Y(212), Z.wall);   // 推进右上那块亮着的窗格
      shot.look.lerp(into, k2); shot.pos.lerp(into.clone().add(new THREE.Vector3(0, .02, .32)), k2 * .92);
    }
    const r = mode === 'start' || mode === 'intro' ? 50 : mode === 'finale' ? 3 : 2.2;
    ['x', 'y', 'z'].forEach(k => { cam.pos[k] = approach(cam.pos[k], shot.pos[k], r, dt); cam.look[k] = approach(cam.look[k], shot.look[k], r === 50 ? 50 : 2.6, dt); });
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    ['x', 'y', 'z'].forEach(k => { aimCam.position[k] = approach(aimCam.position[k], aimShot.pos[k], r, dt); aimLook[k] = approach(aimLook[k], aimShot.look[k], r === 50 ? 50 : 2.6, dt); });
    if (peek.v === 0 && mode !== 'finale') { aimCam.position.copy(cam.pos); aimLook.copy(cam.look); }
    aimCam.lookAt(aimLook); aimCam.updateMatrixWorld();
    aimCam.projectionMatrix.copy(camera.projectionMatrix); aimCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);

    ext.update(dt, t);
    dio.update(lg, dt, t, { lit, show, lampZ, glow, skyA, room, houseA: mode === 'start' ? 1 : mode === 'intro' ? 1 - .9 * ease((modeT - .2) / 2.4) : .1 * room });

    // ---- 声音 ----
    // 纸剧场不放灯笼的火苗声（业主：剧院里没必要，听着像底噪）

    // ---- 提示卡 ----
    tb.update(dt, { show: mode === 'play' });
    ui.classList.toggle('playing', mode === 'play');

    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  const advance = sec => { if (virtualMs === null) virtualMs = last; const n = Math.round(sec * 60); for (let i = 0; i < n && alive; i++) { virtualMs += 1000 / 60; frame(virtualMs); } };
  const realtime = () => { virtualMs = null; last = performance.now(); };
  window.__th.dbg = { lg, dio, renderer, camera, advance, realtime, get mode() { return mode; } };
}
