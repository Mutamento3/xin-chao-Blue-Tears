import { sandStrokes, sandCacheCanvas } from "./sand.js";
import { activeThemeState } from "./theme.js";
import { COAST_SAMPLES, coastLut, swellLut, normScaleLut } from "./coast.js";
import { glCanvas, width, height, dpr, state } from "./state.js";
import VERT_SRC from "./shaders/vertex.glsl";
import SAND_BAKE_FRAG_SRC from "./shaders/sand.glsl";
import FRAG_SRC from "./shaders/day.glsl";
import NIGHT_FRAG_SRC from "./shaders/night.glsl";
let gl = null;
let glProgram = null;
let nightProgram = null;
let nightUniforms = null;
let coastTex = null;
let sandTex = null;
let sandDrawTex = null;
let sandBakeProgram = null;
const coastTexBytes = new Uint8Array(COAST_SAMPLES * 4);
function compileShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function bakeStaticSandTexture() {
  if (!gl || !sandBakeProgram || !sandTex || glCanvas.width <= 0 || glCanvas.height <= 0) return;

  gl.bindTexture(gl.TEXTURE_2D, sandTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    glCanvas.width,
    glCanvas.height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sandTex, 0);

  gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  gl.useProgram(sandBakeProgram);
  const uBakeRes = gl.getUniformLocation(sandBakeProgram, "u_res");
  gl.uniform2f(uBakeRes, glCanvas.width, glCanvas.height);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.useProgram(state.isNightMode ? nightProgram : glProgram);
}

function initWebGL() {
  gl = glCanvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  });
  if (!gl) return false;

  const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
  const bakeFs = compileShader(gl.FRAGMENT_SHADER, SAND_BAKE_FRAG_SRC);
  if (!vs || !fs || !bakeFs) return false;

  glProgram = gl.createProgram();
  gl.attachShader(glProgram, vs);
  gl.attachShader(glProgram, fs);
  gl.linkProgram(glProgram);
  if (!gl.getProgramParameter(glProgram, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(glProgram));
    glProgram = null;
    return false;
  }

  sandBakeProgram = gl.createProgram();
  gl.attachShader(sandBakeProgram, vs);
  gl.attachShader(sandBakeProgram, bakeFs);
  gl.linkProgram(sandBakeProgram);
  if (!gl.getProgramParameter(sandBakeProgram, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(sandBakeProgram));
    glProgram = sandBakeProgram = null;
    return false;
  }

  gl.useProgram(glProgram);

  const quadVerts = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(glProgram, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  dayUniforms = uniformsFor(glProgram);
  coastTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, coastTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  sandTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, sandTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  sandDrawTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, sandDrawTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return true;
}
let dayUniforms;
function uniformsFor(program) {
  return {
    uSandTex: gl.getUniformLocation(program, "u_sandTex"),
    uTime: gl.getUniformLocation(program, "u_time"),
    uRes: gl.getUniformLocation(program, "u_res"),
    uCoastTex: gl.getUniformLocation(program, "u_coastTex"),
    uSandDrawTex: gl.getUniformLocation(program, "u_sandDrawTex"),
    uHasSandDraw: gl.getUniformLocation(program, "u_hasSandDraw"),
    uGradColA: gl.getUniformLocation(program, "u_gradColA"),
    uGradColB: gl.getUniformLocation(program, "u_gradColB"),
    uGradBlend: gl.getUniformLocation(program, "u_gradBlend"),
    uSatScale: gl.getUniformLocation(program, "u_satScale"),
    uLightScale: gl.getUniformLocation(program, "u_lightScale"),
    uHueShift: gl.getUniformLocation(program, "u_hueShift"),
  };
}
function ensureNightProgram() {
  if (nightProgram) return true;
  if (!gl) return false;
  const vs2 = compileShader(gl.VERTEX_SHADER, VERT_SRC);
  const nightFs = compileShader(gl.FRAGMENT_SHADER, NIGHT_FRAG_SRC);
  if (!vs2 || !nightFs) return false;
  nightProgram = gl.createProgram();
  gl.attachShader(nightProgram, vs2);
  gl.attachShader(nightProgram, nightFs);
  gl.linkProgram(nightProgram);
  if (!gl.getProgramParameter(nightProgram, gl.LINK_STATUS)) {
    gl.deleteProgram(nightProgram);
    nightProgram = null;
    return false;
  }
  nightUniforms = uniformsFor(nightProgram);
  return true;
}
function resizeOcean() {
  glCanvas.width = Math.round(width * dpr);
  glCanvas.height = Math.round(height * dpr);
  if (gl) {
    bakeStaticSandTexture();
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  }
}
function drawOcean(time) {
  if (gl && glProgram) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, coastTex);

    if (state.coastTexNeedsUpload) {
      for (let i = 0; i < COAST_SAMPLES; i++) {
        const val = Math.max(0, Math.min(1, coastLut[i])) * 255.0;
        const hi = Math.floor(val);
        const lo = Math.round((val - hi) * 255.0);
        const swellByte = Math.round(Math.max(0, Math.min(1, swellLut[i])) * 255.0);
        const normByte = Math.round(Math.max(0, Math.min(1, normScaleLut[i])) * 255.0);
        const idx = i * 4;
        coastTexBytes[idx] = hi;
        coastTexBytes[idx + 1] = lo;
        coastTexBytes[idx + 2] = swellByte;
        coastTexBytes[idx + 3] = normByte;
      }
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        COAST_SAMPLES,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        coastTexBytes,
      );
      state.coastTexNeedsUpload = false;
    }

    const hasSand = sandStrokes.length > 0 ? 1.0 : 0.0;
    if (hasSand > 0.5) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, sandDrawTex);
      if (state.sandDrawTexDirty && sandCacheCanvas.width > 0 && sandCacheCanvas.height > 0) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sandCacheCanvas);
        state.sandDrawTexDirty = false;
      }
    }
    const night = state.isNightMode && nightProgram;
    const u = night ? nightUniforms : dayUniforms;
    gl.useProgram(night ? nightProgram : glProgram);
    if (!night) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sandTex);
      gl.uniform1i(u.uSandTex, 1);
    }
    gl.uniform1i(u.uCoastTex, 0);
    gl.uniform1i(u.uSandDrawTex, 2);
    gl.uniform1f(u.uHasSandDraw, hasSand);
    gl.uniform1f(u.uTime, time);
    gl.uniform2f(u.uRes, glCanvas.width, glCanvas.height);
    gl.uniform3f(
      u.uGradColA,
      activeThemeState.colA[0],
      activeThemeState.colA[1],
      activeThemeState.colA[2],
    );
    gl.uniform3f(
      u.uGradColB,
      activeThemeState.colB[0],
      activeThemeState.colB[1],
      activeThemeState.colB[2],
    );
    gl.uniform1f(u.uGradBlend, activeThemeState.gradBlend);
    gl.uniform1f(u.uSatScale, activeThemeState.sat);
    gl.uniform1f(u.uLightScale, activeThemeState.light);
    gl.uniform1f(u.uHueShift, (activeThemeState.hueDeg * Math.PI) / 180.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}

export { ensureNightProgram, initWebGL, resizeOcean, drawOcean };
