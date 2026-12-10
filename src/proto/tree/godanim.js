import { loadExtras } from '../../extras.js';
// 原型 B 第二版 · 神迹：完整音画预演。入口：/tree-c.html
//   ?at=秒      从某一秒开始（带声音），便于直接看某一段
//   ?q=0|1|2    画质档；?hud=0 隐藏左上角说明；?form=T01|T02|T03
// 时间轴：t = 音轨的秒数（AudioContext 时钟）。t<0 是窗前序幕（约 19 秒），t=0 门完全打开、音乐开始。
// 所有画面都只是 t 的函数，并且读 cue.json（与音轨同一次渲染导出），所以画面永远和声音对齐。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildWorld, radiusAt, OPT } from './world.js';
import { FIG } from './art.js';
import { buildDeer } from './deer3d.js';
import { mergeStatic } from './merge.js';
import { buildVillage, buildFestive } from './village3d.js';
import { createGreetSound, preloadGreetSound } from '../../art/greetsound.js';
import { buildDioramas } from './dioramas3d.js';
import { PLAQUE_STROKES } from '../../art/scene.js';
import { buildWindowFrame } from './window3d.js';
import { buildCottageExterior } from './cottage3d.js';
import { buildChristmas } from './christmas3d.js';
import { buildLantern } from '../../slice/world.js';
import { greenMaterials, evergreen, wreath } from './greenery3d.js';
import { buildSantaHat } from './santahat3d.js';
import cueA from './cue-A.json';
import cueB from './cue-B.json';
import cueC from './cue-C.json';

// 预载：第 5 关快结束时先把配乐的字节取回来（整条旅程只取一次）
let _music = null;
export function preloadGrandTree() { if (!_music) _music = fetch(new URL('./godcue-C2.m4a', import.meta.url)).then(r => r.arrayBuffer()); return _music; }

// opts.journey：整条旅程里从第 5 关接过来（或刷新后直接回到这里）。没有开始按钮、没有说明文字；
//   序幕停在提灯升起之前，等玩家一推；窗扇合上以后写 Merry Christmas，再进谢幕。
// opts.ctx：第 5 关已经解锁的 AudioContext（同一个，序幕里的风不用等手势）
// opts.onCovered：黑幕盖满以后调用（第 5 关在这时交还画布）
// opts.onLamp：光球落进煤油灯、灯光占满画面、窗刚浮出来的那一刻（第 5 关的背景音乐在这时开始淡掉）
export async function runGrandTree(opts = {}) {
const WT = { t0: performance.now(), log: [] }, wmark = k => WT.log.push([k, Math.round(performance.now() - WT.t0)]);   // ?perf=1：衔接时每一步花了多久（诊断用，上线前删）
const JOURNEY = !!opts.journey;
const CURTAIN = JOURNEY && !!opts.curtain;   // 菜单「选一场 · 谢幕」：直接停在合上的窗前，轻触一下就谢幕
let cover = null;
// 第 5 关接过来时不黑场：第 5 关停在最后一帧（画布还留着这张画），镜头像是慢慢往前推；大树在底下搭好以后浮上来。
//   ?bridge=light（默认）：第 5 关先化进一团暖光，大树从光里浮出来；?bridge=cross：第 5 关直接叠化成大树
const FROM = JOURNEY ? opts.fromCanvas || null : null, BRIDGE = ({ light: 'light', cross: 'cross' })[new URLSearchParams(location.search).get('bridge')] || 'ball';
const sleep = ms => new Promise(r => setTimeout(r, ms)), frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
// 光球：第 5 关彩色玻璃里的那颗光球自己飞出来。观众的眼睛一直跟着它（镜头跟着它走：背景往反方向退、放大、暗下去），
// 背后悄悄换成了窗前；光球最后落进窗台那盏煤油灯的灯光里，镜头再退开、来到窗前
const BALL = { fly: 5200 };
function ballBridge(ball) {
  const W = innerWidth, H = innerHeight, [x0, y0, s0] = ball || [W / 2, H * .3, 60], size = Math.max(24, s0);
  const layer = document.createElement('div'); layer.style.cssText = 'position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden';
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;will-change:transform,opacity;`;
  const core = document.createElement('div');   // 光球本身轻轻呼吸（飞的时候、在正中等大树搭好的时候都在呼吸，合成器上跑）
  core.style.cssText = 'position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#ffffff 0%,#fff3d6 12%,#ffd9a0 24%,rgba(255,190,110,.55) 42%,rgba(255,160,80,.18) 62%,rgba(255,140,60,0) 72%)';
  core.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.09)', opacity: .9 }], { duration: 1700, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
  el.appendChild(core); layer.appendChild(el); document.body.appendChild(layer); BALL.layer = layer; BALL.el = el;
  // 飞行路线：先轻轻离开玻璃（往上一提），然后划一道舒展的弧，落到画面正中（那里就是煤油灯的火），越飞越近（越来越大）
  const P = [[x0, y0, 1, 0], [x0 + W * .02, y0 - H * .05, 1.15, .14], [x0 + W * .2, y0 - H * .1, 1.5, .38], [W * .66, H * .3, 1.9, .62], [W * .5, H * .47, 2.6, 1]];
  const kf = P.map(([x, y, k, o]) => ({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k})`, offset: o }));
  BALL.anim = el.animate(kf, { duration: BALL.fly, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' });
  // 背景：镜头跟着光球走——第 5 关往光球运动的反方向退、放大一点、暗下去
  const bg = P.map(([x, y, k, o]) => ({ transform: `translate(${(-(x - x0) * .55).toFixed(1)}px,${(-(y - y0) * .55).toFixed(1)}px) scale(${(1 + .28 * o).toFixed(3)})`, opacity: Math.max(0, 1 - o * 1.6), offset: o }));
  FROM.style.transition = 'none'; FROM.style.transformOrigin = `${x0}px ${y0}px`;
  BALL.bg = FROM.animate(bg, { duration: BALL.fly, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' });
  BALL.t0 = performance.now();
  // 光球落定以后大树还没搭好（第一次打开、浏览器没缓存时要等十来秒）：黑里慢慢下起很稀的雪，围着光球飘——
  //   像屏住呼吸等着，不像在加载。全是合成器上跑的动画，主线程卡着搭场景时也照样在动；大树浮上来时淡掉
  setTimeout(() => {
    if (BALL.ready) return;
    const snow = document.createElement('div'); snow.style.cssText = 'position:absolute;inset:0;opacity:0';
    layer.insertBefore(snow, el);
    for (let i = 0; i < 26; i++) {
      const f = document.createElement('div'), s = 2 + Math.random() * 3.2, x = Math.random() * W, dur = 9000 + Math.random() * 7000, sway = (Math.random() - .5) * 60;
      f.style.cssText = `position:absolute;left:${x.toFixed(0)}px;top:0;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;border-radius:50%;background:rgba(255,246,230,${(.35 + Math.random() * .4).toFixed(2)});will-change:transform`;
      f.animate([{ transform: `translate(0,-20px)` }, { transform: `translate(${(sway * .6).toFixed(0)}px,${(H * .5).toFixed(0)}px)` }, { transform: `translate(${sway.toFixed(0)}px,${(H + 20).toFixed(0)}px)` }], { duration: dur, delay: -Math.random() * dur, iterations: Infinity, easing: 'linear' });
      snow.appendChild(f);
    }
    BALL.snow = snow; snow.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 2600, easing: 'ease-out', fill: 'forwards' });
  }, BALL.fly + 400);
}
if (JOURNEY) {
  cover = document.createElement('div');
  if (FROM) {
    cover.style.cssText = 'position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;transition:opacity 2.6s ease-in;'
      + 'background:radial-gradient(ellipse 80% 60% at 50% 52%,#fff0cf 0%,#ffd28c 30%,#c98740 62%,#3c2210 100%)';
    document.body.appendChild(cover);
    try { opts.onFreeze?.(); } catch (e) { console.warn(e); }
    FROM.style.transformOrigin = '50% 50%'; FROM.style.transition = 'transform 9s cubic-bezier(.25,0,.2,1)';
    if (BRIDGE !== 'ball') { await frames(); FROM.style.transform = 'scale(1.16)'; }
    if (BRIDGE === 'ball') { cover.style.background = '#000'; cover.style.opacity = '0'; ballBridge(opts.ball); }
    if (BRIDGE === 'light') { cover.style.opacity = '1';   // 光在等的时候慢慢呼吸（合成器上跑：大树搭场景卡住主线程时也照样动）
      cover.animate([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.1)', filter: 'brightness(1.08)' }], { duration: 2600, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' }); }
    await sleep(BRIDGE === 'light' ? 2700 : 500);
  } else {
    cover.style.cssText = 'position:fixed;inset:0;z-index:70;background:#000;pointer-events:none;opacity:1';
    document.body.appendChild(cover);
  }
  const st0 = document.getElementById('stage'); if (st0) st0.style.display = 'none';
  if (!CURTAIN) import('../../progress.js').then(m => m.save('epi'));
  await sleep(60);
}
const qs = new URLSearchParams(location.search);
const form = (qs.get('form') || 'T02').toUpperCase();
// C2 = 冻结的 C ＋ 静止段不再一刀切、重击前有预告、叠一层自然声；时间点与 C 完全相同
const MUS = JOURNEY ? 'C2' : ({ A: 'A', B: 'B', C: 'C', C2: 'C2' })[(qs.get('mus') || 'C2').toUpperCase()] || 'C2';
const cue = { A: cueA, B: cueB, C: cueC, C2: cueC }[MUS];
// 回放时把"止"前后拉长（音乐文件本身一个字节都不动，只在解码后拼接）：
//   ?roll=1（默认；?roll=0 关掉）：28 小节——最后一个心跳小节（A 和弦＋定音鼓/大鼓/钹的滚奏）——多奏一遍，铺垫更长，渐强一路往上
//   ?hush=0.4（默认，秒）：声音完全停住的那一段中间多停一会儿
// 所有时间点（小节、心跳、镜头、段落）一起往后挪，画面和声音始终对齐；XT(原始秒数) = 拉长后的秒数
const EXT = (MUS === 'C' || MUS === 'C2') ? (() => { const r = qs.has('roll') ? +qs.get('roll') : 1, h = qs.has('hush') ? +qs.get('hush') : .4;
  return { at: cueC.bar[28], len: r ? cueC.bar[29] - cueC.bar[28] : 0, hushAt: 71.7, hush: Math.max(0, h) }; })() : null;   // 71.7：门控余音落尽之后、钹的渐强起来之前，真正的零
const XT = x => !EXT || x <= EXT.at + 1e-6 ? x : x + EXT.len + (x >= EXT.hushAt ? EXT.hush : 0);
if (EXT && !cueC.__ext) {
  const dup = cueC.beats.filter(b => b.t >= EXT.at - 1e-6 && b.t < EXT.at + EXT.len - 1e-6).map(b => ({ ...b }));   // 多奏的那一遍里的心跳
  const walk = (o, key) => { if (typeof o === 'number') return key === 'v' || key === 'k' ? o : XT(o);
    if (Array.isArray(o)) return o.map(x => walk(x, key)); if (o && typeof o === 'object') { for (const k of Object.keys(o)) o[k] = walk(o[k], k); return o; } return o; };
  for (const k of Object.keys(cueC)) if (k !== 'variant' && k !== 'beats') cueC[k] = walk(cueC[k], k);
  for (const b of cueC.beats) if (b.t >= EXT.at - 1e-6) b.t += EXT.len + (b.t >= EXT.hushAt ? EXT.hush : 0);   // 原来的心跳挪到第二遍（含小节第一拍那一下）
  cueC.beats.push(...dup); cueC.beats.sort((a, b) => a.t - b.t); cueC.__ext = true;
}
// 解码后的音轨按同样的规则拼接
function extendBuffer(ac, b) {
  if (!EXT) return b;
  const sr = b.sampleRate, E = Math.round(EXT.at * sr), L = Math.round(EXT.len * sr), H = Math.round(EXT.hushAt * sr), HN = Math.round(EXT.hush * sr), X = Math.round(.35 * sr);
  const out = ac.createBuffer(b.numberOfChannels, b.length + L + HN, sr), dB = x => Math.pow(10, x / 20);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const s = b.getChannelData(c), o = out.getChannelData(c);
    o.set(s.subarray(0, E), 0);
    if (L) for (let i = 0; i < L + X; i++) {   // 第一遍：原样（尾巴带着门控的自然衰减再淡出 0.35 秒，盖在第二遍的那一记心跳下面）
      const k = i < L ? 1 : Math.cos((i - L) / X * Math.PI / 2) ** 2; o[E + i] += s[E + i] * k * dB(-1 + .5 * Math.min(1, i / L)); }
    for (let j = E; j < H; j++) { const u = Math.min(1, (j - E) / Math.max(1, L)); o[j + L] += s[j] * dB(L ? -.5 + 1 * u : 0); }   // 第一遍 −1→−0.5 dB，第二遍 −0.5→+0.5 dB：两遍连起来一路往上，但不抢重击的响度
    o.set(s.subarray(H), H + L + HN);                                                                              // 中间是 HN 个采样的真正的静
    for (let i = E; i < H + L; i++) { const v = o[i], a = Math.abs(v); if (a > .9) o[i] = Math.sign(v) * (.9 + .09 * Math.tanh((a - .9) / .09)); }   // 软限幅，不会削波
  }
  return out;
}
const mobile = matchMedia('(pointer: coarse)').matches;
const quality = qs.has('q') ? +qs.get('q') : mobile ? 1 : 2;
const PRO = 19, PULL0 = -15.6, PULL1 = -9.6, LAMP0 = -8.4;   // 序幕：NOËL 特写静静停 3.4 秒 → 退开看整扇窗（停稳）→ 停 1.2 秒 → 灯才开始升
const LOW = .55;                                   // 仰视：镜头真实上仰的比例（其余靠移轴补），竖线对称地往上收，显得高大                                   // 序幕秒数
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 关键帧：[[t, v], …]，段内平滑
const kf = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return lerp(k[i - 1][1], k[i][1], ss(k[i - 1][0], k[i][0], t)); return k[k.length - 1][1]; };
const C = cue, BAR = C.bar;                       // BAR[b] = 第 b 小节开始的秒数
const T = (b, e = 0) => { const i = Math.floor(b); return BAR[i] + (b - i + e / 6) * (BAR[i + 1] - BAR[i]); };
C.big.forEach(b => { b.light = Math.max(b.light, b.sound - .04); });   // 光和鼓点同时落下（第 1 跳原来早 0.4 秒，先白一下才听到）
const STILL0 = C.stillFrom, STRIKE = C.strike, FAR = 2000;

/* ---------- 渲染 ---------- */
wmark('bridge');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][quality]));
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.appendChild(renderer.domElement);
if (JOURNEY) renderer.domElement.style.cssText = 'position:fixed;inset:0;display:block;touch-action:none' + (FROM ? ';z-index:3;opacity:0' : '');
const camera = new THREE.PerspectiveCamera(50, 1, .05, FAR);
const world = buildWorld(renderer, { quality, form, peaks: true });
const { scene, U } = world;
world.snow.visible = false;
U.uMistAz.value = 3.5; U.uMistV.value = 7; U.uMistK.value = .2;   // 雾：横向的、淡的，不再是竖的污痕
// 对岸：立体的村庄与松林，替换平面剪影
world.billboard.forEach(b => { if (b !== world.deer) b.visible = false; });
let villageHouses = []; { const vb = buildVillage({ envMap: world.envMap, quality, avoid: [{ x: 0, z: 89, r: 22 }, ...[.16, .08, 0, -.08, -.16].map(o => ({ x: Math.cos(-Math.PI / 2 + o) * 104, z: Math.sin(-Math.PI / 2 + o) * 104, r: 15 }))] }), vg = vb.group; villageHouses = vb.houses; mergeStatic(vg, c => c.isInstancedMesh || c.isPoints); scene.add(vg); }   // 村子：房子的零件按材质合并（静态的）   // 窗所在的那间屋子周围不种树                       // 换成下面可以停住、倒流的雪
const xmas = buildChristmas({ world, quality }); world.tree.add(xmas.group);   // 圣诞的红：红球、红丝绒带、蝴蝶结
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality >= 1 ? 4 : 0 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .5, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());
function resize() { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/* ================= 窗（占位）：序幕与最后的回望 ================= */
// 尺寸直接取正式版开场那扇窗的设计稿（390×844，窗洞 310 宽、半圆拱），1 设计单位 = WS 米
const WZ = 76, WW = 6.4, WS = WW / 310, WBOT = 2.85, WH = 684 * WS, WY = WBOT + WH / 2, ARCH_Y = WY + WH / 2 - WW / 2;
const ay = yd => WBOT + (744 - yd) * WS;            // 设计稿的 y → 世界 y
const room = new THREE.Group(); scene.add(room);
let sillY, windowFrame = null;
const gold = new THREE.MeshStandardMaterial({ color: 0xc8984e, metalness: .9, roughness: .3, envMap: world.envMap, emissive: 0x3a2008 });
{
  // 窗：立体的工艺品画框（轮廓沿用正式版的窗）；墙上给它留出位置
  const frame3 = buildWindowFrame({ envMap: world.envMap, quality, plaqueStrokes: PLAQUE_STROKES, open: { w: WW, h: WH } });
  frame3.group.position.set(0, WBOT, WZ); room.add(frame3.group); windowFrame = frame3;
  const FX = frame3.outer.x, FY0 = WBOT + frame3.outer.bottom, FY1 = WBOT + frame3.outer.top;
  const wallS = new THREE.Shape(); wallS.moveTo(-15, -1); wallS.lineTo(15, -1); wallS.lineTo(15, 22); wallS.lineTo(-15, 22); wallS.closePath();
  const hole = new THREE.Path(); hole.moveTo(-FX, FY0); hole.lineTo(-FX, FY1); hole.lineTo(FX, FY1); hole.lineTo(FX, FY0); hole.closePath();
  wallS.holes.push(hole);
  // 屋里的灯：暖的，从侧上方照着铜框，让线脚和卷须有高光
  const key = new THREE.PointLight(0xffb070, 22, 30, 1.5); key.position.set(-4.5, WBOT + 11, WZ + 7); room.add(key);
  const fillL = new THREE.PointLight(0xffa060, 8, 24, 1.5); fillL.position.set(5, WBOT + 3, WZ + 6); room.add(fillL);
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(wallS, 24), new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: .9, emissive: 0x1a0f08, side: THREE.DoubleSide }));
  wall.position.z = WZ; room.add(wall);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(WW + .6, .16, .9), new THREE.MeshStandardMaterial({ color: 0x3e1219, roughness: .6, metalness: .1, emissive: 0x12040a })); sill.position.set(0, WBOT - .08, WZ + .45); room.add(sill);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(WW + .7, .05, .05), gold); lip.position.set(0, WBOT + .005, WZ + .9); room.add(lip);
  sillY = WBOT;
  // 屋子本身：没有前墙的盒子（前墙就是上面那面带窗的墙）；从湖上看进窗里，是一间点着灯的暖屋
  const roomMat = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: .9, emissive: 0x140a05 });
  const RW = 30, RH = 22, RD = 26;
  for (const [w, h, x, y, z, ry, rx] of [[RW, RH, 0, RH / 2, WZ + RD, Math.PI, 0], [RD, RH, -RW / 2, RH / 2, WZ + RD / 2, Math.PI / 2, 0], [RD, RH, RW / 2, RH / 2, WZ + RD / 2, -Math.PI / 2, 0], [RW, RD, 0, RH, WZ + RD / 2, 0, Math.PI / 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), roomMat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); room.add(m);
  }
  // 屋里的地板：深色的木头，窗下一块暖的光
  const floorC = document.createElement("canvas"); floorC.width = 512; floorC.height = 512; { const g = floorC.getContext("2d"); g.fillStyle = "#1a0e09"; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#1f110b" : "#170c08"; g.fillRect(i * 32, 0, 31, 512); g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(i * 32 + 31, 0, 1, 512); } }
  const floorTex = new THREE.CanvasTexture(floorC); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .55, metalness: .1 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, .04, WZ + 15); room.add(floor);

  const lamp = new THREE.PointLight(0xffa860, 10, 18, 1.6); lamp.position.set(-3, WBOT + 1.5, WZ + 6); room.add(lamp);
  // 屋里深处的一面暖墙：从湖上望进窗，看到的是点着灯的屋子，不是一个黑洞（屋里往外看时这面墙在身后，看不见）
  const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(RW, RH), new THREE.MeshBasicMaterial({ map: (() => {
    // 一池暖光，四周暗下去；下半截是壁炉台那样一道更亮的光带
    const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d');
    g.fillStyle = '#1c0d06'; g.fillRect(0, 0, 256, 192);
    let r = g.createRadialGradient(128, 140, 4, 128, 130, 150); r.addColorStop(0, 'rgba(255,170,90,.95)'); r.addColorStop(.35, 'rgba(170,85,35,.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 192);
    for (const [x, y, s] of [[60, 70, 40], [196, 70, 40]]) { r = g.createRadialGradient(x, y, 1, x, y, s); r.addColorStop(0, 'rgba(255,190,110,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 192); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() })); backGlow.position.set(0, RH / 2, WZ + RD - .05); backGlow.rotation.y = Math.PI; room.add(backGlow);
  room.add(buildCottageExterior({ envMap: world.envMap, W: RW, H: RH, D: RD, z: WZ, win: { w: WW, bot: WBOT, h: WH } }));
}
// 窗扇：铅条镶的玻璃（和正式版的窗同一种金），开门之前玻璃上有一层薄霜
const DOOR_H = WH - WW / 2;                         // 窗扇只到拱的起点；拱上那块是固定的
// （画到 1024 宽、所有线和点按比例加粗：原来 320 宽时，交点上的小金点和铅条只有一两个像素，镜头一动就闪）
const doorTex = (() => { const K = 3.2, w = Math.round(320 * K), h = Math.round(w * DOOR_H / (WW / 2)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.scale(K, K); const W0 = 320, H0 = h / K;
  const fr = g.createRadialGradient(W0 * .5, H0 * .55, W0 * .1, W0 * .5, H0 * .5, H0 * .6); fr.addColorStop(0, 'rgba(200,220,240,.05)'); fr.addColorStop(1, 'rgba(210,225,240,.32)'); g.fillStyle = fr; g.fillRect(0, 0, W0, H0);
  g.strokeStyle = '#e3c77c'; g.lineWidth = 3.6; const step = W0 / 4;
  g.save(); g.beginPath(); g.rect(14, 14, W0 - 28, H0 - 28); g.clip();
  for (let k = -H0 / step; k < W0 / step + H0 / step; k++) { g.beginPath(); g.moveTo(k * step, 0); g.lineTo(k * step + H0, H0); g.stroke(); g.beginPath(); g.moveTo(k * step, 0); g.lineTo(k * step - H0, H0); g.stroke(); }
  g.restore(); g.fillStyle = '#e3c77c'; for (let y = step / 2; y < H0; y += step * .5) for (let x = (Math.round(y / (step * .5)) % 2) * step / 2; x <= W0; x += step) { g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fill(); }
  g.lineWidth = 12; g.strokeStyle = '#c9a24e'; g.strokeRect(6, 6, W0 - 12, H0 - 12); g.lineWidth = 2; g.strokeStyle = '#7d5f27'; g.strokeRect(13, 13, W0 - 26, H0 - 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; })();
const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, transparent: true, depthWrite: false, roughness: .55, metalness: .25, emissive: 0xffffff, emissiveMap: doorTex, emissiveIntensity: .22, side: THREE.DoubleSide });
const doors = [-1, 1].map(sd => {
  const pivot = new THREE.Group(); pivot.position.set(sd * WW / 2, WBOT + DOOR_H / 2, WZ + .06); room.add(pivot);
  const d = new THREE.Mesh(new THREE.PlaneGeometry(WW / 2, DOOR_H), doorMat); d.position.x = -sd * WW / 4; pivot.add(d); return pivot;
});
// 系住两扇窗的丝绒蝴蝶结：两个耳、一个结、两条飘带
const bow = new THREE.Group(), bowP = { loops: [], tails: [], knot: null };
{ const velvet = new THREE.MeshPhysicalMaterial({ color: 0x8a1420, roughness: .6, sheen: 1, sheenColor: new THREE.Color(0xff6070), sheenRoughness: .4, emissive: 0x200306 });
  for (const sd of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(.2, .055, 10, 32), velvet); loop.scale.set(1.25, .8, .45); loop.position.set(sd * .24, .04, 0); loop.rotation.z = sd * .25; bow.add(loop); bowP.loops.push(loop);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, .02), V(sd * .1, -.25, .05), V(sd * .06, -.5, .03), V(sd * .14, -.75, .06)]), 20, .045, 8), velvet); tail.scale.z = .45; bow.add(tail); bowP.tails.push(tail); }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), velvet); knot.scale.set(1, 1.2, .7); bow.add(knot); bowP.knot = knot; }
