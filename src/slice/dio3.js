// 第 3 关的微缩舞台：雪原、石檐与雪堆、小溪（干沟）、坡上的雪、两棵高松之间的冰湖。
// 所有机关都在横穿球心的那条雪径上（z≈0）；石头和松树沿 z 方向有厚度，所以真实的影子 = 灰盒里的 2D 判定。
import * as THREE from 'three';
import { X, Y, dx } from './geom.js';
import { snowMaterial, lacquer } from './mat.js';
import { FLOOR_Y, makeFir } from './world.js';
import { G0, GULLY, KNOLL, POND, NOOK, ROCK, PINES } from './logic3.js';
import { createDeer } from './deer.js';

const GZ = .5; // 小溪沿 z 的半长
const DEER_Z = .16; // 鹿走的小路在机关带前面一点，不穿过石头
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi; const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf); return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - v) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * v; }

/** 地面高度（三维单位） */
export function height3(x, z) {
  const px = dx(x);
  let y = FLOOR_Y;
  const az = Math.abs(z);
  // 远离雪径的地方：轻微起伏
  y += vnoise(x * 6, z * 6) * .035 * sm(.25, .45, az);
  // 小溪（干沟）：横穿雪径，两头在雪原里收住（不会从球的前沿露出一道口子）
  const gEdge = Math.min(px - GULLY.x0, GULLY.x1 - px);
  if (gEdge > -3) y = FLOOR_Y + (Y(GULLY.floor) - FLOOR_Y) * sm(-3, 2, gEdge) * sm(GZ + .12, GZ - .08, az);
  // 小坡：雪径上隆起，向两侧缓下去
  const kEdge = Math.min(px - KNOLL.x0, KNOLL.x1 - px);
  if (kEdge > -6) y += (Y(KNOLL.top) - FLOOR_Y) * sm(-6, 2, kEdge) * sm(.42, .2, az);
  // 冰湖：一个椭圆的浅坑
  const pe = ((px - (POND.x0 + POND.x1) / 2) / ((POND.x1 - POND.x0) / 2 + 3)) ** 2 + (z / .34) ** 2;
  if (pe < 1.25) y = Math.min(y, FLOOR_Y - (FLOOR_Y - Y(POND.y)) * sm(1.25, .9, pe) - .006 * sm(1.1, .6, pe));
  return Math.max(y, -Math.sqrt(Math.max(0, .92 - x * x - z * z))); // 不穿出球壁
}

