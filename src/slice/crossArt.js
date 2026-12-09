// 第 5 关（交叉成形 · 叠树）的画面零件：彩色玻璃罩、剪影窗、雪里的光道、玻璃树冠和星。
// 规则在 logicX.js；这里只管长什么样。所有着色器输出线性 HDR，交给泛光和 OutputPass。
// 玻璃罩上除了那几扇剪影窗，没有任何别的图形：钴蓝碎块、铁框、红珠带，顶上一朵玫瑰窗——图形只出现在能用的窗上。
import * as THREE from 'three';
import { STAINED_GLSL } from './stained.js';
import { SHAPES } from './logicX.js';

const TAIL = `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>`;
const V = a => new THREE.Vector3(a[0], a[1], a[2]);

// ---------- 玻璃罩：后半个是彩色玻璃（背景），前半个是透明的菱格旧玻璃（镜头从这里看进去） ----------
export function buildDome(windows, winR) {
  const u = {
    uLamp: { value: new THREE.Vector3(0, .3, -1) }, uTime: { value: 0 }, uAll: { value: 0 },
    uRipP: { value: new THREE.Vector3(0, 0, 1) }, uRipT: { value: -1 },     // 鹿穿过玻璃时荡开的一圈
    uWin: { value: windows.map(w => new THREE.Vector4(...V(w.c).normalize().toArray(), Math.cos(winR(w)))) },
  };
  const back = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64, Math.PI, Math.PI, 0, Math.PI / 2), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uLamp; uniform float uTime, uAll; uniform vec4 uWin[${windows.length}]; varying vec3 vP;
      ${STAINED_GLSL}
      void main(){
        vec3 d = normalize(vP);
        // 剪影窗的位置挖空（窗自己画），窗外一圈粗铅框
        float ring = 1.0;
        for (int i = 0; i < ${windows.length}; i++) { float c = dot(d, uWin[i].xyz); if (c > uWin[i].w) discard; ring = min(ring, (uWin[i].w - c) * 60.0); }
        float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, -d.z), cw = cos(el);
        float fwEl = max(fwidth(el), 1e-5), fwG = 40.0 * (fwEl + fwidth(d.x) + fwidth(d.z));   // 屏幕上一个像素跨多少：放在分支外面算（分支里求导不可靠）
        vec3 glass; float paint = 0.0, ld = 1.0, iron = 1.0, pid = 0.0;
        if (el > 1.16) stainedAt(az, el, glass, paint, ld, iron, pid);          // 顶上一朵玫瑰窗
        else {
          float S = .075;
          vec4 v = vor(vec2(az * cw, el) / S); pid = v.y * 50.0; ld = v.x * S;
          float cid = v.y < .8 ? 0.0 : v.y < .9 ? 1.0 : v.y < .96 ? 6.0 : 2.0;    // 钴蓝为主
          if (el < .1 || (el > .62 && el < .68)) cid = v.y < .85 ? 2.0 : 4.0;      // 红带子
          iron = min(min(abs(el - .1), abs(el - .62)), min(abs(el - .68), abs(1.16 - el)));
          float seg = 3.14159 / 6.0, fu = fract((az + 1.5708) / seg); iron = min(iron, min(fu, 1.0 - fu) * seg * cw);
          // 业主（2026-12-09 精致化）：远看（手机竖屏、开场）每块玻璃只有几个像素，各块随机的深浅和细细的彩绘斜纹混成一片噪点。
          // 按一块玻璃在屏幕上有多大来收：小到看不清时，各块深浅往平均值靠，斜纹淡掉；近看照旧
          float cellPx = S / fwEl, clear_ = smoothstep(5.0, 14.0, cellPx);
          float dens = .8 + .45 * mix(.5, h(vec2(pid, 1.0)), clear_) + .6 * dot(v.zw, vec2(.6, .8)) * mix(.4, 1.0, clear_) + .3 * (n2(vec2(az * 60.0 + pid, el * 12.0)) - .5) * clear_;
          glass = pow(pal(cid), vec3(2.2 * max(dens, .45)));
          vec2 g = vec2(az * cw, el) * 40.0;
          paint = .3 * (step(abs(fract(g.x + g.y) - .5), .03) + step(abs(fract(g.x - g.y) - .5), .03)) * smoothstep(.12, .05, fwG);
          ld = mix(.5 * S, ld, smoothstep(3.0, 7.0, cellPx));   // 铅条细到不足一个像素时也淡掉，免得变成一片碎点
        }
        // 光：灯那一侧的玻璃亮，像炭火；别处深沉；灯本身只透出一团光晕，不透出形状，不发白
        float t = max(dot(d, normalize(uLamp)), 0.0);
        float flow = .85 + .3 * n2(vec2(az * 5.0 + uTime * .2, el * 5.0 - uTime * .13));
        float I = (.16 + .45 * pow(t, 4.0) + .6 * pow(t, 16.0) + uAll * .9) * (.8 + .4 * (el > 1.16 ? h(vec2(pid, 5.0)) : mix(.5, h(vec2(pid, 5.0)), smoothstep(5.0, 14.0, .075 / fwEl)))) * flow;
        vec3 col = glass * I;
        col += vec3(1.0, .5, .18) * pow(t, 30.0) * .16;
        col *= 1.0 - .8 * clamp(paint, 0.0, 1.0);
        float leadW = .004, ironW = .009;
        float isLead = max(max(1.0 - smoothstep(leadW * .7, leadW, ld), 1.0 - smoothstep(ironW * .8, ironW, iron)), 1.0 - smoothstep(.5, 1.0, ring));
        col = mix(col, vec3(.006, .005, .005) + glass * I * .4 * smoothstep(.6, 2.0, I), isLead);
        if (gl_FrontFacing) col = col * .12 + vec3(.01, .012, .02);           // 从外面看是暗的
        col *= .6 + .4 * smoothstep(0.0, .15, el);
        gl_FragColor = vec4(col, 1.0);${TAIL}
      }`,
  }));
  // 前半个：透明的菱格旧玻璃，只看得见铅条和一点反光
  const front = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48, 0, Math.PI, 0, Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec3 vP, vV; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vV = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uLamp, uRipP; uniform float uAll, uRipT; varying vec3 vP, vV;
      void main(){
        vec3 d = normalize(vP);
        float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, d.z), cw = cos(el);
        vec2 g = vec2(az * cw * 9.0, el * 12.0);
        float a1 = abs(fract(g.x + g.y) - .5), a2 = abs(fract(g.x - g.y) - .5);
        float lead = 1.0 - smoothstep(.43, .47, max(a1, a2));
        float fres = pow(1.0 - abs(dot(normalize(vV), d)), 3.0);
        vec3 col = vec3(.5, .6, .75) * (.02 + .25 * fres) + vec3(1.0, .7, .4) * uAll * .05;
        float a = .03 + .25 * fres + lead * .45;
        if (uRipT >= 0.0) {
          float rd = acos(clamp(dot(d, uRipP), -1.0, 1.0)), rr = .03 + uRipT * .5;
          float ring = exp(-pow((rd - rr) * 26.0, 2.0)) * exp(-uRipT * 2.4) + exp(-pow((rd - rr * .55) * 34.0, 2.0)) * exp(-uRipT * 3.5) * .5;
          col += vec3(.8, .9, 1.0) * ring * .7; a += ring * .35;
        }
        gl_FragColor = vec4(mix(col, vec3(.015), lead), a);${TAIL}
      }`,
  }));
  front.renderOrder = 5;
  return { back, front, u };
}

