// 第 5 关新玩法验证白盒（交叉成形 · 叠树）。入口：?cross（&playtest 显示试玩记录）
// 验证：灯的远近决定光道粗细、交叉结出的层会叠起来、宽的压在窄的上面会倒——这条推理链玩家能不能自己走通。不做美术。
import * as THREE from 'three';
import { approach } from './geom.js';
import { createLogicX, WINDOWS, SHAPES, VOX, LAMP_R, inBeam } from './logicX.js';
import { createSfx } from './sfx.js';
import { createDeer } from './deer.js';
import { createLog, showSummary } from '../greybox/log.js';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const V = a => new THREE.Vector3(a[0], a[1], a[2]);
const SNAP_PX = 46;          // 手指离灯位多近（屏幕像素）就吸过去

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
  const pick = new THREE.PerspectiveCamera(50, 1, .02, 40);   // 按下时冻结的镜头：拖动按它算
  const sfx = createSfx();
  const log = createLog(); log.begin(552, '5 叠树（验证）');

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

  // 冰面正中空着一圈：那里本该有棵树。圈的大小正好是最大的一层，暗示"从最大的开始"
  const spot = new THREE.Group(); scene.add(spot);
  const spotDisk = new THREE.Mesh(new THREE.CircleGeometry(.5, 48), new THREE.MeshBasicMaterial({ color: 0x0e1622, transparent: true, opacity: .8 }));
  spotDisk.rotation.x = -Math.PI / 2; spotDisk.position.y = .002; spot.add(spotDisk);
  const spotRing = new THREE.Mesh(new THREE.TorusGeometry(.5, .012, 6, 64), new THREE.MeshLambertMaterial({ color: 0xcfe0ff, emissive: 0x334466, transparent: true, opacity: .7 }));
  spotRing.rotation.x = Math.PI / 2; spotRing.position.y = .01; spot.add(spotRing);
  // 鹿站在圈边上，看着空着的地方；结出东西时跳一下，倒了吓一跳
  const deerHold = new THREE.Group(); deerHold.position.set(.5, 0, .5); deerHold.rotation.y = Math.PI * .75; deerHold.scale.setScalar(.24); scene.add(deerHold);
  const deer = createDeer(); deerHold.add(deer.root);
  const deerSt = { hop: 0, startle: 0, look: 0 };

  const winMeshes = new Map();
  WINDOWS.forEach(w => {
    const g = new THREE.Group();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(w.right), V(w.up), V(w.a).negate()));
    g.position.copy(V(w.c)).addScaledVector(V(w.a), -.004);
    const VS = w.s * 1.6;   // 窗画得比光学上的大一点，手机上才看得见、点得到
    const back = new THREE.Mesh(new THREE.CircleGeometry(VS * 1.35, 40), new THREE.MeshBasicMaterial({ color: 0x14204a, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
    g.add(back);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...w.col), transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false });
    SHAPES[w.shape].forEach(poly => {
      const me = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(poly.map(([u, v]) => new THREE.Vector2(u * VS, v * VS)))), mat); me.position.z = .001; g.add(me);
    });
    scene.add(g);
    // 窗后的灯位：吸过去时才显示（一条细线和几个小点）
    const rail = new THREE.Group(); rail.visible = false;
    const far = w.spots[w.spots.length - 1];
    rail.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(w.c), V(far).addScaledVector(V(w.a), -.06)]), new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .35 })));
    const dots = w.spots.map(s => { const d = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .7 })); d.position.copy(V(s)); rail.add(d); return d; });
    scene.add(rail);
    winMeshes.set(w.id, { g, mat, back: back.material, rail, dots });
  });

  // ---------- 灯笼 ----------
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,190,110,.55)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const lamp = new THREE.Group();
  lamp.add(new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.setScalar(.36); lamp.add(halo); scene.add(lamp);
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
  const keyOf = b => b ? b.w.id + ':' + b.d : '';
  let liveK = '', memK = '', liveB = null, memB = null;
  function setLive(b) { const k = keyOf(b); if (k === liveK) return; liveK = k; liveB = b; for (let i = 0; i < N; i++) live[i] = b && inBeam(b.w, b.d, P(i)) ? 1 : 0; }
  function setMem(b) { const k = keyOf(b); if (k === memK) return; memK = k; memB = b; for (let i = 0; i < N; i++) mem[i] = b && inBeam(b.w, b.d, P(i)) ? 1 : 0; }

  // ---------- 结出来的玻璃 ----------
  const crystals = new Map();      // piece.id → 画面
  const boxGeo = new THREE.BoxGeometry(VOX * .9, VOX * .9, VOX * .9);
  const hash = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
  const dummy = new THREE.Object3D();
  let firstReveal = true, finT = -1;
  function makeCrystal(pc, fall) {
    const n = pc.vox.length, m = pc.m;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x000000 });
    const mesh = new THREE.InstancedMesh(boxGeo, mat, n); mesh.frustumCulled = false;
    const ca = new THREE.Color(...pc.a.w.col), cb = new THREE.Color(...pc.b.w.col), tmp = new THREE.Color();
    const dist = new Float32Array(n); let maxD = 0;
    pc.vox.forEach((p, i) => {
      const h = hash(Math.floor(p[0] * 9), Math.floor(p[1] * 9), Math.floor(p[2] * 9));
      tmp.copy(h < .5 ? ca : cb).multiplyScalar(.75 + .45 * hash(Math.floor(p[0] * 20), Math.floor(p[1] * 20), Math.floor(p[2] * 20)));
      mesh.setColorAt(i, tmp);
      dist[i] = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]); maxD = Math.max(maxD, dist[i]);
    });
    const g = new THREE.Group(); g.position.set(...m); g.add(mesh); scene.add(g);
    // 交集里的雪没了（倒下摔碎时还回去）
    const took = [];
    for (let i = 0; i < N; i++) if (!gone[i] && inBeam(pc.a.w, pc.a.d, P(i)) && inBeam(pc.b.w, pc.b.d, P(i))) { gone[i] = 1; took.push(i); }
    const to = new THREE.Vector3(0, pc.y - (pc.minY - m[1]), 0);
    const cr = { pc, g, mesh, mat, dist, maxD, t: 0, from: g.position.clone(), to, took, fall, tip: null, landAt: 0 };
    crystals.set(pc.id, cr);
    return cr;
  }
  function updCrystal(cr, dt) {
    cr.t += dt;
    const grow = cr.t / .8;
    if (grow < 1.3) {
      cr.pc.vox.forEach((p, i) => {
        const k = ease((grow - cr.dist[i] / cr.maxD * .6) / .4);
        dummy.position.set(p[0] - cr.pc.m[0], p[1] - cr.pc.m[1], p[2] - cr.pc.m[2]); dummy.scale.setScalar(Math.max(.001, k)); dummy.updateMatrix(); cr.mesh.setMatrixAt(i, dummy.matrix);
      });
      cr.mesh.instanceMatrix.needsUpdate = true;
      cr.mesh.computeBoundingSphere();      // 点那一摞要用到（成形过程中大小一直在变）
    }
    // 先在空中成形（第一次要绕一圈看清它是立体的），再落下去
    const u = cr.t < cr.landAt ? 0 : Math.min(1, (cr.t - cr.landAt) / .55);
    cr.g.position.lerpVectors(cr.from, cr.to, u * u);
    if (cr.tip) {
      // 倒下：往一边歪、飞散、消失
      cr.tip.t += dt; const k = ease(cr.tip.t / .9);
      cr.g.rotation.z = cr.tip.dir * k * 1.3; cr.g.position.x = cr.to.x + cr.tip.dir * k * .45; cr.g.position.y = cr.to.y - k * k * .3;
      cr.g.scale.setScalar(1 - .25 * k);
      if (cr.tip.t > 1.1) { scene.remove(cr.g); cr.mesh.dispose(); cr.took.forEach(i => { gone[i] = 0; }); crystals.delete(cr.pc.id); }
    } else if (cr.wob > 0) { cr.wob -= dt; cr.g.rotation.z = Math.sin(cr.wob * 22) * .06 * cr.wob; }
    cr.mat.emissive.setScalar(.12 + Math.max(0, .35 * (1 - cr.t / 1.6)) + (finT >= 0 ? .3 * ease(finT / 2) : 0));
  }

  // ---------- 规则 ----------
  let busy = null;           // 结玻璃、倒下的过场（不能操作）
  let pendingTopple = null;
  const lg = createLogicX({
    log, fx: {
      snap: sn => sfx.pluck((WINDOWS.indexOf(sn.w) * 2 + sn.k) % 7, .18),
      beam: () => sfx.silk(),
      crystal: (pc, fall) => {
        sfx.crackle(7); [0, 2, 4].forEach((k, i) => setTimeout(() => sfx.pluck((pc.size * 2 + k) % 7, .3), 120 + i * 90));
        const cr = makeCrystal(pc, fall);
        const reveal = firstReveal && pc.kind === 'tier'; if (reveal) firstReveal = false;
        cr.landAt = reveal ? 2.9 : 1.0;
        busy = { cr, t: 0, reveal, end: cr.landAt + .7 };
        setTimeout(() => { sfx.bump(); if (!fall) deerSt.hop = 1; }, (cr.landAt + .5) * 1000);
      },
      topple: (gone, why) => { pendingTopple = { gone, why }; },
      done: () => { log.finish(); log.save(); setTimeout(() => { finT = 0; sfx.swell(); sfx.wick(1.3); }, 1800); },
    },
  });
  function startTopple(gone) {
    const dir = Math.random() < .5 ? -1 : 1;
    gone.forEach((pc, i) => { const cr = crystals.get(pc.id); if (cr) { cr.tip = { t: -i * .08, dir }; cr.wob = 0; } });
    sfx.crackle(14); setTimeout(() => sfx.crackle(10), 300); sfx.splash(); deerSt.startle = 1;
    busy = { t: 0, topple: true, end: 1.6 };
  }

  // ---------- 镜头 ----------
  const fit = (hw, hh) => { const t2 = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); return Math.max(hh / t2, hw / (t2 * camera.aspect)); };
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  function orbitShot(out, look, yaw, pitch, d) { out.look.copy(look); out.pos.set(look.x + Math.sin(yaw) * Math.cos(pitch) * d, look.y + Math.sin(pitch) * d, look.z + Math.cos(yaw) * Math.cos(pitch) * d); return out; }
  const defaultShot = out => orbitShot(out, new THREE.Vector3(0, .42, 0), 0, .28, fit(1.28, .95));
  const yawOf = w => Math.atan2(-w.a[0], -w.a[2]);
  // 站在灯的位置往里看：光道正好和窗上的图形重合（窗这时变淡）
  const beamShot = (out, b) => { const L = V(b.w.c).addScaledVector(V(b.w.a), -b.d); out.look.copy(V(b.w.h)); out.pos.copy(L).addScaledVector(V(b.w.a), -.4); return out; };
  const stackTop = () => { const st = lg.S.stack, t = st[st.length - 1]; return t ? t.y + t.h : 0; };
  const stackShot = out => { const top = Math.max(.35, stackTop()); return orbitShot(out, new THREE.Vector3(0, top * .5, 0), .12, .22, fit(.7, top * .5 + .2)); };
  let camMode = 'default', camB = null, camT = 0;
  const hold = { pos: new THREE.Vector3(), look: new THREE.Vector3() };

  // ---------- 输入：手指直接拖着灯笼；靠近窗后的灯位就吸过去 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let gesture = false;
  const toScreen = p => { const v = V(p).project(pick); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z]; };
  // 吸附：手指靠近一扇窗就吸住；吸住以后像拉一根线——手指离窗越远，灯离窗越远（光道越细），拉太远就脱开
  function snapAt(e, sticky = true) {
    const cur = sticky ? lg.S.snap : null;    // 只在一次拖动之内“拉住”；新按下的手指不接着上一次
    let best = null, bd = SNAP_PX;
    WINDOWS.forEach(w => { const [x, y, z] = toScreen(w.c); if (z > 1) return; const d = Math.hypot(x - e.clientX, y - e.clientY); if (d < bd) { bd = d; best = { w, k: 0 }; } });
    if (best && cur && best.w !== cur.w && bd < SNAP_PX * .7) return best;     // 手指压到了另一扇窗上
    if (cur && cur.w.spots.length > 1) {
      const [x, y] = toScreen(cur.w.c), r = Math.hypot(x - e.clientX, y - e.clientY);
      // 三档：贴着窗 → 近，往外拉一段 → 中，再拉远 → 远
      if (r < SNAP_PX * 3) return { w: cur.w, k: r < SNAP_PX ? 0 : r < SNAP_PX * 1.9 ? 1 : 2 };
    }
    if (cur && best && best.w === cur.w) return cur;
    return best;
  }
  function dirAt(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, pick);
    const o = ray.ray.origin, d = ray.ray.direction, R = LAMP_R;
    const b = o.dot(d), c = o.lengthSq() - R * R, disc = b * b - c;
    let p;
    if (disc < 0) p = o.clone().addScaledVector(d, -b);
    else {
      const p1 = o.clone().addScaledVector(d, -b - Math.sqrt(disc)), p2 = o.clone().addScaledVector(d, -b + Math.sqrt(disc));
      const cur = lampPos.clone();
      p = p1.distanceTo(cur) <= p2.distanceTo(cur) ? p1 : p2;
    }
    p.normalize();
    if (p.y < .08) { const h = Math.hypot(p.x, p.z) || 1, k = Math.sqrt(1 - .08 * .08) / h; p.set(p.x * k, .08, p.z * k); }
    return [p.x, p.y, p.z];
  }
  const move = (e, sticky = true) => lg.drag(dirAt(e), snapAt(e, sticky));
  cv.addEventListener('pointerdown', e => {
    sfx.unlock();
    if (busy || finT >= 0) return;
    pick.position.copy(camera.position); pick.quaternion.copy(camera.quaternion); pick.updateMatrixWorld();
    // 点到叠起来的那一摞：推倒重来
    if (!snapAt(e, false) && lg.S.stack.length) {
      ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, pick);
      const meshes = [...crystals.values()].map(c => c.mesh);
      if (ray.intersectObjects(meshes, false).length) { lg.topple('poke'); return; }
    }
    try { cv.setPointerCapture(e.pointerId); } catch { /* 指针已经不在了 */ }
    gesture = true; camMode = 'hold'; hold.pos.copy(cam.pos); hold.look.copy(cam.look); hintOff();
    move(e, false);
  });
  cv.addEventListener('pointermove', e => { if (gesture) move(e); });
  const end = () => {
    if (!gesture) return; gesture = false;
    const sn = lg.S.snap;
    lg.release();
    if (sn && !busy) { camMode = 'beam'; camB = { w: sn.w, d: sn.w.dists[sn.k] }; camT = 0; } else if (!busy) camMode = 'default';
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  // ---------- 界面 ----------
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:15px/1.5 system-ui,sans-serif;color:#dfe6f2';
  ui.innerHTML = `<div id="cx-hint" style="position:absolute;top:9%;left:0;right:0;text-align:center;opacity:.85;transition:opacity 1s">拖动玻璃外的灯</div>
    <div id="cx-end" style="position:absolute;bottom:12%;left:0;right:0;text-align:center;opacity:0;transition:opacity 1.5s">验证版到这里结束</div>
    ${PLAYTEST ? '<button id="cx-pt" style="position:absolute;top:12px;right:12px;pointer-events:auto;background:#2a3344;color:#fff;border:0;border-radius:4px;padding:6px 10px">≡</button>' : ''}`;
  document.body.appendChild(ui);
  function hintOff() { ui.querySelector('#cx-hint').style.opacity = '0'; }
  if (PLAYTEST) ui.querySelector('#cx-pt').onclick = () => showSummary(log);

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    [camera, pick].forEach(c => { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); });
    snowU.uScale.value = innerHeight * dpr * camera.projectionMatrix.elements[5] / 2;
  }
  addEventListener('resize', resize); resize();
  defaultShot(shot); cam.pos.copy(shot.pos); cam.look.copy(shot.look);
  pick.position.copy(shot.pos); pick.lookAt(shot.look); pick.updateMatrixWorld();
  lampPos.copy(V(lg.S.lampDir).multiplyScalar(LAMP_R));

  // ---------- 主循环 ----------
  let last = performance.now(), T = 0;
  const base = [.07, .075, .095];
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; T += dt;
    log.tick(dt, { down: gesture, operable: !busy });
    if (finT >= 0) finT += dt;

    // 灯笼：吸附时跳到窗后的灯位
    const S = lg.S, sn = S.snap;
    const tgt = sn ? V(sn.w.spots[sn.k]) : V(S.lampDir).multiplyScalar(LAMP_R);
    if (finT >= 0) tgt.set(0, LAMP_R, 0);
    ['x', 'y', 'z'].forEach(k => { lampPos[k] = approach(lampPos[k], tgt[k], sn ? 16 : 30, dt); });
    lamp.position.copy(lampPos);
    halo.scale.setScalar(.36 + (sn ? .08 + .03 * Math.sin(T * 5) : 0) + (finT >= 0 ? .4 * ease(finT / 2) : 0));
    WINDOWS.forEach(w => {
      const wm = winMeshes.get(w.id), thin = busy || (camMode === 'beam' && camB && camB.w === w && !gesture);
      wm.mat.opacity = thin ? .1 : sn && sn.w === w ? 1 : .62; wm.back.opacity = thin ? .12 : .75;
      wm.rail.visible = !!(gesture && sn && sn.w === w && w.spots.length > 1);
      if (wm.rail.visible) wm.dots.forEach((d, k) => d.scale.setScalar(k === sn.k ? 1.6 : .8));
    });
    lamp.visible = !(busy || (camMode === 'beam' && !gesture)) || finT >= 0;

    // 雪：光道里亮，记住的光道淡淡留着，两条都照到的地方闪（预告会结玻璃）
    setLive(finT >= 0 ? null : sn ? { w: sn.w, d: sn.w.dists[sn.k] } : (camMode === 'beam' ? camB : null)); setMem(S.mem);
    const lc = liveB ? liveB.w.col : null, mc = memB ? memB.w.col : null, cross = liveB && memB && liveB.w !== memB.w && liveB.w.shape === memB.w.shape;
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

    [...crystals.values()].forEach(cr => updCrystal(cr, dt));
    // 空位的圈：有东西压上去就淡掉
    spotRing.material.opacity = approach(spotRing.material.opacity, lg.S.stack.length ? .08 : .45 + .25 * Math.sin(T * 1.6), 3, dt);
    spotDisk.material.opacity = approach(spotDisk.material.opacity, lg.S.stack.length ? 0 : .8, 3, dt);
    // 鹿
    deerSt.hop = Math.max(0, deerSt.hop - dt * 1.6); deerSt.startle = Math.max(0, deerSt.startle - dt * 1.2);
    deerHold.position.set(.5 + deerSt.startle * .12, 0, .5 + deerSt.startle * .12);
    deer.update(dt, { moving: deerSt.startle > .3, walk: T * 6, face: 1, why: lg.S.stack.length ? null : 'dark', hop: Math.sin(deerSt.hop * Math.PI) * .25, lookAtCam: finT >= 0 ? .8 : 0 }, T);

    // ---- 镜头 ----
    if (busy) {
      busy.t += dt;
      if (busy.reveal) {
        // 第一次结出：先顺着这一条光道看，再绕过去顺着上一条看——它是立体的
        const { cr } = busy, look = new THREE.Vector3(...cr.pc.m);
        const y0 = yawOf(cr.pc.b.w); let y1 = yawOf(cr.pc.a.w); while (y1 - y0 > Math.PI) y1 -= 2 * Math.PI; while (y1 - y0 < -Math.PI) y1 += 2 * Math.PI;
        if (busy.t < cr.landAt) orbitShot(shot, look, y0 + (y1 - y0) * ease((busy.t - .6) / 2.0), .12, 2.1);
        else stackShot(shot);
      } else stackShot(shot);
      if (busy.t > busy.end) {
        const was = busy; busy = null; camMode = 'show'; camT = 0;
        if (was.wait) startTopple(was.wait.gone);              // 晃够了，倒
        else {
          if (was.cr && was.cr.fall) was.cr.wob = .7;          // 压不住：先晃一晃
          if (pendingTopple) { const pt = pendingTopple; pendingTopple = null; if (pt.why === 'wide') busy = { t: 0, end: .7, wait: pt }; else startTopple(pt.gone); }
        }
      }
    } else if (pendingTopple) { const pt = pendingTopple; pendingTopple = null; startTopple(pt.gone); }
    if (busy) { /* 镜头已在上面设好 */ }
    else if (finT >= 0) orbitShot(shot, new THREE.Vector3(0, .38, 0), .35 * Math.sin(finT * .25), .25, fit(.85, .7));
    else if (camMode === 'hold') { shot.pos.copy(hold.pos); shot.look.copy(hold.look); }
    else if (camMode === 'beam' && camB) beamShot(shot, camB);
    else if (camMode === 'show') stackShot(shot);
    else defaultShot(shot);
    camT += dt;
    if ((camMode === 'beam' && camT > 2.4) || (camMode === 'show' && camT > 2.6)) camMode = 'default';
    const rate = busy ? 4 : gesture ? 6 : 2.4;
    ['x', 'y', 'z'].forEach(k => { cam.pos[k] = approach(cam.pos[k], shot.pos[k], rate, dt); cam.look[k] = approach(cam.look[k], shot.look[k], rate, dt); });
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    ui.querySelector('#cx-end').style.opacity = finT > 2.5 ? '1' : '0';
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  // 只用于截图核对，不用于试玩
  window.__cx = {
    lg, camera, log, crystals, get busy() { return busy; }, get camMode() { return camMode; },
    screen: () => Object.fromEntries(WINDOWS.flatMap(w => w.spots.map((s, k) => { const v = V(s).project(camera); return [w.id + k, [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]]; }))),
  };
}
