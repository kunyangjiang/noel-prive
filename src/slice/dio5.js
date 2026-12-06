// 第 5 关的画面：彩色玻璃。
// 冰湖上一棵玻璃镶嵌的大树（铅条分隔的绿玻璃，枝上镶着宝石色的圆玻璃），背后是一座彩色玻璃的穹顶，
// 那盏巨大的灯笼在穹顶外面：离它近的玻璃块透出最亮的颜色。冰面也是一块块铅条分隔的浅色玻璃，剖开的一面看得见冻在里面的光点。
// 点亮的枝是一块块亮起的染色玻璃，太阳透过它们，在冰面上投出彩色的光斑。
import * as THREE from 'three';
import { X, Y } from './geom.js';
import { ICE, DC, DR, TRUNK, TIERS, CANOPY, STAR_Y, CELLS, W } from './logic5.js';
import { buildLantern } from './world.js';
import { STAINED_GLSL } from './stained.js';

const U = 1 / 165;
const ICE_Y = Y(ICE), DOME_R = DR * U, FRONT_Z = .42, SLAB_BOT = Y(770);
const NN = 27;                      // 枝的数目
const rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hex = c => new THREE.Color(c);

// 每层树冠的玻璃颜色（深浅不同的绿），枝上宝石的颜色
const TIER_GREENS = [['#2f8a4e', '#46a060', '#1f6e44'], ['#287a52', '#3c9468', '#1c5e40'], ['#2e7a3e', '#4a9a4a', '#215c30'], ['#1f6a4e', '#358a62', '#18503c'], ['#2a6e3a', '#3f8848', '#1a4e2a']];
const JEWELS = ['#d8323c', '#f0b93a', '#3a6ee0', '#d8323c', '#e0702a', '#9a3ad8'];

