// 第 5 关新玩法验证白盒（交叉成形 · 叠树）。入口：?cross（&playtest 显示试玩记录）
// 验证：灯的远近决定光道粗细、交叉结出的层会叠起来、宽的压在窄的上面会倒——这条推理链玩家能不能自己走通。不做美术。
import { FAR_TREE_GLSL } from './farTree.js';
import { showIntro } from './intro.js';
import * as THREE from 'three';
import { onTap } from '../icons.js';
import { tipBox } from './tipui.js';
import { save as saveProgress } from '../progress.js';
import { attachExtras } from '../extras.js';
import { approach } from './geom.js';
import { plankTexture } from './mat.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createLogicX, WINDOWS, LAMP_R, inBeam, kindOf, NEST, VOX } from './logicX.js';
import { buildDome, buildWindow, buildShaft, glassMaterial, tierGeometry, starGeometry } from './crossArt.js';
import { createSfx } from './sfx.js';
import { createDeer } from './deer.js';
import { createLog, showSummary } from '../greybox/log.js';
import { injectCss } from './main.js';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const V = a => new THREE.Vector3(a[0], a[1], a[2]);
const SNAP_PX = 46;          // 手指离灯位多近（屏幕像素）就吸过去
const BAND = [44, 82, 130];  // 吸住以后手指离窗多远：近 / 中 / 远 / 再远就脱开（往哪个方向拉都算）

