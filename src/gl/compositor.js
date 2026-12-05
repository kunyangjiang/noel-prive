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
uniform sampler2D uBase, uReveal, uMask, uKindle;
uniform vec4 uKRect;             // 余光图覆盖的设计坐标区域：x, y, w, h
uniform vec4 uView;              // 可见区域（设计坐标）：x, y, w, h
uniform vec4 uL[${MAX_LIGHTS}];  // x, y, 半径, 强度（设计坐标）
uniform int uN;
uniform float uAmb, uFrameAmb, uTime;

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }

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
  ['uBase','uReveal','uMask','uKindle','uKRect','uView','uL','uN','uAmb','uFrameAmb','uTime'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
  gl.uniform1i(U.uBase, 0); gl.uniform1i(U.uReveal, 1); gl.uniform1i(U.uMask, 2); gl.uniform1i(U.uKindle, 3);
  gl.uniform4f(U.uKRect, 0, 0, 1, 1);

  const tex = [0, 1, 2, 3].map(unit => {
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
    draw({ view, lights, amb, frameAmb, time }) {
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
