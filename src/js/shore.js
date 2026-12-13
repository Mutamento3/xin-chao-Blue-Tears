/* 岸上的东西（画在海上面那张画布上）：跟着三层浪走的微粒；沙滩边的两枚贝壳；
   有念头的时候才出现的漂流瓶（闪念）和星星（放不下的念头），各带一个能点开的框 */
import { S, relics } from './stage.js';
import { persp, coastAt, wavePhase, waveOffset, smoothstep } from './sea.js';

let fx;
export function initShore(canvas) { fx = canvas.getContext('2d'); particles.length = 0; for (let i = 0; i < 600; i++) particles.push(born(i < 390 ? 'foam' : 'star', true)); }

/* ---------- 微粒：390 颗浪花碎光 + 210 颗浪间的星芒 ---------- */
const TINTS = [[255, 255, 255, 0.42], [220, 248, 255, 0.24], [255, 248, 230, 0.16], [145, 238, 225, 0.08], [235, 205, 255, 0.05], [255, 232, 185, 0.05]];   // 颜色和各占几成
const SPRITES = TINTS.map(([r, g, b]) => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), halo = x.createRadialGradient(16, 16, 0, 16, 16, 16), core = x.createRadialGradient(16, 16, 0, 16, 16, 4.5);
  halo.addColorStop(0, `rgba(${r},${g},${b},.68)`); halo.addColorStop(0.32, `rgba(${r},${g},${b},.22)`); halo.addColorStop(0.7, `rgba(${r},${g},${b},.04)`); halo.addColorStop(1, `rgba(${r},${g},${b},0)`);
  core.addColorStop(0, `rgba(${Math.min(255, r + 100)},${Math.min(255, g + 85)},255,1)`); core.addColorStop(0.6, `rgba(${Math.min(255, r + 65)},${Math.min(255, g + 55)},255,.58)`); core.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = halo; x.fillRect(0, 0, 32, 32); x.fillStyle = core; x.fillRect(0, 0, 32, 32);
  return c;
});
const particles = [];
const rnd = Math.random;
function born(kind, midLife) {
  const y = Math.pow(rnd(), 0.76), p = persp(y), foam = kind === 'foam', stranded = foam && rnd() < 0.45;   // stranded：浪退了留在湿沙上的
  const hero = !foam && rnd() < 0.16, life = foam ? 85 + rnd() * 145 : 100 + rnd() * 170;
  let tint = 0;
  if (foam) tint = rnd() < 0.58 ? 1 : rnd() < 0.82 ? 2 : 0;
  else for (let r = rnd(); tint < TINTS.length - 1 && r >= TINTS[tint][3]; tint++) r -= TINTS[tint][3];
  return {
    kind, stranded, y, tint, life, age: midLife ? rnd() * life : 0,
    layer: rnd() < 0.42 ? 0 : rnd() < 0.66 ? 1 : 2,
    off: foam ? (stranded ? 0.2 - rnd() * 0.62 : -Math.pow(rnd(), 1.8) * 0.135) : 0.08 - Math.pow(rnd(), 0.85) * 2.75,   // 离浪头（星芒是离岸线）多远
    vx: foam ? (rnd() - 0.5) * 0.00055 : (rnd() - 0.47) * 0.0009,
    vy: (rnd() - 0.5) * (foam ? 0.00016 : 0.00022) * p,
    r: foam ? (0.34 + rnd() * 0.58) * (0.35 + 0.65 * p) : (hero ? 0.98 + rnd() * 0.82 : 0.42 + rnd() * 0.52) * (0.32 + 0.68 * p),
    blink: foam ? 0.065 + rnd() * 0.12 : 0.045 + rnd() * 0.085, phase: rnd() * Math.PI * 2,
  };
}
function drawParticles(time) {
  fx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (++p.age >= p.life || p.y < 0.01 || p.y > 0.995) { particles[i] = born(p.kind, false); continue; }
    const ps = persp(p.y), yp = Math.pow(p.y, 0.58) * 5.6;
    const scallop = ((1 - Math.abs(Math.sin(yp * 2.5))) * 0.58 + (1 - Math.abs(Math.sin(yp * 6.2 + 1.2))) * 0.42 - 0.52) * 0.056 * ps;
    let rel, fade = 1;
    if (p.stranded) {
      const ph = wavePhase(0, p.y, time);
      rel = p.off -= 0.00018;
      fade = (ph >= 0.48 ? Math.sin((ph - 0.48) / 0.52 * Math.PI) * 0.95 + 0.25 : (1 - smoothstep(0, 0.35, ph)) * 0.55) * (rel >= waveOffset(0, ph) - 0.04 ? 1 : 0.35);
    } else if (p.kind === 'foam') {
      const ph = wavePhase(p.layer, p.y, time);
      p.off += p.vx; p.y += p.vy;
      rel = waveOffset(p.layer, ph) + p.off + (p.layer === 1 ? Math.sin(yp * 2.85 + 2.15) * 0.11 : p.layer === 2 ? Math.sin(yp * 2.25 + 4.65) * 0.13 : 0);
      fade = Math.sin(ph * Math.PI) * 0.94;
    } else {
      const speed = [1, 1.38, 0.78][p.layer];
      rel = p.off += p.vx * speed + Math.sin(wavePhase(p.layer, p.y, time) * Math.PI * 2) * 0.00068 * speed;
      p.y += p.vy;
    }
    const x = (coastAt(p.y) + scallop + rel * 0.315 * ps) * S.w;
    if (x < 1 || x > S.w - 1) continue;
    const alpha = Math.sin(p.age / p.life * Math.PI) * (0.45 + 0.55 * Math.sin(p.age * p.blink + p.phase)) * fade;
    if (alpha < 0.035) continue;
    const r = Math.max(0.75, p.r * (p.kind === 'foam' ? 2.1 : 3.2));
    fx.globalAlpha = Math.min(1, alpha);
    fx.drawImage(SPRITES[p.tint], x - r, p.y * S.h - r, r * 2, r * 2);
  }
}

