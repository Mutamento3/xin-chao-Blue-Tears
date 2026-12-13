/* 沙画：手指在干沙上划过，留下一道槽和两侧推起来的沙；十五秒后从起笔处慢慢抹平（「留住」时不褪）。
   画在一张离屏画布上交给 sea.js 当贴图，浪和湿沙盖在它上面 */
import { S, relics } from './stage.js';
import { persp, coastAt, smoothstep } from './sea.js';

const LIFE = 15, FADE = 12.2;   // 秒：到 FADE 开始淡，到 LIFE 没了
const strokes = [];             // 每一笔是一串点 { x, y, t, seed }
let active = null, finger = null;
export const sandCanvas = document.createElement('canvas');
const ctx = sandCanvas.getContext('2d');
export const hasSand = () => strokes.length > 0;
export function clearSand() { strokes.length = 0; active = null; ctx.clearRect(0, 0, S.w, S.h); S.sandTexDirty = true; }

/* 这个高度上，浪够不着的干沙从哪里开始 */
function dryFrom(y) {
  const yn = Math.max(0, Math.min(1, y / S.h)), p = persp(yn), yp = Math.pow(yn, 0.58) * 5.6;
  const scallop = ((1 - Math.abs(Math.sin(yp * 2.5))) * 0.52 + (1 - Math.abs(Math.sin(yp * 6.2 + 1.2))) * 0.48 - 0.5) * 0.052 * p;
  return (coastAt(yn) + scallop + 0.24 * 0.315 * p) * S.w;
}
const onBeach = (x, y) => x >= dryFrom(y) && x <= S.w && y >= 0 && y <= S.h;

function add(x, y) {
  const begin = () => { active = []; strokes.push(active); };
  if (!onBeach(x, y)) { if (active?.length) begin(); return; }   // 划进海里：这一笔断在这
  if (!active) begin();
  const last = active.at(-1);
  if (last) {
    const d = Math.hypot(x - last.x, y - last.y);
    if (d < 2.2) return;
    // 一下划得远：中间要是跨过了海，另起一笔
    for (let s = 1, n = Math.min(12, Math.ceil(d / 4)); d > 8 && s < n; s++) {
      if (!onBeach(last.x + (x - last.x) * s / n, last.y + (y - last.y) * s / n)) { begin(); break; }
    }
  }
  active.push({ x, y, t: S.sandMs, seed: Math.random() });
  S.sandDirty = true;
}

/** 按下再划才画；点在按钮、链接、盖在上面的面板上的不算 */
export function bindSand(stage) {
  const at = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button, a, .sheet')) return;
    const [x, y] = at(e);
    if (onBeach(x, y)) { finger = e.pointerId; active = null; add(x, y); }
  });
  addEventListener('pointermove', e => { if (e.pointerId === finger) add(...at(e)); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { if (e.pointerId === finger) finger = active = null; });
}

/* ---------- 印章：小画布上撒好的沙粒，沿笔画一枚枚盖过去（用到才做） ---------- */
const frac = x => { const s = Math.sin(x) * 43758.5453; return s - Math.floor(s); };
const hashf = (a, b) => frac(a * 127.1 + b * 311.7);
const lazy = make => { let made; return () => made ??= make(); };
const sheet = (size, paint) => { const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size / 2); return c; };
const variants = (n, make) => Array.from({ length: n }, (_, v) => make(v));

/* 白昼的沙粒：count 颗不规则的沙粒撒在 [rMin, rMax] 的环带里（左上受光、右下背光；少数深色矿物粒和亮的石英粒），
   多数很小、少数是小土块；mound 再垫一圈被推起来的沙垄的淡影 */
