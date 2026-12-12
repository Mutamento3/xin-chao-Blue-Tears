import {
  smoothstep,
  getPerspectiveScale,
  sampleCoastRatio,
  getLayerPhase,
  getLayerWaveOffset,
} from "./coast.js";
import { fxCtx, width, height } from "./state.js";
const particles = [];
// 缩减海浪左侧尾部冗余粒子并针对 iOS PWA 端渲染负载优化粒子数量
const MICRO_FOAM_COUNT = 390;
const STAR_COUNT = 210;

const STAR_COLORS = [
  { r: 255, g: 255, b: 255, weight: 0.42 }, // 日光纯白碎钻水花
  { r: 220, g: 248, b: 255, weight: 0.24 }, // 清透晴空冰蓝
  { r: 255, g: 248, b: 230, weight: 0.16 }, // 暖阳珍珠香槟白
  { r: 145, g: 238, b: 225, weight: 0.08 }, // 浅海薄荷碧波微光
  { r: 235, g: 205, b: 255, weight: 0.05 }, // 贝母柔紫虹彩
  { r: 255, g: 232, b: 185, weight: 0.05 }, // 晨光暖金微粒
];

const STAR_SPRITES = STAR_COLORS.map((c) => {
  const sz = 32;
  const half = sz / 2;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(${c.r}, ${c.g}, ${c.b}, 0.68)`);
  grad.addColorStop(0.32, `rgba(${c.r}, ${c.g}, ${c.b}, 0.22)`);
  grad.addColorStop(0.7, `rgba(${c.r}, ${c.g}, ${c.b}, 0.04)`);
  grad.addColorStop(1, `rgba(${c.r}, ${c.g}, ${c.b}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();

  const coreGrad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.28);
  coreGrad.addColorStop(0, `rgba(${Math.min(255, c.r + 100)}, ${Math.min(255, c.g + 85)}, 255, 1.0)`);
  coreGrad.addColorStop(0.6, `rgba(${Math.min(255, c.r + 65)}, ${Math.min(255, c.g + 55)}, 255, 0.58)`);
  coreGrad.addColorStop(1, `rgba(${c.r}, ${c.g}, ${c.b}, 0)`);
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.28, 0, Math.PI * 2);
  ctx.fill();

  return cv;
});

function pickStarColorIdx() {
  let r = Math.random();
  for (let i = 0; i < STAR_COLORS.length; i++) {
    if (r < STAR_COLORS[i].weight) return i;
    r -= STAR_COLORS[i].weight;
  }
  return 0;
}

function createParticle(kind, initRandomLife = false) {
  const yNorm = Math.pow(Math.random(), 0.76);
  const persp = getPerspectiveScale(yNorm);
  const layerIdx = Math.random() < 0.42 ? 0 : Math.random() < 0.66 ? 1 : 2;

  if (kind === "micro") {
    // 45% 为浪潮褪去后滞留在湿沙滩上的细碎发光微粒，55% 为随三层海浪推向岸边的浪头闪光微粒
    const isStrandedSand = Math.random() < 0.45;
    // 将随波推进的闪光粒子光带向浪头高光位置收窄（左侧尾部从 -0.36 收窄至 -0.135，指数 1.80 聚焦浪锋）
    const localBandOffset = isStrandedSand
      ? -Math.random() * 0.62 + 0.2
      : -Math.pow(Math.random(), 1.8) * 0.135;
    const maxLife = 85 + Math.random() * 145;
    const radius = (0.34 + Math.random() * 0.58) * (0.35 + 0.65 * persp);
    return {
      kind: "micro",
      layerIdx,
      isStrandedSand,
      yNorm,
      localBandOffset,
      vRelX: (Math.random() - 0.5) * 0.00055,
      vYNorm: (Math.random() - 0.5) * 0.00016 * persp,
      radius,
      colorIdx: Math.random() < 0.58 ? 1 : Math.random() < 0.82 ? 2 : 0,
      life: initRandomLife ? Math.random() * maxLife : 0,
      maxLife,
      twinkleSpeed: 0.065 + Math.random() * 0.12,
      twinklePhase: Math.random() * Math.PI * 2,
    };
  } else {
    // 浪间带多色星芒粒子（覆盖更靠左的深海至岸际 [-2.25, +0.04]）
    const relOffset = -Math.pow(Math.random(), 0.85) * 2.75 + 0.08;
    const maxLife = 100 + Math.random() * 170;
    const isHeroStar = Math.random() < 0.16;
    const radius =
      (isHeroStar ? 0.98 + Math.random() * 0.82 : 0.42 + Math.random() * 0.52) * (0.32 + 0.68 * persp);
    return {
      kind: "star",
      layerIdx,
      isStrandedSand: false,
      yNorm,
      relOffset,
      vRelX: (Math.random() - 0.47) * 0.0009,
      vYNorm: (Math.random() - 0.5) * 0.00022 * persp,
      radius,
      colorIdx: pickStarColorIdx(),
      life: initRandomLife ? Math.random() * maxLife : 0,
      maxLife,
      twinkleSpeed: 0.045 + Math.random() * 0.085,
      twinklePhase: Math.random() * Math.PI * 2,
    };
  }
}

