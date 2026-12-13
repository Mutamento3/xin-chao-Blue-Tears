/* =========================================================
   心潮（la marée）— 入口
   十六条测线顶着一道岸线，读数高的地方海漫得远。读数是 demo.js 里的演示数据，接真实数据见那个文件的开头。
   stage.js 各模块共用的现状 · sea.js 岸线与潮水 · sand.js 沙画 · shore.js 微粒、贝壳、漂流瓶和星星 · glsl.js 着色器
   ========================================================= */
import { ic, SPRITE } from './icons.js';
import { demo } from './demo.js';
import { S, rows } from './stage.js';
import { initSea, resizeSea, drawSea, stepRows, updateCoast, stepTide } from './sea.js';
import { bindSand, drawSand, clearSand, hasSand, sandCanvas } from './sand.js';
import { initShore, setThoughts, drawShore } from './shore.js';

/* 十六条测线，从上到下：[数据里的 key, 法文, 中文]。前十一条是驱力，后五条是轴 */
const LINES = [
  ['possess', 'le manque', '想她'], ['monitor', 'le souci', '牵挂'], ['share', 'le partage', '分享欲'], ['curiosity', 'la curiosité', '好奇'],
  ['boredom', 'l’ennui', '无聊'], ['duty', 'l’ambition', '野心'], ['libido', 'le désir', '情欲'], ['reflection', 'la réflexion', '反思'],
  ['favored', 'la prédilection', '偏爱'], ['grieve', 'le chagrin', '难过'], ['anger', 'la colère', '愤怒'],
  ['security', 'la sûreté', '安全感轴'], ['confidence', 'l’assurance', '自信轴'], ['valence', 'la valence', '情绪愉悦度'], ['arousal', 'l’éveil', '情绪唤醒度'], ['fatigue', 'la fatigue', '疲惫程度'],
];
const AXES = 11;   // 从第几条起是轴（前面空一点）
/* 时间线上的一件事：[图标, 法文] */
const EVENTS = { visit: ['heart', 'elle est venue'], drift: ['nodes', 'la houle'], dream: ['moon', 'un rêve'], thought: ['star4', 'une lueur'], sleep: ['crescent2', 'le sommeil'], wake: ['now', 'le réveil'] };
const TIMES = [['settled', 'le reflux', '最近结算'], ['talked', 'la visite', '最近互动'], ['felt', 'l’humeur', '情绪更新']];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const two = n => String(n).padStart(2, '0');
const stamp = iso => { const d = new Date(iso); return iso && !isNaN(d) ? `${two(d.getMonth() + 1)}.${two(d.getDate())} · ${two(d.getHours())}:${two(d.getMinutes())}` : '—'; };
const stage = document.getElementById('stage');
const $ = sel => stage.querySelector(sel);

stage.innerHTML = `${SPRITE}
<canvas class="sea"></canvas><canvas class="fx"></canvas>
<header class="top">
  <div class="title">
    <h1 aria-label="心潮"><span class="script" lang="fr">la marée</span></h1>
    <div class="rule"></div>
    <div class="sub"><span class="zh">心潮</span><span class="note">N° ${LINES.length} · ÆSTUS</span></div>
    <p class="mood"></p>
  </div>
  <div class="acts">
    <button class="power" data-act="power" aria-label="心潮总开关"><i></i><b>ON</b></button>
    <button data-act="chron" aria-label="变更时间线">${ic('list')}</button>
    <button data-act="keep" aria-label="留住沙画" aria-pressed="false">${ic('pen')}</button>
    <button data-act="night" aria-label="夜潮" aria-pressed="false">${ic('moon')}</button>
  </div>
</header>
<div class="rows">${LINES.map(([, fr, zh], i) => `<div class="row${i === AXES ? ' gap' : ''}"><div class="lab"><span class="no">${two(i + 1)}</span><span class="fr" lang="fr">${fr}</span><span class="zh">${zh}</span><span class="tr"></span></div><span class="val">—</span><div class="line"></div></div>`).join('')}</div>
<div class="relics"></div>
<section class="sheet chron" aria-label="变更时间线" aria-hidden="true">
  <header>
    <div class="title"><h2 aria-label="变更时间线"><span class="script" lang="fr">la chronique</span></h2><div class="rule"></div><div class="sub"><span class="zh">变更时间线</span></div></div>
    <button data-act="chron" aria-label="收起时间线">${ic('close')}</button>
  </header>
  <dl class="times"></dl>
  <ol class="events"></ol>
</section>
<div class="sheet billet" aria-hidden="true"><article role="dialog" aria-label="念头"><div class="hd"></div><p></p><span class="hint"><i lang="fr">toucher pour refermer</i>轻触收起</span></article></div>`;

