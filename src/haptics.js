// 震动：
//   安卓（含微信）：navigator.vibrate，可控制时长与节奏。
//   iOS：系统不开放 vibrate。借 <input type=checkbox switch> 切换时系统给的那一下触感
//        （与开源库 ios-haptics 相同的写法：每次新建一个包着开关的隐藏 label，点一下再移除）。
//        是否生效取决于系统版本、所在 App、以及是否处在用户点按的那一刻，只能真机验证。
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 标准写法：label 包住 switch，挂到 head 上，点 label，立刻移除 */
export function switchTick() {
  try {
    const label = document.createElement('label');
    label.ariaHidden = 'true';
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    document.head.removeChild(label);
  } catch (e) {}
}

/** 旧写法（常驻在 body 里、用 for 关联），留给诊断页对比 */
let legacyLabel = null;
export function switchTickLegacy() {
  if (!legacyLabel) {
    const input = document.createElement('input');
    input.type = 'checkbox'; input.setAttribute('switch', ''); input.id = 'hx-switch';
    legacyLabel = document.createElement('label'); legacyLabel.htmlFor = input.id;
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    box.append(input, legacyLabel);
    document.body.appendChild(box);
  }
  try { legacyLabel.click(); } catch (e) {}
}

export function createHaptics() {
  const canVibrate = typeof navigator.vibrate === 'function' && !iOS;
  const tick = iOS ? switchTick : () => {};
  return {
    mode: canVibrate ? 'vibrate' : iOS ? 'ios-switch' : 'none',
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
