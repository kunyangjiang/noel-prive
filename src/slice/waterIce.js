// 第 4 关的水和冰（业主 2026-12-08：原来水和冰也用毛毡，只靠颜色区分，"完全不像化水，也不像结冰"）。
// 羊毛的世界里，水和冰是手工微缩景观里常见的两种材料：
//   水 = 透亮的滴胶：有倒影、有细波纹，流动的地方波纹顺着水流走；结冰时表面先长出一片片白色的霜花，波纹停住
//   冰 = 磨砂的玻璃块：切面、里面有细裂纹和小气泡，边上一圈霜白；化的时候表面先湿亮起来，裂纹慢慢淡掉
// 每个顶点带一个 0..1 的状态：水 aFrost（正在结冰）、aFlow（水流方向和强弱），冰 aThaw（正在化）
import * as THREE from 'three';

const NOISE = `
  float wh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float wn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x), mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x), f.y),
               mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x), mix(wh(i+vec3(0,1,1)),wh(i+vec3(1,1,1)),f.x), f.y), f.z); }
  // 假的夜空倒影：反射方向朝上是深蓝的夜，接近水平是一圈暖一点的灯光色
  vec3 skyRef(vec3 r, float sun){ float up = clamp(r.y, -1.0, 1.0);
    vec3 night = mix(vec3(.05,.07,.12), vec3(.16,.2,.3), smoothstep(-.1, .7, up));
    return night + vec3(.5,.38,.22) * pow(1.0 - abs(up), 6.0) * (.35 + .65 * sun); }
`;
// 屏幕空间里按高度扰动法线（和毛毡同一个办法）；要 vViewPosition，只给受光的材质用
const BUMP = `
  vec3 bumpN(vec3 n, float h){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1); vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - grad); }
`;

export function waterMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x1a5c9c, roughness: .06, metalness: 0, clearcoat: 1, clearcoatRoughness: .04, transparent: true, opacity: .9, specularIntensity: 1 });
  const u = { uTime: { value: 0 }, uSun: { value: 0 } };
  m.userData.uniforms = u;
  m.customProgramCacheKey = () => 'resin-water';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFrost; attribute float aFlow; varying float vFrost; varying float vFlow; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFrost = aFrost; vFlow = aFlow; vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uSun; varying float vFrost; varying float vFlow; varying vec3 vWP;\n${NOISE}${BUMP}
        float frostPat(){ // 霜花：一簇簇羽毛状的白，从零星几点长到铺满
          vec3 p = vWP * 90.0; float a = wn(p) * .6 + wn(p * 2.7 + 3.0) * .4;
          float feather = 1.0 - abs(wn(p * 4.0 + 9.0) - .5) * 2.0;
          float grow = clamp(vFrost, 0.0, 1.0);
          return smoothstep(1.0 - grow * 1.15, 1.05 - grow * 1.15, a) * (.75 + .25 * feather); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fP = frostPat();
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.93,.98), fP * .92);
        diffuseColor.a = mix(diffuseColor.a, .96, fP);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .55, fP);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { // 细波纹：一直轻轻在动；流动的地方更密，顺着水流方向跑；结冰的地方停住
          vec2 q = vWP.xz * vec2(70.0, 55.0); float t = uTime;
          float fl = clamp(abs(vFlow), 0.0, 1.0), dir = sign(vFlow + 1e-4);
          float h = wn(vec3(q.x - dir * t * (1.0 + 7.0 * fl), q.y, t * .5)) * .6 + wn(vec3(q * 2.3 + 5.0, t * .8)) * .4;
          h += fl * wn(vec3((q.x - dir * t * 10.0) * 2.0, q.y * .6, 0.0)) * .8;   // 水流：拉长的一道道
          normal = bumpN(normal, (h - .5) * (.0007 + .0016 * fl) * (1.0 - clamp(vFrost * 1.3, 0.0, 1.0))); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(vViewPosition); float fr = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0);
          vec3 R = reflect(-V, normal); vec3 Rw = (vec4(R, 0.0) * viewMatrix).xyz;   // 视空间 → 世界空间（正交矩阵的转置）
          // 业主（2026-12-08）：化出来的水不蓝、不像水——灯一照、倒影一叠就发白。倒影收弱，水自己透出一层蓝
          totalEmissiveRadiance += skyRef(Rw, uSun) * (.06 + .45 * fr) * (1.0 - fP * .8);
          totalEmissiveRadiance += vec3(.03, .1, .2) * (1.0 - fP);
          // 灯光在水面上的一道亮：波纹打碎成一颗颗闪
          float sp = smoothstep(.72, .98, wn(vec3(vWP.xz * 160.0, uTime * 1.5))) * pow(fr + .2, 1.5) * uSun * (1.0 - fP);
          totalEmissiveRadiance += vec3(1.0, .9, .75) * sp * .5; }`);
  };
  return m;
}

export function iceMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xbcdcef, roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .08, transparent: true, opacity: .9, flatShading: true });
  const u = { uTime: { value: 0 }, uSun: { value: 0 } };
  m.userData.uniforms = u;
  m.customProgramCacheKey = () => 'glass-ice';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aThaw; varying float vThaw; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvThaw = aThaw; vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uSun; varying float vThaw; varying vec3 vWP;\n${NOISE}${BUMP}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float th = clamp(vThaw, 0.0, 1.0);
        vec3 p = vWP * 40.0;
        // 里面的细裂纹（白线）和小气泡
        float c1 = 1.0 - smoothstep(.0, .035, abs(wn(p) - .5)), c2 = 1.0 - smoothstep(.0, .025, abs(wn(p * 2.3 + 11.0) - .5));
        float crack = max(c1 * .8, c2 * .5) * (1.0 - th * .85);
        float bub = smoothstep(.9, .97, wn(vWP * 260.0)) * .6;
        // 深一点的地方更青、更透；表面一层磨砂的白
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95,.98,1.0), clamp(crack + bub, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.45,.68,.85), th * .5);   // 化的时候变湿、变透
        diffuseColor.a = mix(diffuseColor.a, .78, th);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .03, th);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float h = wn(vWP * 120.0) * (1.0 - th) * .0005 + wn(vec3(vWP.xz * 80.0, uTime * .7)) * th * .0005; normal = bumpN(normal, h); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(vViewPosition); float fr = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.0);
          vec3 R = reflect(-V, normal); vec3 Rw = (vec4(R, 0.0) * viewMatrix).xyz;
          totalEmissiveRadiance += vec3(.75,.85,.95) * fr * .35 * (1.0 - th * .5);       // 边上一圈霜白
          totalEmissiveRadiance += vec3(.07,.15,.22) * (1.0 - th * .5);                 // 冰里透出来的一点青光：背光、在阴影里也认得出是冰
          totalEmissiveRadiance += skyRef(Rw, uSun) * (.12 + .4 * fr);
          // 冰晶的闪：换个角度就一闪一闪
          float gl = smoothstep(.93, .99, wn(vWP * 300.0 + V * 6.0)) * (1.0 - th);
          totalEmissiveRadiance += vec3(1.0, .97, .9) * gl * (.35 + .6 * uSun); }`);
  };
  return m;
}

