// 对岸的村庄与松林：立体的小屋、教堂、雪松（替换原来的平面黑剪影）。
// 语言：深色木墙、厚厚的雪顶（月光下偏冷）、暖的小窗；松树是三层的雪松，雪积在每一层的上沿。
// 都很远（湖岸 96 米以外），所以几何体简单，靠轮廓、雪线和窗的光取胜。
import * as THREE from 'three';

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export function buildVillage({ envMap = null, quality = 2, avoid = [] } = {}) {
  const blocked = (x, z, pad = 0) => avoid.some(a => Math.hypot(x - a.x, z - a.z) < a.r + pad);
  const group = new THREE.Group();
  // 业主（2026-12-09 精致化）：墙几乎是纯黑的方块。墙面换成木头的贴图（顺着板子的木纹、每块板深浅不一、下半截被雪水浸得更深），整体也亮一点，夜里看得出是木头
  function plankTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), q = rng(7);
    g.fillStyle = '#4c3828'; g.fillRect(0, 0, 256, 256);
    for (let b = 0; b < 6; b++) { const k = q(); g.fillStyle = k < .5 ? `rgba(18,10,5,${.1 + k * .3})` : `rgba(140,100,64,${(k - .5) * .22})`; g.fillRect(0, b * 256 / 6, 256, 256 / 6 + 1); }
    for (let i = 0; i < 240; i++) { const y = q() * 256, ph = q() * 6; g.strokeStyle = `rgba(22,13,7,${.08 + q() * .18})`; g.lineWidth = .5 + q() * 1.3;
      g.beginPath(); g.moveTo(0, y); for (let x = 16; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * .045 + ph) * 1.6); g.stroke(); }
    for (let i = 0; i < 14; i++) { const x = q() * 256, y = q() * 256; g.fillStyle = 'rgba(20,12,6,.35)'; g.beginPath(); g.ellipse(x, y, 4 + q() * 4, 2 + q() * 1.5, 0, 0, 7); g.fill(); }   // 木节
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(12,7,3,.4)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  // 墙背着月光，只靠月光照不出来：再加一层很淡的暖光（窗里和彩灯照在木头上），木纹在暗处也看得见
  const plank = plankTex();
  const wood = new THREE.MeshStandardMaterial({ color: 0xffffff, map: plank, emissive: 0x6a4428, emissiveMap: plank, emissiveIntensity: .55, roughness: .9, metalness: 0, envMap, envMapIntensity: .25 });
  // 石墙（教堂、烟囱、墙基）：一块块错缝的石头、灰浆缝，也加一层很淡的暖光
  function stoneTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), q = rng(11);
    g.fillStyle = '#2a2a2e'; g.fillRect(0, 0, 256, 256);
    const rows = 8, rh = 256 / rows;
    for (let r = 0; r < rows; r++) { let x = -(r % 2) * 20 - q() * 10;
      while (x < 256) { const w = 28 + q() * 26, v = 70 + q() * 34, t = q() * 8;
        g.fillStyle = `rgb(${v + t},${v + t * .6},${v - 4})`; g.beginPath(); g.roundRect(x + 2, r * rh + 2, w - 4, rh - 4, 4); g.fill();
        g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 4, r * rh + 3, w - 8, 3); x += w; } }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${q() * .12})`; g.fillRect(q() * 256, q() * 256, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  const stoneMap = stoneTex();
  const stone = new THREE.MeshStandardMaterial({ color: 0xc8c4c0, map: stoneMap, emissive: 0x4a3a30, emissiveMap: stoneMap, emissiveIntensity: .45, roughness: .9, envMap, envMapIntensity: .2 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: .8, envMap, envMapIntensity: .4, emissive: 0x1a2232 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffb35a });
  const glowDim = new THREE.MeshBasicMaterial({ color: 0xc07a34 });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // 坡屋顶：两片雪板 + 山墙三角
  function gableRoof(w, d, h, over = .25) {
    const g = new THREE.Group(), half = w / 2 + over, slope = Math.hypot(half, h), ang = Math.atan2(h, half);
    // 雪顶（业主：屋顶的雪是一整块光滑的板子）：雪面有起伏；屋檐一圈圆滚滚、往下垂的雪檐，粗细不匀；檐下挂几根冰凌
    const seed = (w * 13.7 + d * 7.3 + h * 3.1) % 6.28, L = d + over * 2;
    for (const sd of [-1, 1]) {
      const sg = new THREE.BoxGeometry(slope, .22, L, 5, 1, 4), pa = sg.attributes.position;
      for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0) { const x = pa.getX(i), z = pa.getZ(i); pa.setY(i, .11 + .035 * Math.sin(x * 2.3 + z * 1.7 + seed + sd) + .025 * Math.sin(z * 4.1 - x * 1.3 + seed * 2)); }
      sg.computeVertexNormals();
      const p = new THREE.Mesh(sg, snow); p.position.set(sd * half / 2, h / 2, 0); p.rotation.z = -sd * ang; g.add(p);
      const lg = new THREE.CapsuleGeometry(.12, L - .2, 2, 7); lg.rotateX(Math.PI / 2); const la = lg.attributes.position;
      for (let i = 0; i < la.count; i++) { const z = la.getZ(i), f = 1 + .22 * Math.sin(z * 2.7 + seed * 3 + sd) + .1 * Math.sin(z * 6.3 + seed); la.setX(i, la.getX(i) * f); la.setY(i, la.getY(i) * f * .85 - .02 * (f - 1)); }
      lg.computeVertexNormals();
      const lip = new THREE.Mesh(lg, snow); lip.position.set(sd * (half - .04), .03, 0); g.add(lip);
      for (let k = 0; k < 5; k++) { const z = (k / 4 - .5) * (L - .5) + .15 * Math.sin(k * 3.7 + seed), len = .12 + .16 * (.5 + .5 * Math.sin(k * 5.1 + seed * 2 + sd));
        const ic = new THREE.Mesh(new THREE.ConeGeometry(.028, len, 4), snow); ic.rotation.x = Math.PI; ic.position.set(sd * (half - .02), -.06 - len / 2, z); g.add(ic); }
    }
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    for (const sd of [-1, 1]) { const tg = new THREE.ShapeGeometry(tri), ua = tg.attributes.uv; for (let i = 0; i < ua.count; i++) ua.setXY(i, ua.getX(i) / 2.4, ua.getY(i) / 2.2);
      const m = new THREE.Mesh(tg, wood); m.position.z = sd * d / 2; if (sd < 0) m.rotation.y = Math.PI; g.add(m); }
    return g;
  }
  function window_(w, h, dim) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dim ? glowDim : glow); return m; }
  // 细节（业主：房子精细一点）：刷白的窗框和十字窗棂、彩色百叶窗、窗台积雪、门框和门上的小雨棚、石砌墙基、转角的原木、墙上的木板缝、
  // 山墙上的小阁楼窗、侧面的柴堆。都是小盒子，按材质合并以后不增加绘制次数。用各自的随机数，原来的随机数顺序（房子、松树的位置）不变
  const trim = new THREE.MeshStandardMaterial({ color: 0xbdb2a0, roughness: .85, envMap, envMapIntensity: .2 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x17110c, roughness: .95, envMap, envMapIntensity: .15 });
  const shutterMats = [0x5a1a16, 0x1d3a28, 0x22344a, 0x4a3a22].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .85, envMap, envMapIntensity: .2 }));
  const box = (g, mat, sx, sy, sz, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
  // 一扇窗的装饰：面朝 +z 的局部坐标里做，再转到墙上（cx, cy, 墙面位置, 朝向）
  function dressWindow(g, ww, wh, x, y, z, ry, shutter) {
    const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry; g.add(f);
    box(f, trim, ww + .12, .06, .05, 0, wh / 2 + .03, .02); box(f, trim, ww + .12, .06, .05, 0, -wh / 2 - .03, .02);
    box(f, trim, .06, wh, .05, -ww / 2 - .03, 0, .02); box(f, trim, .06, wh, .05, ww / 2 + .03, 0, .02);
    box(f, trim, ww, .035, .03, 0, 0, .03); box(f, trim, .035, wh, .03, 0, 0, .03);   // 十字窗棂
    box(f, snow, ww + .22, .07, .16, 0, -wh / 2 - .08, .07);                       // 窗台上的雪
    if (shutter) for (const sd of [-1, 1]) box(f, shutter, ww * .48, wh + .02, .035, sd * (ww / 2 + .06 + ww * .24), 0, .02);
  }

  function house(r) {
    const g = new THREE.Group();
    const w = 2.4 + r() * 1.4, d = 2.2 + r() * .8, h = 1.7 + r() * .9, rh = 1.1 + r() * .7;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); walls.position.y = h / 2; g.add(walls);
    const roof = gableRoof(w, d, rh); roof.position.y = h; g.add(roof);
    const ch = new THREE.Mesh(new THREE.BoxGeometry(.35, .9, .35), stone); ch.position.set(w * .25, h + rh * .7, d * .15); g.add(ch);
    const chs = new THREE.Mesh(new THREE.BoxGeometry(.45, .12, .45), snow); chs.position.set(w * .25, h + rh * .7 + .5, d * .15); g.add(chs);
    // 正面（+z）两扇窗、一扇门；侧面一扇窗
    const n = w > 3 ? 2 : 1;
    for (let i = 0; i < n; i++) { const m = window_(.42, .5, r() < .3); m.position.set(n === 1 ? -w * .2 : (i ? w * .27 : -w * .27), h * .58, d / 2 + .01); g.add(m); }
    const door = window_(.45, .85, true); door.position.set(n === 1 ? w * .22 : 0, .43, d / 2 + .01); g.add(door);
    const side = window_(.4, .45, r() < .5); side.position.set(w / 2 + .01, h * .58, 0); side.rotation.y = Math.PI / 2; g.add(side);
    const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow); drift.scale.set(w * .7, .35, d * .75); g.add(drift);
    // —— 细节 ——
    const q = rng(1 + Math.floor((w * 7919 + d * 104729 + h * 1299709) % 2147483000)), sh = r => shutterMats[Math.floor(r * shutterMats.length)];
    const shut = q() < .7 ? sh(q()) : null;
    box(g, stone, w + .14, .3, d + .14, 0, .15, 0);                                                   // 石砌墙基
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, woodDark, .17, h - .25, .17, sx * w / 2, .3 + (h - .3) / 2, sz * d / 2);   // 转角的原木
    for (let k = 1; k < 6; k++) { const y = .3 + (h - .3) * k / 6; box(g, woodDark, w - .1, .025, .02, 0, y, d / 2 + .005); box(g, woodDark, .02, .025, d - .1, w / 2 + .005, y, 0); box(g, woodDark, .02, .025, d - .1, -w / 2 - .005, y, 0); }   // 木板缝
    for (let i = 0; i < n; i++) dressWindow(g, .42, .5, n === 1 ? -w * .2 : (i ? w * .27 : -w * .27), h * .58, d / 2 + .01, 0, shut);
    dressWindow(g, .4, .45, w / 2 + .01, h * .58, 0, Math.PI / 2, shut);
    { const dx = n === 1 ? w * .22 : 0;                                                               // 门框、门上的小雨棚（顶上积雪）
      box(g, trim, .58, .06, .05, dx, .88, d / 2 + .02); box(g, trim, .06, .85, .05, dx - .26, .43, d / 2 + .02); box(g, trim, .06, .85, .05, dx + .26, .43, d / 2 + .02);
      const c = box(g, woodDark, .8, .05, .4, dx, 1.12, d / 2 + .2); c.rotation.x = .25; const cs = box(g, snow, .84, .07, .42, dx, 1.17, d / 2 + .2); cs.rotation.x = .25; }
    if (rh > 1.35) { const m = window_(.26, .3, true); m.position.set(0, h + rh * .36, d / 2 + .012); g.add(m); dressWindow(g, .26, .3, 0, h + rh * .36, d / 2 + .012, 0, null); }   // 山墙上的小阁楼窗
    if (q() < .55) {                                                                                  // 侧面（-x）的柴堆，顶上一层雪
      const pile = new THREE.Group(); pile.position.set(-w / 2 - .22, 0, (q() - .5) * d * .4); g.add(pile);
      for (let row = 0; row < 3; row++) for (let j = 0; j < 4 - row; j++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .55, 6), wood); l.rotation.x = Math.PI / 2; l.position.set(0, .1 + row * .16, (j - (3 - row) / 2) * .19); pile.add(l); }
      box(pile, snow, .28, .06, .62, 0, .56, 0);
    }
    g.userData.dims = { w, d, h, rh };
    return g;
  }
  function chapel(r) {
    const g = new THREE.Group();
    const w = 3.2, d = 5.4, h = 2.8;
    const nave = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stone); nave.position.y = h / 2; g.add(nave);
    const roof = gableRoof(w, d, 1.7); roof.position.y = h; g.add(roof);
    const tw = 1.5, th = 5.2;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw), stone); tower.position.set(0, th / 2, d / 2 + tw / 2 - .1); g.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(tw * .78, 3.2, 4), snow); spire.position.set(0, th + 1.6, d / 2 + tw / 2 - .1); spire.rotation.y = Math.PI / 4; g.add(spire);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(.08, .7, .08), glowDim); cross.position.set(0, th + 3.5, d / 2 + tw / 2 - .1); g.add(cross);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.36, .08, .08), glowDim); bar.position.set(0, th + 3.6, d / 2 + tw / 2 - .1); g.add(bar);
    // 钟楼的圆窗、正厅侧面的三扇尖窗：暖
    const rose = new THREE.Mesh(new THREE.CircleGeometry(.32, 16), glow); rose.position.set(0, th * .72, d / 2 + tw - .09); g.add(rose);
    const door = window_(.6, 1.1, true); door.position.set(0, .55, d / 2 + tw - .09); g.add(door);
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
      const m = window_(.36, .9, false); m.position.set(sd * (w / 2 + .01), h * .55, -d / 3 + i * d / 3); m.rotation.y = sd * Math.PI / 2; g.add(m);
      dressWindow(g, .36, .9, sd * (w / 2 + .01), h * .55, -d / 3 + i * d / 3, sd * Math.PI / 2, null);
    }
    box(g, stone, w + .2, .35, d + .2, 0, .17, 0); box(g, stone, tw + .2, .35, tw + .2, 0, .17, d / 2 + tw / 2 - .1);   // 墙基
    box(g, trim, .72, .07, .05, 0, 1.13, d / 2 + tw - .07); box(g, trim, .07, 1.1, .05, -.33, .55, d / 2 + tw - .07); box(g, trim, .07, 1.1, .05, .33, .55, d / 2 + tw - .07);   // 门框
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, stone, .3, h, .3, sx * w / 2, h / 2, sz * d / 2 - (sz > 0 ? .2 : 0));   // 转角的扶壁
    g.userData.dims = { w, d, h, rh: 1.7, chapel: true, tower: { z: d / 2 + tw / 2 - .1, tw, th } };
    return g;
  }

  // 雪松：三层的锥，每层上沿一圈雪；用 InstancedMesh（数量多）
  function firGeometry() {
    const parts = [];
    for (let k = 0; k < 3; k++) {
      const r = 1.05 - k * .28, y = .35 + k * .62, hgt = 1.05 - k * .12;
      const cone = new THREE.ConeGeometry(r, hgt, 9, 1, true); cone.translate(0, y + hgt / 2, 0); parts.push([cone, 0]);
      const cap = new THREE.ConeGeometry(r * .62, hgt * .42, 9, 1, true); cap.translate(0, y + hgt * .79, 0); parts.push([cap, 1]);
    }
    const trunk = new THREE.CylinderGeometry(.09, .12, .45, 6); trunk.translate(0, .22, 0); parts.push([trunk, 2]);
    // 合并，并写顶点色：针叶深绿、雪白、树干褐
    const cols = [[.03, .09, .08], [.82, .87, .94], [.12, .08, .05]];
    let pos = [], col = [], nrm = [], idx = [], base = 0;
    for (const [g, c] of parts) {
      const gi = g.toNonIndexed(); gi.computeVertexNormals();
      const p = gi.attributes.position.array, n = gi.attributes.normal.array;
      for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nrm.push(n[i], n[i + 1], n[i + 2]); col.push(...cols[c]); idx.push(base++); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  const firMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMap, envMapIntensity: .3, side: THREE.DoubleSide, emissive: 0x05080c });

  const r = rng(31);
  const spots = [], houses = [];   // houses：每座房子的位置、朝向、大小（结尾的节日彩灯沿着屋檐挂）
  // 两处村子：一处在树后（远岸），一处在左前方的岸上
  const clusters = [{ a: -Math.PI / 2, spread: 1.5, n: 16 }, { a: 1.82, spread: .6, n: 7 }];
  let chapels = 0;
  for (const [ci, c] of clusters.entries()) for (let i = 0; i < c.n; i++) {
    const a = c.a + (r() - .5) * c.spread, d = 100 + r() * 22;
    if (blocked(Math.cos(a) * d, Math.sin(a) * d, 4)) continue;
    const isChapel = (i === 5 && chapels < 2) || (c.n === 7 && i === 3);
    const m = isChapel ? (chapels++, chapel(r)) : house(r);
    const s = 1.05 + r() * .3; m.scale.setScalar(s);
    m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    m.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) + (r() - .5) * .5;   // 正面大致朝着湖
    spots.push([a, d]);
    // 和已经放下的房子重叠（远岸有一间正好压在教堂上，俯拍时看得出两个屋顶叠在一起）：照样生成（随机数的顺序不变，其它房子和松树都不动），只是不放进去
    if (houses.some(o => Math.hypot(o.m.position.x - m.position.x, o.m.position.z - m.position.z) < 4)) continue;
    group.add(m); houses.push({ m, cluster: ci, ...m.userData.dims });
  }
  // 松林：湖岸外一圈，村子周围稀一些
  const N = [260, 420, 640][quality];
  const firs = new THREE.InstancedMesh(firGeometry(), firMat, N);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
  let k = 0;
  while (k < N) {
    const a = r() * Math.PI * 2, d = 96 + Math.pow(r(), .7) * 70;
    if (spots.some(([sa, sd]) => Math.abs(Math.atan2(Math.sin(a - sa), Math.cos(a - sa))) * d < 4.5 && Math.abs(d - sd) < 6)) continue;
    if (blocked(Math.cos(a) * d, Math.sin(a) * d, 1)) continue;
    const h = 2.6 + r() * 3.6 + (d - 96) * .03;
    P.set(Math.cos(a) * d, -.1, Math.sin(a) * d); Q.setFromAxisAngle(V(0, 1, 0), r() * 6.28); Sc.set(h * (.36 + r() * .1), h / 2.2, h * (.36 + r() * .1));
    M.compose(P, Q, Sc); firs.setMatrixAt(k++, M);
  }
  // 远岸教堂周围再补一片人家（业主：结尾的大俯拍要二十几座房子，钟声一下亮几家）。
  // 用单独的随机数，放在松树之后：原来的房子、松树的位置都不变；新房子压到的松树藏起来（缩成 0）
  const ch0 = houses.find(h => h.cluster === 0 && h.chapel);
  if (ch0) {
    const r2 = rng(97), cx = ch0.m.position.x, cz = ch0.m.position.z, added = [];
    for (let tries = 0; tries < 400 && added.length < 16; tries++) {
      const aa = r2() * Math.PI * 2, rr = 7 + Math.sqrt(r2()) * 30, x = cx + Math.cos(aa) * rr, z = cz + Math.sin(aa) * rr, dd = Math.hypot(x, z);
      if (dd < 100 || dd > 140 || blocked(x, z, 4)) continue;
      if (houses.some(o => Math.hypot(o.m.position.x - x, o.m.position.z - z) < 7.5)) continue;
      const m = house(r2); m.scale.setScalar(1.0 + r2() * .3); m.position.set(x, 0, z);
      m.rotation.y = Math.atan2(-x, -z) + (r2() - .5) * .9;   // 大致朝着湖，各家随意一点
      group.add(m); const h = { m, cluster: 0, extra: true, ...m.userData.dims }; houses.push(h); added.push(h);
    }
    const S0 = new THREE.Vector3(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) { firs.getMatrixAt(i, M); S0.setFromMatrixPosition(M); if (added.some(h => Math.hypot(h.m.position.x - S0.x, h.m.position.z - S0.z) < 4.2)) firs.setMatrixAt(i, Z); }
  }
  firs.instanceMatrix.needsUpdate = true; group.add(firs);

  // 窗的光点：远处的小窗不到一个像素，镜头一动就忽明忽灭（闪）。
  // 在每扇窗的位置放一颗柔光点，屏幕上至少有约 2.5 像素大，稳定地亮着；窗面本身调暗，只当底色。
  group.updateMatrixWorld(true);
  const gp = [], gb = [], W = new THREE.Vector3();
  group.traverse(o => { if (o.isMesh && (o.material === glow || o.material === glowDim)) { o.getWorldPosition(W); gp.push(W.x, W.y, W.z); gb.push(o.material === glow ? 1 : .55); } });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); pg.setAttribute('aB', new THREE.Float32BufferAttribute(gb, 1));
  const pm = new THREE.ShaderMaterial({
    uniforms: { uMin: { value: 2.6 * Math.min(2, devicePixelRatio || 1) }, uK: { value: 260 * Math.min(2, devicePixelRatio || 1) } },
    vertexShader: `attribute float aB; varying float vB; uniform float uMin, uK;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vB = aB;
        float px = uK / max(1.0, -mv.z); gl_PointSize = max(uMin, px);
        vB *= min(1.0, px / uMin * .5 + .5); }`,
    fragmentShader: `varying float vB; void main(){ float d = length(gl_PointCoord - .5) * 2.0; float a = smoothstep(1.0, 0.0, d); a *= a;
        gl_FragColor = vec4(vec3(1.0, .68, .32) * a * vB * 1.1, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; group.add(pts);
  glow.color.set(0xb8783a); glowDim.color.set(0x7a4c22);
  return { group, houses: houses.map(({ m, ...h }) => ({ ...h, mat: m.matrixWorld.clone() })) };
}

// 结尾的节日彩灯（业主要的"大俯拍"）：远岸教堂那一片二十几户人家，屋檐、山墙、屋脊挂一串串小灯，房子之间的小路立着灯笼。
// 钟声每敲一下，同时亮起其中几家（第一下是教堂和另外几家，第二下再几家，依次类推）；每家整座房子的灯一起、慢慢亮起来（约 1.2 秒），不跑、不闪。
// 平时全暗（前面的镜头看不到它们）；亮了以后一直亮着。houses：buildVillage 返回的；strikes：钟声每一下的时间（秒，时间线上的）
export function buildFestive(houses, strikes, { dpr = 1, chapelAt = null } = {}) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const ch = houses.find(h => h.cluster === 0 && h.chapel); if (!ch) return null;
  const C0 = V3(0, 0, 0).setFromMatrixPosition(ch.mat);
  const near = houses.filter(h => h.cluster === 0 && V3(0, 0, 0).setFromMatrixPosition(h.mat).distanceTo(C0) < 45);
  // 分组：教堂一定在第一下；其余按一个固定的乱序排开，第一下 4 家、第二下 7 家、第三下其余
  const rest = near.filter(h => h !== ch).map((h, i) => [h, (i * 7 + 3) % 11 + i * .01]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const order = [ch, ...rest], when = new Map();
  order.forEach((h, i) => when.set(h, (i === 0 && chapelAt != null ? chapelAt : strikes[i < 5 ? 0 : i < 12 ? 1 : 2]) + .15 + (i % 3) * .12));   // chapelAt：教堂可以单独先亮   // 同一下里的几家前后差一点点，不是一个开关
  const PAL = [[1, .72, .3], [1, .22, .14], [1, .85, .62], [.25, .9, .4]];   // 金、红、暖白、绿
  const pos = [], col = [], on = [], size = [], ph = [];
  const add = (p, c, t, sz) => { pos.push(p.x, p.y, p.z); col.push(...c); on.push(t); size.push(sz); ph.push(Math.random() * 6.28); };
  for (const h of order) {
    const t0 = when.get(h), loc = [], half = h.w / 2 + .25, D = h.d / 2 + .25, step = .45, H = h.h, rh = h.rh;
    const line = (a, b) => { const n = Math.max(1, Math.round(a.distanceTo(b) / step)); for (let i = 0; i <= n; i++) loc.push(a.clone().lerp(b, i / n)); };
    line(V3(-half, H, D + .02), V3(0, H + rh, D + .02)); line(V3(0, H + rh, D + .02), V3(half, H, D + .02));   // 正面山墙的两条斜边
    for (const sd of [-1, 1]) line(V3(sd * half, H - .16, D), V3(sd * half, H - .16, -D));                     // 两条屋檐（挂在雪檐下面，不被雪檐挡住）
    line(V3(0, H + rh + .05, D), V3(0, H + rh + .05, -D));                                                       // 屋脊
    if (h.chapel && h.tower) for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) line(V3(x * (h.tower.tw / 2 + .03), .3, h.tower.z + z * (h.tower.tw / 2 + .03)), V3(x * (h.tower.tw / 2 + .03), h.tower.th, h.tower.z + z * (h.tower.tw / 2 + .03)));   // 钟楼四条棱
    loc.forEach((l, i) => add(l.applyMatrix4(h.mat), PAL[i % 4], t0, 1));
  }
  // 小路上的灯笼：把这些人家连成一棵最小生成树（只连 25 米以内的），每隔 3 米一盏；两头的人家都亮了它才亮
  const P = order.map(h => V3(0, 0, 0).setFromMatrixPosition(h.mat)), inT = [0], left = P.map((_, i) => i).slice(1);
  while (left.length) {
    let best = null; for (const a of inT) for (const b of left) { const dd = P[a].distanceTo(P[b]); if (!best || dd < best[2]) best = [a, b, dd]; }
    inT.push(best[1]); left.splice(left.indexOf(best[1]), 1);
    if (best[2] > 25) continue;
    const n = Math.floor(best[2] / 3), t0 = Math.max(when.get(order[best[0]]), when.get(order[best[1]])) + .2;
    for (let i = 1; i < n; i++) { const q = P[best[0]].clone().lerp(P[best[1]], i / n); q.y = .9; add(q, [1, .55, .2], t0, 2.2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aOn', new THREE.Float32BufferAttribute(on, 1)); g.setAttribute('aS', new THREE.Float32BufferAttribute(size, 1)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  const k = Math.min(2, dpr);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: -1 }, uMin: { value: 3.6 * k }, uK: { value: 300 * k } },
    vertexShader: `attribute vec3 aC; attribute float aOn, aS, aPh; uniform float uT, uMin, uK; varying vec3 vC; varying float vB;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float lit = smoothstep(aOn, aOn + 1.2, uT);
        vB = lit * (.93 + .06 * sin(uT * 1.7 + aPh)); vC = aC;
        float px = uK * aS / max(1.0, -mv.z); gl_PointSize = vB > .001 ? max(uMin, px) : 0.0; }`,
    fragmentShader: `varying vec3 vC; varying float vB; void main(){ float d = length(gl_PointCoord - .5) * 2.0; float a = smoothstep(1.0, 0.0, d); a *= a; gl_FragColor = vec4(vC * a * vB * 1.7, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(g, mat); points.frustumCulled = false;
  const ctr = P.reduce((a, b) => a.add(b), V3(0, 0, 0)).multiplyScalar(1 / P.length);
  return { points, center: ctr, chapel: C0, count: on.length, houses: order.length, update(t) { mat.uniforms.uT.value = t; } };
}
