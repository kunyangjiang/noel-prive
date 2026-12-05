// 材质：木头、黄铜、雪（粉雪/湿雪）、玻璃、天幕。全部程序生成，不用外部贴图。
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** 木纹贴图：沿 v 方向的年轮纹，带一点扭动和暗色的细纹 */
export function woodTexture(base = [92, 60, 38], seed = 3) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d'), r = rng(seed);
  const img = g.createImageData(c.width, c.height), d = img.data;
  const waves = [...Array(6)].map(() => [r() * 6.28, .5 + r() * 2.5, r() * 6]);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    let w = 0; waves.forEach(([p, f, a]) => { w += Math.sin(y * .012 * f + p) * a; });
    const ring = Math.sin((x + w) * .22 + Math.sin(y * .02) * 1.5);
    const fine = Math.sin((x + w * .5) * 1.7) * .5 + .5;
    const k = .78 + ring * .1 - fine * .06 + (r() - .5) * .04;
    const i = (y * c.width + x) * 4;
    d[i] = base[0] * k; d[i + 1] = base[1] * k; d[i + 2] = base[2] * k; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const wood = (base, seed, rough = .62) => new THREE.MeshStandardMaterial({ map: woodTexture(base, seed), roughness: rough, metalness: 0 });
export const lacquer = (color, rough = .45) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, flatShading: true });
export const brass = () => new THREE.MeshStandardMaterial({ color: 0xc89a52, roughness: .32, metalness: .85 });

/**
 * 雪：可以逐顶点给“湿度” aWet（0 粉雪 … 1 湿雪）。
 * 粉雪：象牙白、粗糙，被太阳晒到时表面有细碎的闪点；湿雪：灰一些、暗一些、半光泽，边缘带融水的亮。
 */
export function snowMaterial({ wetAttr = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .92, metalness: 0 });
  m.userData.uniforms = { uSun: { value: 0 }, uTime: { value: 0 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${wetAttr ? 'attribute float aWet;' : ''}\nvarying float vWet; varying vec3 vWP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWet = ${wetAttr ? 'aWet' : '0.0'}; vWP = (modelMatrix * vec4(position,1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSun; uniform float uTime; varying float vWet; varying vec3 vWP;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = h3(floor(vWP * 260.0));
        diffuseColor.rgb *= .96 + grain * .05;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.44, .49, .56) * (.9 + grain * .15), vWet * .9);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .2, vWet);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float sp = step(.9965, h3(floor(vWP * 150.0) + floor(uTime * 1.5) * .01));
        totalEmissiveRadiance += vec3(1.0, .97, .9) * sp * uSun * (1.0 - vWet) * 1.6;`);
  };
  return m;
}

/** 玻璃球：不做实时折射（手机太贵），用菲涅耳边缘、假的窗户反光、灯的高光；冷 → 霜花，暖 → 雾和水珠 */
export function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    uniforms: { uT: { value: 0 }, uTime: { value: 0 }, uLamp: { value: new THREE.Vector3(1, 1, 0) }, uLampWarm: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vWP; varying vec3 vLP;
      void main(){ vN = normalize(mat3(modelMatrix) * normal); vWP = (modelMatrix * vec4(position,1.0)).xyz; vLP = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWP,1.0); }`,
    fragmentShader: `uniform float uT, uTime, uLampWarm; uniform vec3 uLamp; varying vec3 vN; varying vec3 vWP; varying vec3 vLP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float v=0.0,a=.5; for(int i=0;i<5;i++){ v+=a*n2(p); p*=2.07; a*=.5; } return v; }
      void main(){
        vec3 V = normalize(cameraPosition - vWP), N = normalize(vN);
        float ndv = max(dot(N, V), 0.0);
        float fres = pow(1.0 - ndv, 3.0);
        vec3 Rf = reflect(-V, N);
        // 身后那扇窗的反光：一个柔和的竖长方块，中间有窗棂
        float win = smoothstep(.42, .30, abs(Rf.x + .1)) * smoothstep(-.05, .15, Rf.y) * smoothstep(.75, .5, Rf.y) * step(Rf.z, -.2);
        win *= .55 + .45 * step(.035, abs(Rf.x + .1)) * step(.04, abs(Rf.y - .38));
        vec3 col = vec3(.55, .65, .85) * win * .35;
        // 灯的高光
        vec3 L = normalize(uLamp - vWP);
        float spec = pow(max(dot(Rf, L), 0.0), 160.0);
        col += mix(vec3(.75,.85,1.0), vec3(1.0,.8,.5), uLampWarm) * spec * 1.6;
        float a = fres * .32 + win * .18 + spec * .9;
        col += vec3(.7,.8,.95) * fres * .25;
        // 冷：霜花从玻璃下半圈和边缘长出来
        vec2 uv = vec2(atan(vLP.x, vLP.z) * 1.6, vLP.y * 2.4);
        float fr = fbm(uv * 3.0) * .7 + fbm(uv * 11.0) * .3;
        float edge = smoothstep(.15, .9, fres * 1.4 + (-vLP.y * .5 + .2));
        float frost = smoothstep(.35, .62, fr * edge + (-uT) * .45 - .35) * max(-uT, 0.0);
        float veins = smoothstep(.48, .5, fbm(uv * 7.0)) * frost;
        col = mix(col, vec3(.88,.93,1.0), frost * .75); a = max(a, frost * .62 + veins * .2);
        // 暖：雾气，加上会慢慢滑下的水珠
        float mist = max(uT, 0.0) * smoothstep(.0, .6, fres + .25) * .22;
        vec2 dc = vec2(uv.x * 9.0, uv.y * 9.0 + uTime * .05 * h(floor(uv * 9.0)));
        float drop = smoothstep(.12, .05, length(fract(dc) - .5)) * step(.82, h(floor(dc))) * max(uT, 0.0);
        col = mix(col, vec3(.9,.92,.95), mist); col += vec3(1.0) * drop * .35; a = max(a, mist + drop * .3);
        gl_FragColor = vec4(col, clamp(a, 0.0, .9));
      }`,
  });
}

