// 第 5 关新玩法验证白盒（交叉成形）。入口：?cross（&playtest 显示试玩记录）
// 只验证一件事：剪影光道在手机上读不读得出，交叉结出的玻璃看不看得懂。不做美术。
import * as THREE from 'three';
import { approach } from './geom.js';
import { createLogicX, WINDOWS, SHAPES, VOX, LAMP_R, inBeam } from './logicX.js';
import { createSfx } from './sfx.js';
import { createLog, showSummary } from '../greybox/log.js';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const V = a => new THREE.Vector3(a[0], a[1], a[2]);

export function startCross() {
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  document.getElementById('stage') && (document.getElementById('stage').style.display = 'none');
  document.body.style.cssText += ';margin:0;background:#07090f;overflow:hidden;touch-action:none';

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const dpr = Math.min(2, devicePixelRatio || 1); renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cv = renderer.domElement; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block'; document.body.appendChild(cv);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07090f);
  const camera = new THREE.PerspectiveCamera(50, 1, .02, 40);
  const pick = new THREE.PerspectiveCamera(50, 1, .02, 40);   // 拖灯时按默认镜头算，镜头动着也不会让灯乱跑
  const sfx = createSfx();
  const log = createLog(); log.begin(551, '5 交叉成形（验证）');

  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a1410, .9));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(-1.5, 2.5, 2); scene.add(sun);

  // ---------- 冰面、钟罩、窗 ----------
  const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshLambertMaterial({ color: 0x1d2a3c }));
  ice.rotation.x = -Math.PI / 2; scene.add(ice);
  const floor = new THREE.Mesh(new THREE.RingGeometry(1, 6, 72), new THREE.MeshBasicMaterial({ color: 0x0c1018 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.002; scene.add(floor);
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x8aa0d0, transparent: true, opacity: .05, depthWrite: false, side: THREE.DoubleSide })));
  const lineMat = new THREE.LineBasicMaterial({ color: 0x8aa0d0, transparent: true, opacity: .16 });
  [.12, .45, .8, 1.15].forEach(el => { const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * 6.2832; pts.push(new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el))); } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat)); });
  for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832, pts = []; for (let i = 0; i <= 24; i++) { const el = i / 24 * Math.PI / 2; pts.push(new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el))); } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat)); }

  const winMeshes = new Map();
  WINDOWS.forEach(w => {
    const g = new THREE.Group();
    const m = new THREE.Matrix4().makeBasis(V(w.right), V(w.up), V(w.a).negate()); g.quaternion.setFromRotationMatrix(m);
    g.position.copy(V(w.c)).addScaledVector(V(w.a), -.004);
    // 深色的窗底，上面是浅色的剪影
    const back = new THREE.Mesh(new THREE.CircleGeometry(w.s * 1.35, 40), new THREE.MeshBasicMaterial({ color: 0x14204a, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
    g.add(back);
    const col = new THREE.Color(...w.col);
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false });
    SHAPES[w.shape].forEach(poly => {
      const sh = new THREE.Shape(poly.map(([u, v]) => new THREE.Vector2(u * w.s, v * w.s)));
      const me = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat); me.position.z = .001; g.add(me);
    });
    scene.add(g); winMeshes.set(w.id, { g, mat, col });
  });

  // ---------- 灯笼 ----------
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,190,110,.55)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const lamp = new THREE.Group();
  lamp.add(new THREE.Mesh(new THREE.SphereGeometry(.04, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.setScalar(.42); lamp.add(halo); scene.add(lamp);
  const lampPos = new THREE.Vector3();

  // ---------- 悬着的雪 ----------
  const N = 16000;
  const sp = new Float32Array(N * 3), scol = new Float32Array(N * 3), ssize = new Float32Array(N);
  const live = new Uint8Array(N), mem = new Uint8Array(N), gone = new Uint8Array(N);
  { let i = 0; while (i < N) { const p = [Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1]; if (p[0] * p[0] + p[1] * p[1] + p[2] * p[2] > .95 * .95 || p[1] < .02) continue; sp.set(p, i * 3); ssize[i] = .5 + Math.random(); i++; } }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(scol, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(ssize, 1));
  const snowU = { uScale: { value: 1 } };
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: snowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSize; attribute vec3 color; uniform float uScale; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = color; gl_PointSize = max(1.0, .011 * aSize * uScale / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - d * d), 1.0); }`,
  }));
  snow.frustumCulled = false; scene.add(snow);
  const P = i => [sp[i * 3], sp[i * 3 + 1], sp[i * 3 + 2]];
  let liveW = null, memW = null;
  function setLive(w) { if (w === liveW) return; liveW = w; for (let i = 0; i < N; i++) live[i] = w && inBeam(w, P(i)) ? 1 : 0; }
  function setMem(w) { if (w === memW) return; memW = w; for (let i = 0; i < N; i++) mem[i] = w && inBeam(w, P(i)) ? 1 : 0; }

  // ---------- 结出来的玻璃 ----------
  const crystals = [];
  const boxGeo = new THREE.BoxGeometry(VOX * .9, VOX * .9, VOX * .9);
  const hash = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
  let treeTop = 0;
  function makeCrystal(c) {
    const n = c.vox.length, m = [0, 0, 0];
    c.vox.forEach(p => { m[0] += p[0] / n; m[1] += p[1] / n; m[2] += p[2] / n; });
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x000000 });
    const mesh = new THREE.InstancedMesh(boxGeo, mat, n);
    const ca = new THREE.Color(...c.a.col), cb = new THREE.Color(...c.b.col), tmp = new THREE.Color();
    const dist = new Float32Array(n); let minY = 9, maxY = -9, maxD = 0;
    c.vox.forEach((p, i) => {
      // 一块一块的彩色玻璃：按小格子随机取两扇窗之一的颜色
      const h = hash(Math.floor(p[0] * 9), Math.floor(p[1] * 9), Math.floor(p[2] * 9));
      tmp.copy(h < .5 ? ca : cb).multiplyScalar(.75 + .45 * hash(Math.floor(p[0] * 20), Math.floor(p[1] * 20), Math.floor(p[2] * 20)));
      mesh.setColorAt(i, tmp);
      dist[i] = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]); maxD = Math.max(maxD, dist[i]);
      minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
    });
    const g = new THREE.Group(); g.position.set(...m); g.add(mesh); scene.add(g);
    // 落在哪：树和怪装饰落到冰上；星落在树尖上；怪装饰缩小、挪到边上
    const odd = c.kind === 'odd', sc = odd ? .55 : 1;
    let tx = m[0], tz = m[2];
    if (odd) { const az = Math.atan2(c.a.c[0] + c.b.c[0], c.a.c[2] + c.b.c[2]) + (crystals.length * .37); tx = Math.sin(az) * .66; tz = Math.cos(az) * .66; }
    if (c.kind !== 'odd' && c.kind !== 'star') { tx = 0; tz = 0; }
    if (c.kind === 'star') { tx = 0; tz = 0; }
    const floorY = c.kind === 'star' ? treeTop - .01 : 0;
    const ty = floorY - (minY - m[1]) * sc;
    if (c.kind === 'tree') treeTop = maxY - minY;
    const cr = { c, g, mesh, mat, m, dist, maxD, t: 0, from: g.position.clone(), to: new THREE.Vector3(tx, ty, tz), sc };
    crystals.push(cr);
    // 交集里的雪没了
    for (let i = 0; i < N; i++) if (!gone[i] && inBeam(c.a, P(i)) && inBeam(c.b, P(i)) && Math.hypot(sp[i * 3] - m[0], sp[i * 3 + 1] - m[1], sp[i * 3 + 2] - m[2]) < .45) gone[i] = 1;
    return cr;
  }
  const dummy = new THREE.Object3D();
  function updCrystal(cr, dt) {
    cr.t += dt;
    const grow = cr.t / .9;
    if (grow < 1.3) {
      cr.c.vox.forEach((p, i) => {
        const k = ease((grow - cr.dist[i] / cr.maxD * .6) / .4);
        dummy.position.set(p[0] - cr.m[0], p[1] - cr.m[1], p[2] - cr.m[2]); dummy.scale.setScalar(Math.max(.001, k)); dummy.updateMatrix(); cr.mesh.setMatrixAt(i, dummy.matrix);
      });
      cr.mesh.instanceMatrix.needsUpdate = true;
    }
    const u = ease((cr.t - REVEAL_END) / .8);
    cr.g.position.lerpVectors(cr.from, cr.to, u); cr.g.scale.setScalar(1 + (cr.sc - 1) * u);
    cr.mat.emissive.setScalar(.12 + Math.max(0, .35 * (1 - cr.t / 1.6)) + (finT >= 0 && cr.c.kind !== 'odd' ? .25 * ease(finT / 2) : 0));
  }

  // ---------- 规则 ----------
  const winIdx = id => WINDOWS.findIndex(w => w.id === id);
  let busy = null;   // 结玻璃的过场（不能操作）
  const REVEAL_END = 2.9;
  let finT = -1;
  const lg = createLogicX({
    log, fx: {
      snap: w => sfx.pluck(winIdx(w.id) % 7, .18),
      beam: () => sfx.silk(),
      miss: () => sfx.smoke(),
      crystal: c => {
        sfx.crackle(7); [0, 2, 4].forEach((k, i) => setTimeout(() => sfx.pluck((winIdx(c.a.id) + k) % 7, .3), 120 + i * 90));
        if (c.kind !== 'odd') setTimeout(() => sfx.swell(), 400);
        const cr = makeCrystal(c); busy = { cr, t: 0 };
      },
      done: () => { log.finish(); log.save(); setTimeout(() => { finT = 0; sfx.wick(1.3); }, (REVEAL_END + 1) * 1000); },
    },
  });

  // ---------- 镜头 ----------
  const fit = (hw, hh) => { const t2 = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); return Math.max(hh / t2, hw / (t2 * camera.aspect)); };
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  function orbitShot(out, look, yaw, pitch, d) { out.look.copy(look); out.pos.set(look.x + Math.sin(yaw) * Math.cos(pitch) * d, look.y + Math.sin(pitch) * d, look.z + Math.cos(yaw) * Math.cos(pitch) * d); return out; }
  const defaultShot = out => orbitShot(out, new THREE.Vector3(0, .42, 0), 0, .38, fit(1.28, .95));
  const yawOf = w => Math.atan2(-w.a[0], -w.a[2]);    // 站在窗外、顺着光道往里看
  // 站在光源的位置往里看：光道正好和窗上的图形重合（窗这时变淡，让光道透出来）
  const beamShot = (out, w) => { out.look.copy(V(w.h)); out.pos.copy(V(w.L)).addScaledVector(V(w.a), -.35); return out; };
  let camMode = 'default', camW = null, camT = 0;   // 顺着光道看、看结出来的东西：看一会儿就回到全景，好去拖别的窗
  const hold = { pos: new THREE.Vector3(), look: new THREE.Vector3() };

  // ---------- 输入：手指直接拖着灯笼走（在灯笼所在的球面上，前后两面都能到） ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let gesture = false;
  const angTo = (p, w) => Math.acos(Math.min(1, p.clone().normalize().dot(V(w.lampDir))));
  function dirAt(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, pick);
    const o = ray.ray.origin, d = ray.ray.direction, R = LAMP_R;
    const b = o.dot(d), c = o.lengthSq() - R * R, disc = b * b - c;
    let p;
    if (disc < 0) p = o.clone().addScaledVector(d, -b);
    else {
      const p1 = o.clone().addScaledVector(d, -b - Math.sqrt(disc)), p2 = o.clone().addScaledVector(d, -b + Math.sqrt(disc));
      // 前后两面都可能：手指压在哪扇窗上就取那一面；都不在窗上就取离灯笼现在位置近的那面
      const w1 = lg.nearest(p1.clone().normalize().toArray()), w2 = lg.nearest(p2.clone().normalize().toArray());
      const cur = V(lg.S.lampDir).multiplyScalar(R);
      if (w1 && !w2) p = p1; else if (w2 && !w1) p = p2;
      else if (w1 && w2) p = angTo(p1, w1) <= angTo(p2, w2) ? p1 : p2;
      else p = p1.distanceTo(cur) <= p2.distanceTo(cur) ? p1 : p2;
    }
    p.normalize();
    if (p.y < .08) { const h = Math.hypot(p.x, p.z) || 1, k = Math.sqrt(1 - .08 * .08) / h; p.set(p.x * k, .08, p.z * k); }
    return [p.x, p.y, p.z];
  }
  cv.addEventListener('pointerdown', e => {
    sfx.unlock();
    if (busy) return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* 指针已经不在了 */ }
    // 手指按下时看到的就是能摸到的：按当前镜头算，拖动期间镜头不动
    pick.position.copy(camera.position); pick.quaternion.copy(camera.quaternion); pick.updateMatrixWorld();
    gesture = true; camMode = 'hold'; hold.pos.copy(cam.pos); hold.look.copy(cam.look); hintOff();
    lg.drag(dirAt(e));
  });
  cv.addEventListener('pointermove', e => { if (gesture) lg.drag(dirAt(e)); });
  const end = () => {
    if (!gesture) return; gesture = false;
    const w = lg.S.snap;
    lg.release();
    if (w && !busy) { camMode = 'beam'; camW = w; camT = 0; } else if (!busy) camMode = 'default';
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  // ---------- 界面 ----------
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:15px/1.5 system-ui,sans-serif;color:#dfe6f2';
  ui.innerHTML = `<div id="cx-hint" style="position:absolute;top:9%;left:0;right:0;text-align:center;opacity:.85;transition:opacity 1s">拖动玻璃外的灯</div>
    <div id="cx-end" style="position:absolute;bottom:12%;left:0;right:0;text-align:center;opacity:0;transition:opacity 1.5s">验证版到这里结束<br><small style="opacity:.7">还可以继续用别的窗交叉</small></div>
    ${PLAYTEST ? '<button id="cx-pt" style="position:absolute;top:12px;right:12px;pointer-events:auto;background:#2a3344;color:#fff;border:0;border-radius:4px;padding:6px 10px">≡</button>' : ''}`;
  document.body.appendChild(ui);
  function hintOff() { ui.querySelector('#cx-hint').style.opacity = '0'; }
  if (PLAYTEST) ui.querySelector('#cx-pt').onclick = () => showSummary(log);

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    [camera, pick].forEach(c => { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); });
    defaultShot(shot);
    snowU.uScale.value = innerHeight * dpr * camera.projectionMatrix.elements[5] / 2;
  }
  addEventListener('resize', resize); resize();
  defaultShot(shot); cam.pos.copy(shot.pos); cam.look.copy(shot.look);

  // ---------- 主循环 ----------
  let last = performance.now(), T = 0;
  const base = [.07, .075, .095];
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; T += dt;
    log.tick(dt, { down: gesture, operable: !busy });
    if (finT >= 0) finT += dt;

    // 灯笼：吸附时跳到窗后
    const S = lg.S, tgt = V(S.snap ? S.snap.lampDir : S.lampDir).multiplyScalar(LAMP_R);
    if (finT >= 0) tgt.set(0, LAMP_R, 0);
    ['x', 'y', 'z'].forEach(k => { lampPos[k] = approach(lampPos[k], tgt[k], S.snap ? 14 : 30, dt); });
    if (lampPos.length() < .5) lampPos.copy(tgt);
    lamp.position.copy(lampPos);
    halo.scale.setScalar(.42 + (S.snap ? .1 + .03 * Math.sin(T * 5) : 0) + (finT >= 0 ? .4 * ease(finT / 2) : 0));
    WINDOWS.forEach(w => { const wm = winMeshes.get(w.id); const thin = busy || (camMode === 'beam' && camW === w && !gesture);   // 镜头要穿过这扇窗看时，窗变淡
    wm.mat.opacity = thin ? .1 : S.snap === w || S.live === w ? 1 : .62; wm.g.children[0].material.opacity = thin ? .12 : .75; });
    lamp.visible = !(busy || (camMode === 'beam' && !gesture)) || finT >= 0;

    // 雪：光道里亮，记住的光道淡淡留着，两条都照到的地方闪（预告会结玻璃）
    setLive(finT >= 0 ? null : S.snap); setMem(S.mem);
    const lc = liveW ? liveW.col : null, mc = memW ? memW.col : null, cross = liveW && memW && liveW !== memW;
    const pulse = .75 + .25 * Math.sin(T * 7);
    for (let i = 0; i < N; i++) {
      let r = base[0], g = base[1], b = base[2];
      if (gone[i]) { r = g = b = 0; }
      else if (cross && live[i] && mem[i]) { r = 1.3 * pulse; g = 1.2 * pulse; b = .95 * pulse; }
      else {
        if (mem[i] && mc) { r += mc[0] * .28; g += mc[1] * .28; b += mc[2] * .28; }
        if (live[i] && lc) { const k = gesture ? .9 : .45; r += lc[0] * k; g += lc[1] * k; b += lc[2] * k; }
      }
      scol[i * 3] = r; scol[i * 3 + 1] = g; scol[i * 3 + 2] = b;
    }
    sg.attributes.color.needsUpdate = true;

    crystals.forEach(cr => updCrystal(cr, dt));

    // ---- 镜头 ----
    if (busy) {
      // 结玻璃：先顺着这一条光道看（像这扇窗），再绕过去顺着上一条看（像那扇窗）——它是立体的
      busy.t += dt;
      const { cr } = busy, look = new THREE.Vector3(...cr.m);
      const y0 = yawOf(cr.c.b); let y1 = yawOf(cr.c.a); while (y1 - y0 > Math.PI) y1 -= 2 * Math.PI; while (y1 - y0 < -Math.PI) y1 += 2 * Math.PI;
      const u = ease((busy.t - .7) / 2.0);
      const d = cr.c.kind === 'star' ? 1.4 : 2.3;
      orbitShot(shot, look, y0 + (y1 - y0) * u, .12, d);
      if (busy.t > REVEAL_END + .9) { busy = null; camMode = 'show'; camT = 0; }
    } else if (finT >= 0) orbitShot(shot, new THREE.Vector3(0, .5, 0), .35 * Math.sin(finT * .25), .25, fit(1.0, .85));
    else if (camMode === 'hold') { shot.pos.copy(hold.pos); shot.look.copy(hold.look); }
    else if (camMode === 'beam' && camW) beamShot(shot, camW);
    else if (camMode === 'show') orbitShot(shot, new THREE.Vector3(0, treeTop ? (treeTop + .1) / 2 : .4, 0), .12, .2, fit(.85, .7));
    else defaultShot(shot);
    camT += dt;
    if ((camMode === 'beam' && camT > 2.4) || (camMode === 'show' && camT > 3)) camMode = 'default';
    const rate = busy ? 4 : gesture ? 6 : 2.4;
    ['x', 'y', 'z'].forEach(k => { cam.pos[k] = approach(cam.pos[k], shot.pos[k], rate, dt); cam.look[k] = approach(cam.look[k], shot.look[k], rate, dt); });
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    ui.querySelector('#cx-end').style.opacity = finT > 2.5 ? '1' : '0';
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  // 只用于截图核对，不用于试玩
  window.__cx = {
    lg, camera, get busy() { return busy; },
    screen: () => Object.fromEntries(WINDOWS.map(w => { const v = V(w.lamp).project(camera); return [w.id, [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]]; })),
  };
}