bow.position.set(0, WBOT + DOOR_H * .55, WZ + .2); room.add(bow);
const winStarPos = V(0, ay(146), WZ + .12);         // 正式版窗里那颗星的位置
const winStar = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 16 }, (_, k) => { const a = k / 16 * Math.PI * 2 - Math.PI / 2, r = (k % 2 ? .42 : k % 4 ? .78 : 1) * .5; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); }))), new THREE.MeshBasicMaterial({ color: 0x302010 })); winStar.position.copy(winStarPos); room.add(winStar);
// 提灯：用前面五关里那盏同一款灯（黄铜底座、四根细柱、玻璃罩、穹顶盖和提环、会颤的水滴形火苗）
const lantern = new THREE.Group(), lanModel = buildLantern(), lanLight = lanModel.light; room.add(lantern);
lanModel.group.scale.setScalar(1.25 * 2.6); lantern.add(lanModel.group); lanLight.intensity = 6; lanLight.distance = 8;
// 窗台上：第 5 关留下的那棵十字交叉的小树，罩在玻璃罩里（序幕开头玻璃罩淡去、小树收起）
const globe = new THREE.Group(); globe.position.set(-1.5, sillY, WZ + .45); room.add(globe);
const domeMat = new THREE.MeshStandardMaterial({ color: 0xcfe0ff, transparent: true, opacity: .16, roughness: .05, metalness: .9, envMap: world.envMap, envMapIntensity: 2, depthWrite: false });
const dome = new THREE.Mesh(new THREE.SphereGeometry(.42, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); dome.position.y = .12; dome.scale.y = 1.35; globe.add(dome);
globe.add(new THREE.Mesh(new THREE.CylinderGeometry(.46, .5, .12, 32), new THREE.MeshStandardMaterial({ color: 0x3e1219, roughness: .5, emissive: 0x12040a })));
{ const rim = new THREE.Mesh(new THREE.TorusGeometry(.44, .02, 6, 48), gold); rim.rotation.x = Math.PI / 2; rim.position.y = .1; globe.add(rim); }
const domeTree = new THREE.Group(); domeTree.position.y = .1; globe.add(domeTree);
{ const c = document.createElement('canvas'); c.width = 128; c.height = 192; const g = c.getContext('2d'); g.translate(64, 100); g.scale(.95, 1.4); g.fillStyle = '#e3c77c'; FIG.fir(g);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tx, alphaTest: .5, side: THREE.DoubleSide, metalness: .8, roughness: .3, envMap: world.envMap, emissive: 0x3a2008 });
  for (const a of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.5, .75), m); p.position.y = .37; p.rotation.y = a; domeTree.add(p); } }
// 屋里：窗台后沿躺着一条松枝与冬青（不挡铭牌），两头各一个小红结；窗左边墙上挂一个花环
{ const gm = greenMaterials(world.envMap);
  const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(V(lerp(-WW / 2 - .1, WW / 2 + .1, u), sillY + .12 + .05 * Math.sin(u * 19), WZ + .16 + .05 * Math.sin(u * 13))); }
  room.add(evergreen(new THREE.CatmullRomCurve3(pts), { r: .16, density: 70, berries: .9, seed: 21, mats: gm }));
  const w = wreath(1.25, gm, { thick: .26, seed: 23, bowScale: .8 }); w.position.set(-(windowFrame.outer.x + 2.4), WBOT + 7.5, WZ + .12); room.add(w);
  const w2 = wreath(1.25, gm, { thick: .26, seed: 25, bowScale: .8 }); w2.position.set(windowFrame.outer.x + 2.4, WBOT + 7.5, WZ + .12); room.add(w2); }
// 回望时窗台右边多了一顶红帽子：序幕时还没有，旅程回来才看见（帽子的主人今晚来过、歇着呢，人不出场）
const santaHat = buildSantaHat(); santaHat.scale.setScalar(1.3); santaHat.position.set(2.55, sillY, WZ + .5); santaHat.rotation.y = -Math.PI / 2 + .35; santaHat.visible = false; room.add(santaHat);   // 帽尖朝窗的中间耷拉，衬着窗玻璃看得出帽子的轮廓
function roomAt(t) {
  santaHat.visible = t >= S7 - .05;
  domeMat.opacity = .16 * (1 - ss(PULL0 - .9, PULL0 + .6, t)); dome.visible = t < PULL0 + .6; domeTree.scale.setScalar(1 - ss(PULL0 - .2, PULL0 + .4, t) + 1e-3);
  // 提灯升到星的正下方停住，然后整盏灯轻轻往上一送、收成一点，融进星里（星同时亮起）；不在星前面晃，不会一遮一露地闪
  const up = ss(LAMP0, -4.8, t), mg = ss(-4.7, -3.6, t);
  lantern.position.set(lerp(1.6, 0, up), lerp(lerp(sillY + .3, winStarPos.y - .95, up), winStarPos.y, mg) + Math.sin(t * 1.2) * .05 * up * (1 - ss(-5.6, -4.8, t)), WZ + lerp(lerp(.55, .5, up), .2, mg));
  lantern.scale.setScalar(Math.max(1e-3, 1 - mg)); lanLight.intensity = 6 * (1 - mg); lanModel.flame.material.uniforms.uTime.value = wclock(t);
  if (HOLD.lift > 1e-4) { lantern.position.y += HOLD.lift; lanLight.intensity *= 1 + HOLD.lift * 4; }   // 等玩家时：灯想往上走
  const lit = Math.max(ss(-4.4, -3.4, t), ss(HOME - .4, HOME + .6, t));   // 火团回到窗上的星时亮
  winStar.material.color.setRGB(.19 + 1.6 * lit, .12 + 1.2 * lit, .06 + .6 * lit);
  // 蝴蝶结被解开：右边的飘带被轻轻一拉、拉长，两个耳先后从结里抽出来、缩没；结松成一个小折；
  // 然后整条带子从窗扇上滑下来，带着空气阻力飘落（左右轻摆、慢慢翻转），落到窗台上平躺。窗扇随后打开
  { const pu = 1 + .1 * Math.sin(t * 3.5) * ss(-3.6, -3.0, t) * (1 - ss(-3.0, -2.7, t));
    const pull = ss(-3.0, -2.1, t);
    bowP.loops.forEach((l, i) => { const sd = i ? 1 : -1, u = ss(-3.0 + i * .3, -2.35 + i * .3, t);
      l.position.set(sd * .24 * (1 - u), .04 - .03 * u, 0); l.scale.set(1.25 * (1 - .92 * u) + .01, .8 * (1 - .9 * u) + .01, .45); l.rotation.z = sd * (.25 + .6 * u); });
    bowP.tails.forEach((tl, i) => { const sd = i ? 1 : -1; tl.scale.y = 1 + (sd > 0 ? .7 : .25) * pull; tl.rotation.z = sd * .18 * pull; });
    bowP.knot.scale.set(1 - .45 * pull, 1.2 - .6 * pull, .7);
    // 飘落像一片叶子/一条丝带：左右滑翔、往运动方向侧倾，摆到两头时几乎停住、经过中间时下落最快；两条飘带一直在抖
    const T0 = -2.0, y0 = WBOT + DOOR_H * .55, yl = WBOT + .08, w = 1.7, vt = 1.7;
    bowP.tails.forEach((tl, i) => { tl.rotation.x = 0; });
    if (t <= T0) { bow.position.set(0, y0, WZ + .2); bow.rotation.set(0, 0, 0); }
    else { const dt = t - T0; let y = y0, x = 0, tl = -1, k = 0, n = Math.ceil(dt / .02);
      for (let j = 1; j <= n; j++) { const tt = Math.min(dt, j * .02), h = tt - k; k = tt; const ramp = 1 - Math.exp(-tt * 2.2);
        y -= vt * ramp * (.65 + .35 * Math.abs(Math.cos(w * tt))) * h; if (y <= yl) { y = yl; tl = tt; break; } }
      const dd = tl > 0 ? tl : dt, amp = .22 * (1 - Math.exp(-dd * 1.2)), sw = Math.sin(w * dd), cw = Math.cos(w * dd), flat = tl > 0 ? ss(0, .5, dt - tl) : 0;
      bow.position.set(amp * sw, y, WZ + .2 + .5 * ss(0, 3, dd));
      bow.rotation.set(lerp(.08 * Math.sin(w * 2 * dd), -Math.PI / 2, flat), .18 * dd, lerp(.32 * cw * (1 - Math.exp(-dd * 1.5)), .3, flat));
      bowP.tails.forEach((tl2, i) => { const sd = i ? 1 : -1, fl = (1 - flat) * Math.min(1, dd * 2);
        tl2.rotation.z = sd * .18 + fl * (.12 * Math.sin(dd * 3.1 + i * 1.7) + .1 * cw);
        tl2.rotation.x = fl * .1 * Math.sin(dd * 2.6 + i * 2.3); }); }
    bow.scale.setScalar(pu); }
  const open = ss(-1.5, 2, t) * (1 - ss(CLOSE0, CLOSE1, t));
  doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * -open * 1.9; });
}