// ---------- 树：用 Voronoi 切出玻璃块，每块归最近的一枝 ----------
function buildTreeTextures(nodes) {
  const PX = 2.4, x0 = TRUNK - 122, y0 = STAR_Y - 22, x1 = TRUNK + 122, y1 = ICE + 4;
  const w = Math.ceil((x1 - x0) * PX), h = Math.ceil((y1 - y0) * PX);
  const R = rng(51);
  const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
  const tierOf = (x, y) => { for (let i = CANOPY.length - 1; i >= 0; i--) if (inPoly(x, y, CANOPY[i])) return i; return -1; };
  // 种子：每一枝本身 + 每层若干块随机的玻璃
  const seeds = nodes.map((n, i) => ({ x: n.x, y: n.y, owner: i, tier: n.tier, jewel: true }));
  TIERS.forEach(([a, b, hw], ti) => {
    for (let k = 0; k < 26 + ti * 7; k++) {
      const v = R(), y = a + (b - a) * (.15 + .85 * Math.sqrt(v)), half = hw * (y - a) / (b - a), x = TRUNK + (R() * 2 - 1) * half * .95;
      if (tierOf(x, y) !== ti) continue;
      let best = 0, bd = 1e9; nodes.forEach((n, i) => { const d = Math.hypot(n.x - x, (n.y - y) * 1.3) + (n.tier === ti ? 0 : 40); if (d < bd) { bd = d; best = i; } });
      seeds.push({ x, y, owner: best, tier: ti, jewel: false, shade: (R() * 3) | 0 });
    }
  });
  // 每块玻璃自己的厚度、渐变方向
  seeds.forEach(s => { s.th = .7 + R() * .7; const a = R() * 6.283; s.gx = Math.cos(a) * .045; s.gy = Math.sin(a) * .045; });
  const vh = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return (vh(i, j) * (1 - u) + vh(i + 1, j) * u) * (1 - v) + (vh(i, j + 1) * (1 - u) + vh(i + 1, j + 1) * u) * v; };
  const bubbles = []; for (let k = 0; k < 160; k++) bubbles.push([x0 + R() * (x1 - x0), y0 + R() * (y1 - y0), .4 + R() * .7]);
  const col = canvasOf(w, h), cg = col.getContext('2d'), ci = cg.createImageData(w, h), cd = ci.data;
  const id = canvasOf(w, h), ig = id.getContext('2d'), ii = ig.createImageData(w, h), idd = ii.data;
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));      // 直接按 sRGB 取，别让 THREE.Color 转成线性
  const greens = TIER_GREENS.map(t => t.map(rgb)), jewels = JEWELS.map(rgb), trunkC = rgb('#8a5326'), trunkC2 = rgb('#a8682e');
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const x = x0 + px / PX, y = y0 + py / PX, o = (py * w + px) * 4;
    const ti = tierOf(x, y);
    const inTrunk = Math.abs(x - TRUNK) < 6.5 && y > 560 && y < ICE + 2;
    if (ti < 0 && !inTrunk) continue;
    let r, g, b, owner, dist, jewel = 0, th;
    if (ti >= 0) {
      // 最近和次近的种子（同一层的）
      let d1 = 1e9, d2 = 1e9, s1 = null;
      for (const s of seeds) { if (s.tier !== ti) continue; const d = Math.hypot(s.x - x, s.y - y); if (d < d1) { d2 = d1; d1 = d; s1 = s; } else if (d < d2) d2 = d; }
      owner = s1.owner;
      const edge = Math.min(...CANOPY[ti].map((p, i, a) => segD(x, y, p[0], p[1], a[(i + 1) % 3][0], a[(i + 1) % 3][1])));
      dist = Math.min((d2 - d1) / 2, edge - .1);                     // 到最近铅条中线的距离
      const n = nodes[s1.owner];
      if (s1.jewel && d1 < 4.2) { jewel = 1; dist = Math.min(dist, Math.abs(d1 - 4.2)); }
      const c = jewel ? jewels[s1.owner % jewels.length] : greens[ti][s1.shade || 0];
      // 吹制玻璃：厚薄不匀（越厚越深越浓），拉出来的条纹，零星气泡；宝石是凸的，中心薄、边厚
      th = jewel ? .6 + .9 * Math.min(1, d1 / 4.2) ** 2 - .35 * Math.max(0, 1 - Math.hypot(x - n.x + 1.3, y - n.y + 1.3) / 2)
        : s1.th + (x - s1.x) * s1.gx + (y - s1.y) * s1.gy + .5 * (vn(x * .08 + s1.x, y * .5) - .5) + .25 * (vn(x * .6, y * .14) - .5);
      th = Math.max(.75, 1 + (th - 1) * .4);
      [r, g, b] = c.map(v => 255 * Math.pow(v / 255, th));
      // 手绘的松针：一道道往上斜的短线，断断续续
      if (!jewel) { const ax = Math.abs(x - TRUNK), f = ((y - ax * .6) / 4.6) % 1, nn = vn(x * .5, y * .5);
        if ((f + 1) % 1 < .12 && nn > .58) { r *= .4; g *= .4; b *= .4; } }
      else { const q = Math.hypot(x - n.x - 1.1, y - n.y - 1.1); if (q < 2.4 && q > 1.9) { r *= .45; g *= .45; b *= .45; } }
      for (const [bx, by, br] of bubbles) { const q = Math.hypot(x - bx, y - by); if (q < br * 1.6) { const k = q < br ? 1.35 : .7; r *= k; g *= k; b *= k; } }
    } else {
      owner = 31; th = 1;
      [r, g, b] = (Math.floor(y / 9) % 2 ? trunkC : trunkC2);
      const fy = y - Math.floor(y / 9) * 9;
      dist = Math.min(Math.abs(x - TRUNK), Math.min(fy, 9 - fy), Math.abs(Math.abs(x - TRUNK) - 6.2));
      const k = .8 + .4 * vn(x * .3, y * .8); r *= k; g *= k; b *= k;
    }
    cd[o] = Math.min(255, r); cd[o + 1] = Math.min(255, g); cd[o + 2] = Math.min(255, b); cd[o + 3] = 255;
    idd[o] = owner * 8; idd[o + 1] = Math.min(255, Math.max(0, dist) * 40); idd[o + 2] = jewel * 255; idd[o + 3] = 255;
  }
  cg.putImageData(ci, 0, 0); ig.putImageData(ii, 0, 0);
  const tex = new THREE.CanvasTexture(col); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const idTex = new THREE.CanvasTexture(id); idTex.minFilter = idTex.magFilter = THREE.NearestFilter; idTex.generateMipmaps = false; idTex.colorSpace = THREE.NoColorSpace;
  return { tex, idTex, box: { x0, y0, x1, y1 } };
}

