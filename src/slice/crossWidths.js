// 彩色玻璃：两扇三角窗各三档、交出来的每一层有多宽（和真正结出来的那一层用同一套算法）。
// 关卡一打开就在后台算好，拖灯时画"这一层多大"的圈直接查表——粗算会差到 0.06，金色/红色会判反；
// 精算一次要 20 毫秒上下（手机更久），放在主线程里拖动会卡，所以放到这里
import { WINDOWS, crystalOf, measure } from './logicX.js';
export function allWidths() {
  const out = {}, T = WINDOWS.filter(w => w.spots.length > 1);
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
    const A = T[i], B = T[j];
    A.dists.forEach((da, ka) => B.dists.forEach((db, kb) => {
      const v = crystalOf({ w: A, d: da }, { w: B, d: db }), w = v.length >= 20 ? measure(v).w : 0;
      out[A.id + ka + B.id + kb] = out[B.id + kb + A.id + ka] = w;   // 先后顺序不影响交出来的形状
    }));
  }
  return out;
}
if (typeof window === 'undefined') postMessage(allWidths());