const grains = (v, size, count, rMin, rMax, sMin, sMax, mound) => sheet(size, (c, half) => {
  if (mound) {
    const g = c.createRadialGradient(half + 1.8, half + 1.7, size * 0.1, half + 1.8, half + 1.7, size * 0.47);
    g.addColorStop(0, 'rgba(136,128,156,0)'); g.addColorStop(0.42, 'rgba(136,128,156,.17)'); g.addColorStop(1, 'rgba(136,128,156,0)');
    c.fillStyle = g; c.fillRect(0, 0, size, size);
  }
  const grain = (x, y, r, squash, rot, style) => { c.fillStyle = style; c.beginPath(); c.ellipse(x, y, r, r * squash, rot, 0, Math.PI * 2); c.fill(); };
  for (let i = 0; i < count; i++) {
    const r1 = hashf(i + 1, v * 3 + 1), r2 = hashf(i + 1, v * 3 + 2), r3 = hashf(i + 1, v * 3 + 3), tone = hashf(i * 3.1 + 6, v + 29);
    const dist = rMin + Math.pow(r2, 0.8) * (rMax - rMin), x = half + Math.cos(r1 * Math.PI * 2) * dist, y = half + Math.sin(r1 * Math.PI * 2) * dist;
    const r = sMin + Math.pow(r3, 2.4) * (sMax - sMin), squash = 0.6 + 0.4 * hashf(i * 2.3 + 5, v + 17), rot = hashf(i * 1.7 + 4, v + 9) * Math.PI;
    if (tone < 0.12) grain(x, y, r * 0.85, squash, rot, `rgba(96,88,118,${(0.5 + 0.3 * r3).toFixed(3)})`);
    else if (tone < 0.3) grain(x, y, r * 0.8, squash, rot, `rgba(255,254,255,${(0.78 + 0.2 * r2).toFixed(3)})`);
    else {
      grain(x + r * 0.45, y + r * 0.45, r, squash, rot, `rgba(124,115,146,${(0.32 + 0.26 * r2).toFixed(3)})`);
      grain(x - r * 0.3, y - r * 0.3, r * 0.9, squash, rot, `rgba(250,248,254,${(0.58 + 0.32 * r3).toFixed(3)})`);
    }
  }
});
const DAY = lazy(() => ({
  ridge: variants(8, v => grains(v, 64, 84, 7, 25, 0.9, 3.0, true)),         // 笔画两侧推起来的一圈沙（中间留空给槽）
  scatter: variants(4, v => grains(v + 40, 64, 9, 19, 31, 0.8, 2.2, false)),  // 溅远一点的散粒
  grit: variants(4, v => grains(v + 80, 24, 15, 0, 9, 1.0, 2.2, false)),      // 槽底的碎粒
}));

