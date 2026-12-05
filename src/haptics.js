// 震动：
//   安卓（含微信）：navigator.vibrate，可控制时长与节奏。
//   iOS：系统不开放 vibrate。iOS 17.4 起 Safari 支持"开关"样式的复选框，
//        切换它时系统会给一下轻触感；用一个看不见的开关来借这下触感。
//        是否生效取决于系统版本和所在的 App（微信内置浏览器未必支持），只能真机验证。
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function createHaptics() {
  const canVibrate = typeof navigator.vibrate === 'function' && !iOS;
  let label = null;
  if (!canVibrate && iOS) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.id = 'hx-switch';
    label = document.createElement('label');
    label.htmlFor = input.id;
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    box.append(input, label);
    document.body.appendChild(box);
  }
  const tick = () => { try { label && label.click(); } catch (e) {} };

  return {
    mode: canVibrate ? 'vibrate' : label ? 'ios-switch' : 'none',
    /** 轻的一下（点灯） */
    light() {
      if (canVibrate) navigator.vibrate(10);
      else tick();
    },
    /** 烛芯被点着：实的一下，紧跟一下更轻的余震 */
    kindle() {
      if (canVibrate) navigator.vibrate([22, 60, 9]);
      else { tick(); setTimeout(tick, 90); }
    },
  };
}