/**
 * 球后壁的彩绘天幕（老式雪景球里真有这种画片）。日月的位置跟着灯笼的方向。
 * uSun：日月在天幕上的方向（xy，设计里的“上”为 +y）；uDay：0 夜 … 1 昼；uWarm：-1 冷 … 1 暖
 */
export function backdropMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSun: { value: new THREE.Vector2(0, 1) }, uDay: { value: .6 }, uWarm: { value: 0 }, uUp: { value: 1 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec2 uSun; uniform float uDay, uWarm, uUp, uTime; varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec3 d = normalize(vP);
        float y = d.y;
        vec3 dayTop = mix(vec3(.52,.62,.74), vec3(.62,.66,.72), max(uWarm,0.0));
        vec3 dayLow = mix(vec3(.86,.84,.80), vec3(.96,.84,.66), max(uWarm,0.0));
        vec3 nightTop = vec3(.035,.05,.10), nightLow = vec3(.10,.12,.20);
        vec3 col = mix(mix(nightLow, nightTop, smoothstep(-.3,.9,y)), mix(dayLow, dayTop, smoothstep(-.3,.9,y)), uDay);
        // 日 / 月：画在天幕上、灯的方向
        vec3 sd = normalize(vec3(uSun.x, uSun.y, -.55));
        float a = dot(d, sd);
        vec3 disc = uWarm > 0.0 ? vec3(1.0,.86,.55) : vec3(.86,.9,1.0);
        col += disc * smoothstep(.9965, .9985, a) * uUp * .9;
        col += disc * pow(max(a,0.0), 40.0) * uUp * (.25 + .2 * max(uWarm,0.0));
        // 星：夜里出现（印刷品一样的颗粒）
        vec2 sp = vec2(atan(d.x, -d.z), y) * 90.0;
        float st = step(.992, h(floor(sp))) * (1.0 - uDay) * smoothstep(-.1, .3, y);
        col += vec3(.9,.92,1.0) * st * (.6 + .4 * sin(uTime * 2.0 + h(floor(sp)) * 40.0));
        // 冷夜里很淡的光带
        float band = smoothstep(.0, .5, n2(vec2(d.x * 2.0 + uTime * .02, y * 6.0))) * smoothstep(.2,.6,y) * smoothstep(.95,.6,y);
        col += vec3(.25,.6,.5) * band * max(-uWarm, 0.0) * (1.0 - uDay) * .18;
        // 纸张颗粒和轻微的分色
        float paper = n2(vP.xy * 120.0) * .05 + n2(vP.yz * 40.0) * .04;
        col = floor(col * 18.0 + paper * 6.0) / 18.0 * .96 + paper * .3;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