function buildTree(nodes) {
  const T = buildTreeTextures(nodes), b = T.box;
  const u = { map: { value: T.tex }, idMap: { value: T.idTex }, uLit: { value: new Float32Array(NN) }, uTrunk: { value: 0 }, uBack: { value: .2 }, uPulse: { value: 0 }, uInner: { value: new THREE.Vector2(25, 26) }, uTime: { value: 0 }, uSun: { value: new THREE.Vector2() } };
  const mat = new THREE.ShaderMaterial({
    transparent: true, uniforms: u, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec2 vD; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vD = vec2(w.x * 165.0 + 195.0, 470.0 - w.y * 165.0); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map, idMap; uniform float uLit[${NN}]; uniform float uTrunk, uBack, uPulse, uTime; uniform vec2 uInner, uSun; varying vec2 vUv; varying vec2 vD;
      void main(){
        vec4 c = texture2D(map, vUv); vec4 id = texture2D(idMap, vUv);
        if (c.a < .5) discard;
        int o = int(floor(id.r * 255.0 / 8.0 + .5));
        float lit = o < ${NN} ? uLit[min(o, ${NN - 1})] : (o == 31 ? uTrunk : 0.0);
        float dist = id.g * 255.0 / 40.0, jewel = id.b;
        float lead = 1.0 - smoothstep(.45, .7, dist);
        // 暗着的玻璃：背后是亮着的穹顶，透着一层深绿的光（离太阳越近越亮）
        float sunNear = exp(-pow(length(vD - uSun) / 260.0, 2.0));
        float flow = .8 + .4 * sin(uTime * .7 + vD.x * .05 - vD.y * .03);
        vec3 dark = c.rgb * (.2 + .32 * uBack + .32 * sunNear) * flow;
        // 亮起来的玻璃：灯从里面透出来，很亮、很饱满，宝石更亮，带一点闪烁
        float tw = .9 + .1 * sin(uTime * 3.0 + vD.x * .3 + vD.y * .2);
        vec3 glow = c.rgb * (2.0 + 1.6 * jewel) * tw;
        glow += vec3(1.0,.8,.5) * max(0.0, dot(glow, vec3(.3,.6,.1)) - .8) * .4;
        // 提示：最低的两处轻轻亮一下
        float hint = (o == int(uInner.x) || o == int(uInner.y)) ? uPulse * .9 * (.5 + .5 * sin(uTime * 6.0)) : 0.0;
        vec3 col = mix(dark, glow, lit) + c.rgb * hint * 2.0;
        col *= mix(.6, 1.0, smoothstep(.7, 1.5, dist));                  // 铅条边上的描影
        // 铅条：深色，亮起来的玻璃把光溢到铅条边上
        float lx = clamp(dist / .7, 0.0, 1.0);
        vec3 leadC = vec3(.01,.009,.008) + col * .35 * smoothstep(.3, 1.0, lx);
        col = mix(col, leadC, lead);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geo = new THREE.PlaneGeometry((b.x1 - b.x0) * U, (b.y1 - b.y0) * U);
  const m = new THREE.Mesh(geo, mat); m.position.set(X((b.x0 + b.x1) / 2), Y((b.y0 + b.y1) / 2), 0);
  return { mesh: m, u };
}

// ---------- 顶星：金色玻璃 ----------
function buildStar() {
  const c = canvasOf(256, 256), g = c.getContext('2d');
  const pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 46 : 112; pts.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r]); }
  for (let k = 0; k < 10; k++) {
    const p = pts[k], q = pts[(k + 1) % 10];
    g.beginPath(); g.moveTo(128, 128); g.lineTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.closePath();
    g.fillStyle = k % 2 ? '#f6cf5a' : '#e0a032'; g.fill(); g.strokeStyle = '#120c06'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
  }
  g.beginPath(); g.arc(128, 128, 18, 0, 7); g.fillStyle = '#fff0c0'; g.fill(); g.lineWidth = 5; g.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const u = { map: { value: tex }, uLit: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.2, .2), new THREE.ShaderMaterial({
    transparent: true, uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uLit; varying vec2 vUv;
      void main(){ vec4 c = texture2D(map, vUv); if (c.a < .5) discard; vec3 col = c.rgb * (.16 + 1.2 * uLit); gl_FragColor = vec4(1.0 - exp(-col * 1.3), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  m.position.set(X(TRUNK), Y(STAR_Y), .004);
  return { mesh: m, u };
}

// ---------- 鹿：琥珀色的玻璃小鹿 ----------
function buildDeer() {
  const S = 10, c = canvasOf(48 * S, 52 * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(20, 50); g.lineJoin = 'round'; g.lineCap = 'round';
  const piece = (fill, path) => { g.beginPath(); path(); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = '#120c06'; g.lineWidth = 1.1; g.stroke(); };
  piece('#c07a32', () => { g.moveTo(-14, -16); g.bezierCurveTo(-15, -22, -8, -24, 0, -23); g.lineTo(6, -23); g.lineTo(4, -12); g.bezierCurveTo(-4, -11.5, -14, -11, -14, -16); });
  piece('#d8943e', () => { g.moveTo(6, -23); g.bezierCurveTo(9, -24, 11, -26, 12, -29); g.lineTo(17, -22); g.bezierCurveTo(14, -18, 12, -14, 4, -12); });
  piece('#a8622a', () => { g.moveTo(12, -29); g.lineTo(13, -33); g.bezierCurveTo(14, -36, 17, -37, 19, -35.5); g.lineTo(23.5, -33); g.bezierCurveTo(24.5, -32, 23.5, -30.5, 22, -30.8); g.lineTo(18, -31); g.lineTo(17, -22); });
  piece('#f0e0c0', () => { g.moveTo(-14, -18); g.quadraticCurveTo(-18, -20, -17.5, -23); g.quadraticCurveTo(-15, -21, -13, -20); });
  [[-10, '#8a4e22'], [-6.5, '#a8622a'], [5, '#8a4e22'], [8.5, '#a8622a']].forEach(([x, f]) => piece(f, () => { g.moveTo(x - 1.6, -14); g.lineTo(x + 1.6, -14); g.lineTo(x + 1, -1); g.lineTo(x - 1, -1); }));
  g.strokeStyle = '#120c06'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(17.5, -36); g.quadraticCurveTo(16, -42, 13, -47); g.moveTo(16, -41.5); g.quadraticCurveTo(12, -42, 10.5, -44.5); g.moveTo(19, -36); g.quadraticCurveTo(21, -42, 24, -46); g.moveTo(20.6, -41.5); g.quadraticCurveTo(24, -41, 26, -43); g.stroke();
  g.strokeStyle = '#e8c070'; g.lineWidth = .8; g.stroke();
  g.beginPath(); g.arc(19.6, -33.6, 1, 0, 7); g.fillStyle = '#120c06'; g.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const u = { map: { value: tex }, uB: { value: .5 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(48 * U * .9, 52 * U * .9), new THREE.ShaderMaterial({
    transparent: true, uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uB; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); if (c.a < .5) discard; vec3 col = c.rgb * uB; gl_FragColor = vec4(1.0 - exp(-col * 1.3), 1.0);
      #include <colorspace_fragment>
    }`,
  }));
  m.geometry.translate((24 - 20) * U * .9, (26 - 0) * U * .9 - 2 * U, 0);
  m.position.set(X(120), ICE_Y, .12);
  return { mesh: m, u };
}

// ---------- 穹顶：一座彩色玻璃的圆顶（只有后半个），太阳那边的玻璃最亮 ----------
function buildDome() {
  const geo = new THREE.SphereGeometry(DOME_R, 96, 48, Math.PI, Math.PI, 0, Math.PI / 2);
  const u = { uSun: { value: new THREE.Vector3(0, 1, -.3) }, uTime: { value: 0 }, uAll: { value: 0 }, uLead: { value: 1 } };
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uSun; uniform float uTime, uAll, uLead; varying vec3 vP;
      ${STAINED_GLSL}
      void main(){
        vec3 d = normalize(vP);
        float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, -d.z);          // az：正后方为 0，左右 ±π/2
        vec3 glass; float paint, ld, iron, pid;
        stainedAt(az, el, glass, paint, ld, iron, pid);
        // 气泡和杂质
        vec2 bp = vec2(az * 260.0, el * 260.0), bi = floor(bp); float bub = step(.97, h(bi + 4.1)) * smoothstep(.22, .08, length(fract(bp) - .5 - (vec2(h(bi), h(bi + 9.0)) - .5) * .4));
        // 光：灯笼那一侧像炭火一样亮，其他地方是深沉的暗色；光在玻璃后面慢慢晃
        float t = max(dot(d, normalize(uSun)), 0.0);
        float flow = .8 + .4 * n2(vec2(az * 5.0 + uTime * .2, el * 5.0 - uTime * .13));
        float I = (.2 + .5 * pow(t, 4.0) + .6 * pow(t, 18.0) + uAll * 1.1) * (.8 + .4 * h(vec2(pid, 5.0))) * flow;
        vec3 col = glass * I * 1.1 * (1.0 + bub * .5);
        col += vec3(1.0,.5,.18) * pow(t, 24.0) * .18;                          // 灯在玻璃后面：一团暖色的光晕，不发白
        // 手绘的暗线、铅条边上的描影
        col *= 1.0 - .8 * clamp(paint, 0.0, 1.0);
        float leadW = .0042, ironW = .0105;
        col *= mix(.55, 1.0, smoothstep(leadW, leadW * 2.6, ld));
        // 铅条和铁框：黑的；亮处玻璃的光晕进来，铅条看着变细
        float isLead = max(1.0 - smoothstep(leadW * .7, leadW, ld), 1.0 - smoothstep(ironW * .8, ironW, iron));
        float bleed = smoothstep(.6, 2.5, I);
        vec3 leadC = vec3(.006,.005,.005) + glass * I * .6 * bleed;
        col = mix(col, leadC, isLead * uLead);
        col *= .55 + .45 * smoothstep(0.0, .2, el);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.position.set(X(DC.x), ICE_Y, 0);
  return { mesh: m, u };
}

// ---------- 冰：顶面（铅条分隔的浅色玻璃）+ 剖开的正面 ----------
function iceShaderBits() {
  return `
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    // 不规则的玻璃块（Voronoi），返回 (到边的距离, 块的随机数)
    vec2 vor(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; float k = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h(i + g), h(i + g + 17.3)) * .8 + .1; float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; k = h(i + g + 3.7); } else if (d < d2) d2 = d; }
      return vec2(d2 - d1, k); }
    vec3 icePal(float k){ return k < .4 ? vec3(.62,.78,.9) : k < .7 ? vec3(.72,.86,.94) : k < .88 ? vec3(.5,.7,.86) : vec3(.66,.84,.82); }`;
}
function buildIce() {
  const dataTex = new THREE.DataTexture(new Uint8Array(128 * 4), 128, 1, THREE.RGBAFormat); dataTex.needsUpdate = true;
  const pools = Array.from({ length: NN }, () => new THREE.Vector4()), poolC = Array.from({ length: NN }, () => new THREE.Color());
  const u = { uCells: { value: dataTex }, uSpot: { value: new THREE.Vector3(0, 0, 0) }, uPools: { value: pools }, uPoolC: { value: poolC }, uTime: { value: 0 }, uSun: { value: new THREE.Vector2() }, uRoot: { value: 0 }, uAll: { value: 0 } };
  const top = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.6, 1, 1), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uCells; uniform vec3 uSpot; uniform vec4 uPools[${NN}]; uniform vec3 uPoolC[${NN}]; uniform float uTime, uRoot, uAll; uniform vec2 uSun; varying vec3 vW;
      ${iceShaderBits()}
      void main(){
        float dx = vW.x * 165.0 + 195.0, z = vW.z;
        vec2 v = vor(vec2(dx * .035, z * 5.0));
        vec3 base = pow(icePal(v.y), vec3(2.2)) * (.9 + .15 * n2(vec2(dx * .3, z * 40.0)));
        float lead = 1.0 - smoothstep(.025, .05, v.x);
        // 冰面整体只被穹顶照得淡淡的；太阳那一侧亮一点
        float amb = .2 + .25 * exp(-pow((dx - uSun.x) / 220.0, 2.0)) + uAll * .6;
        vec3 col = base * amb;
        // 穹顶的彩色玻璃把颜色投在冰面上：一片片柔和的彩光，慢慢晃
        // 穹顶的彩色玻璃把颜色柔柔地洒在冰面上：大片模糊的蓝，夹着几团红和金，慢慢晃
        vec2 cq = vec2(dx * .012 + uTime * .02, z * 1.3 - uTime * .015);
        float m1 = n2(cq), m2 = n2(cq * 1.7 + 5.0);
        vec3 cc = mix(vec3(.08,.22,1.0), vec3(1.0,.1,.12), smoothstep(.55, .75, m1));
        cc = mix(cc, vec3(1.0,.62,.15), smoothstep(.62, .8, m2) * .8);
        float castA = (.4 + .6 * exp(-pow((dx - uSun.x) / 240.0, 2.0))) * smoothstep(.5, -1.2, z) * (.5 + .5 * n2(cq * 3.0));
        col += cc * castA * (.16 + uAll * .45);
        // 光滑的冰面映着穹顶：远处泛一层深蓝的反光，太阳那边一道暖的反光
        col += vec3(.02,.05,.16) * smoothstep(-.2, -2.0, z) + vec3(1.0,.7,.35) * .12 * exp(-pow((dx - uSun.x) / 70.0, 2.0)) * smoothstep(.4, -1.5, z);
        // 透镜聚出来的光斑（暖白，中间最亮）
        float sd = length(vec2((dx - uSpot.x) / 26.0, z / .16));
        col += vec3(1.0,.85,.6) * uSpot.z * (exp(-sd * sd * 1.6) * 1.8 + exp(-sd * sd * .25) * .25);
        // 点亮的枝在冰面上投下的彩色光斑
        for (int i = 0; i < ${NN}; i++) { vec4 p = uPools[i]; if (p.w <= 0.0) continue; float d = length(vec2((dx - p.x) / p.z, (z - p.y) / .22)); col += uPoolC[i] * p.w * exp(-d * d * 1.4) * 1.3 * base; }
        // 树根下的暖光
        float rd = length(vec2((dx - ${TRUNK}.0) / 30.0, z / .14)); col += vec3(1.0,.45,.2) * uRoot * exp(-rd * rd) * 1.2;
        // 化开的洞：靠近正面的一条（冰下的光点就在这一层）
        vec4 cell = texture2D(uCells, vec2(clamp(dx / 4.0, 0.0, 97.0) / 128.0 + .5 / 128.0, .5));
        float nearFront = smoothstep(.34, .2, abs(z - .02));
        float heat = cell.r * nearFront;
        col += vec3(1.0,.55,.25) * heat * .5;
        float hole = cell.g * smoothstep(.18, .1, abs(z - .02));
        col = mix(col, vec3(.02,.05,.09) + vec3(.1,.16,.22) * (.5 + .5 * sin(dx * .6 + uTime * 2.0)) * .3, hole);
        col = mix(col, vec3(.03,.035,.045), lead * (1.0 - hole));
        // 远处（靠穹顶脚下）暗下去
        col *= .45 + .55 * smoothstep(-2.0, -.3, z);
        gl_FragColor = vec4(1.0 - exp(-col * 1.3), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  top.rotation.x = -Math.PI / 2; top.position.set(X(DC.x), ICE_Y, -.88);
  // 剖开的正面：半透明的冰，看得见里面冻着的光点
  const fu = { uCells: { value: dataTex }, uTime: { value: 0 }, uAll: { value: 0 } };
  const front = new THREE.Mesh(new THREE.PlaneGeometry(7, ICE_Y - SLAB_BOT), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: fu,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uCells; uniform float uTime, uAll; varying vec3 vW;
      ${iceShaderBits()}
      void main(){
        float dx = vW.x * 165.0 + 195.0, dy = 470.0 - vW.y * 165.0;
        vec2 v = vor(vec2(dx * .06, dy * .06));
        float lead = 1.0 - smoothstep(.03, .07, v.x);
        float depth = clamp((dy - ${ICE}.0) / 130.0, 0.0, 1.0);
        vec3 col = mix(vec3(.18,.4,.62), vec3(.015,.035,.09), depth) * (.3 + uAll * .4) * (.85 + .3 * v.y);
        float a = mix(.32, .7, depth);
        // 顶上一条亮边（冰面的厚度）
        float lip = smoothstep(6.0, 0.0, dy - ${ICE}.0);
        col += vec3(.55,.75,.95) * lip * .35; a = max(a, lip * .8);
        vec4 cell = texture2D(uCells, vec2(clamp(dx / 4.0, 0.0, 97.0) / 128.0 + .5 / 128.0, .5));
        col = mix(col, vec3(.02,.05,.09), cell.g * lip);
        col = mix(col, vec3(.03,.035,.045), lead); a = max(a, lead * .9);
        gl_FragColor = vec4(1.0 - exp(-col * 1.3), a);
        #include <colorspace_fragment>
      }`,
  }));
  front.position.set(X(DC.x), (ICE_Y + SLAB_BOT) / 2, FRONT_Z);
  front.renderOrder = 3;
  return { top, front, u, fu, dataTex };
}

// ---------- 光点：一个 Points 池，画冰下的光、浮着的光、飞的光、路线、会点亮的圈、枝的光晕、火 ----------
function buildSparks(max = 900) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), size = new Float32Array(max), col = new Float32Array(max * 4), kind = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4)); geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  const u = { uScale: { value: 400 } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `attribute float aSize, aKind; attribute vec4 aCol; uniform float uScale; varying vec4 vC; varying float vK;
      void main(){ vC = aCol; vK = aKind; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / -mv.z; }`,
    fragmentShader: `varying vec4 vC; varying float vK;
      void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
        float a = vK < .5 ? exp(-r * r * 5.0) + smoothstep(.22, .0, r) * .8 : smoothstep(.12, .0, abs(r - .78));
        if (a < .003) discard; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0); }`,
  }));
  pts.frustumCulled = false; pts.renderOrder = 5;
  let n = 0;
  return {
    pts, u,
    begin() { n = 0; },
    add(x, y, z, s, r, g, b, a, k = 0) { if (n >= max) return; pos.set([x, y, z], n * 3); size[n] = s; col.set([r, g, b, a], n * 4); kind[n] = k; n++; },
    end() { geo.setDrawRange(0, n); ['position', 'aSize', 'aCol', 'aKind'].forEach(k => { geo.attributes[k].needsUpdate = true; }); },
  };
}

