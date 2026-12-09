// 第 4 关的微缩舞台：会流动的粉雪、会流的水、冰（都是逐列高度场）、裂缝、吊桶吊桥、冰湖、雪球、枯树。
// 粉雪只在雪径那一条带上（像一道雪垄）；地面的裂缝、高台横穿整片雪地。
import * as THREE from 'three';
import { X, Y, dx } from './geom.js';
import { snowMaterial, lacquer, feltMaterial, toFelt } from './mat.js';
import { FLOOR_Y } from './world.js';
import { G0, N, colX } from './logic4.js';
import { createDeer } from './deer.js';
import { waterMaterial, iceMaterial, fallMaterial, steamMaterial } from './waterIce.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const approach1 = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi; const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf); return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - v) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * v; }

const NZ = 18, ZW = .3;               // 粉雪带：z ∈ [-ZW, ZW]
const prof = z => sm(ZW, ZW * .5, Math.abs(z));

export function buildDio4(S, { style = 'wood' } = {}) {
  const group = new THREE.Group();
  const F = style === 'felt', M = m => F ? toFelt(m) : m; // 羊毛毡：同一套形体，换成毛毡和针织
  const gndAt = x => { const px = dx(x); if (px < colX(0)) return S.gnd[0]; if (px > colX(N - 1)) return S.gnd[N - 1]; const f = (px - colX(0)) / 4, k = Math.floor(f), u = f - k; return S.gnd[k] * (1 - u) + S.gnd[Math.min(N - 1, k + 1)] * u; };
  const groundH = (x, z) => {
    // 裂缝、高台只在雪径附近；往球的前后沿收回到平地，免得从玻璃边露出断面
    let y = FLOOR_Y + (Y(gndAt(x)) - FLOOR_Y) * sm(.62, .42, Math.abs(z));
    y += vnoise(x * 6, z * 6) * .03 * sm(.3, .5, Math.abs(z)) * (Y(gndAt(x)) > FLOOR_Y - .02 ? 1 : 0);
    if (S.pond) { const px = dx(x); const pe = ((px - (S.pond.x0 + S.pond.x1) / 2) / ((S.pond.x1 - S.pond.x0) / 2 + 2)) ** 2 + (z / .4) ** 2; if (pe < 1.2) y = Math.min(y, FLOOR_Y - .03 * sm(1.2, .8, pe)); }
    return Math.max(y, -Math.sqrt(Math.max(0, .92 - x * x - z * z))); // 不穿出球壁
  };
  // 地面（压实的雪，偏冷灰，和会流动的粉雪区分开）
  const rad = .935, nx = 160, nz = 80, verts = [], idx = [], map = new Map();
  const at = (i, j) => { const k = i * 1000 + j; if (map.has(k)) return map.get(k); const x = -rad + 2 * rad * i / nx, z = -rad + 2 * rad * j / nz; verts.push(x, groundH(x, z), z); const n = verts.length / 3 - 1; map.set(k, n); return n; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = -rad + 2 * rad * i / nx, z0 = -rad + 2 * rad * j / nz, x1 = x0 + 2 * rad / nx, z1 = z0 + 2 * rad / nz;
    if (Math.hypot(Math.max(Math.abs(x0), Math.abs(x1)), Math.max(Math.abs(z0), Math.abs(z1))) > rad + .02) continue;
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    idx.push(a, c, b, b, c, d);
  }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); gg.setIndex(idx); gg.computeVertexNormals();
  const groundM = F ? feltMaterial({ color: 0xd3d9e2, knit: .55 }) : snowMaterial(); if (!F) groundM.color.set(0xd9dee6);
  const ground = new THREE.Mesh(gg, groundM); ground.receiveShadow = true; ground.castShadow = true; group.add(ground);

  // 粉雪：N 列 × NZ 行的高度场（2026-12-08 起不再有"晒黏"：晒到的雪直接化成水，和第 3 关一样）
  const sv = new Float32Array(N * NZ * 3), sidx = [];
  for (let k = 0; k < N - 1; k++) for (let j = 0; j < NZ - 1; j++) { const a = k * NZ + j, b = (k + 1) * NZ + j, c = a + 1, d = b + 1; sidx.push(a, c, b, b, c, d); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sv, 3)); sg.setIndex(sidx);
  const snowM = F ? feltMaterial({ color: 0xf4f0e8, fluff: 1, wetAttr: true }) : snowMaterial();   // 正在化的雪：湿、发暗、绒毛塌下去
  const wetA = new Float32Array(N * NZ); if (F) sg.setAttribute('aWet', new THREE.BufferAttribute(wetA, 1));
  const snow = new THREE.Mesh(sg, snowM); snow.castShadow = true; snow.receiveShadow = true; group.add(snow);
  // 冰和水：同样的条带高度场，叠在地面（冰）和雪（水）上面。水面平一些，只在条带边上收下去
  const profW = z => sm(ZW, ZW * .78, Math.abs(z));
  function layer(mat, shadow) {
    const v = new Float32Array(N * NZ * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(sidx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = shadow; m.frustumCulled = false; group.add(m); return { v, g, m };
  }
  // 业主（2026-12-08）：水和冰原来也是毛毡，只靠颜色分，"完全不像化水，也不像结冰"——换成滴胶一样的水、磨砂玻璃一样的冰（见 waterIce.js）
  const iceM = iceMaterial(), waterM = waterMaterial();
  const iceL = layer(iceM, true), waterL = layer(waterM, false);
  const frostA = new Float32Array(N * NZ), flowA = new Float32Array(N * NZ), thawA = new Float32Array(N * NZ);
  waterL.g.setAttribute('aFrost', new THREE.BufferAttribute(frostA, 1)); waterL.g.setAttribute('aFlow', new THREE.BufferAttribute(flowA, 1));
  iceL.g.setAttribute('aThaw', new THREE.BufferAttribute(thawA, 1));
  const frost = new Float32Array(N), thaw = new Float32Array(N), wetS = new Float32Array(N);   // 每列：正在结冰 / 正在化冰 / 雪正在化
  // 画出来的水、雪、冰每列都慢慢跟上规则里的量（约 0.07 秒），不直接照搬：规则里的水是一格一格搬的，
  //   一会儿停一两帧、一会儿搬一大块，照搬画出来就一卡一卡的（业主 2026-12-08）。重来、换段这种一下子变很多的直接跟上
  const dW = Float32Array.from(S.water), dS = Float32Array.from(S.snow), dI = Float32Array.from(S.ice);
  function follow(dt) {
    for (let k = 0; k < N; k++) for (const [d, src] of [[dW, S.water], [dS, S.snow], [dI, S.ice]]) {
      d[k] = Math.abs(src[k] - d[k]) > 40 ? src[k] : approach1(d[k], src[k], 14, dt);
    }
  }
  // 业主（2026-12-09 手机实测）：后三段在手机上只有三十几帧，每帧脚本约 13 毫秒，几乎全花在这里——雪、冰、水三层表面原来每帧都整块重算、重算法线、重新上传，
  //   哪怕什么都没动。现在先看每列的输入（地面、冰、雪、水、流向、霜、化冰、湿）有没有变，没变就整段跳过；变了也只给真的动了的那一层重算法线、上传
  const sig = new Float32Array(N * 8);
  let chS = false, chI = false, chW = false, chA = false;
  // 和 three 的 computeVertexNormals 同样的算法（每个三角形的叉积按面积累加到三个顶点上、再归一），只是直接在数组上算、不造临时向量：手机上快得多，画出来一模一样
  const SIDX = Uint32Array.from(sidx);
  function gridNormals(g) {
    const p = g.attributes.position.array; let na = g.attributes.normal;
    if (!na) { na = new THREE.BufferAttribute(new Float32Array(p.length), 3); g.setAttribute('normal', na); }
    const n = na.array; n.fill(0);
    for (let t = 0; t < SIDX.length; t += 3) {
      const a = SIDX[t] * 3, b = SIDX[t + 1] * 3, c = SIDX[t + 2] * 3;
      const cbx = p[c] - p[b], cby = p[c + 1] - p[b + 1], cbz = p[c + 2] - p[b + 2];
      const abx = p[a] - p[b], aby = p[a + 1] - p[b + 1], abz = p[a + 2] - p[b + 2];
      const x = cby * abz - cbz * aby, y = cbz * abx - cbx * abz, z = cbx * aby - cby * abx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
    }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    na.needsUpdate = true;
  }
  const setY = (arr, i, y) => { const o = arr[i * 3 + 1]; arr[i * 3 + 1] = y; return Math.abs(o - y) > 1e-6; };
  function layersDirty() {
    let ch = false;
    for (let k = 0; k < N; k++) {
      const b = k * 8, v = [S.gnd[k], dI[k], dS[k], dW[k], S.flux[k], frost[k], thaw[k], wetS[k]];
      for (let q = 0; q < 8; q++) if (Math.abs(sig[b + q] - v[q]) > 1e-5) { sig[b + q] = v[q]; ch = true; }
    }
    return ch;
  }
  function updateLayers(all = false) {
    chS = chI = chW = chA = all;
    for (let k = 0; k < N; k++) for (let j = 0; j < NZ; j++) {
      const z = -ZW + 2 * ZW * j / (NZ - 1), i = k * NZ + j, x = X(colX(k));
      const g0 = S.gnd[k], ice = dI[k], sn = dS[k], w = dW[k];
      // 地面 → 冰 → 雪 → 水。冰压在最下面、不跟着别的东西动（业主 2026-12-08：结成冰以后左右斜球，冰层居然会变形——原来冰画在会流的水上面）。
      // 结冰看得出来靠水面上长霜花（waterIce.js），不再把冰画到水上面
      const g = Y(g0);
      const iceTop = ice > .2 ? g + (ice / 165) * prof(z) + .002 * prof(z) : g - .012;
      const base = ice > .2 ? iceTop : g;
      const snowTop = sn > .25 ? base + (sn / 165) * prof(z) + .002 : base - .01;
      const wv = Math.max(0, w - 1.2);   // 一两个单位的薄水不画成水面（地上看着是湿的就够了）
      // 水渗在雪里往下流（规则里雪不挡水）：水面从冰面/地面算起，比雪面低就藏在雪里看不见（像湿雪），漫过雪面才露出来
      let wTop = wv > .1 ? base + (wv / 165) * prof(z) + .003 * prof(z) : base - .012;   // 边上像雪一样圆着收下去
      // 业主（2026-12-08）：水流去桶里没什么表现力——薄薄一层正在流的水原来不画。现在画成一道窄窄的、弯弯曲曲的小水流
      const fl = Math.abs(S.flux[k]);
      // 正在顺坡淌的水（不深）一律画成小水流：水多就宽一点、厚一点，不摊成一整片
      const streamy = fl > .04 && w > .03 && w < 5;
      if (streamy) {
        const zc = Math.sin(colX(k) * .09) * .05 + Math.sin(colX(k) * .23 + 1) * .02, wd = .07 + .05 * Math.min(1, w / 4);
        const sp = sm(wd, wd * .35, Math.abs(z - zc)) * Math.min(1, fl * 6);
        const sb = sn > .25 ? snowTop - .001 : base;   // 雪正在化：化出来的水在雪面上淌成一道道蓝的细流
        wTop = sp > .02 ? sb + ((.8 + Math.min(2.5, w * .6) + 1.2 * Math.min(1, fl * 2)) / 165) * sp + .0025 : base - .012;
      }
      const flA = S.flux[k] * (wv > .1 && !streamy ? prof(z) : 1), we = Math.min(1, wetS[k]);
      if (frostA[i] !== frost[k] || flowA[i] !== flA || thawA[i] !== thaw[k] || wetA[i] !== we) { frostA[i] = frost[k]; flowA[i] = flA; thawA[i] = thaw[k]; wetA[i] = we; chA = true; }
      sv[i * 3] = x; iceL.v[i * 3] = x; waterL.v[i * 3] = x; sv[i * 3 + 2] = iceL.v[i * 3 + 2] = waterL.v[i * 3 + 2] = z;
      if (setY(sv, i, snowTop)) chS = true;
      if (setY(iceL.v, i, iceTop)) chI = true;
      if (setY(waterL.v, i, wTop)) chW = true;
    }
    if (chS) { sg.attributes.position.needsUpdate = true; gridNormals(sg); }
    if (chI) { iceL.g.attributes.position.needsUpdate = true; gridNormals(iceL.g); }
    if (chW) { waterL.g.attributes.position.needsUpdate = true; gridNormals(waterL.g); }
    if (chA) { waterL.g.attributes.aFrost.needsUpdate = waterL.g.attributes.aFlow.needsUpdate = iceL.g.attributes.aThaw.needsUpdate = true; if (sg.attributes.aWet) sg.attributes.aWet.needsUpdate = true; }
  }
  layersDirty(); updateLayers(true);

  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  // 水汽：雪和冰化的地方冒出来，慢慢往上飘、散开（业主 2026-12-08：冰在不注意的时候化了，要看得出来）
  const SN = 96, spos = new Float32Array(SN * 3), svel = new Float32Array(SN * 3), slife = new Float32Array(SN), sseed = new Float32Array(SN);
  const stg = new THREE.BufferGeometry(); stg.setAttribute('position', new THREE.BufferAttribute(spos, 3)); stg.setAttribute('aLife', new THREE.BufferAttribute(slife, 1)); stg.setAttribute('aSeed', new THREE.BufferAttribute(sseed, 1));
  const steamM = steamMaterial(), steam = new THREE.Points(stg, steamM);
  steam.frustumCulled = false; steam.renderOrder = 3; group.add(steam);
  let si = 0;
  const wisp = (x, y, z) => { const i = si++ % SN; spos[i * 3] = x; spos[i * 3 + 1] = y; spos[i * 3 + 2] = z; svel[i * 3] = (Math.random() - .5) * .03; svel[i * 3 + 1] = .05 + Math.random() * .05; svel[i * 3 + 2] = (Math.random() - .5) * .03; slife[i] = 1; sseed[i] = Math.random(); };
  // 流动的水：水面上一颗颗亮点顺着水流的方向走；从崖口落进吊桶的水也是一串亮点
  const GN = 120, gpos = new Float32Array(GN * 3), gcol = new Float32Array(GN * 3), gvel = new Float32Array(GN * 2), glife = new Float32Array(GN);
  const glg = new THREE.BufferGeometry(); glg.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); glg.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  const glints = new THREE.Points(glg, new THREE.PointsMaterial({ size: .03, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glints.frustumCulled = false; group.add(glints);
  let gi = 0;
  const glint = (x, y, z, vx, vy) => { const i = gi++ % GN; gpos[i * 3] = x; gpos[i * 3 + 1] = y; gpos[i * 3 + 2] = z; gvel[i * 2] = vx; gvel[i * 2 + 1] = vy; glife[i] = 1; };

  // 吊桶、滑轮、绳子、吊桥（4-2）
  let rig = null;
  if (S.bucket) {
    const wood = M(lacquer(0x8a6440, .7)), dark = M(lacquer(0x5b4632, .8)), rope = new THREE.LineBasicMaterial({ color: 0xd8c49a });
    const B = S.bucket, mx = (B.x0 + B.x1) / 2 + 2, bw = (B.x1 - B.x0 + 2) / 165, bh = 22 / 165;
    const bucket = new THREE.Group(); group.add(bucket);
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(bw / 2, bw / 2 * .82, bh, 16, 1, true), wood); shell.material.side = THREE.DoubleSide; shell.castShadow = true; bucket.add(shell);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(bw / 2 * .82, 16), wood); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -bh / 2; bucket.add(bottom);
    [-.3, .1].forEach(f => { const hoop = new THREE.Mesh(new THREE.TorusGeometry(bw / 2 * (1 - (f + .5) * .18) + .002, .0025, 6, 20), dark); hoop.rotation.x = Math.PI / 2; hoop.position.y = f * bh; bucket.add(hoop); });
    const handle = new THREE.Mesh(new THREE.TorusGeometry(bw / 2, .0022, 6, 20, Math.PI), dark); handle.position.y = bh / 2; bucket.add(handle);
    const fillMs = { ice: iceM, snow: snowM, water: waterM };
    const fills = ['ice', 'snow', 'water'].map(name => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), fillMs[name]); m.visible = false; bucket.add(m); return { name, m }; });
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .03, 16), M(lacquer(0x3a3a40, .5))); pulley.rotation.x = Math.PI / 2; pulley.position.set(X(184), Y(G0 + 2), 0); group.add(pulley);
    const peg = new THREE.Mesh(new THREE.BoxGeometry(.03, .08, .05), dark); peg.position.set(X(180), Y(G0 + 8), -.04); group.add(peg);
    const Br = S.bridge, len = Br.len / 165;
    const bridge = new THREE.Group(); bridge.position.set(X(Br.hx), Y(G0), 0); group.add(bridge);
    const deck = new THREE.Group(); bridge.add(deck);   // 沿着 -x 铺开，绕铰链转
    for (let i = 0; i < 8; i++) { const pl = new THREE.Mesh(F ? new RoundedBoxGeometry(len / 8 * .9, .03, .3, 3, .008) : new THREE.BoxGeometry(len / 8 * .9, .03, .3), i % 2 ? wood : M(lacquer(0x7d5a3a, .7))); pl.position.set(-(i + .5) * len / 8, -.015, 0); pl.castShadow = true; pl.receiveShadow = true; deck.add(pl); }
    [-.14, .14].forEach(z => { const rail = new THREE.Mesh(new THREE.BoxGeometry(len, .012, .012), dark); rail.position.set(-len / 2, .003, z); deck.add(rail); });
    const prop = new THREE.Mesh(new THREE.CylinderGeometry(.012, .015, 60 / 165, 8), dark); prop.position.set(X(Br.hx + 30), Y(G0 - 30), 0); prop.castShadow = true; group.add(prop);
    const ropeG = new THREE.BufferGeometry(); ropeG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 4), 3));
    const ropeL = new THREE.Line(ropeG, rope); ropeL.frustumCulled = false; group.add(ropeL);
    // 从崖口落进桶里的一道水柱（细、透亮，水纹往下跑），粗细跟着流量
    const fallM = fallMaterial(), fall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), fallM); fall.visible = false; fall.frustumCulled = false; group.add(fall);
    rig = { bucket, fills, bridge, ropeG, mx, bw, bh, len, fall, fallM, fallA: 0 };
  }
  // 冰湖（4-3）
  let pondM = null, pondIce = null, pondFrost = null, pondThaw = null, pondFr = 0, pondTh = 0;
  if (S.pond) {
    // 业主（2026-12-08）：湖和第 2、3 段的水和冰用同一套材料（原来还是毛毡，同一个玻璃球里前后不一致）：
    // 水面是滴胶，冻的时候先长霜花；冻上以后盖上一层磨砂玻璃一样的冰，化的时候冰面先湿亮
    pondM = waterMaterial();
    const pg = new THREE.CircleGeometry(1, 40), nv = pg.attributes.position.count;
    pondFrost = new THREE.BufferAttribute(new Float32Array(nv), 1); pg.setAttribute('aFrost', pondFrost); pg.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(nv), 1));
    const p = new THREE.Mesh(pg, pondM); p.rotation.x = -Math.PI / 2;
    p.scale.set((X(S.pond.x1) - X(S.pond.x0)) / 2 + .02, .4, 1); p.position.set(X((S.pond.x0 + S.pond.x1) / 2), FLOOR_Y - .012, 0); p.receiveShadow = true; group.add(p);
    const ig = new THREE.CircleGeometry(1, 40); pondThaw = new THREE.BufferAttribute(new Float32Array(nv), 1); ig.setAttribute('aThaw', pondThaw);
    pondIce = new THREE.Mesh(ig, iceMaterial()); pondIce.material.opacity = 0;
    pondIce.rotation.x = -Math.PI / 2; pondIce.scale.copy(p.scale); pondIce.position.copy(p.position); pondIce.position.y += .002; group.add(pondIce);
  }
  // 枯树（4-3）：倒下来横在裂缝上
  let tree = null;
  if (S.tree) {
    tree = new THREE.Group(); tree.position.set(X(S.tree.x), Y(G0), 0); group.add(tree);
    const bark = M(lacquer(0x5e4630, .8));
    const seg = (len, r0, r1, rot, at, parent = tree) => { const c = new THREE.Mesh(F ? new THREE.CapsuleGeometry(r0 * 1.15, len, 4, 8) : new THREE.CylinderGeometry(r1, r0, len, 6), bark); c.castShadow = true; const g = new THREE.Group(); g.position.copy(at); g.rotation.z = rot; c.position.y = len / 2; g.add(c); parent.add(g); return g; };
    const trunk = seg(.36, .022, .012, 0, new THREE.Vector3(0, 0, 0));
    seg(.12, .01, .004, .7, new THREE.Vector3(0, .18, 0), trunk); seg(.1, .009, .004, -.8, new THREE.Vector3(0, .24, 0), trunk); seg(.08, .007, .003, .5, new THREE.Vector3(0, .3, 0), trunk);
    const snowCap = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 6), M(snowMaterial())); snowCap.scale.set(1, .5, 1); snowCap.position.y = .36; trunk.add(snowCap);
  }
  // 雪球
  let ball = null;
  // 羊毛的世界里，雪球是一团越滚越大的毛线
  if (S.ball) { ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, F ? 4 : 2), F ? feltMaterial({ color: 0xf2e6cf, yarn: 1, sheen: .8 }) : snowMaterial()); ball.castShadow = true; ball.receiveShadow = true; group.add(ball); }
  // 雪粉：流动时扬起
  const PN = 160, ppos = new Float32Array(PN * 3), pvel = new Float32Array(PN * 3), plife = new Float32Array(PN);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
  const puffs = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xf4f6fa, size: F ? .015 : .01, transparent: true, opacity: .8, depthWrite: false }));
  puffs.frustumCulled = false; group.add(puffs);
  let pi = 0;
  const puff = (x, y, z, vx = 0, vy = .2) => { const i = pi++ % PN; ppos[i * 3] = x; ppos[i * 3 + 1] = y; ppos[i * 3 + 2] = z; pvel[i * 3] = vx + (Math.random() - .5) * .15; pvel[i * 3 + 1] = vy * Math.random(); pvel[i * 3 + 2] = (Math.random() - .5) * .15; plife[i] = 1; };

  const deer = createDeer({ felt: F }); deer.root.scale.setScalar(.155); group.add(deer.root);
  if (F) deer.root.traverse(o => { if (o.isMesh) o.material = toFelt(o.material); });
  const hintGlow = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  group.add(hintGlow);
  let hintA = 0, hintX = 0, deerLook = 0;
  const prevSnow = Float32Array.from(S.snow);

  function update(lg, dt, t, sunAmt) {
    const M = window.__PFm || null;   // ?perf=1 测速时分段计时（平时是 null，不做事）
    const tick = true, dtA = dt; // 试玩后去掉了定格节奏：会被当成掉帧
    // 每列的状态慢慢跟上：冷下来、有水 → 霜花一点点长满；暖起来、有冰 → 冰面湿亮；雪正在化 → 湿
    const cold = lg.W.T < -.3, warm = lg.W.T > .3;
    for (let k = 0; k < N; k++) {
      // 霜花跟着真的冻的进度走：冻到一半（冰比水多、鹿能踩了）就铺满
      frost[k] = approach1(frost[k], cold && S.water[k] > .3 ? Math.min(1, 2 * S.ice[k] / (S.ice[k] + S.water[k] + .01) + .15) : 0, cold ? 5 : 3, dt);
      thaw[k] = approach1(thaw[k], warm && S.ice[k] > .2 ? 1 : 0, warm ? 2 : 1.2, dt);
      wetS[k] = approach1(wetS[k], S.snow[k] > .2 && S.melt[k] > 0 ? 1 : S.water[k] > .5 && S.snow[k] > .2 ? .7 : 0, 3, dt);
    }
    if (M) M('d:frost'); follow(dt); if (M) M('d:follow'); if (tick && layersDirty()) updateLayers(); if (M) M('d:layers');
    [groundM, snowM, waterM, iceM].forEach(m => { m.userData.uniforms.uSun.value = sunAmt; m.userData.uniforms.uTime.value = t; });
    // 流动的地方扬起雪粉
    for (let k = 0; k < N; k++) {
      const d = S.snow[k] - prevSnow[k];
      if (Math.abs(d) > .08 && Math.random() < Math.min(1, Math.abs(d) * 3)) puff(X(colX(k)), Y(S.gnd[k] - S.snow[k]) + .005, (Math.random() - .5) * .4, Math.sign(Math.sin(lg.W.tilt)) * .2);
      prevSnow[k] = S.snow[k];
    }
    for (let i = 0; i < PN; i++) {
      if (plife[i] <= 0) { ppos[i * 3 + 1] = -5; continue; }
      pvel[i * 3 + 1] -= dt * .5; ppos[i * 3] += pvel[i * 3] * dt; ppos[i * 3 + 1] += pvel[i * 3 + 1] * dt; ppos[i * 3 + 2] += pvel[i * 3 + 2] * dt; plife[i] -= dt * 1.4;
    }
    pg.attributes.position.needsUpdate = true; if (M) M('d:puff');
    // 化的地方冒水汽
    for (let k = 0; k < N; k++) if (S.melt[k] > 0 && Math.random() < Math.min(.35, S.melt[k] * 2)) wisp(X(colX(k)) + (Math.random() - .5) * .02, Y(S.gnd[k] - S.ice[k] - Math.max(S.snow[k], S.water[k])) + .01, (Math.random() - .5) * .3);
    // 水流：亮点顺着流向在水面上走
    for (let k = 0; k < N; k++) { const f = S.flux[k]; if (Math.abs(f) > .06 && Math.random() < Math.abs(f) * dt * 30) glint(X(colX(k)), Y(S.gnd[k] - S.ice[k] - Math.max(S.snow[k], 1, S.water[k])) + .006, (Math.random() - .5) * .3, Math.sign(f) * (.12 + Math.random() * .08), 0); }
    for (let i = 0; i < GN; i++) {
      if (glife[i] <= 0) { gcol[i * 3] = gcol[i * 3 + 1] = gcol[i * 3 + 2] = 0; continue; }
      glife[i] -= dt / .7; gpos[i * 3] += gvel[i * 2] * dt; gvel[i * 2 + 1] -= gvel[i * 2 + 1] ? dt * 1.2 : 0; gpos[i * 3 + 1] += gvel[i * 2 + 1] * dt;
      if (!gvel[i * 2 + 1]) { const px = dx(gpos[i * 3]), k = Math.max(0, Math.min(N - 1, Math.round((px - colX(0)) / 4))); gpos[i * 3 + 1] = Y(S.gnd[k] - S.ice[k] - Math.max(S.snow[k], 1, S.water[k])) + .006; if (S.water[k] < .3 && !(S.flux[k])) glife[i] = 0; }
      const a = Math.sin(Math.max(0, glife[i]) * Math.PI) * .7; gcol[i * 3] = a * .85; gcol[i * 3 + 1] = a * .95; gcol[i * 3 + 2] = a;
    }
    glg.attributes.position.needsUpdate = true; glg.attributes.color.needsUpdate = true; if (M) M('d:glint');
    if (rig) updateRig(dt, t); if (M) M('d:rig');
    for (let i = 0; i < SN; i++) {
      if (slife[i] <= 0) { slife[i] = 0; continue; }
      slife[i] -= dt / 2.4; svel[i * 3 + 1] *= Math.exp(-.4 * dt);   // 越飘越慢，散开
      spos[i * 3] += (svel[i * 3] + Math.sin(t * 1.3 + sseed[i] * 9) * .012) * dt; spos[i * 3 + 1] += svel[i * 3 + 1] * dt; spos[i * 3 + 2] += svel[i * 3 + 2] * dt;
    }
    steamM.uniforms.uTime.value = t; steamM.uniforms.uH.value = window.innerHeight * Math.min(2, window.devicePixelRatio || 1);
    stg.attributes.position.needsUpdate = true; stg.attributes.aLife.needsUpdate = true; if (M) M('d:steam');
    if (pondM) {
      const ice = S.pond.ice;
      pondFr = approach1(pondFr, cold ? Math.min(1, ice * 1.6) : ice, 4, dt); pondTh = approach1(pondTh, warm && ice > .02 ? 1 : 0, 2, dt);
      pondFrost.array.fill(pondFr); pondFrost.needsUpdate = true; pondThaw.array.fill(pondTh); pondThaw.needsUpdate = true;
      pondIce.material.opacity = .9 * sm(.55, 1, ice); pondIce.visible = ice > .5;
      [pondM, pondIce.material].forEach(m => { m.userData.uniforms.uSun.value = sunAmt; m.userData.uniforms.uTime.value = t; });
    }
    if (tree) tree.rotation.z = -S.tree.fall * Math.PI / 2 * (1 - .04);
    if (ball && tick) {
      const B = S.ball, r = B.r / 165;
      ball.visible = B.sink <= 0 || B.sink > 1.1;
      const sinkY = B.sink > 0 ? -(1.6 - B.sink) * .05 : 0;
      ball.scale.setScalar(r); ball.position.set(X(B.x), Y(lg.surf(B.x)) + r + sinkY, 0); ball.rotation.z = -B.roll;
    }
    const d = lg.deer;
    if (tick) { deer.root.position.set(X(d.x), Y(lg.walkY(d.x)), .16); deer.update(dtA, { moving: d.moving, walk: d.walk, face: d.face, why: d.why, lookAtCam: deerLook > 0 ? 1 : 0 }, t); }
    deerLook = Math.max(0, deerLook - dt);
    hintA = Math.max(0, hintA - dt * .4);
    hintGlow.position.set(X(hintX), Y(lg.surf(hintX)) + .04, .05); hintGlow.material.opacity = hintA * .35 * (.6 + .4 * Math.sin(t * 5)); hintGlow.scale.setScalar(1 + (1 - hintA) * 1.5);
  }
  function updateRig(dt, t) {
    const B = S.bucket, Br = S.bridge;
    const bTop = G0 + 14 + 34 * B.drop + (B.creak > 0 ? Math.sin(t * 40) * .6 : 0);
    rig.bucket.position.set(X(rig.mx), Y(bTop) - rig.bh / 2, 0);
    // 桶里的东西：冰在下、雪在中、水在上，按量画高（满 = 需要的 1.6 倍）
    const tot = S.need * 1.6, inner = rig.bh * .9; let y = -rig.bh / 2 + .002;
    rig.fills.forEach(({ name, m }) => { const h = Math.min(inner, B[name] / tot * inner); m.visible = h > .002; if (m.visible) { const r = rig.bw / 2 * (.78 + .17 * ((y + rig.bh / 2 + h / 2) / rig.bh)); m.scale.set(r, h, r); m.position.y = y + h / 2; y += h; } });
    // 桥：铰链在对岸崖口；a = π/2 竖直，a = 0 平躺搭到这边
    rig.bridge.rotation.z = -Br.a;
    // 绳子：桥头 → 滑轮 → 桶
    const tipX = X(Br.hx) - Math.cos(Br.a) * rig.len, tipY = Y(G0) + Math.sin(Br.a) * rig.len;
    const p = rig.ropeG.attributes.position.array;
    p.set([tipX, tipY, 0, X(184) + .01, Y(G0 + 2) + .02, 0, X(184) + .02, Y(G0 + 2), 0, X(rig.mx), Y(bTop) + .02, 0]); rig.ropeG.attributes.position.needsUpdate = true;
    // 从崖口落进桶里的雪和水
    const lipX = X(186), lipY = Y(G0) - .005;
    if (S.inflow.snow > 0 && Math.random() < Math.min(1, S.inflow.snow * 2)) puff(lipX + Math.random() * .02, lipY, (Math.random() - .5) * .2, .05, -.1);
    rig.fallA = approach1(rig.fallA, Math.min(1, S.inflow.water * 25), S.inflow.water > 0 ? 8 : 2.5, dt);
    const surfY = Y(bTop) - rig.bh / 2 + Math.max(.004, (B.water + B.ice + B.snow) / (S.need * 1.6) * rig.bh * .9), fx0 = lipX + .006;
    rig.fall.visible = rig.fallA > .03;
    if (rig.fall.visible) {
      // 水冲出崖口带着一点往前的劲：从崖口斜着落到桶中间偏左
      const r = .004 + .007 * rig.fallA, x1 = X(rig.mx) - rig.bw * .15, h = Math.hypot(x1 - fx0, lipY - surfY);
      rig.fall.scale.set(r, Math.max(.005, h), r * .8); rig.fall.position.set((fx0 + x1) / 2, (lipY + surfY) / 2, 0);
      rig.fall.rotation.z = Math.atan2(x1 - fx0, lipY - surfY);
      rig.fallM.userData.uniforms.uTime.value = t; rig.fallM.userData.uniforms.uA.value = rig.fallA;
      // 落进桶里溅起来的水花
      if (Math.random() < rig.fallA * .9) glint(X(rig.mx) - rig.bw * .15 + (Math.random() - .5) * .012, surfY + .003, (Math.random() - .5) * .1, (Math.random() - .5) * .08, .1 + Math.random() * .12);
    }
  }
  function hint(n, lg) {
    hintA = 1;
    const d = lg.deer;
    hintX = d.why === 'crack' ? (S.ball ? S.ball.x : 290) : d.x + 30;
  }
  // 预热时把平时藏着的东西（落进桶里的水柱、桶里的雪/水/冰）临时显示出来：compile 只编看得见的东西
  const warmShow = v => { if (rig) { rig.fall.visible = v; rig.fills.forEach(f => f.m.visible = v); } if (pondIce) pondIce.visible = v; };
  return { group, update, hint, deer, ball, warmShow, lookAtCam() { deerLook = 1.8; }, puff, dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } };
}
