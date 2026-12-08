// 第 4 关的微缩舞台：会流动的粉雪（逐列高度场）、裂缝、高台、石檐、冰湖、雪球、枯树。
// 粉雪只在雪径那一条带上（像一道雪垄）；地面的裂缝、高台横穿整片雪地。
import * as THREE from 'three';
import { X, Y, dx } from './geom.js';
import { snowMaterial, lacquer, feltMaterial, toFelt } from './mat.js';
import { FLOOR_Y } from './world.js';
import { G0, N, colX } from './logic4.js';
import { createDeer } from './deer.js';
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

  // 粉雪：N 列 × NZ 行的高度场，每列有自己的“湿度”
  const sv = new Float32Array(N * NZ * 3), wetA = new Float32Array(N * NZ), sidx = [];
  for (let k = 0; k < N - 1; k++) for (let j = 0; j < NZ - 1; j++) { const a = k * NZ + j, b = (k + 1) * NZ + j, c = a + 1, d = b + 1; sidx.push(a, c, b, b, c, d); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sv, 3)); sg.setAttribute('aWet', new THREE.BufferAttribute(wetA, 1)); sg.setIndex(sidx);
  const snowM = F ? feltMaterial({ color: 0xf4f0e8, fluff: 1, wetAttr: true }) : snowMaterial({ wetAttr: true });
  const snow = new THREE.Mesh(sg, snowM); snow.castShadow = true; snow.receiveShadow = true; group.add(snow);
  const lumpy = [...Array(N * NZ)].map((_, i) => hash(i * .37, i * .11));
  function updateSnow(t) {
    for (let k = 0; k < N; k++) for (let j = 0; j < NZ; j++) {
      const z = -ZW + 2 * ZW * j / (NZ - 1), i = k * NZ + j;
      const h = S.snow[k], w = S.wet[k];
      const base = Y(S.gnd[k]);
      // 晒黏的雪：倾斜的时候整块轻轻打颤，但不走（让人看出"它是黏住的"，不是没反应）
      const sh = w > .5 && h > .25 ? shake * Math.sin(t * 46 + k * 1.7 + j * .9) * .0035 * prof(z) : 0;
      const top = h > .25 ? base + (h / 165) * prof(z) + .002 + w * (lumpy[i] - .5) * .012 * Math.min(1, h / 4) + sh : base - .01;
      sv[i * 3] = X(colX(k)); sv[i * 3 + 1] = top; sv[i * 3 + 2] = z * (1 + (h > .25 ? 0 : 0));
      wetA[i] = w;
    }
    sg.attributes.position.needsUpdate = true; sg.attributes.aWet.needsUpdate = true; sg.computeVertexNormals();
  }
  let shake = 0;
  updateSnow(0);

  // 业主（2026-12-08）：很多人不懂"为什么晒了雪就不滑"。原理（雪晒暖了化一点、黏住；冷的是干粉、一斜就滑）要在画面上看得出来：
  //  ① 刚晒黏的那一刻冒一缕很淡的热气；② 晒黏的雪面上有一颗颗小水珠在闪；③ 倾斜时黏雪整块打颤、只掉几粒，干雪照常整片泻下去
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  // 水珠：雪是白的，只加亮看不出来——画成一颗小透镜：亮芯 + 一圈深一点的边
  const beadTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    g.beginPath(); g.arc(16, 16, 12, 0, 7); g.fillStyle = 'rgba(70,96,130,.55)'; g.fill();
    const r = g.createRadialGradient(13, 12, 0, 16, 16, 11); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(225,238,250,.9)'); r.addColorStop(1, 'rgba(150,180,215,.2)');
    g.beginPath(); g.arc(16, 16, 10, 0, 7); g.fillStyle = r; g.fill(); return new THREE.CanvasTexture(c); })();
  const BPC = 3, BN = N * BPC, bpos = new Float32Array(BN * 3), bcol = new Float32Array(BN * 4), bz = new Float32Array(BN), bdx = new Float32Array(BN), bph = new Float32Array(BN);
  for (let i = 0; i < BN; i++) { bz[i] = (hash(i * .73, 1.3) - .5) * ZW * 1.3; bdx[i] = (hash(i * .29, 4.1) - .5) * 3.5; bph[i] = hash(i * .51, 7.7) * 6.28; }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bpos, 3)); bg.setAttribute('color', new THREE.BufferAttribute(bcol, 4));
  const beads = new THREE.Points(bg, new THREE.PointsMaterial({ size: F ? .034 : .028, map: beadTex, vertexColors: true, transparent: true, depthWrite: false }));
  beads.frustumCulled = false; group.add(beads);
  const SN = 48, spos = new Float32Array(SN * 3), scol = new Float32Array(SN * 3), svel = new Float32Array(SN * 3), slife = new Float32Array(SN);
  const stg = new THREE.BufferGeometry(); stg.setAttribute('position', new THREE.BufferAttribute(spos, 3)); stg.setAttribute('color', new THREE.BufferAttribute(scol, 3));
  const steam = new THREE.Points(stg, new THREE.PointsMaterial({ size: .07, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  steam.frustumCulled = false; group.add(steam);
  let si = 0;
  const wisp = (x, y, z) => { const i = si++ % SN; spos[i * 3] = x; spos[i * 3 + 1] = y; spos[i * 3 + 2] = z; svel[i * 3] = (Math.random() - .5) * .02; svel[i * 3 + 1] = .05 + Math.random() * .04; svel[i * 3 + 2] = (Math.random() - .5) * .02; slife[i] = 1; };
  const prevWet = new Float32Array(N);

  // 石檐（4-2）
  S.rocks.forEach(r => {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(r.map(([x, y]) => new THREE.Vector2(X(x), Y(y)))), F ? { depth: .34, bevelEnabled: true, bevelSize: .02, bevelThickness: .03, bevelSegments: 5, curveSegments: 6 } : { depth: .4, bevelEnabled: true, bevelSize: .008, bevelThickness: .01, bevelSegments: 1 });
    geo.translate(0, 0, F ? -.29 : -.32); // 和第 3 关一样：石头在鹿的小路后面
    const m = new THREE.Mesh(geo, M(lacquer(F ? 0x8b8580 : 0x77726c, .92))); m.castShadow = true; m.receiveShadow = true; group.add(m);
    const cw = X(r[1][0]) - X(r[0][0]) + .02, cap = new THREE.Mesh(F ? new RoundedBoxGeometry(cw + .03, .03, .4, 4, .014) : new THREE.BoxGeometry(cw, .016, .4), M(snowMaterial())); cap.position.set((X(r[0][0]) + X(r[1][0])) / 2, Y(r[0][1]) + .009, -.12); cap.castShadow = true; group.add(cap);
  });
  // 冰湖（4-3）
  let pondM = null, pondIce = null;
  if (S.pond) {
    pondM = F ? feltMaterial({ color: 0x3a6c98, sheen: .6 }) : new THREE.MeshStandardMaterial({ color: 0x3a6c98, roughness: .1, transparent: true, opacity: .92 });
    if (F) pondM.clearcoat = .02;   // 每帧都会设成 .02 以上：一开始就打开清漆层，预热时编出来的着色器才是这一个
    const p = new THREE.Mesh(new THREE.CircleGeometry(1, 40), pondM); p.rotation.x = -Math.PI / 2;
    p.scale.set((X(S.pond.x1) - X(S.pond.x0)) / 2 + .02, .4, 1); p.position.set(X((S.pond.x0 + S.pond.x1) / 2), FLOOR_Y - .012, 0); p.receiveShadow = true; group.add(p);
    const c = document.createElement('canvas'); c.width = c.height = 256; const g2 = c.getContext('2d'); g2.strokeStyle = 'rgba(255,255,255,.75)'; g2.lineWidth = 1.2; for (let i = 0; i < 40; i++) { let x = Math.random() * 256, y = Math.random() * 256; g2.beginPath(); g2.moveTo(x, y); for (let q = 0; q < 6; q++) { x += (Math.random() - .5) * 60; y += (Math.random() - .5) * 60; g2.lineTo(x, y); } g2.stroke(); }
    pondIce = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false }));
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

  const deer = createDeer({ felt: F }); deer.root.scale.setScalar(.13); group.add(deer.root);
  if (F) deer.root.traverse(o => { if (o.isMesh) o.material = toFelt(o.material); });
  const hintGlow = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  group.add(hintGlow);
  let hintA = 0, hintX = 0, deerLook = 0;
  const prevSnow = Float32Array.from(S.snow);

  function update(lg, dt, t, sunAmt) {
    const tick = true, dtA = dt; // 试玩后去掉了定格节奏：会被当成掉帧
    if (tick) updateSnow(t);
    [groundM, snowM].forEach(m => { m.userData.uniforms.uSun.value = sunAmt; m.userData.uniforms.uTime.value = t; });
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
    pg.attributes.position.needsUpdate = true;
    // 晒黏：热气、水珠、打颤、掉几粒
    const tilt = lg.W.tilt, down = Math.sign(tilt) || 1;   // 往哪边倾，雪就往哪边滑（和流雪同一个方向）
    shake = approach1(shake, Math.min(1, Math.abs(lg.W.tiltVel || 0) * .8 + (Math.abs(tilt) > .25 ? .35 : 0)), 8, dt);
    for (let k = 0; k < N; k++) {
      const w = S.wet[k], h = S.snow[k];
      if (prevWet[k] < .5 && w >= .5 && h > 1 && Math.random() < .55) wisp(X(colX(k)), Y(S.gnd[k] - h) + .01, (Math.random() - .5) * .3);
      prevWet[k] = w;
      // 黏雪的边上（下坡那一侧是空的或是干雪）偶尔掉下一两粒：看得出它在使劲，但整块不走
      const nb = k + down;
      if (w > .5 && h > 2 && Math.abs(tilt) > .3 && nb >= 0 && nb < N && (S.snow[nb] < h * .5 || S.wet[nb] < .5) && Math.random() < dt * 2.5) puff(X(colX(k)), Y(S.gnd[k] - h) + .004, (Math.random() - .5) * .3, down * .12, .05);
      for (let q = 0; q < BPC; q++) {
        const i = k * BPC + q, z = bz[i], px = colX(k) + bdx[i];
        const on = Math.min(1, Math.max(0, (w - .35) / .5)) * (h > 1.5 ? 1 : 0) * prof(z);
        const tw = .35 + .65 * Math.max(0, Math.sin(t * (1.4 + q * .5) + bph[i])) ** 3;
        bpos[i * 3] = X(px); bpos[i * 3 + 1] = Y(S.gnd[k]) + (h / 165) * prof(z) + .014;   // 黏雪表面有 ±.006 的起伏：抬高一点，不然水珠埋在雪里 bpos[i * 3 + 2] = z;
        const c = .75 + .25 * tw; bcol[i * 4] = c; bcol[i * 4 + 1] = c; bcol[i * 4 + 2] = c; bcol[i * 4 + 3] = on * (.55 + .45 * tw);
      }
    }
    bg.attributes.position.needsUpdate = true; bg.attributes.color.needsUpdate = true;
    for (let i = 0; i < SN; i++) {
      if (slife[i] <= 0) { scol[i * 3] = scol[i * 3 + 1] = scol[i * 3 + 2] = 0; continue; }
      slife[i] -= dt / 1.8; spos[i * 3] += svel[i * 3] * dt; spos[i * 3 + 1] += svel[i * 3 + 1] * dt; spos[i * 3 + 2] += svel[i * 3 + 2] * dt;
      const l = Math.max(0, slife[i]), a = Math.sin(l * Math.PI) * .13; scol[i * 3] = a; scol[i * 3 + 1] = a; scol[i * 3 + 2] = a * 1.02;
    }
    stg.attributes.position.needsUpdate = true; stg.attributes.color.needsUpdate = true;
    if (pondM) { const ice = S.pond.ice; pondM.color.set(0x3a6c98).lerp(new THREE.Color(0xbfe0ef), ice); if (F) { pondM.roughness = 1 - ice * .5; pondM.clearcoat = .02 + ice * .98; pondM.clearcoatRoughness = .12; } else pondM.roughness = .1 + ice * .18; pondIce.material.opacity = ice * .55; }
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
  function hint(n, lg) {
    hintA = 1;
    const d = lg.deer;
    hintX = d.why === 'crack' ? (S.ball ? S.ball.x : 290) : d.x + 30;
  }
  return { group, update, hint, deer, ball, lookAtCam() { deerLook = 1.8; }, puff, dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } };
}
