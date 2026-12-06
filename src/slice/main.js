// 垂直切片入口：?slice（可加 &seg=1..4 直接进某段；&playtest 显示试玩记录）
// 一段连续的体验：灯笼特写 → 拉出房间 → 推向窗台上的雪景球 → 第 3 关 → （落雪换景）→ 第 4 关三段 → 镜头退出球外，灯笼沿窗台走向彩色玻璃钟罩（第 5 关）。
import * as THREE from 'three';
import { save as saveProgress } from '../progress.js';
import { ICONS, ICON_BTN, ICON_INK, ICON_GOLD, onTap } from '../icons.js';
import { X, Y, dx, dy, clamp, approach, C } from './geom.js';
import { buildRoom, buildLantern, buildGlobeShell, buildGlobeInterior, makeFir, FLOOR_Y, SILL_Y } from './world.js';
import { createLogic3 } from './logic3.js';
import { createLogic4 } from './logic4.js';
import { buildDio3 } from './dio3.js';
import { attachExtras } from '../extras.js';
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

// opts.arrive：从第 2 关（皮影）接过来——不放开场，影子鹿直接落进球里（也可以用 ?slice&arrive 单独看）
export function startSlice(opts = {}) {
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  const ARRIVE = !!opts.arrive || q.has('arrive');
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
  const ext = attachExtras('L34', { THREE, base: shell.base, inner: interior.inner });
  const sfx = opts.sfx || createSfx();
  const log = opts.log || createLog(); window.__sl = { log };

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

  // ---------- 雪幕：球里白茫茫的一片，落定时从上往下散开 ----------
  const whiteout = new THREE.Mesh(new THREE.SphereGeometry(.965, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uAmt: { value: 0 }, uLevel: { value: 1.2 }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uAmt, uLevel, uTime; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x), f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x), f.y), f.z); }
      void main(){
        // 往下飘的雪团纹理
        vec3 q = vP * vec3(7.0, 4.0, 7.0) + vec3(0.0, uTime * 1.4, 0.0);
        float n = n3(q) * .6 + n3(q * 2.3) * .4;
        float edge = uLevel + (n - .5) * .22;                     // 落定的边缘是毛的，不是一条直线
        float below = smoothstep(edge + .1, edge - .04, vP.y);
        float a = uAmt * below * (.8 + .2 * n);
        gl_FragColor = vec4(mix(vec3(.9,.92,.96), vec3(.99,.97,.93), n), a);
      }`,
  }));
  whiteout.renderOrder = 10; whiteout.visible = false; interior.inner.add(whiteout);
  // 毛毡回弹：先被压扁，再带一点弹性鼓起来
  const puffS = u => u <= 0 ? .2 : u >= 1.6 ? 1 : 1 - .8 * Math.exp(-4.2 * u) * Math.cos(7.5 * u);
  function puffTargets() {
    const list = interior.firs.map(f => ({ o: f.feltSet ? f.feltSet.group : f.group, x: f.group.position.x, base: false }));
    list.push({ o: interior.cabin.felt, x: interior.cabin.group.position.x, base: false });
    list.push({ o: interior.pyramid.rot, x: interior.pyramid.group.position.x, base: false });
    if (dio) list.push({ o: dio.group, x: 0, base: true });
    return list;
  }
  function setPuff(o, s, base) {
    o.scale.set(1 + (1 - s) * .25, s, 1 + (1 - s) * .25);
    if (base) { o.scale.x = o.scale.z = 1; o.position.y = FLOOR_Y * (1 - s); } // 舞台整体从地面往上鼓
  }
  function woolTransition(tr, dt) {
    const t = tr.t;
    whiteout.visible = true;
    whiteout.material.uniforms.uTime.value += dt;
    const U = whiteout.material.uniforms;
    // 起雪：越下越密
    U.uAmt.value = t < 1.4 ? ease(t / 1.4) * .96 : t < 3.6 ? .96 : .96 * (1 - ease((t - 3.6) / .7));
    // 落定：雪线从球顶往地面降
    U.uLevel.value = t < 1.6 ? 1.2 : 1.2 + (FLOOR_Y - .12 - 1.2) * ease((t - 1.6) / 2.0);
    if (t < 1.6) interior.stirFlakes(dt * 3);
    if (!tr.swapped) return;
    // 雪线降到它们的高度之后，一个接一个鼓起来（从左到右轻微错开）
    puffTargets().forEach(({ o, x, base }, i) => {
      const u = (t - 2.55 - (x + 1) * .22 - (base ? .1 : 0)) / .75;
      setPuff(o, puffS(u), base);
    });
    const k = Math.floor((t - 2.55) / .22);
    if (k >= 0 && k < 6 && k >= tr.puffs) { tr.puffs = k + 1; sfx.flump(); }
  }
  function endWool() {
    whiteout.visible = false;
    puffTargets().forEach(({ o, base }) => setPuff(o, 1, base));
  }

  // ---------- 状态 ----------
  let segI = clamp(opts.seg ?? ((+q.get('seg') || 1) - 1), 0, SEGS.length - 1);
  let lg = null, dio = null, mode = 'start', modeT = 0, hintN = 0;
  let shakeTilt = 0, shakeT = 0, shakeVel = 0, everRocked = false, everTilted = false;
  let lampPos = { x: 195, y: 212 };
  const tiltNow = () => lg && lg.W ? lg.W.tilt : shakeTilt;

  function startSeg(i) {
    segI = i; saveProgress(i === 0 ? 'L3' : 'L4', i);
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
  const OUT_POS = new THREE.Vector3(1.4, .7, 7.2), OUT_LOOK = new THREE.Vector3(.2, -.55, -.6);   // 第 4 关结尾：退到房间里看窗台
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
  let gesture = null, lampRange = null;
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
  onTap($('.sl-reset'), () => { if (mode === 'play') { log.retry(); const keep = lampPos; startSeg(segI); } });
  const tipState = { key: '', n: 0, hold: 0 };
  onTap($('.sl-bulb'), () => {
    if (!lg) return;
    const list = lg.tips(); if (list[0] !== tipState.key) { tipState.key = list[0]; tipState.n = 0; }
    if (tipState.hold > 0 && tipState.n >= list.length) { tipState.hold = 0; return; }
    tipState.n = Math.min(list.length, tipState.n + 1); tipState.hold = 11;
    $('.sl-tip').textContent = list[tipState.n - 1]; log.bulb(tipState.n, list[tipState.n - 1]);
  });
  if (PLAYTEST) $('.sl-pt').onclick = () => showSummary(log);
  $('.sl-again').onclick = () => { if (mode !== 'end') return; $('.sl-end').classList.remove('on'); interior.inner.remove(finale.group); mode = 'play'; lampPos = { x: 195, y: 212 }; startSeg(0); };
  if (PLAYTEST && $('.sl-sum')) $('.sl-sum').onclick = () => showSummary(log);
  function segDots() {
    $('.sl-dots').innerHTML = SEGS.map((s, i) => `<i class="${i === segI ? 'on' : i < segI ? 'past' : ''}" data-i="${i}"></i>`).join('');
    $('.sl-dots').querySelectorAll('i').forEach(el => el.onclick = () => { if (mode === 'play' || mode === 'end') { $('.sl-end').classList.remove('on'); interior.inner.remove(finale.group); mode = 'play'; log.save(); startSeg(+el.dataset.i); } });
  }

  // ---------- 换景（摇一摇，小世界换一副样子） ----------
  let trans = null;
  // 木雕 → 羊毛毡：雪落下来是雪，落定之后是羊毛（借两个世界共有的“雪”过渡，不是剪辑）
  //   0–1.4 秒  雪越下越密，球里白茫茫一片（木雕世界被雪盖住）
  //   1.5 秒    白幕后面换成毛毡世界，所有东西先被“压扁”在雪下
  //   1.6–3.6   雪从上往下落定：白幕从顶上开始散开，露出织物的天幕
  //   2.6–4.2   落定的雪下面，毛毡的树、小屋、鹿一个接一个鼓起来（像被压扁的毛毡回弹）
  function beginTransition(next) {
    const wool = SEGS[segI].kind === 3 && SEGS[next].kind === 4;
    // 第 4 关内部（落雪换一段）放慢到 6 秒：镜头先跟着鹿，再升到球顶往下看雪落满，最后落到新一段的起点
    trans = { t: 0, next, swapped: false, kind: wool ? 'wool' : 'flurry', T: wool ? 4.4 : 6.0, puffs: 0, from: gameShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), deerX: lg ? X(lg.deer.x) : 0, stirred: 0 };
    mode = 'trans'; log.finish(); log.save(); sfx.swell();
  }
  // ---------- 交给第 5 关（同一个页面里接着走，声音和试玩记录也接着用） ----------
  let flashEl = null, alive = true;
  function handOff() {
    alive = false; mode = 'gone';
    removeEventListener('resize', resize);
    ui.remove(); cv.remove();
    [room.scene, interior.scene, glassScene].forEach(sc => sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); } }));
    renderer.dispose();
    log.save();
    import('./cross.js').then(m => m.startCross({ arrive: true, sfx, log, flash: flashEl }));
  }
  function beginOutro() { trans = { t: 0, next: -1, swapped: false }; mode = 'outro'; log.finish(); log.save(); sfx.swell(); }

  // ---------- 主循环 ----------
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); interior.fmat.uniforms.uPix.value = renderer.getPixelRatio() * innerHeight / 800; }
  addEventListener('resize', resize); resize();
  startSeg(segI);
  gameShot(cam); cam.pos.copy(cam.pos); introShot(0, cam);

  // ---------- 落进光里（第 2 关 → 第 3 关） ----------
  //   0–0.8   光幕变薄，看见球里的白天
  //   0.3–1.9 黑色、扁平的影子鹿从上面飘落（像一片纸，轻轻摆），落在起点的雪上
  //   2.0–3.3 日光照到它：从影子长出体积，从黑长出漆色，身上走过一道暖光；旋转塔被推着转起来
  //   2.8     它回头看你
  //   3.4–5.6 镜头退到游玩的位置
  const arrive = { on: false, mats: [], k: 0 };
  const ARR_T = 5.6;
  // 近景对着鹿落下的地方；距离按屏幕比例算（竖屏横向视野很窄），之后拉开到游玩镜头，旋转塔转着进画
  // 从高处往下看：黑色的影子落在白雪上，对比最强
  const arriveLook = () => new THREE.Vector3(X(lg.deer.x) + .03, FLOOR_Y + .08, .16);
  function arriveShot(out) {
    const L = arriveLook(), t2 = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const dist = Math.max(.25 / (t2 * camera.aspect), .24 / t2), yaw = -.12, pitch = .5;
    out.look.copy(L); out.pos.set(L.x + Math.sin(yaw) * Math.cos(pitch) * dist, L.y + Math.sin(pitch) * dist, L.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    return out;
  }
  function beginArrive() {
    mode = 'arrive'; modeT = 0; arrive.on = true; segI === 0 || startSeg(0);
    $('.sl-start').style.display = 'none';
    arrive.mats = [];
    dio.deer.root.traverse(o => { if (o.isMesh && !arrive.mats.some(m => m.m === o.material)) arrive.mats.push({ m: o.material, c: o.material.color.clone(), r: o.material.roughness, e: o.material.emissive.clone() }); });
    arriveShot(cam); arrive.flash = opts.flash || null;
  }
  const BLACK = new THREE.Color(0x020101), GLOW = new THREE.Color(1, .62, .28);
  function updateArrive(t, dt, time) {
    const R = dio.deer.root, base = R.position.clone();
    // 光幕
    if (arrive.flash) { arrive.flash.style.opacity = String(1 - ease(t / .8)); if (t > .85) { arrive.flash.remove(); arrive.flash = null; } }
    // 飘落
    const fall = ease((t - .3) / 1.6);
    R.position.y = base.y + (1 - fall) * .75;
    R.rotation.z = Math.sin(time * 4.2) * .28 * (1 - fall);
    R.position.x = base.x + Math.sin(time * 2.1) * .05 * (1 - fall);
    if (t >= 1.9 && !arrive.landed) { arrive.landed = true; sfx.flump(); interior.stirFlakes(.25); }
    // 长出体积和颜色（带一点回弹），一道暖光从身上走过
    const g = clamp((t - 2.0) / 1.3, 0, 1);
    const depth = g <= 0 ? .03 : g >= 1 ? 1 : .03 + .97 * (1 - Math.exp(-5 * g) * Math.cos(6 * g));
    R.scale.set(.13, .13, .13 * depth);
    const col = ease(g), glow = Math.sin(clamp((t - 2.0) / 1.2, 0, 1) * Math.PI);
    arrive.mats.forEach(a => { a.m.color.lerpColors(BLACK, a.c, col); a.m.roughness = 1 - (1 - a.r) * col; a.m.emissive.copy(a.e).lerp(GLOW, glow * .55); });
    if (t >= 2.0 && !arrive.grew) { arrive.grew = true; sfx.bump(); sfx.swell(); interior.pyramid.speed = 1.9; }
    if (t >= 2.8 && !arrive.looked) { arrive.looked = true; dio.lookAtCam(); sfx.hop(); }
    // 日光照到它的那一下：球里的太阳亮一下
    interior.sun.intensity += glow * 1.4;
    if (t >= ARR_T) endArrive();
  }
  function endArrive() {
    arrive.on = false; mode = 'play'; modeT = 0;
    const R = dio.deer.root; R.scale.setScalar(.13); R.rotation.z = 0;
    arrive.mats.forEach(a => { a.m.color.copy(a.c); a.m.roughness = a.r; a.m.emissive.copy(a.e); });
    if (arrive.flash) { arrive.flash.remove(); arrive.flash = null; }
    log.state('影子鹿落进球里，长成木鹿');
  }
  if (ARRIVE) beginArrive();

  let last = performance.now(), stepT = 0;
  const sunDir = new THREE.Vector3(), cWarm = new THREE.Color(1, .84, .62), cCold = new THREE.Color(.58, .7, 1), tmpC = new THREE.Color();
  // 调试步进：窗口在后台时浏览器会把动画降到每秒一帧，用它按 60 帧推进同一个主循环（只用于检查画面）
  let virtualMs = q.has('freeze') ? performance.now() : null;   // &freeze：只用于截图检查，时间只在调试步进时走
  function loop(ms) { if (!alive) return; requestAnimationFrame(loop); if (virtualMs === null) frame(ms); }
  function frame(ms) {
    if (!alive) return;
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; const t = ms / 1000;
    modeT += dt;

    // 镜头可见范围 → 灯笼能去的地方（设计坐标）。只在拖灯时按当前镜头更新：
    // 按住底座时镜头会去跟雪球，范围跟着移动会把灯推近球、自己变暖（试玩反馈）
    const swaying = (gesture && gesture.kind === 'tilt') || ballFocus > .02 || Math.abs(tiltNow()) > .01;
    if (!lampRange || (gesture && gesture.kind === 'lamp') || !swaying) lampRange = lampBounds();
    const bounds = lampRange;
    const operable = mode === 'play';
    log.tick(dt, { down: !!gesture, operable });
    if (lg) lg.update(mode === 'arrive' ? 0 : mode === 'play' || mode === 'end' ? dt : dt * .5, bounds);   // 落进来的时候规则不走，鹿不会自己出发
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
      if (trans.kind === 'flurry' && trans.next >= 0 && trans.t > 2.0 && !trans.stirred) { trans.stirred = 1; interior.stirFlakes(2.6); }   // 换段那一刻雪最密
      if (!trans.swapped && lg) trans.deerX = X(lg.deer.x);
      if (trans.kind === 'wool') woolTransition(trans, dt);
      if (!trans.swapped && trans.next >= 0 && trans.t > (trans.kind === 'wool' ? 1.5 : 3.0)) { trans.swapped = true; startSeg(trans.next); }
      if (trans.next >= 0 && trans.t > trans.T) { if (trans.kind === 'wool') endWool(); trans = null; mode = 'play'; }
      // 结尾：雪景球还是透明的；镜头退到房间里，灯笼沿窗台往右走（那边是第 5 关的钟罩）。
      // 镜头追上灯笼，它的光越来越大、铺满画面；第 5 关从同一团光里开始，光收回到那边的灯里（不黑场）
      if (trans && trans.next < 0) {
        if (!flashEl) { flashEl = document.createElement('div'); flashEl.dataset.kind = 'light'; flashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5'; document.body.appendChild(flashEl); }
        const v = lantern.group.position.clone().project(camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
        const k = ease((trans.t - 4.0) / 1.9), R = 30 + k * k * Math.max(innerWidth, innerHeight) * 2.2;
        flashEl.style.background = k <= 0 ? 'none' : `radial-gradient(circle at ${x}px ${y}px, rgba(255,244,226,${.35 + .65 * k}) 0, rgba(255,214,160,${k}) ${R * .4}px, rgba(255,180,110,0) ${R}px)`;
        flashEl.style.backgroundColor = `rgba(255,236,206,${ease((trans.t - 5.6) / .4)})`;
        if (trans.t > 6.05) { trans = null; handOff(); return; }
      }
    }

    // ---- 镜头 ----
    if (mode === 'arrive') {
      // 先贴近看鹿落下、长出来，再退到游玩的位置
      const a = arriveShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), b = gameShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), u = ease((modeT - 3.4) / 2.2);
      a.pos.y += (1 - ease((modeT - .2) / 1.9)) * .18;   // 跟着它往下落一点
      cam.pos.lerpVectors(a.pos, b.pos, u); cam.look.lerpVectors(a.look, b.look, u);
    } else if (mode === 'start' || mode === 'intro') { introShot(mode === 'start' ? 0 : modeT, shotTmp); cam.pos.copy(shotTmp.pos); cam.look.copy(shotTmp.look); if (mode === 'intro' && modeT > 7.4) { mode = 'play'; modeT = 0; } }
    else {
      if (!cam.frozenAt) gameShot(shotTmp);
      if (trans && trans.next >= 0 && trans.kind === 'wool') {
        // 慢慢绕到侧前方、贴近球，看雪落定；最后回到游玩的位置
        const u = Math.sin(Math.min(1, trans.t / trans.T) * Math.PI), yaw = u * .42;
        const L = shotTmp.look, d = shotTmp.pos.clone().sub(L); d.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); d.multiplyScalar(1 - u * .3);
        shotTmp.pos.copy(L).add(d); shotTmp.pos.y -= u * .25; shotTmp.look.y -= u * .15;
      } else if (trans && trans.next >= 0) {
        // 0–1.8 s 跟着鹿走出画面那一边；1.8–4.2 s 升到球顶往下看，雪落满、换段；4.2–6 s 落到新一段的起点
        const t = trans.t, D = trans.deerX;
        const follow = { look: new THREE.Vector3(D, FLOOR_Y + .1, 0), pos: new THREE.Vector3(D * .9, FLOOR_Y + .45, 1.55) };
        const top = { look: new THREE.Vector3(0, FLOOR_Y, 0), pos: new THREE.Vector3(0, 2.9, .45) };
        const g = { pos: shotTmp.pos.clone(), look: shotTmp.look.clone() };
        if (t < 1.8) { const u = ease(t / 1.6); shotTmp.pos.lerpVectors(trans.from.pos, follow.pos, u); shotTmp.look.lerpVectors(trans.from.look, follow.look, u); }
        else if (t < 4.2) { const u = ease((t - 1.8) / 2.2); shotTmp.pos.lerpVectors(follow.pos, top.pos, u); shotTmp.look.lerpVectors(follow.look, top.look, u); }
        else { const u = ease((t - 4.2) / 1.7); shotTmp.pos.lerpVectors(top.pos, g.pos, u); shotTmp.look.lerpVectors(top.look, g.look, u); }
      }
      if (mode === 'outro' || mode === 'end') {
        // 退出球外，看见窗台；再顺着灯笼往右看
        const tt = trans ? trans.t : 9;
        const u1 = ease((tt - .8) / 2.6), u2 = ease((tt - 2.6) / 3.0);
        gameShot(shotTmp);
        shotTmp.pos.lerp(OUT_POS, u1); shotTmp.look.lerp(OUT_LOOK, u1);
        shotTmp.pos.x += 1.4 * u2; shotTmp.look.x += 1.9 * u2; shotTmp.look.y -= .3 * u2;
        // 最后追上灯笼
        const u3 = ease((tt - 4.0) / 2.0);
        if (u3 > 0) { shotTmp.look.lerp(lantern.group.position, u3); shotTmp.pos.lerp(lantern.group.position.clone().add(new THREE.Vector3(-.3, .15, 1.6)), u3 * .7); }
      }
      if (!cam.frozenAt || mode !== 'play') { cam.pos.x = approach(cam.pos.x, shotTmp.pos.x, 2.2, dt); cam.pos.y = approach(cam.pos.y, shotTmp.pos.y, 2.2, dt); cam.pos.z = approach(cam.pos.z, shotTmp.pos.z, 2.2, dt); cam.look.x = approach(cam.look.x, shotTmp.look.x, 2.6, dt); cam.look.y = approach(cam.look.y, shotTmp.look.y, 2.6, dt); cam.look.z = approach(cam.look.z, shotTmp.look.z, 2.6, dt); }
    }
    camera.position.copy(cam.pos); camera.lookAt(cam.look);

    // ---- 灯笼与日月 ----
    const L = lg.L;
    lantern.group.position.set(X(L.x), Y(L.y), 0);
    if (mode === 'outro' && trans) { const u = ease((trans.t - 2.2) / 3.2); lantern.group.position.lerp(new THREE.Vector3(2.6, SILL_Y + .4, .35), u); }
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
    // 旋转塔：球里越暖转得越快；冷下来慢慢停（有惯性，不是一下停住）。蜡烛跟小屋的窗一样，夜里点着
    const P = interior.pyramid, spinTo = lit ? clamp((T - .1) / .7, 0, 1) * 2.4 : 0;
    P.speed = approach(P.speed, spinTo, spinTo > P.speed ? 1.1 : .45, dt); P.rot.rotation.y += P.speed * dt;
    P.flameM.opacity = clamp((night - .35) * 2, 0, 1) * (.75 + .25 * Math.sin(t * 17) * Math.sin(t * 7.1));
    interior.firs.forEach(f => { f.capT = Math.min(1, f.capT + dt / 8); f.shake = Math.max(0, f.shake - dt * 2); f.caps.forEach(c => c.scale.setScalar((c.userData.base || 1) * (.25 + .75 * ease(f.capT)))); f.group.rotation.z = Math.sin(t * 30) * f.shake * .05; });
    if (finale.group.parent) finale.dots.forEach((d, i) => d.material.opacity = .2 + .15 * Math.sin(t * 2 + i));
    // 球里的东西
    const sunAmt = up && T > -.3 ? 1 : 0;
    if (dio) dio.update(lg, dt, t, sunAmt);
    ext.update(dt, t, { seg: segI, night });
    if (mode === 'arrive') updateArrive(modeT, dt, t);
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
  requestAnimationFrame(loop);
  const advance = sec => { if (virtualMs === null) virtualMs = last; const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { virtualMs += 1000 / 60; frame(virtualMs); } };
  const realtime = () => { virtualMs = null; last = performance.now(); };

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
  window.__sl.dbg = { outro: () => beginOutro(), get lg() { return lg; }, get dio() { return dio; }, interior, renderer, advance, realtime, get mode() { return mode; }, get seg() { return segI; }, cam, camera, lampBounds };
}

export function injectCss() {
  if (document.getElementById('sl-css')) return;
  const s = document.createElement('style'); s.id = 'sl-css';
  s.textContent = `
  .sl-cv{position:fixed;inset:0;width:100vw;height:100vh;display:block;touch-action:none}
  .sl-ui{position:fixed;inset:0;pointer-events:none;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#ece6da}
  .sl-ui button{pointer-events:auto;background:none;border:0;padding:0;cursor:pointer;touch-action:none}
  .sl-reset,.sl-bulb,.sl-pt{position:absolute;top:calc(14px + env(safe-area-inset-top));width:40px;height:40px;opacity:0;transition:opacity .6s}
  .sl-ui.playing .sl-reset,.sl-ui.playing .sl-bulb,.sl-ui.playing .sl-pt{opacity:.92}
  .sl-ui .sl-reset,.sl-ui .sl-bulb{${ICON_BTN}}
  .sl-reset{left:58px}.sl-ui .sl-reset{background-image:${ICONS.restart(ICON_INK)}}
  .sl-bulb{right:12px}.sl-ui .sl-bulb{background-image:${ICONS.hint(ICON_INK)}}
  .sl-ui .sl-bulb.glow{opacity:1!important;background-image:${ICONS.hint(ICON_GOLD)};box-shadow:0 0 0 1px rgba(255,217,138,.6),0 0 12px rgba(255,217,138,.55)}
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
  .sl-end:not(.on) button{pointer-events:none!important}`/* 结束卡没出现时，它的按钮不能被点到（按钮正好在底座的位置，会误触回到第一段） */ + `
  .sl-end div{font-size:17px}.sl-end small{color:#9aa3b0;font-size:12px}
  .sl-end button{margin-top:6px;padding:9px 22px;border:1px solid rgba(255,217,138,.55)!important;border-radius:20px;color:#ece6da;font-size:14px}
  `;
  document.head.appendChild(s);
}
