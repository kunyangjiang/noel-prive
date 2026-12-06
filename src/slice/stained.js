// 第 5 关穹顶和第 4 关结尾的雪景球共用的彩色玻璃图案（GLSL）。
// 规则来自教堂彩色玻璃：小而密的碎块、钴蓝为主宝石红其次、铁框分格的圆形徽章、珠串花边、手绘的暗线、罐料玻璃厚薄不匀。
export const STAINED_GLSL = `
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      // 小碎块（Voronoi）：x 到边的距离，y 块的随机数，zw 到块中心的偏移
      vec4 vor(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, k = 0.0; vec2 bc = vec2(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h(i + g), h(i + g + 17.3)) * .8 + .1; vec2 r = g + o - f; float d = length(r);
          if (d < d1) { d2 = d1; d1 = d; k = h(i + g + 3.7); bc = r; } else if (d < d2) d2 = d; }
        return vec4((d2 - d1) * .5, k, bc); }
      // 罐料玻璃的颜色（单位厚度的透光率，sRGB）：钴蓝为主，宝石红其次，白、金、绿、紫红只做点缀
      vec3 pal(float c){
        if (c < .5) return vec3(.10,.24,.80);           // 0 钴蓝
        if (c < 1.5) return vec3(.22,.46,.95);          // 1 浅一点的蓝
        if (c < 2.5) return vec3(.86,.08,.10);          // 2 宝石红
        if (c < 3.5) return vec3(.95,.92,.80);          // 3 白（微黄）
        if (c < 4.5) return vec3(1.0,.70,.16);          // 4 金
        if (c < 5.5) return vec3(.16,.62,.30);          // 5 绿
        return vec3(.55,.12,.40);                       // 6 紫红
      }
      // 教堂彩色玻璃的图案：铁框分格、每格一个徽章、外面是钴蓝碎块，顶上一朵玫瑰窗。
      // 输入：球面上的方位角 az（正中为 0，左右各 ±π/2 一个循环）和仰角 el（0 到 π/2）
      void stainedAt(float az, float el, out vec3 glass, out float paint, out float ld, out float iron, out float pid){
        // 手工切、手工焊：线条跟着一点点起伏
        vec2 wq = vec2(az * 9.0, el * 9.0);
        az += .008 * (n2(wq) - .5); el += .008 * (n2(wq + 19.0) - .5);
        float cw = cos(el);
        float cid = 0.0; ld = 1.0; iron = 1.0; paint = 0.0; pid = 0.0;
        vec2 grad = vec2(0.0);
        if (el > 1.16) {
          // 顶上一朵玫瑰窗
          float rr = (1.5708 - el) / (1.5708 - 1.16), th = az * 2.0;
          iron = (1.0 - rr) * .41;
          float n = 12.0, x = (fract(th / 6.2832 * n + .5) - .5) * 6.2832 / n;   // 到花瓣中轴的角度
          float w = .26 * smoothstep(.05, .5, rr) * (1.0 - smoothstep(.7, 1.0, rr)) + .02;
          vec4 v = vor(vec2(az, el) * 40.0); pid = v.y * 50.0; grad = v.zw;
          ld = min(abs(rr - .28) * .41, abs(rr - .86) * .41);
          if (rr < .28) { cid = 4.0; ld = min(ld, v.x / 40.0); paint = step(abs(rr - .14) * .41, .002); }
          else if (rr < .86) { bool pet = abs(x) < w; cid = pet ? (mod(floor(th / 6.2832 * n + .5), 2.0) < 1.0 ? 2.0 : 1.0) : 0.0; ld = min(ld, abs(abs(x) - w) * rr * .41); if (!pet) ld = min(ld, v.x / 40.0); paint = pet ? step(abs(x) * rr * .41, .0015) * step(.4, rr) : 0.0; }
          else { cid = 2.0; ld = min(ld, v.x / 40.0); }
        } else {
          // 铁框把穹顶分成一格一格，每格中间一个圆形徽章
          float row = el < .42 ? 0.0 : el < .8 ? 1.0 : 2.0;
          float e0 = row == 0.0 ? 0.0 : row == 1.0 ? .42 : .8, e1 = row == 0.0 ? .42 : row == 1.0 ? .8 : 1.16;
          float nc = row == 0.0 ? 9.0 : row == 1.0 ? 7.0 : 5.0;
          float segW = 3.14159 / nc, fa = (az + 1.5708) / segW, cell = floor(fa), fu = fract(fa);
          float wid = segW * cw, hei = e1 - e0;
          vec2 q = vec2((fu - .5) * wid, el - (e0 + e1) * .5);
          iron = min(min(fu, 1.0 - fu) * wid, min(el - e0, e1 - el));
          if (row == 2.0) iron = min(iron, max(0.0, 1.16 - el) + 1.0);
          float Rm = min(wid, hei) * .43, r = length(q) / Rm, th = atan(q.y, q.x);
          float S = .036;
          vec4 v = vor((q + vec2(cell * 1.37, row * 2.1)) / S); pid = v.y * 50.0 + cell * 7.0 + row * 13.0; grad = v.zw;
          float vl = v.x * S;
          if (r < .64) {
            // 徽章：红底上一朵八瓣的花，花心一块圆玻璃
            float n = 8.0, x = (fract(th / 6.2832 * n + .5) - .5) * 6.2832 / n;
            float w = .42 * (1.0 - smoothstep(.2, .62, r)) + .06;
            bool pet = r > .2 && abs(x) < w && r < .58;
            ld = min(abs(r - .64) * Rm, abs(r - .2) * Rm);
            if (r < .2) { cid = mod(cell + row, 2.0) < 1.0 ? 4.0 : 1.0; paint = step(abs(r - .1) * Rm, .0012); }
            else if (pet) { cid = mod(floor(th / 6.2832 * n + .5), 2.0) < 1.0 ? 3.0 : 4.0; ld = min(ld, abs(abs(x) - w) * r * Rm); ld = min(ld, abs(r - .58) * Rm);
              paint = step(abs(x) * r * Rm, .0011) + step(abs(abs(x) - w * .55) * r * Rm, .0007) * step(.35, r) * .7; }
            else { cid = 2.0; ld = min(ld, vl); if (r < .58) ld = min(ld, abs(abs(x) - w) * r * Rm); }
          } else if (r < .8) {
            // 一圈白色的珠子花边
            float n = 18.0, pa = (fract(th / 6.2832 * n) - .5) * 6.2832 / n * .72 * Rm, pr = length(vec2(pa, (r - .72) * Rm));
            float pR = .055 * Rm;
            ld = min(min(abs(r - .64) * Rm, abs(r - .8) * Rm), abs(pr - pR));
            cid = pr < pR ? 3.0 : 0.0;
          } else if (r < 1.0) {
            // 红色的环，上面画一条卷草
            cid = 2.0; ld = min(min(abs(r - .8) * Rm, abs(r - 1.0) * Rm), vl);
            paint = step(abs(r - .9 - .035 * sin(th * 10.0)) * Rm, .0013);
          } else {
            // 徽章外：钴蓝的碎块，偶尔一块红、绿、紫红；上面画一层淡淡的菱格
            cid = v.y < .74 ? 0.0 : v.y < .84 ? 1.0 : v.y < .92 ? 2.0 : v.y < .96 ? 5.0 : 6.0;
            ld = min(abs(r - 1.0) * Rm, vl);
            vec2 g = vec2(az * cw, el) * 46.0;
            paint = .4 * (step(abs(fract(g.x + g.y) - .5), .035) + step(abs(fract(g.x - g.y) - .5), .035));
          }
        }
        // 罐料玻璃厚薄不匀：一块里从深到透，带拉丝条纹；越厚越深
        float ga = h(vec2(pid, 2.0)) * 6.2832;
        float dens = .8 + .45 * h(vec2(pid, 1.0)) + .6 * dot(grad, vec2(cos(ga), sin(ga))) + .3 * (n2(vec2(az * 60.0 + pid, el * 12.0)) - .5);
        vec3 base = pal(cid);
        glass = pow(base, vec3(2.2 * max(dens, .45)));
      }
`;