/* ---------- 沙滩上的东西：事先画好的图（src/assets/） ---------- */
import scallop from '../assets/scallop.png';
import conch from '../assets/conch.png';
import bottleA from '../assets/bottle-a.png';
import bottleB from '../assets/bottle-b.png';
import star from '../assets/star.png';
const pic = src => Object.assign(new Image(), { src });   // 构建时图片写进页面（data URL）
const SHELLS = [{ img: pic(scallop), y: 0.335, x: 0.9, base: 38 }, { img: pic(conch), y: 0.952, x: 0.9, base: 38 }];
const KINDS = {
  flash: { fr: 'une lueur', zh: '闪念', pics: [[pic(bottleA), 72], [pic(bottleB), 84]] },
  lasting: { fr: 'une pensée', zh: '念头', pics: [[pic(star), 62]] },
};
const SLOTS = [[0.44, 0.78], [0.64, 0.74], [0.89, 0.83]];   // 放得下三样：[高度, 靠右到哪]
const GLOW = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,253,248,.22)'); g.addColorStop(0.55, 'rgba(235,248,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
})();
/* 浪最高能漫到哪（占宽度的几成）：东西都放在它右边 */
const highWater = (y, ps) => coastAt(y) + 0.056 * ps + 0.34 * 0.315 * ps;

/** 念头变了：重摆（最多三样，放不下的念头在前）。layer 是放按钮的那一层，open(念头) 点开时调 */
let shown = '';
export function setThoughts(list, layer, open) {
  const key = JSON.stringify(list);
  if (key === shown) return;
  shown = key;
  layer.replaceChildren();
  const some = list.slice(0, SLOTS.length), slots = some.length === 1 ? [1] : some.length === 2 ? [0, 2] : [0, 1, 2], nth = { flash: 0, lasting: 0 };
  relics.splice(0, relics.length, ...some.map((thought, i) => {
    const kind = KINDS[thought.kind], [img, base] = kind.pics[nth[thought.kind]++ % kind.pics.length], [y, x] = SLOTS[slots[i]];
    const el = document.createElement('button');
    el.className = 'relic';
    el.setAttribute('aria-label', `看这个${kind.zh}`);
    el.innerHTML = `<span class="no">${String(i + 1).padStart(2, '0')}</span><span class="lab"><i lang="fr">${kind.fr}</i>${kind.zh}</span>`;
    el.addEventListener('click', () => open({ ...thought, fr: kind.fr, zh: kind.zh }));
    layer.append(el);
    return { img, base, y, x, el, phase: i * 2.1 };
  }));
  S.sandDirty = true;
}

export function drawShore(time) {
  fx.clearRect(0, 0, S.w, S.h);
  drawParticles(time);
  fx.globalCompositeOperation = 'source-over';
  fx.globalAlpha = S.night ? 0.38 : 0.92;
  for (const { img, y, x, base } of SHELLS) {
    if (!img.naturalWidth) continue;
    const ps = persp(y), size = base * (0.55 + 0.45 * ps), cx = Math.max(Math.min(0.94, highWater(y, ps) + 0.06), x) * S.w;
    fx.drawImage(img, cx - size / 2, y * S.h - size / 2, size, size);
  }
  for (const r of relics) {
    const ps = persp(r.y), size = r.base * (0.52 + 0.48 * ps), cx = Math.max(Math.min(0.91, highWater(r.y, ps) + 0.075), r.x) * S.w, cy = r.y * S.h;
    const pulse = 0.84 + 0.16 * Math.sin(time * 1.45 + r.phase);
    if (r.img.naturalWidth) {
      fx.globalCompositeOperation = 'source-over'; fx.globalAlpha = pulse * 0.94;
      fx.drawImage(r.img, cx - size / 2, cy - size / 2, size, size);
      fx.globalCompositeOperation = 'lighter'; fx.globalAlpha = pulse;
      fx.drawImage(GLOW, cx - size * 0.26, cy - size * 0.3, size * 0.52, size * 0.52);
    }
    if (r.cx === undefined || Math.abs(cx - r.cx) > 0.25 || Math.abs(cy - r.cy) > 0.25 || size !== r.size) {   // 岸线动了：框跟过去，沙画让开
      Object.assign(r, { cx, cy, size });
      const hit = Math.max(44, size * 0.82);
      r.el.style.cssText = `left:${cx.toFixed(1)}px;top:${cy.toFixed(1)}px;width:${hit.toFixed(1)}px;height:${hit.toFixed(1)}px`;
      S.sandDirty = true;
    }
  }
  fx.globalAlpha = 1;
}