/* ================= 地平线上的五个小布景与五团火 ================= */
const DIO = [
  { az: -Math.PI / 2 + .16, fig: 'house', kind: 'paper' }, { az: -Math.PI / 2 + .08, fig: 'deer', kind: 'shadow' },
  { az: -Math.PI / 2, fig: 'fir', kind: 'globe' }, { az: -Math.PI / 2 - .08, fig: 'cat', kind: 'felt' }, { az: -Math.PI / 2 - .16, fig: 'chapel', kind: 'glass' },
];
const DIOR = buildDioramas({ envMap: world.envMap, FIG });
DIO.forEach(d => {
  d.pos = V(Math.cos(d.az) * 104, 2.2, Math.sin(d.az) * 104);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 70); g.scale(.75, .75); g.fillStyle = '#ffcf8a'; g.strokeStyle = '#ffcf8a'; g.lineCap = 'round'; FIG[d.fig](g);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  { const dm = DIOR.make(d.kind); mergeStatic(dm.root); dm.root.position.set(d.pos.x, 0, d.pos.z); dm.root.rotation.y = Math.atan2(-d.pos.x, -d.pos.z); scene.add(dm.root); d.model = dm; }
  d.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: 0x000000, transparent: true, depthWrite: false })); d.sprite.scale.set(4, 4, 1); d.sprite.position.copy(d.pos); scene.add(d.sprite);
  d.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); d.halo.scale.set(9, 9, 1); d.halo.position.copy(d.pos); scene.add(d.halo);
});
// 出发时间来自音轨；到达树脚时间错开；最后都被底座吞没
const ARR = [C.flames.merge + .3, C.flames.merge + 1.4, C.flames.merge + 2.4, C.flames.merge + 3.6, C.flames.merge - .2];
const SWALLOW = C.flames.swallowed;
const TRAIL = 70;
// 五团火：同一族暖光，但各带一点自己材料的色温（纸偏奶油、影偏深琥珀、雪偏冷白、毡偏玫瑰、玻璃偏金）
const FCOL = { paper: [1.0, .76, .46], shadow: [1.0, .5, .2], snow: [.9, .88, .95], felt: [1.0, .56, .42], glass: [1.0, .72, .3] };
const flames = DIO.map((d, i) => {
  const fc = FCOL[d.kind] || [1.0, .66, .3]; d.halo.material.color.setRGB(fc[0], fc[1] * .92, fc[2] * .8);
  const pos = new Float32Array(TRAIL * 3), a = new Float32Array(TRAIL);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uPix: { value: renderer.getPixelRatio() }, uSize: { value: d.kind === 'felt' ? 2.2 : d.kind === 'glass' ? 1.1 : 1.5 }, uSharp: { value: d.kind === 'glass' ? 1 : 0 }, uCol: { value: new THREE.Color(...fc) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aA; uniform float uPix, uSize; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aA > 0.0 ? min(uPix * uSize * (6.0 + 26.0 * aA) * 12.0 / -mv.z, 140.0) : 0.0; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uSharp; uniform vec3 uCol; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.0; if (d > 1.0) discard;
      float core = exp(-d * d * 5.0); float cross_ = uSharp * (exp(-abs(q.x) * 40.0) + exp(-abs(q.y) * 40.0)) * (1.0 - d);
      gl_FragColor = vec4(uCol * (core + cross_ * .8) * vA * 1.4, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  return { i, d, kind: d.kind, dep: C.flames.depart[i], arr: ARR[i], pts, pos, a };
});
function flamePos(f, t, out) {
  const start = f.d.pos, entry = V(Math.cos(f.d.az + .9) * 13, 1.4, Math.sin(f.d.az + .9) * 13);
  if (t < f.dep) return out.copy(start);
  if (t < f.arr) {
    let p = (t - f.dep) / (f.arr - f.dep);
    p = f.kind === 'glass' ? p * p * (3 - 2 * p) : f.kind === 'felt' ? Math.pow(p, .85) : p;
    const mid = start.clone().lerp(entry, .5); mid.y += f.kind === 'shadow' ? 0 : 9;
    out.copy(start).multiplyScalar((1 - p) * (1 - p)).addScaledVector(mid, 2 * (1 - p) * p).addScaledVector(entry, p * p);
    const dir = entry.clone().sub(start).normalize(), side = V(-dir.z, 0, dir.x);
    if (f.kind === 'paper') { out.addScaledVector(side, Math.sin(p * Math.PI * 9) * 3 * (1 - p)); out.y += Math.abs(Math.sin(p * Math.PI * 4.5)) * 2 * (1 - p); }
    if (f.kind === 'shadow') out.y = .4 + Math.abs(Math.sin(p * Math.PI * 7)) * 2.6 * (1 - .5 * p);
    if (f.kind === 'globe') { const a = p * Math.PI * 18; out.addScaledVector(side, Math.cos(a) * 1.8); out.y += Math.sin(a) * 1.8; }
    if (f.kind === 'felt') { out.addScaledVector(side, Math.sin(p * Math.PI * 2) * 1.5); out.y += Math.sin(p * Math.PI * 3) * .8; }
    return out;
  }
  // 到了树脚：带着惯性绕底座越转越紧、越转越低，最后被底座吞没
  const u = Math.min(1, (t - f.arr) / Math.max(.5, SWALLOW - f.arr));
  const r = lerp(13, 1.2, Math.pow(u, .7)), th = f.d.az + .9 + (t - f.arr) * (1.1 + 2.6 * u) + f.i * 1.2566 * ss(0, .3, u);
  return out.set(Math.cos(th) * r, lerp(1.4, 1.6, u) + Math.sin(u * 9 + f.i) * .5 * (1 - u), Math.sin(th) * r);
}
const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
function updateFlames(t) {
  for (const f of flames) {
    const alive = t >= f.dep - .8 && t < SWALLOW + .05;
    for (let k = 0; k < TRAIL; k++) {
      const tk = t - k * (f.kind === 'felt' ? .03 : f.kind === 'glass' ? .01 : .02);
      flamePos(f, Math.max(f.dep, tk), tmp);
      f.pos.set([tmp.x, tmp.y, tmp.z], k * 3);
      f.a[k] = alive ? Math.pow(1 - k / TRAIL, f.kind === 'felt' ? 1.2 : 2.2) * ss(f.dep - .8, f.dep + .5, t) * (k === 0 ? 1.4 : .6) : 0;
    }
    f.pts.geometry.attributes.position.needsUpdate = true; f.pts.geometry.attributes.aA.needsUpdate = true;
    // 光晕按离镜头的远近缩放：远看是地平线上的一点暖光，近景里不能把整个布景糊成一片
    const cd = camera.position.distanceTo(f.d.pos), near = Math.min(1, Math.max(.22, cd / 45));
    f.d.halo.scale.setScalar(9 * near);
    f.d.halo.material.opacity = .9 * ss(f.dep - 2.5, f.dep - .2, t) * (1 - ss(f.dep, f.dep + 4, t) * .85) * Math.min(1, Math.max(.08, (cd - 5) / 25));
    f.d.sprite.visible = false; f.d.model.setLit(ss(f.dep - 2.5, f.dep - .2, t) * (1 - ss(f.dep, f.dep + 5, t) * .7));
  }
}

/* ================= 冰下的根（贴图：从树脚分叉奔向湖岸，五条主根指向五团火来的方向） ================= */
{
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  const r = rng(77), k = N / 180;                 // 1 米 = k 像素；湖半径 90 → 512
  const segs = [];
  function grow(x, z, a, len, w, depth) {
    let px = x, pz = z;
    const n = Math.max(3, Math.floor(len / 3));
    for (let i = 0; i < n; i++) {
      a += (r() - .5) * .5; const st = len / n;
      const nx = px + Math.cos(a) * st, nz = pz + Math.sin(a) * st;
      if (Math.hypot(nx, nz) > 88) break;
      segs.push([px, pz, nx, nz, w]); px = nx; pz = nz;
      if (depth < 4 && r() < .22) grow(px, pz, a + (r() < .5 ? -1 : 1) * (.4 + r() * .6), len * (.35 + r() * .3), w * .6, depth + 1);
    }
  }
  DIO.forEach(d => grow(Math.cos(d.az) * 2.5, Math.sin(d.az) * 2.5, d.az, 92, 1.0, 0));
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .3; grow(Math.cos(a) * 2.5, Math.sin(a) * 2.5, a, 60 + r() * 30, .7, 1); }
  for (const [pass, col, wm] of [[0, 'rgba(255,0,0,.10)', 7], [1, 'rgba(255,0,0,.35)', 2.6], [2, 'rgba(255,0,0,1)', .9]]) {
    g.strokeStyle = col; for (const [x0, z0, x1, z1, w] of segs) { g.lineWidth = Math.max(.8, w * wm * k * .5); g.beginPath(); g.moveTo((x0 / 180 + .5) * N, (z0 / 180 + .5) * N); g.lineTo((x1 / 180 + .5) * N, (z1 / 180 + .5) * N); g.stroke(); }
  }
  // 细的毛细（G 通道）
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(0,255,0,.5)'; g.lineWidth = 1;
  for (let i = 0; i < 900; i++) { const s = segs[Math.floor(r() * segs.length)]; const a = r() * Math.PI * 2, l = 1 + r() * 3; g.beginPath(); g.moveTo((s[2] / 180 + .5) * N, (s[3] / 180 + .5) * N); g.lineTo(((s[2] + Math.cos(a) * l) / 180 + .5) * N, ((s[3] + Math.sin(a) * l) / 180 + .5) * N); g.stroke(); }
  const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.colorSpace = THREE.NoColorSpace; tx.needsUpdate = true;
  U.uRootTex.value = tx;
}

/* ================= 雪：能停住、能倒流的雪（远场一套，镜头穿过的近场一套） ================= */
// 雪的"时钟"：下落量与上升量都是速度对时间的积分，预先算成表，任意时刻都能直接查（拖动、跳转也对）
const DT = 1 / 30, TBL0 = -PRO - 2, TBL1 = C.end + 20, NT = Math.ceil((TBL1 - TBL0) / DT);
const fallCum = new Float32Array(NT), upCum = new Float32Array(NT);
const H3 = C.big[2].sound;
function fallSpeed(t) {
  if (t >= STILL0 && t < STRIKE) return 0;
  if (t < STRIKE) return 1 - .9 * ss(H3, STILL0 - .2, t);     // 第 3 跳之后，雪越落越慢（重力在松开）
  return .55 * ss(C.snowFalls, C.snowFalls + 4, t);            // 慈：重新慢慢落下
}
function upSpeed(t) { return t < STRIKE ? 0 : 2.4 * ss(STRIKE, STRIKE + 1.2, t) * (1 - ss(C.snowFalls - 1.5, C.snowFalls + 1.5, t)); }
for (let i = 1; i < NT; i++) { const t = TBL0 + i * DT; fallCum[i] = fallCum[i - 1] + fallSpeed(t) * DT; upCum[i] = upCum[i - 1] + upSpeed(t) * DT; }
const look = (arr, t) => { const x = (t - TBL0) / DT, i = Math.max(0, Math.min(NT - 2, Math.floor(x))), f = Math.min(1, Math.max(0, x - i)); return arr[i] + (arr[i + 1] - arr[i]) * f; };
// "世界的时钟"：静止的时候连星星的闪烁、火苗的抖动都停
const HOLD = { state: JOURNEY && !CURTAIN ? 'pre' : 'off', w: 0, since: 0, lift: 0, hintEl: null };   // 旅程里序幕停在提灯升起前：state pre → wait → go
const wclock = t => (t < STILL0 ? t : t < STRIKE ? STILL0 : t - (STRIKE - STILL0)) + HOLD.w;

function snowSet(n, box, H, size, seed) {
  const p = new Float32Array(n * 3), s = new Float32Array(n), r = rng(seed);
  for (let i = 0; i < n; i++) { const b = box(r); p.set(b, i * 3); s[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uFall: { value: 0 }, uUp: { value: 0 }, uDrift: { value: 0 }, uH: { value: H }, uSize: { value: size }, uPix: { value: renderer.getPixelRatio() }, uWarm: { value: 0 }, uA: { value: 1 } },
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aS; uniform float uFall, uUp, uDrift, uH, uSize, uPix, uWarm; varying float vA; varying float vW; varying float vSz;
      void main(){ vec3 p = position;
        float y0 = p.y;
        p.y = mod(y0 - uFall * (.55 + aS * .8) + uUp * (.6 + aS * .9), uH);
        p.x += sin(uDrift * .4 + aS * 30.0) * 1.2 + uDrift * .25; p.z += cos(uDrift * .3 + aS * 20.0) * .8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = smoothstep(0.0, .6, p.y) * smoothstep(uH, uH * .85, p.y) * smoothstep(220.0, 8.0, -mv.z) * smoothstep(.15, .8, -mv.z);
        vW = uWarm * (.35 + .65 / (1.0 + pow(length(p.xz) / 30.0, 2.0)));
        float ps = min(uSize * uPix * (.45 + 1.7 * aS * aS * aS) * 34.0 / -mv.z, 64.0); vSz = ps / uPix;
        // 远处的雪不足 2 个像素时：照 2 个像素画、亮度按面积调低——看起来一样，但不会因为小于一个像素而时有时无地闪
        if (ps < 2.0 * uPix) { vA *= (ps / (2.0 * uPix)) * (ps / (2.0 * uPix)); ps = 2.0 * uPix; }
        gl_PointSize = ps; gl_Position = projectionMatrix * mv; }`,   // 大小不一：多数细小，少数大片
    fragmentShader: `varying float vA; varying float vW; varying float vSz; uniform float uA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard;
      vec3 col = mix(vec3(.75,.8,.9), vec3(1.0,.78,.5) * 1.6, vW);
      float soft = mix(1.0 - d * d, smoothstep(1.0, .0, d) * .5, smoothstep(10.0, 36.0, vSz));   // 镜头前的大片是虚的：更软、更淡
      gl_FragColor = vec4(col, soft * vA * uA * (.55 + .5 * vW)); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
}
const SN = [7000, 14000, 24000][quality];
const snowFar = snowSet(SN, r => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 120; return [Math.cos(a) * d, r() * 70, Math.sin(a) * d]; }, 70, 1.6, 4);
// 近场：镜头在"静止"那一镜穿过的地方（鹿和树之间），密一些、片大一些
const snowNear = snowSet([1500, 3000, 4500][quality], r => [-9 + r() * 14, r() * 12, 4 + r() * 26], 12, 1.0, 9);

/* ================= 树冠上的浑天仪：三道铜环，合着时藏在星后像花苞，显现时张开、各自慢慢转 ================= */
const brass = new THREE.MeshStandardMaterial({ color: 0xc89a52, metalness: 1, roughness: .3, envMap: world.envMap, emissive: 0x2a1004 });
const beadMat = new THREE.MeshBasicMaterial({ color: 0xffb060 });
const starY = world.star.position.y;
const RINGS = [{ r: 2.5, tilt: [1.25, 0], spin: .07 }, { r: 3.1, tilt: [.85, 1.05], spin: -.05 }, { r: 3.7, tilt: [.45, 2.1], spin: .035 }];
const armi = new THREE.Group(); armi.position.y = starY; world.tree.add(armi);
RINGS.forEach((R, i) => {
  const pivot = new THREE.Group(); armi.add(pivot);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R.r, .065, 8, 96), brass); pivot.add(ring);
  // 环上的细铜枝：和树枝同一种语言（短的弯钩），不是机械刻度
  for (let k = 0; k < 18; k++) {
    const a = k / 18 * Math.PI * 2, curl = new THREE.Mesh(new THREE.TorusGeometry(.22, .025, 5, 12, Math.PI * 1.3), brass);
    curl.position.set(Math.cos(a) * R.r, Math.sin(a) * R.r, 0); curl.rotation.z = a + Math.PI / 2; curl.scale.setScalar(.8 + .4 * (k % 3) / 2); ring.add(curl);
    if (k % 3 === 0) { const b = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), beadMat.clone()); b.position.set(Math.cos(a) * (R.r + .25), Math.sin(a) * (R.r + .25), 0); ring.add(b); }
  }
  mergeStatic(ring);   // 环上的铜枝、珠子各合成一个网格（跟着环一起转）
  R.pivot = pivot; R.ring = ring;
});
// 环和星之间的连接：两根弯的铜枝，从星的尖上长出来托住环
function updateArmillary(t) {
  const open = ss(STRIKE + .2, STRIKE + 3.2, t) * (1 - ss(C.collapse, C.collapse + 4.5, t));
  armi.visible = open > .002;
  const wt = Math.max(0, t - STRIKE);
  RINGS.forEach((R, i) => {
    // 合着：环面与星同面、缩到 .3；张开：倾斜到各自的角度，并且绕竖轴慢慢进动
    R.pivot.rotation.set(lerp(0, R.tilt[0], open), lerp(0, R.tilt[1], open) + wt * R.spin * open, 0);
    R.pivot.scale.setScalar(lerp(.3, 1, Math.pow(open, .7)));
    R.ring.rotation.z = wt * R.spin * 2.2;
    R.ring.children.forEach(c => c.material === beadMat || !c.material.color ? 0 : c.material.color.setRGB(1, .7 + .3 * open, .38 + .4 * open));
  });
}
// 轨道上的雪：只在树冠附近，沿三道环的平面排成细带
const ORB = [600, 1200, 2000][quality];
const orbMat = (() => {
  const p = new Float32Array(ORB * 3), r = rng(21);
  for (let i = 0; i < ORB; i++) p.set([i % 3, r() * Math.PI * 2, 4 + r() * 3.2 + (i % 3) * .8], i * 3);   // [环序号, 起始角, 半径]
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uK: { value: 1 }, uPix: { value: renderer.getPixelRatio() }, uM0: { value: new THREE.Matrix4() }, uM1: { value: new THREE.Matrix4() }, uM2: { value: new THREE.Matrix4() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT, uPix, uK; uniform mat4 uM0, uM1, uM2; varying float vA;
      void main(){ int k = int(position.x + .5); float a = position.y + uT * (.12 + .05 * float(k)) * (mod(position.y * 7.0, 2.0) > 1.0 ? 1.0 : 1.08);
        float r = position.z * uK; vec4 q = vec4(cos(a) * r, sin(a) * r, sin(position.y * 31.0) * .18, 1.0);
        mat4 M = k == 0 ? uM0 : k == 1 ? uM1 : uM2; vec4 w = M * q; vec4 mv = viewMatrix * w;
        vA = .5 + .5 * sin(position.y * 53.0 + uT * 2.0);
        gl_PointSize = min(uPix * 14.0 / -mv.z, 6.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vec3(1.0,.78,.5) * (1.0 - d) * vA * uA, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
})();

/* ================= 冲击：贴着冰面散开的雪尘环；远处森林被抖落的雪浪 ================= */
function dustRing(n, seed) {
  const p = new Float32Array(n * 3), r = rng(seed);
  for (let i = 0; i < n; i++) p.set([r() * Math.PI * 2, r(), r()], i * 3);       // [角, 径向抖动, 高度种子]
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uR: { value: 0 }, uW: { value: 3 }, uHt: { value: 1.2 }, uA: { value: 0 }, uSize: { value: 1 }, uPix: { value: renderer.getPixelRatio() }, uWarm: { value: .5 } },
    transparent: true, depthWrite: false,
    vertexShader: `uniform float uR, uW, uHt, uSize, uPix; varying float vA;
      void main(){ float r = uR - position.y * uW; vec3 p = vec3(cos(position.x) * r, .1 + position.z * position.z * uHt * (1.0 - position.y * .5), sin(position.x) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = (1.0 - position.y) * step(1.0, uR);
        gl_PointSize = min(uSize * uPix * 40.0 / -mv.z, 48.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uA, uWarm; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard;
      gl_FragColor = vec4(mix(vec3(.8,.85,.95), vec3(1.0,.75,.5), uWarm), (1.0 - d * d) * vA * uA * .5); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
}
const ring1 = dustRing([1500, 3000, 5000][quality], 31), ring2 = dustRing([2000, 4000, 7000][quality], 32), ring3 = dustRing([2500, 5000, 8000][quality], 33);
function updateRings(t) {
  const [b1, b2, b3] = C.big;
  const u1 = lin(b1.light, b1.light + 4, t); ring1.uniforms.uR.value = 3 + 50 * Math.pow(u1, .55); ring1.uniforms.uA.value = (1 - u1) * (t > b1.light ? 1 : 0); ring1.uniforms.uHt.value = 1.5 + 2 * u1; ring1.uniforms.uSize.value = 1.4;
  const u2 = lin(b2.light, b2.light + 4.5, t); ring2.uniforms.uR.value = 4 + 90 * Math.pow(u2, .6); ring2.uniforms.uA.value = (1 - u2) * (t > b2.light ? 1 : 0); ring2.uniforms.uHt.value = 2 + 3 * u2; ring2.uniforms.uW.value = 5; ring2.uniforms.uSize.value = 1.8;
  // 第 3 跳：在湖外的森林里，一圈被抖落的雪浪往外推（更远、更高、更慢）
  const u3 = lin(b3.light, b3.light + 7, t); ring3.uniforms.uR.value = 92 + 170 * Math.pow(u3, .7); ring3.uniforms.uA.value = (1 - u3) * (t > b3.light ? 1 : 0) * .9; ring3.uniforms.uHt.value = 6 + 10 * u3; ring3.uniforms.uW.value = 14; ring3.uniforms.uSize.value = 5;
}

/* ================= 霜壳剥落：特写那根枝上的霜晶随着心跳崩开、升起 ================= */
const angTo = az => Math.abs(Math.atan2(Math.sin(az - Math.PI / 2), Math.cos(az - Math.PI / 2)));
const macroF = world.fronds.filter(f => f.main && f.y > 3.5 && f.y < 8).sort((a, b) => angTo(a.az) - angTo(b.az))[0] || world.fronds[0];
const macroPt = V(.45, 0, -macroF.droop * .2).applyMatrix4(macroF.matrix);
const macroN = V(0, 0, 1).transformDirection(macroF.matrix); if (macroN.y < 0) macroN.negate();
const frostMat = (() => {
  const n = [700, 1400, 2200][quality], p = new Float32Array(n * 3), r = rng(55);
  const ax = V(1, 0, 0).transformDirection(macroF.matrix), ay = V(0, 1, 0).transformDirection(macroF.matrix);
  // 霜壳：铺在镜头看到的这一片下层枝上（不只一根枝）
  for (let i = 0; i < n; i++) { const a = Math.atan2(macroPt.z, macroPt.x) + (r() - .5) * 1.1, y = 1.2 + r() * 9, rr = radiusAt(Math.max(0, Math.min(1, (y - 2.9) / (world.FOLIAGE1 - 2.9)))) * (.7 + r() * .35); p.set([Math.cos(a) * rr, y, Math.sin(a) * rr], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uAge: { value: 99 }, uN: { value: macroN }, uPix: { value: renderer.getPixelRatio() }, uA: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uAge, uPix; uniform vec3 uN; varying float vA;
      void main(){ float s = fract(sin(dot(position, vec3(12.9, 78.2, 37.7))) * 43758.5); float age = uAge - s * .35;
        vec3 p = position + uN * max(0.0, age) * (.35 + s * .6) + vec3(0.0, 1.0, 0.0) * max(0.0, age) * max(0.0, age) * .5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = age < 0.0 ? .35 : exp(-age * 1.2);
        gl_PointSize = min(uPix * (1.0 + s * 2.0) * 46.0 / -mv.z, 26.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uA; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.0; if (d > 1.0) discard;
      float star = exp(-abs(q.x) * 30.0) + exp(-abs(q.y) * 30.0); gl_FragColor = vec4(vec3(.85,.92,1.0) * (exp(-d * d * 6.0) + star * .5) * vA * uA, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
})();

/* ================= 神变小：一小团火 ================= */
const small = new THREE.Group(); scene.add(small);
const smallGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); smallGlow.scale.set(.9, .9, 1); small.add(smallGlow);
const smallCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); smallCore.scale.set(.22, .22, 1); small.add(smallCore);
const smallLight = new THREE.PointLight(0xffa050, 0, 9, 1.6); small.add(smallLight);
const LEAVE = C.flameLeaves, ARRIVE = C.windowArrive;
// 结尾一镜到底（业主：火团不要先去窗口再回头点教堂）：火团流到树脚 → 贴着冰面飞向远岸教堂，镜头在冰上等它、它擦身而过，接着追在它身后；
//   火团落进钟楼的圆窗（音乐落点），第一下钟声响、教堂亮起，镜头在钟楼前停稳 → 摇臂揭示村子（画面和运镜和原来一样）
//   之后不再运镜，卡着钟声切静止镜头：第 4 下村子（火团从钟楼出来）、第 5 下圣诞树（火团从旁边飞过）、第 6 下大俯拍、第 7 下回到窗里回望（星已被火团点亮）→ 窗扇合上
const DOWN1 = LEAVE + 4.2;                         // 沿着枝条流到树脚
const V0 = ARRIVE, VB = V0 + 7.25;                // 火团落进钟楼 = 第一下钟声 = 镜头在钟楼前停稳；摇臂揭示 7.25 秒（第三下时村子全亮、镜头停稳）
// 结尾的钟声（end-bells.wav 在 ARRIVE 前 0.05 秒开始，第一下在文件的第 0.05 秒，之后每 3.5 秒一下，共 7 下）：村子跟着亮起彩灯，前三下各亮一批
const BELLS = Array.from({ length: 7 }, (_, i) => ARRIVE + 3.5 * i);
// 业主：村子全亮之后不再运镜，卡着钟声切静止的镜头——第 4 下村子、第 5 下圣诞树、第 6 下大俯拍、第 7 下切回窗里回望
const [, , , S4, S5, S6, S7] = BELLS, VIL0 = V0, VIL1 = S7;
const GO2 = S4 + .6, HOME = S7 - .6;              // 火团回家：第 4 下的镜头里从钟楼出来，第 5 下的镜头里从大树旁飞过，切回窗里时星已经亮了
const CLOSE0 = S7 + 2.5, CLOSE1 = CLOSE0 + 4.2;   // 回望之后：窗扇慢慢合上，合上的窗就是谢幕的布景
const festive = buildFestive(villageHouses, BELLS, { dpr: renderer.getPixelRatio() }); if (festive) scene.add(festive.points);
const chH = villageHouses.find(h => h.cluster === 0 && h.chapel);
const BELFRY = chH ? V(0, chH.tower.th * .72, chH.tower.z + chH.tower.tw / 2 + .3).applyMatrix4(chH.mat) : V(-50, 4.5, -96);   // 钟楼正面的圆窗（钟就在里面）
const FA0 = Math.PI / 2 + .3 - Math.PI * 2.2;
const flameFoot = () => V(Math.cos(FA0) * (radiusAt(0) * .62 + .6), .6, Math.sin(FA0) * (radiusAt(0) * .62 + .6));
function smallPos(t, out) {
  if (t < LEAVE) return out.set(0, starY, 0);
  if (t < DOWN1) {   // 像一滴蜜：沿树的外表面绕着往下，有停顿（碰到枝就慢一下）
    const u = (t - LEAVE) / (DOWN1 - LEAVE), uu = u + Math.sin(u * Math.PI * 7) * .025;
    const h = 1 - uu, y = lerp(.6, world.FOLIAGE1 + 1, h);
    const r = (h > .97 ? lerp(0, radiusAt(.97) * .3, (1 - h) / .03) : radiusAt(Math.max(0, Math.min(1, (y - 2.9) / (world.FOLIAGE1 - 2.9)))) * .62 + .6);
    const a = Math.PI / 2 + .3 - uu * Math.PI * 2.2;
    return out.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  if (t < ARRIVE) {   // 贴着冰面飞向远岸教堂，最后抬起来落进钟楼的圆窗
    const u = (t - DOWN1) / (ARRIVE - DOWN1), e = u * u * (3 - 2 * u);
    out.copy(flameFoot()).lerp(BELFRY, e); out.y = lerp(.6, BELFRY.y, Math.pow(e, 3)) + Math.sin(u * Math.PI) * 1.2;
    out.x += Math.sin(u * Math.PI * 3) * 1.4 * (1 - u);
    return out;
  }
  if (t < GO2) return out.copy(BELFRY);
  // 回家：从钟楼出来，一道低弧越过冰面（从大树旁边过），最后抬起来落到窗上的星
  const e = cine(0, 0, .3, .4)(lin(GO2, HOME, t)), K = V(-14, 34, -10);
  return out.copy(BELFRY).multiplyScalar((1 - e) * (1 - e)).addScaledVector(K, 2 * (1 - e) * e).addScaledVector(winStarPos, e * e);
}

/* ================= 状态：一切都是 t 的函数 ================= */
const F1 = world.FOLIAGE1, [B1, B2, B3] = C.big;
const DUBS = C.beats.filter(b => b.kind === 'dub' && b.t >= B1.sound - .01 && b.t < STILL0);
// 树怎么"醒"：两种方案对比（?grow=A / ?grow=B）
//   A：开始是收着的枝（朴素），第一下大心跳起，枝从下往上一根根发芽、蓬开（每根有先后、张开时冲过头一点再回落），约 9 秒到顶
//   B：一开始就是完整蓬松的神树（除了红球、丝带、光晕），心跳起红球一颗颗跳出来
const GROW = (new URLSearchParams(location.search).get('grow') || 'B').toUpperCase(), GA0 = B1.light, GA1 = B1.light + 9, GTOP = F1 - 1;
// 树"醒"：第一下大心跳前是一棵发黑的旧铁树（不是金色、不发光）；心跳起，金色和里面的光从树脚往上走，约 4.5 秒到顶
function wakeAt(t) { return GROW === 'A' ? 999 : lerp(-4, F1 + 4, ss(B1.light, B1.light + 4.5, t)); }
function growAt(t) {
  const g = GROW === 'A' ? (t < GA0 ? -6 : lerp(-6, GTOP, (x => x * x * (3 - 2 * x))(lin(GA0, GA1, t)) * .35 + lin(GA0, GA1, t) * .65)) : GTOP;
  return lerp(g, F1 + 4, ss(STRIKE, STRIKE + 1.5, t));
}
// 红球一颗颗跳出来的时刻
{ const rr = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(91);
  if (GROW === 'A') {
    const front = y => { let lo = GA0, hi = GA1 + 2; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (growAt(m) >= y) hi = m; else lo = m; } return hi; };
    xmas.setPop(b => front(Math.min(GTOP, b.y + 4.2)) + .15 + rr() * .9);
  } else {
    const order = xmas.balls.map((b, i) => ({ i, k: b.y * .3 + rr() * F1 })).sort((a, b) => a.k - b.k), T = new Map();
    order.forEach((o, j) => T.set(o.i, B1.light + .4 + 11 * Math.pow(j / (order.length - 1), .95)));
    xmas.setPop((b, i) => T.get(i));
  } }
// 第一下霜晶崩开的那个特写里，正好长出一颗：挂在特写那根枝的枝梢下，和第一声"咚"同时冒出来
const HERO_T = (t0 => C.beats.filter(b => b.kind === 'dub' && b.t > t0)[0].t)(C.shots.find(s => s.id === 'S07').t0);   // 选哪根枝见 frame() 之前
function beatBand(t) {     // 树液一样的光带：最近一次心跳从底往上走
  if (t < B1.light - .5 || t > STILL0 + .05) return [-50, 0, 3];
  let b = null; for (const e of C.beats) if (e.t <= t) b = e; else break;
  const big = C.big.find(x => x.light <= t && t - x.light < 2.5);
  if (big) { const a = t - big.light; return [1 + a * 16, 3.2 * Math.exp(-a * .9), 3.5]; }
  if (!b || t - b.t > 2.5) return [-50, 0, 3];
  const a = t - b.t; return [1.5 + a * (b.kind === 'dub' ? 14 : 8), (b.kind === 'dub' ? 1.4 : .6) * b.v * Math.exp(-a * 1.3), 2.2];
}
function stateAt(t) {
  const grow = growAt(t);
  const fill = kf(t, [[SWALLOW - 1, .0], [SWALLOW, .06], [SWALLOW + .25, 0], [B1.light, 0], [B1.light + .25, .55], [B1.light + 2.5, .22], [B2.light, .3], [B2.light + .3, .6], [B2.light + 3, .42], [B3.light, .5], [B3.light + .3, .8], [B3.light + 3, .65], [STRIKE, .68], [STRIKE + .3, 1], [C.collapse, 1], [C.collapse + 4.5, .35], [C.end, .3]]);
  const wakeY = wakeAt(t), fillY = t < STRIKE ? Math.min(grow - 1, wakeY) : t < C.collapse ? lerp(grow - 1, F1 + 6, ss(STRIKE, STRIKE + 2, t)) : F1 + 6;
  const color = kf(t, [[STRIKE, 0], [STRIKE + 3.2, 1], [C.collapse, 1], [C.collapse + 5, .55]]);
  // 颜色：高潮时从树顶往下流；神变小时又从下往上收回到星里
  let colorY = F1 + 4 - color * (F1 + 8);
  if (t > C.collapse) colorY = lerp(-4, F1 - 3, ss(C.collapse, C.collapse + 5, t));
  return {
    grow, fill, fillY, colorY, wakeY, color: t > C.collapse ? 1 : color,
    proj: kf(t, [[B2.light, 0], [B3.light + 2, .5], [STRIKE, .55], [STRIKE + 2, 1], [C.collapse, 1], [C.collapse + 5, .45]]),
    wave: kf(t, [[STRIKE + .3, 0], [STRIKE + 7, 1]]),
    sky: kf(t, [[B3.light, 0], [B3.light + 1, .35], [STRIKE, .4], [STRIKE + 4, 1], [C.resolve, 1], [C.resolve + 5, .7], [C.collapse, .65], [C.collapse + 5, .4]]),
    star: kf(t, [[STRIKE - .1, 0], [STRIKE + .5, 1]]),
    beat: beatBand(t),
    root: [kf(t, [[B1.light, 0], [B1.light + 1.2, 12], [B2.light, 12], [B2.light + 2.6, 92], [C.collapse, 92], [C.collapse + 4.5, 0]]), kf(t, [[B2.light, .2], [B2.light + 1, 1], [STRIKE, .8], [STRIKE + 1, 1], [C.collapse, 1], [C.collapse + 4.5, 0]])],
    cloudLit: kf(t, [[B3.light, 0], [B3.light + .4, .6], [STILL0, .4], [STRIKE, .4], [STRIKE + 3, .6], [C.collapse, .45], [C.collapse + 6, .15]]),
    cloudHole: kf(t, [[B3.light + .5, 0], [STILL0, .22], [STRIKE, .22], [STRIKE + 6, .55], [C.collapse, .55], [C.end, .5]]),
    dawn: kf(t, [[STRIKE + .5, 0], [STRIKE + 5, .6], [C.resolve, .6], [C.resolve + 5, .35], [C.collapse + 5, .1]]),
    starBoost: kf(t, [[B3.light, 0], [STRIKE + 6, 1]]),
    glow: kf(t, [[B1.light - .1, .1], [B1.light + .25, .42], [B1.light + 2.5, .16], [B2.light, .2], [B2.light + .3, .55], [B2.light + 3, .3], [B3.light, .34], [B3.light + .3, .7], [B3.light + 3, .42], [STILL0 - .6, .46], [STILL0, .16], [STRIKE - .03, .16], [STRIKE + .12, 1.4], [STRIKE + 3, .78], [C.peak - .1, .72], [C.peak + .15, .95], [C.resolve, .7], [C.resolve + 5, .46], [C.collapse, .42], [C.collapse + 5, .34]]),
  };
}
function applyState(s, t) {
  world.setState({ wakeY: s.wakeY, grow: s.grow, fill: s.fill, fillY: s.fillY, proj: s.proj, color: s.color, wave: s.wave, sky: s.sky, star: s.star });
  U.uColorY.value = s.colorY;
  U.uBeat.value.set(...s.beat);
  U.uRoot.value.set(...s.root);
  U.uGlow.value = s.glow; world.lights.warm.intensity *= Math.min(1, s.glow * 1.2); world.lights.warmLow.intensity *= Math.min(1, s.glow * 1.2);
  // 温柔段整体收一档曝光：情绪往回收，重击和最高点仍是全片最亮的
  renderer.toneMappingExposure = kf(t, [[STRIKE - .01, 1], [STRIKE + .1, 1.28], [STRIKE + 2.6, 1], [C.resolve, 1], [C.resolve + 4, .8], [C.resolve + 6, .72], [C.collapse + 1, .72], [LEAVE + 3, .95]]);
  bloom.strength = .3 + .55 * Math.exp(-Math.max(0, t - STRIKE) * 1.3) * (t >= STRIKE ? 1 : 0);
  // 丝带：五团光汇入、树开始长之后，从树脚沿螺旋缠上去；比树长得慢半拍（看得出是"缠"上去的），万物静止前缠到顶
  xmas.setTime(t);
  { const k = lin(B1.light + 1.5, STILL0 - 2.5, t); xmas.setRibbon(Math.pow(k * k * (3 - 2 * k), 1.15)); }
  const redOn = t > C.collapse; xmas.red.uRedY.value = redOn ? -100 : s.colorY; xmas.red.uRed.value = redOn ? 1 : s.color;
  // 高潮段每个小节强拍：树的光涌一下（和换镜同一拍），然后在半秒里退回去
  { let bp = 0; for (const b of [...BR, C.peak]) if (t >= b) bp = Math.max(bp, Math.exp(-(t - b) / .45)); U.uGlow.value += .25 * bp; bloom.strength += .12 * bp; }
  U.uCloudLit.value = s.cloudLit; U.uCloudHole.value = s.cloudHole; U.uDawn.value = s.dawn; U.uStarBoost.value = s.starBoost;
  // 星的光：神变小时先涨满、再收成一点
  const gather = ss(C.collapse, C.collapse + 4, t) * (1 - ss(LEAVE - .2, LEAVE + .4, t));
  // （涨得太大会把整个画面蒙成一层米色：只涨一半，透明度也收一点）
  world.star.userData.halo.scale.setScalar(7 * (1 - .3 * gather) * (1 - .75 * ss(LEAVE - 1.2, LEAVE, t)) + .01);
  world.star.userData.halo.material.opacity *= 1 - .7 * gather;
  // 树里的光精灵：被收向星
  // （16 团大光晕叠在星上会把画面蒙成米色：越靠近星越小、越淡，像被吸进去）
  world.innerGlow.forEach((sp, i) => {
    sp.userData.y0 ??= sp.position.y; sp.userData.s0 ??= sp.scale.clone();
    const k = ss(C.collapse + i * .08, C.collapse + 3.5 + i * .08, t);
    sp.position.y = lerp(sp.userData.y0, starY, k);
    sp.scale.copy(sp.userData.s0).multiplyScalar(1 - .8 * k); sp.material.opacity *= 1 - .9 * k;
  });
}

/* ================= 鹿：抬头、低头屈膝、走到树下（占位：同一张剪影，用倾斜与压低表示） ================= */
const deer = world.deer, DEER0 = deer.position.clone(), DEER1 = DEER0.clone().lerp(V(-3.0, .78, 12.8), 7 / 9.02);   // 朝树走 7 米（原来 9 米：走得更悠闲）
const deer3 = buildDeer({ envMap: world.envMap, quality }); scene.add(deer3.root);
deer.material.colorWrite = false; deer.material.depthWrite = false;   // 平面剪影只留给地上的影子用
const WALK_N = 9;   // 7 米走 9 个步态周期（一步约 0.78 米）：步子不迈太大，撑地的腿才能一直伸直、蹄子能踩实
const WALK0 = T(38) + 2.2, WALK1 = WALK0 + 13; let deerWalkP = 0;   // 7 米走 13 秒，悠闲的慢步
// 走的快慢跟着神态：起步慢慢加速；低头闻冰面那一会儿几乎停下（只慢慢挪一两步），闻完再走；快到时慢慢收住
// 速度曲线积分成"走过的路程比例"，脚步（步相）跟着路程走，所以慢下来时步子也跟着慢，蹄子照样踩实
const WALK_AT = (() => {
  const n = 2600, dt = (WALK1 - WALK0) / n, acc = new Float32Array(n + 1); let d = 0;
  for (let i = 0; i < n; i++) { const t = WALK0 + (i + .5) * dt, k = t - T(38);
    d += ss(0, 1.8, t - WALK0) * (1 - ss(WALK1 - 2.8, WALK1, t)) * (1 - .78 * ss(3.9, 4.7, k) * (1 - ss(5.5, 6.3, k))) * dt; acc[i + 1] = d; }
  return t => { const x = (t - WALK0) / dt; if (x <= 0) return 0; if (x >= n) return 1; const i = Math.floor(x); return (acc[i] + (acc[i + 1] - acc[i]) * (x - i)) / d; };
})();
const LIE_T = C.bar[28] + .35;    // 卧下的起点不变（28 小节第一遍、那一记心跳刚过）
const CALL_T = XT(71.4);          // 小鹿抬头叫一声（真录音）：放在音乐完全停住的那一小会儿——叫声最响的一截正好落进静默（原始 71.55–71.9 秒＋多停的 0.4 秒）
// 走路强度按走过的路程算（起步、收步那一小段渐入渐出），蹄子的落点也按路程算：这样每只蹄子落地后就钉在冰上
const DEER_AMT = wv => wv > 0 && wv < 1 ? ss(0, .03, wv) * (1 - ss(.976, 1, wv)) : 0, _drp = V(0, 0, 0);
const DEER_ROOT = ph => { const wv = Math.min(1, Math.max(0, ph / WALK_N)); _drp.lerpVectors(DEER0, DEER1, wv); return { x: _drp.x, z: _drp.z, ry: Math.atan2(_drp.z, -_drp.x), amt: DEER_AMT(wv) }; };
function deerAt(t) {
  // 万物静止前后：「仰望」那一镜里，铺垫刚进 28 小节，小鹿先挺起脖子、口鼻朝天叫一声；叫完就开始慢慢卧下（约 6 秒：先前膝、再后身、最后微微侧靠、转过头来）——
  // 音乐停住时它正跪在前膝上，静默里卧定，重击前半秒落稳；整个高潮里它就这么安静地卧着；
  // 到它自己的那一镜（38 小节）先慢慢站起来（先后腿、再前腿），站稳了才走向树
  const call = ss(CALL_T - .6, CALL_T + .05, t) * (1 - ss(CALL_T + 1.3, CALL_T + 2.2, t));   // 先抬头叫一声
  const rest = lin(LIE_T + 1.1, STRIKE - .5, t), up = lin(T(38) + .2, T(38) + 2.5, t);
  const lie = rest > 0 ? Math.max(ss(.1, .84, rest) * (1 - ss(.3, .86, up)), 0) : 0;
  // 走：见 WALK_AT（速度跟着神态）；WALK_N 个步态周期跟着走过的路程走，蹄子不打滑
  const wx = lin(WALK0, WALK1, t), walk = WALK_AT(t); deerWalkP = walk;
  deer.position.lerpVectors(DEER0, DEER1, walk); deer.position.y = .78 + Math.abs(Math.sin(walk * Math.PI * 6)) * .025 * (walk > 0 && walk < 1 ? 1 : 0);
  const lift = ss(B2.light + .4, B2.light + 1.6, t) * (1 - ss(STRIKE + 6, STRIKE + 8, t));   // 第 2 跳：抬头
  const bow = ss(T(34) + .8, T(35, 3), t) * (1 - ss(T(37), T(38), t)) * (1 - lie);              // 影子世界：低头、屈膝（卧着的时候不做）
  deer.scale.set(1, (1 + .06 * lift - .22 * bow) * (1 - .5 * lie), 1); deer.position.y -= .22 * bow + .39 * lie;
  U.uDeer.value.copy(deer.position);
  deer3.root.position.set(deer.position.x, .014, deer.position.z); deer3.root.rotation.y = Math.atan2(deer.position.z, -deer.position.x);   // 抬 1.4 厘米：蹄尖正好踩在冰面（y = .02）上，不陷进去
  const moving = DEER_AMT(walk);
  // 它自己那一镜（38 小节起）：像一只真的小鹿——起身时耳朵先一抖；站起来先抬头望一望树（头微微一歪），边走边望；
  // 走了几步低头凑近冰面闻一闻，再抬起来；耳朵时不时各自转一下。快走到树下时又抬头望上去
  const k = t - T(38), flick = a => ss(a, a + .07, k) * (1 - ss(a + .16, a + .42, k));
  const gaze = ss(1.7, 2.8, k) * (1 - ss(3.6, 4.4, k)) + .8 * ss(.8, .97, wx) * (1 - .4 * ss(WALK1 + 1, WALK1 + 4, t));
  const sniff = ss(4.1, 4.8, k) * (1 - ss(5.3, 6.0, k));
  const ear = [flick(.2) + flick(3.2) + .7 * flick(5.6), flick(.35) + flick(4.6) + .7 * flick(5.6)];
  deer3.pose({ lift, bow, walk: walk * WALK_N, walkAmt: moving, stride: DEER0.distanceTo(DEER1) / WALK_N, rootAt: DEER_ROOT, stepAmt: ss(0, .25, WALK_N * (1 - walk)), look: .25 * Math.sin(wclock(t) * .3) * (1 - lift) * (1 - bow) * (1 - lie) * (1 - gaze) * (1 - sniff) + .18 * ss(1.7, 2.8, k) * (1 - ss(3.6, 4.4, k)), rest, up,
    breath: lie * ss(STRIKE, STRIKE + 2, t) * Math.sin(t * 1.9), call, sniff, gaze, ear, tilt: .14 * ss(1.9, 2.6, k) * (1 - ss(3.2, 3.9, k)) });
}
// 树注意到它：小鹿经过时，最低一轮里离它最近的那盏枝灯亮一下
const nodLight = new THREE.PointLight(0xffb060, 0, 10, 1.6); scene.add(nodLight);
{ const f = world.fronds.filter(f => f.main && f.y < 5).sort((a, b) => V(0, 0, 0).set(Math.cos(a.az) * 8, 3, Math.sin(a.az) * 8).distanceTo(DEER1) - V(Math.cos(b.az) * 8, 3, Math.sin(b.az) * 8).distanceTo(DEER1))[0];
  nodLight.position.copy(V(.7, 0, -f.droop * .5).applyMatrix4(f.matrix)); }

/* ================= 镜头 ================= */
const SH = {};
C.shots.forEach(s => { if (s.t1 == null) s.t1 = C.end + 8; SH[s.id] = s; });
const lerpV = (a, b, t) => a.clone().lerp(b, t);
// 运镜的缓动：像真的轨道车/摇臂——速度是一个梯形：起步用 a 这一段加速到全速，最后 b 这一段减速；
// r0 / r1 = 镜头切进来、切出去时已有的速度（相对全速）。默认"在运动中切"：两头都还带着 40% 的速度，
// 起步比收尾短（收尾是在"找位置"，更长、更软）。返回 0..1 的位置。
function cine(r0 = .4, r1 = .4, a = .3, b = .45) {
  const area = a * (1 + r0) / 2 + (1 - a - b) + b * (1 + r1) / 2;
  return x => { x = Math.min(1, Math.max(0, x)); let p;
    if (x < a) { const u = x / a; p = a * (r0 * u + (1 - r0) * u * u / 2); }
    else if (x < 1 - b) p = a * (1 + r0) / 2 + (x - a);
    else { const u = (x - 1 + b) / b; p = a * (1 + r0) / 2 + (1 - a - b) + b * (u - (1 - r1) * u * u / 2); }
    return p / area; };
}
const HIT = cine(0, .1, .08, .8), BEAT = cine(.15, .1, .17, .72), CUT_ON_MOTION = cine(), SETTLE = cine(.4, 0, .25, .55), FROM_REST = cine(0, .4, .35, .4);
function seg(t, s, a, c, ease = CUT_ON_MOTION) { const u = ease(lin(s.t0, s.t1, t)); return { pos: lerpV(a.pos, c.pos, u), look: lerpV(a.look, c.look, u), fov: lerp(a.fov, c.fov, u) }; }
const glassF = flames[4];
// 跟一个运动的东西时，不死盯它的此刻位置，而是盯它最近 win 秒的平均位置：镜头像人一样"慢半拍"，不会被近处掠过的东西甩得乱转
// 从机位看向 target，但和最初的方向 d0 最多偏 maxDeg 度（东西从身边掠过时，镜头只转一点，让它自己出画）
function clampLook(cam, d0, target, maxDeg) { const d = target.clone().sub(cam).normalize(), a = d.angleTo(d0), m = maxDeg * Math.PI / 180;
  const dir = a > m ? d0.clone().lerp(d, m / a).normalize() : d; return cam.clone().addScaledVector(dir, 12); }
function avgPos(fn, t, win = .6, n = 8) { const a = V(0, 0, 0), q = V(0, 0, 0); for (let i = 0; i < n; i++) a.add(fn(t - win * i / (n - 1), q)); return a.multiplyScalar(1 / n); }
const CU0 = C.flames.depart[0] - .86;
const S15_0 = { pos: V(0, 58, 172), look: V(0, 10, 0), fov: 64 };   // 重击一口气拉到森林外的高空：整片湖、村子、远山全进画（内圈山在 200 米，不能越过）   // 重击一路拉到湖对岸的村子上空 = 标志性画面的起点   // 重击拉到的地方 = 标志性画面的起点
// 第二声钟 → 最高点：很远很高地斜着俯看整片湖；极慢地绕一点、降一点，视角慢慢收窄（长焦压缩，边上的平雪原出画）
function aerial(t) { const u = cine(.3, .3, .2, .3)(lin(C.bells[1], BR[3], t)), a = lerp(-.38, -.26, u), r = lerp(184, 174, u);
  return { name: 'S15 远远地俯看整片湖', pos: V(Math.sin(a) * r, lerp(152, 144, u), Math.cos(a) * r), look: V(0, 0, -6), fov: lerp(40, 34, u) }; }
// 伪一镜到底：按时间给几个机位，用三次 Hermite 曲线连起来（每个机位的速度取前后两点的平均），速度连续、不会"停一下再走"
// endV: 'zero' = 到最后一个机位时停稳；'keep' = 带着速度进切点
function take(keys, t, { endV = 'zero', startV = 'zero' } = {}) {
  const n = keys.length; let i = 0; while (i < n - 2 && t > keys[i + 1].t) i++;
  const tan = (k, f) => { const a = keys[Math.max(0, k - 1)], b = keys[Math.min(n - 1, k + 1)];
    if (k === 0 && startV === 'zero' || k === n - 1 && endV === 'zero') return typeof f(a) === 'number' ? 0 : f(a).clone().multiplyScalar(0);
    const fb = f(b), fa = f(a), dt = b.t - a.t; return typeof fb === 'number' ? (fb - fa) / dt : fb.clone().sub(fa).multiplyScalar(1 / dt); };
  const k0 = keys[i], k1 = keys[i + 1], h = k1.t - k0.t, u = Math.min(1, Math.max(0, (t - k0.t) / h));
  const h00 = 2 * u ** 3 - 3 * u * u + 1, h10 = u ** 3 - 2 * u * u + u, h01 = -2 * u ** 3 + 3 * u * u, h11 = u ** 3 - u * u;
  const mix = f => { const a = f(k0), b = f(k1), ma = tan(i, f), mb = tan(i + 1, f);
    return typeof a === 'number' ? h00 * a + h10 * h * ma + h01 * b + h11 * h * mb : a.clone().multiplyScalar(h00).addScaledVector(ma, h10 * h).addScaledVector(b, h01).addScaledVector(mb, h11 * h); };
  return { pos: mix(k => k.pos), look: mix(k => k.look), fov: mix(k => k.fov) }; }
const BR = C.bar.filter(b => b > STRIKE + 1 && b < C.peak);   // 高潮段的小节强拍：76.46 / 79.66 / 82.66 / 85.96
// 希区柯克变焦：沿"仰望"最后一帧的视线往前推，视角按距离放宽，让小鹿那一层的大小保持不变
const DZ = (() => { const c0 = V(-9.2, 1.0, 49), dir = V(-5.2, 5.2, 21.5).sub(c0).normalize(), deerP = V(-5.4, 1.4, 21.5), d0 = deerP.clone().sub(c0).dot(dir);
  return { c0, dir, d0, d1: 9.5, k: d0 * Math.tan(21 * Math.PI / 360) }; })();
function dolly(d) { const pos = DZ.c0.clone().addScaledVector(DZ.dir, DZ.d0 - d); return { pos, look: pos.clone().addScaledVector(DZ.dir, 12), fov: 2 * Math.atan(DZ.k / d) * 180 / Math.PI }; }
const HOLD13 = C.breath + .15, STAR13 = { pos: V(-3.2, 6.2, 19.5), look: V(0, 10.5, 0), fov: 46 };   // 静止那一镜停在树身面前：整棵树发光的心口占满画面（不再突然去看树顶的星）
// 一镜：82.66 切到很高很远的俯看，先在湖上空慢慢滑；然后长长的一段弧线往下、往树靠（最高点 88.96 时最快），
// 进"慈"之后慢下来，最后停在树前偏左、略仰的位置（原来"温柔"那一镜），再切小鹿
const S18_0 = (() => { const d = V(DEER0.x, .78 - .39, DEER0.z); return { pos: d.clone().add(V(-7.5, 1.1, 10.5)), look: d.clone().add(V(2.2, 4.2, -10)), fov: 42 }; })();   // 小鹿卧着时 S18 的机位
const TAKE2 = [{ t: C.bells[1], ...aerial(C.bells[1]) }, { t: BR[3], pos: V(-52, 124, 160), look: V(0, 2, -5), fov: 38 },
  { t: C.peak, pos: V(-40, 64, 124), look: V(0, 13, -2), fov: 40 }, { t: C.resolve, pos: V(-28, 24, 78), look: V(0, 15, 0), fov: 44 },
  { t: SH.S18.t0, ...S18_0 }];   // 一镜直接落到小鹿那一镜的起幅上（小鹿卧着），不再切
// 整条旅程：第 5 关的光点一路往上飘，聚进窗台上那盏煤油灯的灯光里——序幕从灯光里起幅，再慢慢退开、来到整扇窗面前
// （原型页仍从 NOËL 特写起幅）
const LAMP_AT = V(1.6, 3.12, 76.55);
function lampOpen(u, cy, cc, h) {
  const k = ss(0, 1, u), endPos = V(0, cy, WZ + lerp(4.8, 19.5, u)), endLook = V(0, cy + LOW * (cc - cy), WZ + lerp(1.1, 0, h));
  const pos = lerpV(LAMP_AT.clone().add(V(.12, .16, 1.55)), endPos, k), look = lerpV(LAMP_AT, endLook, Math.pow(k, .8));
  return { name: 'S01 序幕：灯光里 → 退开看整扇窗', pos, look, center: V(0, cc, WZ), shiftK: h, fov: lerp(36, lerp(40, 52, h), k) };
}
function shotAt(t) {
  const sillLook = V(0, sillY + .3, WZ + 1.1);
  // 序幕一镜到底：从窗台 NOËL 的特写停一会儿，然后慢慢往后、往上退开，整扇窗进画；灯在退的途中升起；退到位时正好轻轻停住，接着门开
  if (t < -3.6) { const u = cine(0, 0, .35, .55)(lin(PULL0, PULL1, t)), h = ss(0, 1, u), cy = lerp(sillY - .35, WY - 5.5, h), cc = lerp(sillY - .35, WY - .5, h);
    if (JOURNEY) return lampOpen(u, cy, cc, h);
    return { name: 'S01 序幕：NOËL 特写 → 退开看整扇窗', pos: V(0, cy, WZ + lerp(4.8, 19.5, u)), look: V(0, cy + LOW * (cc - cy), WZ + lerp(1.1, 0, h)), center: V(0, cc, WZ), fov: lerp(40, 52, h) }; }   // 机位在窗中心以下（略微仰视，显得庄重），但镜头保持水平、用移轴把画面往上移：窗的竖边始终竖直，不会上窄下宽、看着像歪的
  if (t < 0) { const ud = cine(0, .2, .5, .3)(lin(-3.6, 0, t));
    return { name: 'S01 序幕：最后一个手势 · 门开', grp: 'door', ...seg(t, { t0: -3.6, t1: 0 }, { pos: V(0, WY - 5.5, WZ + 19.5), look: V(0, WY - 5.5 + LOW * 5, WZ), fov: 52 }, { pos: V(0, WY - 5.2, WZ + 12.5), look: V(0, WY - 5.2 + LOW * 4.8, WZ), fov: 54 }, cine(0, .2, .5, .3)), center: V(0, lerp(WY - .5, WY - .4, ud), WZ) }; }   // 从静止慢慢起步，结尾留一点速度交给门外那一镜
  // 开场：一个长镜头。先在五个布景斜后上方俯看，它们从右到左一个接一个亮起，火一团团升起来；
  // 然后镜头慢慢抬头、往后退到布景背后，最后看着五条光一起奔向远处还暗着的树
  if (t >= CU0 && t < SH.S04.t0) {
    const u = cine(.25, .35, .3, .4)(lin(CU0, SH.S04.t0, t)), tilt = ss(.1, 1, u), pu = ss(0, 1, u) * .7 + u * .3;   // 一开始就在极慢地移动，抬头分散到整个后半段
    const pos = V(lerp(22, 2, pu), lerp(24, 9, pu), lerp(-122, -114, pu));
    const look = V(lerp(-5.5, 4, tilt), lerp(0, 5, tilt), lerp(-98, -30, Math.pow(tilt, 1.5)));   // 起幅往左让一点：右下角那间灰盒小屋出画
    return { name: 'S03 五团火出发（俯拍 → 抬头看向树）', pos, look, fov: lerp(46, 48, u) };
  }
  const id = (C.shots.find(s => t >= s.t0 && t < s.t1) || C.shots[C.shots.length - 1]).id, s = SH[id];
  const nm = `${id} ${s.name}`;
  switch (id) {
    case 'S02': { const r = seg(t, s, { pos: V(0, WY - 5.2, WZ + 12.5), look: V(0, WY - .4, WZ), fov: 54 }, { pos: V(0, 2.2, 36), look: V(0, 16, 0), fov: 54 }, cine(.08, .3, .3, .45)), b = ss(0, 3.2, t);
      // 开头接着门开那一镜的"平视 + 移轴"，出了窗再慢慢换回普通的抬头
      const fz = Math.min(WZ, r.pos.z - 12.5), lvl = V(0, r.pos.y + LOW * (WY - .4 - r.pos.y), fz);   /* 起点和门前那一镜的视线、移轴点完全重合，接缝不跳 */ return { name: nm, grp: 'door', ...r, look: lerpV(lvl, r.look, b), center: V(0, WY - .4, fz), shiftK: 1 - b }; }   // 推得更近一些：这一段不再停着不动
    case 'S03': return { name: nm, ...seg(t, s, { pos: V(5, 2.6, -30), look: V(0, 3.2, -104), fov: 38 }, { pos: V(4, 3.4, -40), look: V(0, 3.6, -104), fov: 36 }) };
    case 'S04': { // 擦肩：机位在玻璃火的路上，它从镜头旁掠过
      const tp = (s.t0 + s.t1) / 2 + .4, p = flamePos(glassF, tp, V(0, 0, 0)), q = flamePos(glassF, tp + .3, V(0, 0, 0)), dir = q.clone().sub(p).normalize();
      const side = V(-dir.z, 0, dir.x), cam = p.clone().addScaledVector(dir, 7).addScaledVector(side, 3.4); cam.y = Math.max(.6, p.y - .6);
      // 看它最近 0.7 秒的平均位置，再和远处的树各占一半：它从镜头旁边擦过去，镜头只是跟着转一点，不被甩开
      // 不追它：镜头从"看它来"匀速地转到"看它去的方向"（转角限 22°），它自己从镜头旁掠过、出画——不再甩一下、顿一下、再甩一下
      const d0 = flamePos(glassF, s.t0 + .3, V(0, 0, 0)).sub(cam).normalize();
      const look = lerpV(cam.clone().addScaledVector(d0, 12), clampLook(cam, d0, flamePos(glassF, s.t1, V(0, 0, 0)), 22), cine(.2, .35, .35, .35)(lin(s.t0, s.t1, t)));
      return { name: nm, pos: cam, look, fov: 50 };
    }
    case 'S05': return { name: nm, ...seg(t, s, { pos: V(19.5, 1.2, 22.5), look: V(0, 2.4, 0), fov: 46 }, { pos: V(16, 1.7, 18.4), look: V(0, 2.8, 0), fov: 44 }, cine(.1, .9, .7, .05)) };   // 慢慢往树推、越推越快：观众先感觉到"要来了"，第 1 跳接着这个方向猛推   // 只推一点：不再钻进枝丛
    // 第 1 跳·唤醒自身：猛地往里一推（像意识到了什么）
    case 'S06': return { name: nm, ...seg(t, { t0: s.t0 + .07, t1: s.t1 }, { pos: V(42, 2.8, 98), look: V(0, 8, 0), fov: 28 }, { pos: V(32, 2.3, 76), look: V(0, 10.8, 0), fov: 24 }, BEAT) };
    case 'S07': { // 霜壳：特写那根枝
      // 真的凑近：离枝梢几米，霜壳的亮点能一颗颗看清，心跳时一层层崩开；镜头沿着枝慢慢往上滑一点
      const out = V(Math.cos(macroF.az), 0, Math.sin(macroF.az)), side = V(-out.z, 0, out.x), r0 = macroF.len + .5;   // 枝梢的半径：机位一直在枝梢外面
      const p0 = V(0, macroPt.y - .6, 0).addScaledVector(out, r0 + 6.5).addScaledVector(side, 1.2), p1 = V(0, macroPt.y + .9, 0).addScaledVector(out, r0 + 4.2).addScaledVector(side, .4);
      const r = seg(t, s, { pos: p0, look: macroPt.clone().add(V(0, .6, 0)), fov: 36 }, { pos: p1, look: macroPt.clone().add(V(0, 1.6, 0)), fov: 32 });
      // 第二下"咚"（霜壳第二次崩开）：镜头被轻轻推开一点，看见更大一片枝上的霜一起崩开；第一下不动
      // 第一下"咚"崩完之后就开始慢慢往后退、同时往侧面移：观众先有预期；第二下崩开时镜头正在退，一边退一边看见更大一片霜崩开，一直退到看见树的中段
      const d1 = C.beats.filter(b => b.kind === 'dub' && b.t > s.t0)[0].t, k = cine(0, .2, .4, .35)(lin(d1 + .7, s.t1, t));
      r.pos.addScaledVector(out, 9 * k).addScaledVector(side, -3 * k).add(V(0, 2.6 * k, 0)); r.look.add(V(0, 2.4 * k, 0)); r.fov += 9 * k;
      return { name: nm, ...r };
    }
    case 'S08': return { name: nm, ...seg(t, s, { pos: V(-40, 24, 46), look: V(0, 13, 0), fov: 44 }, { pos: V(-33, 5.5, 41), look: V(0, 13.5, 0), fov: 46 }, cine(.4, .5, .3, .3)) };   // 从高处的斜侧慢慢降下来：和第 1 跳的正侧长焦不重复
    // 第 2 跳·唤醒大地：从树顶的高度猛地升上去，冰下的根在脚下铺开
    case 'S09': return { name: nm, ...seg(t, { t0: s.t0 + .07, t1: s.t1 }, { pos: V(0, 30, 40), look: V(0, 2, -2), fov: 50 }, { pos: V(0, 80, 76), look: V(0, 0, -6), fov: 56 }, BEAT) };
    case 'S10': return { name: nm, ...seg(t, s, { pos: V(15, 4, 15), look: V(0, 7, 0), fov: 52 }, { pos: V(14, 24, 14), look: V(0, 25, 0), fov: 52 }) };
    // 第 3 跳·改变天地：从冰面猛地抬头、往后退，让天空进画
    case 'S11': return { name: nm, ...seg(t, { t0: s.t0 + .07, t1: s.t1 }, { pos: V(-30, 2.4, 52), look: V(0, 7, 0), fov: 46 }, { pos: V(-40, 3.8, 70), look: V(0, 24, 0), fov: 56 }, BEAT) };
    case 'S12': return { name: nm, ...seg(t, s, { pos: V(-9.5, 1.0, 52), look: V(-5.2, 4.5, 21.5), fov: 22 }, { pos: V(-9.2, 1.0, 49), look: V(-5.2, 5.2, 21.5), fov: 21 }) };
    case 'S13': { // 万物静止：不切。还是"仰望"那一镜——小鹿钉在原处、大小不变，镜头一边往它推、一边把视角放宽（希区柯克变焦）：
      // 声音一停就极慢地起步，越来越快，跟着重击前那一段渐强；重击前收住。世界在小鹿身后被拉开、变形，像时间停了
      const u = cine(0, .08, .5, .38)(lin(s.t0, STRIKE, t)), d = lerp(DZ.d0, DZ.d1, u);
      return { name: nm, ...dolly(d) };
    }
    // 重击：从变焦的终点，一把扯到高空远处——0.1 秒内到全速，视角同时猛地放宽，整片天地进画，然后长长地滑停
    case 'S14': return { name: nm, ...seg(t, { t0: s.t0 + .035, t1: s.t1 }, dolly(DZ.d1), S15_0, cine(0, 0, .035, .72)) };
    // 高潮段：每个小节的强拍（钟声）换一个画面，卡在拍子上
    case 'S15': {
      if (t >= C.bells[1]) return { name: 'S15b 一镜：俯看整片湖 → 落到树前', grp: 'take2', ...take(TAKE2, t) };   // 82.66 第二声钟：唯一的一刀，切到很远很高的俯看；之后一镜到底
      // 82.66 之前保持原来的两个镜头（76.46 长焦 / 79.66 树下仰拍）
      if (t >= BR[1]) return { name: 'S15 树下仰拍 · 光扫过冰面', ...seg(t, { t0: BR[1], t1: C.bells[1] }, { pos: V(15, .9, 31), look: V(0, 15, 0), fov: 50 }, { pos: V(11, 3.2, 26), look: V(0, 17.5, 0), fov: 50 }, cine(.3, .4, .3, .3)) };   // 79.66
      return { name: nm, ...seg(t, { t0: s.t0, t1: BR[1] }, { pos: V(0, 9.5, 122), look: V(0, 15.5, 0), fov: 33 }, { pos: V(0, 9, 110), look: V(0, 16, 0), fov: 32 }, cine(.3, .4, .3, .3)) };   // 76.46 第一声钟：长焦，树和远山压在一起
    }
    case 'S16': return { name: 'S15b 一镜：俯看整片湖 → 落到树前', grp: 'take2', ...take(TAKE2, t) };
    case 'S16_old': {
      if (t < C.peak) { const u = cine(.3, .3, .3, .3)(lin(s.t0, C.peak, t)), a = lerp(2.45, 2.1, u);   // 85.96：在半空绕着树滑一段，湖、根、村子一起转过来
        return { name: 'S16 半空绕树', pos: V(Math.cos(a) * 72, lerp(28, 24, u), Math.sin(a) * 72), look: V(0, 9, 0), fov: 44 }; }
      return { name: 'S16 最高点 · 一口气升到星', ...seg(t, { t0: C.peak + .05, t1: s.t1 }, { pos: V(9, 2.2, 30), look: V(0, 9, 0), fov: 46 }, { pos: V(5, starY + 1.5, 24), look: V(0, starY, 0), fov: 40 }, HIT) };
    }
    case 'S17': return { name: 'S15b 一镜：俯看整片湖 → 落到树前', grp: 'take2', ...take(TAKE2, t) };
    case 'S17_old': return { name: nm, ...seg(t, s, { pos: V(-22, 3, 42), look: V(0, 11, 0), fov: 52 }, { pos: V(-18, 3.4, 37), look: V(0, 11, 0), fov: 52 }) };
    case 'S18': { const d = deer.position; return { name: nm, grp: 'take2', pos: d.clone().add(V(-7.5, 1.1, 10.5)), look: d.clone().add(V(2.2, 4.2, -10)), fov: 42 }; }
    case 'S19': {
      // 收束分两镜（原来一镜十秒太长）：先在斜上方看光往星里收；光收到一半时切到星的另一侧，慢慢凑近那一点光
      const CUT19 = C.collapse + 2.6;
      if (t < CUT19) return { name: nm + '（收束 · 全树）', ...seg(t, { t0: s.t0, t1: CUT19 }, { pos: V(16, 7, 60), look: V(0, 15, 0), fov: 46 }, { pos: V(12, 9, 52), look: V(0, 17, 0), fov: 44 }) };   // 先看整棵树：颜色和光从下往上收回星里
      if (t < LEAVE) return { name: nm + '（收成一点）', ...seg(t, { t0: CUT19, t1: LEAVE }, { pos: V(-11, starY - 4, 15), look: V(0, starY - .3, 0), fov: 40 }, { pos: V(-6.5, starY - 1.6, 9.5), look: V(0, starY - .2, 0), fov: 38 }, cine(.4, .2, .25, .5)) };
      // 一小团火沿着树绕圈往下流：镜头不绕着追（那会转得飞快），站在树外 3/4 的位置不动，只随着它的高度慢慢低头
      const fy = lerp(starY, avgPos((x, o) => smallPos(x, o), t, 1.6, 12).y, ss(LEAVE, LEAVE + 1.8, t)), hy = lerp(4, 16, ss(1, world.FOLIAGE1, fy));   // 跟随慢慢接上，不一下子低头
      return { name: nm + '（一小团火）', pos: V(20, hy, 38), look: V(0, lerp(1.5, fy, .85), 2), fov: 40 };
    }
    case 'S20': {
      const p = smallPos(t, V(0, 0, 0));
      if (t < ARRIVE) {
        // ① 冰上等它：镜头在冰面上、大树和远岸之间，回头看着大树（窗在树后面）；火从树脚贴着冰面朝镜头飞来，从镜头旁边擦过、出画
        // ② 它一出画就切到它身后，追着它飞向远岸教堂（同一个前进方向，切在运动中），在钟楼前慢慢停稳
        const foot = flameFoot(), dir = BELFRY.clone().sub(foot).setY(0).normalize(), side = V(-dir.z, 0, dir.x);
        const wait = foot.clone().lerp(BELFRY, .45).addScaledVector(side, 6).setY(1.5), tree0 = V(0, 12.5, 0), d0 = tree0.clone().sub(wait).normalize();
        const tp = DOWN1 + .47 * (ARRIVE - DOWN1), tcut = tp - .15;
        if (t < tcut) {
          const end = clampLook(wait, d0, smallPos(tcut - .4, V(0, 0, 0)), 9);
          return { name: nm + '（冰上等它）', pos: wait, look: lerpV(wait.clone().addScaledVector(d0, 12), end, cine(0, .3, .5, .3)(lin(s.t0, tcut, t))), fov: 40 };
        }
        const c = festive ? festive.center : V(-50, 0, -100), chp = festive ? festive.chapel : c;
        const A = V(chp.x + 7, 8.5, chp.z + 15), LA = V(chp.x, 5.5, chp.z);
        const f0 = smallPos(tcut, V(0, 0, 0)), Cs = f0.clone().addScaledVector(dir, -7).setY(f0.y + 1.8);
        const k = cine(.4, 0, .25, .55)(lin(tcut, ARRIVE, t));
        const pos = Cs.clone().lerp(A, k), look = lerpV(smallPos(t + .25, V(0, 0, 0)), LA, ss(ARRIVE - 1.4, ARRIVE, t));
        return { name: nm + '（追着火飞向教堂）', pos, look, fov: 40 };
      }
      if (t >= VIL0 && t < VIL1) {
        // 摇臂揭示：到了教堂钟楼的斜下方；停一下，然后一边升高、一边往后退、沿一道弧往侧面荡开，
        //   第二下时更多人家进画、又亮几家，第三下时到了高空、俯看整个村子，慢慢停稳。从静止起步、收尾的缓出更长；看的点比机位晚半拍
        const c = festive ? festive.center : V(-50, 0, -100), chp = festive ? festive.chapel : c;
        const A = V(chp.x + 7, 8.5, chp.z + 15), LA = V(chp.x, 5.5, chp.z);
        const u = cine(0, 0, .45, .5)(lin(V0 + .6, VB, t)), uL = cine(0, 0, .55, .4)(lin(V0 + .9, VB, t));
        const B = V(c.x + 5, 49, c.z + 33), K = A.clone().lerp(B, .5).add(V(-14, 6, 4));   // 弧的控制点：往侧面荡开，近处的松树从画面里滑过
        const pos = A.clone().multiplyScalar((1 - u) * (1 - u)).addScaledVector(K, 2 * (1 - u) * u).addScaledVector(B, u * u);
        const look = lerpV(LA, V(c.x, 0, c.z - 3), uL);
        if (t < S4) return { name: nm + '（摇臂揭示）', pos, look, fov: lerp(40, 44, u) };
        // 村子全亮之后：卡着钟声切静止的镜头（业主）
        if (t < S5) { const q = [chp.x - 16, 4.5, chp.z + 20, chp.x + 3, 3.2, chp.z - 5, 44];   /* 低机位看村里的小路：近处一家、教堂、雪山 */ return { name: nm + '（第 4 下：村子）', pos: V(q[0], q[1], q[2]), look: V(q[3], q[4], q[5]), fov: q[6] }; }
        if (t < S6) { const q = [22, 4, 34, -4, 11, -6, 44];   /* 冰面上看大树，远岸亮着的村子在树后 */ return { name: nm + '（第 5 下：圣诞树）', pos: V(q[0], q[1], q[2]), look: V(q[3], q[4], q[5]), fov: q[6] }; }
        { const q = [2, 62, 58, -26, 0, -68, 50];   /* 斜着的大俯拍：所有村子、冰面、圣诞树 */ return { name: nm + '（第 6 下：大俯拍）', pos: V(q[0], q[1], q[2]), look: V(q[3], q[4], q[5]), fov: q[6] }; }
      }
      const u2 = 1;   // 第 7 下：切回窗里，回望（静止），窗扇接着合上
      return { name: nm + '（回望）', pos: V(0, lerp(10.5, 8.4, u2), WZ + lerp(13, 21, u2)), look: V(0, lerp(12.5, 8.6, u2), WZ - lerp(10, 1, u2)), fov: lerp(46, 48, u2) };
    }
  }
}

/* ================= 声音 ================= */
let ctx = null, buffer = null, src = null, startAt = 0, sfx = null;
const fetchAudio = MUS === 'C2' ? preloadGrandTree() : fetch(new URL('./godcue-' + MUS + '.wav', import.meta.url)).then(r => r.arrayBuffer());   // A/B/C 只在原型页里比较用：拼出来的地址打包时不会被收进去
// iOS 静音键：Web Audio 默认算"环境音"，静音键一开就没声音。和正式版 audio.js 同一个办法（两种一起用）：
// 新系统声明为"播放"类；再在点按的同一刻放一段循环的无声音频，把会话切到播放类（旧系统、微信等内置浏览器）
let keepAlive = null;
function silentWav() {
  const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf), str = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function unlockAudioSession() {   // 必须在玩家的手势里调用
  if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) {} }
  if (!keepAlive && !opts.ctx && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) {
    keepAlive = new Audio(silentWav()); keepAlive.loop = true; keepAlive.setAttribute('playsinline', ''); try { const p = keepAlive.play(); if (p && p.catch) p.catch(() => {}); } catch { /* 夸克等：play() 不返回 Promise */ } }
  // 刷新或直接打开结尾时，声音的环境是页面一打开就建的（没有手势）。iPhone 上这样建的会一直停在"被打断"，
  //   之后再怎么点也起不来（2026-12-09 手机实测：全程没声音）。这时在玩家的手势里换一个新的，音轨解码好的不用重来
  if (ctx && !opts.ctx && ctx.state !== 'running') { try { ctx.close(); } catch { /* 无妨 */ } ctx = null; audioReady = null; }
  if (!ctx) ctx = opts.ctx || new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume?.();
}
let nb = null, wg = null, audioReady = null;
function initAudio() {
  if (audioReady) return audioReady;
  if (!ctx) ctx = opts.ctx || new (window.AudioContext || window.webkitAudioContext)();
  // 序幕里的风与开门（音轨从门开那一刻开始）
  sfx = ctx.createGain(); sfx.gain.value = .5; sfx.connect(ctx.destination);
  const n = ctx.sampleRate * 2; nb = ctx.createBuffer(1, n, ctx.sampleRate); const d = nb.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
  const w = ctx.createBufferSource(); w.buffer = nb; w.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; wg = ctx.createGain(); wg.gain.value = 0;
  w.connect(lp); lp.connect(wg); wg.connect(sfx); w.start();
  if (JOURNEY) preloadGreetSound(ctx);
  return audioReady = (async () => { if (!buffer) buffer = extendBuffer(ctx, await ctx.decodeAudioData((await fetchAudio).slice(0))); })();
}
async function startAudio(fromT) {
  unlockAudioSession();
  await ctx.resume();
  await initAudio();
  scheduleFrom(fromT);
}
// 旅程：序幕开头（t = −PRO）对应 AudioContext 的此刻；风在镜头退开时慢慢进来，一直吹到玩家推灯
function windPrologue() {
  const c0 = ctx.currentTime;
  wg.gain.setValueAtTime(0, c0); wg.gain.setValueAtTime(0, c0 + PULL0 + PRO); wg.gain.linearRampToValueAtTime(.05, c0 + PULL0 + PRO + 2.5);
}
function scheduleFrom(fromT) {
  wg.gain.cancelScheduledValues(0); wg.gain.setValueAtTime(wg.gain.value, ctx.currentTime);
  const now = ctx.currentTime + .15;
  startAt = now - fromT;                           // t = ctx.currentTime - startAt
  if (fromT < PULL0) { wg.gain.setValueAtTime(0, now); wg.gain.setValueAtTime(0, startAt + PULL0); wg.gain.linearRampToValueAtTime(.05, startAt + PULL0 + 2.5); }   // NOËL 特写那几秒完全无声，镜头退开时风才慢慢进来
  else wg.gain.setValueAtTime(fromT < 0 ? .05 : 0, now); wg.gain.setTargetAtTime(0, Math.max(now, startAt + 1.5), 1.2);
  if (fromT < -1.5) { const dn = ctx.createBufferSource(); dn.buffer = nb; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650; const g = ctx.createGain(); const td = startAt - 1.5;
    g.gain.setValueAtTime(0, td); g.gain.linearRampToValueAtTime(.35, td + .05); g.gain.setTargetAtTime(0, td + .1, .5); dn.connect(f); f.connect(g); g.connect(sfx); dn.start(td); dn.stop(td + 3); }
  // 高潮段（重击之后到"慈"之前）整体轻轻收 2 dB：重击那一下保持原样，之后慢慢压下去，进"慈"再慢慢回来。音轨文件本身不动
  // 全程响度统一：整个高潮（音乐 45–97 秒，原来 3 秒短时响度到 -11）再整体收 4 dB，高潮里面的起伏不变；主体（约 -26）不动
  const duck = ctx.createGain(); duck.connect(ctx.destination);
  const DUCK = [[45, 1], [58, .63], [74.3, .63], [75.8, .5], [91.6, .5], [93.6, .63], [97, 1]].map(([x, v]) => [XT(x), v]), dv = x => { if (x <= DUCK[0][0]) return 1; for (let i = 1; i < DUCK.length; i++) if (x <= DUCK[i][0]) return lerp(DUCK[i - 1][1], DUCK[i][1], (x - DUCK[i - 1][0]) / (DUCK[i][0] - DUCK[i - 1][0])); return 1; };
  duck.gain.setValueAtTime(dv(Math.max(0, fromT)), now);
  for (const [tk, v] of DUCK) if (tk > fromT) duck.gain.linearRampToValueAtTime(v, startAt + tk);
  // 窗扇合上的那一声：很轻的一下木头碰木头（低通的噪声，短促、自然地衰减）
  if (fromT < CLOSE1) { const tc = startAt + CLOSE1 - .05; for (const [f0, g0, dk, dt] of [[260, .32, .12, 0], [900, .08, .03, .004]]) { const s2 = ctx.createBufferSource(); s2.buffer = nb; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = f0; const g = ctx.createGain();
      g.gain.setValueAtTime(0, tc + dt); g.gain.linearRampToValueAtTime(g0, tc + dt + .008); g.gain.setTargetAtTime(0, tc + dt + .01, dk); s2.connect(f); f.connect(g); g.connect(sfx); s2.start(tc + dt, Math.random()); s2.stop(tc + dt + 1); } }
  // 小鹿那一声（真录音，和序幕里远处那声是同一只梅花鹿的哨叫）：这次近一些，略带一点空间
  if (EXT && fromT < CALL_T + .1) (async () => { try { const cb = await ctx.decodeAudioData(await (await fetch(new URL('./deercall.wav', import.meta.url))).arrayBuffer());
    const cs = ctx.createBufferSource(); cs.buffer = cb; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
    const g = ctx.createGain(); g.gain.value = .32; const dl = ctx.createDelay(1); dl.delayTime.value = .13; const fb = ctx.createGain(); fb.gain.value = .28; const dg = ctx.createGain(); dg.gain.value = .22;
    cs.connect(lp); lp.connect(g); g.connect(ctx.destination); g.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(dg); dg.connect(ctx.destination);
    cs.start(startAt + CALL_T + .1); } catch (e) { console.warn('deercall', e); } })();   // 不等它：音乐照常准点开始
  if (JOURNEY) scheduleEnding(fromT);
  src = ctx.createBufferSource(); src.buffer = buffer; src.connect(duck);
  if (fromT >= 0) src.start(now, fromT); else src.start(startAt);
}
// 结尾的声音：只有教堂钟声（业主给的录音，Pixabay：alex_jauk「midnight church bells」，截前 7 下）。火团落进钟楼时第一下，
//   之后一下比一下轻，余音淡完；窗扇合上时越来越闷，像被关在了窗外。业主：不要曲子、不要后来那段钟声，教堂收尾。录音文件不改动，只在这里控制音量
const END_SND = { bells: .53 };   // 业主（2026-12-07）：整体调大一点 → .33 改 .45；（2026-12-08）再大一点点 → .53（约 +1.4 dB），渐弱都按这个比例跟着大
const endBufs = {};
// 地址要写成字面量，打包时才会把录音收进去（原来用变量拼，正式版里找不到文件）
const END_URL = { bells: new URL('./end-bells.wav', import.meta.url).href };
function endBuf(name) { return endBufs[name] ||= fetch(END_URL[name]).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)); }
function scheduleEnding(fromT) {
  if (fromT > CLOSE1 + 12) return;
  const T = x => startAt + x, now = ctx.currentTime + .05;
  // 窗外：窗扇合上时声音越来越闷（低通往下扫、音量收一点），像被关在了窗外
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .5; const og = ctx.createGain(); lp.connect(og); og.connect(ctx.destination);
  // 业主（2026-12-08）：要前半截的音色。前半截一直是低通 350 Hz（滤波器的默认值：原来只在关窗时才设频率，之前都停在默认值上），
  //   关窗时一下子放开到上万赫兹，钟声突然变尖。现在从头到尾都是这个音色，关窗时只再闷一点点
  lp.frequency.value = 350; lp.frequency.setValueAtTime(350, Math.max(now, T(CLOSE0))); lp.frequency.exponentialRampToValueAtTime(300, Math.max(now + .01, T(CLOSE1)));
  // 业主（2026-12-08）：钟声一直是正常音量，从关窗开始渐弱一点点，之后一直慢慢渐弱、但始终听得见，直到金字飘过来。
  //   整段只用一个声音：录音从头放，放到第 7 下之前就把“第 6 下那 3.5 秒”接着循环（每 3.5 秒一下照常落在拍子上），不再另叠一层；
  //   金字写完（正常版写完 Christmas，有附加层时写完最后那一笔）以后，字飘过来的时候再敲最后一声，余音淡完
  endBuf('bells').then(buf => {
    const F0 = ARRIVE - .05, P = 3.5, L0 = 17.55 - .03, t0 = T(F0), B0 = T(ARRIVE);   // B0：第一下
    let off = Math.max(0, ctx.currentTime + .05 - t0); if (off > 60) return;
    const st = t0 + off; if (off >= L0 + P) off = L0 + (off - L0) % P;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = L0; s.loopEnd = L0 + P;
    const g = ctx.createGain(); s.connect(g); g.connect(lp);
    const v = END_SND.bells, c0 = Math.max(st, T(CLOSE0)), c1 = Math.max(c0 + .01, T(CLOSE1));
    g.gain.setValueAtTime(v, st); g.gain.setValueAtTime(v, c0);
    g.gain.linearRampToValueAtTime(v * .6, c1);                 // 关窗：弱一点（约 -4.4 dB）
    g.gain.setTargetAtTime(v * .18, c1, 11);                     // 之后一直往下（业主：幅度再大一点点），最后约 -15 dB，仍听得见
    s.start(st, off);
    const cap = B0 + P * 22; s.stop(cap + 3);                    // 保底：字没写完也不会一直敲（约第 23 下之后停）
    g.gain.setValueAtTime(v * .18, cap); g.gain.linearRampToValueAtTime(0, cap + 2.9);
    END.bells = { stop() {
      // 业主（2026-12-08）：字飘的过程中还要最后一声。字在写完 0.7 秒后开始飘、飘 3.6 秒，钟每 3.5 秒一下，飘的时候总会落一下：
      //   这一下照常敲，就是最后一声；它的余音一直留着，到再下一下之前慢慢淡完
      const now = ctx.currentTime, fly = now + .8; const last = B0 + Math.max(0, Math.ceil((fly - B0) / P)) * P, end = last + P;
      const cur = Math.max(.001, g.gain.value); g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(cur, now);
      // 业主：最后消失的时候还很响，像一下子停了。最后一声敲响以后整段 3.5 秒一路渐弱（再加上钟本身的衰减，约 2.5 秒后就听不见了），听起来是余音慢慢散掉
      g.gain.setValueAtTime(cur, last + .5); g.gain.exponentialRampToValueAtTime(cur * .06, end - .1); g.gain.linearRampToValueAtTime(0, end - .02); s.stop(end + .05);
      END.bells = null;
    } };
  }).catch(e => console.warn('结尾钟声', e));
}
const clock = { mode: 'idle', wall0: 0, from: -PRO };
function tNow() {
  if (clock.mode === 'audio' && ctx) return ctx.currentTime - startAt - (ctx.outputLatency || 0);
  if (clock.mode === 'wall') return clock.from + (performance.now() / 1000 - clock.wall0);
  return clock.from;
}

/* ================= 界面 ================= */
const hud = document.createElement('div'); hud.className = 'hud'; if (qs.get('hud') === '0' || (JOURNEY && !(import.meta.env.DEV && qs.get('perf') === '1'))) hud.style.display = 'none'; document.body.appendChild(hud);
if (JOURNEY) hud.style.cssText += ';position:fixed;left:10px;top:calc(54px + env(safe-area-inset-top));font:11px system-ui;color:rgba(255,230,200,.6);pointer-events:none;z-index:65';
const fade = document.createElement('div'); fade.className = 'fade'; if (!JOURNEY) document.body.appendChild(fade);
const at = !JOURNEY && qs.has('at') ? +qs.get('at') : -PRO;
const start = document.createElement('div'); start.className = 'start';
const jump = Object.entries(C.sections).filter(([k]) => k !== '终').map(([k, v]) => `<a href="?mus=${MUS}&at=${Math.max(-PRO, v - 2).toFixed(1)}${quality !== (mobile ? 1 : 2) ? '&q=' + quality : ''}">${k}</a>`).join(' · ');
start.innerHTML = `<div>大树 · 神迹 · 完整音画预演</div><small>请打开声音 · 约 ${Math.round(C.end + PRO + 6)} 秒 · 占位几何体 + 正式编曲的原型音轨</small>
  <button>${at > -PRO ? `从第 ${at.toFixed(0)} 秒开始` : '点按开始'}</button><div class="opts">配乐：<a href="?mus=C2">C2 柔和过渡＋自然声</a> · <a href="?mus=C">C 冻结版</a> · <a href="?mus=A">A 自然神明</a> · <a href="?mus=B">B 宇宙神迹</a>（当前 ${MUS}）<br>跳到：<a href="?mus=${MUS}">序幕</a> · ${jump}</div>`;
if (!JOURNEY) document.body.appendChild(start);
start.querySelector('button').onclick = async () => {
  start.querySelector('button').textContent = '载入音轨…';
  try { await startAudio(at); clock.mode = 'audio'; } catch (e) { console.warn('音轨失败，改用钟表', e); clock.mode = 'wall'; clock.wall0 = performance.now() / 1000; clock.from = at; }
  start.remove();
};

/* ================= 显隐：灯的数量永远不变 ================= */
// three.js 里"看得见的灯"数量一变，所有材质都要重新编译着色器，画面会卡一下（开头提灯、屋子隐去、小火出现时都会撞上）。
// 所以屋子和提灯从不真的隐藏整组：只藏网格，灯一直在场，只把亮度调成 0。
const roomParts = [], roomLights = [];
{ const inLantern = o => { for (let p = o; p; p = p.parent) if (p === lantern) return true; return false; };
  room.traverse(o => { if (o.isLight) roomLights.push({ l: o, i0: o.intensity, lan: inLantern(o) }); else if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o !== dome) roomParts.push({ o, lan: inLantern(o) }); }); }
// 冰湖倒影里不画屋子：屋子只在镜头在屋里往外看的时候出现，那时屋子在镜头身后，湖面倒影里本来就看不到它；
// 但它的上百万个三角形原来每帧都在倒影那一遍里再画一次。提灯会飞到湖上空，留在倒影里
camera.layers.enable(1);
for (const p of roomParts) if (!p.lan) p.o.layers.set(1);
{ const lake = scene.children.find(c => c.type === 'Reflector'); lake?.getReflectionCamera(camera).layers.set(0); }
// 倒影只画冰湖在画面上实际占的那一块（手机上倒影是最贵的一项：整片场景再画一遍）。
// 算出冰湖（在屋里时再和窗洞取交集）在倒影贴图上的范围，留出模糊和抖动用的边，只在这块里清屏、画；
// 投影也收窄到这一块，范围外的东西直接被视锥剔掉。贴图上用得到的像素和原来逐个相同。
const LAKE_RECT = { on: OPT, last: null };
{ const lake = scene.children.find(c => c.type === 'Reflector'), rt = lake.getRenderTarget(), refCam = lake.getReflectionCamera(camera);
  const TM = lake.material.uniforms.textureMatrix.value, N = 48, R = 90, ring = [];
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; ring.push(new THREE.Vector4(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, 0, 1)); }   // 湖在自身坐标里是 XY 平面上的圆
  const win = [V(-WW / 2, WBOT, WZ), V(WW / 2, WBOT, WZ), V(-WW / 2, WBOT + WH, WZ), V(WW / 2, WBOT + WH, WZ)];
  const S = new THREE.Matrix4(), P0 = new THREE.Matrix4(), hv = [];
  // 屋里那几镜：冰湖只能从窗洞里看到——窗洞在屏幕上的范围（倒影贴图的 uv 和屏幕坐标一一对应，冰面上的点在两边位置相同）
  function windowRect() {
    if (!(roomShown >= 2) || camera.position.z < WZ + .05) return null;
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const w of win) { const p = w.clone().project(camera); if (p.z > 1) return null; const u = p.x * .5 + .5, v = p.y * .5 + .5; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    return [x0, y0, x1, y1]; }
  function lakeRect() {   // 湖圆周用贴图矩阵投到 uv（先在 w>0 处裁掉镜头身后的部分）
    hv.length = 0; const q = ring.map(v => v.clone().applyMatrix4(TM)), E = 1e-3;
    for (let i = 0; i < N; i++) { const a = q[i], b = q[(i + 1) % N]; if (a.w > E) hv.push(a); if ((a.w > E) !== (b.w > E)) { const t = (E - a.w) / (b.w - a.w); hv.push(a.clone().lerp(b, t)); } }
    if (!hv.length) return null; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    let behind = false; for (const v of q) if (v.w <= E) behind = true;
    for (const v of hv) { const u = v.x / v.w, w = v.y / v.w; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w); }
    if (behind) { y0 = -1e9; }   // 湖伸到镜头脚下：一直到画面底边
    return [x0, y0, x1, y1]; }
  const orb = lake.onBeforeRender, realRender = renderer.render.bind(renderer);
  lake.onBeforeRender = function (r, sc, cam, ...rest) {
    if (!LAKE_RECT.on || cam !== camera) return orb.call(this, r, sc, cam, ...rest);
    // 原函数会先算好贴图矩阵、再调用 renderer.render(场景, 倒影镜头)：在那一下之前把投影和视口收窄
    renderer.render = (scn, c) => {
      renderer.render = realRender;
      let rc = lakeRect(); const wr = windowRect();
      if (rc && wr) rc = [Math.max(rc[0], wr[0]), Math.max(rc[1], wr[1]), Math.min(rc[2], wr[2]), Math.min(rc[3], wr[3])];
      if (!rc) return realRender(scn, c);
      const pad = [.012, .03], W = rt.width, H = rt.height;
      let x0 = Math.max(0, Math.floor((rc[0] - pad[0]) * W)), x1 = Math.min(W, Math.ceil((rc[2] + pad[0]) * W)), y0 = Math.max(0, Math.floor((rc[1] - pad[1]) * H)), y1 = Math.min(H, Math.ceil((rc[3] + pad[1]) * H));
      if (x1 - x0 < 2 || y1 - y0 < 2) { LAKE_RECT.last = [0, 0, 0, 0]; return; }   // 湖整个被挡住：不画
      LAKE_RECT.last = [x0, y0, x1 - x0, y1 - y0];
      // 投影：把 NDC 里 [nx0,nx1]×[ny0,ny1] 这一块放大成整个视口（只改 x、y 两行，斜裁剪平面那一行不动）
      const nx0 = x0 / W * 2 - 1, nx1 = x1 / W * 2 - 1, ny0 = y0 / H * 2 - 1, ny1 = y1 / H * 2 - 1;
      S.set(2 / (nx1 - nx0), 0, 0, -(nx1 + nx0) / (nx1 - nx0), 0, 2 / (ny1 - ny0), 0, -(ny1 + ny0) / (ny1 - ny0), 0, 0, 1, 0, 0, 0, 0, 1);
      P0.copy(c.projectionMatrix); c.projectionMatrix.premultiply(S); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      rt.viewport.set(x0, y0, x1 - x0, y1 - y0); rt.scissor.set(x0, y0, x1 - x0, y1 - y0); rt.scissorTest = true; renderer.setRenderTarget(rt);
      realRender(scn, c);
      rt.viewport.set(0, 0, W, H); rt.scissor.set(0, 0, W, H); rt.scissorTest = false; renderer.setRenderTarget(rt);
      c.projectionMatrix.copy(P0); c.projectionMatrixInverse.copy(P0).invert();
    };
    try { orb.call(this, r, sc, cam, ...rest); } finally { renderer.render = realRender; }
  };
}
let roomShown = null;
function showRoom(on, lanOn) {
  const key = on * 2 + lanOn; if (key === roomShown) return; roomShown = key;
  for (const p of roomParts) p.o.visible = on && (!p.lan || lanOn);
  for (const L of roomLights) L.l.intensity = on && (!L.lan || lanOn) ? L.i0 : 0;
}
// 灯池：暗着（亮度 0）的点光源不进着色器——原来 15 盏灯一直在场，每个像素都要把 15 盏挨个算一遍，手机显卡最吃这个。
// 但"看得见的灯"数量一变就要换一套着色器，所以数量只取两档：8 盏（中段，最多 8 盏同时亮）、13 盏（序幕和结尾有屋里的灯）；
// 不够一档时拿几盏暗的凑满。两档的着色器开播前都编好，切换时不卡。画面完全一样（暗灯本来就不贡献任何光）。
const PL = []; scene.traverse(o => { if (o.isPointLight) PL.push(o); });
const LIGHT_K = (OPT ? [4, 8, 13, PL.length] : [PL.length]).filter((k, i, a) => k <= PL.length && a.indexOf(k) === i);
// 再进一步：点光源有照射半径（distance），半径外它的贡献正好是 0。如果这个半径球既不在画面里、
// 也不在冰湖倒影里（倒影 = 把球按湖面镜像后再看在不在画面里），这盏灯对这一帧毫无贡献，也不算。
// 例如五个小场景各自那盏 9 米的灯，大部分镜头里都在画面外。画面一模一样。
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere(), _lp = new THREE.Vector3();
function contributes(l) {
  if (l.intensity <= 0) return false;
  if (!(l.distance > 0) || force_all_lights) return true;
  l.getWorldPosition(_lp); _sp.set(_lp, l.distance);
  if (_fr.intersectsSphere(_sp)) return true;
  _sp.center.y = 2 * .02 - _sp.center.y; return _fr.intersectsSphere(_sp);   // 湖面 y = 0.02 的镜像
}
let force_all_lights = false;
function poolLights(force) {
  camera.updateMatrixWorld(); _fr.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let lit = 0; for (const l of PL) { l.userData.on = force == null && contributes(l); if (l.userData.on) lit++; }
  const K = force ?? LIGHT_K.find(k => k >= lit);
  let n = 0; for (const l of PL) { l.visible = !!l.userData.on; if (l.visible) n++; }
  for (const l of PL) { if (n >= K) break; if (!l.visible) { l.visible = true; n++; } }
}
// 这一帧完全透明（透明度 0、什么也不贡献）的粒子、光晕：原来照样整片光栅化（小火的拖尾每个点最大 140 像素）。
// 渲染时临时把它们移出所有图层（不动 visible，不影响别处的显隐逻辑），画完放回。画面一模一样
const ZC = [];
scene.traverse(o => { const m = o.material; if (!m || Array.isArray(m)) return;
  if (m.uniforms?.uA) ZC.push({ o, z: () => m.uniforms.uA.value === 0 });
  else if ((o.isSprite || m.transparent) && !m.isShaderMaterial && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) ZC.push({ o, z: () => m.opacity === 0 });
  else if (o.isPoints && o.geometry.attributes.aA) { const a = o.geometry.attributes.aA.array; ZC.push({ o, z: () => { for (let i = 0; i < a.length; i++) if (a[i] > 0) return false; return true; } }); } });
let ZC_ON = OPT;
// 屋檐下的冰凌用的是透射材质：只要它在视锥里，three.js 每帧就把整个场景多画一遍给它做折射底图（绘制调用几乎翻倍）。
// 镜头在屋里/屋后/很远时冰凌根本看不见（全片逐秒逐像素对比都为 0）——这时不让它进渲染
{ let ic = null; room.traverse(o => { if (o.name === 'icicles') ic = o; }); if (ic) { ic.geometry.computeBoundingSphere(); const c0 = ic.geometry.boundingSphere.center.clone().applyMatrix4((ic.updateWorldMatrix(true, false), ic.matrixWorld));
    ZC.push({ o: ic, z: () => camera.position.z > c0.z - .3 || camera.position.distanceTo(c0) > 45 }); } }   // 屋里、屋后（冰凌挂在朝湖那面）、或 45 米外：整段动画里逐秒对比都看不见它
function zeroCull(on) { if (ZC_ON) for (const c of ZC) if (on) { c.m = c.o.layers.mask; if (c.z()) c.o.layers.mask = 0; } else c.o.layers.mask = c.m; }
// 开播前把所有东西都编译、上传一遍（包括平时藏着的），省得第一次出现时卡。
// 业主 2026-12-07：夸克（从没打开过这个网站的浏览器，显卡那边没有现成的着色器缓存）里光球停在中间等了十几秒。查下来两处：
// ① 编译时要先把画布切到后期处理用的那张离屏图上：场景永远是先画到离屏图、再经过后期处理上屏的，
//   这两种情况着色器不一样。原来直接对着屏幕编，编出来的那一套播放时根本不用；真正要用的那套都是在第一次画的时候
//   当场编的——当场编会把这边整个卡住，等显卡编完（手机上第一次要十几秒）。现在编的就是要用的那套，
//   显卡在后台编（不卡这边），编好以后再画一遍，把每样东西真正用上一次。
// ② 灯池每一档都要一套着色器。开播前只编一开场就要用的两档（序幕和中段：8 盏、4 盏；谢幕入口直接停在窗前：13 盏）；
//   结尾窗前才用的 13 盏（和几乎用不到的全开那档）放到序幕停住、等玩家推灯的时候，分成很多小份每帧做一点（warmLater）。
// 画面完全一样，只是什么时候编、编哪一套不一样。
// 半透明、两面都画的材质，three.js 默认分两遍画（先画背面、再画正面），每画一遍都要把材质标成"要更新"、重新找一遍着色器——
//   每帧两次，一直重复（窗帘和远处村里的一块贴图，跑完一遍累计上万次）。对平平的一张面片来说，两遍里总有一遍什么也画不出来，
//   一遍画完和两遍画完逐像素一模一样（已核对），所以只对"所有用到它的都是平面片"的材质改成一遍画完。
{ const use = new Map(); scene.traverse(o => { const m = o.material; if (!m || Array.isArray(m) || !m.transparent || m.side !== THREE.DoubleSide || m.forceSinglePass) return;
    if (!use.has(m)) use.set(m, true); if (o.geometry?.type !== 'PlaneGeometry') use.set(m, false); });
  scene.traverse(o => { const m = o.material; if (m && !Array.isArray(m) && use.has(m) && o.geometry?.type === 'PlaneGeometry') { const pa = o.geometry.parameters; if (pa.widthSegments !== 1 || pa.heightSegments !== 1) use.set(m, false); } });   // 平面片：PlaneGeometry 本身就是平的；保险起见只认没有再细分的
  for (const [m, ok] of use) if (ok) m.forceSinglePass = true; }
const PRE_K = (() => { const k = OPT ? (CURTAIN ? [13] : [8, 4]).filter(x => LIGHT_K.includes(x)) : LIGHT_K; return k.length ? k : [LIGHT_K[LIGHT_K.length - 1]]; })();
const LATER_K = LIGHT_K.filter(k => !PRE_K.includes(k));
function compileFor(root) {   // 对着离屏图编（编译本身同步发出去，显卡在后台编；返回的 Promise 在全部编好时兑现）
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(composer.renderTarget1);
  let p; try { p = renderer.compileAsync(root, camera, scene); } catch (e) { p = Promise.resolve(); console.warn('预编译', e); }
  renderer.setRenderTarget(prev); return p.catch(e => console.warn('预编译', e));
}
async function warmUp() {
  const hidden = []; scene.traverse(o => { if (!o.visible && !o.isPointLight) { hidden.push(o); o.visible = true; } });
  const fc = []; scene.traverse(o => { if (o.frustumCulled) { fc.push(o); o.frustumCulled = false; } });
  wmark('build'); WT.ext = !!renderer.extensions.get('KHR_parallel_shader_compile');
  for (const K of PRE_K) {
    poolLights(K);
    await compileFor(scene);
    wmark('compile' + K + '/' + renderer.info.programs.length);
    composer.render(); wmark('render' + K + '/' + renderer.info.programs.length);
    if ((import.meta.env.DEV && new URLSearchParams(location.search).get('perf') === '1')) { renderer.getContext().getError(); wmark('sync' + K); }   // 等 GPU 那边把这一轮真正做完
  }
  fc.forEach(o => o.frustumCulled = true); hidden.forEach(o => o.visible = false);
  if ((import.meta.env.DEV && new URLSearchParams(location.search).get('perf') === '1')) { const body = JSON.stringify({ kind: 'warm', ua: navigator.userAgent.slice(0, 60), ext: WT.ext, log: WT.log }); console.log('warm', body);
    fetch(`http://${location.hostname}:5199/`, { method: 'POST', body, keepalive: true }).catch(() => {}); }
}
// 剩下的几档：先让显卡在后台编（不卡这边），编好以后每帧只画一样东西（画到一张 4×4 的离屏图上，屏幕上看不到），
//   把这一档的着色器真正用上一次。每帧多花的时间很少；等到结尾窗前要用时已经全是现成的。
const LATER = { done: !LATER_K.length };
async function warmLater() {
  const raf = () => new Promise(r => requestAnimationFrame(r));
  const seen = new Set(), items = [];
  scene.traverse(o => { if (!o.material) return;
    const key = (Array.isArray(o.material) ? o.material : [o.material]).map(m => m.uuid).join() + '|' + o.type + '|' + Object.keys(o.geometry?.attributes || {}).sort().join();
    if (!seen.has(key)) { seen.add(key); items.push(o); } });
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: composer.renderTarget1.samples });
  const t0 = performance.now(), wl = [];
  for (const K of LATER_K) {
    // 编译也一样一样来，前一样编好了才交下一样：iPhone 上一次交 12 样，等它们编完的那一下整页停 1 秒左右（百度第一次打开）。
    //   一次只交一样，每次最多停一样东西编译的时间
    let cw = 0;
    for (const o of items) { await raf(); while (END.paused) await raf();
      const a = performance.now();
      poolLights(K);   // 编译只看灯的数量；下一帧画面自己会把灯池重新排好
      await compileFor(o); cw = Math.max(cw, performance.now() - a); }
    wl.push(['compileWorst' + K, Math.round(cw)]); wl.push(['compile' + K, Math.round(performance.now() - t0), renderer.info.programs.length]);
    let worst = 0;
    for (const o of items) {
      await raf();
      while (END.paused) await raf();
      const a = performance.now(), saved = [];
      scene.traverse(x => { if (x.isLight) return; saved.push(x, x.visible, x.frustumCulled); if (x.material) x.visible = false; });
      for (let q = o; q && q !== scene; q = q.parent) q.visible = true; o.frustumCulled = false;
      poolLights(K);
      try { renderer.setRenderTarget(rt); renderer.render(scene, camera); } catch (e) { console.warn('预热', e); }
      renderer.setRenderTarget(null);
      for (let j = 0; j < saved.length; j += 3) { saved[j].visible = saved[j + 1]; saved[j].frustumCulled = saved[j + 2]; }
      worst = Math.max(worst, performance.now() - a);
    }
    wl.push(['draw' + K, Math.round(performance.now() - t0), renderer.info.programs.length, Math.round(worst)]);
  }
  rt.dispose(); LATER.done = true;
  if ((import.meta.env.DEV && new URLSearchParams(location.search).get('perf') === '1')) { const body = JSON.stringify({ kind: 'warmLater', items: items.length, log: wl }); console.log('warmLater', body);
    fetch(`http://${location.hostname}:5199/`, { method: 'POST', body, keepalive: true }).catch(() => {}); }
}
let ready = false;
const warmed = warmUp().catch(e => console.warn('预编译失败', e)).then(() => { ready = true; });
warmed.then(async () => { while (HOLD.state === 'pre') await new Promise(r => setTimeout(r, 200)); await warmLater(); }).catch(e => console.warn('预热', e));
{ const b = start.querySelector('button'), label = b.textContent; b.disabled = true; b.textContent = '准备画面…'; warmed.then(() => { b.disabled = false; b.textContent = label; }); }