// 从崖口落进吊桶的水柱：透亮的细柱，水纹一道道往下跑，边上亮
export function fallMaterial() {
  const u = { uTime: { value: 0 }, uA: { value: 0 } };
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.userData.uniforms = u;
  m.customProgramCacheKey = () => 'water-fall';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vN; varying vec3 vV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - vWP);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uA; varying vec3 vWP; varying vec3 vN; varying vec3 vV;\n${NOISE}`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        float edge = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float streak = wn(vec3(atan(vN.z, vN.x) * 3.0, vWP.y * 90.0 + uTime * 9.0, 0.0));
        vec3 col = mix(vec3(.45,.72,.92), vec3(1.0), smoothstep(.45, .8, streak) * .85 + edge * .5);
        vec4 diffuseColor = vec4(col, (.55 + .4 * edge + .2 * streak) * clamp(uA * 1.5, 0.0, 1.0));`);
  };
  return m;
}

// 水汽（业主 2026-12-08：原来是一颗颗小亮点，不像水汽）：一团团软软的白雾，从化的地方冒出来，
// 边往上飘边变大、变淡，边缘被噪声扯得毛毛的；普通混合（不是发光叠加），暗处也是灰白的雾
export function steamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uH: { value: 800 } },
    vertexShader: `attribute float aLife; attribute float aSeed; uniform float uH; varying float vAge; varying float vSeed;
      void main(){ vAge = 1.0 - aLife; vSeed = aSeed; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float size = aLife <= 0.0 ? 0.0 : mix(.035, .17, sqrt(vAge));
        gl_PointSize = size * projectionMatrix[1][1] * uH * .5 / max(.05, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; varying float vAge; varying float vSeed;
      ${NOISE}
      void main(){ vec2 uv = gl_PointCoord - .5; uv.y = -uv.y;
        float n = wn(vec3(uv * 3.5 + vSeed * 17.0, uTime * .35 + vSeed)) * .65 + wn(vec3(uv * 7.0 - vSeed * 5.0, uTime * .5)) * .35;
        float d = length(uv * vec2(1.0, .85)) + (n - .5) * .3;
        float a = smoothstep(.48, .1, d) * smoothstep(0.0, .18, vAge) * smoothstep(1.0, .35, vAge) * (.35 + .65 * n) * .42;
        if (a < .004) discard;
        gl_FragColor = vec4(mix(vec3(.78,.82,.88), vec3(.97,.97,.98), n), a); }`,
  });
}
