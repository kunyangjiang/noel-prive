// 远处那棵大树：每一关的窗外（或幕后）都有一点它的暖光，一关比一关近、一关比一关大，
// 最后一关过完，镜头真的走到它跟前。业主（2026-12-08）：让人从一开始就知道小鹿要去哪里，
// 大树出现时是"终于到了"，而不只是"好大"。不加文字、不加箭头，只是远处一直亮着的一点。
//
// 着色器片段：p 是画面上的坐标（已经按宽高比摆正，单位随意），base 是树脚，hgt 是树高，k 是整体亮度（0..1）
export const FAR_TREE_GLSL = `
float ftH(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
vec3 farTree(vec2 p, vec2 base, float hgt, float k, float t){
  vec2 q = (p - base) / hgt;                          // q.y：0 树脚 … 1 树顶
  float px = max(fwidth(q.x), 1e-4) * 1.5;            // 一个像素在树的坐标里有多大：再小也画得出一点
  vec3 gold = vec3(1.0, .74, .38);
  // 地平线上一团暖雾：离树越远越淡
  vec2 e = q - vec2(0.0, .32);
  vec3 col = gold * exp(-dot(e * vec2(1.3, 1.9), e * vec2(1.3, 1.9)) * 2.2) * .1;
  // 树身：很暗的金色剪影，越往上越窄，边缘软
  float tier = fract(q.y * 4.2 + .3);                 // 一层层枝：每层下宽上窄，下沿两头稍微往下垂
  float w = (1.0 - q.y) * .36 * (.62 + .42 * (1.0 - tier)) + .012;
  w *= 1.0 - .06 * sin(q.x * 40.0 + q.y * 13.0) * tier;   // 枝梢不齐
  float body = smoothstep(px, -px, abs(q.x) - w) * smoothstep(-px, px, q.y) * smoothstep(1.0 + px, 1.0 - px, q.y);
  col += gold * body * (.03 + .05 * (1.0 - q.y));
  // 树上的小灯：一颗颗慢慢呼吸（格子里撒点，只留在树身里面）
  vec2 g = q * vec2(22.0, 26.0), id = floor(g), f = fract(g) - .5 - (vec2(ftH(id + 1.7), ftH(id + 9.1)) - .5) * .6;   // 每颗在格子里随便偏一点，不排成一格格的窗
  float on = step(.55, ftH(id)) * body;
  float r = length(f), tw = .55 + .45 * sin(t * (1.2 + ftH(id + 4.0) * 1.6) + ftH(id) * 30.0);
  col += vec3(1.0, .86, .6) * on * tw * smoothstep(.22, .0, r) * .6;
  // 树顶的星：一点亮，加四道很细的星芒
  vec2 s = q - vec2(0.0, 1.04);
  float sp = .75 + .25 * sin(t * 1.3);
  col += vec3(1.0, .93, .75) * (smoothstep(.05 + px, .0, length(s)) * 1.2 + exp(-length(s) * 9.0) * .35) * sp;
  col += vec3(1.0, .9, .7) * (smoothstep(px * 1.5, 0.0, abs(s.x)) * exp(-abs(s.y) * 10.0) + smoothstep(px * 1.5, 0.0, abs(s.y)) * exp(-abs(s.x) * 10.0)) * .3 * sp;
  return col * k;
}
`;
