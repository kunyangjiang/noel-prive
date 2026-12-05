// 木雕小鹿：车削、上漆的圣诞木雕风格。用几何体拼出来，带关节：走、低头刨雪、抬头看、回头看你、跳。
// 本地坐标：脚底在 y=0，面朝 +x，身高约 1；外面再整体缩放。
import * as THREE from 'three';
import { lacquer } from './mat.js';

// felt：毛毡玩偶版——同样的关节，但更圆、更鼓、更短胖（腿长不变，脚仍在 y=0）
export function createDeer({ felt = false } = {}) {
  const root = new THREE.Group();
  const body = lacquer(0x8a5634, .5), dark = lacquer(0x4a2e1c, .55), pale = lacquer(0xeadfcc, .5), horn = lacquer(0xd9c29a, .55);
  const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };

  const torso = new THREE.Group(); torso.position.y = .56; root.add(torso);
  const trunk = mk(felt ? new THREE.CapsuleGeometry(.19, .3, 8, 16) : new THREE.CapsuleGeometry(.15, .4, 4, 10), body); trunk.rotation.z = Math.PI / 2; torso.add(trunk);
  const belly = mk(felt ? new THREE.CapsuleGeometry(.13, .2, 6, 12) : new THREE.CapsuleGeometry(.1, .3, 3, 8), pale); belly.rotation.z = Math.PI / 2; belly.position.set(.02, -.07, 0); belly.scale.set(1, 1, .9); torso.add(belly);
  const tail = mk(felt ? new THREE.SphereGeometry(.06, 12, 8) : new THREE.ConeGeometry(.045, .12, 6), pale); tail.position.set(felt ? -.36 : -.33, .06, 0); tail.rotation.z = Math.PI * .7; torso.add(tail);

  // 脖子和头
  const neck = new THREE.Group(); neck.position.set(.24, .05, 0); torso.add(neck);
  const neckM = mk(felt ? new THREE.CapsuleGeometry(.085, .16, 6, 12) : new THREE.CylinderGeometry(.055, .075, .3, 8), body); neckM.position.set(.05, .13, 0); neckM.rotation.z = -.45; neck.add(neckM);
  const head = new THREE.Group(); head.position.set(.12, .3, 0); neck.add(head);
  const skull = mk(felt ? new THREE.CapsuleGeometry(.1, .07, 6, 14) : new THREE.CapsuleGeometry(.07, .1, 3, 8), body); skull.rotation.z = Math.PI / 2 - .25; head.add(skull);
  const snout = mk(felt ? new THREE.CapsuleGeometry(.055, .05, 6, 12) : new THREE.ConeGeometry(.045, .12, 7), body); snout.rotation.z = -Math.PI / 2 + .2; snout.position.set(.12, -.035, 0); head.add(snout);
  const nose = mk(new THREE.SphereGeometry(felt ? .032 : .022, 10, 8), felt ? lacquer(0xb8352a, .6) : dark); nose.position.set(.18, -.05, 0); head.add(nose);
  const eyeM = lacquer(0x1a120c, .2);
  [-1, 1].forEach(s => { const e = mk(new THREE.SphereGeometry(felt ? .019 : .014, 8, 6), eyeM); e.position.set(.05, .02, (felt ? .085 : .055) * s); head.add(e); });
  const ears = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(-.02, .06, .05 * s); head.add(g);
    const e = mk(felt ? new THREE.SphereGeometry(.05, 10, 8) : new THREE.ConeGeometry(.03, .1, 5), body); e.scale.set(felt ? .7 : 1, felt ? 1.3 : 1, .45); e.position.y = .05; e.rotation.x = s * .5; g.add(e);
    return g;
  });
  // 鹿角：车削的细枝
  [-1, 1].forEach(s => {
    const g = new THREE.Group(); g.position.set(-.03, .08, .035 * s); g.rotation.x = s * .35; head.add(g);
    const seg = (len, rot, at) => { const c = mk(felt ? new THREE.CapsuleGeometry(.022, Math.max(.01, len - .03), 4, 8) : new THREE.CylinderGeometry(.009, .013, len, 5), horn); c.position.copy(at).add(new THREE.Vector3(Math.sin(-rot) * len / 2, Math.cos(rot) * len / 2, 0)); c.rotation.z = rot; g.add(c); };
    seg(.2, .25, new THREE.Vector3(0, 0, 0));
    seg(.09, -.5, new THREE.Vector3(-.02, .09, 0));
    seg(.08, .9, new THREE.Vector3(-.04, .16, 0));
  });

  // 毛毡版：脖子上一圈朱红的毡围巾
  if (felt) { const sg = new THREE.TorusGeometry(.085, .035, 8, 18); sg.rotateX(Math.PI / 2); const scarf = mk(sg, lacquer(0xb8352a, .6)); scarf.rotation.z = -.45; scarf.position.set(.03, .05, 0); neck.add(scarf); }
  // 腿：在髋/肩处转动
  const legs = [[.19, .075], [.19, -.075], [-.19, .075], [-.19, -.075]].map(([x, z], i) => {
    const hip = new THREE.Group(); hip.position.set(felt ? x * .85 : x, -.04, felt ? z * 1.25 : z); torso.add(hip);
    const upper = mk(felt ? new THREE.CapsuleGeometry(.055, .19, 4, 10) : new THREE.CylinderGeometry(.036, .03, .3, 6), body); upper.position.y = -.15; hip.add(upper);
    const knee = new THREE.Group(); knee.position.y = -.3; hip.add(knee);
    const lower = mk(felt ? new THREE.CapsuleGeometry(.044, .135, 4, 10) : new THREE.CylinderGeometry(.026, .022, .22, 6), body); lower.position.y = -.11; knee.add(lower);
    const hoof = mk(felt ? new THREE.SphereGeometry(.046, 10, 8) : new THREE.CylinderGeometry(.022, .026, .04, 6), dark); hoof.position.y = -.23; knee.add(hoof);
    return { hip, knee, front: i < 2 };
  });

  const st = { walk: 0, moving: 0, face: 1, faceA: 0, look: 0, lookA: 0, paw: 0, pawT: 0, pitch: 0, pitchA: 0, hop: 0, earT: 0, turn: 0 };
  root.userData.parts = { torso, neck, head, legs, ears };

  /** 每帧：mode = { moving, walk, face(±1), why, hop(0..1), lookAtCam(0..1) } */
  function update(dt, m, t) {
    st.moving += ((m.moving ? 1 : 0) - st.moving) * Math.min(1, dt * 8);
    const faceTarget = m.face > 0 ? 0 : Math.PI;
    st.faceA += (faceTarget - st.faceA) * Math.min(1, dt * 6);
    root.rotation.y = st.faceA;
    const w = m.walk * 1.4;
    legs.forEach((l, i) => {
      const ph = w + (i === 0 || i === 3 ? 0 : Math.PI);
      l.hip.rotation.z = Math.sin(ph) * .42 * st.moving;
      l.knee.rotation.z = (Math.max(0, -Math.cos(ph)) * -.55) * st.moving * (l.front ? 1 : -1);
    });
    // 跳：只抬身体（腿长在身体上），不改 root 的位置——root 由舞台摆放
    torso.position.y = .56 + Math.abs(Math.sin(w)) * .025 * st.moving + (m.hop || 0);
    // 被挡住：粉雪 → 前蹄刨；冰水/裂缝 → 低头看；暗 → 抬头张望
    let pitch = 0, look = m.lookAtCam || 0;
    if (m.why === 'powder' || m.why === 'drift') { st.pawT += dt; const p = Math.max(0, Math.sin(st.pawT * 7)); legs[0].hip.rotation.z = -.9 * p; legs[0].knee.rotation.z = -1.1 * p; pitch = .35; }
    else if (m.why === 'pond' || m.why === 'water' || m.why === 'crack' || m.why === 'hole' || m.why === 'gully') pitch = .6;
    else if (m.why === 'dark') pitch = -.35;
    st.pitchA += (pitch - st.pitchA) * Math.min(1, dt * 4);
    st.lookA += (look - st.lookA) * Math.min(1, dt * 5);
    neck.rotation.z = -st.pitchA * .8;
    head.rotation.z = -st.pitchA * .4;
    head.rotation.y = st.lookA * (m.face > 0 ? -1.1 : 1.1);
    neck.rotation.y = st.lookA * (m.face > 0 ? -.4 : .4);
    st.earT -= dt; if (st.earT < 0) st.earT = 2 + Math.random() * 4;
    const flick = st.earT < .15 ? Math.sin(st.earT * 40) * .5 : 0;
    ears.forEach((e, i) => { e.rotation.z = flick * (i ? 1 : -1) + Math.sin(t * 1.3 + i) * .05; });
  }
  return { root, update };
}
