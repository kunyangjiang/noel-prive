// 松枝花环、垂花和冬青：一条曲线上密密地插满短松针簇，点缀冬青红果和几颗小金珠；结一个红丝绒蝴蝶结。
// 都是实例化的小几何体，所以很便宜；颜色深绿偏冷（夜里），果子是饱满的红。
import * as THREE from 'three';

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function greenMaterials(envMap) {
  return {
    needle: new THREE.MeshStandardMaterial({ color: 0x1d3a26, roughness: .7, envMap, envMapIntensity: .35, emissive: 0x040a06 }),
    needleLight: new THREE.MeshStandardMaterial({ color: 0x2f5a35, roughness: .65, envMap, envMapIntensity: .4, emissive: 0x050c06 }),
    holly: new THREE.MeshStandardMaterial({ color: 0x163222, roughness: .3, metalness: .1, envMap, envMapIntensity: .8, emissive: 0x030806 }),
    berry: new THREE.MeshPhysicalMaterial({ color: 0xa00a14, roughness: .25, clearcoat: 1, clearcoatRoughness: .1, envMap, emissive: 0x2a0204 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd2a856, metalness: 1, roughness: .3, envMap, emissive: 0x2a1404 }),
    velvet: new THREE.MeshPhysicalMaterial({ color: 0x6a0a16, roughness: .68, sheen: .8, sheenColor: new THREE.Color(0xb83040), sheenRoughness: .5, envMap, envMapIntensity: .3, emissive: 0x180306 }),
  };
}

// 沿曲线的一条"松枝绳"：r = 粗细（米）；density = 每米多少簇
export function evergreen(curve, { r = .25, density = 60, berries = .5, seed = 1, mats }) {
  const g = new THREE.Group(), R = rng(seed), L = curve.getLength(), n = Math.max(8, Math.round(L * density));
  const needleGeo = new THREE.ConeGeometry(.018, 1, 4); needleGeo.translate(0, .5, 0);
  const sprig = Math.round(n * 7), a = new THREE.InstancedMesh(needleGeo, mats.needle, sprig), b = new THREE.InstancedMesh(needleGeo, mats.needleLight, Math.round(sprig * .35));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(0, 0, 0), S = V(1, 1, 1), up = V(0, 1, 0), d = V(0, 0, 0), T = V(0, 0, 0), N1 = V(0, 0, 0), N2 = V(0, 0, 0);
  let ka = 0, kb = 0;
  for (let i = 0; i < n; i++) {
    const u = (i + R()) / n; curve.getPointAt(u, P); curve.getTangentAt(u, T);
    N1.crossVectors(T, Math.abs(T.y) > .9 ? V(1, 0, 0) : up).normalize(); N2.crossVectors(T, N1).normalize();
    // 每一簇：从绳心往外张开的 7~9 根针
    for (let j = 0; j < 9; j++) {
      const ang = R() * Math.PI * 2, out = N1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(N2, Math.sin(ang)).addScaledVector(T, (R() - .5) * 1.2).normalize();
      Q.setFromUnitVectors(up, out); const len = r * (.7 + R() * .7);
      M.compose(P.clone().addScaledVector(out, r * .1), Q, S.set(1 + R(), len, 1 + R()));
      if (j < 7 && ka < sprig) a.setMatrixAt(ka++, M); else if (kb < b.count) b.setMatrixAt(kb++, M);
    }
  }
  a.count = ka; b.count = kb; g.add(a, b);
  // 冬青：成对的尖叶 + 三颗红果，隔一段一组
  const leaf = new THREE.SphereGeometry(1, 8, 5), berry = new THREE.SphereGeometry(1, 10, 8), bead = new THREE.SphereGeometry(1, 10, 8);
  const groups = Math.round(L * 2.2 * berries), lv = new THREE.InstancedMesh(leaf, mats.holly, groups * 2), bv = new THREE.InstancedMesh(berry, mats.berry, groups * 3), gv = new THREE.InstancedMesh(bead, mats.gold, Math.round(groups * .6) + 1);
  let kg = 0;
  for (let i = 0; i < groups; i++) {
    const u = (i + .5) / groups; curve.getPointAt(u, P); curve.getTangentAt(u, T); N1.crossVectors(T, up).normalize(); if (N1.lengthSq() < .01) N1.set(1, 0, 0);
    const front = V(0, 0, 1);   // 冬青朝向观众那一面
    const c = P.clone().addScaledVector(front, r * .7);
    for (let s = 0; s < 2; s++) { const dir = T.clone().multiplyScalar(s ? 1 : -1).add(V(0, .3, 0)).normalize(); Q.setFromUnitVectors(V(1, 0, 0), dir);
      M.compose(c.clone().addScaledVector(dir, r * .5), Q, S.set(r * .55, r * .2, r * .06)); lv.setMatrixAt(i * 2 + s, M); }
    for (let s = 0; s < 3; s++) { M.compose(c.clone().add(V((s - 1) * r * .16, (s === 1 ? .1 : -.02) * r, r * .12)), Q.identity(), S.setScalar(r * .13)); bv.setMatrixAt(i * 3 + s, M); }
    if (R() < .6 && kg < gv.count) { M.compose(P.clone().addScaledVector(front, r * .5).addScaledVector(T, r * .9), Q.identity(), S.setScalar(r * .1)); gv.setMatrixAt(kg++, M); }
  }
  gv.count = kg; g.add(lv, bv, gv);
  for (const m of g.children) m.frustumCulled = false;
  return g;
}

export function velvetBow(mats, s = 1) {
  const bow = new THREE.Group();
  for (const sd of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.32, .085, 10, 28), mats.velvet); loop.scale.set(1.3, .8, .45); loop.rotation.z = sd * .25; loop.position.set(sd * .38, .06, 0); bow.add(loop);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, .03), V(sd * .15, -.4, .07), V(sd * .1, -.8, .04), V(sd * .22, -1.15, .08)]), 16, .07, 8), mats.velvet); tail.scale.z = .45; bow.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.14, 14, 10), mats.velvet); knot.scale.set(1, 1.2, .7); bow.add(knot);
  bow.scale.setScalar(s); return bow;
}

// 花环：一圈松枝绳 + 底下一个蝴蝶结
export function wreath(R, mats, { thick = .3, seed = 3, bowScale = 1 } = {}) {
  const g = new THREE.Group();
  const pts = []; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; pts.push(V(Math.cos(a) * R, Math.sin(a) * R, 0)); }
  g.add(evergreen(new THREE.CatmullRomCurve3(pts, true), { r: thick, density: 70, berries: .9, seed, mats }));
  const b = velvetBow(mats, bowScale); b.position.set(0, -R, thick * .8); g.add(b);
  return g;
}
