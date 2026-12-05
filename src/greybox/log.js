// 试玩记录：每关的时间构成、状态变化、尝试、提示、重试、卡住
// 只存在本机（localStorage），不上传。
const STUCK_AFTER = 45;

export function createLog() {
  const t0 = Date.now();
  const levels = [];
  let cur = null;
  const fresh = (id, name) => ({
    id, name, time: 0, input: 0, idleOperable: 0, cutscene: 0,
    states: 0, attempts: 0, hints: 0, bulbs: 0, retries: 0, stuck: [], events: [],
    sinceState: 0, stuckOpen: false, lastState: '开始', done: false,
  });
  const ev = (kind, name) => cur && cur.events.push([+cur.time.toFixed(1), kind, name]);
  const api = {
    begin(id, name) {
      cur = levels.find(l => l.id === id);
      if (!cur) { cur = fresh(id, name); levels.push(cur); }
      ev('begin', name);
    },
    tick(dt, { down, operable }) {
      if (!cur) return;
      cur.time += dt;
      if (!operable) { cur.cutscene += dt; return; }
      if (down) cur.input += dt; else cur.idleOperable += dt;
      cur.sinceState += dt;
      if (cur.sinceState > STUCK_AFTER && !cur.stuckOpen) {
        cur.stuckOpen = true;
        cur.stuck.push({ at: +cur.time.toFixed(1), after: cur.lastState });
        ev('stuck', cur.lastState);
      }
    },
    /** 有意义的世界状态变化 */
    state(name) { if (!cur) return; cur.states++; cur.sinceState = 0; cur.stuckOpen = false; cur.lastState = name; ev('state', name); },
    /** 一次“试”：鸟起飞、鹿被光逼退、冰化开、雪球沉下去…… */
    attempt(name) { if (!cur) return; cur.attempts++; ev('try', name); },
    hint(n) { if (!cur) return; cur.hints++; ev('hint', 'L' + n); },
    /** 玩家主动点了灯泡，看第 n 条文字提示 */
    bulb(n, text) { if (!cur) return; cur.bulbs++; ev('bulb', n + ' ' + text.slice(0, 16)); },
    retry() { if (!cur) return; cur.retries++; ev('retry', ''); },
    finish() { if (!cur) return; cur.done = true; ev('done', ''); },
    get sinceState() { return cur ? cur.sinceState : 0; },
    data() {
      return {
        started: new Date(t0).toISOString(), ua: navigator.userAgent, screen: [innerWidth, innerHeight],
        levels: levels.map(({ sinceState, stuckOpen, lastState, ...l }) => ({
          ...l, time: +l.time.toFixed(1), input: +l.input.toFixed(1), idleOperable: +l.idleOperable.toFixed(1), cutscene: +l.cutscene.toFixed(1),
        })),
      };
    },
    save() { try { localStorage.setItem('noel-playtest-' + t0, JSON.stringify(api.data())); } catch (e) { /* 隐私模式下写不进去也无妨 */ } },
  };
  return api;
}

const fmt = s => s >= 60 ? `${Math.floor(s / 60)}分${Math.round(s % 60)}秒` : `${Math.round(s)}秒`;
export function showSummary(log) {
  const d = log.data();
  const old = document.getElementById('gb-summary'); if (old) old.remove();
  const box = document.createElement('div'); box.id = 'gb-summary';
  box.style.cssText = 'position:fixed;inset:4vh 3vw;z-index:50;overflow:auto;background:rgba(12,16,24,.96);color:#dfe3ea;font:12px/1.5 system-ui,sans-serif;padding:14px;border:1px solid #3a4456;border-radius:8px';
  if (!document.getElementById('gb-sum-css')) { const st = document.createElement('style'); st.id = 'gb-sum-css'; st.textContent = '#gb-summary table{border-collapse:collapse;width:100%}#gb-summary td,#gb-summary th{border-bottom:1px solid #2a3344;padding:3px 4px;text-align:right;white-space:nowrap}#gb-summary td:first-child,#gb-summary th:first-child{text-align:left}#gb-summary .tot td{font-weight:600}#gb-summary button{margin:8px 6px 0 0;padding:6px 12px;background:#2a3344;color:#fff;border:0;border-radius:4px}#gb-summary h3{margin:0 0 8px}'; document.head.appendChild(st); }
  const tot = k => d.levels.reduce((a, l) => a + l[k], 0);
  box.innerHTML = `<h3>试玩记录</h3>
  <table><tr><th>关</th><th>总时长</th><th>按着屏幕</th><th>可操作未输入</th><th>过场</th><th>状态变化</th><th>尝试</th><th>世界线索</th><th>点灯泡</th><th>重试</th><th>卡住</th></tr>
  ${d.levels.map(l => `<tr><td>${l.name}${l.done ? '' : '（未完）'}</td><td>${fmt(l.time)}</td><td>${fmt(l.input)}</td><td>${fmt(l.idleOperable)}</td><td>${fmt(l.cutscene)}</td><td>${l.states}</td><td>${l.attempts}</td><td>${l.hints}</td><td>${l.bulbs}</td><td>${l.retries}</td><td>${l.stuck.length}</td></tr>`).join('')}
  <tr class="tot"><td>合计</td><td>${fmt(tot('time'))}</td><td>${fmt(tot('input'))}</td><td>${fmt(tot('idleOperable'))}</td><td>${fmt(tot('cutscene'))}</td><td>${tot('states')}</td><td>${tot('attempts')}</td><td>${tot('hints')}</td><td>${tot('bulbs')}</td><td>${tot('retries')}</td><td>${d.levels.reduce((a, l) => a + l.stuck.length, 0)}</td></tr></table>
  <p>“可操作未输入”不等于思考：可能是在想，也可能是不知道该做什么或分心了。请结合录屏判断。</p>
  <button id="gb-copy">复制完整数据</button> <button id="gb-close">关闭</button>`;
  document.body.appendChild(box);
  box.querySelector('#gb-copy').onclick = () => navigator.clipboard?.writeText(JSON.stringify(d, null, 1)).then(() => { box.querySelector('#gb-copy').textContent = '已复制'; });
  box.querySelector('#gb-close').onclick = () => box.remove();
}
