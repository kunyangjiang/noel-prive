// 光场合成：暗态（base × 环境光）与亮态（reveal × 火光）按每像素的光量混合。
// WebGL1，兼容微信内置浏览器。没有 bloom：光是有形状的光斑，不是全屏泛光。

const MAX_LIGHTS = 8;

const VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = vec2(aPos.x*.5+.5, .5-aPos.y*.5); gl_Position = vec4(aPos,0.,1.); }`;

const FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uBase, uReveal, uMask, uKindle, uFrost, uGlass;
uniform vec4 uKRect;             // 余光图覆盖的设计坐标区域：x, y, w, h
uniform vec4 uFRect;             // 霜花图覆盖的区域
uniform float uMeltAll;          // 整扇窗一起化开（顶星亮后）
uniform vec4 uView;              // 可见区域（设计坐标）：x, y, w, h
uniform vec4 uL[${MAX_LIGHTS}];  // x, y, 半径, 强度（设计坐标）
uniform int uN;
uniform float uAmb, uFrameAmb, uTime;

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }

// 一层雪：格子里随机放一片，往下飘、左右轻晃；只有一部分格子有雪
float snow(vec2 p, float cell, float speed, float size, float t, float seed){
  vec2 q = p / cell;
  q.y -= t * speed / cell;
  q.x += sin(q.y * 0.9 + seed) * 0.35 + t * 0.06;
  vec2 c = floor(q);
  vec2 f = fract(q) - 0.5;
  float h = hash(c + seed);
  vec2 o = vec2(hash(c + seed + 3.1), hash(c + seed + 7.3)) - 0.5;
  float d = length(f - o * 0.6);
  return step(0.62, h) * smoothstep(size, size * 0.25, d) * (0.55 + 0.45 * fract(h * 7.0));
}

void main(){
  vec2 p = uView.xy + vUv * uView.zw;
  vec3 base = texture2D(uBase, vUv).rgb;
  vec3 rev  = texture2D(uReveal, vUv).rgb;
  vec4 m    = texture2D(uMask, vUv);
  float win = m.r;

  float L = 0.0;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uN) break;
    vec4 l = uL[i];
    vec2 d = p - l.xy;
    float dist = length(d);
    float s = clamp(1.0 - dist / l.z, 0.0, 1.0);
    float f = pow(s, 1.7);
    if (i == 0) {
      // 灯笼：镂空格栅投出放射状的明暗；顶盖挡住向上的光
      float ang = atan(d.y, d.x);
      float slat = 0.74 + 0.26 * smoothstep(-0.35, 0.55, cos(ang * 9.0 + 0.6));
      float up = smoothstep(0.5, 0.95, -d.y / max(dist, 1.0));
      float dn = smoothstep(0.7, 1.0, d.y / max(dist, 1.0));
      f *= mix(1.0, slat, smoothstep(14.0, 40.0, dist)) * (1.0 - 0.55 * up) * (1.0 - 0.3 * dn);
    }
    L += l.w * f;
  }
  // 画框在窗外：只受一点掠射光，主要靠室内环境光
  L *= mix(0.12, 1.0, win);
  // 余光：被火走过的地方留下的暖，持续存在，让整扇窗一点点亮起来
  vec2 kuv = (p - uKRect.xy) / uKRect.zw;
  float inK = step(0.0, kuv.x) * step(kuv.x, 1.0) * step(0.0, kuv.y) * step(kuv.y, 1.0);
  L += texture2D(uKindle, kuv).r * 0.75 * inK * win;

  vec3 ambWin = uAmb * vec3(0.52, 0.66, 0.95);       // 窗内：月色，冷
  vec3 ambFrame = uFrameAmb * vec3(1.0, 0.86, 0.66); // 画框：室内的暖
  vec3 amb = mix(ambFrame, ambWin, win);

  float k = 1.0 - exp(-L * 2.2);
  vec3 warm = vec3(1.32, 1.0, 0.64);
  vec3 col = base * amb * (1.0 - k) + rev * warm * k;
  col += vec3(0.30, 0.13, 0.03) * k * k * win * 0.35;      // 被照亮的空气：一层很薄的暖
  col += vec3(1.0, 0.6, 0.22) * max(L - 1.1, 0.0) * 0.06;   // 火芯附近的一点余热，不是泛光

  // 星：自己发光，不随环境光变暗
  float tw = 0.82 + 0.18 * sin(uTime * 1.3 + hash(floor(p / 7.0)) * 6.283);
  col = mix(col, base * tw, clamp(m.g * 0.85, 0.0, 1.0) * (1.0 - k));

  // 玻璃：窗外的雪，再盖一层霜
  float glass = texture2D(uGlass, vUv).r;
  if (glass > 0.01) {
    float sn = snow(p, 26.0, 16.0, 0.10, uTime, 1.7) * 0.9
             + snow(p, 15.0, 10.0, 0.10, uTime, 5.3) * 0.6
             + snow(p, 9.0, 6.0, 0.12, uTime, 9.1) * 0.35;
    vec3 snowCol = vec3(0.80, 0.86, 0.95) * (0.45 + uAmb * 0.9) + warm * k * 0.5;
    col = mix(col, snowCol, clamp(sn, 0.0, 1.0) * glass * 0.75);

    vec2 fuv = (p - uFRect.xy) / uFRect.zw;
    float inF = step(0.0, fuv.x) * step(fuv.x, 1.0) * step(0.0, fuv.y) * step(fuv.y, 1.0);
    vec4 fr = texture2D(uFrost, fuv);
    float melt = clamp(texture2D(uKindle, kuv).g * inK + uMeltAll, 0.0, 1.0);
    float cover = 1.0 - smoothstep(0.25, 0.85, melt);
    float a = fr.a * glass * inF * cover;
    // 暗处的霜是冷的、发灰；被火照到时透出暖光
    vec3 frostCol = fr.rgb * (ambWin * 1.15 + warm * k * 0.9);
    col = mix(col, frostCol, a);
    // 化开的边缘：一圈湿亮
    float edge = smoothstep(0.12, 0.35, melt) * (1.0 - smoothstep(0.35, 0.7, melt));
    col += warm * k * edge * fr.a * glass * inF * 0.35 * (1.0 - uMeltAll);
  }

  // 颗粒：固定，不闪
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.035;
  gl_FragColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

export function createCompositor(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'default' });
  if (!gl) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  ['uBase','uReveal','uMask','uKindle','uFrost','uGlass','uKRect','uFRect','uMeltAll','uView','uL','uN','uAmb','uFrameAmb','uTime'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
  gl.uniform1i(U.uBase, 0); gl.uniform1i(U.uReveal, 1); gl.uniform1i(U.uMask, 2); gl.uniform1i(U.uKindle, 3);
  gl.uniform1i(U.uFrost, 4); gl.uniform1i(U.uGlass, 5);
  gl.uniform4f(U.uKRect, 0, 0, 1, 1); gl.uniform4f(U.uFRect, 0, 0, 1, 1); gl.uniform1f(U.uMeltAll, 0);

  const tex = [0, 1, 2, 3, 4, 5].map(unit => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0,0,0,255]));
    return t;
  });

  const lightArr = new Float32Array(MAX_LIGHTS * 4);

  return {
    gl,
    maxLights: MAX_LIGHTS,
    setLayer(unit, image) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex[unit]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    },
    setKindleRect(x, y, w, h) { gl.uniform4f(U.uKRect, x, y, w, h); },
    setFrostRect(x, y, w, h) { gl.uniform4f(U.uFRect, x, y, w, h); },
    draw({ view, lights, amb, frameAmb, time, meltAll = 0 }) {
      gl.uniform1f(U.uMeltAll, meltAll);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const n = Math.min(lights.length, MAX_LIGHTS);
      lightArr.fill(0);
      for (let i = 0; i < n; i++) lightArr.set(lights[i], i * 4);
      gl.uniform4f(U.uView, view.x, view.y, view.w, view.h);
      gl.uniform4fv(U.uL, lightArr);
      gl.uniform1i(U.uN, n);
      gl.uniform1f(U.uAmb, amb);
      gl.uniform1f(U.uFrameAmb, frameAmb);
      gl.uniform1f(U.uTime, time);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