export function buildDio5(lg) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05060a);
  const group = new THREE.Group(); scene.add(group);
  const dome = buildDome(); group.add(dome.mesh);
  const ice = buildIce(); group.add(ice.top); group.add(ice.front);
  const tree = buildTree(lg.nodes); group.add(tree.mesh);
  const star = buildStar(); group.add(star.mesh);
  const deer = buildDeer(); group.add(deer.mesh);
  const sparks = buildSparks(); group.add(sparks.pts);
  // 光束：从穹顶的入射处聚向冰面上的光斑
  const beamU = { uA: { value: 0 } };
  const beamGeo = new THREE.BufferGeometry(); beamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); beamGeo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array([0, 0, 1]), 1)); beamGeo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array([-1, 1, 0]), 1));
  const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: beamU,
    vertexShader: 'attribute float aT, aS; varying float vT, vS; void main(){ vT = aT; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uA; varying float vT, vS; void main(){ float s = vS / max(1.0 - vT, .001); float a = uA * (1.0 - s * s) * (.25 + .75 * vT); gl_FragColor = vec4(vec3(1.0,.8,.5) * a * .45, 1.0); }',
  }));
  beam.frustumCulled = false; beam.renderOrder = 4; group.add(beam);
  // 灯笼：在穹顶外面，很大
  const lantern = buildLantern(); lantern.group.scale.setScalar(3.2); group.add(lantern.group);
  lantern.light.intensity = 3; lantern.light.distance = 12;
  // 灯笼在穹顶后面：隔着彩色玻璃看不见它的形状，只透出一团暖色的光晕
  lantern.group.traverse(o => {
    if (!o.isMesh) return;
    if (o !== lantern.halo) { o.visible = false; return; }
    o.material = o.material.clone(); o.material.depthTest = false; o.renderOrder = -1;   // 先画：穿过穹顶，但被树挡住
  });
  lantern.halo.scale.setScalar(2.0);
  group.add(new THREE.AmbientLight(0x404858, .6));
  const sunV = new THREE.Vector3(), tmp = new THREE.Vector3();

  // 每枝在冰面上的彩色光斑：太阳 → 枝 → 冰面
  const jewelC = JEWELS.map(c => new THREE.Color(c)), greenC = TIER_GREENS.map(t => new THREE.Color(t[1]));
  function update(dt, t, { all = 0, hint = 0 } = {}) {
    const S = lg.S;
    const [sx, sy] = lg.sunPos();
    // 灯笼在穹顶外：方向跟着太阳，往后放一点，隔着玻璃
    tmp.set(X(sx) - X(DC.x), Y(sy) - ICE_Y, 0).normalize(); tmp.z = -1.4; tmp.normalize().multiplyScalar(DOME_R + .5);
    lantern.group.position.set(X(DC.x) + tmp.x, ICE_Y + tmp.y, tmp.z);
    lantern.flame.material.uniforms.uTime.value = t; lantern.flame.material.uniforms.uLit.value = 1; lantern.halo.material.uniforms.uA.value = .95;
    sunV.copy(tmp).normalize();
    dome.u.uSun.value.copy(sunV); dome.u.uTime.value = t; dome.u.uAll.value = all;
    // 树
    lg.nodes.forEach((n, i) => { tree.u.uLit.value[i] = n.lit; });
    tree.u.uTrunk.value = S.phase === 'play' ? 0 : Math.min(1, S.rootT / 2.2);
    tree.u.uTime.value = t; tree.u.uPulse.value = Math.max(S.innerPulse, hint); tree.u.uSun.value.set(sx, sy); tree.u.uBack.value = .2 + all;
    star.u.uLit.value = S.starLit;
    deer.u.uB.value = .45 + .5 * Math.min(1, lg.nodes.filter(n => n.lit > 0).length / 10) + all * .4;
    // 冰
    const d = ice.dataTex.image.data;
    for (let k = 0; k < CELLS; k++) { d[k * 4] = Math.min(255, lg.heat[k] * 255); d[k * 4 + 1] = lg.open[k] * 255; }
    ice.dataTex.needsUpdate = true;
    ice.u.uSpot.value.set(lg.spotX(), 0, S.blocked || S.phase !== 'play' ? 0 : 1 + S.pulse * .5);
    ice.u.uSun.value.set(sx, sy); ice.u.uTime.value = t; ice.u.uRoot.value = S.phase === 'play' ? 0 : Math.min(1, S.rootT / 2); ice.u.uAll.value = all;
    ice.fu.uTime.value = t; ice.fu.uAll.value = all;
    lg.nodes.forEach((n, i) => {
      const p = ice.u.uPools.value[i];
      if (n.lit <= 0 || n.y >= sy - 1) { p.w = 0; return; }
      const k = (ICE - n.y) / (n.y - sy), px = n.x + (n.x - sx) * k;          // 太阳穿过这枝落到冰面上的位置
      p.set(px, -.15 - (i % 5) * .12, 14 + (ICE - n.y) * .12, n.lit * (.6 + .4 * Math.sin(t * 2 + i)));
      ice.u.uPoolC.value[i].copy(n.tier === 4 && n.inner ? jewelC[i % jewelC.length] : (i % 3 === 0 ? jewelC[i % jewelC.length] : greenC[n.tier]));
    });
    // 光束
    const [ex, ey] = lg.entry(), spx = lg.spotX();
    const a = Math.atan2(ey - ICE, ex - spx), wpx = 30;
    const bp = beamGeo.attributes.position.array;
    bp.set([X(ex - Math.sin(a) * wpx), Y(ey + Math.cos(a) * wpx), -.02, X(ex + Math.sin(a) * wpx), Y(ey - Math.cos(a) * wpx), -.02, X(spx), ICE_Y, -.02]);
    beamGeo.attributes.position.needsUpdate = true;
    beamU.uA.value = S.phase !== 'play' ? 0 : S.blocked ? .15 : .8 + S.pulse * .4;
    // 光点
    sparks.begin();
    const Z0 = .02;
    lg.embers.forEach(e => { const s = e.kind === 'star' ? .08 : .055, f = .55 + .25 * Math.sin(t * 2 + e.id) + S.pulse * .4; sparks.add(X(e.x), Y(e.y), Z0, s, 1, .78, .45, f); });
    const hov = lg.floats.filter(f => f.st === 'hover');
    lg.floats.forEach(f => { const b = f.st === 'hover' ? Math.sin(t * 3 + f.x) * 1.5 : 0; sparks.add(X(f.x), Y(f.y + b), Z0, .11, 1, .86, .55, 1); sparks.add(X(f.x), Y(f.y + b), Z0, .035, 1, 1, .9, 1); });
    if (hov.length && S.phase === 'play') {
      const al = S.dragging ? .9 : .4 + .2 * Math.sin(t * 2.5);
      const rings = new Set();
      hov.forEach(f => {
        const [qx, qy, hits] = lg.trace(f.x, f.y), L = Math.hypot(qx - f.x, qy - f.y);
        for (let s = 10; s < L; s += 9) { const u2 = s / L; sparks.add(X(f.x + (qx - f.x) * u2), Y(f.y + (qy - f.y) * u2), Z0, .022, 1, .85, .55, al * .8); }
        hits.forEach(n => rings.add(n));
      });
      rings.forEach(n => sparks.add(X(n.x), Y(n.y), .01, .1 + Math.sin(t * 6) * .01, 1, .9, .6, al, 1));
    }
    // 点亮的枝：一团柔光
    lg.nodes.forEach((n, i) => { if (n.lit > 0) { const c = n.inner ? jewelC[i % jewelC.length] : (i % 3 === 0 ? jewelC[i % jewelC.length] : greenC[n.tier]); sparks.add(X(n.x), Y(n.y), .01, .16 * n.lit, c.r * .8 + .2, c.g * .8 + .2, c.b * .8 + .2, .5 * n.lit); } });
    if (S.flame) { sparks.add(X(TRUNK), Y(S.flame.y), .02, .3, 1, .5, .25, 1); sparks.add(X(TRUNK), Y(S.flame.y), .02, .08, 1, .95, .8, 1); }
    // 树根下最后一颗光
    sparks.add(X(TRUNK), Y(ICE + 18), Z0, .12, 1, .45, .25, .6 + (S.phase === 'root' ? Math.min(1, S.rootT / 2) * .6 : 0));
    if (S.starLit > 0) sparks.add(X(TRUNK), Y(STAR_Y), .02, .26 + .1 * S.starLit, 1, .6, .22, S.starLit * .5);
    sparks.end();
  }

  return { scene, group, update, sparks, lantern, dome, tree, ice };
}