// ---------- 剪影窗：一扇圆窗，钴蓝碎块的底，中间一块浅色的图形；灯在它后面时，图形亮起来 ----------
export function buildWindow(w, VS) {
  const polys = SHAPES[w.shape];
  const pts = []; const starts = [];
  polys.forEach(p => { starts.push(pts.length); p.forEach(q => pts.push(new THREE.Vector2(q[0], q[1]))); });
  while (pts.length < 32) pts.push(new THREE.Vector2());
  const n0 = polys[0].length, n1 = polys[1] ? polys[1].length : 0;
  const u = { uI: { value: .3 }, uCol: { value: new THREE.Color(...w.col) }, uPts: { value: pts }, uTime: { value: 0 }, uThin: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy / ' + VS.toFixed(5) + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uI, uTime, uThin; uniform vec3 uCol; uniform vec2 uPts[32]; varying vec2 vUv;
      ${STAINED_GLSL}
      float segD(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * t); }
      void poly(vec2 p, int s, int n, inout bool inside, inout float ed){
        bool c = false;
        for (int i = 0; i < 32; i++) { if (i >= n) break; int j = i == 0 ? n - 1 : i - 1; vec2 a = uPts[s + i], b = uPts[s + j];
          if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
          ed = min(ed, segD(p, a, b)); }
        if (c) inside = true;
      }
      void main(){
        float r = length(vUv); if (r > 1.35) discard;
        bool inside = false; float ed = 9.0;
        poly(vUv, 0, ${n0}, inside, ed);
        ${n1 ? `poly(vUv, ${n0}, ${n1}, inside, ed);` : ''}
        vec4 v = vor(vUv * (inside ? 3.2 : 7.0));
        vec3 glass; float I;
        if (inside) {
          // 图形：浅色的罐料玻璃，偏这扇窗的颜色
          glass = mix(vec3(1.0, .93, .78), uCol, .35) * (.85 + .3 * v.y);
          I = .25 + uI * 2.4;
        } else {
          glass = pow(v.y < .85 ? vec3(.10,.24,.80) : vec3(.55,.12,.40), vec3(2.2 * (.8 + .5 * v.y)));
          I = .25 + uI * .9;
        }
        vec3 col = glass * I;
        float lead = max(1.0 - smoothstep(.035, .06, ed), 1.0 - smoothstep(.025, .05, v.x / (inside ? 3.2 : 7.0) * 3.0));
        lead = max(lead, smoothstep(1.24, 1.3, r));
        col = mix(col, vec3(.006) + glass * I * .3, lead);
        gl_FragColor = vec4(col, 1.0 - uThin * .85);${TAIL}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(VS * 1.35, 64), mat);
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(w.right), V(w.up), V(w.a).negate()));
  mesh.position.copy(V(w.c)).addScaledVector(V(w.a), .002);
  mesh.renderOrder = 2;
  return { mesh, u };
}