stage.classList.add('ready');

/* ---------- 测线 ---------- */
[...stage.querySelectorAll('.row')].forEach((el, i) => {
  const val = el.querySelector('.val'), line = el.querySelector('.line'), lab = el.querySelector('.lab'), tr = el.querySelector('.tr');
  let filled = -1;
  rows.push({
    key: LINES[i][0], target: 0, value: 0, y: 0, x: 0, el,
    measure(top) { this.y = line.getBoundingClientRect().top - top; this.labW = lab.getBoundingClientRect().width; filled = -1; },
    /** 写读数（null：没有读数，线收到最短）；now：不走缓动，直接到位 */
    set(v, trend = '', now = false) {
      this.target = v ?? 0;
      if (now) this.value = this.target;
      val.textContent = v ?? '—';
      val.classList.toggle('none', v == null);
      tr.textContent = trend;
      filled = -1;
    },
    /* 线伸到 fill；读数贴着岸线上的节点，线太短放不下就接在标签后面 */
    place(fill) {
      if (Math.abs(fill - filled) <= 0.1) return;
      filled = fill;
      line.style.width = `${fill.toFixed(1)}px`;
      const valW = 9 + val.textContent.length * 8.4;
      val.style.transform = fill - 8 - valW >= this.labW + 8 ? `translateX(${(fill - 8).toFixed(1)}px) translateX(-100%)` : `translateX(${(this.labW + 8).toFixed(1)}px)`;
    },
  });
});

/* ---------- 读数 ---------- */
let mind = demo;    // { on, view }
let trouble = '';   // 取不到、拨不动时的那句话
let busy = false;   // 开关正在拨

function paint(now = false) {
  const on = mind?.on ?? true, view = on ? mind?.view : null;
  stage.classList.toggle('off', !on);
  const power = $('.power');
  power.setAttribute('aria-pressed', String(on));
  power.querySelector('b').textContent = on ? 'ON' : 'OFF';
  power.disabled = busy;
  const by = new Map(view?.gauges.map(g => [g.key, g]));
  for (const r of rows) { const g = by.get(r.key); r.set(g ? g.value : null, g?.trend && g.trend !== '平' ? g.trend : '', now); }
  S.coastDirty = true;
  $('.mood').innerHTML = trouble ? `<i lang="fr">hors d’atteinte</i><span>${esc(trouble)}</span>`
    : !on ? '<i lang="fr">en sommeil</i><span>心潮停着</span>'
    : !view ? '<i lang="fr">un instant</i><span>正在醒来</span>'
    : `<i lang="fr">l’humeur</i><span>情绪标记</span><b>${esc(view.mood || '—')}</b>`;
  setThoughts(view?.thoughts ?? [], $('.relics'), openBillet);
  if ($('.chron').classList.contains('open')) paintChron();
}

/* 接真实数据的两个口（见 demo.js 的开头）：show 换上一份新的；turn 是 ON / OFF 按下时调的 */
window.heartTide = {
  show(next) { mind = next; trouble = ''; if (!busy) paint(); },
  turn: async on => ({ on, view: on ? demo.view : null }),
};
async function turn() {
  if (busy) return;
  const want = !mind.on, before = mind;
  busy = true; trouble = ''; mind = { on: want, view: want ? before.view : null };
  paint();
  try { mind = await window.heartTide.turn(want); } catch (err) { mind = before; trouble = err.message; }
  busy = false;
  paint();
}

/* 样板里测线能拖：按住一条左右拖改它的读数（按在节点右边的干沙上算画沙画，不拦） */
for (const r of rows) {
  let finger = null;
  const drag = e => {
    const box = stage.getBoundingClientRect(), g = mind.view?.gauges.find(g => g.key === r.key);
    if (!g) return;
    g.value = Math.round(Math.max(0, Math.min(100, (e.clientX - box.left - S.w * 0.115) / (S.w * 0.665) * 100)));
    r.set(g.value, g.trend && g.trend !== '平' ? g.trend : '');
    S.coastDirty = true;
  };
  r.el.addEventListener('pointerdown', e => {
    if (e.clientX - stage.getBoundingClientRect().left > r.x + 26) return;
    e.stopPropagation();
    finger = e.pointerId; r.el.setPointerCapture(finger); r.el.classList.add('drag');
    drag(e);
  });
  r.el.addEventListener('pointermove', e => { if (e.pointerId === finger) drag(e); });
  for (const type of ['pointerup', 'pointercancel']) r.el.addEventListener(type, () => { finger = null; r.el.classList.remove('drag'); });
}

