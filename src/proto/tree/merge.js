// 把一组里不会单独动的小零件按材质合并成一个网格：画面一模一样，绘制调用少很多（手机上每次绘制调用都很贵）。
// keep(o) 返回 true 的节点（会单独动的关节、实例化网格、粒子、灯、透明件……）连同它的子树都原样保留。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function mergeStatic(root, keep = () => false) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), buckets = new Map(), taken = [];
  (function walk(o) {
    for (const c of o.children) {
      if (keep(c)) continue;
      const leaf = c.children.length === 0;
      if (leaf && c.isMesh && !c.isInstancedMesh && !c.isSkinnedMesh && c.visible && !Array.isArray(c.material) && !c.material.transparent) {
        const key = c.material, list = buckets.get(key) || []; list.push(c); buckets.set(key, list); taken.push(c);
      } else if (!c.isLight) walk(c);
    }
  })(root);
  let merged = 0;
  for (const [mat, list] of buckets) {
    if (list.length < 2) continue;
    const geos = list.map(m => {
      let g = m.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      return g;
    });
    const hasColor = geos.some(g => g.attributes.color); if (hasColor) { if (!geos.every(g => g.attributes.color)) continue; }
    const allIdx = geos.every(g => g.index), mg = mergeGeometries(allIdx ? geos : geos.map(g => g.index ? g.toNonIndexed() : g));
    if (!mg) continue;
    const mesh = new THREE.Mesh(mg, mat); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; mesh.renderOrder = list[0].renderOrder;
    root.add(mesh); for (const m of list) m.parent.remove(m); merged += list.length;
  }
  return merged;
}