// ---------- 雪里的光道：从窗出发、沿着光散开的一根"剪影管子"，加法混合，出了罩子就淡掉 ----------
export function buildShaft() {
  const u = { uCol: { value: new THREE.Color(1, 1, 1) }, uA: { value: 0 }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'attribute float aT; varying float vT; varying vec3 vW; void main(){ vT = aT; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uCol; uniform float uA, uTime; varying float vT; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        float inside = (1.0 - smoothstep(.9, .99, length(vW))) * smoothstep(0.0, .03, vW.y);
        float shimmer = .8 + .2 * sin(vW.x * 30.0 + vW.y * 21.0 + uTime * 2.0);
        float a = uA * inside * (1.0 - vT * .75) * shimmer;
        gl_FragColor = vec4(uCol * a * .09, 1.0);${TAIL}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; mesh.renderOrder = 3;
  // 按一条光道 {w, d} 重新造管子
  function set(b) {
    if (!b) { u.uA.value = 0; return; }
    const w = b.w, L = V(w.c).addScaledVector(V(w.a), -b.d), pos = [], ts = [];
    const reach = b.d + 2.1;
    SHAPES[w.shape].forEach(poly => {
      const ring = poly.map(([pu, pv]) => V(w.c).addScaledVector(V(w.right), pu * w.s).addScaledVector(V(w.up), pv * w.s));
      for (let i = 0; i < ring.length; i++) {
        const a0 = ring[i], b0 = ring[(i + 1) % ring.length];
        const a1 = L.clone().addScaledVector(a0.clone().sub(L), reach / b.d), b1 = L.clone().addScaledVector(b0.clone().sub(L), reach / b.d);
        pos.push(...a0.toArray(), ...b0.toArray(), ...b1.toArray(), ...a0.toArray(), ...b1.toArray(), ...a1.toArray());
        ts.push(0, 0, 1, 0, 1, 1);
      }
    });
    mesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1));
    mesh.geometry = g;
    u.uCol.value.setRGB(...w.col);
  }
  return { mesh, u, set };
}