/* ---------- 时间线、纸条 ---------- */
function paintChron() {
  const view = mind?.on ? mind.view : null;
  $('.times').innerHTML = TIMES.map(([k, fr, zh]) => `<div><dt><i lang="fr">${fr}</i>${zh}</dt><dd>${stamp(view?.times[k])}</dd></div>`).join('');
  const log = view?.log ?? [];
  $('.events').innerHTML = log.length ? log.map((e, i) => {
    const [icon, fr] = EVENTS[e.kind] ?? ['nodes', ''];
    return `<li><span class="nd">${ic(icon)}</span><div class="when"><span class="no">${two(log.length - i)}</span><time>${stamp(e.at)}</time></div>
<div class="what"><i lang="fr">${fr}</i><span>${esc(e.title)}</span></div>
${e.changes.length ? `<div class="moved">${e.changes.map(c => `<span>${esc(c.name)}<b class="${c.by > 0 ? 'up' : 'dn'}">${c.by > 0 ? '+' : '−'}${Math.abs(c.by)}</b></span>`).join('')}</div>` : ''}</li>`;
  }).join('') : `<li class="none">${mind?.on === false ? '心潮停着，这段时间没有记' : '还没有变化记下来'}</li>`;
}
function sheet(el, open) { el.classList.toggle('open', open); el.setAttribute('aria-hidden', String(!open)); }
function openBillet(t) {
  $('.billet .hd').innerHTML = `<i lang="fr">${t.fr}</i><span>${t.zh}${t.about ? ` · ${esc(t.about)}` : ''}</span>`;
  $('.billet p').textContent = t.text;
  sheet($('.billet'), true);
}
$('.billet').addEventListener('click', () => sheet($('.billet'), false));

stage.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'power') turn();
  else if (act === 'chron') { const open = !$('.chron').classList.contains('open'); if (open) paintChron(); sheet($('.chron'), open); }
  else if (act === 'keep') { S.keep = !S.keep; btn.setAttribute('aria-pressed', String(S.keep)); if (!S.keep) clearSand(); }   // 松开「留住」：沙画抹掉，回到十五秒自己褪
  else if (act === 'night') { S.night = !S.night; btn.setAttribute('aria-pressed', String(S.night)); stage.classList.toggle('night', S.night); S.sandDirty = true; }
});

/* ---------- 画面 ---------- */
const fx = $('.fx');
function resize() {
  const r = stage.getBoundingClientRect();
  Object.assign(S, { w: r.width, h: r.height, dpr: Math.min(devicePixelRatio || 1, 1.75), coastDirty: true, sandDirty: true });
  resizeSea();
  for (const c of [fx, sandCanvas]) { c.width = Math.round(S.w * S.dpr); c.height = Math.round(S.h * S.dpr); c.getContext('2d').setTransform(S.dpr, 0, 0, S.dpr, 0, 0); }
  for (const row of rows) row.measure(r.top);
}

let last = performance.now(), time = 0, lead = '';
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  S.sandMs += dt * 1000;
  time += dt * (mind?.on === false ? 0.18 : 1);   // 停着的时候浪走得很慢
  stepRows();
  if (S.coastDirty) { updateCoast(); S.coastDirty = false; S.sandDirty = true; }
  const keys = stepTide();   // 眼下给潮水定色的那几项：节点填上薰衣草
  if (keys.join() !== lead) { lead = keys.join(); for (const r of rows) r.el.classList.toggle('lead', keys.includes(r.key)); }
  drawSand();
  drawSea(time, hasSand() ? sandCanvas : null);
  drawShore(time);
}

if (!initSea($('.sea'))) stage.classList.add('flat');   // 没有 WebGL：读数照常，只是没有海
initShore(fx);
bindSand(stage);
resize();
paint(true);
frame(performance.now());   // 第一帧当场画：读数和岸线一出现就在位置上
addEventListener('resize', resize);
document.fonts?.ready.then(resize);