/* 夜里的沙粒：发光的蓝眼泪。每颗一团柔光裹着一点亮芯（没有硬边），中间留空给亮槽；靠里的偏冰青、靠外的偏深蓝 */
const NIGHT = lazy(() => variants(8, v => sheet(56, (c, half) => {
  const glow = (x, y, r, [cr, cg, cb], [hr, hg, hb], a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${cr},${cg},${cb},${a.toFixed(3)})`); g.addColorStop(0.4, `rgba(${hr},${hg},${hb},${(a * 0.6).toFixed(3)})`); g.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };
  for (let i = 0; i < 22; i++) {
    const a = frac((i * 131.7 + v * 257.3) * 0.79) * Math.PI * 2, t = Math.pow(frac((i * 293.1 + v * 173.9) * 0.63), 0.82), r3 = frac((i * 419.3 + v * 97.7) * 0.91);
    const x = half + Math.cos(a) * (5.4 + t * 10.4), y = half + Math.sin(a) * (5.4 + t * 10.4), r = (0.48 + r3 * 0.48) * 2.6;
    if (t > 0.52) glow(x, y, r, [68, 142, 186], [22, 82, 130], 0.72 + r3 * 0.2);
    else glow(x, y, r, [148, 202, 228], [42, 118, 164], 0.8 + r3 * 0.18);
  }
  for (let i = 0; i < 4; i++) {   // 外围零星几点
    const a = frac((i * 197.3 + v * 337.1 + 19) * 0.83) * Math.PI * 2, d = 15.6 + Math.pow(frac((i * 353.7 + v * 211.3 + 47) * 0.71), 0.82) * 7.6, r3 = frac((i * 491.9 + v * 139.5 + 83) * 0.89);
    glow(half + Math.cos(a) * d, half + Math.sin(a) * d, (0.46 + r3 * 0.44) * 2.3, [136, 194, 224], [34, 104, 152], 0.74 + r3 * 0.18);
  }
})));

/* 沙滩上放着东西的地方，沙画让开 */
const MASK = sheet(64, (c, half) => {
  const g = c.createRadialGradient(half, half, half * 0.42, half, half, half);
  g.addColorStop(0, '#000'); g.addColorStop(0.75, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});

/* ---------- 画 ---------- */
const trace = (seg, ox = 0, oy = 0) => {
  ctx.moveTo(seg[0].x + ox, seg[0].y + oy);
  for (let k = 1; k < seg.length - 1; k++) ctx.quadraticCurveTo(seg[k].x + ox, seg[k].y + oy, (seg[k].x + seg[k + 1].x) / 2 + ox, (seg[k].y + seg[k + 1].y) / 2 + oy);
  ctx.lineTo(seg.at(-1).x + ox, seg.at(-1).y + oy);
};
const stroke = (seg, ox, oy, style, width) => { ctx.beginPath(); trace(seg, ox, oy); ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke(); };
/* 沿笔画每隔 step 盖一枚：draw(x, y, seed, 第几枚) */
function stampAlong(seg, step, draw) {
  let acc = 0;
  draw(seg[0].x, seg[0].y, seg[0].seed, 0);
  for (let k = 1; k < seg.length; k++) {
    const a = seg[k - 1], b = seg[k], d = Math.hypot(b.x - a.x, b.y - a.y);
    for (let n = 1, count = Math.min(8, Math.floor((acc + d) / step)); n <= count; n++) {
      const f = (n * step - acc) / Math.max(0.1, d);
      if (f >= 0 && f <= 1) draw(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, b.seed, k + n);
    }
    acc = (acc + d) % step;
  }
}
const put = (img, x, y, size) => ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
/* 掐掉两端各 d 长，剩中段；太短（一点、一小划）就没有中段 */
function trimEnds(seg, d) {
  const acc = [0];
  for (let k = 1; k < seg.length; k++) acc[k] = acc[k - 1] + Math.hypot(seg[k].x - seg[k - 1].x, seg[k].y - seg[k - 1].y);
  const total = acc.at(-1);
  if (total < d * 3.2) return null;
  const core = seg.filter((_, k) => acc[k] >= d && total - acc[k] >= d);
  return core.length > 1 ? core : null;
}

/* 白昼：先铺两侧被推起来的沙（影、亮带、沙粒、溅出去的散粒），再刻中间的槽（右下壁受光、左上壁在影里、槽底有碎粒）；
   起笔收笔处槽浅而细。淡的时候沙先被抹平，槽后消失 */
function day(lines) {
  const { ridge, scatter, grit } = DAY();
  for (const { seg, fade, w } of lines) {
    const a = Math.pow(fade, 1.6);
    stroke(seg, 2.4, 2.2, `rgba(136,128,156,${(0.34 * a).toFixed(3)})`, w * 1.15);
    stroke(seg, 1.3, 1.2, `rgba(246,244,251,${(0.8 * a).toFixed(3)})`, w * 1.15);
    stroke(seg, -1.5, -1.4, `rgba(251,250,254,${(0.7 * a).toFixed(3)})`, w * 0.95);
    ctx.globalAlpha = a * 0.94;
    stampAlong(seg, Math.max(2.6, w * 0.46), (x, y, seed, n) => {
      put(ridge[(n + ((seed * 8) | 0)) & 7], x, y, w * 3.3);
      if (n % 4 === 1) put(scatter[(n >> 2) & 3], x, y, w * 5.4);
    });
    ctx.globalAlpha = 1;
  }
  for (const { seg, fade, w } of lines) {
    const a = Math.pow(fade, 0.8), core = trimEnds(seg, w * 1.25);
    const carve = (path, wide, deep) => {   // 一道槽：右下受光的边 → 槽壁 → 左上最深的影
      stroke(path, 0.75 * wide, 0.7 * wide, `rgba(240,237,247,${(0.84 * a * deep).toFixed(3)})`, w * 0.72 * wide);
      stroke(path, 0, 0, `rgba(166,158,183,${(0.88 * a * deep).toFixed(3)})`, w * 0.66 * wide);
      stroke(path, -0.95 * wide, -0.85 * wide, `rgba(118,109,140,${(0.8 * a * deep).toFixed(3)})`, w * 0.38 * wide);
    };
    if (core) { carve(seg, 0.62, 0.72); carve(core, 1, 1); } else carve(seg, 0.8, 0.9);
    ctx.globalAlpha = a * 0.55;
    stampAlong(core || seg, Math.max(2.2, w * 0.4), (x, y, seed, n) => put(grit[(n + ((seed * 4) | 0)) & 3], x, y, w * 1.2));
    ctx.globalAlpha = 1;
  }
}

/* 夜里：一道发光的槽。每层颜色从宽到窄描：没有在淡的时候所有笔画并成一条路径一次描完，交叉处不留接缝 */
function night(lines, fading) {
  const band = (wide, [r, g, b], alpha) => {
    if (fading) { for (const { seg, fade, w } of lines) stroke(seg, 0, 0, `rgba(${r},${g},${b},${(alpha * fade).toFixed(3)})`, w * wide); return; }
    ctx.beginPath();
    for (const { seg } of lines) trace(seg);
    ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`;
    ctx.lineWidth = lines.reduce((sum, l) => sum + l.w, 0) / lines.length * wide;
    ctx.stroke();
  };
  // 外圈渗进湿沙的深蓝：十层由宽到窄、一层比一层亮，叠成往外慢慢淡掉的晕，不留一圈硬边
  for (let i = 0; i < 10; i++) { const t = i / 9; band(4.1 - 2.1 * t, [8 + 9 * t, 38 + 30 * t, 76 + 40 * t].map(Math.round), 0.09 + 0.09 * t); }
  const sparks = NIGHT();
  for (const { seg, fade, w } of lines) {
    ctx.globalAlpha = fade * 0.9;
    stampAlong(seg, Math.max(5.6, w * 0.88), (x, y, _, n) => put(sparks[n & 7], x, y, w * 3.8));
    ctx.globalAlpha = 1;
  }
  band(1.82, [26, 92, 142], 0.6);     // 浪腹的青蓝
  band(1.48, [36, 108, 158], 0.62);
  band(1.15, [52, 134, 180], 0.86);   // 槽壁
  band(0.86, [80, 156, 198], 0.7);
  band(0.6, [112, 180, 214], 0.9);    // 槽底的亮
  band(0.24, [178, 222, 242], 0.78);  // 中间一丝冰白
}

export function drawSand() {
  if (!strokes.length || !S.w) return;
  const age = p => (S.sandMs - p.t) / 1000;
  let fading = false;
  for (let i = strokes.length - 1; i >= 0; i--) {
    const pts = strokes[i], kept = pts.filter(p => (S.keep || age(p) < LIFE) && p.x >= dryFrom(p.y) - 2);   // 到时候的、被涨上来的海盖住的点去掉
    if (kept.length !== pts.length) { pts.splice(0, pts.length, ...kept); S.sandDirty = true; }
    if (!S.keep && pts.some(p => age(p) >= FADE)) fading = true;
    if (!pts.length && pts !== active) { strokes.splice(i, 1); S.sandDirty = true; }
  }
  if (!strokes.length) { clearSand(); return; }
  if (!S.sandDirty && !fading) return;   // 没动过也没在淡：上一张还能用

  const lines = [];
  const close = seg => {
    if (seg.length < 2) return;
    const mid = seg[seg.length >> 1], fade = S.keep ? 1 : 1 - smoothstep(FADE, LIFE, age(mid));
    if (fade > 0.01) lines.push({ seg, fade, w: 4.6 + 2.6 * persp(mid.y / S.h) });
  };
  for (const pts of strokes) {
    let seg = [];
    for (const p of pts) {
      if (seg.length && Math.hypot(p.x - seg.at(-1).x, p.y - seg.at(-1).y) > 42) { close(seg); seg = []; }   // 隔得远的不连
      seg.push(p);
    }
    close(seg);
  }
  ctx.clearRect(0, 0, S.w, S.h);
  ctx.lineCap = ctx.lineJoin = 'round';
  if (lines.length) (S.night ? night : day)(lines, fading);
  ctx.globalCompositeOperation = 'destination-out';
  for (const { cx, cy, size } of relics) if (cx !== undefined) ctx.drawImage(MASK, cx - size * 0.32, cy - size * 0.32, size * 0.64, size * 0.64);
  ctx.globalCompositeOperation = 'source-over';
  S.sandDirty = false;
  S.sandTexDirty = true;
}