// ---------- 结出来的玻璃：手工做形的树冠和星，彩色玻璃碎块、铅条，从碎块一块块亮起来 ----------
const GLASS_FS = `uniform float uForm, uGlow, uKind, uTime; uniform vec3 uLamp; varying vec3 vW, vL;
  ${STAINED_GLSL}
  void main(){
    vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
    vec2 t2 = normalize(vec2(-n.z, n.x) + 1e-4);
    vec2 uv = vec2(dot(vL.xz, t2), vL.y + abs(n.y) * dot(vL.xz, vec2(.7, .7))) * (uKind > .5 ? 34.0 : 15.0);
    vec4 v = vor(uv); float k = v.y;
    vec3 base;
    if (uKind < .5) base = k < .5 ? vec3(.16,.62,.30) : k < .78 ? vec3(.10,.46,.24) : k < .88 ? vec3(.34,.74,.36) : k < .95 ? vec3(1.0,.70,.16) : vec3(.86,.08,.10);
    else base = k < .65 ? vec3(1.0,.72,.2) : vec3(1.0,.86,.48);
    float dens = .8 + .4 * h(vec2(k * 50.0, 1.0)) + .5 * dot(v.zw, vec2(.7, .7));
    vec3 glass = pow(base, vec3(2.2 * max(dens, .5)));
    float lit = pow(max(dot(n, normalize(uLamp)), dot(-n, normalize(uLamp))) * .5 + .5, 2.0);
    float I = .35 + .8 * lit + uGlow * 1.8;
    vec3 col = glass * I * 1.5;
    float lead = 1.0 - smoothstep(.04, .085, v.x);
    col = mix(col, vec3(.008) + glass * I * .25, lead * .92);
    // 成形：碎块按随机数一块块出现，刚出现的那块是亮的
    float f = uForm * 1.2;
    if (k > f) discard;
    col += vec3(1.0, .92, .75) * (1.0 - smoothstep(0.0, .2, f - k)) * 2.5 * step(uForm, .999);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const GLASS_VS = 'varying vec3 vW, vL; void main(){ vL = position; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export function glassMaterial(kind) {
  return new THREE.ShaderMaterial({
    uniforms: { uForm: { value: 0 }, uGlow: { value: 0 }, uKind: { value: kind }, uTime: { value: 0 }, uLamp: { value: new THREE.Vector3(0, 1, -1) } },
    vertexShader: GLASS_VS, fragmentShader: GLASS_FS, side: THREE.DoubleSide,
  });
}

// 尖顶剪影的右半边轮廓（v → 半宽），和 logicX 的 SHAPES.tier 对应（底边的垂弧另外做）
const TIER_PROFILE = [[-.5, 1], [-.2, .62], [.55, 0]];
const prof = v => {
  if (v < -.5 || v > .55) return 0;
  for (let i = 0; i < TIER_PROFILE.length - 1; i++) { const [v0, w0] = TIER_PROFILE[i], [v1, w1] = TIER_PROFILE[i + 1]; if (v <= v1) return w0 + (w1 - w0) * (v - v0) / (v1 - v0); }
  return 0;
};
// 一层树冠：两条尖顶光道的交集（按平行光近似）。每个高度上是一个菱形，四个角往下垂一点、边往里收一点，像真的冷杉。
// 返回的几何以交叉中心（对准点）为原点。
export function tierGeometry(pc) {
  const A = pc.a, B = pc.b;
  const magOf = b => { const D = Math.hypot(b.w.h[0] - b.w.c[0], b.w.h[1] - b.w.c[1], b.w.h[2] - b.w.c[2]); return (b.d + D) / b.d; };
  const sA = A.w.s * magOf(A), sB = B.w.s * magOf(B), sV = Math.min(sA, sB);
  const rA = V(A.w.right), rB = V(B.w.right);
  const LV = 16, RING = 16, rings = [];
  const y0 = -.5 * sV, y1 = .55 * sV;
  for (let l = 0; l <= LV; l++) {
    const y = y0 + (y1 - y0) * l / LV, wA = sA * prof(y / sA), wB = sB * prof(y / sB);
    const ring = [];
    for (let i = 0; i < RING; i++) {
      // 菱形的一周：在四个角之间插点，边往里收
      const q = i / RING * 4, side = Math.floor(q), f = q - side;
      const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]], c0 = cs[side], c1 = cs[(side + 1) % 4];
      const ka = c0[0] + (c1[0] - c0[0]) * f, kb = c0[1] + (c1[1] - c0[1]) * f;
      const pinch = 1 - .14 * Math.sin(f * Math.PI);
      const droop = l === 0 ? -.07 * sV * (1 - Math.sin(f * Math.PI)) : 0;     // 底边：角垂下去
      ring.push(rA.clone().multiplyScalar(ka * wA * pinch).add(rB.clone().multiplyScalar(kb * wB * pinch)).setY(y + droop));
    }
    rings.push(ring);
  }
  const pos = [];
  const tri = (a, b, c) => pos.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  for (let l = 0; l < LV; l++) for (let i = 0; i < RING; i++) {
    const a = rings[l][i], b = rings[l][(i + 1) % RING], c = rings[l + 1][(i + 1) % RING], d = rings[l + 1][i];
    tri(a, b, c); tri(a, c, d);
  }
  const bottomC = new THREE.Vector3(0, y0 + .04 * sV, 0);
  for (let i = 0; i < RING; i++) tri(rings[0][(i + 1) % RING], rings[0][i], bottomC);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
// 星：五个角的立体星，正反两面各鼓出一个尖
export function starGeometry(R = .15) {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * .44 : R; return new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0); });
  const F = new THREE.Vector3(0, 0, R * .32), B = new THREE.Vector3(0, 0, -R * .32), pos = [];
  for (let i = 0; i < 10; i++) { const a = pts[i], b = pts[(i + 1) % 10]; pos.push(...F.toArray(), ...a.toArray(), ...b.toArray(), ...B.toArray(), ...b.toArray(), ...a.toArray()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
