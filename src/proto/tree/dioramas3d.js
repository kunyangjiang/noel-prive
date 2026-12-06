// 远岸上的五个小布景：五团火出发的地方，各是一关的材质（纸剧场、皮影、雪景球、毛毡、彩色玻璃）。
// 每个都立在一个积雪的小台座上；火在的时候它被照亮，火走了它就暗下去（setLit）。
// 局部坐标：+z 朝着大树（镜头多从树这边看过去），脚底 y = 0。尺寸按 90 米外能读出来做（2–4 米高）。
import * as THREE from 'three';

export function buildDioramas({ envMap = null, FIG }) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const warm = new THREE.Color(1, .62, .3);
  const snow = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: .8, emissive: 0x1a2232 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: .7, metalness: .2 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89a52, metalness: 1, roughness: .32, envMap, emissive: 0x2a1004 });
  const figTex = (name, px = 256, color = '#000', scaleY = 1) => { const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'); g.translate(px / 2, px / 2 + 8); g.scale(px / 130, px / 130 * scaleY); g.fillStyle = color; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round'; FIG[name](g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

  function plinth(r = 1.7) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, .35, 32), plinthMat); base.position.y = .17; g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, .05, 6, 48), brass); ring.rotation.x = Math.PI / 2; ring.position.y = .34; g.add(ring);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * .98, r, .08, 32), snow); cap.position.y = .38; g.add(cap);
    return g;
  }
  const mk = {
    // 纸剧场：一座折纸的小屋，纸是半透的，里面点着灯
    paper() {
      const g = new THREE.Group(), lit = [];
      const paper = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: .9, emissive: 0xffa050, emissiveIntensity: 0, side: THREE.DoubleSide }); lit.push([paper, .3]);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 1.6), paper); walls.position.y = 1.12; g.add(walls);
      const roofS = new THREE.Shape([new THREE.Vector2(-1.25, 0), new THREE.Vector2(1.25, 0), new THREE.Vector2(0, 1.05)]);
      const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofS, { depth: 1.9, bevelEnabled: false }), paper); roof.position.set(0, 1.82, -.95); g.add(roof);
      // 折痕：屋顶上几道深一点的线
      const crease = new THREE.MeshBasicMaterial({ color: 0x8a7a60 });
      for (const x of [-.6, 0, .6]) { const c = new THREE.Mesh(new THREE.BoxGeometry(.02, 1.42, .02), crease); c.position.set(x, 1.12, .81); g.add(c); }
      const winM = new THREE.MeshBasicMaterial({ color: 0xffc070 }); lit.push([winM, 'color']);
      for (const x of [-.5, .5]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(.38, .42), winM); w.position.set(x, 1.25, .81); g.add(w); }
      const door = new THREE.Mesh(new THREE.PlaneGeometry(.34, .62), winM); door.position.set(0, .73, .81); g.add(door);
      return { g, lit };
    },
    // 皮影：一块发光的纸幕，前面一只镂空的皮影鹿，用细杆撑着
    shadow() {
      const g = new THREE.Group(), lit = [];
      const screenM = new THREE.MeshStandardMaterial({ color: 0xe8d2a8, roughness: 1, emissive: 0xff9a40, emissiveIntensity: 0, side: THREE.DoubleSide }); lit.push([screenM, .9]);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.0), screenM); screen.position.set(0, 1.55, -.3); g.add(screen);
      const frameW = new THREE.MeshStandardMaterial({ color: 0x3a2214, roughness: .6 });
      for (const [w, h, x, y] of [[2.8, .12, 0, 2.6], [2.8, .12, 0, .5], [.12, 2.2, -1.36, 1.55], [.12, 2.2, 1.36, 1.55]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .12), frameW); b.position.set(x, y, -.3); g.add(b); }
      const deer = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: figTex('deer', 256, '#140a06'), transparent: true, alphaTest: .4, side: THREE.DoubleSide })); deer.position.set(-.05, 1.5, -.15); g.add(deer);
      for (const x of [-.3, .35]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.1), frameW); rod.position.set(x, .95, -.12); rod.rotation.z = x * .4; g.add(rod); }
      return { g, lit };
    },
    // 雪景球：玻璃球里一棵小松，球里的雪
    globe() {
      const g = new THREE.Group(), lit = [];
      const glass = new THREE.MeshStandardMaterial({ color: 0xcfe0ff, transparent: true, opacity: .2, roughness: .22, metalness: .4, envMap, envMapIntensity: 1.1, depthWrite: false });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.15, 48, 32), glass); ball.position.y = 1.65; g.add(ball);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.05, .45, 32), new THREE.MeshStandardMaterial({ color: 0x3e1219, roughness: .5 })); base.position.y = .6; g.add(base);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.92, .05, 6, 40), brass); rim.rotation.x = Math.PI / 2; rim.position.y = .82; g.add(rim);
      const firM = new THREE.MeshStandardMaterial({ color: 0x1d5a40, roughness: .8, emissive: 0xffa050, emissiveIntensity: 0 }); lit.push([firM, .35]);
      for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.55 - k * .14, .55, 10), firM); c.position.y = 1.15 + k * .32; g.add(c); }
      const inner = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc070 })); inner.position.y = 2.25; g.add(inner); lit.push([inner.material, 'color']);
      const flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 240 }, (_, i) => { const a = i * 2.4, r = Math.sqrt((i % 60) / 60) * .95, y = ((i * 37) % 100) / 100 * 1.6 - .5; return i % 3 === 0 ? Math.cos(a) * r : i % 3 === 1 ? y + 1.65 : Math.sin(a) * r; }), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 2.2 * Math.min(2, devicePixelRatio), sizeAttenuation: false, transparent: true, opacity: .8 }));
      g.add(flakes);
      return { g, lit };
    },
    // 毛毡：一只坐着的毛毡猫，圆圆的，毛茸茸的边
    felt() {
      const g = new THREE.Group(), lit = [];
      const wool = new THREE.MeshStandardMaterial({ color: 0x9a4a32, roughness: 1, emissive: 0xff8a40, emissiveIntensity: 0 }); lit.push([wool, .25]);
      const woolDark = new THREE.MeshStandardMaterial({ color: 0x5a2a1c, roughness: 1 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(.8, 24, 16), wool); body.scale.set(1, 1.15, .85); body.position.y = 1.2; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.55, 24, 16), wool); head.position.set(0, 2.3, .1); g.add(head);
      for (const sd of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(.2, .38, 12), wool); ear.position.set(sd * .32, 2.75, .05); ear.rotation.z = -sd * .3; g.add(ear);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x1a0c06 })); eye.position.set(sd * .2, 2.38, .6); g.add(eye); }
      const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.6, .55, -.2), V(1.1, .6, .3), V(.9, .55, .8), V(.3, .5, .9)]), 20, .13, 10), woolDark); g.add(tail);
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(.48, .1, 8, 24), new THREE.MeshStandardMaterial({ color: 0xd8c48a, roughness: 1 })); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.9; g.add(scarf);
      return { g, lit };
    },
    // 彩色玻璃：一座小教堂，窗格是彩色玻璃，铅条是深色的
    glass() {
      const g = new THREE.Group(), lit = [];
      const lead = new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: .5, metalness: .6, envMap });
      const nave = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 2.2), lead); nave.position.y = 1.15; g.add(nave);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(.8, 2.6, .8), lead); tower.position.set(0, 1.7, .9); g.add(tower);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(.6, 1.3, 4), lead); spire.position.set(0, 3.65, .9); spire.rotation.y = Math.PI / 4; g.add(spire);
      const cols = [0xd02030, 0x20a050, 0xf0a020, 0x3050e0];
      cols.forEach((c, i) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(.15) }); lit.push([m, 'glass', new THREE.Color(c)]);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(.22, .5), m);
        const k = i % 2, side = i < 2 ? 1 : -1; pane.position.set(side * .81, 1.2, -.5 + k * .7); pane.rotation.y = side * Math.PI / 2; g.add(pane); });
      const roseM = new THREE.MeshBasicMaterial({ color: 0x302010 }); lit.push([roseM, 'glass', new THREE.Color(0xffb050)]);
      const rose = new THREE.Mesh(new THREE.CircleGeometry(.26, 8), roseM); rose.position.set(0, 2.2, 1.31); g.add(rose);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(.34, .7), roseM); door.position.set(0, .75, 1.31); g.add(door);
      return { g, lit };
    },
  };
  const KIND = { paper: 'paper', shadow: 'shadow', globe: 'globe', felt: 'felt', glass: 'glass' };
  function make(kind) {
    const root = new THREE.Group(), p = plinth(kind === 'shadow' ? 1.8 : 1.6); root.add(p);
    const { g, lit } = mk[KIND[kind]](); g.position.y = .4; root.add(g);
    const light = new THREE.PointLight(0xffa050, 0, 9, 1.6); light.position.set(0, kind === 'paper' ? 1.5 : 2, kind === 'paper' ? 0 : 1.2); root.add(light);   // 纸房子：灯在屋里，透出来，而不是在墙外打一个亮斑
    function setLit(v) {
      for (const [m, how, col] of lit) {
        if (how === 'color') m.color.setRGB(.25 + .75 * v, .16 + .6 * v, .08 + .35 * v);
        else if (how === 'glass') m.color.copy(col).multiplyScalar(.12 + 1.4 * v);
        else m.emissiveIntensity = how * v;
      }
      light.intensity = 14 * v;
    }
    setLit(0);
    return { root, setLit };
  }
  return { make };
}