// opts：从第 4 关接过来时带 { arrive, sfx, log, flash }；单独打开 ?cross 时先停在窗台的远景上，轻触开始
export function startCross(opts = {}) {
  saveProgress('L5');
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  document.getElementById('stage') && (document.getElementById('stage').style.display = 'none');
  document.body.style.cssText += ';margin:0;background:#07090f;overflow:hidden;touch-action:none';

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const dpr = Math.min(2, devicePixelRatio || 1); renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  const cv = renderer.domElement; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block'; document.body.appendChild(cv);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07090f);
  const camera = new THREE.PerspectiveCamera(50, 1, .02, 40);
  const pick = new THREE.PerspectiveCamera(50, 1, .02, 40);   // 按下时冻结的镜头：拖动按它算
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .32, .35, .9);
  composer.addPass(bloom); composer.addPass(new OutputPass());
  const sfx = opts.sfx || createSfx();
  const log = opts.log || createLog(); log.begin(552, '5 叠树（验证）');
  // ?cross&arrive：单独看"从第 4 关接过来"的后半段（画面从一团灯光开始）
  if (!opts.arrive && q.has('arrive')) { opts = { ...opts, arrive: true, flash: Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;pointer-events:none;z-index:5;background:#ffeccd' }) }; opts.flash.dataset.kind = 'light'; document.body.appendChild(opts.flash); }
  const flash = opts.flash || null;
  // mode：start（远景，等轻触）→ intro（鹿跳进罩子、镜头推进去）→ play
  let mode = opts.arrive ? 'intro' : 'start', modeT = 0;
  // 业主（2026-12-08）：开场介绍要等转场结束、镜头停稳了再立刻出现（原来跟着点击一起出来，镜头还在飞）
  let introPending = false, hintSeen = false;
  // 业主（2026-12-09 精致化）：开场三行字还没消失，“拖动玻璃外的灯”就出现了，两段字抢在一起。提示等开场字淡掉再出来；这期间已经拖过灯就不再出
  const showHint = () => { if (!gesture && !hintSeen) ui.querySelector('#cx-hint').style.opacity = '.85'; };
  const cardSoon = (d = .2) => { if (introPending) { introPending = false; showIntro('cross', { delay: d, onGone: showHint }); } else showHint(); };
  if (opts.arrive) introPending = true;

  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a1410, .9));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(-1.5, 2.5, 2); scene.add(sun);

  // ---------- 冰面、钟罩、窗 ----------
  const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshLambertMaterial({ color: 0x1d2a3c }));
  ice.rotation.x = -Math.PI / 2; scene.add(ice);
  const ext = attachExtras('L5', { THREE, scene });
  // 罩子坐在窗台上：一圈深色木底座，窗台，身后是夜里的窗（只是一个框，图形不抢罩子）
  const wood = new THREE.MeshLambertMaterial({ color: 0x2a1a12 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.12, .1, 72), wood); plinth.position.y = -.058; scene.add(plinth);   // 顶面略低于冰面：两个面重合会抢深度，镜头一动底部就闪出一道道扇形的花纹
  const SILL_Y = -.1;
  // 业主（2026-12-09 精致化）：窗台原来只有 3 米深，手机竖屏往下看时，画面下方约四分之一处窗台的前沿是一道硬边，下面一整片黑。
  // 窗台往镜头这边一直伸到镜头后面，后沿不动；越靠近镜头越暗（屋里没有灯），画面下方是慢慢暗下去的窗台，不是一道边
  const sillGeo = new THREE.BoxGeometry(9, .16, 14, 1, 1, 6); sillGeo.translate(0, 0, 5.5);
  { const pa = sillGeo.attributes.position, c = []; for (let i = 0; i < pa.count; i++) { const k = 1 - .45 * Math.min(1, Math.max(0, (pa.getZ(i) + .2 - 1.2) / 4.5)); c.push(k, k, k); } sillGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  const sillTex = plankTexture([96, 64, 42], 9); sillTex.repeat.set(.9, 5);   // 木纹顺着窗台横着走；一张贴图横着盖住约 10 米，看不出重复
  const sill = new THREE.Mesh(sillGeo, new THREE.MeshLambertMaterial({ color: 0xc0aa98, map: sillTex, vertexColors: true })); sill.position.set(0, SILL_Y - .08, .2); scene.add(sill);
  const win = new THREE.Group(); win.position.set(0, SILL_Y, -1.75); scene.add(win);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.6), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vU; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      ${FAR_TREE_GLSL}
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = .5; for (int i = 0; i < 4; i++){ v += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
      void main(){
        // 业主（2026-12-09 精致化）：窗外原来是一整块平的蓝，几乎是色块。现在：老玻璃有一点波纹（看出去的东西微微扭）；
        // 天有深浅（顶上深、地平线那里被远处的灯映得暖一点），慢慢飘的薄云遮住一部分星；地平线是一道雪坡；每格玻璃的角上结了一点霜，玻璃上斜着一道很淡的反光
        vec2 q = vU + vec2(n2(vU * vec2(7.0, 3.0)) - .5, n2(vU * vec2(3.0, 9.0) + 4.0) - .5) * .006;
        vec3 c = mix(vec3(.022,.02,.03), vec3(.006,.009,.026), smoothstep(.05, .75, q.y));
        c += vec3(.03,.018,.012) * (1.0 - smoothstep(.0, .35, q.y));
        float cl = fbm(q * vec2(3.0, 6.0) + vec2(uTime * .006, 0.0)), cloud = smoothstep(.45, .8, cl) * smoothstep(.15, .45, q.y);
        vec2 g = q * vec2(90.0, 74.0), id = floor(g); float s = h(id); vec2 f = fract(g) - .5;
        c += vec3(.5,.5,.6) * step(.99, s) * (1.0 - smoothstep(.05, .2, length(f))) * (.4 + .6 * h(id + 3.0)) * (1.0 - .85 * cloud);
        c = mix(c, vec3(.03,.034,.05), cloud * .55);
        // 地平线的雪坡（树站在它上面）
        float hill = .07 + .025 * sin(q.x * 5.0 + 1.0) + .012 * sin(q.x * 13.0);
        c = mix(c, vec3(.045,.05,.075) * (.8 + .3 * n2(q * vec2(60.0, 30.0))), 1.0 - smoothstep(hill - .004, hill + .004, q.y));
        // 远处那棵大树：最后一关，已经很近了——窗里站着一整棵，比玻璃球窗外大一倍
        c += farTree(q * vec2(4.4, 3.6), vec2(1.05, .05), 2.5, .55, uTime);
        // 每格玻璃角上的霜（竖棂在 x = .5，横档在 y ≈ .54）、斜着的一道反光
        vec2 cell = vec2(min(vU.x, 1.0 - vU.x) < .25 ? min(vU.x, abs(vU.x - .5)) : min(abs(vU.x - .5), 1.0 - vU.x), min(abs(vU.y - .542), min(vU.y, 1.0 - vU.y)));
        float fr = smoothstep(.09, .0, length(cell * vec2(1.0, 1.2)) - .02 * fbm(vU * 40.0)) * (.6 + .4 * fbm(vU * 90.0));
        c = mix(c, vec3(.11,.12,.15), fr * .55);
        c += vec3(.03,.035,.05) * smoothstep(.035, .0, abs(vU.x * .8 + vU.y - .95)) * .25;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  pane.position.set(0, 1.8, 0); win.add(pane);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x18110c });
  [[0, 3.65, 4.7, .14], [0, -.02, 4.7, .14], [-2.28, 1.8, .14, 3.8], [2.28, 1.8, .14, 3.8], [0, 1.8, .07, 3.6], [0, 1.95, 4.4, .07]].forEach(([x, y, w, h]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .1), frameMat); b.position.set(x, y, .05); win.add(b);
  });
  const room = new THREE.PointLight(0xffb070, 1.2, 9, 1.4); room.position.set(1.5, 1.2, 3); scene.add(room);
  const VS = w => w.s * 1.6;   // 窗画得比光学上的大一点，手机上才看得见、点得到
  const dome = buildDome(WINDOWS, w => VS(w) * 1.3);
  scene.add(dome.back, dome.front);

  // 冰面正中空着一圈：那里本该有棵树。圈的大小正好是最大的一层，暗示"从最大的开始"
  const spot = new THREE.Group(); scene.add(spot);
  const spotDisk = new THREE.Mesh(new THREE.CircleGeometry(.5, 48), new THREE.MeshBasicMaterial({ color: 0x0e1622, transparent: true, opacity: .8 }));
  spotDisk.rotation.x = -Math.PI / 2; spotDisk.position.y = .002; spot.add(spotDisk);
  const spotRing = new THREE.Mesh(new THREE.TorusGeometry(.5, .012, 6, 64), new THREE.MeshLambertMaterial({ color: 0xcfe0ff, emissive: 0x334466, transparent: true, opacity: .7 }));
  spotRing.rotation.x = Math.PI / 2; spotRing.position.y = .01; spot.add(spotRing);
  // 鹿站在圈边上，看着空着的地方；结出东西时跳一下，倒了吓一跳
  const DEER_HOME = new THREE.Vector3(.8, 0, .22);
  const faceTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z) - Math.PI / 2;
  const deerHold = new THREE.Group(); deerHold.position.copy(DEER_HOME); deerHold.rotation.y = faceTo(DEER_HOME, new THREE.Vector3()); deerHold.scale.setScalar(.24); scene.add(deerHold);
  // 开场：鹿在窗台上，从罩子右前方走过来，跳过玻璃，落在冰面上那个空圈旁边
  const D_START = new THREE.Vector3(2.3, SILL_Y, 1.3), D_EDGE = new THREE.Vector3(1.32, SILL_Y, .5);
  const J_UP = 2.7, J_LAND = 3.45;
  // 跳的姿势：在走路动画之上再摆一层（只在开场用）。腿：hip.z 正 = 往前抬；前腿 knee.z 负 = 往后折，后腿 knee.z 正 = 往前折
  const bump = (x, a, b) => x <= a || x >= b ? 0 : Math.sin((x - a) / (b - a) * Math.PI);
  const sstep = (a, b, x) => ease((x - a) / (b - a));
  function poseJump(t) {
    const L = DP.legs, setLeg = (l, hip, knee, k) => { l.hip.rotation.z += (hip - l.hip.rotation.z) * k; l.knee.rotation.z += (knee - l.knee.rotation.z) * k; };
    let ty = 0, pitch = 0, roll = 0, neck = 0, headY = 0, headX = 0, ear = 0, tail = 0;
    if (t > 50) { DP.torso.rotation.set(0, 0, 0); DP.head.rotation.x = 0; if (TAIL) TAIL.rotation.x = 0; return; }
    const wph = t * 6 * 1.4;
    // 走：步子轻快，每一步点一下头，尾巴跟着甩；快到的时候放慢
    const walkK = t > .4 && t < 1.95 ? 1 - sstep(1.6, 1.95, t) : 0;
    neck += Math.sin(wph * 2) * .1 * walkK; tail += Math.sin(wph * 2 + 1) * .5 * walkK; ty += Math.abs(Math.sin(wph)) * .02 * walkK;
    // 停下：竖起耳朵，抬头望罩子，歪一下头（好奇），前蹄在窗台上刨一下
    const stop = bump(t, 1.85, J_UP + .1);
    neck -= .4 * stop; ear += .6 * stop; headX += .3 * bump(t, 1.95, 2.45);
    const paw = bump(t, 2.1, 2.45);
    if (paw > 0) setLeg(L[0], .75, -1.3, paw);
    tail += .6 * bump(t, 2.3, 2.6) * Math.sin(t * 40);
    // 蹲：身体往下沉、往后坐，四条腿都弯，耳朵往后贴
    const cr = t < J_UP ? sstep(2.35, J_UP, t) : 1 - sstep(J_UP, J_UP + .1, t);
    if (cr > 0) { ty -= .14 * cr; pitch += .16 * cr; ear -= .5 * cr; L.forEach(l => setLeg(l, l.front ? .35 : -.5, l.front ? -.8 : 1.0, cr)); }
    // 空中：先抬头、前腿收紧、后腿蹬直；越过最高点后伸脖子看落点、前腿往前伸去接地
    const j = (t - J_UP) / (J_LAND - J_UP);
    if (j > 0 && j < 1) {
      pitch += .5 * Math.cos(j * Math.PI) - .05;
      L.forEach(l => {
        if (l.front) setLeg(l, j < .5 ? 1.15 : .3 + .4 * (1 - j), j < .5 ? -1.9 : -.15, 1);
        else setLeg(l, j < .3 ? -1.0 : .7, j < .3 ? .05 : 1.4, 1);
      });
      neck += .3 * Math.cos(j * Math.PI) - .1; ear -= .8; tail += .8 * (1 - j);
    }
    // 落地：前腿先着地一沉，再弹起来；接着轻快地蹦两小步
    const ld = t - J_LAND;
    if (ld > 0 && ld < .5) { const s = Math.exp(-ld * 8) * (.6 + .4 * Math.cos(ld * 20)); ty -= .1 * s; pitch -= .12 * s; L.forEach(l => setLeg(l, l.front ? -.2 : .3, l.front ? -.6 : .7, Math.min(1, s * 1.4))); }
    [[.45, .22], [.75, .18]].forEach(([at, d]) => {
      const h = bump(ld, at, at + d);
      if (h > 0) { ty += .07 * h; pitch += .1 * Math.cos(((ld - at) / d) * Math.PI) * h; L.forEach(l => setLeg(l, l.front ? .5 : -.4, l.front ? -.9 : .8, h)); tail += .5 * h; }
    });
    // 抖一抖身上的雪（从头到尾巴一阵抖）
    const sh = ld - 1.15;
    if (sh > 0 && sh < .6) { const k = 1 - sh / .6; roll += Math.sin(sh * 36) * .15 * k; headY += Math.sin(sh * 36 + .8) * .45 * k; ear += Math.sin(sh * 36 + 1.6) * .8 * k; tail += Math.sin(sh * 36 + 2.4) * .6 * k; }
    // 环顾：先往左看、歪头，停一下，再往右看，耳朵跟着转，最后看回中间那片空地
    const lk = ld - 1.9;
    if (lk > 0 && lk < 2.4) {
      const a = sstep(0, .35, lk) * (1 - sstep(.9, 1.2, lk)), b = sstep(1.1, 1.45, lk) * (1 - sstep(2.0, 2.4, lk));
      headY += .8 * a - .75 * b; headX += .25 * a - .2 * b; ear += .4 * (a + b) * Math.sin(lk * 9); neck -= .15 * (a + b);
      tail += .5 * bump(lk, 1.0, 1.25) * Math.sin(lk * 50);
    }
    DP.torso.position.y += ty; DP.torso.rotation.z = pitch; DP.torso.rotation.x = roll;
    DP.neck.rotation.z += neck; DP.head.rotation.y += headY; DP.head.rotation.x = headX;
    DP.ears.forEach((e, i) => { e.rotation.z += ear * (i ? 1 : -1); });
    if (TAIL) TAIL.rotation.x = tail;
  }

  const deer = createDeer(); deerHold.add(deer.root);
  const DP = deer.root.userData.parts;
  const TAIL = DP.torso.children.find(c => c.position.x < -.3);
  const deerSt = { hop: 0, startle: 0, look: 0 };

  const winMeshes = new Map();
  WINDOWS.forEach(w => {
    const win = buildWindow(w, VS(w)); scene.add(win.mesh);
    // 窗后的灯位：吸过去时才显示（一条细线和几个小点）
    const rail = new THREE.Group(); rail.visible = false;
    const far = w.spots[w.spots.length - 1];
    rail.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(w.c), V(far).addScaledVector(V(w.a), -.06)]), new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .35 })));
    const dots = w.spots.map(s => { const d = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .7, depthTest: false })); d.position.copy(V(s)); d.renderOrder = 9; rail.add(d); return d; });
    rail.children[0].material.depthTest = false; rail.children[0].renderOrder = 9;
    scene.add(rail);
    winMeshes.set(w.id, { u: win.u, rail, dots });
  });

  // ---------- 灯笼 ----------
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,190,110,.55)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const lamp = new THREE.Group();
  lamp.add(new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.6) })));
  // 光晕不被玻璃挡住：灯在罩子后面时，只透出一团光
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
  halo.renderOrder = 8; halo.scale.setScalar(.36); lamp.add(halo); scene.add(lamp);
  const lampPos = new THREE.Vector3();
  // 结局那一束光：从罩顶的玫瑰窗直直落到星上（上细下宽，越往下越淡）
  const beamU = { uA: { value: 0 }, uTime: { value: 0 } };
  const topBeam = new THREE.Mesh(new THREE.CylinderGeometry(.05, .2, 1, 40, 1, true), new THREE.ShaderMaterial({
    uniforms: beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uA, uTime; varying vec2 vU; varying vec3 vN, vV;
      void main(){ float edge = abs(dot(vN, vV)); float a = uA * pow(edge, 1.5) * (.35 + .65 * vU.y) * (.85 + .15 * sin(vU.y * 40.0 - uTime * 3.0));
        gl_FragColor = vec4(vec3(1.0, .82, .5) * a * .5, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  topBeam.renderOrder = 4; topBeam.visible = false; scene.add(topBeam);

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
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float px = .011 * aSize * uScale / -mv.z;
        // 业主（2026-12-09 精致化）：远看（开场的远景）一万多片雪各缩成一个亮像素，像电视雪花。小于约两个像素的雪调暗；近看、游玩时照旧
        vC = color * mix(.3, 1.0, smoothstep(.9, 2.4, px)); gl_PointSize = max(1.0, px); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - d * d), 1.0); }`,
  }));
  snow.frustumCulled = false; scene.add(snow);
  const P = i => [sp[i * 3], sp[i * 3 + 1], sp[i * 3 + 2]];
  const keyOf = b => b ? b.w.id + ':' + b.d : '';
  let liveK = '', memK = '', liveB = null, memB = null;
  const shaftLive = buildShaft(), shaftMem = buildShaft(); scene.add(shaftLive.mesh, shaftMem.mesh);
  function setLive(b) { const k = keyOf(b); if (k === liveK) return; liveK = k; liveB = b; shaftLive.set(b); for (let i = 0; i < N; i++) live[i] = b && inBeam(b.w, b.d, P(i)) ? 1 : 0; }
  function setMem(b) { const k = keyOf(b); if (k === memK) return; memK = k; memB = b; shaftMem.set(b); for (let i = 0; i < N; i++) mem[i] = b && inBeam(b.w, b.d, P(i)) ? 1 : 0; }

  // ---------- 结出来的玻璃 ----------
  const crystals = new Map();      // piece.id → 画面
  let firstReveal = true, finT = -1, greeted = false, winLoading = false, musicHeld = false;
  const magOf = b => (b.d + Math.hypot(b.w.h[0] - b.w.c[0], b.w.h[1] - b.w.c[1], b.w.h[2] - b.w.c[2])) / b.d;
  function makeCrystal(pc, fall) {
    const star = pc.kind === 'star';
    const geo = star ? starGeometry(pc.a.w.s * magOf(pc.a) * 1.3) : tierGeometry(pc);
    const mat = glassMaterial(star ? 1 : 0);
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
    const g = new THREE.Group(); g.position.copy(V(pc.a.w.h)); g.add(mesh); scene.add(g);
    // 交集里的雪没了（倒下摔碎时还回去）
    const took = [];
    for (let i = 0; i < N; i++) if (!gone[i] && inBeam(pc.a.w, pc.a.d, P(i)) && inBeam(pc.b.w, pc.b.d, P(i))) { gone[i] = 1; took.push(i); }
    const to = new THREE.Vector3(0, pc.y - geo.boundingBox.min.y, 0);
    // 星立在下面那一层看得见的尖上（只略微插进去一点），不按规则里的高度埋进树冠
    const below = lg.S.stack[lg.S.stack.length - 2], bc = below && crystals.get(below.id);
    if (star && bc) to.y = bc.to.y + bc.mesh.geometry.boundingBox.max.y - geo.boundingBox.min.y * .3;
    const cr = { pc, g, mesh, mat, t: 0, from: g.position.clone(), to, took, fall, tip: null, landAt: 0 };
    crystals.set(pc.id, cr);
    return cr;
  }
  function updCrystal(cr, dt) {
    cr.t += dt;
    cr.mat.uniforms.uForm.value = ease(cr.t / 1.1);
    cr.mat.uniforms.uLamp.value.copy(lampPos);
    cr.mat.uniforms.uGlow.value = finT >= 0 ? (cr.pc.kind === 'star' ? ease((finT - 1.8) / 1) : ease((finT - 2.6) / 2.4)) : 0;
    // 先在空中成形（第一次要绕一圈看清它是立体的），再落下去
    const u = cr.t < cr.landAt ? 0 : Math.min(1, (cr.t - cr.landAt) / .55);
    cr.g.position.lerpVectors(cr.from, cr.to, u * u);
    if (cr.tip) {
      // 倒下：往一边歪、飞散、消失
      cr.tip.t += dt; const k = ease(cr.tip.t / .9);
      cr.g.rotation.z = cr.tip.dir * k * 1.3; cr.g.position.x = cr.to.x + cr.tip.dir * k * .45; cr.g.position.y = cr.to.y - k * k * .3;
      cr.g.scale.setScalar(1 - .25 * k);
      cr.mat.uniforms.uForm.value = 1 - ease((cr.tip.t - .5) / .6);
      if (cr.tip.t > 1.1) { scene.remove(cr.g); cr.mesh.geometry.dispose(); cr.mat.dispose(); cr.took.forEach(i => { gone[i] = 0; }); crystals.delete(cr.pc.id); }
    } else if (cr.wob > 0) { cr.wob -= dt; cr.g.rotation.z = Math.sin(cr.wob * 22) * .06 * cr.wob; }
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
      done: () => { log.finish(); log.save(); setTimeout(() => { finT = 0; sfx.swell(); setTimeout(() => sfx.wick(1.3), 2400); }, 1600); },
    },
  });
  function startTopple(gone) {
    const dir = Math.random() < .5 ? -1 : 1;
    gone.forEach((pc, i) => { const cr = crystals.get(pc.id); if (cr) { cr.tip = { t: -i * .08, dir }; cr.wob = 0; } });
    sfx.crackle(14); setTimeout(() => sfx.crackle(10), 300); sfx.splash(); deerSt.startle = 1;
    busy = { t: 0, topple: true, end: 1.6 };
  }

  // ---------- 松手前就看得出这一层多大 ----------
  // 业主（朋友都说拼圣诞树太难）：难在松手前不知道这一层会不会比下面宽、一松手整摞就倒。
  // 拖着灯、这一下松手就会结出一层时，在这一摞的顶上画一圈：放得下是金色，比下面那层宽（会倒）是红色
  // 一道有宽度的圈（手机上细线看不见）＋圈里很淡的一片，像这一层的"影子"
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Group(); ring.renderOrder = 9;
  const band = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 96), ringMat), disc = new THREE.Mesh(new THREE.CircleGeometry(.93, 96), fillMat);
  [band, disc].forEach(m => { m.rotation.x = -Math.PI / 2; m.renderOrder = 9; m.frustumCulled = false; ring.add(m); });
  scene.add(ring);
  const widthCache = new Map();
  if (import.meta.env.DEV) window.__ring = { ring, ringMat, widthCache };   // 只在本机：核对
  // 每一对光道交出来多宽：关卡一打开就在后台线程里精算好（见 crossWidths.js），算好之前不画圈
  const fillWidths = o => Object.entries(o).forEach(([k, v]) => widthCache.set(k, v));
  try {
    const wk = new Worker(new URL('./crossWidths.js', import.meta.url), { type: 'module' });
    wk.onmessage = e => { fillWidths(e.data); wk.terminate(); };
    wk.onerror = () => { wk.terminate(); setTimeout(() => import('./crossWidths.js').then(m => fillWidths(m.allWidths())), 0); };
  } catch { setTimeout(() => import('./crossWidths.js').then(m => fillWidths(m.allWidths())), 0); }
  const previewWidth = (a, b) => widthCache.get(a.w.id + a.k + b.w.id + b.k) || 0;
  function updPreview(dt) {
    const S = lg.S, sn = S.snap, prev = S.mem;
    let show = false;
    if (gesture && sn && prev && prev.w !== sn.w && kindOf(prev.w, sn.w) === 'tier' && !busy && finT < 0) {
      const cur = { w: sn.w, d: sn.w.dists[sn.k], k: sn.k }, w = previewWidth(prev, cur);
      if (w > 0) {
        const top = S.stack[S.stack.length - 1];
        const y = !top ? 0 : top.kind === 'star' ? top.y + top.h * .8 : top.y + top.h * (1 - NEST);
        const fits = !top || (top.kind === 'tier' && w <= top.w * .92);   // 和判定一样：要比下面那层明显小一圈
        ring.position.set(0, y + .012, 0); ring.scale.setScalar(w);
        ringMat.color.setHex(fits ? 0xffd98a : 0xff6a5a); fillMat.color.copy(ringMat.color);
        show = true;
      }
    }
    ringMat.opacity = approach(ringMat.opacity, show ? .95 : 0, 10, dt); fillMat.opacity = ringMat.opacity * .16;
    ring.visible = ringMat.opacity > .01;
  }

  // ---------- 镜头 ----------
  const fit = (hw, hh) => { const t2 = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); return Math.max(hh / t2, hw / (t2 * camera.aspect)); };
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  function orbitShot(out, look, yaw, pitch, d) { out.look.copy(look); out.pos.set(look.x + Math.sin(yaw) * Math.cos(pitch) * d, look.y + Math.sin(pitch) * d, look.z + Math.cos(yaw) * Math.cos(pitch) * d); return out; }
  const defaultShot = out => orbitShot(out, new THREE.Vector3(0, .42, 0), 0, .28, fit(1.28, .95));
  const yawOf = w => Math.atan2(-w.a[0], -w.a[2]);
  // 站在灯的位置往里看：光道正好和窗上的图形重合（窗这时变淡）
  // 迎着光道看回去：从罩子对面（透明的那半边）看光从窗里射进雪里
  const beamShot = (out, b) => { out.look.copy(V(b.w.h)).lerp(V(b.w.c), .35); out.pos.copy(V(b.w.h)).addScaledVector(V(b.w.a), 2.2).setY(b.w.h[1] + .45); return out; };
  const stackTop = () => { const st = lg.S.stack, t = st[st.length - 1]; return t ? t.y + t.h : 0; };
  const stackShot = out => { const top = Math.max(.35, stackTop()); return orbitShot(out, new THREE.Vector3(0, top * .5, 0), .12, .22, fit(.7, top * .5 + .2)); };
  let camMode = 'default', camB = null, camT = 0;
  // 开场：先在房间里看窗台上的罩子（窗、窗台、鹿都在画面里），鹿跳进去以后，镜头穿过透明的那半边推进去
  const INTRO_T = 7.6;
  const wideShot = out => orbitShot(out, new THREE.Vector3(.35, .55, 0), .32, .2, fit(2.4, 1.9));
  // 跟鹿：站在罩子右前方侧面，鹿、玻璃和里面的冰面在同一个画面里，看得清它跳过玻璃
  // 侧面看：镜头站在鹿行进方向的左侧（罩子透明的那一边），走、蹲、跳、落都是侧面剪影
  const deerShot = (out, t) => orbitShot(out, new THREE.Vector3(1.3 - .45 * ease((t - 1.2) / 2.8), -.02 + .08 * ease((t - J_UP) / .8), .55 - .18 * ease((t - 1.2) / 2.8)), -.62, .2, fit(.95, .62));
  function introShot(out, t) {
    const a = wideShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), d = deerShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() }, t), b = defaultShot({ pos: new THREE.Vector3(), look: new THREE.Vector3() });
    const u1 = ease(t / 2.0), u2 = ease((t - 5.4) / 2.2);
    out.pos.lerpVectors(a.pos, d.pos, u1).lerp(b.pos, u2); out.look.lerpVectors(a.look, d.look, u1).lerp(b.look, u2);
    return out;
  }
  // 结局：灯停在罩顶，一束光从玫瑰窗落到星上；镜头放低、慢慢绕，仰着看树、星和亮起来的罩子
  const starTop = () => { const st = lg.S.stack, t = st[st.length - 1], cr = t && crystals.get(t.id); return cr ? cr.to.y + cr.mesh.geometry.boundingBox.max.y : .7; };
  function finShot(out) {
    const u = ease(finT / 4.5), top = starTop();
    return orbitShot(out, new THREE.Vector3(0, top * .55 + u * .08, 0), -.25 * u + .1 * Math.sin(finT * .2), .24 - .2 * u, fit(.7, .62) - .35 * u);
  }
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
      if (r < BAND[2]) return { w: cur.w, k: r < BAND[0] ? 0 : r < BAND[1] ? 1 : 2 };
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
    sfx.unlock(); if (finT < 0) sfx.music(true, undefined, 4);   // 关卡背景音乐（已经在放就接着放；过关以后不再开）
    if (mode === 'start') { mode = 'intro'; modeT = 0; ui.querySelector('#cx-start').style.opacity = '0'; introPending = true; return; }
    if (mode === 'intro') { if (modeT > 1.5) modeT = Math.max(modeT, INTRO_T - .6); return; }
    if (busy || finT >= 0 || auto) return;
    touched = true;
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
  injectCss();
  const ui = document.createElement('div'); ui.className = 'sl-ui';
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:15px/1.5 system-ui,sans-serif;color:#dfe6f2';
  ui.innerHTML = `<button class="sl-reset" aria-label="重来这一段"></button><button class="sl-bulb" aria-label="提示"></button><div class="sl-tip"><span></span><button class="sl-tip-x" aria-label="关上提示">×</button></div>
    <div id="cx-start" style="position:absolute;bottom:16%;left:0;right:0;text-align:center;opacity:${opts.arrive ? 0 : .85};transition:opacity .8s">轻触</div>
    <div id="cx-rings" style="position:absolute;left:0;top:0;width:0;height:0;opacity:0;transition:opacity .25s">${BAND.map((r, i) => `<i style="position:absolute;left:${-r}px;top:${-r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;border:1px solid rgba(255,220,170,.35);box-sizing:border-box;transition:background .2s,border-color .2s"></i>`).join('')}</div>
    <div id="cx-hint" style="position:absolute;top:9%;left:0;right:0;text-align:center;opacity:0;transition:opacity 1s">拖动玻璃外的灯</div>
    ${PLAYTEST ? '<button id="cx-pt" style="position:absolute;top:12px;right:56px;pointer-events:auto;background:#2a3344;color:#fff;border:0;border-radius:4px;padding:6px 10px">≡</button>' : ''}`;
  document.body.appendChild(ui);
  function hintOff() { hintSeen = true; ui.querySelector('#cx-hint').style.opacity = '0'; }
  // 和前几关一样：左上「重来这一段」（把叠起来的那一摞推倒，雪还回去），右上「提示」由浅到深
  const TIPS = ['把灯拖到窗外，松手结一层玻璃', '手指离两扇窗的距离要一样远，拼出来的树才站得住；离得越远三角形越小', '从大到小往上叠，最后用星窗结出星星'];   // 业主 2026-12-07 定稿；第二条 2026-12-08 改（一近一远站不住）
  const tb = tipBox(ui, { tips: () => TIPS, log, skip: { can: () => mode === 'play' && finT < 0 && !auto && !lg.S.done, go: () => startAuto() } });
  onTap(ui.querySelector('.sl-reset'), () => { if (mode === 'play' && !busy && finT < 0 && lg.S.stack.length) { log.retry(); lg.topple('poke'); tb.restart(); } });
  onTap(ui.querySelector('.sl-bulb'), hintOff);
  // 业主（朋友等了半天画面不动，才发现要自己拖）：开演 4 秒没人碰，一个淡淡的指尖从灯笼拖到尖顶窗，示范一次就消失；还没人碰，过一会儿再示范一次
  const finger = document.createElement('div');
  finger.style.cssText = 'position:absolute;left:0;top:0;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;pointer-events:none;opacity:0;background:radial-gradient(circle,rgba(255,250,238,.75) 0 28%,rgba(255,240,210,.22) 52%,transparent 70%);box-shadow:0 0 0 1px rgba(255,240,210,.35)';
  ui.appendChild(finger);
  let touched = false, demo = null, demoN = 0;
  const onScreen = p => { const v = p.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  function updDemo(dt) {
    if (!demo && !touched && !auto && mode === 'play' && finT < 0 && ((demoN === 0 && modeT > 4) || (demoN === 1 && modeT > 20))) { demo = { t: 0 }; demoN++; }
    if (!demo) return;
    demo.t += dt;
    const t = demo.t, a = onScreen(lampPos), b = onScreen(V(WINDOWS[0].c)), u = ease((t - .5) / 1.7);
    finger.style.transform = `translate(${(a[0] + (b[0] - a[0]) * u).toFixed(1)}px,${(a[1] + (b[1] - a[1]) * u).toFixed(1)}px) scale(${(1 - .12 * Math.min(1, t / .5)).toFixed(3)})`;
    finger.style.opacity = String(touched ? 0 : Math.min(1, t / .4) * (1 - ease((t - 2.5) / .6)));
    if (t > 3.1 || touched) { demo = null; finger.style.opacity = '0'; }
  }
  // 跳过（提示都看完还过不去）：灯自己去窗外，一层一层结出来——大、中、小，最后两扇星窗结出星星；照常过关、照常转场
  let auto = null;
  function startAuto() {
    const steps = [];
    if (lg.S.stack.length) steps.push({ topple: true });
    [0, 1, 2].forEach(k => steps.push({ w: 'triA', k }, { w: 'triB', k }));
    steps.push({ w: 'starA', k: 0 }, { w: 'starB', k: 0 });
    auto = { steps, i: 0, t: 0, held: false }; lg.S.mem = null; gesture = false; hintOff();
  }
  function stepAuto(dt) {
    if (!auto || busy) return;
    auto.t += dt;
    const s = auto.steps[auto.i];
    if (!s || lg.S.done) { auto = null; return; }
    if (s.topple) { lg.topple('poke'); auto.i++; auto.t = 0; return; }
    if (auto.t < .5) return;
    if (!auto.held) { const w = WINDOWS.find(x => x.id === s.w); lg.drag(V(w.spots[s.k]).normalize().toArray(), { w, k: s.k }); camMode = 'default'; auto.held = true; auto.t = 0; return; }
    if (auto.t < 1.1) return;
    const sn = lg.S.snap; lg.release(); auto.held = false; auto.i++; auto.t = 0;
    if (sn && !busy) { camMode = 'beam'; camB = { w: sn.w, d: sn.w.dists[sn.k] }; camT = 0; }
  }
  if (PLAYTEST) ui.querySelector('#cx-pt').onclick = () => showSummary(log);

  function resize() {
    renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2);
    [camera, pick].forEach(c => { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); });
    snowU.uScale.value = innerHeight * dpr * camera.projectionMatrix.elements[5] / 2;
  }
  addEventListener('resize', resize); resize();
  defaultShot(shot); cam.pos.copy(shot.pos); cam.look.copy(shot.look);
  pick.position.copy(shot.pos); pick.lookAt(shot.look); pick.updateMatrixWorld();
  lampPos.copy(V(lg.S.lampDir).multiplyScalar(LAMP_R));

  // ---------- 主循环 ----------
  let last = performance.now(), T = 0;
  const introFx = {};
  const base = [.07, .075, .095];
  let alive = true, back = null;
  // ?perf=1（只在本机测试地址）：开场那一下卡在哪——一帧超过 50 毫秒就记下：这帧离上一帧多久、开场进行到哪、脚本和画各花多久、这帧新编了几个着色器程序；
  //   前 20 秒每 5 秒发回开发电脑（局域网 5199 端口）
  const PFX = import.meta.env.DEV && q.get('perf') === '1' ? { rows: [], t0: performance.now(), prog: 0, lastEnd: 0 } : null;
  if (PFX) {
    const lp = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function (...a) { PFX.prog++; return lp.apply(this, a); };
    const send = () => { if (PFX.rows.length) fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify({ kind: 'crossframe', rows: PFX.rows.splice(0) }) }).catch(() => {}); };
    [5, 10, 15, 20, 30].forEach(s => setTimeout(send, s * 1000));
  }
  function frame(ms) {
    if (!alive) return;
    requestAnimationFrame(frame);
    const pf0 = PFX ? performance.now() : 0, pfProg = PFX ? PFX.prog : 0;
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; T += dt;
    log.tick(dt, { down: gesture, operable: !busy && mode === 'play' });
    if (finT >= 0) finT += dt;
    ext.update(dt, T, { finT });
    modeT += dt;
    tb.update(dt, { show: mode === 'play' && finT < 0 && !auto });
    ui.classList.toggle('playing', mode === 'play' && finT < 0);
    stepAuto(dt);
    updDemo(dt);
    if (mode === 'intro') {
      if (!introFx.land && modeT > J_LAND) { introFx.land = 1; sfx.bump(); sfx.step(.35); }
      if (modeT > INTRO_T) { mode = 'play'; modeT = 0; cardSoon(); }
    }
    if (flash && flash.isConnected) {
      if (flash.dataset.kind === 'light') {
        // 第 4 关结尾灯笼的光铺满了画面：这里这团光收回到第 5 关的灯里
        const v = lampPos.clone().project(camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
        const k = ease(modeT / 1.8), R = Math.max(innerWidth, innerHeight) * 2.2 * (1 - k) + 40;
        flash.style.background = `radial-gradient(circle at ${x}px ${y}px, rgba(255,244,226,${1 - k * .6}) 0, rgba(255,214,160,${1 - k}) ${R * .4}px, rgba(255,180,110,0) ${R}px)`;
        flash.style.backgroundColor = `rgba(255,236,206,${1 - ease(modeT / .5)})`;
        if (modeT > 1.9) flash.remove();
      } else { flash.style.opacity = String(1 - ease(modeT / 1.2)); if (mode !== 'intro' || modeT > 1.3) flash.remove(); }
    }

    updPreview(dt);
    // 灯笼：吸附时跳到窗后的灯位
    const S = lg.S, sn = S.snap;
    const tgt = sn ? V(sn.w.spots[sn.k]) : V(S.lampDir).multiplyScalar(LAMP_R);
    if (finT >= 0) tgt.set(0, 1.1, 0);
    ['x', 'y', 'z'].forEach(k => { lampPos[k] = approach(lampPos[k], tgt[k], finT >= 0 ? 1.4 : sn ? 16 : 30, dt); });
    lamp.position.copy(lampPos);
    halo.scale.setScalar(.36 + (sn ? .08 + .03 * Math.sin(T * 5) : 0) + (finT >= 0 ? -.08 * ease(finT / 2) : 0));
    WINDOWS.forEach(w => {
      const wm = winMeshes.get(w.id), on = sn && sn.w === w ? 1 : liveB && liveB.w === w ? .7 : 0;
      const near = Math.pow(Math.max(0, V(w.c).normalize().dot(lampPos.clone().normalize())), 12) * .35;
      wm.u.uI.value = approach(wm.u.uI.value, Math.max(on, near) + (finT >= 0 ? .6 * ease(finT / 2) : 0), 8, dt); wm.u.uTime.value = T;
      wm.rail.visible = !!(gesture && sn && sn.w === w && w.spots.length > 1);
      // 屏幕上的三圈：吸住一扇尖顶窗时出现，告诉手指"往哪边拉都行，拉到第几圈就是哪一档"
      if (wm.rail.visible) {
        const [x, y] = toScreen(w.c), rg = ui.querySelector('#cx-rings');
        rg.style.left = x + 'px'; rg.style.top = y + 'px';
        [...rg.children].forEach((c, k) => { c.style.borderColor = k === sn.k ? 'rgba(255,224,170,.8)' : 'rgba(255,220,170,.3)'; c.style.background = k === sn.k ? 'rgba(255,214,150,.07)' : 'transparent'; });
      }
      if (wm.rail.visible) wm.dots.forEach((d, k) => d.scale.setScalar(k === sn.k ? 1.6 : .8));
    });
    if (finT >= 0) {
      const top = starTop(), y0 = .98; topBeam.visible = true;
      topBeam.scale.set(1, y0 - top, 1); topBeam.position.set(0, (y0 + top) / 2, 0);
      beamU.uA.value = ease((finT - 1.4) / 1.4); beamU.uTime.value = T;
    }
    ui.querySelector('#cx-rings').style.opacity = gesture && sn && sn.w.spots.length > 1 ? '1' : '0';
    pane.material.uniforms.uTime.value = T; dome.u.uLamp.value.copy(lampPos); dome.u.uTime.value = T; dome.u.uAll.value = finT >= 0 ? ease((finT - 2.2) / 2.5) : 0;
    shaftLive.u.uA.value = approach(shaftLive.u.uA.value, liveB ? (gesture ? 1 : .6) : 0, 6, dt); shaftLive.u.uTime.value = T;
    shaftMem.u.uA.value = memB ? .35 : 0; shaftMem.u.uTime.value = T;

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
    let walking = deerSt.startle > .3;
    const t = mode === 'start' ? 0 : mode === 'intro' ? modeT : 99;
    if (mode !== 'play') {
      // 走过来、越走越慢（0.4–2.1 s）→ 停住、看罩子、蹲（2.1–2.55）→ 跳（2.55–3.35，弧线，半路穿过玻璃）→ 落地
      const wk = Math.min(1, Math.max(0, (t - .4) / 1.7)), w = 1 - (1 - wk) * (1 - wk);
      const j = Math.min(1, Math.max(0, (t - J_UP) / (J_LAND - J_UP)));
      if (j <= 0) { deerHold.position.lerpVectors(D_START, D_EDGE, w); deerHold.rotation.y = faceTo(D_START, D_EDGE); walking = t > .4 && t < 1.85; }
      else {
        deerHold.position.lerpVectors(D_EDGE, DEER_HOME, j);
        deerHold.position.y = SILL_Y * (1 - j) + 4 * .36 * j * (1 - j);
        deerHold.rotation.y = faceTo(D_EDGE, DEER_HOME) * (1 - ease(j)) + faceTo(DEER_HOME, new THREE.Vector3()) * ease(j);
        // 穿过玻璃的那一下：玻璃上荡开一圈
        const r = deerHold.position.length();
        if (!introFx.glass && r < 1.0) { introFx.glass = 1; dome.u.uRipP.value.copy(deerHold.position).setY(Math.max(.15, deerHold.position.y)).normalize(); dome.u.uRipT.value = 0; sfx.silk(); }
      }
    } else deerHold.position.set(DEER_HOME.x + deerSt.startle * .06, 0, DEER_HOME.z + deerSt.startle * .02);
    if (dome.u.uRipT.value >= 0) dome.u.uRipT.value += dt;
    deer.update(dt, { moving: walking, walk: (mode === 'play' ? T : t) * 6, face: 1, why: lg.S.stack.length || mode !== 'play' ? null : 'dark', hop: Math.sin(deerSt.hop * Math.PI) * .25, lookAtCam: finT >= 0 ? .8 : 0 }, T);
    poseJump(t);

    // ---- 镜头 ----
    if (busy) {
      busy.t += dt;
      if (busy.reveal) {
        // 第一次结出：先顺着这一条光道看，再绕过去顺着上一条看——它是立体的
        const { cr } = busy, look = new THREE.Vector3(...cr.pc.m);
        const y0 = yawOf(cr.pc.b.w) + Math.PI; let y1 = yawOf(cr.pc.a.w) + Math.PI; while (y1 - y0 > Math.PI) y1 -= 2 * Math.PI; while (y1 - y0 < -Math.PI) y1 += 2 * Math.PI;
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
    else if (finT >= 0) finShot(shot);
    else if (mode === 'start') wideShot(shot);
    else if (mode === 'intro') introShot(shot, modeT);
    else if (camMode === 'hold') { shot.pos.copy(hold.pos); shot.look.copy(hold.look); }
    else if (camMode === 'beam' && camB) beamShot(shot, camB);
    else if (camMode === 'show') stackShot(shot);
    else defaultShot(shot);
    camT += dt;
    if ((camMode === 'beam' && camT > 2.0) || (camMode === 'show' && camT > 2.0)) camMode = 'default';
    const rate = mode !== 'play' ? 40 : busy ? 4 : gesture ? 6 : finT >= 0 ? 1.6 : 3.4;
    ['x', 'y', 'z'].forEach(k => { cam.pos[k] = approach(cam.pos[k], shot.pos[k], rate, dt); cam.look[k] = approach(cam.look[k], shot.look[k], rate, dt); });
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    // 整条旅程：快结束时先把大树（代码和配乐）取回来；收尾时黑幕盖下，第 5 关交还画布，接大树的 3D 窗前序幕
    // 业主：背景音乐不在过关时停，一直放到大树开场——光球落进煤油灯、灯光占满画面、窗框刚浮出来（黑场刚结束）时才慢慢淡掉。
    //   单独打开第 5 关（不接大树）时照旧在过关后淡完
    if (finT > 2.6 && !window.__noelJourney) sfx.music(false, 2.6);
    if (finT >= 0 && window.__noelJourney && !musicHeld) { musicHeld = true; sfx.musicAhead(8); setTimeout(() => sfx.music(false, 3.5), 40000); }   // 排远一点：搭大树时主线程停多久都不断；保底：大树没接上 40 秒后也淡掉
    if (finT > 3 && !winLoading && window.__noelJourney) {
      winLoading = import('../proto/tree/godanim.js').then(m => { m.preloadGrandTree(); return m; });
    }
    if (finT > 5.6 && !greeted && window.__noelJourney && winLoading) {
      greeted = true;
      winLoading.then(m => m.runGrandTree({ journey: true, ctx: sfx.base?.ctx || null, fromCanvas: cv, onLamp: () => sfx.music(false, 3.5), ball: (() => {   // 彩色玻璃里那颗光球：屏幕位置和光晕直径（像素），衔接时由它飞出去
          const v = lampPos.clone().project(camera), dist = camera.position.distanceTo(lampPos);
          return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, .36 / dist * innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360)]; })(),
        onFreeze: () => { alive = false; sfx.beds({}); ui.remove(); lamp.visible = false; composer.render(0); },   // 最后一帧不画光球（玻璃仍被它照亮）：光球由页面上的那颗接着飞   // 停在最后一帧（画布留着这张画，大树在底下搭）
        onCovered: () => {
        removeEventListener('resize', resize); cv.remove();
        scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        renderer.dispose(); renderer.forceContextLoss(); log.save();   // 立刻交还 WebGL 画布
      } }));
    }
    if (finT > 5.2 && !greeted && !window.__noelWindow && !window.__noelJourney) {   // 单独打开第 5 关时：一粒光从星上落下，手写 Merry Christmas
      greeted = true;
      const v = new THREE.Vector3(0, starTop(), 0).project(camera);
      import('../art/greeting.js').then(m => m.showGreeting(document.body, { from: [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] }));
    }
    const pf1 = PFX ? performance.now() : 0;
    composer.render(dt);
    if (PFX) { const pf2 = performance.now(), gap = PFX.lastEnd ? pf0 - PFX.lastEnd : 0;
      if (pf2 - pf0 > 50 || gap > 50) PFX.rows.push({ at: Math.round(pf0 - PFX.t0), gap: Math.round(gap), js: Math.round(pf1 - pf0), draw: Math.round(pf2 - pf1), mode, modeT: +modeT.toFixed(2), newProgs: PFX.prog - pfProg, fx: JSON.stringify(introFx) });
      PFX.lastEnd = pf2; }
  }
  // 预热：平时藏着的东西（拖动时的导轨和圆点、顶上的光柱）和结出来的玻璃，着色器现在就编好。
  // 原来第一次结玻璃、第一次拖窗时现编，手机上会停一下；现在第 4 关交过来的光幕还盖着
  { const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const dummy = new THREE.Mesh(new THREE.BoxGeometry(.01, .01, .01), glassMaterial(0)); scene.add(dummy);   // 材质不释放：释放了 three 会把编好的程序一起删掉
    // 要对着后期处理的离屏图编：场景都是先画到那里再上屏，两种情况着色器不一样（对着屏幕编出来的那套根本用不上）
    renderer.setRenderTarget(composer.renderTarget1);
    try { renderer.compile(scene, camera); } catch (e) { console.warn('预热', e); }
    renderer.setRenderTarget(null);
    scene.remove(dummy); hidden.forEach(o => { o.visible = false; }); }
  requestAnimationFrame(frame);
  // 只用于截图核对，不用于试玩
  window.__cx = {
    lg, camera, log, crystals, get busy() { return busy; }, get camMode() { return camMode; },
    win: () => { finT = 0; },   // 只用于核对第 5 关之后的衔接，不用于试玩
    screen: () => Object.fromEntries(WINDOWS.flatMap(w => w.spots.map((s, k) => { const v = V(s).project(camera); return [w.id + k, [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]]; }))),
  };
}
