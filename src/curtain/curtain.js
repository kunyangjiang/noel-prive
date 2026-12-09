// 谢幕：接在整条旅程的结尾之后（结尾停够了自己开始，不用点）。
// 1. 揭示：从结尾那一屏往后退——原来它是纸剧场台上挂着的一块布景，台前是一排排印刷的观众席，全空。
// 2. 谢幕：大幕合上又拉开，演员一个个出来。全自动，不用操作（轻触鼓掌删了）。
// 3. 节目单：大幕落下，猫把节目单推到台口；点开是三页的节目单。
// 4. 收尾：观众席的灯暗下去，幕再拉开，又是那块布景；镜头贴回去，画面交还给结尾。
import * as THREE from 'three';
import { X, Y, approach } from '../slice/geom.js';
import { buildDio1, Z } from '../slice/dio1.js';
import { FLOOR, PERCH, STOOL } from '../slice/logic1.js';
import { createSfx } from '../slice/sfx.js';
import { createHaptics } from '../haptics.js';
import { U, shadowDeer, feltDeer, snowLump, glassTree, jewel, JEWEL_AT, seatRow, programmeProp } from './figures.js';
import { createEncoreSound } from './sound.js';
import { openProgramme } from './programme.js';
import { loadExtras } from '../extras.js';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// opts.drop：从公开结局接过来。结尾最后的画面（门后的夜、星、Merry Christmas）被实时截下来，
// 做成纸剧场台上的一块布景；第一帧和屏幕上的结尾一模一样，镜头一退，才看出它挂在台上。
// opts.onEnd：谢幕完、镜头回到这块布景、画面交还给结尾以后调用。
export async function startCurtain(opts = {}) {
  let tBuild = performance.now(), firstF = 0;   // ?perf=1：搭好用了多久、第一帧（编译着色器）用了多久
  const DROP = !!opts.drop;
  const q = new URLSearchParams(location.search);
  if (!DROP) document.body.style.cssText += ';margin:0;background:#06080c;overflow:hidden;touch-action:none';
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const PR = Math.min(2, devicePixelRatio || 1);
  renderer.setPixelRatio(PR);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const cv = renderer.domElement; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;z-index:80;touch-action:none' + (DROP ? ';opacity:0;transition:opacity .5s' : ''); document.body.appendChild(cv);
  const camera = new THREE.PerspectiveCamera(32, 1, .05, 60);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07060a);
  const sfx = createSfx({ ctx: opts.ctx, loud: 1, level: 1 }), hap = createHaptics();   // opts.ctx：接在圣诞树后面时用它那个已经能出声的 AudioContext，八音盒不用等下一次触碰；loud/level = 1：谢幕的小音效保持原来的音量，不跟关卡一起抬（业主：开幕声变大了不搭）
  let snd = null;

  const dio = buildDio1(); scene.add(dio.group);
  const catRoot = dio.group.children.find(o => o.isGroup && Math.abs(o.position.z - Z.cat) < 1e-6);
  const birdRoot = dio.group.children.find(o => o.isGroup && Math.abs(o.scale.x - 1.5) < 1e-6);

  // 假的第 1 关状态：只借它的画法（猫、鸟、灯笼、大幕、窗帘）
  const L = { x: 312, y: 318, lit: 1 };
  if (opts.drop) { L.x = 195; L.y = -140; }   // 接结尾的布景时，灯笼一开始就收在上面：挂在第 1 关的位置会挡在布景（窗框右上）前面
  const C = { mode: 'chase', gait: 'sleep', stepT: 0, x: 330, y: STOOL.top, jump: 0, face: -1, run: 0, stalk: 0, swipe: 0, look: 0 };
  C.mode = 'sleep';
  const B = { mode: 'sleep', x: PERCH[1].x, y: PERCH[1].y, dir: 1, head: 0 };
  const S = { curtainShow: 1, ringV: 0, ringA: 0, rodDip: 0, glint: 0, curtain: 1, frost: 0, phase: 'room', pull: 0 };
  const fake = { L, cat: C, bird: B, S, perch: PERCH.map(p => ({ ...p })) };
  const st = { show: 1, house: 0, foot: 0, lit: 1, nod: 0, freeze: 0, catNod: 0, birdBow: 0, progGlow: 0 };

  // ---------- 灯光：台口的脚灯、观众席的灯 ----------
  const foot = new THREE.SpotLight(0xffcf9a, 0, 7, .95, .7, 1.1);
  foot.position.set(0, Y(796), .78); foot.target.position.set(0, Y(560), -.4); foot.castShadow = true; foot.shadow.mapSize.set(1024, 1024); foot.shadow.bias = -.003;
  scene.add(foot, foot.target);
  const houseFill = new THREE.PointLight(0xffd2a0, 0, 9, 1.4); houseFill.position.set(0, -.5, 3.4); scene.add(houseFill);
  const amb = new THREE.AmbientLight(0x2a1c22, .35); scene.add(amb);

  // ---------- 窗外的雪 ----------
  const SN = 260, snowPos = new Float32Array(SN * 3), snowV = [];
  for (let i = 0; i < SN; i++) { snowPos[i * 3] = X(80 + Math.random() * 230); snowPos[i * 3 + 1] = Y(140 + Math.random() * 270); snowPos[i * 3 + 2] = -.9 + Math.random() * .3; snowV.push(.05 + Math.random() * .08); }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xe8eef8, size: .014, transparent: true, opacity: .85, depthWrite: false }));
  scene.add(snow);

  // ---------- 布景：结尾那一屏，挂在台口里、大幕后面 ----------
  // 大小：比台口小一圈，第一帧镜头贴着它时，台口的边框正好在屏幕外。
  const aspect0 = innerWidth / innerHeight;
  const dHalfH = Math.min(300, 185 / aspect0), dHalfW = dHalfH * aspect0, DROP_Y = 430, DROP_Z = .37;
  let drop = null, dropCtx = null, dropTex = null, greet = null, greetLate = null;
  async function buildDrop() {
    const dc = document.createElement('canvas'); dc.width = Math.round(innerWidth * PR); dc.height = Math.round(innerHeight * PR);
    dropCtx = dc.getContext('2d');
    const gs = document.getElementById('greeting') || opts.greetLate;
    if (gs) {                                    // Merry Christmas 已经写完了：栅格化一次（光晕用画布阴影补上）
      const r = gs.getBoundingClientRect(), cl = gs.cloneNode(true);
      cl.setAttribute('width', r.width * PR); cl.setAttribute('height', r.height * PR); cl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      cl.removeAttribute('class'); cl.removeAttribute('style');
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)], { type: 'image/svg+xml' }));
      try { const im = new Image(); im.src = url; await im.decode(); greet = { im, r }; } catch (e) { /* 没有也行 */ }
      if (gs === opts.greetLate) { greetLate = greet; greet = null; }   /* 字已经飞走了：开场的布景没有字，重新开幕时字已经在了 */
      URL.revokeObjectURL(url);
    }
    dropTex = new THREE.CanvasTexture(dc); dropTex.colorSpace = THREE.SRGBColorSpace;
    drop = new THREE.Group();
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(dHalfW * 2 * U, dHalfH * 2 * U), new THREE.MeshBasicMaterial({ map: dropTex, toneMapped: false }));
    drop.add(cloth);
    // 顶上一根包金的木条，两根吊绳往上通到看不见的地方：一看就是块挂上去的布景
    const batM = new THREE.MeshStandardMaterial({ color: 0x8a6a34, roughness: .45, metalness: .6 });
    const bat = new THREE.Mesh(new THREE.BoxGeometry(dHalfW * 2 * U + .04, .025, .02), batM); bat.position.set(0, dHalfH * U + .012, .005); drop.add(bat);
    [-1, 1].forEach(s => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.0025, .0025, 3, 5), new THREE.MeshStandardMaterial({ color: 0x9a8a6a })); l.position.set(s * dHalfW * U * .8, dHalfH * U + 1.52, 0); drop.add(l); });
    drop.position.set(X(195), Y(DROP_Y), DROP_Z); scene.add(drop);
  }
  function paintDrop() {
    const g = dropCtx, W = g.canvas.width, H = g.canvas.height;
    g.fillStyle = '#04080c'; g.fillRect(0, 0, W, H);
    const fin = document.getElementById('finale');
    if (fin && fin.width) { const r = fin.getBoundingClientRect(); g.drawImage(fin, r.left * PR, r.top * PR, r.width * PR, r.height * PR); }
    if (greet) {
      const { im, r } = greet; g.save();
      g.shadowColor = 'rgba(236,180,90,.4)'; g.shadowBlur = 16 * PR; g.drawImage(im, r.left * PR, r.top * PR, r.width * PR, r.height * PR);
      g.shadowColor = 'rgba(236,210,142,.7)'; g.shadowBlur = 4 * PR; g.drawImage(im, r.left * PR, r.top * PR, r.width * PR, r.height * PR);
      g.restore();
    }
    dropTex.needsUpdate = true;
  }

  // ---------- 观众席 ----------
  const rowZ = i => 1.05 + i * .5, TABLE = Y(905);
  for (let i = 0; i < 6; i++) {
    const r = seatRow((3.3 + i * .6) * 165, 'ABCDEF'[i]);
    r.root.position.set(0, TABLE, rowZ(i)); scene.add(r.root);
  }
  // 票根：C 排 7 号（正中偏右一点），夹在椅背上沿
  // C 排 7 号（正中偏右一点）
  const seatX = (-Math.floor((3.3 + 2 * .6) * 165 / 58) * 58 / 2 + 6 * 58 + 29) * U;
  // 附加层（可选）：可以往座位上放东西，镜头就在那里停一下；也可以换节目单上的字
  const extra = (await loadExtras('curtain', { THREE, scene, seat: { x: seatX, y: TABLE, z: rowZ(2) } })) || {};

  // ---------- 演员 ----------
  const fig = (o, x, y, z, face = 1) => { scene.add(o.root); return { o: o.root, mat: o.mat, x, y, z, face, bow: 0, spin: 0, wig: 0, hop: 0, ph: Math.random() * 6, vis: false }; };
  const sDeer = fig(shadowDeer(), -70, FLOOR, .12);
  const fDeer = fig(feltDeer(), 450, FLOOR, .17, -1);
  const lump = fig(snowLump(), 0, 0, .175);
  const tree = fig(glassTree(), 232, FLOOR + 135, .03);
  const jw = fig(jewel(), 0, 0, .05);
  const prog = fig(programmeProp(), 0, FLOOR, Z.show + .07, 1);
  const figs = [sDeer, fDeer, lump, tree, jw, prog];
  let lumpOn = true, jewelOn = true;

  // ---------- 小调度：等待、补间 ----------
  let T = 0; const waiters = [], tweens = [];
  const wait = s => new Promise(r => waiters.push({ at: T + s, r }));
  const until = (pred, max = 1e9) => new Promise(r => waiters.push({ pred, at: T + max, r }));
  const tween = (o, k, to, dur, f = ease) => new Promise(r => tweens.push({ o, k, from: o[k], to, dur, t: 0, f, r }));
  const cheer = sec => wait(sec * .3);   // 原来台下鼓掌的那一下停顿（掌声删了）。业主（2026-12-09）：鞠躬之间的空隙收紧，角色和笑点都不删
  let focusX = 0;

  // ---------- 镜头 ----------
  const fit = hh => hh / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const STAGE = () => { const look = V3(X(200), Y(705), .3); const d = Math.max(fit(1.1), .86 / (Math.tan(THREE.MathUtils.degToRad(16)) * camera.aspect)); return { pos: V3(X(200), Y(665), .3 + d), look }; };
  // 三段连贯的镜头，每段一条二次贝塞尔曲线、起止都缓：
  // A 从窗口往后退到全景（穿过台口）；B 一口气落到票根前；停约两秒（很慢地漂）；C 升起来回到舞台正面。
  const WIN0 = { pos: V3(X(195), Y(282), Z.wall + 2.1), look: V3(X(195), Y(284), Z.wall) };
  const WIDE = { pos: V3(1.5, .25, 8.4), look: V3(0, -1.05, .9) };
  // 停在座位上的镜头：退到整张座位上的东西（约 .27 宽）都在画面里——竖屏越窄，退得越远
  const seatShot = (dx, dirX) => {
    const look = V3(seatX + dx, TABLE + .5, rowZ(2) - .05);
    const d = Math.max(.6, .15 / (Math.tan(THREE.MathUtils.degToRad(16)) * camera.aspect));
    return { pos: look.clone().add(V3(dirX, .42, .9).normalize().multiplyScalar(d)), look };
  };
  const KEYS = [[0, WIN0.pos, WIN0.look], [1, V3(X(205), Y(300), 2.4), WIN0.look]];   // home 镜头用 KEYS[1]
  // 贴着布景的镜头：布景正好铺满屏幕（和结尾那一屏一模一样）
  const DSHOT = { pos: V3(X(195), Y(DROP_Y), DROP_Z + dHalfH * U / Math.tan(THREE.MathUtils.degToRad(16))), look: V3(X(195), Y(DROP_Y), DROP_Z) };
  const START = DROP ? DSHOT : WIN0;
  const HOME = DROP ? DSHOT : { pos: KEYS[1][1], look: KEYS[1][2] };
  const MOVES = () => [
    DROP ? { t0: 0, t1: 7.5, a: DSHOT, c: { pos: V3(.35, .3, DSHOT.pos.z + 1.2), look: V3(X(195), Y(560), .3) }, b: WIDE }
      : { t0: 0, t1: 7.5, a: WIN0, c: { pos: V3(.3, .6, 3.6), look: V3(X(195), Y(330), -.3) }, b: WIDE },
    ...(extra.seatStop ? [
      { t0: 7.5, t1: 11.25, a: WIDE, c: { pos: V3(1.1, TABLE + 1.6, rowZ(4) + 1.2), look: V3(seatX, TABLE + .2, rowZ(2) - .6) }, b: seatShot(0, .04) },
      { t0: 11.25, t1: 13.55, a: seatShot(0, .04), c: null, b: seatShot(-.01, -.1), lin: true },
      { t0: 13.55, t1: 17.85, a: seatShot(-.01, -.1), c: { pos: V3(-.2, TABLE + 1.4, rowZ(2) + 3.2), look: V3(X(200), Y(760), .6) }, b: STAGE() },
    ] : [
      // 从空着的观众席上方掠过，落到舞台正面
      { t0: 7.5, t1: 12.5, a: WIDE, c: { pos: V3(.9, TABLE + 1.9, rowZ(3) + 1.4), look: V3(X(200), Y(700), .2) }, b: STAGE() },
    ]),
  ];
  const bez = (a, c, b, u) => c ? a.clone().multiplyScalar((1 - u) * (1 - u)).add(c.clone().multiplyScalar(2 * u * (1 - u))).add(b.clone().multiplyScalar(u * u)) : a.clone().lerp(b, u);
  let camMode = 'path', pathT = 0;
  const cam = { pos: START.pos.clone(), look: START.look.clone() }, want = { pos: V3(), look: V3() };
  function pathAt(t, out) {
    const ms = MOVES(); const m = ms.find(m => t < m.t1) || ms[ms.length - 1];
    const s = Math.min(1, Math.max(0, (t - m.t0) / (m.t1 - m.t0)));
    const u = m.lin ? s : s * s * s * (s * (s * 6 - 15) + 10);
    out.pos.copy(bez(m.a.pos, m.c && m.c.pos, m.b.pos, u));
    out.look.copy(bez(m.a.look, m.c && m.c.look, m.b.look, u));
    return out;
  }
  const PATH_END = extra.seatStop ? 17.85 : 12.5;   // 业主（2026-12-09）：镜头移动再快一点点（约快 17%，起止照样缓）；停在票上的那两秒多不变

  // ---------- 演出 ----------
  async function bow(f, depth = 1, dur = .55, hold = .4) { await tween(f, 'bow', depth, dur); await wait(hold); await tween(f, 'bow', 0, dur * .9); }
  async function slide(f, x1, dur, hop = 0) { f.hopA = hop; f.hopT = 0; await tween(f, 'x', x1, dur, t => t < 0 ? 0 : t > 1 ? 1 : (1 - Math.cos(t * Math.PI)) / 2); f.hopA = 0; }

  async function run() {
    // 1. 揭示
    tween(st, 'house', 1, 4);
    await until(() => pathT >= PATH_END);
    camMode = 'stage';
    await wait(.3);
    // 2. 大幕合上、换景、再拉开
    sfx.silk(); await tween(st, 'show', 0, 1.55);
    if (drop) drop.visible = false;              // 幕后把布景吊上去
    C.mode = 'chase'; C.gait = 'sit'; C.x = 300; C.y = FLOOR; C.face = 1;
    L.x = 195; L.y = -140; st.foot = 1;
    tween(st, 'house', .18, 2.2);
    await wait(.5);
    snd.startBox(.2);
    sfx.silk(); await tween(st, 'show', 1, 2.1);
    await wait(.35);

    // 鸟：飞到台口正中，鞠躬鞠个没完，被猫一爪拨走
    B.mode = 'fly'; B.dir = 1; B.x = -30; B.y = 470; sfx.wings(1); if (birdRoot) birdRoot.scale.setScalar(2.1);
    focusX = 0;
    tween(B, 'x', 195, 1.3); await tween(B, 'y', FLOOR - 1, 1.3, t => 1 - (1 - t) * (1 - t));
    B.mode = 'perch'; B.head = 1; sfx.ruffle();
    await cheer(2.4);
    for (let k = 0; k < 6; k++) {
      await tween(st, 'birdBow', .55 + k * .07, .22); await tween(st, 'birdBow', 0, .2);
      if (k === 3) { C.gait = 'run'; C.run = 1; C.face = -1; tween(C, 'x', 238, .9); }
    }
    C.gait = 'sit'; C.run = 0;
    C.swipe = 1; sfx.ruffle(); tween(C, 'swipe', 0, .5, t => t);
    await wait(.12);
    B.mode = 'fly'; B.dir = -1; sfx.wings(1);
    tween(B, 'x', PERCH[0].x, 1.2); await tween(B, 'y', PERCH[0].y, 1.2, t => Math.sin(t * Math.PI / 2));
    B.mode = 'perch'; B.head = 0; B.x = PERCH[0].x; B.y = PERCH[0].y;
    C.gait = 'run'; C.run = 1; C.face = 1; await tween(C, 'x', 304, .8); C.gait = 'sit'; C.run = 0; C.face = 1;   // 回去，背对着观众坐下
    await wait(.3);

    // 皮影鹿：两根杆子举着从左边进来，杆子缠住了，整个转了一圈才转过来
    sDeer.vis = true; focusX = X(70);
    await slide(sDeer, 66, 1.8, 3);
    await cheer(2.4);
    await tween(sDeer, 'spin', Math.PI * 2, 1.15, t => t * t * (3 - 2 * t));
    sDeer.spin = 0;
    await tween(sDeer, 'wig', .12, .12); await tween(sDeer, 'wig', -.08, .14); await tween(sDeer, 'wig', 0, .15);
    await bow(sDeer, 1);
    await wait(.2);

    // 毛毡小鹿：从右边一蹦一蹦进来，头上顶着一团毛毡雪；抖了好几下才抖掉
    fDeer.vis = true; lump.vis = true; focusX = X(160);
    await slide(fDeer, 158, 2.4, 9);
    await cheer(2.4);
    for (let k = 0; k < 3; k++) { await tween(fDeer, 'wig', .1, .07); await tween(fDeer, 'wig', -.1, .09); }
    await tween(fDeer, 'wig', 0, .08);
    await wait(.35);
    for (let k = 0; k < 5; k++) { await tween(fDeer, 'wig', .14, .055); await tween(fDeer, 'wig', -.14, .06); }
    tween(fDeer, 'wig', 0, .08);
    lumpOn = false; lump.x0 = lump.x; lump.y0 = lump.y; lump.k = 0;
    await tween(lump, 'k', 1, .7, t => t); snd.puff(); lump.spin = 0;
    await bow(fDeer, 1);
    await wait(.2);

    // 玻璃树：从台板下升上来；轻轻一欠身，一颗红玻璃掉下来，大家装没听见
    tree.vis = true; jw.vis = true; focusX = X(232);
    sfx.step(.3); await tween(tree, 'y', FLOOR, 2.2);
    await cheer(2.4);
    await tween(tree, 'bow', .3, .7);
    jewelOn = false; jw.x0 = jw.x; jw.y0 = jw.y; jw.k = 0;
    tween(tree, 'bow', 0, .8);
    await tween(jw, 'k', 1, .55, t => t * t); snd.ting();
    st.freeze = 1; await wait(1.0); st.freeze = 0;   // 这一秒是笑点（大家装没听见），不收
    await wait(.25);

    // 灯笼：从顶上降下来；大家朝它鞠躬（连猫都转过身来），火苗低一下算是回礼
    focusX = 0; sfx.ignite();
    await tween(L, 'y', 560, 2.6);
    C.face = -1; fDeer.face = -1; sDeer.face = 1;
    await wait(.3);
    tween(st, 'catNod', 1, .5); tween(st, 'birdBow', .6, .5);
    await Promise.all([bow(sDeer, .9, .6, .7), bow(fDeer, .9, .6, .7), tween(tree, 'bow', .25, .6)]);
    tween(st, 'catNod', 0, .5); tween(st, 'birdBow', 0, .5); tween(tree, 'bow', 0, .5);
    await tween(st, 'nod', 1, .5); await wait(.25); await tween(st, 'nod', 0, .7);
    await wait(.25);

    // 全体朝观众鞠躬；猫又背过身去
    C.face = 1; fDeer.face = 1;
    await wait(.4);
    tween(st, 'birdBow', .6, .5);
    await Promise.all([bow(sDeer, 1, .6, .8), bow(fDeer, 1, .6, .8), tween(tree, 'bow', .3, .6)]);
    tween(tree, 'bow', 0, .6); tween(st, 'birdBow', 0, .5);
    await cheer(4, 18, 1.1, true);   // 全体鞠躬以后：最响、最长的一阵
    // 猫：最后才勉强点一下头
    await wait(.3);
    C.face = -1; await wait(.4);
    sfx.purr(true); await tween(st, 'catNod', .45, .35); await wait(.25); await tween(st, 'catNod', 0, .4); sfx.purr(false);
    C.face = 1;
    await wait(.55);

    // 3. 大幕落下；猫从幕前把节目单推到台口
    snd.stopBox(3);
    sfx.silk(); await tween(st, 'show', 0, 1.9);
    sDeer.vis = fDeer.vis = tree.vis = lump.vis = jw.vis = false;
    tween(st, 'house', .55, 2);
    await wait(.75);
    C.mode = 'chase'; C.gait = 'stalk'; C.x = 268; C.face = -1; prog.vis = true; prog.x = 268 - 34;
    camMode = 'prog';
    catFront = true;
    setTimeout(() => snd?.meow(), 350);   // 猫一出场叫一声（业主）
    C.stalkOn = true; tween(C, 'x', 232, 2.3, t => t);
    await until(() => C.x <= 232.5);
    C.stalkOn = false; C.gait = 'sit';
    await wait(.3);
    tween(st, 'progGlow', 1, 1);
    progReady = true;
    await wait(.9);   // 节目单在台口亮一下，自己打开（不用点）
    if (!progOpen) { progOpen = true; hap.light(); openProgramme({ text: extra.programme, auto: true, onClose: () => { progDone = true; } }); }
    await until(() => progOpen);
    await until(() => progDone);
    sfx.musicOnce(4);   // 业主：节目单之后，第 4 关（彩色玻璃）的音乐重新响起，完整演奏一遍再停
    // 4. 收尾：观众席暗下，幕再拉开，猫回凳子上睡；镜头回到窗前
    progReady = false; prog.vis = false; catFront = false;
    C.mode = 'sleep'; C.gait = 'sleep'; C.x = 330; C.y = STOOL.top; C.face = -1;
    B.mode = 'sleep'; B.x = PERCH[1].x; B.y = PERCH[1].y; if (birdRoot) birdRoot.scale.setScalar(1.5);
    // 接结尾的布景时，灯笼留在上面看不见的地方：放回第 1 关那个位置会挂在布景前面，镜头贴回布景时右上角露出一块黑影
    if (DROP) { L.x = 195; L.y = -140; } else { L.x = 312; L.y = 318; } st.foot = 0;
    tween(st, 'house', 0, 4);
    if (drop) drop.visible = true;               // 布景放回来：幕一拉开，又是结尾那扇窗
    if (greetLate) { greet = greetLate; opts.onReopen && opts.onReopen(); }   /* Merry Christmas 一开幕就在窗上（屏幕上那层字在幕布底下同时亮好） */
    camMode = 'home';
    await wait(.6);
    sfx.silk(); await tween(st, 'show', 1, 2.8);
    if (DROP) {
      // 镜头贴回布景，和屏幕上的结尾严丝合缝以后，把画面交还给结尾
      await until(() => homeT0 && T - homeT0 > 7.5 && cam.pos.distanceTo(DSHOT.pos) < .004);
      await wait(.6);
      cv.style.transition = 'opacity 1.2s'; cv.style.opacity = '0';
      await wait(1.3);
      ended = true; cv.remove(); renderer.dispose(); renderer.forceContextLoss();   // 立刻交还 WebGL 画布
      sfx.beds({ flame: 0, wind: 0 });
      opts.onEnd && opts.onEnd();
    }
  }
  let ended = false;
  let catFront = false, progReady = false, progOpen = false, progDone = false;

  // ---------- 提前准备（opts.go）----------
  // 业主 2026-12-07：第一次打开的手机上，谢幕第一帧要当场编着色器，合上的窗定在那里 4.5 秒才开幕。
  // 现在大树那边窗一合上、开始写 Merry Christmas 时就把谢幕搭好（画布藏着、不挡触碰），让显卡在后台把着色器编好；
  // 到了原来开演的那一刻（opts.go 兑现，带上那时才有的 greetLate / onReopen / onEnd）再挂上布景、开演。
  if (opts.go) {
    cv.style.pointerEvents = 'none';
    const warm = renderer.compileAsync(scene, camera).catch(() => {});
    const late = await opts.go; Object.assign(opts, late || {});
    await warm; cv.style.pointerEvents = ''; tBuild = performance.now();
  }
  if (DROP) await buildDrop();

  // ---------- 输入 ----------
  const startEl = document.createElement('div');
  startEl.style.cssText = 'position:fixed;inset:0;z-index:85;display:flex;align-items:flex-end;justify-content:center;padding-bottom:18vh;color:#f4ecdc;font:15px system-ui,"PingFang SC",sans-serif;letter-spacing:.2em;background:radial-gradient(ellipse at 50% 45%,rgba(6,8,12,0),rgba(6,8,12,.75))';
  startEl.textContent = '轻触开始';
  let started = false;
  if (DROP) {
    // 不用点：结尾停够了，自己开始。声音此刻可能还没被允许（手机要等下一次触碰），所以每次触碰都再解锁一次。
    started = true; sfx.unlock(); snd = createEncoreSound(sfx.base.ctx);
    paintDrop(); requestAnimationFrame(() => { cv.style.opacity = '1'; });
    setTimeout(run, 500);
  } else document.body.appendChild(startEl);
  cv.addEventListener('pointerup', () => sfx.unlock());
  cv.addEventListener('pointerdown', () => {
    sfx.unlock();
    if (!started) {
      started = true; sfx.unlock(); snd = createEncoreSound(sfx.base.ctx);
      startEl.style.transition = 'opacity 1s'; startEl.style.opacity = '0'; setTimeout(() => startEl.remove(), 1000);
      run(); return;
    }
    if (progReady && !progOpen) {
      progOpen = true; hap.light();
      openProgramme({ text: extra.programme, auto: true, onClose: () => { progDone = true; } });
      return;
    }
    // 轻触鼓掌的功能删了（业主）：开场之后的轻触只用来翻开节目单
  });
  startEl.addEventListener('pointerdown', e => { e.stopPropagation(); cv.dispatchEvent(new PointerEvent('pointerdown')); });

  // ---------- 主循环 ----------
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  const speed = +q.get('speed') || 1;
  let last = performance.now();
  function frame(ms) {
    if (ended) return;
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - last) / 1000) * speed; last = ms; const t = ms / 1000;
    if (started) T += dt;
    for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; const u = Math.min(1, w.t / w.dur); w.o[w.k] = w.from + (w.to - w.from) * w.f(u); if (u >= 1) { tweens.splice(i, 1); w.r(); } }
    for (let i = waiters.length - 1; i >= 0; i--) { const w = waiters[i]; if (T >= w.at || (w.pred && w.pred())) { waiters.splice(i, 1); w.r(); } }
    if (snd) snd.update();
    if (started && camMode === 'path') pathT += dt;

    // 雪
    for (let i = 0; i < SN; i++) { snowPos[i * 3 + 1] -= snowV[i] * dt; snowPos[i * 3] += Math.sin(t * .7 + i) * .02 * dt; if (snowPos[i * 3 + 1] < Y(410)) snowPos[i * 3 + 1] = Y(140); }
    snowGeo.attributes.position.needsUpdate = true;

    // 猫推节目单：伏低着一步一步往前拱
    if (C.stalkOn) C.stepT += dt * 2.2;
    C.stalk = C.gait === 'stalk' ? 1 : 0;

    dio.update(fake, dt, t, { lit: st.lit * (1 - .55 * st.nod), show: st.show, lampZ: Z.lamp, houseA: st.house });
    if (catRoot) {
      if (catFront) catRoot.position.z = Z.show + .06; else catRoot.position.z = Z.cat;
      catRoot.rotation.z += -st.catNod * .35 * (C.face < 0 ? -1 : 1);
    }
    if (birdRoot) birdRoot.rotation.z += -st.birdBow * .5 * (birdRoot.children[0] && birdRoot.children[0].scale.x < 0 ? -1 : 1);
    dio.lantern.group.rotation.z = Math.sin(st.nod * Math.PI) * .25;

    // 纸偶
    if (lumpOn) { lump.x = fDeer.x + 23 * fDeer.face; lump.y = fDeer.y - 63 + (fDeer.hopY || 0); lump.wig = fDeer.wig; }
    else if (lump.k !== undefined) { const k = lump.k; lump.x = lump.x0 + 46 * k; lump.y = lump.y0 + (FLOOR - lump.y0) * k * k - Math.sin(k * Math.PI) * 30; lump.wig = k * 5; }
    if (jewelOn) { const c = Math.cos(-tree.bow * .5), s = Math.sin(-tree.bow * .5); jw.x = tree.x + JEWEL_AT[0] * c - JEWEL_AT[1] * s; jw.y = tree.y + JEWEL_AT[0] * s + JEWEL_AT[1] * c; }
    else if (jw.k !== undefined) { const k = jw.k; jw.x = jw.x0 + 18 * k; jw.y = jw.y0 + (FLOOR - 4 - jw.y0) * k; }
    for (const f of figs) {
      f.o.visible = f.vis;
      if (!f.vis) continue;
      if (f.hopA) { f.hopT = (f.hopT || 0) + dt * 5.5; f.hopY = -Math.abs(Math.sin(f.hopT)) * f.hopA; } else f.hopY = 0;
      const idle = st.freeze ? 0 : Math.sin(t * 1.4 + f.ph) * .018;
      f.o.position.set(X(f.x), Y(f.y + f.hopY), f.z);
      f.o.scale.x = f.face;
      f.o.rotation.set(0, f.spin, -f.bow * .5 * f.face + f.wig + (f === lump || f === jw || f === prog ? 0 : idle));
    }
    prog.mat.emissive && prog.mat.emissive.set(0xffd9a0);
    prog.mat.emissiveMap = prog.mat.map; prog.mat.emissiveIntensity = st.progGlow * (.25 + .2 * Math.sin(t * 3));
    if (C.gait === 'stalk' || catFront) prog.x = C.x - 34;

    foot.intensity = approach(foot.intensity, st.foot * 8 * (1 - .4 * st.nod), 2, dt);
    houseFill.intensity = st.house * 5; amb.intensity = .3 + st.house * .35;

    // 镜头
    if (camMode === 'path') pathAt(pathT, want);
    else if (camMode === 'stage') { const s = STAGE(); want.pos.copy(s.pos).add(V3(focusX * .25 + Math.sin(t * .23) * .05, Math.sin(t * .31) * .03, 0)); want.look.copy(s.look).add(V3(focusX * .4, 0, 0)); }
    else if (camMode === 'prog') { want.look.set(X(214), Y(752), Z.show); want.pos.set(X(214) + .25, Y(690), Z.show + 3.2); }
    else if (camMode === 'home') { if (!homeT0) homeT0 = T; const s = STAGE(); const k = ease((T - homeT0) / 7.5); want.pos.copy(s.pos).lerp(HOME.pos, k); want.look.copy(s.look).lerp(HOME.look, k); }
    const r = camMode === 'path' ? 8 : 2.2;
    ['x', 'y', 'z'].forEach(k => { cam.pos[k] = approach(cam.pos[k], want.pos[k], r, dt); cam.look[k] = approach(cam.look[k], want.look[k], r, dt); });
    camera.position.copy(cam.pos); camera.lookAt(cam.look);

    // 谢幕不再放风声、火苗声这两层持续的嘶声（业主：一直有底噪；谢幕只留音乐和几个小音效）
    if (drop && drop.visible && (st.show > .01 || camMode === 'path')) paintDrop();
    const tf = performance.now(); renderer.render(scene, camera);
    if (!firstF) { firstF = 1; opts.onBuilt?.(Math.round(tf - tBuild), Math.round(performance.now() - tf)); }
  }
  let homeT0 = 0;
  requestAnimationFrame(frame);
  window.__enc = { st, C, B, L, get T() { return T; }, camera, cam };
}
