// 窗台边的一顶红帽子：主人今晚不在场，只把帽子留在了窗台上。
// 一顶软的毡帽：帽身立在窗台上，帽尖往一边耷拉下来，尖上的白绒球落在窗台上；帽口一圈白绒边。
// 局部坐标：帽口中心为原点，y 向上，帽尖往 +z 耷拉。单位：米。
import * as THREE from 'three';

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// 毡的纹理：细密的纤维点，平涂的红一近看就像塑料
function feltTex(base, seed) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) { const l = r() < .5 ? 0 : 255; g.fillStyle = `rgba(${l},${l},${l},${.03 + r() * .05})`; g.fillRect(r() * 128, r() * 128, 1 + r() * 2, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// 一团绒：每个点沿法线往外随机鼓一点（同一位置的点鼓得一样，接缝不裂），边缘不是光滑的
function fluff(geo, amt, seed) {
  const p = geo.attributes.position, nm = geo.attributes.normal, r = rng(seed), v = new THREE.Vector3(), seen = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const k = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    if (!seen.has(k)) seen.set(k, (r() - .5) * amt);
    const d = seen.get(k); p.setXYZ(i, v.x + nm.getX(i) * d, v.y + nm.getY(i) * d, v.z + nm.getZ(i) * d);
  }
  geo.computeVertexNormals(); return geo;
}

export function buildSantaHat({ R = .36, seed = 7 } = {}) {
  const group = new THREE.Group();
  // 帽身的中线：先直直往上，再往一边折过去，帽尖耷拉下来，绒球落在窗台上
  const curve = new THREE.CatmullRomCurve3([
    [0, 0, 0], [0, .4, -.02], [0, .66, .08], [.01, .74, .3], [.02, .6, .5], [.02, .36, .62], [.02, .17, .7],
  ].map(a => new THREE.Vector3(...a)), false, 'catmullrom', .5);
  const N = 48, M = 28, fr = curve.computeFrenetFrames(N, false), pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, c = curve.getPointAt(u);
    // 帽口最宽，往上慢慢收；折的那一段压扁一点（软的毡被自己的重量压塌）
    const r = R * Math.pow(1 - u, .85) + .012, squash = 1 - .28 * Math.exp(-((u - .42) ** 2) / .02);
    for (let j = 0; j <= M; j++) {
      const a = j / M * Math.PI * 2, n = fr.normals[i], b = fr.binormals[i];
      // 起点那一圈要水平（帽口平放在窗台上），之后才跟着中线的法向走
      const w = Math.min(1, u * 6), nx = n.clone().lerp(new THREE.Vector3(1, 0, 0), 1 - w).normalize(), bx = b.clone().lerp(new THREE.Vector3(0, 0, 1), 1 - w).normalize();
      pos.push(c.x + (nx.x * Math.cos(a) + bx.x * Math.sin(a) * squash) * r, c.y + (nx.y * Math.cos(a) + bx.y * Math.sin(a) * squash) * r, c.z + (nx.z * Math.cos(a) + bx.z * Math.sin(a) * squash) * r);
      uv.push(j / M * 3, u * 4);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); body.setIndex(idx); body.computeVertexNormals();
  const red = new THREE.MeshStandardMaterial({ map: feltTex('#a8161f', seed), roughness: .95, metalness: 0, emissive: 0x2a0306, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(body, red));

  const furMat = new THREE.MeshStandardMaterial({ map: feltTex('#f3ece0', seed + 1), roughness: 1, metalness: 0, emissive: 0x2a2520 });
  // 帽口一圈白绒边
  const trim = new THREE.Mesh(fluff(new THREE.TorusGeometry(R + .02, .075, 10, 48), .035, seed + 2), furMat);
  trim.rotation.x = Math.PI / 2; trim.position.y = .06; trim.scale.z = 1.25; group.add(trim);
  // 帽尖的绒球
  const ball = new THREE.Mesh(fluff(new THREE.IcosahedronGeometry(.1, 3), .04, seed + 3), furMat);
  ball.position.copy(curve.getPointAt(1)).add(new THREE.Vector3(0, -.06, 0)); group.add(ball);
  return group;
}
