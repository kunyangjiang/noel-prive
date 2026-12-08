// 原型 A · 标志性画面与材质研究。入口：/tree-a.html
//   ?form=T01|T02|T03   三种树形（建筑 / 有机 / 实体与光之间）
//   ?q=0|1|2            画质档（默认：手机 1，电脑 2）
//   ?L=0..1             世界被点亮的程度（默认 1 = 高潮之后）
//   ?shot=hero|mid|near|macro|shadow
// 底部的面板：切镜头、拖动"点亮"、播放 0→1、切树形；右上角的点可以藏起面板，只看画面。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildWorld } from './world.js';

const qs = new URLSearchParams(location.search);
const mobile = matchMedia('(pointer: coarse)').matches;
const quality = qs.has('q') ? +qs.get('q') : mobile ? 1 : 2;
const form = (qs.get('form') || 'T02').toUpperCase();

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][quality]));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .05, 2000);
const world = buildWorld(renderer, { quality, form });
const { scene } = world;

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality >= 1 ? 4 : 0 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .5, 1.0);
composer.addPass(bloom); composer.addPass(new OutputPass());
function resize() {
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth / 2, innerHeight / 2);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- 镜头 ---------- */
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = .08; controls.rotateSpeed = .5; controls.zoomSpeed = .6;
function frondFor(pred) { return world.fronds.find(pred) || world.fronds[0]; }
const SHOTS = {
  hero: () => ({ pos: new THREE.Vector3(0, 1.25, 62), look: new THREE.Vector3(0, 3, 0), fov: 58 }),
  mid: () => ({ pos: new THREE.Vector3(9, 9, 25), look: new THREE.Vector3(0, 13, 0), fov: 42 }),
  shadow: () => ({ pos: new THREE.Vector3(30, 7, 42), look: new THREE.Vector3(-36, 7, 145), fov: 46 }),
  near: () => {
    const f = frondFor(f => f.main && f.cell < 6 && f.h > .25 && f.h < .5 && Math.abs(((f.az - Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < .7);
    const m = new THREE.Vector3(.31, 0, -f.droop * .096).applyMatrix4(f.matrix);
    const n = new THREE.Vector3(0, 0, 1).transformDirection(f.matrix); if (n.y < 0) n.negate();
    const out = new THREE.Vector3(Math.cos(f.az), 0, Math.sin(f.az));
    const d = f.len * .62;
    return { pos: m.clone().addScaledVector(n, d * .75).addScaledVector(out, d * .7), look: m, fov: 40 };
  },
  macro: () => {
    const f = frondFor(f => f.main && f.h > .2 && f.h < .45 && Math.abs(((f.az - Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < .8);
    const m = new THREE.Vector3(.58, 0, -f.droop * .336).applyMatrix4(f.matrix);
    const n = new THREE.Vector3(0, 0, 1).transformDirection(f.matrix); if (n.y < 0) n.negate();
    const out = new THREE.Vector3(Math.cos(f.az), 0, Math.sin(f.az));
    const d = f.len * .2;
    return { pos: m.clone().addScaledVector(n, d).addScaledVector(out, d * .5), look: m, fov: 32 };
  },
};
let tween = null;
function goShot(name, instant = false) {
  const s = SHOTS[name](); controls.target.copy(s.look);
  if (instant) { camera.position.copy(s.pos); camera.fov = s.fov; camera.updateProjectionMatrix(); controls.update(); return; }
  tween = { t: 0, p0: camera.position.clone(), p1: s.pos, l0: controls.target.clone(), l1: s.look, f0: camera.fov, f1: s.fov };
}
goShot(qs.get('shot') || 'hero', true);

/* ---------- 面板 ---------- */
const ui = document.createElement('div'); ui.className = 'ui';
ui.innerHTML = `
  <div class="row">${['hero:全景', 'mid:中景', 'near:近景', 'macro:特写', 'shadow:鹿影'].map(s => { const [k, v] = s.split(':'); return `<button data-shot="${k}">${v}</button>`; }).join('')}</div>
  <div class="row"><button id="play">▶</button><input id="L" type="range" min="0" max="1" step=".001" value="${qs.get('L') ?? 1}"><span id="Lv"></span></div>
  <div class="row">${['T01:建筑', 'T02:有机', 'T03:物与光'].map(s => { const [k, v] = s.split(':'); return `<button data-form="${k}" class="${k === form ? 'on' : ''}">${k} ${v}</button>`; }).join('')}</div>
  <div class="row small"><span id="stat"></span>${[0, 1, 2].map(q => `<button data-q="${q}" class="${q === quality ? 'on' : ''}">画质${q}</button>`).join('')}</div>`;
document.body.appendChild(ui);
const dot = document.createElement('div'); dot.className = 'dot'; document.body.appendChild(dot);
dot.onclick = () => ui.classList.toggle('hide');
ui.querySelectorAll('[data-shot]').forEach(b => b.onclick = () => goShot(b.dataset.shot));
ui.querySelectorAll('[data-form]').forEach(b => b.onclick = () => { qs.set('form', b.dataset.form); location.search = qs; });
ui.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { qs.set('q', b.dataset.q); location.search = qs; });
const Lin = ui.querySelector('#L'), Lv = ui.querySelector('#Lv');
let playing = null;
Lin.oninput = () => { playing = null; world.setL(+Lin.value); };
ui.querySelector('#play').onclick = () => { playing = { t0: performance.now() }; };
world.setL(+Lin.value);

/* ---------- 帧 ---------- */
const stat = ui.querySelector('#stat');
let last = performance.now(), acc = 0, frames = 0, fps = 0;
const t0 = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  acc += dt; frames++; if (acc > .5) { fps = frames / acc; acc = 0; frames = 0; stat.textContent = `${fps.toFixed(0)} fps · ${renderer.info.render.calls} 次绘制 · ${(renderer.info.render.triangles / 1000).toFixed(0)}k 三角形`; }
  if (playing) { const L = Math.min(1, (now - playing.t0) / 16000); Lin.value = L; world.setL(L); if (L >= 1) playing = null; }
  Lv.textContent = (+Lin.value).toFixed(2);
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / 1.6); const e = tween.t * tween.t * (3 - 2 * tween.t);
    camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.l0, tween.l1, e);
    camera.fov = tween.f0 + (tween.f1 - tween.f0) * e; camera.updateProjectionMatrix();
    if (tween.t >= 1) tween = null;
  }
  controls.update();
  world.update((now - t0) / 1000, camera);
  renderer.info.reset(); renderer.info.autoReset = false;
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__tree = { world, camera, goShot, renderer, view(p, l, fov) { tween = null; camera.position.set(...p); controls.target.set(...l); camera.fov = fov; camera.updateProjectionMatrix(); controls.update(); } };