function terrainGeometry(fn, rad = .935, nx = 150, nz = 80) {
  const verts = [], idx = [], map = new Map();
  const at = (i, j) => { const k = i * 1000 + j; if (map.has(k)) return map.get(k); const x = -rad + 2 * rad * i / nx, z = -rad + 2 * rad * j / nz; verts.push(x, fn(x, z), z); const n = verts.length / 3 - 1; map.set(k, n); return n; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = -rad + 2 * rad * i / nx, z0 = -rad + 2 * rad * j / nz, x1 = x0 + 2 * rad / nx, z1 = z0 + 2 * rad / nz;
    if (Math.hypot(Math.max(Math.abs(x0), Math.abs(x1)), Math.max(Math.abs(z0), Math.abs(z1))) > rad + .02) continue;
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const poly3 = pts => pts.map(([x, y]) => new THREE.Vector2(X(x), Y(y)));

export function buildDio3() {
  const group = new THREE.Group();
  const groundM = snowMaterial(); groundM.color.set(0xe7eaee);
  const ground = new THREE.Mesh(terrainGeometry(height3), groundM); ground.receiveShadow = true; ground.castShadow = true; group.add(ground);

  // 石檐：沿 z 拉伸的石头，上面压着一层雪
  const rockShape = new THREE.Shape(poly3(ROCK));
  // 石头从后面伸到雪径中线稍前一点（挡住雪堆的光），鹿走在它前面
  // 业主（2026-12-09 精致化）：石檐原来是一块光滑的灰盒子，像没做完的占位块（“冂”字形）。
  // 剖面（x-y，挡光的形状）不变，只在表面做出凿出来的石头：前后两面凹凸、棱面分明，侧面细细地起伏，颜色是一层层的岩层
  const rockGeo = new THREE.ExtrudeGeometry(rockShape, { depth: .4, steps: 6, bevelEnabled: true, bevelSize: .008, bevelThickness: .01, bevelSegments: 1 }).toNonIndexed();
  rockGeo.translate(0, 0, -.32);
  { const pa = rockGeo.attributes.position, col = [];
    const nz = (x, y, z) => Math.sin(x * 41 + z * 23) * Math.sin(y * 37 - z * 19) + .5 * Math.sin(x * 97 - y * 71 + z * 53);
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), n = nz(x, y, z);
      pa.setX(i, x + .0025 * n); pa.setY(i, y + .0025 * nz(y, z, x)); pa.setZ(i, z + .018 * n * Math.min(1, Math.abs(z + .12) / .2));
      const band = .5 + .5 * Math.sin(y * 70 + 1.3 * Math.sin(x * 30)), k = .78 + .16 * band + .06 * n;
      col.push(.52 * k, .49 * k, .45 * k); }
    rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); rockGeo.computeVertexNormals(); }
  const rockM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, metalness: 0, flatShading: true });
  const rock = new THREE.Mesh(rockGeo, rockM); rock.castShadow = true; rock.receiveShadow = true; group.add(rock);
  const rockSnow = new THREE.Mesh(new THREE.BoxGeometry(X(134) - X(88) + .03, .018, .4), snowMaterial()); rockSnow.position.set((X(88) + X(134)) / 2, Y(478) + .01, -.12); rockSnow.rotation.z = .1; rockSnow.castShadow = true; group.add(rockSnow);

  // 两棵高松（挡光的那两棵）：截面就是灰盒里的三角形
  const pines = PINES.map(([[x0, yb], [xa, ya]], i) => {
    const h = Y(ya) - Y(yb), r = (xa - x0) / 165;
    const f = makeFir(h, r * 1.05, 40 + i); f.group.position.set(X(xa), Y(yb), 0); group.add(f.group); return f;
  });

  // 石檐下的雪堆
  const snowM = snowMaterial(); snowM.userData.wet = 0;
  const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), snowM);
  drift.position.set(X((NOOK.x0 + NOOK.x1) / 2), FLOOR_Y - .005, 0); drift.castShadow = true; drift.receiveShadow = true; group.add(drift);
  // 坡上的雪
  const knollM = snowMaterial();
  const knoll = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), knollM);
  knoll.position.set(X((KNOLL.x0 + KNOLL.x1) / 2), Y(KNOLL.top) - .008, 0); knoll.castShadow = true; knoll.receiveShadow = true; group.add(knoll);

  // 小溪里的水 / 冰
  const waterM = new THREE.MeshStandardMaterial({ color: 0x2e5b86, roughness: .12, metalness: .05, transparent: true, opacity: .88 });
  const gw = X(GULLY.x1) - X(GULLY.x0);
  const water = new THREE.Mesh(new THREE.BoxGeometry(gw + .01, 1, GZ * 2 + .1), waterM); water.receiveShadow = true; group.add(water);
  // 冰湖
  const pondM = new THREE.MeshStandardMaterial({ color: 0x3a6c98, roughness: .1, metalness: .05, transparent: true, opacity: .92 });
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 40), pondM); pond.rotation.x = -Math.PI / 2;
  pond.scale.set((X(POND.x1) - X(POND.x0)) / 2 + .02, .34, 1); pond.position.set(X((POND.x0 + POND.x1) / 2), Y(POND.y) + .004, 0); pond.receiveShadow = true; group.add(pond);
  // 冰的白纹：结冰时从边缘往里长
  const crackTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.2; for (let i = 0; i < 40; i++) { let x = Math.random() * 256, y = Math.random() * 256; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - .5) * 60; y += (Math.random() - .5) * 60; g.lineTo(x, y); } g.stroke(); } const t = new THREE.CanvasTexture(c); return t; })();
  const pondIce = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, opacity: 0, depthWrite: false }));
  pondIce.rotation.x = -Math.PI / 2; pondIce.scale.copy(pond.scale); pondIce.position.copy(pond.position); pondIce.position.y += .002; group.add(pondIce);
  const gullyIce = new THREE.Mesh(new THREE.PlaneGeometry(gw, GZ * 2), new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, opacity: 0, depthWrite: false }));
  gullyIce.rotation.x = -Math.PI / 2; group.add(gullyIce);

  // 融水：从坡上往沟里淌的细线，雪堆化时往下滴
  const dripN = 60, dpos = new Float32Array(dripN * 3), dlife = new Float32Array(dripN);
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const drips = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: 0x9cc8ee, size: .012, transparent: true, opacity: .85, depthWrite: false }));
  drips.frustumCulled = false; group.add(drips);
  let dripI = 0;
  const spawnDrip = (x, y, z, vx, vy) => { const i = dripI++ % dripN; dpos[i * 3] = x; dpos[i * 3 + 1] = y; dpos[i * 3 + 2] = z; dlife[i] = 1; drips.userData[i] = [vx, vy]; };

  const deer = createDeer(); deer.root.scale.setScalar(.155); group.add(deer.root);   // 业主（精致化）：手机上原来只有约 20 像素高，认不出是鹿；放大约两成

  // 提示用的一点柔光（指向卡住的地方）
  const hintGlow = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  group.add(hintGlow);

  let hintA = 0, hintAt = null;
  function hint(n, why) {
    hintA = 1;
    hintAt = { drift: [X(126), Y(505)], gully: [X(178), Y(545)], water: [X(178), Y(535)], pond: [X(290), Y(530)], dark: [X(300), Y(520)] }[why] || [X(126), Y(505)];
  }

  function update(lg, dt, t, sunAmt) {
    const S = lg.S;
    drift.scale.set((NOOK.x1 - NOOK.x0) / 165 * .62, Math.max(.002, (24 * S.drift + 1) / 165), .27);
    knoll.scale.set(.15, Math.max(.002, (10 * S.snow + 1) / 165), .27);
    // 晒化中的雪会湿：灰一点、亮一点
    const wetD = S.melting && S.drift > 0 ? 1 : 0;
    snowM.color.lerp(new THREE.Color(wetD ? 0xc5ccd4 : 0xf4f1ea), Math.min(1, dt * 2)); snowM.roughness += ((wetD ? .4 : .92) - snowM.roughness) * Math.min(1, dt * 2);
    const wetK = S.snow < .999 && S.trickle > 0 ? 1 : 0;
    knollM.color.lerp(new THREE.Color(wetK ? 0xc5ccd4 : 0xf4f1ea), Math.min(1, dt * 2)); knollM.roughness += ((wetK ? .4 : .92) - knollM.roughness) * Math.min(1, dt * 2);
    [groundM, snowM, knollM].forEach(m => { if (m.userData.uniforms) { m.userData.uniforms.uSun.value = sunAmt; m.userData.uniforms.uTime.value = t; } });
    // 水位、冰
    const lv = Y(GULLY.floor) + S.water * 26 / 165;
    water.visible = S.water > .01;
    water.scale.y = Math.max(.001, lv - Y(GULLY.floor)); water.position.set(X((GULLY.x0 + GULLY.x1) / 2), (lv + Y(GULLY.floor)) / 2 - .004, 0);
    water.scale.z = 1;
    const iceCol = new THREE.Color(0xbfe0ef), waterCol = new THREE.Color(0x2e5b86);
    waterM.color.copy(waterCol).lerp(iceCol, S.gIce); waterM.roughness = .12 + S.gIce * .15; waterM.opacity = .88 + S.gIce * .1;
    gullyIce.position.set(water.position.x, lv + .002, 0); gullyIce.material.opacity = S.water > .8 ? S.gIce * .6 : 0;
    pondM.color.copy(new THREE.Color(0x3a6c98)).lerp(iceCol, S.pIce); pondM.roughness = .1 + S.pIce * .18;
    pondIce.material.opacity = S.pIce * .55;
    // 融水
    if (S.trickle > 0 && Math.random() < dt * 30) spawnDrip(X(KNOLL.x0) + .01, Y(KNOLL.top) - .005, (Math.random() - .5) * .3, -.25, .05);
    if (S.melting && S.drift > 0 && Math.random() < dt * 14) spawnDrip(X(NOOK.x0 + Math.random() * 28), Y(480), (Math.random() - .5) * .4, 0, 0);
    for (let i = 0; i < dripN; i++) {
      if (dlife[i] <= 0) { dpos[i * 3 + 1] = -5; continue; }
      const v = drips.userData[i]; v[1] -= dt * 2.2;
      dpos[i * 3] += v[0] * dt; dpos[i * 3 + 1] += v[1] * dt;
      const floor = height3(dpos[i * 3], dpos[i * 3 + 2]);
      if (dpos[i * 3 + 1] < floor) dlife[i] = 0;
      dlife[i] -= dt * .8;
    }
    dgeo.attributes.position.needsUpdate = true;
    // 鹿
    const d = lg.deer;
    const hop = d.hop ? Math.sin(Math.min(1, d.hopU) * Math.PI) * .1 : 0;
    {
      const dtA = dt;
      const edge = Math.min(1, Math.max(0, (d.x - 296) / 32)), inZ = DEER_Z - .06 * edge * edge * (3 - 2 * edge);   // 走到球的右边缘时往球心收一点，头不碰玻璃
      deer.root.position.set(X(d.x), Y(lg.surf(d.x)) + (d.x > POND.x0 && d.x < POND.x1 ? .004 : 0), inZ);
      deer.update(dtA, { moving: d.moving, walk: d.walk, face: d.face, why: d.why, hop: hop / .13, lookAtCam: deerLook > 0 ? 1 : 0 }, t);
    }
    deerLook = Math.max(0, deerLook - dt);
    // 提示光
    hintA = Math.max(0, hintA - dt * .4);
    if (hintAt) { hintGlow.position.set(hintAt[0], hintAt[1], .05); hintGlow.material.opacity = hintA * .35 * (.6 + .4 * Math.sin(t * 5)); hintGlow.scale.setScalar(1 + (1 - hintA) * 1.5); }
  }
  let deerLook = 0, stopT = 0;
  return {
    group, update, hint, deer, pines, rock,
    lookAtCam() { deerLook = 1.8; },
    deerPos: () => deer.root.position,
    dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); },
  };
}
