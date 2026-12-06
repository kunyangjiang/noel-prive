// 对岸的村庄与松林：立体的小屋、教堂、雪松（替换原来的平面黑剪影）。
// 语言：深色木墙、厚厚的雪顶（月光下偏冷）、暖的小窗；松树是三层的雪松，雪积在每一层的上沿。
// 都很远（湖岸 96 米以外），所以几何体简单，靠轮廓、雪线和窗的光取胜。
import * as THREE from 'three';

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export function buildVillage({ envMap = null, quality = 2, avoid = [] } = {}) {
  const blocked = (x, z, pad = 0) => avoid.some(a => Math.hypot(x - a.x, z - a.z) < a.r + pad);
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: .9, metalness: 0, envMap, envMapIntensity: .2 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: .9, envMap, envMapIntensity: .2 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: .8, envMap, envMapIntensity: .4, emissive: 0x1a2232 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffb35a });
  const glowDim = new THREE.MeshBasicMaterial({ color: 0xc07a34 });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // 坡屋顶：两片雪板 + 山墙三角
  function gableRoof(w, d, h, over = .25) {
    const g = new THREE.Group(), half = w / 2 + over, slope = Math.hypot(half, h), ang = Math.atan2(h, half);
    for (const sd of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(slope, .22, d + over * 2), snow);
      p.position.set(sd * half / 2, h / 2, 0); p.rotation.z = -sd * ang; g.add(p);
    }
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), wood); m.position.z = sd * d / 2; if (sd < 0) m.rotation.y = Math.PI; g.add(m); }
    return g;
  }
  function window_(w, h, dim) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dim ? glowDim : glow); return m; }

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
    }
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
  const spots = [];
  // 两处村子：一处在树后（远岸），一处在左前方的岸上
  const clusters = [{ a: -Math.PI / 2, spread: 1.5, n: 16 }, { a: 1.82, spread: .6, n: 7 }];
  let chapels = 0;
  for (const c of clusters) for (let i = 0; i < c.n; i++) {
    const a = c.a + (r() - .5) * c.spread, d = 100 + r() * 22;
    if (blocked(Math.cos(a) * d, Math.sin(a) * d, 4)) continue;
    const isChapel = (i === 5 && chapels < 2) || (c.n === 7 && i === 3);
    const m = isChapel ? (chapels++, chapel(r)) : house(r);
    const s = 1.05 + r() * .3; m.scale.setScalar(s);
    m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    m.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) + (r() - .5) * .5;   // 正面大致朝着湖
    group.add(m); spots.push([a, d]);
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
  return { group };
}
