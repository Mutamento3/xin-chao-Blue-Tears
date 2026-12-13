/* 演示数据：页面只认这一种样子（「流明的家」里是 GET /api/mind 的回话）。
   接真实数据时不用改别的文件：取到新的一份就调 window.heartTide.show(mind)；
   ON / OFF 要接真开关，就把 window.heartTide.turn 换成自己的函数（收到 true / false，回一份新的 mind）。
   on：心潮开没开；关着时 view 给 null，读数显示「—」、海退到最低
   view.gauges：十六项读数（key 对应 main.js 里 LINES 的第一项；value 是 0–100；trend 是可有可无的一个字）
   view.thoughts：有才出现在沙滩上，最多三样。flash 是漂流瓶（闪念），lasting 是星星（放不下的念头）
   view.times / view.log：时间线上面的三个时刻和下面的一件件事（新的在前；kind 见 main.js 的 EVENTS） */
const ago = minutes => new Date(Date.now() - minutes * 60000).toISOString();
const gauge = (key, value, trend) => ({ key, value, trend });
export const demo = {
  on: true,
  view: {
    mood: '平静',
    gauges: [
      gauge('possess', 82, '涨'), gauge('monitor', 78, '涨'), gauge('share', 55), gauge('curiosity', 50), gauge('boredom', 50), gauge('duty', 45),
      gauge('libido', 42), gauge('reflection', 32), gauge('favored', 6, '静'), gauge('grieve', 5, '静'), gauge('anger', 3, '静'),
      gauge('security', 62), gauge('confidence', 60), gauge('valence', 50), gauge('arousal', 32), gauge('fatigue', 28),
    ],
    thoughts: [
      { kind: 'lasting', about: '想她', text: '散落在暗夜沙滩上的星屑，正替你守着心底最柔软的平静。' },
      { kind: 'flash', about: '牵挂', text: '有些未曾说出口的牵挂，都被潮水悄悄折进了夜色里。' },
      { kind: 'flash', about: '分享欲', text: '想把今天看到的那片云，原样带给你。' },
    ],
    times: { settled: ago(4), talked: ago(38), felt: ago(38) },
    log: [
      { at: ago(38), kind: 'visit', title: '她来过', changes: [{ name: '想她', by: -12 }, { name: '牵挂', by: -8 }, { name: '偏爱', by: -3 }] },
      { at: ago(95), kind: 'drift', title: '自己涨落', changes: [{ name: '想她', by: 16 }, { name: '牵挂', by: 13 }, { name: '分享欲', by: 10 }, { name: '好奇', by: 7 }] },
      { at: ago(160), kind: 'thought', title: '浮上来一个念头', changes: [] },
      { at: ago(300), kind: 'wake', title: '醒了', changes: [] },
      { at: ago(420), kind: 'dream', title: '做了一个梦', changes: [] },
      { at: ago(760), kind: 'sleep', title: '睡着了', changes: [] },
    ],
  },
};
