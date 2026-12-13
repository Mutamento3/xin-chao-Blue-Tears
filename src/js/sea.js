/* 岸线与潮水：十六个读数 → 64 点岸线 → WebGL 画三层浪、湿沙和泡沫（着色器在 glsl.js） */
import { S, rows } from './stage.js';
import { VERT, DAY, NIGHT, SAND } from './glsl.js';

const clamp01 = v => Math.max(0, Math.min(1, v));
export function smoothstep(a, b, x) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }
/** 透视：顶上的远景小（0.18），往下到近景放大到 1.15 */
export const persp = y => 0.18 + 0.97 * Math.pow(clamp01(y), 0.68);

const LEFT = 18;          // 测线的起点
const MIN_SEA = 0.135;    // 读数是 0 时海还剩多宽
const MAX_BAR = 0.78;     // 读数是 100 时线伸到哪
const MARGIN = 12;        // 岸线比线的末端再往外一点
const VANISH = 0.535;     // 顶上远景的消失点

/* 读数缓动到目标值，算出每条测线伸到哪里 */
export function stepRows() {
  const minX = S.w * 0.115, maxX = S.w * MAX_BAR;
  for (const r of rows) {
    if (!S.coastDirty && r.target === r.value) continue;
    const diff = r.target - r.value;
    r.value = Math.abs(diff) > 0.01 ? r.value + diff * 0.14 : r.target;
    S.coastDirty = true;
    const t = r.value / 100, curved = t * 0.62 + t * t * (3 - 2 * t) * 0.38;
    r.x = Math.min(S.w * 0.81, minX + curved * (maxX - minX) * (0.92 + 0.11 * r.y / Math.max(1, S.h)));
    r.place(Math.max(6, r.x - LEFT));
  }
}

/* 64 点的岸线表：coast 紧跟每条线的长短；swell 更平缓，给远处的二、三层浪；norm 是岸线的斜度（陡的地方浪锋不被拉宽） */
const N = 64;
const coast = new Float32Array(N), swell = new Float32Array(N), norm = new Float32Array(N), raw = new Float32Array(N), slope = new Float32Array(N);

export function updateCoast() {
  if (!rows.length || !S.h) return;
  const { w, h } = S, vanishX = w * VANISH;
  const edge = r => Math.max(w * MIN_SEA, r.x + MARGIN);
  const anchors = [
    [0, vanishX],
    [rows[0].y * 0.45, vanishX * 0.6 + edge(rows[0]) * 0.4],
    ...rows.map(r => [r.y, edge(r)]),
    [h, Math.min(w * 0.82, rows.at(-1).x + MARGIN + 12)],
  ];
  const tight = 2 * Math.max(19, h * 0.03) ** 2, loose = 2 * Math.max(46, h * 0.072) ** 2;
  for (let i = 0; i < N; i++) {
    const yn = i / (N - 1), y = yn * h;
    let wt = 0, xt = 0, ws = 0, xs = 0;
    for (const [ay, ax] of anchors) {
      const d = (y - ay) ** 2, a = Math.exp(-d / tight), b = Math.exp(-d / loose);
      wt += a; xt += ax * a; ws += b; xs += ax * b;
    }
    const rest = VANISH + 0.08 * Math.pow(yn, 0.7);   // 没有读数时的岸线
    const env = smoothstep(0.015, 0.2, yn);           // 顶上锁在消失点，到第一条线才放开
    const t = Math.max(0.132, Math.min(0.815, rest + ((wt ? xt / wt : vanishX) / w - rest) * 1.1));
    raw[i] = rest * (1 - env) + t * env;
    swell[i] = rest * (1 - env) + Math.max(0.16, Math.min(0.8, (ws ? xs / ws : vanishX) / w)) * env;
  }
  const at = (a, i) => a[Math.max(0, Math.min(N - 1, i))];
  for (let i = 0; i < N; i++) coast[i] = at(raw, i - 2) * 0.08 + at(raw, i - 1) * 0.24 + raw[i] * 0.36 + at(raw, i + 1) * 0.24 + at(raw, i + 2) * 0.08;
  const aspect = w / Math.max(1, h);
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2);
    const s = (coast[b] - coast[a]) / Math.max(0.005, (b - a) / (N - 1)) * aspect;
    slope[i] = Math.max(0.42, 1 / Math.sqrt(1 + s * s * 0.78));
  }
  for (let i = 0; i < N; i++) norm[i] = at(slope, i - 1) * 0.25 + slope[i] * 0.5 + at(slope, i + 1) * 0.25;
  coastStale = true;
}

/** 岸线在这个高度的位置（占宽度的几成） */
export function coastAt(yn) {
  const pos = clamp01(yn) * (N - 1), i = Math.floor(pos), f = pos - i;
  return coast[i] * (1 - f) + coast[Math.min(N - 1, i + 1)] * f;
}

/* 三层浪的节拍和位置（和着色器里的同一套算法，微粒跟着它走）：
   0 主浪冲上岸再退下去，留一带湿沙；1 中间那层快一些；2 远处的新浪慢慢推过来 */