/* ================= 帧 ================= */
// 主角那颗：在第一下"咚"之后半秒的特写画面里，挑一根枝梢——它下面挂的球正好落在画面中间略偏上（离镜头 5~12 米）
{ const sh = shotAt(HERO_T + .5), fw = sh.look.clone().sub(sh.pos).normalize(); let best = null, bs = 1e9;
  for (const f of world.fronds) { if (!f.main) continue; const tp = V(.8, 0, -f.droop * .64).applyMatrix4(f.matrix), b = tp.clone().add(V(0, -.75, 0)), d = b.clone().sub(sh.pos), dist = d.length();
    if (dist < 5 || dist > 12) continue; d.normalize(); const ang = Math.acos(Math.min(1, d.dot(fw))) * 180 / Math.PI, up = Math.asin(d.y) - Math.asin(fw.y);
    const sc = ang + Math.abs(up * 180 / Math.PI - 2) * .5 + Math.abs(dist - 8) * .3; if (sc < bs) { bs = sc; best = f; } }
  xmas.setHero(best || macroF, HERO_T, { size: 1.15 }); }
// ?perf=1：在左上角显示帧率、每帧脚本耗时、绘制调用数、渲染分辨率（真机上判断是 CPU 还是 GPU 拖慢）
const PERF = import.meta.env.DEV && qs.get('perf') === '1', perf = { n: 0, cpu: 0, t0: performance.now(), last: performance.now(), worst: 0, txt: '', seg: {}, m: 0, rows: [], gpu: -1, gpuReq: false, px: new Uint8Array(4) };
// ?perf=1 的测试面板：点按开关，看帧率变化，在真机上找出到底是谁慢（只在测试地址里出现）
const TEST = { pool: OPT, off: new Map() };
if (PERF) {
  const lake = scene.children.find(c => c.type === 'Reflector');
  const fronds = []; scene.traverse(o => { if (o.isInstancedMesh && o.material.alphaTest > 0 && o.material.bumpMap) fronds.push(o); });
  const pts = []; scene.traverse(o => { if (o.isPoints) pts.push(o); });
  const prs = [renderer.getPixelRatio(), 1.25, 1], items = {
    灯池: () => (TEST.pool = !TEST.pool),
    倒影: () => tog('倒影', [lake]),
    泛光: () => (bloom.enabled = !bloom.enabled),
    抗锯齿: () => { const n = composer.renderTarget1.samples ? 0 : 4; for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = n; rt.dispose(); } return n > 0; },
    粒子: () => tog('粒子', pts),
    树枝: () => tog('树枝', fronds),
    分辨率: () => { const i = (prs.indexOf(renderer.getPixelRatio()) + 1) % prs.length; renderer.setPixelRatio(prs[i]); resize(); return prs[i]; },
  };
  function tog(k, list) { if (TEST.off.has(k)) { TEST.off.get(k).forEach(o => o.visible = true); TEST.off.delete(k); return true; } TEST.off.set(k, list.filter(o => o?.visible)); return false; }
  const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;left:6px;right:6px;bottom:10px;z-index:50;display:flex;flex-wrap:wrap;gap:6px;justify-content:center';
  for (const [k, fn] of Object.entries(items)) { const b = document.createElement('button'); b.textContent = k + ' 开'; b.style.cssText = 'font:14px sans-serif;padding:8px 10px;border-radius:8px;border:0;background:#333c;color:#fff';
    b.onclick = e => { e.stopPropagation(); const v = fn(); b.textContent = k + ' ' + (v === true ? '开' : v === false ? '关' : v); }; bar.appendChild(b); }
  const hold = document.createElement('button'); hold.textContent = '定格'; hold.style.cssText = 'font:14px sans-serif;padding:8px 10px;border-radius:8px;border:0;background:#853c;color:#fff';
  hold.onclick = e => { e.stopPropagation(); if (clock.mode === 'idle') { window.__god.seek(tNow()); hold.textContent = '定格'; } else { window.__god.freeze(tNow()); hold.textContent = '继续'; } }; bar.appendChild(hold);
  document.body.appendChild(bar);
}
// 撑不住 60 帧时：改成均匀的 30 帧（每两次屏幕刷新画一帧），画质一点不降。
// 原来那种"降分辨率"的做法在真机上降到最低档也没换回 60 帧，反而让画面变糊、细光点闪烁，已弃用。
// 判断：开播 3 秒后，最近两秒里超过一成的帧超过 25 毫秒（错过了一次 60Hz 刷新）。
// 切换放在下一次切镜的那一帧（一镜到底时最多等 3 秒）；只切一次、不再切回（不来回跳）。凉的、够快的手机永远不会触发。?pace=60 关掉
const ADAPT = { on: qs.get('pace') !== '60', half: qs.get('pace') === '30', iv: [], pend: 0, t0: 0, shot: '', log: [], lastDraw: 0 };
const BURN = PERF ? +(qs.get('burn') || 0) : 0;   // 仅测试：每帧空转若干毫秒，模拟慢设备
function adapt(now, shotName) {
  if (BURN) { const e = performance.now() + BURN; while (performance.now() < e); }
  if (!ADAPT.on || ADAPT.half || clock.mode === 'idle') { ADAPT.prev = now; ADAPT.iv.length = 0; ADAPT.t0 = 0; return; }
  if (!ADAPT.t0) ADAPT.t0 = now;
  if (ADAPT.prev) ADAPT.iv.push(now - ADAPT.prev); ADAPT.prev = now;
  if (ADAPT.iv.length > 240) ADAPT.iv.splice(0, ADAPT.iv.length - 240);
  const cut = shotName !== ADAPT.shot; ADAPT.shot = shotName;
  if (ADAPT.pend && (cut || now - ADAPT.pend > 3000)) { ADAPT.pend = 0; ADAPT.half = true; ADAPT.log.push(`${tNow().toFixed(1)}s→30帧${cut ? '（切镜）' : ''}`); return; }
  if (ADAPT.pend || now - ADAPT.t0 < 3000) return;
  let n = 0, acc = 0; while (n < ADAPT.iv.length && acc < 2000) acc += ADAPT.iv[ADAPT.iv.length - 1 - n++];   // 最近两秒
  if (acc < 1900) return;
  let slow = 0; for (let i = ADAPT.iv.length - n; i < ADAPT.iv.length; i++) if (ADAPT.iv[i] > 25) slow++;
  if (slow > n * .1) ADAPT.pend = now;
}
// ?perf=1：正常观看时，每秒的帧率、最慢一帧、当前分辨率档位，每 5 秒发回开发电脑一次（局域网 5199 端口；发不出去就算了）
const PLOG = { sec: -1, n: 0, worst: 0, last: 0, rows: [], sent: 0 };
function perfLog(now, t) {
  if (!PERF || clock.mode === 'idle') { PLOG.last = now; return; }
  const dt = PLOG.last ? now - PLOG.last : 0; PLOG.last = now;
  const sec = Math.floor(t);
  if (sec !== PLOG.sec) {
    if (PLOG.n) PLOG.rows.push([PLOG.sec, PLOG.n, Math.round(PLOG.worst), +renderer.getPixelRatio().toFixed(2)]);
    PLOG.sec = sec; PLOG.n = 0; PLOG.worst = 0;
  }
  PLOG.n++; PLOG.worst = Math.max(PLOG.worst, dt);
  if (PLOG.rows.length >= 5 || (PLOG.rows.length && t > C.end + 3)) {
    const body = JSON.stringify({ kind: 'play', ua: navigator.userAgent.slice(0, 40), rows: PLOG.rows, adapt: ADAPT.log });
    PLOG.rows = []; fetch(`http://${location.hostname}:5199/`, { method: 'POST', body, keepalive: true }).catch(() => {});
  }
}
const pm = PERF ? k => { const n = performance.now(); perf.seg[k] = (perf.seg[k] || 0) + n - perf.m; perf.m = n; } : () => {};   // 分段计时：每帧各部分花了多少毫秒
function frame(ts) {
  if (!ready || END.paused) { requestAnimationFrame(frame); return; }
  // 均匀 30 帧：隔一次刷新画一帧。用浏览器给的刷新时间戳判断（回调本身会晚几毫秒，用它判断会误跳一帧，变成 50 毫秒的一顿）
  if (ADAPT.half && ts) { if (ts - ADAPT.lastDraw < 30) { requestAnimationFrame(frame); return; } ADAPT.lastDraw = ts; }   // 均匀 30 帧：隔一次刷新画一帧
  const f0 = performance.now(); if (PERF) { perf.worst = Math.max(perf.worst, f0 - perf.last); perf.last = f0; renderer.info.autoReset = false; renderer.info.reset(); hud.style.whiteSpace = 'pre-line'; perf.m = f0; }
  let t = tNow() - END.held; if (JOURNEY) t = holdStep(t);   // END.held：信纸拉出来时停掉的那段时间
  roomAt(t); windowFrame?.update(wclock(t)); showRoom(t < 4 || t > SH.S20.t0 - .5, t < -.5); pm('窗屋');
  const st = stateAt(t); pm('状态'); applyState(st, t); pm('应用');
  updateRings(t); updateArmillary(t); pm('环'); deerAt(t); pm('鹿');
  // 雪
  const fall = look(fallCum, t), up = look(upCum, t), wt = wclock(t);
  for (const m of [snowFar, snowNear]) { m.uniforms.uFall.value = fall; m.uniforms.uUp.value = up; m.uniforms.uDrift.value = wt; m.uniforms.uWarm.value = kf(t, [[STRIKE, 0], [STRIKE + 1.5, 1], [C.end, .8]]); }
  snowNear.uniforms.uA.value = kf(t, [[T(26), 0], [T(28), 1], [STRIKE + 4, 1], [STRIKE + 6, 0]]);
  // 轨道雪
  orbMat.uniforms.uT.value = Math.max(0, t - STRIKE); orbMat.uniforms.uA.value = ss(STRIKE + 1, STRIKE + 4, t) * (1 - ss(C.collapse + 1, C.collapse + 4, t));
  orbMat.uniforms.uK.value = 1 - .85 * ss(C.collapse, C.collapse + 4, t);
  RINGS.forEach((R, i) => { R.pivot.updateMatrixWorld(true); orbMat.uniforms['uM' + i].value.copy(R.pivot.matrixWorld); });
  // 霜壳：特写那一镜里，每次"咚"都崩开一层
  const dubs = C.beats.filter(b => b.kind === 'dub' && b.t <= t && b.t >= SH.S07.t0 - .5);
  frostMat.uniforms.uAge.value = dubs.length ? t - dubs[dubs.length - 1].t : -1; frostMat.uniforms.uA.value = t > SH.S07.t0 - .5 && t < SH.S08.t0 ? 1 : 0;
  // 小鹿与枝灯
  nodLight.intensity = 40 * ss(.55, .75, deerWalkP) * (1 - ss(WALK1 + .3, WALK1 + 3, t));   // 小鹿走到离那盏枝灯近处时亮起
  // 一小团火
  const sp = smallPos(t, tmp2); small.position.copy(sp);
  const sv = ss(LEAVE - .4, LEAVE + .2, t) * (1 - ss(ARRIVE - .1, ARRIVE + .3, t)) + ss(GO2 - .3, GO2 + .3, t) * (1 - ss(HOME + .2, HOME + .8, t));   // 进钟楼时隐去，出来时再现
  { const k = t > GO2 - .5 ? Math.min(4, Math.max(1, sp.distanceTo(camera.position) / 18)) : 1; smallGlow.scale.setScalar(.9 * k); smallCore.scale.setScalar(.22 * k); }   // 回家那段镜头在高处：离得远时光团放大一点，免得只剩一个点
  smallGlow.visible = smallCore.visible = sv > .01; smallGlow.material.opacity = sv; smallCore.material.opacity = sv; smallLight.intensity = 14 * sv;
  pm('雪火');
  // 镜头
  const dbg = !!window.__god?.cam, sh = dbg ? { name: "调试机位", ...window.__god.cam } : shotAt(t);
  // 朝向比机位晚 0.22 秒（同一镜之内）：真的摄影是两个人/两只手在控制，不会同时起停
  if (!dbg) {   // 视线慢半拍 0.22 秒；切镜后的前半秒里，这个"慢半拍"从零慢慢加上去（原来是切镜后视线先定住 0.22 秒、再突然开始跟，会顿一下）
    const gk = x => x.grp || x.name, gs = gk(sh);   // 同一个 grp 的几镜是一个连续的运动（例如推门进去），视线不重新起步
    let tb = -1e9; if (gk(shotAt(t - .5)) !== gs) { let lo = t - .5, hi = t; for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (gk(shotAt(m)) === gs) hi = m; else lo = m; } tb = hi; }
    sh.look = shotAt(Math.max(tb, t - .22 * ss(tb, tb + .5, t))).look; }
  const k = camera.aspect < 1.2 ? Math.pow(1.2 / camera.aspect, .35) : 1;
  // 三次心跳：镜头被"推"一下（离目标 1% / 1.5% / 2.2% 的距离），0.8 秒弹回
  if (!dbg) for (const [i, b] of C.big.entries()) { const tau = t - b.sound; if (tau > 0 && tau < 2) { const f = (1 - Math.exp(-tau / .05)) * Math.exp(-tau / .35) * [.01, .015, .022][i] * 1.5; sh.pos = sh.pos.clone().lerp(sh.look, f); } }
  camera.position.copy(sh.pos); camera.lookAt(sh.look); camera.fov = 2 * Math.atan(Math.tan(sh.fov * Math.PI / 360) * k) * 180 / Math.PI;
  if (window.__deerCam) { const r = deer3.root, q = window.__deerCam, a = r.rotation.y + q.az; camera.position.set(r.position.x + Math.cos(a) * q.d, q.y, r.position.z - Math.sin(a) * q.d); camera.lookAt(r.position.x, .6, r.position.z); camera.fov = 30; sh.center = null; }   // 仅调试：近看小鹿
  // 移轴：镜头保持水平，把 center 那一点移到画面中心的高度（竖线不会汇聚）
  if (sh.center && (sh.shiftK ?? 1) > 1e-3) { const rel = sh.center.clone().sub(camera.position), up = V(0, 1, 0).applyQuaternion(camera.quaternion), fw = camera.getWorldDirection(V(0, 0, 0));
    const sy = rel.dot(up) / (Math.max(.1, rel.dot(fw)) * Math.tan(camera.fov * Math.PI / 360)) * (sh.shiftK ?? 1);
    camera.setViewOffset(innerWidth, innerHeight, 0, -sy * innerHeight / 2, innerWidth, innerHeight); } else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  pm('镜头'); updateFlames(t); pm('火光');                                   // 放在镜头之后：光晕要按这一帧的镜头远近缩放
  if (!dbg) {
    // 呼吸：几层慢的起伏（0.1° 上下），静止那一段渐渐收成 0；重击后 2 帧来一下震动，0.8 秒衰减
    const wt = wclock(t), br = .0018 * (1 - ss(STILL0 - .2, STILL0 + 1.2, t) * (1 - ss(STRIKE + .6, STRIKE + 2.5, t)));
    const tr = t > STRIKE + .06 ? Math.pow(Math.max(0, 1 - (t - STRIKE - .06) / .8), 2) * .007 : 0;
    camera.rotateY(br * (Math.sin(wt * 1.13) * .6 + Math.sin(wt * 2.31 + 1) * .3 + Math.sin(wt * .47 + 2) * .4) + tr * Math.sin(t * 61));
    camera.rotateX(br * (Math.sin(wt * .91 + .5) * .6 + Math.sin(wt * 1.87 + 2.2) * .3) + tr * Math.sin(t * 47 + 1));
    camera.rotateZ(br * .4 * Math.sin(wt * .63 + 4));
  }
  world.update(wclock(t), camera); festive?.update(t); pm('世界');
  // 结尾
  // 不黑屏：窗扇合上、停一会儿，这一帧（合上的窗）直接成为谢幕里纸剧场台上的布景
  if (JOURNEY) journeyEnd(t);
  else {
    const endNote = ss(CLOSE1 + .8, CLOSE1 + 1.6, t);
    fade.style.background = 'transparent'; fade.style.alignItems = 'flex-end';
    fade.style.opacity = endNote; fade.textContent = endNote > .01 ? '（此处接现有谢幕：合上的窗这一帧成为纸剧场台上的布景）' : '';
  }
  adapt(f0, sh.grp || sh.name);
  perfLog(f0, t);
  const sec = Object.entries(C.sections).filter(([, v]) => v <= t).pop();
  if (f0 - (hud.__t || 0) > 250) { hud.__t = f0; hud.textContent = `${t < 0 ? '序幕' : (sec ? sec[0] : '')} · ${t.toFixed(1)} 秒 · ${sh.name}` + perf.txt; }   // 叠在画布上的文字每帧改会让手机每帧重排版、重新合成：一秒只改 4 次
  if (TEST.pool) poolLights(); else for (const l of PL) l.visible = true;
  zeroCull(true);
  for (const list of TEST.off.values()) for (const o of list) o.visible = false;
  pm('其他'); const pr0 = PERF ? performance.now() : 0; composer.render(); zeroCull(false); pm('提交渲染');
  if (PERF && perf.gpuReq) { perf.gpuReq = false; const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, perf.px); perf.gpu = Math.round(performance.now() - pr0); perf.m = performance.now(); }   // 每秒抽一帧等显卡画完：这一帧显卡真正要多久
  if (END.snapReq) takeSnap();   // 必须紧跟在画完之后：这时画布里还是这一帧
  if (PERF) { perf.n++; perf.cpu += performance.now() - f0; const el = f0 - perf.t0;
    if (el > 1000) { perf.txt = `
${(perf.n * 1000 / el).toFixed(0)} fps · 脚本 ${(perf.cpu / perf.n).toFixed(1)} ms · 最慢一帧 ${perf.worst.toFixed(0)} ms · ${renderer.info.render.calls} 次绘制 · ${(renderer.info.render.triangles / 1e6).toFixed(2)}M 三角 · ${renderer.domElement.width}×${renderer.domElement.height}${ADAPT.log.length ? ' · ' + ADAPT.log.join(' ') : ''}
` + Object.entries(perf.seg).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / perf.n).toFixed(1)}`).join(' · ');
      // 同样的数据每秒一行，攒 10 行发回开发电脑：镜头、帧率、脚本、显卡画完一帧、各段脚本
      perf.rows.push([+t.toFixed(1), sh.name, Math.round(perf.n * 1000 / el), +(perf.cpu / perf.n).toFixed(1), perf.gpu, clock.mode + '/' + (ctx ? ctx.state : '-'), renderer.info.render.calls, Object.fromEntries(Object.entries(perf.seg).filter(([, v]) => v / perf.n >= .2).map(([k, v]) => [k, +(v / perf.n).toFixed(1)])), ADAPT.half ? 30 : 60]);
      if (perf.rows.length >= 10) fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify({ kind: 'treeframe', rows: perf.rows.splice(0) }), keepalive: true }).catch(() => {});
      perf.gpuReq = true; perf.seg = {}; perf.n = 0; perf.cpu = 0; perf.worst = 0; perf.t0 = f0; } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__god = { villageHouses, world, camera, C, tNow, V, deer3, room, renderer, scene, composer, bloom, xmas, LAKE_RECT, allLights(v) { force_all_lights = v; }, PL, seek(t) { clock.mode = 'wall'; clock.wall0 = performance.now() / 1000; clock.from = t; start.remove?.(); },
  async seekAudio(t) { unlockAudioSession(); await ctx.resume(); await initAudio(); try { src?.stop(); } catch (e) {} if (HOLD.state !== 'go') { HOLD.state = 'go'; HOLD.goAt = performance.now() / 1000 - 30; HOLD.liftGo = HOLD.lift; } scheduleFrom(t); clock.mode = 'audio'; start.remove?.(); },   // 仅调试：带着声音跳到第 t 秒（核对结尾的声音）
  freeze(t) { clock.mode = 'idle'; clock.from = t; start.remove?.(); },
  pause(v) { holdScene(v); } };   // 调试：暂停/恢复窗前这一幕的绘制（对比性能用）

/* ================= ?perf=1&bench=1：自动测速（只在测试地址里） =================
   在几个关键时刻定格，每种设置连画若干帧、每帧都等显卡画完（读回一个像素），得到真实的"每帧毫秒数"（不受 60 帧上限遮挡）。
   结果显示在屏幕上，同时发回开发电脑（局域网 5199 端口）。这不是游玩测试，只量速度。 */
// ?perf=1&bench=3：只量最慢的那几镜（五团火出发、汇入、生长、神变小、回望开头、第 5 团火），每一项单独关掉或降一档，看各省多少（2026-12-10）
const BENCH3 = qs.get('bench') === '3';
if (PERF && (qs.get('bench') === '1' || BENCH3)) (async () => {
  await warmed; const g = window.__god, gl = renderer.getContext(), px = new Uint8Array(4);
  const lake = scene.children.find(c => c.type === 'Reflector');
  let fm = null; scene.traverse(o => { if (o.userData?.depthPre) fm = o; }); const pre = fm.userData.depthPre;
  const pts = []; scene.traverse(o => { if (o.isPoints) pts.push(o); });
  const raf = () => new Promise(r => requestAnimationFrame(r));
  const box = document.createElement('pre'); box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:60vh;overflow:auto;margin:0;padding:8px;font:11px/1.35 monospace;background:#000d;color:#9f9;z-index:60;white-space:pre-wrap';
  document.body.appendChild(box); const log = s => { box.textContent += s + '\n'; box.scrollTop = 1e9; };
  function once() {
    if (TEST.pool) poolLights(); else for (const l of PL) l.visible = true;
    for (const list of TEST.off.values()) for (const o of list) o.visible = false;
    zeroCull(true); composer.render(); zeroCull(false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }
  function ms() { once(); once(); const r = []; for (let b = 0; b < 3; b++) { const a = performance.now(); for (let i = 0; i < 8; i++) once(); r.push((performance.now() - a) / 8); } r.sort((x, y) => x - y); return +r[1].toFixed(1); }
  const pr0 = renderer.getPixelRatio();
  const dbs = renderer.getDrawingBufferSize(new THREE.Vector2()), lrt = lake.getRenderTarget(), lw = lrt.width, lh = lrt.height;
  const samp = n => { for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = n; rt.dispose(); } }, s0 = composer.renderTarget1.samples;
  const CFG = BENCH3 ? [
    ['现在', () => {}, () => {}],
    ['无泛光', () => bloom.enabled = false, () => bloom.enabled = true],
    ['泛光半', () => bloom.setSize(dbs.x / 2, dbs.y / 2), () => bloom.setSize(dbs.x, dbs.y)],
    ['无抗锯齿', () => samp(0), () => samp(s0)],
    ['抗锯齿2', () => samp(2), () => samp(s0)],
    ['无倒影', () => lake.visible = false, () => lake.visible = true],
    ['倒影半', () => lrt.setSize(lw >> 1, lh >> 1), () => lrt.setSize(lw, lh)],
    ['无粒子', () => pts.forEach(o => { o.userData.bv = o.visible; o.visible = false; }), () => pts.forEach(o => o.visible = o.userData.bv)],
    ['无树枝', () => { fm.visible = false; pre.visible = false; }, () => { fm.visible = true; pre.visible = OPT; }],
    ['分辨率1.25', () => { renderer.setPixelRatio(1.25); resize(); }, () => { renderer.setPixelRatio(pr0); resize(); }],
  ] : [
    ['现在', () => {}, () => {}],
    ['优化前', () => { TEST.pool = false; ZC_ON = false; pre.visible = false; fm.material.depthWrite = true; LAKE_RECT.on = false; }, () => { TEST.pool = true; ZC_ON = true; pre.visible = true; fm.material.depthWrite = false; LAKE_RECT.on = true; }],
    ['倒影旧', () => LAKE_RECT.on = false, () => LAKE_RECT.on = true],
    ['重建缓冲', () => { for (const rt of [composer.renderTarget1, composer.renderTarget2]) rt.dispose(); bloom.renderTargetBright?.dispose(); }, () => {}],
    ['无倒影', () => lake.visible = false, () => lake.visible = true],
    ['无泛光', () => bloom.enabled = false, () => bloom.enabled = true],
    ['无树枝', () => { fm.visible = false; pre.visible = false; }, () => { fm.visible = true; pre.visible = OPT; }],
  ];
  // 先测后半段、最后回头再测一次开头（对照）：分清是"那段画面本身慢"，还是"手机测久了发热变慢"
  const TS = BENCH3 ? [2, 13, 18.5, 26.5, 54, 120.5, 123, 143.5, 2.01] : [2, 104, 88.8, 76.5, 125, -8, 38.9, 60, 2.01], res = { ua: navigator.userAgent, dpr: devicePixelRatio, canvas: renderer.domElement.width + 'x' + renderer.domElement.height, opt: OPT, rows: {} };
  log('自动测速：每格是"画一帧要多少毫秒"（16.7 以下 = 能 60 帧），最后一格是实际帧率\n' + res.canvas + ' · ' + CFG.map(c => c[0]).join(' / ') + ' / 实际帧率');
  for (const t of TS) {
    g.freeze(t); for (let k = 0; k < 8; k++) await raf();
    ms(); ms();   // 先空跑：刚定格的头几帧会偏慢
    const row = {}; for (const [k, on, off] of CFG) { on(); await raf(); await raf(); row[k] = ms(); off(); await raf(); }
    { await raf(); const a = performance.now(); let n = 0; while (performance.now() - a < 1500) { await raf(); n++; } row['实际帧率'] = Math.round(n * 1000 / (performance.now() - a)); }   // 正常地一帧帧播（不读回），看能不能跑满
    res.rows[t] = row; log(`${t}s: ` + Object.values(row).join(' / '));
  }
  log('测完了，结果已发回电脑。');
  try { await fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify(res) }); } catch (e) { log('发送失败：' + e.message); }
})();

/* ================= 整条旅程：序幕停在提灯升起之前，等玩家一推 ================= */
function holdStep(t) {
  const now = performance.now() / 1000;
  if (HOLD.state === 'pre' && t >= LAMP0) { HOLD.state = 'wait'; clock.mode = 'idle'; clock.from = LAMP0; HOLD.since = now; HOLD.w0 = HOLD.w; armGesture(); }
  if (HOLD.state === 'wait') {
    const k = now - HOLD.since; HOLD.w = HOLD.w0 + k; t = LAMP0;
    // 提示：灯自己想往上走——每 3.4 秒轻轻浮起一下又落回去（停稳 1.6 秒以后才开始）；等久了，灯上方再浮出一道很淡的向上的细线
    const ph = (k - 1.6) % 3.4; HOLD.lift = k > 1.6 ? .07 * Math.sin(Math.PI * Math.min(1, ph / 1.5)) ** 2 : 0;
    hintAt(k);
  } else if (HOLD.state === 'go') {
    HOLD.lift = HOLD.liftGo * Math.exp(-(now - HOLD.goAt) / .25);
    if (t < LAMP0) t = LAMP0;                       // 音轨排好时会往回差零点几秒：别让画面倒退
  }
  return t;
}
function hintAt(k) {
  if (k < 2.2) return;                                   // 灯第一次自己浮起的时候，箭头一起出来
  if (!HOLD.hintEl) {
    const el = HOLD.hintEl = document.createElement('div');
    el.innerHTML = '<svg width="34" height="58" viewBox="0 0 34 58"><path d="M17 55V6M5 18L17 6l12 12" fill="none" stroke="#ffe7b0" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    el.style.cssText = 'position:fixed;left:0;top:0;z-index:20;pointer-events:none;opacity:0;transition:opacity 1.2s ease;filter:drop-shadow(0 0 3px rgba(255,225,160,.95)) drop-shadow(0 0 12px rgba(255,180,90,.75))';
    document.body.appendChild(el); requestAnimationFrame(() => { el.style.opacity = '1'; });
  }
  // 箭头跟着灯一起"想往上走"：灯浮起时箭头往上滑、变亮，灯落回时箭头也回落、变淡
  const ph = (k - 1.6) % 3.4, up = Math.sin(Math.PI * Math.min(1, ph / 1.5)) ** 2;
  const v = lantern.getWorldPosition(V(0, 0, 0)).project(camera);
  HOLD.hintEl.firstChild.style.opacity = (.55 + .45 * up).toFixed(3);
  HOLD.hintEl.style.transform = `translate(${((v.x + 1) / 2 * innerWidth - 17).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight - 128 - 16 * up).toFixed(1)}px)`;
}
function armGesture() {
  let y0 = null;
  const skip = e => e.target?.closest?.('.nv-btn,.nv-veil');
  const off = () => { removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up);
    const el = HOLD.hintEl; if (el) { el.style.transition = 'opacity .6s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 700); HOLD.hintEl = null; } };
  const go = () => {
    if (HOLD.state !== 'wait') return; off();
    HOLD.state = 'go'; HOLD.goAt = performance.now() / 1000; HOLD.liftGo = HOLD.lift;
    unlockAudioSession();
    // 声音 1.5 秒还没起来（手机上声音没解锁、音轨还没解码完……）：画面先按钟表走，不让灯一直停在那里推不动；
    //   声音后来起来了，就从画面此刻的位置接上（加上排程的提前量，换到音轨时钟那一下画面不往回跳），之后照常跟着音轨走
    const wallGo = () => { if (clock.mode !== 'idle') return; clock.mode = 'wall'; clock.wall0 = performance.now() / 1000; clock.from = LAMP0; };
    const late = setTimeout(wallGo, 1500);
    (async () => {
      try { await ctx.resume(); await initAudio(); clearTimeout(late);
        if (clock.mode === 'wall') { scheduleFrom(Math.max(LAMP0, tNow() + .15 + (ctx.outputLatency || 0))); clock.mode = 'audio'; } else { scheduleFrom(LAMP0); clock.mode = 'audio'; } }
      catch (e) { console.warn('音轨失败，改用钟表', e); clearTimeout(late); wallGo(); }
    })();
  };
  const down = e => { if (!skip(e)) y0 = e.clientY; };
  const move = e => { if (y0 !== null && e.clientY - y0 < -24 && ctx && ctx.state === 'running') go(); };   // 往上推：声音已解锁时推到一半就走
  const up = () => { if (y0 !== null) go(); y0 = null; };                                                   // 点一下也行（iOS 只在抬手时允许出声）
  addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);
}

/* ================= 整条旅程的结尾：窗扇合上 → 写 Merry Christmas → 谢幕 ================= */
const END = { greet: 0, flown: 0, curtain: false, snapReq: false, paused: false, held: 0, heldAt: 0 };
// 信纸拉出来时窗前这一幕停在这一帧；收回去以后从停下的那一帧接着走。原来时钟在停的时候照样走，
// 一恢复雪、火苗、镜头的轻晃都一下跳到"现在"，画面突然偏一下（业主 2026-12-07）
function holdScene(v) { v = !!v; if (v === END.paused) return; if (v) END.heldAt = tNow(); else END.held += tNow() - END.heldAt; END.paused = v; }
// 写 Merry Christmas 的声音：粉笔在黑板上写，跟着两支笔（录音，art/greetsound.js）
const GREET_SND = { chalk: .7 };   // .5 → .7：结尾加了曲子以后粉笔声要再清楚一点（写字时曲子也让开）   // 约 -29 dBFS（0.4 秒 RMS），八音盒约 -22.7
function journeyEnd(t) {
  if (CURTAIN) return;
  if (!END.greet && t > CLOSE1 + .7) {
    END.greet = performance.now();
    prepCurtain();   // 窗刚合上：趁写 Merry Christmas 的这几秒，把谢幕搭好、着色器在后台编好
    const v = winStarPos.clone().project(camera), from = [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];   // 两粒光从窗上的星落下来
    const g = V(0, WBOT + DOOR_H * .55, WZ + .2).project(camera), gy = (1 - g.y) / 2 * innerHeight;   // 写在玻璃上：原来系蝴蝶结的那个高度
    Promise.all([import('../../art/greeting.js'), loadExtras('greet', {})]).then(([m, ex]) => { const snd = ctx && ctx.state === 'running' ? createGreetSound(ctx, GREET_SND) : null; const el = m.showGreeting(document.body, { from, speed: 1.25 /* 比原版快两成多，仍是连笔手写的速度 */, more: ex?.more, onInk: (k, on) => { snd?.ink(k, on); }, onDone: () => { snd?.done(); END.bells?.stop(); setTimeout(() => floatGreeting(el), 700); } }); el.style.bottom = 'auto'; el.style.top = `${gy}px`; el.style.transform = 'translate(-50%,-50%)'; });  
  }
  if (END.greet && !END.curtain && ((END.flown && performance.now() - END.flown > 500) || performance.now() - END.greet > 25000 /* 保底：飞字没跑起来也照样谢幕 */)) { END.curtain = true; END.snapReq = true; }   // 字从眼前飞过、消失半秒后谢幕
}
// 业主：Merry Christmas 写完、发光之后，整行字朝屏幕前的观众飞过来——字母和字距一起越来越大（离眼睛越来越近，越近越快），
//   朝画面中间去，最后从眼前掠过、散成一片光消失。屏幕上只剩合上的窗，谢幕就从这扇窗开始（布景里不画字，前后一模一样）；
//   谢幕结束、回到窗前：字在玻璃上原来的位置，一开幕就在
function floatGreeting(el) {
  const r = el.getBoundingClientRect(); if (!r.width) return;
  // 做法：svg 铺满屏幕，用 viewBox 往字里"推镜头"——始终是矢量，放到 C 占满整个屏幕也是清楚的线条（不是把一张小图拉糊）
  // 业主：写完到飞过来之间字突然往下跳了一下——原来按外框（getBoundingClientRect）推字在哪，手机上外框和字的实际位置对不上；
  //   改用 svg 自己的屏幕变换（字形单位 → 屏幕像素，已含 viewBox 的缩放和居中），铺满屏幕后字一像素不动
  const M = el.getScreenCTM(), sp = M ? M.a : r.width / +el.getAttribute('viewBox').split(/[ ,]+/)[2];   // 每个字形单位多少像素
  const W0 = innerWidth / sp, H0 = innerHeight / sp, x0 = M ? -M.e / sp : 0, y0 = M ? -M.f / M.d : 0;      // 铺满屏幕时，字还在原来的位置
  const C = [72.45, 28], CH = 27;                                                                // Christmas 的 C：中心（斜体以后）和高度（字形单位）
  const K = (H0 / CH) * 1.08, KEND = K * 1.5;                                                    // C 正好占满屏幕的放大倍数；之后再贴近一点、散开
  el.__saved = { css: el.style.cssText, vb: el.getAttribute('viewBox') };
  //   另外 iPhone 上 100vh 比看得见的屏幕高（底下工具栏露着的时候），盒子按 100vh、算数按 innerHeight，字会往下偏半个差值：盒子直接用看得见的大小
  el.style.cssText = `position:fixed;left:0;top:0;right:auto;bottom:auto;width:${innerWidth}px;height:${innerHeight}px;max-width:none;transform:none;margin:0;z-index:5;pointer-events:none;overflow:visible;filter:drop-shadow(0 0 4px rgba(236,210,142,.7))`;
  el.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const c0 = [x0 + W0 / 2, y0 + H0 / 2], T = 3.6, t0 = performance.now();
  const step = () => {
    const u = Math.min(1, (performance.now() - t0) / 1000 / T), e = u * u * (3 - 2 * u);
    const k = 1 / (1 - (1 - 1 / KEND) * e);                                                      // 透视：剩下的距离均匀缩短，看起来越近越快
    const m = Math.min(1, Math.log(k) / Math.log(K));                                            // 朝 C 对准：放到 C 占满屏幕时正好对在中间
    const cx = c0[0] + (C[0] - c0[0]) * m, cy = c0[1] + (C[1] - c0[1]) * m, w = W0 / k, h = H0 / k;
    el.setAttribute('viewBox', `${(cx - w / 2).toFixed(3)} ${(cy - h / 2).toFixed(3)} ${w.toFixed(3)} ${h.toFixed(3)}`);
    el.style.opacity = (1 - ss(.78, 1, u)).toFixed(3);                                           // C 占满屏幕之后从眼前散开
    if (u < 1) requestAnimationFrame(step); else { el.id = 'greeting-flown'; END.flown = performance.now(); }
  };
  step();   // 盒子刚铺满屏幕的这一帧就把 viewBox 换好：等到下一帧再换，中间会有一帧用旧的 viewBox 画在整屏上，字闪一下特别大
}
// 整段旅程的最后一屏：淡淡浮出 End
// 业主（2026-12-08）：原来和 Merry Christmas 在同一高度、字也小，看不清——改到 Merry Christmas 上面一点，字大一些。
// 位置按玻璃上那行字真正画出来的顶边算（正常版、有附加层时都一样）
function showEnd(fallback = '7vh', fade = 2.6) {
  if (document.getElementById('the-end')) return;
  let bottom = fallback;
  const g = document.getElementById('greeting');
  if (g) { const tops = [...g.querySelectorAll('path')].map(p => p.getBoundingClientRect()).filter(r => r.height > 0).map(r => r.top); if (tops.length) bottom = Math.max(8, innerHeight - Math.min(...tops) + 12) + 'px'; }
  const el = document.createElement('div'); el.id = 'the-end'; el.textContent = 'End';
  el.style.cssText = `position:fixed;left:0;right:0;bottom:${bottom};z-index:6;text-align:center;pointer-events:none;opacity:0;transition:opacity ${fade}s ease;color:#ecd28e;text-shadow:0 0 8px rgba(236,200,120,.5);font:italic 22px Georgia,"Times New Roman",serif;letter-spacing:.3em`;
  document.body.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '.9'; }));
}
// 谢幕结束、回到窗前：字立刻回到玻璃上原来的位置
function greetingPark() {   /* 飞走的字悄悄放回玻璃上原来的位置（看不见），谢幕好把它画进重新开幕的布景 */
  const el = document.getElementById('greeting-flown'); if (!el || !el.__saved) return null;
  // 业主：节目单完了以后窗上的 Merry Christmas 一开始跑到页面最顶上——飞走时 id 换成了 greeting-flown，样式表里 #greeting 的定位
  //   （fixed、居中、宽度）就不管它了，谢幕量到的位置是页面最上面，重新开幕的布景就把字画在了顶上。放回时 id 一起换回来
  el.id = 'greeting';
  el.style.cssText = el.__saved.css; el.setAttribute('viewBox', el.__saved.vb); el.removeAttribute('preserveAspectRatio'); el.style.transition = 'none'; el.style.opacity = '0';
  return el;
}
function greetingBack() {   /* 业主：幕一拉开字就在，不淡入 */
  const el = document.getElementById('greeting-flown') || document.getElementById('greeting'); if (!el) return;
  el.id = 'greeting'; el.style.transition = 'none'; el.style.opacity = '1';
}
// 谢幕的第一帧要和屏幕上一模一样：把合上的窗这一帧拷成一张 2D 画布（谢幕把它挂成纸剧场台上的布景），
// 谢幕期间大树停画（不和谢幕抢显卡），谢幕交还画面以后接着画（窗外的雪又动起来）
function prepCurtain() {
  if (END.prep) return;
  let go; const goP = new Promise(r => { go = r; });
  const c0 = performance.now();
  let lateRef = null;   // 准备出错时：还没到开演就退回原来的做法；已经开演了就直接回到窗前，不会卡在合上的窗上
  END.prep = { go: l => { lateRef = l; go(l); } };
  import('../../curtain/curtain.js').then(m => m.startCurtain({ drop: true, ctx, go: goP,
    onBuilt: (ms, frameMs) => { if (PERF) fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify({ kind: 'curtain', prep: true, sincePrep: Math.round(performance.now() - c0), buildMs: ms, frameMs }), keepalive: true }).catch(() => {}); } }))
    .catch(e => { console.warn('谢幕', e); if (lateRef) lateRef.onEnd(); else END.prep = null; });
}
function takeSnap() {
  END.snapReq = false;
  document.getElementById('finale')?.removeAttribute('id');   // 窗前那一版的终章画布（如果加载过）不再用
  const c = document.createElement('canvas'); c.id = 'finale'; c.width = renderer.domElement.width; c.height = renderer.domElement.height;
  const t0 = performance.now(), g2 = c.getContext('2d');
  g2.drawImage(renderer.domElement, 0, 0);
  // iOS 上从 WebGL 画布拷贝有时拿到的是空的（谢幕前布景成了一块黑）：抽几个点看一下，空的就直接从显卡读这一帧的像素
  const lit = () => { let n = 0; for (let i = 1; i < 5; i++) for (let j = 1; j < 5; j++) { const d = g2.getImageData(c.width * i / 5 | 0, c.height * j / 5 | 0, 1, 1).data; if (d[3] > 0 && d[0] + d[1] + d[2] > 6) n++; } return n; };
  const diag = { kind: 'snap', w: c.width, h: c.height, copy: lit(), via: 'drawImage' };
  if (diag.copy === 0 || (import.meta.env.DEV && qs.get('snap') === 'rp')) {   // ?snap=rp：只用于在电脑上核对读像素这条路
    try {
      const gl = renderer.getContext(), W = c.width, H = c.height, px = new Uint8Array(W * H * 4);
      renderer.setRenderTarget(null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const im = g2.createImageData(W, H), row = W * 4;
      for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row);   // WebGL 的行是倒着的
      for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
      g2.putImageData(im, 0, 0); diag.via = 'readPixels'; diag.copy = lit();
    } catch (e) { diag.err = String(e).slice(0, 120); }
  }
  diag.ms = Math.round(performance.now() - t0); window.__snapDiag = diag;
  if (PERF) fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify(diag), keepalive: true }).catch(() => {});
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;z-index:3;pointer-events:none';
  document.body.appendChild(c); holdScene(true);   // 谢幕期间窗前这一幕的时间也停住：回来时接着这一帧往下走（原来时间一直在走，回来第一帧雪和镜头一下跳过整段谢幕的时间，画面抽一下）
  import('../../progress.js').then(m => { m.markCleared(); m.save('epi', 9); });   // 看到谢幕就算通关一遍：菜单里可以直接选任意一场；菜单高亮跟到「谢幕」
  if (wg) wg.gain.setTargetAtTime(0, ctx.currentTime, .8);
  const back = () => {
    holdScene(false); greetingBack();
    loadExtras('final', { host: document.body, THREE, pause: holdScene /* 信纸拉出来时窗前这一幕停在这一帧 */ })   /* 附加层可以在最后加一行署名 */
      .then(x => x && x.endAfter ? x.endAfter.then(() => showEnd(x.endBottom)) : new Promise(r => setTimeout(r, 600)).then(() => showEnd(x && x.endBottom, 1.6)));   // 业主：朋友不知道这里已经是最后，等了半天——注明 End（附加层有信时，等信看完收回去再出来）。业主（2026-12-08）：正常版 End 出来太晚 → 回到窗前 0.6 秒就出（原来 3.5 秒，又说再早一点点：1.2 → 0.6）、1.6 秒淡入（原来 2.6）；有信时照旧
    requestAnimationFrame(() => requestAnimationFrame(() => c.remove()));
    if (wg) wg.gain.setTargetAtTime(.03, ctx.currentTime, 2.5);   // 窗外的风又轻轻回来
  };
  const late = { greetLate: greetingPark(), onReopen: greetingBack, onEnd: back };
  if (END.prep) { END.prep.go(late); END.prep = null; return; }
  const c0 = performance.now();
  import('../../curtain/curtain.js').then(m => m.startCurtain({ drop: true, ctx, ...late, onBuilt: (ms, frameMs) => { if (PERF) fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify({ kind: 'curtain', untilBuilt: Math.round(performance.now() - c0), buildMs: ms, frameMs }), keepalive: true }).catch(() => {}); } })).catch(e => { console.warn('谢幕', e); back(); });
}
// 只看谢幕：窗已经合上（窗外的雪照常下），黑幕退开以后浮出「轻触，谢幕」；这一下同时解锁声音
function curtainOnly() {
  clock.mode = 'wall'; clock.wall0 = performance.now() / 1000; clock.from = CLOSE1 + 1;
  requestAnimationFrame(() => requestAnimationFrame(() => { cover.style.transition = 'opacity 2.4s ease'; cover.style.opacity = '0'; setTimeout(() => cover.remove(), 2600); }));
  // 业主：从菜单直接进谢幕时，窗上也是写好的金色 Merry Christmas（完整旅程里字是写出来、一直留在玻璃上的）
  const greetShown = new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => {
    const g = V(0, WBOT + DOOR_H * .55, WZ + .2).project(camera), gy = (1 - g.y) / 2 * innerHeight;
    Promise.all([import('../../art/greeting.js'), loadExtras('greet', {})]).then(([m, ex]) => { const el = m.showGreeting(document.body, { instant: true, more: ex?.more }); el.style.bottom = 'auto'; el.style.top = `${gy}px`; el.style.transform = 'translate(-50%,-50%)'; res(el); }).catch(() => res(null));
  })));
  if (import.meta.env.DEV && opts.finalOnly) {   // 开发时的 ?letter：不谢幕，直接是谢幕之后回到窗前的样子
    loadExtras('final', { host: document.body, THREE, pause: holdScene /* 信纸拉出来时窗前这一幕停在这一帧 */ })
      .then(x => (x && x.endAfter || new Promise(r => setTimeout(r, 1200))).then(() => showEnd()));   // 和真正的结尾一样出 End，方便本机预览
    return;
  }   // 开发时的 ?letter：不谢幕，直接是谢幕之后回到窗前的样子
  const el = document.createElement('div');
  el.textContent = '轻触，谢幕';
  el.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(6% + env(safe-area-inset-bottom));text-align:center;z-index:20;pointer-events:none;font:13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:.2em;color:#cfc6b4;opacity:0;transition:opacity 1.6s ease;text-shadow:0 1px 6px rgba(0,0,0,.8)';
  document.body.appendChild(el); setTimeout(() => { el.style.opacity = '.8'; }, 1800);
  const go = e => {
    if (e.target?.closest?.('.nv-btn,.nv-veil')) return;
    removeEventListener('pointerup', go);
    el.style.transition = 'opacity .6s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 700);
    unlockAudioSession();
    // 字先淡掉（和旅程里一样，谢幕的布景里不画字），谢幕重新开幕时再回到玻璃上
    greetShown.then(g => { if (!g) return; g.__saved = { css: g.style.cssText, vb: g.getAttribute('viewBox') }; g.style.transition = 'opacity .6s ease'; g.style.opacity = '0'; setTimeout(() => { g.id = 'greeting-flown'; }, 650); });
    (async () => { try { await ctx.resume(); } catch (err) {} await initAudio().catch(() => {}); await new Promise(r => setTimeout(r, 700)); END.curtain = true; END.snapReq = true; })();
  };
  addEventListener('pointerup', go);
}
if (JOURNEY) (async () => {
  initAudio();                                       // 解码不等它
  await warmed;
  if (CURTAIN) { curtainOnly(); return; }
  clock.mode = 'wall'; clock.wall0 = performance.now() / 1000; clock.from = -PRO;
  if (ctx.state === 'running') windPrologue();
  if (FROM) {   // 大树浮上来，盖住暖光（或直接盖住第 5 关的最后一帧）；完全盖住以后第 5 关交还画布
    if (BRIDGE === 'ball') {   // 光球飞到六成多时窗前悄悄浮上来（在光球后面）；光球落定后化进煤油灯的灯光里。序幕的钟从窗前浮上来时起走
      BALL.ready = true; if (BALL.snow) BALL.snow.animate([{ opacity: getComputedStyle(BALL.snow).opacity }, { opacity: 0 }], { duration: 2200, easing: 'ease-in', fill: 'forwards' });
      const at = BALL.fly * .62 - (performance.now() - BALL.t0); if (at > 0) await sleep(at);
      clock.wall0 = performance.now() / 1000; clock.from = -PRO;
      await frames(); const cv = renderer.domElement; cv.style.zIndex = '5'; cv.style.transition = 'opacity 2.2s ease'; cv.style.opacity = '1';
      await BALL.anim.finished.catch(() => {});
      try { opts.onLamp?.(); } catch (e) { console.warn(e); }
      BALL.el.animate([{ opacity: 1, transform: getComputedStyle(BALL.el).transform }, { opacity: 0, transform: getComputedStyle(BALL.el).transform + ' scale(.55)' }], { duration: 1500, easing: 'ease-in', fill: 'forwards' });
      await sleep(1600); cv.style.transition = ''; cv.style.zIndex = ''; BALL.layer.remove(); cover.remove();
      try { opts.onCovered?.(); } catch (e) { console.warn(e); }
      return;
    }
    await frames(); const cv = renderer.domElement; cv.style.transition = `opacity ${BRIDGE === 'light' ? 2.6 : 2.2}s ease`; cv.style.opacity = '1';
    await sleep(BRIDGE === 'light' ? 2800 : 2400);
    try { opts.onLamp?.(); } catch (e) { console.warn(e); }
    cv.style.transition = ''; cv.style.zIndex = ''; cover.remove();
    try { opts.onCovered?.(); } catch (e) { console.warn(e); }
  } else requestAnimationFrame(() => requestAnimationFrame(() => { cover.style.transition = 'opacity 2.4s ease'; cover.style.opacity = '0'; setTimeout(() => cover.remove(), 2600); }));
})();
}
// 原型页 tree-c.html 直接打开时自己跑；整条旅程里由第 5 关（或刷新后的入口）调用
if (!window.__noelJourney) runGrandTree();