function initParticles() {
  particles.length = 0;
  for (let i = 0; i < MICRO_FOAM_COUNT; i++) {
    particles.push(createParticle("micro", true));
  }
  for (let i = 0; i < STAR_COUNT; i++) {
    particles.push(createParticle("star", true));
  }
}
function renderParticles(time) {
  fxCtx.clearRect(0, 0, width, height);
  fxCtx.save();
  fxCtx.globalCompositeOperation = "lighter";

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.life++;
    if (p.life >= p.maxLife || p.yNorm < 0.01 || p.yNorm > 0.995) {
      particles[i] = createParticle(p.kind, false);
      continue;
    }

    const persp = getPerspectiveScale(p.yNorm);
    const baseCoastX = sampleCoastRatio(p.yNorm);
    const yPersp = Math.pow(p.yNorm, 0.58) * 5.6;
    const waveSpan = 0.315 * persp;

    const scallop1 = 1.0 - Math.abs(Math.sin(yPersp * 2.5));
    const scallop2 = 1.0 - Math.abs(Math.sin(yPersp * 6.2 + 1.2));
    const scallopShift = (scallop1 * 0.58 + scallop2 * 0.42 - 0.52) * 0.056 * persp;

    let relXPos = 0;
    let layerFade = 1.0;

    if (p.kind === "micro") {
      if (p.isStrandedSand) {
        const p0 = getLayerPhase(0, p.yNorm, time);
        const wPos0 = getLayerWaveOffset(0, p0);
        const wetActive =
          p0 >= 0.48
            ? Math.sin(((p0 - 0.48) / 0.52) * Math.PI) * 0.95 + 0.25
            : (1.0 - smoothstep(0.0, 0.35, p0)) * 0.55;
        p.localBandOffset -= 0.00018;
        relXPos = p.localBandOffset;
        const exposedBoost = relXPos >= wPos0 - 0.04 ? 1.0 : 0.35;
        layerFade = wetActive * exposedBoost;
      } else {
        const lp = getLayerPhase(p.layerIdx, p.yNorm, time);
        const wOff = getLayerWaveOffset(p.layerIdx, lp);
        let headShift = 0;
        if (p.layerIdx === 1) {
          headShift = Math.sin(yPersp * 2.85 + 2.15) * 0.11;
        } else if (p.layerIdx === 2) {
          headShift = Math.sin(yPersp * 2.25 + 4.65) * 0.13;
        }
        p.localBandOffset += p.vRelX;
        p.yNorm += p.vYNorm;
        relXPos = wOff + headShift + p.localBandOffset;
        layerFade = Math.sin(lp * Math.PI) * 0.94;
      }
    } else {
      const lp = getLayerPhase(p.layerIdx, p.yNorm, time);
      const speedScale = p.layerIdx === 0 ? 1.0 : p.layerIdx === 1 ? 1.38 : 0.78;
      const tideDrift = Math.sin(lp * Math.PI * 2.0) * 0.00068 * speedScale;
      p.relOffset += p.vRelX * speedScale + tideDrift;
      p.yNorm += p.vYNorm;
      relXPos = p.relOffset;
    }

    const x = (baseCoastX + scallopShift + relXPos * waveSpan) * width;
    const y = p.yNorm * height;

    if (x < 1 || x > width - 1) continue;

    const lifeRatio = p.life / p.maxLife;
    const env = Math.sin(lifeRatio * Math.PI);
    const twinkle = 0.45 + 0.55 * Math.sin(p.life * p.twinkleSpeed + p.twinklePhase);
    const alpha = env * twinkle * layerFade;
    if (alpha < 0.035) continue;

    const sprite = STAR_SPRITES[p.colorIdx];
    const haloMult = p.kind === "micro" ? 2.1 : 3.2;
    const haloR = Math.max(0.75, p.radius * haloMult);
    fxCtx.globalAlpha = Math.min(1, alpha);
    fxCtx.drawImage(sprite, x - haloR, y - haloR, haloR * 2, haloR * 2);
  }

  fxCtx.restore();
}

export { initParticles, renderParticles };