export function wavePhase(layer, yn, time) {
  const yp = Math.pow(Math.max(0, yn), 0.58) * 5.6, lag = Math.pow(Math.max(0, yn), 0.62) * 0.34;
  const wrap = v => ((v % 1) + 1) % 1;
  if (layer === 0) return wrap(time * 0.142 + Math.sin(time * 0.34) * 0.055 - lag - Math.sin(yp * 2.5 + Math.sin(yn * 5.5 - time * 0.22) * 0.7) * 0.052);
  if (layer === 1) return wrap(time * 0.205 + Math.cos(time * 0.48 + 1.4) * 0.062 + 0.35 - lag * 0.9 - Math.sin(yp * 3.2 + 2.4 + Math.cos(yn * 6.4 + time * 0.29) * 0.6) * 0.06);
  return wrap(time * 0.112 + Math.sin(time * 0.26 + 3.1) * 0.048 + 0.68 - lag * 1.08 - Math.sin(yp * 2.1 + 4.6 - Math.sin(yn * 4.9 - time * 0.18) * 0.7) * 0.068);
}
export function waveOffset(layer, p) {
  if (layer === 0) return p < 0.46 ? -1.65 + (1 - Math.pow(1 - p / 0.46, 2.35)) * 1.81 : 0.16 - smoothstep(0, 0.9, (p - 0.46) / 0.54) * 0.68;
  if (layer === 1) return p < 0.62 ? -2.15 + (1 - Math.pow(1 - p / 0.62, 1.75)) * 1.63 : -0.52 + smoothstep(0, 1, (p - 0.62) / 0.38) * 0.24;
  return -3.15 + Math.pow(p, 0.85) * 2.07;
}

/* 潮水的颜色：某几项读数过了 70 就换一套，同时过线的按这个先后取 */
const BLUE = [26 / 255, 198 / 255, 1];
const tone = (r, g, b, colB = BLUE, sat = 0.59, light = 1.9, hue = 0) => ({ colA: [r / 255, g / 255, b / 255], colB, blend: 1, sat, light, hue });
const TIDES = [
  [['libido'], tone(166, 71, 255)],
  [['favored'], tone(0, 200, 255, [168 / 255, 76 / 255, 1], 0.42, 1.8, 6)],
  [['possess', 'monitor'], tone(255, 97, 196, [10 / 255, 220 / 255, 1])],
  [['duty', 'curiosity'], tone(255, 136, 0)],
  [['anger'], tone(255, 61, 77)],
  [['grieve', 'reflection'], tone(61, 62, 255)],
];
const CALM = { colA: [0, 0.784, 1], colB: [0.102, 0.776, 1], blend: 0, sat: 1, light: 1, hue: 0 };
const tide = structuredClone(CALM);

/** 颜色往眼下该有的那一套靠过去；返回给潮水定色的那几项 */
export function stepTide() {
  const high = key => (rows.find(r => r.key === key)?.target ?? 0) > 70;
  const [keys, to] = TIDES.find(([keys]) => keys.some(high)) ?? [[], CALM];
  for (let c = 0; c < 3; c++) {
    tide.colA[c] += (to.colA[c] - tide.colA[c]) * 0.1;
    tide.colB[c] += (to.colB[c] - tide.colB[c]) * 0.1;
  }
  for (const k of ['blend', 'sat', 'light', 'hue']) tide[k] += (to[k] - tide[k]) * 0.1;
  return keys.filter(high);
}

/* ---------- WebGL ---------- */
let gl = null, canvas, day, night, bake, coastTex, sandTex, drawTex, coastStale = true;
const coastBytes = new Uint8Array(N * 4);

function program(frag) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'a_pos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}
function texture() {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}

/** 起不来（没有 WebGL）返回 false：页面照常，只是没有海 */
export function initSea(el) {
  canvas = el;
  gl = el.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  try { day = program(DAY); bake = program(SAND); } catch (err) { console.warn('潮水的着色器没编过：', err.message); gl = null; return false; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  coastTex = texture(); sandTex = texture(); drawTex = texture();
  return true;
}

/* 尺寸变了：画布跟上，沙滩重新烘一张（沙粒是静的，只烘一次，之后每帧当贴图取） */
export function resizeSea() {
  canvas.width = Math.round(S.w * S.dpr); canvas.height = Math.round(S.h * S.dpr);
  if (!gl || !canvas.width || !canvas.height) return;
  gl.bindTexture(gl.TEXTURE_2D, sandTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sandTex, 0);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(bake.p);
  gl.uniform2f(bake.u.u_res, canvas.width, canvas.height);
  gl.uniform1f(bake.u.u_dpr, S.dpr);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
}

/** sand：沙画的画布（没有笔画时给 null） */
export function drawSea(time, sand) {
  if (!gl) return;
  if (S.night && !night) { try { night = program(NIGHT); } catch (err) { console.warn('夜潮的着色器没编过：', err.message); S.night = false; } }
  const { p, u } = S.night ? night : day;
  gl.useProgram(p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, coastTex);
  if (coastStale) {
    for (let i = 0; i < N; i++) {
      const v = clamp01(coast[i]) * 255, hi = Math.floor(v);
      coastBytes.set([hi, Math.round((v - hi) * 255), Math.round(clamp01(swell[i]) * 255), Math.round(clamp01(norm[i]) * 255)], i * 4);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, coastBytes);
    coastStale = false;
  }
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sandTex);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, drawTex);
  if (sand && S.sandTexDirty && sand.width && sand.height) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sand);
    S.sandTexDirty = false;
  }
  gl.uniform1i(u.u_coastTex, 0);
  if (u.u_sandTex) gl.uniform1i(u.u_sandTex, 1);
  gl.uniform1i(u.u_sandDrawTex, 2);
  gl.uniform1f(u.u_hasSandDraw, sand ? 1 : 0);
  gl.uniform1f(u.u_time, time);
  gl.uniform2f(u.u_res, canvas.width, canvas.height);
  gl.uniform3fv(u.u_gradColA, tide.colA);
  gl.uniform3fv(u.u_gradColB, tide.colB);
  gl.uniform1f(u.u_gradBlend, tide.blend);
  gl.uniform1f(u.u_satScale, tide.sat);
  gl.uniform1f(u.u_lightScale, tide.light);
  gl.uniform1f(u.u_hueShift, tide.hue * Math.PI / 180);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}
