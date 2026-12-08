// 窗所在的那间屋子，从湖上看的样子：一座雪里的木筋灰泥小屋（尺寸跟着屋里那只盒子走）。
// 只在最后一镜（光飞回窗前）出现：要像故事书里的家——厚雪顶、挂冰凌、窗边一盏铁灯、窗里是暖的。
// 局部约定：x 横、y 上、正面（朝湖）在 z0 - T 处朝 -z；屋子向 +z 延伸 D 米。
import * as THREE from 'three';
import { mergeStatic } from './merge.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { greenMaterials, evergreen, wreath, velvetBow } from './greenery3d.js';

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function grainCanvas(base, spread, seed, lines = 0) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = (r() - .5) * spread; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  // 石块：横向的灰缝
  for (let k = 0; k < lines; k++) { const y = (k + .5) * 256 / lines; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, y, 256, 2); for (let j = 0; j < 4; j++) g.fillRect(((j + (k % 2) * .5) * 64 + r() * 6) % 256, y - 256 / lines, 2, 256 / lines); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function buildCottageExterior({ envMap = null, W = 30, H = 22, D = 26, z: z0 = 0, win }) {
  const g = new THREE.Group();
  const HW = W / 2 + .2, RIDGE = H + 9, T = .5, zf = z0 - T - .3;          // 正面那块墙的外表面在 zf（整块墙要在窗框的铜底板后面留出空隙，不然两层贴在一起，镜头一动就"打架"闪烁）
  const plasterTex = grainCanvas('#8c8378', .1, 7); plasterTex.repeat.set(1 / 4, 1 / 4);
  const stoneTex = grainCanvas('#5c5852', .16, 11, 4); stoneTex.repeat.set(1 / 3, 1 / 3);
  const plaster = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: .95, envMap, envMapIntensity: .25, emissive: 0x0b0e16 });
  const stone = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: .9, envMap, envMapIntensity: .25, emissive: 0x08090d });
  const timber = new THREE.MeshStandardMaterial({ color: 0x2b1b11, roughness: .8, envMap, envMapIntensity: .3 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xe4ebf4, roughness: .75, envMap, envMapIntensity: .5, emissive: 0x18202e });
  const icicles = [];
  const ice = new THREE.MeshPhysicalMaterial({ color: 0xcfe4f4, roughness: .08, metalness: 0, transmission: .4, thickness: .2, transparent: true, opacity: .8, emissive: 0x101c28, envMap });
  const iron = new THREE.MeshStandardMaterial({ color: 0x18140f, roughness: .5, metalness: .7, envMap });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffb860 });
  const box = (w, h, d, m, x, y, z, rz = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.z = rz; g.add(b); return b; };

  // —— 正面：山墙形的一整块墙，拱窗处挖空；有厚度，所以窗洞有一圈墙的侧面（窗台深）——
  const { w: ww, bot, h: wh } = win, ax = ww / 2, ay = bot + wh - ax;
  const s = new THREE.Shape(); s.moveTo(-HW, -1.5); s.lineTo(HW, -1.5); s.lineTo(HW, H); s.lineTo(0, RIDGE); s.lineTo(-HW, H); s.closePath();
  const hole = new THREE.Path(); hole.moveTo(-ax, bot); hole.lineTo(ax, bot); hole.lineTo(ax, ay); hole.absarc(0, ay, ax, 0, Math.PI, false); hole.lineTo(-ax, bot); s.holes.push(hole);
  const front = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false, curveSegments: 40 }), plaster);
  front.position.z = zf; g.add(front);

  // 侧墙、后墙的外面（屋里那只盒子的墙只朝里画）
  for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(D + T, H + 1.5), plaster); m.position.set(sd * HW, H / 2 - .75, z0 + D / 2 - T / 2); m.rotation.y = sd * Math.PI / 2; g.add(m); }
  { const bs = new THREE.Shape(); bs.moveTo(-HW, -1.5); bs.lineTo(HW, -1.5); bs.lineTo(HW, H); bs.lineTo(0, RIDGE); bs.lineTo(-HW, H); bs.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(bs), plaster); m.position.z = z0 + D + .05; g.add(m); }

  // —— 石头墙基 ——
  box(2 * HW + .3, 3.9, T + .3, stone, 0, .45, zf + T / 2 - .1);
  for (const sd of [-1, 1]) box(1.1, H + 1.5, 1.1, stone, sd * (HW - .3), H / 2 - .75, zf - .05);   // 转角的石柱

  // —— 木筋：横梁、立柱、斜撑、山墙上的中柱与人字撑 ——
  const TB = .42, zt = zf - .12;
  box(2 * HW, TB, .3, timber, 0, 2.6, zt); box(2 * HW, TB, .3, timber, 0, H - .2, zt); box(2 * HW, TB, .3, timber, 0, 20.1, zt);
  for (const x of [-9.4, 9.4]) box(TB, 17.5, .3, timber, x, 11.35, zt);
  const beam = (x1, y1, x2, y2) => box(Math.hypot(x2 - x1, y2 - y1), TB, .3, timber, (x1 + x2) / 2, (y1 + y2) / 2, zt, Math.atan2(y2 - y1, x2 - x1));
  for (const sd of [-1, 1]) { beam(sd * 9.4, 2.8, sd * 14.4, 9); beam(sd * 9.4, 19.9, sd * 14.4, 13.7); }
  box(TB, RIDGE - H - .6, .3, timber, 0, (H + RIDGE) / 2 - .3, zt);
  for (const sd of [-1, 1]) beam(0, H + .2, sd * 6.2, H + 5.4);

  // —— 两侧的小窗：暖光，十字窗棂，雪落在窗台上 ——
  for (const sd of [-1, 1]) {
    const x = sd * 12.0, y = 11.3;
    box(1.9, 2.7, .1, warm, x, y, zf - .02);
    box(2.3, .22, .3, timber, x, y + 1.45, zt); box(2.3, .22, .3, timber, x, y - 1.45, zt);
    box(.22, 3.1, .3, timber, x - 1.05, y, zt); box(.22, 3.1, .3, timber, x + 1.05, y, zt);
    box(.12, 2.7, .2, timber, x, y, zt); box(1.9, .12, .2, timber, x, y + .25, zt);
    box(2.6, .2, .7, stone, x, y - 1.65, zf - .3); box(2.5, .16, .66, snow, x, y - 1.5, zf - .3);
  }

  // —— 大窗外的一圈石拱（拱石一块块排开），和外窗台 ——
  const VN = 17, RO = ax + .75;
  for (let i = 0; i < VN; i++) {
    const a = Math.PI * (i + .5) / VN, cx = Math.cos(a) * (ax + .37), cy = ay + Math.sin(a) * (ax + .37);
    const v = box(.74, i === (VN - 1) / 2 ? 1.0 : .62 * Math.PI * RO / VN / .62, .4, stone, cx, cy + (i === (VN - 1) / 2 ? .14 : 0), zf - .15);
    v.rotation.z = a - Math.PI / 2; v.scale.y = .92;
  }
  for (let k = 0; k * 1.05 < ay - bot; k++) for (const sd of [-1, 1]) box(k % 2 ? .62 : .9, .95, .4, stone, sd * (ax + (k % 2 ? .31 : .45)), bot + .5 + k * 1.05, zf - .15);
  box(ww + 2.4, .35, 1.1, stone, 0, bot - .2, zf - .35);
  box(ww + 2.2, .28, 1.0, snow, 0, bot + .1, zf - .35);

  // —— 屋顶：两片厚雪板，前后都挑出来；底下一条深色的封檐板 ——
  const OV = 1.4, ang = Math.atan2(RIDGE - H, HW), L = Math.hypot(HW, RIDGE - H) + OV, RD0 = zf - 1.3, RD1 = z0 + D + 1.2;
  for (const sd of [-1, 1]) {
    const mx = sd * (HW - (L - OV) / 2 + OV / 2) * 1 + 0, cx = sd * (HW + OV * Math.cos(ang)) / 2, cy = (H - OV * Math.sin(ang) + RIDGE) / 2;
    const nx = -sd * Math.sin(ang), ny = Math.cos(ang);
    const board = box(L, .45, RD1 - RD0, timber, cx + nx * .22, cy + ny * .22, (RD0 + RD1) / 2, sd * -ang); void mx;
    const sn = box(L + .25, .75, RD1 - RD0 + .3, snow, cx + nx * .78, cy + ny * .78, (RD0 + RD1) / 2, sd * -ang);
    // 雪板前沿圆一点：沿边一根卧着的圆柱
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, L + .2, 10), snow); lip.rotation.z = Math.PI / 2 - sd * ang;
    lip.position.set(cx + nx * .7, cy + ny * .7, RD0 - .1); g.add(lip);
    // 冰凌：挂在封檐板下沿
    const r = rng(sd > 0 ? 5 : 9);
    for (let i = 0; i < 26; i++) {
      const u = (i + r() * .6) / 26, px = sd * (HW + OV * Math.cos(ang)) * (1 - u), py = (H - OV * Math.sin(ang)) * (1 - u) + RIDGE * u;
      const len = .35 + r() * (u < .3 ? 1.6 : .7);
      const c = new THREE.Mesh(new THREE.ConeGeometry(.07 + r() * .05, len, 6), ice); c.rotation.x = Math.PI;
      c.position.set(px - nx * .05, py - len / 2 - .05, RD0 + .15); icicles.push(c);
    }
  }
  box(.9, .9, RD1 - RD0 + .3, snow, 0, RIDGE + 1.05, (RD0 + RD1) / 2).rotation.z = Math.PI / 4;
  // 烟囱
  box(1.8, 8, 1.8, stone, 6.5, RIDGE - 1, z0 + D * .62);
  box(2.2, .35, 2.2, stone, 6.5, RIDGE + 3.1, z0 + D * .62);
  box(2.1, .4, 2.1, snow, 6.5, RIDGE + 3.45, z0 + D * .62);

  // —— 窗边的一盏铁灯：照亮墙和雪 ——
  const LX = -ax - 2.6, LY = 9.2, LZ = zf - 1.0;
  box(.12, .12, 1.0, iron, LX, LY + 1.1, zf - .5);
  box(.1, .6, .1, iron, LX, LY + .8, LZ);
  box(.6, .1, .6, iron, LX, LY + .45, LZ); box(.5, .1, .5, iron, LX, LY - .45, LZ);
  for (const [dx, dz] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]]) box(.05, .9, .05, iron, LX + dx, LY, LZ + dz);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), warm); flame.position.set(LX, LY, LZ); flame.scale.y = 1.5; g.add(flame);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(.45, .45, 4), iron); cap.rotation.y = Math.PI / 4; cap.position.set(LX, LY + .72, LZ); g.add(cap);
  const capSnow = new THREE.Mesh(new THREE.ConeGeometry(.38, .25, 4), snow); capSnow.rotation.y = Math.PI / 4; capSnow.position.set(LX, LY + .9, LZ); g.add(capSnow);
  const lampL = new THREE.PointLight(0xffaa55, 9, 16, 1.5); lampL.position.set(LX, LY, LZ - .4); g.add(lampL);
  // 大窗里透出来的光，照在窗前的雪上
  const spill = new THREE.PointLight(0xffa860, 14, 22, 1.6); spill.position.set(0, bot + 4, zf - 2.5); g.add(spill);

  // —— 圣诞：山墙上一个大花环、大窗的石拱上搭一条松枝垂花（拱顶系红结）、两扇小窗各挂一个小花环 ——
  { const gm = greenMaterials(envMap), face = o => { o.rotation.y = Math.PI; return o; };   // 绿植默认朝 +z，这面墙朝 -z
    const big = face(wreath(1.7, gm, { thick: .34, seed: 11, bowScale: 1.1 })); big.position.set(0, H + 3.6, zf - .25); g.add(big);
    const pts = []; for (let i = 0; i <= 28; i++) { const u = i / 28, a = Math.PI * (.93 - .86 * u), rr = ax + 1.05 - .35 * Math.sin(u * Math.PI * 4) ** 2; pts.push(new THREE.Vector3(Math.cos(a) * rr, ay + Math.sin(a) * rr, 0)); }
    const swag = face(evergreen(new THREE.CatmullRomCurve3(pts), { r: .32, density: 55, berries: .8, seed: 5, mats: gm })); swag.position.z = zf - .45; g.add(swag);
    const kb = face(velvetBow(gm, 1.2)); kb.position.set(0, ay + ax + 1.15, zf - .7); g.add(kb);
    for (const sd of [-1, 1]) { const w = face(wreath(.72, gm, { thick: .2, seed: sd > 0 ? 7 : 9, bowScale: .55 })); w.position.set(sd * 12.0, 11.5, zf - .4); g.add(w); }
  }

  // —— 墙根的雪堆 ——
  const r = rng(21);
  for (let i = 0; i < 9; i++) {
    const x = -HW + (i + .5) * 2 * HW / 9 + (r() - .5) * 1.5;
    const d = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), snow);
    d.scale.set(2.4 + r() * 1.5, .9 + r() * .9 + (Math.abs(x) > 9 ? .6 : 0), 1.6 + r() * .6); d.position.set(x, -.1, zf - d.scale.z + .3);   // 只堆在墙外，不穿进屋里 g.add(d);
  }
  // 冰凌：52 根同一种透射材质，合成一个网格（每根原来都是一次绘制，透射那一遍里还要再画一次）。它们挂成一排、在画面里互不重叠，合并不改变样子
  { const geos = icicles.map(c => { c.updateMatrix(); const q = c.geometry.clone(); q.applyMatrix4(c.matrix); return q; });
    const m = new THREE.Mesh(mergeGeometries(geos), ice); m.name = 'icicles'; g.add(m); }
  mergeStatic(g, c => c.isInstancedMesh || c.isPoints);   // 屋外墙的零件按材质合并（都是静态的）
  return g;
}
