// 垂直切片入口：?slice（可加 &seg=1..4 直接进某段；&playtest 显示试玩记录）
// 一段连续的体验：灯笼特写 → 拉出房间 → 推向窗台上的雪景球 → 第 3 关 → （落雪换景）→ 第 4 关三段 → 镜头退出球外，灯笼沿窗台走向彩色玻璃钟罩（第 5 关）。
import { showIntro } from './intro.js';
import * as THREE from 'three';
import { save as saveProgress } from '../progress.js';
import { ICONS, ICON_BTN, ICON_INK, ICON_GOLD, onTap } from '../icons.js';
import { tipBox } from './tipui.js';
import { X, Y, dx, dy, clamp, approach, C, R } from './geom.js';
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
  { name: '4-2 倾斜·吊桥', kind: 4, stage: 1 },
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
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // three r187 第一次画阴影时会把 PCFSoft 自己换成 PCF：直接写 PCF，预热编出来的着色器才对得上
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

  // ---------- 第 4 关换段：旧一段的东西化成雪粒落下，新一段的从雪地里拔起来 ----------
  // 每件东西包一层"压扁用"的 Group（y 方向绕地面缩放），不碰它自己的变换，规则每帧照样摆它。
  // 雪粒用的是球里飘雪同一段着色器（同一个程序，不用另外编译）。
  const GN = 3000, gPos = new Float32Array(GN * 3), gVel = new Float32Array(GN * 3), gA = new Float32Array(GN), gWait = new Float32Array(GN), gSrc = new Array(GN);
  const ggeo = new THREE.BufferGeometry(); ggeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3)); ggeo.setAttribute('aA', new THREE.BufferAttribute(gA, 1));
  const gmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPix: { value: 1 } }, vertexShader: interior.fmat.vertexShader, fragmentShader: interior.fmat.fragmentShader });
  const grains = new THREE.Points(ggeo, gmat); grains.frustumCulled = false; grains.visible = false; interior.inner.add(grains);
  let gi = 0, gLive = 0;
  const gV = new THREE.Vector3();
  // 从一件东西身上取一些顶点，排队：到时间就从它当时的位置落下
  function crumbleGrains(item, t0, dur) {
    let n = 0;
    const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    item.meshes.forEach(m => {
      if (!shown(m)) return;   // 毛毡的那套还藏着
      const pa = m.geometry.attributes.position; if (!pa) return;
      const k = m.userData.parts ? m.userData.parts.reduce((a, c) => a + Math.min(item.per, c), 0) : Math.min(item.per, pa.count);   // 并过的网格按原来一块块算
      for (let q = 0; q < k; q++) {
        const i = gi++ % GN, v = Math.floor(Math.random() * pa.count);
        gSrc[i] = { m, x: pa.getX(v), y: pa.getY(v), z: pa.getZ(v) }; gWait[i] = t0 + Math.random() * dur; gA[i] = 0; n++;
      }
    });
    gLive += n; grains.visible = true;
  }
  // 新的东西从雪里拔起来时，脚下溅起一圈雪
  function sprayGrains(x, z, w, n) {
    for (let q = 0; q < n; q++) {
      const i = gi++ % GN; gSrc[i] = null; gWait[i] = 0;
      gPos[i * 3] = x + (Math.random() - .5) * w; gPos[i * 3 + 1] = FLOOR_Y + .01; gPos[i * 3 + 2] = z + (Math.random() - .5) * .3;
      gVel[i * 3] = (Math.random() - .5) * .35; gVel[i * 3 + 1] = .35 + Math.random() * .45; gVel[i * 3 + 2] = (Math.random() - .5) * .35; gA[i] = .95;
    }
    gLive += n; grains.visible = true;
  }
  function updateGrains(dt, tNow) {
    if (!grains.visible) return;
    let alive = 0;
    interior.inner.updateMatrixWorld(true);
    for (let i = 0; i < GN; i++) {
      const j = i * 3;
      if (gSrc[i] && tNow >= gWait[i]) {   // 从东西身上脱落：先算出它此刻在球里的位置
        const S0 = gSrc[i]; gV.set(S0.x, S0.y, S0.z).applyMatrix4(S0.m.matrixWorld); interior.inner.worldToLocal(gV);
        gPos[j] = gV.x; gPos[j + 1] = gV.y; gPos[j + 2] = gV.z;
        gVel[j] = (Math.random() - .5) * .12; gVel[j + 1] = Math.random() * .1; gVel[j + 2] = (Math.random() - .5) * .12; gA[i] = .95; gSrc[i] = null;
      }
      if (gSrc[i]) { alive++; continue; }
      if (gA[i] <= 0) continue;
      alive++;
      if (gPos[j + 1] > FLOOR_Y + .004) {
        gVel[j + 1] -= 1.1 * dt; gVel[j] *= 1 - dt * 1.5; gVel[j + 2] *= 1 - dt * 1.5; gVel[j + 1] *= 1 - dt * .8;
        gPos[j] += gVel[j] * dt; gPos[j + 1] += gVel[j + 1] * dt; gPos[j + 2] += gVel[j + 2] * dt;
        const r2 = gPos[j] * gPos[j] + gPos[j + 2] * gPos[j + 2]; if (r2 > .8) { const k = Math.sqrt(.8 / r2); gPos[j] *= k; gPos[j + 2] *= k; }
      } else { gPos[j + 1] = FLOOR_Y + .004; gA[i] = Math.max(0, gA[i] - dt * .7); }   // 落到雪地上，慢慢融进去
    }
    ggeo.attributes.position.needsUpdate = true; ggeo.attributes.aA.needsUpdate = true;
    if (!alive) grains.visible = false;
  }
  // 给一件东西包一层压扁用的 Group（插在它和原来的父节点之间，它自己的变换不动）
  function wrapItem(c, per, extra = {}) {
    const parent = c.parent, w = new THREE.Group(); parent.add(w); w.add(c);
    const box = new THREE.Box3().setFromObject(c), wide = box.max.x - box.min.x > 1.2;
    const meshes = []; c.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });
    let hasLight = false; c.traverse(o => { if (o.isLight) hasLight = true; });
    return { hasLight, w, x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, wx: Math.min(.4, box.max.x - box.min.x), wide, meshes, per, s: 1, began: false, ...extra };
  }
  // 球里跨段的布景（树、小屋、旋转塔、背后一圈剪影）：第 3 关 → 第 4 关时也化雪、再以毛毡的样子拔起来
  function wrapInterior() {
    if (interior._sq) return interior._sq;
    const list = [wrapItem(interior.band, 60, { wide: false, x: 0 }), ...interior.firs.map(f => wrapItem(f.group, 160)), wrapItem(interior.cabin.group, 200), wrapItem(interior.pyramid.group, 220)];
    return interior._sq = list;
  }
  // 把一段的东西逐件包起来；地面和粉雪是整片的（一起压平/鼓起），其余按左右位置错开
  function wrapDio(d) {
    if (d._sq) return d._sq;
    const items = [];
    [...d.group.children].forEach(c => {
      if (c === d.deer.root) { const w = new THREE.Group(); d.group.add(w); w.add(c); d._deerW = w; return; }   // 鹿不化成雪、不沉进雪里：只跟着脚下的雪地一起降下/升起
      if (c.isPoints || (c.isMesh && c.material && c.material.transparent && c.material.depthWrite === false && c.geometry.type === 'SphereGeometry')) return;   // 雪沫、提示光
      const w = new THREE.Group(); d.group.add(w); w.add(c);
      const box = new THREE.Box3().setFromObject(c), wide = box.max.x - box.min.x > 1.2;
      const meshes = []; c.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });
      const deer = false;   // 第一件是地面：整片压平/鼓起，不出雪粒
      const flat = !wide && box.max.y - box.min.y < .04;   // 湖面、冰面这种平的：从中心铺开 / 收拢
      if (flat) { const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2; w.position.set(cx, 0, cz); c.position.x -= cx; c.position.z -= cz; }
      items.push({ ground: !items.length, flat, w, x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, wx: Math.min(.4, box.max.x - box.min.x), wide, deer, meshes, per: deer || !items.length ? 0 : wide ? 120 : 220, s: 1, began: false });
    });
    return d._sq = items;
  }
  // 鹿站在地面上：地面压平多少，鹿就跟着降多少（本身不压扁）
  function rideDeer(d) { const w = d._deerW, g = d._sq && d._sq[0]; if (!w || !g) return; const y0 = d.deer.root.position.y; w.position.y = (y0 - FLOOR_Y) * (g.s - 1); }
  const sqSet = (it, s) => { it.s = s;
    if (it.flat) { const k = Math.max(.001, s); it.w.scale.set(k, 1, k); it.w.visible = s > .002; return; }
    it.w.scale.set(1 + (1 - s) * (it.wide ? 0 : .18), Math.max(.001, s), 1 + (1 - s) * (it.wide ? 0 : .18)); it.w.position.y = FLOOR_Y * (1 - s); it.w.visible = it.ground || it.wide || it.hasLight || s > .002;   // 地面压平了还是一片雪地
    if (it.hasLight && s <= .002) it.w.position.y -= .03;   // 带灯的（小屋）不能藏：灯数一变着色器就要重编，压平后塞到雪下面
  };
  const order = it => it.wide ? 0 : (it.x + 1) / 2;   // 0 左 → 1 右
  // 旧一段：从左到右一件件塌成雪粒（鹿不参与）；第 4 关换段从 1.6 秒开始，第 3 关 → 第 4 关东西多，从 1.0 秒开始、铺得更开
  function crumbleStep(items, t, b0 = 1.6, spread = .55) {
    items.forEach(it => {
      const t0 = it.wide ? 2.15 : b0 + order(it) * spread, dur = it.wide ? .8 : .75;
      if (!it.began && t >= t0) { it.began = true; if (it.per) crumbleGrains(it, t, dur * .8); }
      const u = clamp((t - t0) / dur, 0, 1);
      sqSet(it, 1 - ease(u));
    });
  }
  // 新一段：先是雪地鼓起来（3.05–3.8），再从左到右一件件拔出来，带一点回弹
  let lastFlump = -1;
  const riseS = u => u <= 0 ? 0 : u >= 1.6 ? 1 : 1 - Math.exp(-4.5 * u) * Math.cos(7 * u);
  function riseStep(items, t) {
    items.forEach(it => {
      const t0 = it.wide ? 3.05 : 3.5 + order(it) * .7, dur = it.wide ? .75 : .85;
      const u = (t - t0) / dur;
      if (!it.began && u > 0) { it.began = true; if (!it.wide) { sprayGrains(it.x, it.z, it.wx, 34); if (t - lastFlump > .16) { lastFlump = t; sfx.flump(); } } }
      sqSet(it, it.wide ? ease(clamp(u, 0, 1)) : riseS(u));
    });
  }

  // ---------- 状态 ----------
  let segI = clamp(opts.seg ?? ((+q.get('seg') || 1) - 1), 0, SEGS.length - 1);
  let lg = null, dio = null, mode = 'start', modeT = 0, hintN = 0, tb = null;
  let shakeTilt = 0, shakeT = 0, shakeVel = 0, everRocked = false, everTilted = false;
  const LAMP_HOME = { x: 195, y: 212 };   // 离球心约 258：温度 ≈ 0（暖要 < 246、冷要 > 273），天亮着
  let lampPos = { ...LAMP_HOME };
  let lampGlide = null, refill0 = 0;   // { from, t, dur }：灯滑回 LAMP_HOME
  function glideHome(from) {
    const d = Math.hypot(from.x - LAMP_HOME.x, from.y - LAMP_HOME.y);
    lampGlide = d > 2 ? { from: { ...from }, t: 0, dur: clamp(.8 + d / 260, .9, 1.7) } : null;
  }
  // 绕球心按角度和半径插值（直线会穿过球），先慢、中间快、最后轻轻落定
  function glideAt(k) {
    const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const f = lampGlide.from, a0 = Math.atan2(f.y - C.y, f.x - C.x), a1 = Math.atan2(LAMP_HOME.y - C.y, LAMP_HOME.x - C.x);
    let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const r0 = Math.hypot(f.x - C.x, f.y - C.y), r1 = Math.hypot(LAMP_HOME.x - C.x, LAMP_HOME.y - C.y);
    const a = a0 + da * e, r = Math.max(R + 20, r0 + (r1 - r0) * e + Math.sin(Math.PI * e) * 14);
    return { x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r };
  }
  // 业主（2026-12-08）：开场介绍要等转场结束、镜头停稳了再立刻出现（原来跟着点击一起出来，镜头还在飞）
  let introPending = false; const cardSoon = (d = .2) => { if (introPending) { introPending = false; showIntro('globe', { delay: d }); } };
  const dimEl = document.createElement('div'); dimEl.style.cssText = 'position:fixed;inset:0;background:#06080c;opacity:0;pointer-events:none;z-index:6';
  document.body.appendChild(dimEl); let dimA = 0;
  const tiltNow = () => lg && lg.W ? lg.W.tilt : shakeTilt;

  // 换段要新建下一段的规则和雪景模型（手机上要一两百毫秒）：转场刚开始、镜头还慢的时候先在后台建好，换段那一刻直接换上（不然正好卡在镜头最快的时候，看着一抽）
  function buildSeg(i) {
    const seg = SEGS[i];
    const fx = { freezeDone: () => sfx.freezeDone(), hop: () => sfx.hop(), refill: () => {}, bridgeDown: () => { sfx.bump(); sfx.flump(); }, splash: () => sfx.splash(), treeFall: () => sfx.treeFall(), bump: () => sfx.bump() };
    // 第 3 关是木雕彩漆的世界；摇一摇落雪之后，第 4 关换成羊毛毡与针织
    const style = seg.kind === 4 ? 'felt' : 'wood';
    let nl, nd;
    if (seg.kind === 3) { nl = createLogic3({ log, fx }); nd = buildDio3(); }
    else { nl = createLogic4({ log, fx }); nl.setStage(seg.stage); nd = buildDio4(nl.S, { style }); }
    return { i, lg: nl, dio: nd, style };
  }
  function startSeg(i, pre = null) {
    segI = i; saveProgress(i === 0 ? 'L3' : 'L4', i);
    if (dio) { interior.inner.remove(dio.group); dio.dispose(); }
    const seg = SEGS[i];
    log.begin(i + 1, seg.name);
    const b = pre && pre.i === i ? pre : buildSeg(i);
    interior.setStyle(b.style);
    lg = b.lg; dio = b.dio; dio.group.visible = true;
    // 业主（2026-12-08）：每进新的一段、每次重来，灯都回到同一个中性的位置（球正上方偏远：不冷不热，四段的开局都不受影响）。
    // 原来接着上一段的位置：上一段灯是太阳，下一段一开局冰就化了
    // 业主（2026-12-08）：复位不要一下跳过去，要一段先快后慢的动画：灯绕着球滑回去，滑的时候冷暖不起作用
    const from = { x: lampPos.x, y: lampPos.y }; lampPos = { ...LAMP_HOME };
    lg.L.x = lg.L.tx = from.x; lg.L.y = lg.L.ty = from.y; if (lg.W) lg.W.L0 = { ...LAMP_HOME };
    if (!lampGlide) glideHome(from);   // 换段时转场一开始就已经在滑了：接着滑，不从头来
    // 第三段（吊桥）：桥竖着时正挡在圣诞木塔前面，这一段把木塔往右后方挪开一点
    interior.pyramid.group.position.set(lg.S.bridge ? .84 : .6, FLOOR_Y, lg.S.bridge ? -.4 : -.46);
    interior.inner.add(dio.group);
    if (trans && trans.next >= 0) { wrapDio(dio).forEach(it => sqSet(it, 0)); if (trans.kind === 'wool') wrapInterior().forEach(it => { it.began = false; sqSet(it, 0); }); }
    hintN = 0; tb && tb.reset(); ballFocus = 0; segDots();
  }

  // 业主（2026-12-08）：第一段换第二段时镜头猛抽一下。量下来是换段那一帧要把新一段的 31 份模型数据和贴图一次传给显卡，
  // 那一帧画得特别慢（电脑上 18 毫秒、平时 1.5；手机上长得多），镜头随后一口气补上落下的距离。
  // 改成新一段在后台建好以后，每帧悄悄把其中几件画一下（只画屏幕角上 1 个像素、马上被正常画面盖掉），传显卡的活分摊到转场前半段的几十帧里
  const upCam = new THREE.PerspectiveCamera();   // 画在屏幕左下角 1 个像素里（不用离屏画布：那样着色器是另一个版本，又要现编），这一帧随后整屏清掉重画
  upCam.layers.set(7);
  // 换成毛毡世界的那一次（第一段 → 第二段），球里原有的树、小屋也要换成毛毡材质：这些材质第一次画同样慢，
  // 也一起分批先画：画的那一下临时换成下一段的样子，画完马上换回来（同一帧里，屏幕上看不到）
  function preUpload(g, style, cur) {
    if (!g.userData.up) {
      const list = [], grab = (root, skip) => root.traverseVisible(o => { if (skip && skip.some(k => k === o)) return; if ((o.isMesh || o.isPoints || o.isLine) && o.geometry) list.push([o, false]); });
      const vis = g.visible; g.visible = true; grab(g); g.visible = vis;
      if (style !== cur) { interior.setStyle(style); const n0 = list.length; grab(interior.inner, [g, dio && dio.group]); for (let k = n0; k < list.length; k++) list[k][1] = true; interior.setStyle(cur); }
      g.userData.up = { list, i: 0 }; interior.scene.traverse(o => { if (o.isLight) o.layers.enable(7); });
    }
    const u = g.userData.up; if (u.i >= u.list.length) return;
    const part = u.list.slice(u.i, u.i += 5), restyle = part.some(p => p[1]);
    if (restyle) interior.setStyle(style);
    part.forEach(([o]) => { o.layers.enable(7); o.userData.upVis = o.visible; o.visible = true; o.userData.upFc = o.frustumCulled; o.frustumCulled = false; });
    const vis = g.visible, au = renderer.shadowMap.autoUpdate, dv = dio && dio.group.visible;
    g.visible = true; if (dio && restyle) dio.group.visible = false; renderer.shadowMap.autoUpdate = false;
    upCam.position.copy(camera.position); upCam.quaternion.copy(camera.quaternion); upCam.fov = 170; upCam.near = .001; upCam.far = 100; upCam.updateProjectionMatrix();
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(interior.scene, upCam); renderer.setScissorTest(false);
    part.forEach(([o]) => { o.frustumCulled = o.userData.upFc; o.layers.disable(7); o.visible = o.userData.upVis; });
    g.visible = vis; if (dio) dio.group.visible = dv; renderer.shadowMap.autoUpdate = au;
    if (restyle) { const kn = interior.backdrop.material.uniforms.uKnit.value; interior.setStyle(cur); interior.backdrop.material.uniforms.uKnit.value = kn; }
  }

  // ---------- 镜头 ----------
  const cam = { pos: new THREE.Vector3(0, 1.6, 1), look: new THREE.Vector3(0, 1.5, 0), dPos: new THREE.Vector3(), dLook: new THREE.Vector3(), rate: 3, frozenAt: null };
  let blockedT = 0, ballFocus = 0;
  function gameShot(out) {
    const a = camera.aspect, v = THREE.MathUtils.degToRad(camera.fov);
    const t2 = Math.tan(v / 2);
    // 竖屏：让雪径（±0.95）几乎占满宽度，球的两侧可以稍微出画；横屏：上方留出灯笼的天空
    let dist = Math.max(1.6 / t2, 1.12 / (t2 * a));
    // 业主（2026-12-08，电脑上玩）：球顶离画面顶太近，灯往正上方举也离球心不够远，本想要月光却成了太阳。
    // 灯能举到的最高处 ≈ 画面顶往下一点（见 lampBounds）。要保证举到顶时离球心约 300（最冷是 289）：
    // 不够时球在画面里放低一点、镜头退开一点。竖屏手机本来就够高，不受影响
    const TOP = 318 / R, room = .9 * .95;
    let ly0 = .12;
    if (ly0 + room * t2 * dist < TOP) { ly0 = .26; dist = Math.max(dist, (TOP - ly0) / (room * t2)); }
    const deerX = lg ? X(lg.deer.x) : 0;
    const why = lg && lg.deer.why;
    const focus = why && blockedT > 1.5 ? .2 : 0;
    const sky = lg && (lg.S.sky || (lg.W && lg.W.sky));
    // 天幕很远时退开一点。原来过 250 一刀切（×1.04）：天幕正好在 250 上下时镜头会突然一挫（业主 2026-12-07：玻璃球第一段过关后跳一下）；改成 240–260 之间慢慢过渡
    if (sky) { const k = clamp((sky.d - 240) / 20, 0, 1); dist *= 1 + .04 * k * k * (3 - 2 * k); }
    dist *= 1 - focus * .4;
    let lx = deerX * .1 + (focus ? (deerX + .25 - deerX * .1) * focus : 0), ly = ly0 - focus * .2;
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
    sfx.unlock(); sfx.music(true, undefined, 3);   // 关卡背景音乐（已经在放就接着放；第几层乐器）
    if (mode === 'start') { mode = 'intro'; modeT = 0; document.querySelector('.sl-start').classList.add('gone'); setTimeout(() => sfx.ignite(), 350); introPending = segI === 0; return; }
    if (mode === 'intro') { if (modeT > .8) { mode = 'play'; modeT = 0; cardSoon(1); } return; }   // 点掉开场：镜头还要飞约一秒才到位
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
      // 业主：底座跟着手走（原来往右拖是球顶往右倒、按住的底座反而往左走，不顺手）
      const v = gesture.t0 - (e.clientX - gesture.sx) / Math.min(innerWidth, innerHeight) * 2.8;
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
  function setLamp(p) { if (!lg) return; lampGlide = null; lg.L.tx = dx(p.x); lg.L.ty = dy(p.y) - 40; lg.L.live = performance.now(); }   // live：手指正在拖，灯贴着手指走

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
    <div class="sl-tip"><span></span><button class="sl-tip-x" aria-label="关上提示">×</button></div>
    <div class="sl-hand"></div>
    <div class="sl-end"><div>垂直切片到这里结束</div><small>下一段：穹顶之下（还未制作）</small><button class="sl-again">从头再玩</button>${PLAYTEST ? '<button class="sl-sum">查看试玩记录</button>' : ''}</div>`;
  document.body.appendChild(ui);
  const $ = s => ui.querySelector(s);
  onTap($('.sl-reset'), () => { if (mode === 'play') { log.retry(); const keep = lampPos; startSeg(segI); } });
  tb = tipBox(ui, { tips: () => lg ? lg.tips() : [], log, skip: { can: () => mode === 'play' && !trans && !!lg && lg.skip.can(), go: () => lg.skip.go() } });
  if (PLAYTEST) $('.sl-pt').onclick = () => showSummary(log);
  $('.sl-again').onclick = () => { if (mode !== 'end') return; $('.sl-end').classList.remove('on'); interior.inner.remove(finale.group); mode = 'play'; lampPos = { x: 195, y: 212 }; startSeg(0); };
  if (PLAYTEST && $('.sl-sum')) $('.sl-sum').onclick = () => showSummary(log);
  function segDots() {
    $('.sl-dots').innerHTML = SEGS.map((s, i) => `<i class="${i === segI ? 'on' : i < segI ? 'past' : ''}" data-i="${i}"></i>`).join('');
    $('.sl-dots').querySelectorAll('i').forEach(el => el.onclick = () => { if (mode === 'play' || mode === 'end') { $('.sl-end').classList.remove('on'); interior.inner.remove(finale.group); mode = 'play'; log.save(); startSeg(+el.dataset.i); } });
  }

  // ---------- 换景（摇一摇，小世界换一副样子） ----------
  let trans = null;
  // 换段/换景都一样：旧的东西化成雪粒落下 → 3.0 秒换 → 新的从雪地里拔起来（鹿一直站着）
  //   第 3 关 → 第 4 关（木雕 → 羊毛毡）：球里跨段的树、小屋、旋转塔也一起化雪，再以毛毡的样子拔出来；天幕在换的前后慢慢织起来
  function beginTransition(next) {
    const wool = SEGS[segI].kind === 3 && SEGS[next].kind === 4;
    // 第 4 关内部（落雪换一段）放慢到 6 秒：镜头先跟着鹿，再升到球顶往下看雪落满，最后落到新一段的起点
    trans = { t: 0, next, swapped: false, kind: wool ? 'wool' : 'flurry', T: 6.0, puffs: 0, from: gameShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), deerX: lg ? X(lg.deer.x) : 0, stirred: 0 };
    mode = 'trans'; log.finish(); log.save(); sfx.swell();
    // 业主（2026-12-08）：转场时灯原来跟着镜头范围往下掉。过关这一刻灯就滑回原位，转场里一直停在那里
    if (lg) glideHome(lg.L);
  }
  // ---------- 交给第 5 关（同一个页面里接着走，声音和试玩记录也接着用） ----------
  let flashEl = null, alive = true;
  function handOff() {
    alive = false; mode = 'gone';
    removeEventListener('resize', resize);
    ui.remove(); cv.remove();
    [room.scene, interior.scene, glassScene].forEach(sc => sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); } }));
    renderer.dispose(); renderer.forceContextLoss();   // 立刻交还 WebGL 画布（Safari 不会马上回收）
    log.save();
    import('./cross.js').then(m => m.startCross({ arrive: true, sfx, log, flash: flashEl }));
  }
  function beginOutro() { trans = { t: 0, next: -1, swapped: false }; mode = 'outro'; log.finish(); log.save(); sfx.swell(); }

  // ---------- 主循环 ----------
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); interior.fmat.uniforms.uPix.value = renderer.getPixelRatio() * innerHeight / 800; gmat.uniforms.uPix.value = interior.fmat.uniforms.uPix.value; }
  addEventListener('resize', resize); resize();
  startSeg(segI);
  gameShot(cam); cam.pos.copy(cam.pos); introShot(0, cam);

  // ---------- 预热：后面要用的着色器现在一次编好 ----------
  // 手机上第一次画某种材质要现编译着色器，会卡一两秒：第 2 关交过来时（光幕还盖着）就把
  // 第 3 关、第 4 关的毛毡世界、换景的雪幕、结尾的冰湖都编好，再在光幕后面悄悄画一帧（传纹理、建阴影），
  // 然后光幕才散开。毛毡世界用一个临时搭的第 4 关来编，编完就拆掉（换景时照常现搭，只要几毫秒）。
  let ready = !ARRIVE;
  function warmUp() {
    const jobs = [renderer.compileAsync(room.scene, camera), renderer.compileAsync(glassScene, camera)];
    const style = SEGS[segI].kind === 4 ? 'felt' : 'wood';
    const tmp = { group: new THREE.Group(), parts: [] };   // 第 4 关三段各搭一个（第 3 段有毛线球，材质不一样）
    SEGS.filter(sg => sg.kind === 4).forEach(sg => { const l = createLogic4({ log: { state() {}, attempt() {}, begin() {} }, fx: {} }); l.setStage(sg.stage); const d = buildDio4(l.S, { style: 'felt' }); tmp.parts.push(d); tmp.group.add(d.group); });
    tmp.dispose = () => tmp.parts.forEach(d => d.dispose());
    // compile() 是同步收集材质的：在同一段代码里临时换上、编完马上换回，屏幕上看不到
    grains.visible = true; interior.inner.add(finale.group);
    jobs.push(renderer.compileAsync(interior.scene, camera));
    interior.setStyle(style === 'felt' ? 'wood' : 'felt'); if (dio) dio.group.visible = false; interior.inner.add(tmp.group); tmp.parts.forEach(d => d.warmShow(true));
    jobs.push(renderer.compileAsync(interior.scene, camera));
    interior.inner.remove(tmp.group); if (dio) dio.group.visible = true; interior.setStyle(style);
    interior.inner.remove(finale.group); grains.visible = false;
    tmp.dispose();
    return Promise.all(jobs);
  }
  const warmed = (async () => {
    const t0 = performance.now();
    try { await warmUp(); } catch (e) { console.warn('预热', e); }
    if (!ARRIVE) return;
    renderer.clear(); renderer.render(room.scene, camera); renderer.render(interior.scene, camera); renderer.render(glassScene, camera);   // 光幕后面先画一帧
    await new Promise(r => requestAnimationFrame(r));
    console.info('[预热] ' + Math.round(performance.now() - t0) + ' ms，光幕在 ' + Math.round(performance.now()) + ' 散开');
    ready = true; modeT = 0; last = performance.now();
  })();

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
    mode = 'arrive'; modeT = 0; arrive.on = true; segI === 0 || startSeg(0); introPending = true;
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
    arrive.on = false; mode = 'play'; modeT = 0; cardSoon();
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
  let benchHold = false;   // ?perf=1&bench=1 测速时停住主循环
  // ?perf=1（只在本机测试地址）：正常游玩时每秒记一行——帧率、每帧脚本（不含画）、交给显卡（render 调用本身）、显卡真正画完一帧（每秒抽一帧读回一个像素等它画完），
  //   哪一段、在不在倾斜、雪/水/冰/粒子多少；每 10 秒发回开发电脑（局域网 5199 端口）。找"第 4 关三段在手机上只有 24 帧"是卡在哪
  const PF = import.meta.env.DEV && q.get('perf') === '1' && q.get('bench') !== '2' ? { n: 0, js: 0, sub: 0, gpu: -1, sec: performance.now(), rows: [], sample: false, lastSub: 0, px: new Uint8Array(4), acc: {}, m0: 0, m(k) { const n = performance.now(); this.acc[k] = (this.acc[k] || 0) + n - this.m0; this.m0 = n; } } : null;
  if (PF) window.__PFm = k => PF.m(k);
  if (PF) setInterval(() => { if (!PF.rows.length) return; const rows = PF.rows.splice(0); fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify({ kind: 'globeframe', rows }) }).catch(() => {}); }, 10000);
  function loop(ms) { if (!alive) return; requestAnimationFrame(loop); if (virtualMs === null && !benchHold) { if (!PF) frame(ms); else { const a = performance.now(); frame(ms); PF.js += performance.now() - a - PF.lastSub; PF.n++;
    const now = performance.now(); if (now - PF.sec >= 1000) { const n = Math.max(1, PF.n), S = lg && lg.S;
      PF.rows.push([SEGS[segI] && SEGS[segI].name, mode, Math.round(PF.n * 1000 / (now - PF.sec)), +(PF.js / n).toFixed(1), +(PF.sub / n).toFixed(1), PF.gpu, lg && lg.W ? +lg.W.tilt.toFixed(2) : 0, S ? [S.melting ? 'melt' : '', S.freezing ? 'freeze' : ''].join('') : '', Object.fromEntries(Object.entries(PF.acc).map(([k, v]) => [k, +(v / n).toFixed(2)]))]); PF.acc = {};
      PF.n = 0; PF.js = 0; PF.sub = 0; PF.sec = now; PF.sample = true; } } } }
  function frame(ms) {
    if (!alive) return;
    if (!ready) { last = ms; return; }   // 光幕还盖着，等预热
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; const t = ms / 1000;
    modeT += dt; if (PF) PF.m0 = performance.now();

    // 镜头可见范围 → 灯笼能去的地方（设计坐标）。只在拖灯时按当前镜头更新：
    // 按住底座时镜头会去跟雪球，范围跟着移动会把灯推近球、自己变暖（试玩反馈）
    const swaying = (gesture && gesture.kind === 'tilt') || ballFocus > .02 || Math.abs(tiltNow()) > .01;
    if (!lampRange || (gesture && gesture.kind === 'lamp') || !swaying) lampRange = lampBounds(); if (PF) PF.m('bounds');
    const bounds = lampRange;
    const operable = mode === 'play';
    log.tick(dt, { down: !!gesture, operable }); if (PF) PF.m('log');
    // 第 4 关走进死局、画面要暗下去重来时，灯也滑回原位
    { const r = lg && lg.W ? lg.W.refill : 0; if (r > 0 && !(refill0 > 0) && !lampGlide) glideHome(lg.L); refill0 = r; }
    let gp = null;
    if (lampGlide && lg) {
      lampGlide.t += dt;
      const k = Math.min(1, lampGlide.t / lampGlide.dur); gp = k < 1 ? glideAt(k) : { ...LAMP_HOME };
      lg.L.x = lg.L.tx = gp.x; lg.L.y = lg.L.ty = gp.y;
      if (k >= 1) lampGlide = null;
    }
    if (lg) lg.update(mode === 'arrive' || (mode === 'trans' && trans && trans.swapped) ? 0 : mode === 'play' || mode === 'end' ? dt : dt * .5, bounds); if (PF) PF.m('lg');   // 落进来的时候、换段换到新一段以后规则不走：鹿站在起点等你接手（和点「重来」、刷新回来的位置一样）
    if (!gp && lg && mode === 'trans') gp = LAMP_HOME;
    if (gp) { lg.L.x = lg.L.tx = gp.x; lg.L.y = lg.L.ty = gp.y; if (lg.W) lg.W.T = 0; else if (lg.S && 'T' in lg.S) lg.S.T = 0; }
    lampPos = { x: lg.L.x, y: lg.L.y };
    // 第 4 关走进死局时，画面暗一下、这一段回到开头（业主 2026-12-08：不用下雪来复原）
    { const r = lg && lg.W ? lg.W.refill : 0, a = r > 0 ? 1 - Math.abs(r - 1.2) / 1.2 : 0; if (a !== dimA) { dimA = a; dimEl.style.opacity = a.toFixed(3); } }

    // 摇一摇（第 3 关是纯玩具；第 4 关由规则接管）
    if (!lg.W) { const s0 = shakeTilt; shakeVel += ((shakeT - shakeTilt) * 60 - shakeVel * 7) * dt; shakeTilt += shakeVel * dt; }
    const tilt = tiltNow(), tiltVel = lg.W ? (lg.W.tiltVel || 0) : shakeVel;
    interior.inner.rotation.z = -tilt; shell.base.rotation.z = -tilt;
    const flurryE = interior.updateFlakes(dt, t, -tiltVel * .5); if (PF) PF.m('flakes');
    updateGrains(dt, trans ? trans.t : 99); if (PF) PF.m('grains');

    // 段落推进
    // ?perf=1&handoff（只在本机测试地址，测衔接用，不是游玩测试）：开始玩 3 秒后直接走结尾、交给第 5 关，测从玻璃球接过去时卡在哪
    if (import.meta.env.DEV && mode === 'play' && modeT > 3 && !trans && q.get('perf') === '1' && q.has('handoff')) beginOutro();
    if (mode === 'play') {
      if ((lg.S.done && !lg.W) || (lg.W && lg.W.stageDone)) { if (segI < SEGS.length - 1) beginTransition(segI + 1); else beginOutro(); }
      if (log.sinceState > HINT_AT[hintN] && hintN < HINT_AT.length) { hintN++; log.hint(hintN); dio.hint(hintN, lg.W ? lg : lg.deer.why); }
      if (log.sinceState < 1) hintN = 0;
      blockedT = lg.deer.why ? blockedT + dt : 0;
      const B = lg.W && lg.S.ball, rolling = B && B.sink <= 0 && Math.abs(B.v) > 14;
      ballFocus = approach(ballFocus, rolling ? 1 : 0, rolling ? 2.2 : .7, dt);
    } else ballFocus = approach(ballFocus, 0, 1.6, dt);   // 过关以后镜头不再跟雪球
    if (trans) {
      trans.t += dt;
      if (trans.t > .3 && trans.t < .4) interior.stirFlakes(3);
      if (trans.next >= 0 && trans.t > 2.0 && !trans.stirred) { trans.stirred = 1; interior.stirFlakes(2.6); }   // 换段那一刻雪最密
      if (!trans.swapped && lg) trans.deerX = X(lg.deer.x);
      if (trans.next >= 0 && dio) {
        const wool = trans.kind === 'wool', its = wool ? wrapDio(dio).concat(wrapInterior()) : wrapDio(dio);
        if (!trans.swapped) { if (wool) crumbleStep(its, trans.t, 1.0, .8); else crumbleStep(its, trans.t); } else riseStep(its, trans.t);
        rideDeer(dio);
        if (wool) interior.backdrop.material.uniforms.uKnit.value = ease((trans.t - 2.4) / 1.4);   // 天幕慢慢织起来
      }
      if (trans.next >= 0 && !trans.pre && trans.t > .6) { const pr = trans.pre = buildSeg(trans.next); pr.dio.group.visible = false; interior.inner.add(pr.dio.group); wrapDio(pr.dio).forEach(it => sqSet(it, 0)); }   // 提前建好：先藏着挂进场景（包装要量尺寸，得在同一个坐标系里）
      else if (trans.pre && !trans.swapped) preUpload(trans.pre.dio.group, trans.pre.style, SEGS[segI].kind === 4 ? 'felt' : 'wood');
      if (!trans.swapped && trans.next >= 0 && trans.t > 3.0) { trans.swapped = true; startSeg(trans.next, trans.pre); }
      if (trans.next >= 0 && trans.t > trans.T) { if (dio && dio._sq) { dio._sq.forEach(it => sqSet(it, 1)); if (dio._deerW) dio._deerW.position.y = 0; }
        if (trans.kind === 'wool') { wrapInterior().forEach(it => sqSet(it, 1)); interior.backdrop.material.uniforms.uKnit.value = 1; } trans = null; mode = 'play'; }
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
    } else if (mode === 'start' || mode === 'intro') { introShot(mode === 'start' ? 0 : modeT, shotTmp); cam.pos.copy(shotTmp.pos); cam.look.copy(shotTmp.look); if (mode === 'intro' && modeT > 7.4) { mode = 'play'; modeT = 0; cardSoon(); } }
    else {
      if (!cam.frozenAt) gameShot(shotTmp);
      if (trans && trans.next >= 0 && trans.kind === 'wool') {
        // 慢慢绕到侧前方、贴近球，看雪落定；最后回到游玩的位置
        // 底下的游玩镜头：换段那一刻鹿从右边终点换到新一段左边的起点，取景别跟着跳——从换段时的样子慢慢过渡到新一段的
        if (trans.swapped) {
          if (!trans.base0) trans.base0 = { pos: trans.lastBase.pos.clone(), look: trans.lastBase.look.clone() };
          const k = ease((trans.t - 3.0) / (trans.T - 3.2));
          shotTmp.pos.lerpVectors(trans.base0.pos, shotTmp.pos, k); shotTmp.look.lerpVectors(trans.base0.look, shotTmp.look, k);
        } else { trans.lastBase = trans.lastBase || { pos: new THREE.Vector3(), look: new THREE.Vector3() }; trans.lastBase.pos.copy(shotTmp.pos); trans.lastBase.look.copy(shotTmp.look); }
        // 绕一圈：先荡到一侧，换景那一刻正好贴近在球正前方看雪落满，再从另一侧荡回来。镜头一直在走、不停。
        //   原来是荡出去再原路荡回来：折返的那一刻（正好是换成毛毡的时候）镜头几乎停住，接着往回一甩——业主：卡一下、跳一下
        const x = Math.min(1, trans.t / trans.T), th = Math.PI * 2 * (x - .4 / (Math.PI * 2) * Math.sin(Math.PI * 2 * x));   // 两头稍慢、中间稍快
        const u = (1 - Math.cos(th)) / 2, yaw = .2 * Math.sin(th);
        const L = shotTmp.look, d = shotTmp.pos.clone().sub(L); d.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); d.multiplyScalar(1 - u * .3);
        shotTmp.pos.copy(L).add(d); shotTmp.pos.y -= u * .25; shotTmp.look.y -= u * .15;
      } else if (trans && trans.next >= 0) {
        // 0–1.8 s 跟着鹿走出画面那一边；1.8–4.2 s 升到球顶往下看，雪落满、换段；4.2–6 s 落到新一段的起点
        const t = trans.t, D = trans.deerX;
        const follow = { look: new THREE.Vector3(D, FLOOR_Y + .1, 0), pos: new THREE.Vector3(D * .9, FLOOR_Y + .45, 1.55) };
        const top = { look: new THREE.Vector3(0, FLOOR_Y, 0), pos: new THREE.Vector3(0, 2.9, .45) };
        const g = { pos: shotTmp.pos.clone(), look: shotTmp.look.clone() };
        // 一条平滑的曲线穿过这几个落点，一口气走完（以前分三段各自起停：走—停—走—停—走，看着一抽一抽的）
        if (!trans.cp) trans.cp = {
          p: new THREE.CatmullRomCurve3([trans.from.pos.clone(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], false, 'centripetal'),
          l: new THREE.CatmullRomCurve3([trans.from.look.clone(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], false, 'centripetal'),
        };
        const P = trans.cp.p.points, Lk = trans.cp.l.points;
        P[1].copy(follow.pos); P[2].copy(top.pos); Lk[1].copy(follow.look); Lk[2].copy(top.look);
        if (!trans.cpInit) { trans.cpInit = true; P[3].copy(g.pos); Lk[3].copy(g.look); }
        else { const k = 1 - Math.exp(-3 * dt); P[3].lerp(g.pos, k); Lk[3].lerp(g.look, k); }   // 换段时终点换成新一段的起点：慢慢挪过去，曲线不跳
        const x = Math.min(1, t / (trans.T - .15)), u = x * x * x * (x * (x * 6 - 15) + 10);   // 跟鹿约 2.2 秒、球顶约 3.8 秒、6 秒落定
        trans.cp.p.getPoint(u, shotTmp.pos); trans.cp.l.getPoint(u, shotTmp.look);
      }
      if (mode === 'outro' || mode === 'end') {
        // 退出球外，看见窗台；再顺着灯笼往右看
        const tt = trans ? trans.t : 9;
        const u1 = ease((tt - .8) / 2.6), u2 = ease((tt - 2.6) / 3.0);
        gameShot(shotTmp);
        // 过关那一刻先对准鹿（不管刚才在看雪球还是别处），再退出去
        const D = lg ? X(lg.deer.x) : 0, ud = ease(tt / .9) * (1 - u1);
        shotTmp.look.lerp(new THREE.Vector3(D, FLOOR_Y + .1, 0), ud); shotTmp.pos.lerp(new THREE.Vector3(D * .9, FLOOR_Y + .45, 1.55), ud);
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
    if (dio) dio.update(lg, dt, t, sunAmt); if (PF) PF.m('dio');
    ext.update(dt, t, { seg: segI, night }); if (PF) PF.m('ext');
    if (mode === 'arrive') updateArrive(modeT, dt, t);
    shell.knobGlow.material.opacity = ((!everRocked && segI === 0 && modeT > 20) || (!everTilted && segI === 1)) && mode === 'play' ? .12 + .1 * Math.sin(t * 3.5) : 0;
    $('.sl-hand').classList.toggle('on', mode === 'play' && segI === 1 && !everTilted && modeT > 8);
    if (mode === 'play' && segI === 1 && !everTilted && $('.sl-hand').classList.contains('on')) placeHand();

    // ---- 声音 ----
    if (lg.S && lg.S.melting && Math.random() < dt * 3) sfx.drip();
    if (lg.S && lg.S.freezing && Math.random() < dt * 4) sfx.crackle(2);
    if (lg.deer.moving) { stepT += dt; if (stepT > .32) { stepT = 0; sfx.step(.25); } }

    // ---- 提示卡 ----
    tb.update(dt, { show: mode === 'play' && !trans }); if (PF) PF.m('tb');
    ui.classList.toggle('playing', mode === 'play');

    // ---- 画 ----
    room.outside.material.uniforms.uTime.value = t;
    if (PF) PF.m('rest');
    const r0 = PF ? performance.now() : 0;
    renderer.clear();
    renderer.render(room.scene, camera);
    renderer.render(interior.scene, camera);
    renderer.render(glassScene, camera);
    if (PF) { const r1 = performance.now(); PF.lastSub = r1 - r0; PF.sub += PF.lastSub;
      if (PF.sample) { PF.sample = false; const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PF.px); PF.gpu = +(performance.now() - r0).toFixed(1); PF.lastSub += performance.now() - r1; } }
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
  /* ?perf=1&bench=1：自动测速（只在测试地址里，不是游玩测试）。第 3 关和第 4 关三段各停在开头，
     每种设置连画若干帧、每帧都等显卡画完（读回一个像素），得到真实的"每帧毫秒数"；最后一列是正常播放的帧率。
     结果显示在屏幕上，同时发回开发电脑（局域网 5199 端口）。 */
  if (import.meta.env.DEV && q.get('perf') === '1' && q.get('bench') === '2') (async () => {   // 原来是 bench=1；手机浏览器会把地址自动补全成旧的 bench=1，测正常游玩时改用 bench=2 才自动测速

    await warmed;
    const gl = renderer.getContext(), px = new Uint8Array(4), raf = () => new Promise(r => requestAnimationFrame(r));
    const box = document.createElement('pre'); box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:60vh;overflow:auto;margin:0;padding:8px;font:11px/1.35 monospace;background:#000d;color:#9f9;z-index:60;white-space:pre-wrap;pointer-events:none';
    document.body.appendChild(box); const say = s => { box.textContent += s + '\n'; box.scrollTop = 1e9; };
    const skip = { room: false, inner: false, glass: false };
    function once() {
      renderer.clear();
      if (!skip.room) renderer.render(room.scene, camera);
      if (!skip.inner) renderer.render(interior.scene, camera);
      if (!skip.glass) renderer.render(glassScene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    function ms() { once(); once(); const r = []; for (let b = 0; b < 3; b++) { const a = performance.now(); for (let i = 0; i < 8; i++) once(); r.push((performance.now() - a) / 8); } r.sort((x, y) => x - y); return +r[1].toFixed(1); }
    const mats = () => { const l = new Set(); interior.scene.traverse(o => { const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => l.add(x)); }); return [...l]; };
    const setProp = (k, v) => { const back = []; mats().forEach(m => { if (typeof m[k] === 'number' && m[k] > 0) { back.push([m, m[k]]); m[k] = v; m.needsUpdate = true; } }); return () => back.forEach(([m, x]) => { m[k] = x; m.needsUpdate = true; }); };
    let undo = null; const pr0 = renderer.getPixelRatio();
    const CFG = [
      ['现在', () => {}, () => {}],
      ['不更新阴影', () => { once(); renderer.shadowMap.autoUpdate = false; }, () => { renderer.shadowMap.autoUpdate = true; }],
      ['无绒光', () => { undo = setProp('sheen', 0); }, () => undo()],
      ['无清漆', () => { undo = setProp('clearcoat', 0); }, () => undo()],
      // 毛毡的细节（纤维、针脚、绒团的噪声）关掉：只留底色和绒光，看噪声本身占多少
      ['无毡纹', () => { undo = (() => { const back = []; mats().filter(m => m.userData.felt).forEach(m => { back.push([m, m.onBeforeCompile, m.customProgramCacheKey]); const ob = m.onBeforeCompile, ck = m.customProgramCacheKey; m.onBeforeCompile = sh => { ob(sh); sh.fragmentShader = sh.fragmentShader.replace('float fH = feltH(fTint);', 'float fH = 0.0; fTint = 1.0;'); }; m.customProgramCacheKey = () => ck() + '|bench-nofib'; m.needsUpdate = true; }); return () => back.forEach(([m, ob, ck]) => { m.onBeforeCompile = ob; m.customProgramCacheKey = ck; m.needsUpdate = true; }); })(); }, () => undo()],
      // 毛毡整个换成普通材质（同色）：毛毡能省下的上限
      ['普通材质', () => { undo = (() => { const back = []; interior.scene.traverse(o => { if (o.material && o.material.userData && o.material.userData.felt) { back.push([o, o.material]); o.material = new THREE.MeshStandardMaterial({ color: o.material.color, roughness: 1 }); } }); return () => back.forEach(([o, m]) => { o.material.dispose(); o.material = m; }); })(); }, () => undo()],
      ['分辨率1', () => { renderer.setPixelRatio(1); resize(); }, () => { renderer.setPixelRatio(pr0); resize(); }],
      ['不画房间', () => skip.room = true, () => skip.room = false],
      ['不画球内', () => skip.inner = true, () => skip.inner = false],
      ['不画玻璃', () => skip.glass = true, () => skip.glass = false],
    ];
    const res = { kind: 'slicebench', ua: navigator.userAgent, dpr: devicePixelRatio, canvas: cv.width + 'x' + cv.height, rows: {} };
    say('自动测速：每格是"画一帧要多少毫秒"（16.7 以下 = 能 60 帧），最后一格是实际帧率\n' + res.canvas + ' · ' + CFG.map(c => c[0]).join(' / ') + ' / 实际帧率');
    for (const sg of [0, 1, 2, 3, 0]) {
      startSeg(sg); mode = 'play';
      for (let k = 0; k < 40; k++) await raf();    // 让镜头到位、新材质编好
      benchHold = true; ms(); ms();
      const row = {};
      for (const [k, on, off] of CFG) { on(); await raf(); once(); once(); row[k] = ms(); off(); await raf(); }
      benchHold = false; last = performance.now();
      { const a = performance.now(); let n = 0; while (performance.now() - a < 1500) { await raf(); n++; } row['实际帧率'] = Math.round(n * 1000 / (performance.now() - a)); }
      res.rows[SEGS[sg].name + '#' + Object.keys(res.rows).length] = row; say(`${SEGS[sg].name}: ` + Object.values(row).join(' / '));
    }
    say('测完了，结果已发回电脑。');
    try { await fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify(res) }); } catch (e) { say('发送失败：' + e.message); }
  })();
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
  .sl-ui .sl-bulb.glow{opacity:1!important;background-image:${ICONS.hint(ICON_GOLD)};filter:drop-shadow(0 0 2px rgba(0,0,0,.6)) drop-shadow(0 0 8px rgba(255,217,138,.75))}
  /* 业主：卡住 15 秒灯泡亮起时，灯泡玻璃上方五道光芒，慢慢呼吸（不画成一圈，不像太阳） */
  .sl-ui .sl-bulb::before{content:'';position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cg stroke='%23ffd98a' stroke-width='1.7' stroke-linecap='round' fill='none'%3E%3Cpath d='M20 7.8V4M24.8 9.4 26.8 6M15.2 9.4 13.2 6M28.2 12.9 31.6 10.9M11.8 12.9 8.4 10.9'/%3E%3C/g%3E%3C/svg%3E") center/40px 40px no-repeat}
  .sl-ui .sl-bulb.glow::before{opacity:1;animation:sl-breathe 2.4s ease-in-out infinite}
  @keyframes sl-breathe{0%,100%{opacity:.3}50%{opacity:1}}
  .sl-tip-dots{display:flex;gap:7px;margin-top:9px}.sl-tip-dots:empty{display:none}
  .sl-tip-dots i{width:6px;height:6px;border-radius:50%;background:rgba(255,217,138,.22);display:block}.sl-tip-dots i.on{background:#d8b56a}
  .sl-ui .sl-skip{display:block;margin-top:10px;padding:4px 0;font-size:14px;color:#ffd98a;letter-spacing:.06em}
  .sl-tip:not(.on) .sl-skip{pointer-events:none}
  .sl-pt{right:56px;color:#9aa3b0;font-size:20px}
  .sl-dots{position:absolute;top:calc(28px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;gap:10px;pointer-events:auto;opacity:0;transition:opacity .6s}
  .sl-ui.playing .sl-dots{opacity:.6}
  .sl-dots i{width:6px;height:6px;border-radius:50%;background:#4a5260;display:block;padding:4px;background-clip:content-box}.sl-dots i.past{background-color:#9a8452}.sl-dots i.on{background-color:#d8b56a}
  .sl-tip{position:absolute;left:16px;right:16px;top:calc(64px + env(safe-area-inset-top));padding:12px 14px;background:rgba(14,18,26,.88);border:1px solid rgba(255,217,138,.45);border-radius:10px;font-size:15px;line-height:1.55;opacity:0;transform:translateY(-6px);transition:all .3s}
  .sl-tip.on{opacity:1;transform:none}
  .sl-tip{padding-right:44px}
  .sl-ui .sl-tip-x{position:absolute;top:4px;right:4px;width:36px;height:36px;font-size:22px;line-height:36px;color:#ece6da;opacity:.75}
  .sl-tip:not(.on) .sl-tip-x{pointer-events:none}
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
