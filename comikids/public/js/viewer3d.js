/* Comikids · visor 3D en WebGL puro (≈9 KB, sin librerías).
   Convierte una foto/ilustración (frente + espalda opcional) en un objeto con grosor,
   curvatura de tela, brillo y sombra. Gira con el dedo/mouse, zoom con rueda o pellizco. */
(function () {
  'use strict';

  const LAYERS = 14, THICK = 0.075, NX = 44, NY = 22, PI = Math.PI;

  const VS = `
attribute vec2 aPos;
uniform mat4 uMVP, uModel;
uniform vec2 uSize;
uniform float uBend, uFlutter, uTime, uZ;
varying vec2 vUV, vP;
varying vec3 vN, vW;
void main(){
  vec2 p = (aPos - 0.5) * uSize;
  float w = 0.35 + 0.65 * aPos.y;
  float ph = p.x * 7.0 + p.y * 4.5 + uTime * 8.0;
  float z = -uBend * p.x * p.x + uFlutter * sin(ph) * w;
  float dzx = -2.0 * uBend * p.x + uFlutter * 7.0 * cos(ph) * w;
  float dzy = uFlutter * 4.5 * cos(ph) * w;
  vec3 pos = vec3(p, z + uZ);
  vec3 n = normalize(vec3(-dzx, -dzy, 1.0));
  vW = (uModel * vec4(pos, 1.0)).xyz;
  vN = (uModel * vec4(n, 0.0)).xyz;
  vUV = aPos; vP = p;
  gl_Position = uMVP * vec4(pos, 1.0);
}`;

  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexF, uTexB;
uniform float uSide, uBackDim, uSheen, uRound;
uniform vec2 uSize;
uniform vec3 uCam, uLight;
varying vec2 vUV, vP;
varying vec3 vN, vW;
void main(){
  vec2 q = abs(vP) - (0.5 * uSize - uRound);
  if (length(max(q, 0.0)) - uRound > 0.0) discard;
  vec4 t = uSide < -0.5 ? texture2D(uTexB, vec2(1.0 - vUV.x, vUV.y)) : texture2D(uTexF, vUV);
  if (t.a < 0.5) discard;
  vec3 c = t.rgb / max(t.a, 0.001);
  if (uSide < -0.5) c *= uBackDim;
  bool face = abs(uSide) > 0.5;
  if (!face) c = c * 0.52 + vec3(0.05, 0.03, 0.07);
  vec3 N = normalize(vN), V = normalize(uCam - vW), L = normalize(uLight);
  if (dot(N, V) < 0.0) N = -N;
  float wrap = max(dot(N, L), 0.0) * 0.5 + 0.5;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 56.0) * 0.32;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.14;
  vec3 col = c * (0.74 + 0.36 * wrap) + spec + fres;
  if (face) {
    float s = fract(vUV.x * 0.9 + vUV.y * 0.5 + uSheen);
    col += smoothstep(0.40, 0.5, s) * (1.0 - smoothstep(0.5, 0.6, s)) * 0.13;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

  const SVS = 'attribute vec2 aPos; varying vec2 vP; void main(){ vP = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }';
  const SFS = `
precision mediump float;
uniform vec2 uC, uR; uniform float uA;
varying vec2 vP;
void main(){
  float d = length((vP - uC) / uR);
  float a = 1.0 - smoothstep(0.0, 1.0, d);
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * uA);
}`;

  /* ── matemática mínima (column-major) ── */
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s;
    } return o;
  };
  const persp = (f, a, n, fa) => { const t = 1 / Math.tan(f / 2), nf = 1 / (n - fa); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0]); };
  const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const scl = (s) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const CAM = 4.2, FOV = 26 * PI / 180;

  function create(canvas, stage) {
    const opts = { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false };
    let gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
    if (!gl) return null;
    const isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

    let prog, sprog, U = {}, SU = {}, vbo, ibo, sbo, nIdx, aniso, maxAniso = 1;
    const texCache = new Map();
    const st = {
      yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, zoom: 1, zoomT: 1, aspect: 0.8, texF: null, texB: null, hasBack: false,
      target: null, ramp: 1, auto: false, drag: false, lastInput: 0, appear: 0, time: 0, sheen: 0,
      light: [-0.55, 0.7, 0.8], lx: 0, ly: 0,
    };
    let running = false, raf = 0, last = 0, cssW = 1, cssH = 1, dprScale = 1, token = 0, onInteract = null, slow = 0, frames = 0;

    function compile(type, src) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function link(vs, fs) {
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    }
    function locs(p, names) { const o = {}; for (const n of names) o[n] = gl.getUniformLocation(p, n); return o; }

    function setup() {
      prog = link(VS, FS);
      sprog = link(SVS, SFS);
      U = locs(prog, ['uMVP', 'uModel', 'uSize', 'uBend', 'uFlutter', 'uTime', 'uZ', 'uTexF', 'uTexB', 'uSide', 'uBackDim', 'uSheen', 'uRound', 'uCam', 'uLight']);
      SU = locs(sprog, ['uC', 'uR', 'uA']);
      const v = new Float32Array((NX + 1) * (NY + 1) * 2); let k = 0;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { v[k++] = i / NX; v[k++] = j / NY; }
      const idx = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, b, c, b, d, c);
      }
      nIdx = idx.length;
      vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      sbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) maxAniso = Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
    }
    setup();

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); });
    canvas.addEventListener('webglcontextrestored', () => {
      texCache.clear(); st.texF = st.texB = null; setup();
      if (lastImages) api.setImages(lastImages);
      if (running) { running = false; api.start(); }
    });

    /* ── texturas ── */
    const isPOT = (n) => (n & (n - 1)) === 0;
    function makeTex(img) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      if (isGL2 || (isPOT(w) && isPOT(h))) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      return { tex: t, w, h };
    }
    function loadTex(url) {
      let e = texCache.get(url);
      if (e) { texCache.delete(url); texCache.set(url, e); return e.p; }
      const img = new Image(); img.decoding = 'async'; img.src = url;
      const p = (img.decode ? img.decode() : new Promise((r, j) => { img.onload = r; img.onerror = j; })).then(() => {
        const t = makeTex(img); e.t = t; return t;
      });
      e = { p, t: null }; texCache.set(url, e);
      p.catch(() => texCache.delete(url));
      if (texCache.size > 14) {
        for (const [k, v] of texCache) {
          if (texCache.size <= 14) break;
          if (v.t && v.t !== st.texF && v.t !== st.texB) { gl.deleteTexture(v.t.tex); texCache.delete(k); }
        }
      }
      return p;
    }
    let lastImages = null;

    /* ── tamaño ── */
    function resize() {
      const r = stage.getBoundingClientRect();
      cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * dprScale;
      const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }
    const ro = new ResizeObserver(() => { resize(); if (!running) draw(0); });
    ro.observe(stage);

    /* ── física ── */
    function step(dt) {
      st.time += dt;
      const now = performance.now();
      if (!st.drag) {
        st.ramp = Math.min(1, st.ramp + dt / 0.9);
        const idle = now - st.lastInput > 2500;
        if (st.auto) {
          st.vyaw += (1.25 - st.vyaw) * Math.min(1, dt * 4);
        } else {
          const base = st.target != null ? st.target : Math.round(st.yaw / PI) * PI;
          const sway = idle && st.target == null ? Math.sin(st.time * 0.9) * 0.2 : 0;
          const w = st.ramp, K = 58, C = 8.6;
          const acc = w * (base + sway - st.yaw) * K - st.vyaw * (C * w + 2.4 * (1 - w));
          st.vyaw += acc * dt;
        }
        st.yaw += st.vyaw * dt;
        if (st.target != null && Math.abs(st.target - st.yaw) < 0.01 && Math.abs(st.vyaw) < 0.05) st.target = null;
        const pt = idle ? 0.06 + Math.sin(st.time * 0.7) * 0.05 : 0.04;
        st.vpitch += ((pt - st.pitch) * 40 - st.vpitch * 9) * dt;
        st.pitch += st.vpitch * dt;
      }
      st.zoom += (st.zoomT - st.zoom) * Math.min(1, dt * 9);
      st.appear = Math.min(1, st.appear + dt / 0.45);
      st.sheen = st.yaw * 0.16 + st.time * 0.03;
      st.light[0] = -0.55 + st.lx * 0.5; st.light[1] = 0.7 - st.ly * 0.4;
    }

    /* ── dibujo ── */
    function draw(dt) {
      if (!st.texF) { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      const W = canvas.width, H = canvas.height, aspect = W / H;
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const A = st.aspect;
      const visH = 2 * CAM * Math.tan(FOV / 2), visW = visH * aspect;
      const ease = 1 - Math.pow(1 - st.appear, 3);
      const fit = 0.86 * Math.min(visH / 1.0, visW / Math.max(A, 0.2)) * st.zoom * (0.86 + 0.14 * ease);
      const model = mul(trans(0, 0.02 * visH, 0), mul(rotX(st.pitch), mul(rotY(st.yaw), scl(fit))));
      const proj = persp(FOV, aspect, 0.5, 20);
      const mvp = mul(proj, mul(trans(0, 0, -CAM), model));

      /* sombra */
      const cy = Math.cos(st.yaw);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(sprog);
      const sx = (0.3 + 0.7 * Math.abs(cy)) * fit * A / visW * 0.95, sy = 0.05;
      gl.uniform2f(SU.uC, 0, -fit / visH - 0.03);
      gl.uniform2f(SU.uR, clamp(sx, 0.12, 0.9), sy * (0.8 + 0.4 * ease));
      gl.uniform1f(SU.uA, 0.3 * ease);
      gl.bindBuffer(gl.ARRAY_BUFFER, sbo);
      const sa = gl.getAttribLocation(sprog, 'aPos');
      gl.enableVertexAttribArray(sa); gl.vertexAttribPointer(sa, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);

      /* prenda: capas apiladas = grosor real siguiendo la silueta */
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const pa = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(pa); gl.vertexAttribPointer(pa, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.texF.tex); gl.uniform1i(U.uTexF, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (st.texB || st.texF).tex); gl.uniform1i(U.uTexB, 1);
      const speed = Math.abs(st.vyaw);
      gl.uniformMatrix4fv(U.uMVP, false, mvp);
      gl.uniformMatrix4fv(U.uModel, false, model);
      gl.uniform2f(U.uSize, A, 1);
      gl.uniform1f(U.uBend, 0.16 + Math.min(speed, 12) * 0.012);
      gl.uniform1f(U.uFlutter, Math.min(speed * 0.0018, 0.022));
      gl.uniform1f(U.uTime, st.time);
      gl.uniform1f(U.uBackDim, st.hasBack ? 1 : 0.9);
      gl.uniform1f(U.uSheen, st.sheen);
      gl.uniform1f(U.uRound, 0.035);
      gl.uniform3f(U.uCam, 0, 0, CAM);
      gl.uniform3fv(U.uLight, st.light);
      for (let k = 0; k < LAYERS; k++) {
        gl.uniform1f(U.uZ, (k / (LAYERS - 1) - 0.5) * THICK);
        gl.uniform1f(U.uSide, k === 0 ? -1 : k === LAYERS - 1 ? 1 : 0);
        gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
      }
    }

    function frame(t) {
      raf = requestAnimationFrame(frame);
      const raw = (t - last) / 1000; last = t;
      const dt = Math.min(0.05, raw || 0.016);
      step(dt); draw(dt);
      /* resolución adaptable: si el promedio baja de ~45 fps, usa menos píxeles */
      slow = slow * 0.93 + Math.min(raw, 0.1) * 1000 * 0.07;
      if (++frames > 90 && frames % 45 === 0 && slow > 22 && dprScale > 0.7) { dprScale = Math.max(0.7, dprScale - 0.25); resize(); slow = 16; }
    }

    /* ── interacción ── */
    const pts = new Map(); let pinch0 = 0, zoom0 = 1, lx = 0, ly = 0, lt = 0, moved = 0, lastTap = 0;
    const touch = (note) => { st.lastInput = performance.now(); if (note && onInteract) { onInteract(); onInteract = null; } };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { st.drag = true; st.auto = false; st.target = null; lx = e.clientX; ly = e.clientY; lt = e.timeStamp; moved = 0; st.vyaw = 0; api.onAuto && api.onAuto(false); }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = st.zoomT; }
      touch(true);
    });
    canvas.addEventListener('pointermove', (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1, ny = (e.clientY / window.innerHeight) * 2 - 1;
      st.lx = nx; st.ly = ny;
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        st.zoomT = clamp(zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch0 || 1), 0.7, 2.4); touch(); return;
      }
      if (!st.drag) return;
      const dx = e.clientX - lx, dy = e.clientY - ly, dtm = Math.max(1, e.timeStamp - lt);
      lx = e.clientX; ly = e.clientY; lt = e.timeStamp; moved += Math.abs(dx) + Math.abs(dy);
      st.yaw += dx * 0.0125;
      st.pitch = clamp(st.pitch + dy * 0.005, -0.45, 0.45);
      st.vyaw = st.vyaw * 0.5 + (dx * 0.0125 / dtm * 1000) * 0.5;
      st.ramp = 0; touch();
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (pts.size === 0 && st.drag) {
        st.drag = false; st.ramp = 0; st.vyaw = clamp(st.vyaw, -14, 14); touch();
        if (moved < 6 && e.type === 'pointerup') { // toque simple: doble toque = zoom
          const now = performance.now();
          if (now - lastTap < 320) { st.zoomT = st.zoomT > 1.2 ? 1 : 1.7; lastTap = 0; } else lastTap = now;
        }
      }
      if (pts.size === 1) { const p = [...pts.values()][0]; lx = p[0]; ly = p[1]; }
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); st.zoomT = clamp(st.zoomT * Math.exp(-e.deltaY * 0.0014), 0.7, 2.4); touch(true); }, { passive: false });
    canvas.addEventListener('pointerleave', () => { st.lx = 0; st.ly = 0; });

    /* ── API pública ── */
    const api = {
      async setImages(o) {
        lastImages = o; const my = ++token;
        const cached = texCache.get(o.front);
        if (!(cached && cached.t) && o.thumb && o.thumb !== o.front && !st.texF) {
          try { const t = await loadTex(o.thumb); if (my === token && !st.texF) { st.texF = t; st.texB = null; st.aspect = t.w / t.h; } } catch { /* sigue con la grande */ }
        }
        try {
          const [f, b] = await Promise.all([loadTex(o.front), o.back ? loadTex(o.back).catch(() => null) : null]);
          if (my !== token) return;
          const first = !st.texF;
          st.texF = f; st.texB = b; st.hasBack = !!b; st.aspect = f.w / f.h;
          if (first || o.reset) st.appear = 0;
          if (!running) draw(0);
        } catch (err) { console.warn('Imagen no disponible', err); }
      },
      start() { if (running) return; running = true; last = performance.now(); resize(); raf = requestAnimationFrame(frame); },
      stop() { running = false; cancelAnimationFrame(raf); },
      flip() { st.auto = false; st.ramp = 1; const k = Math.round(st.yaw / PI); st.target = (st.target != null ? Math.round(st.target / PI) : k) + 1; st.target *= PI; touch(); api.onAuto && api.onAuto(false); },
      spin() { st.auto = !st.auto; st.target = null; st.ramp = 1; touch(); return st.auto; },
      pop() { st.auto = false; st.ramp = 1; const k = Math.round(st.yaw / PI); st.target = (k + 2) * PI; st.appear = 0.35; touch(); },
      resetFront() { st.yaw = 0; st.vyaw = 0; st.pitch = 0; st.zoomT = 1; st.zoom = 1; st.auto = false; st.target = null; st.ramp = 1; st.appear = 0; st.lastInput = performance.now(); },
      onFirstInteract(cb) { onInteract = cb; },
      resize,
      get hasBack() { return st.hasBack; },
      destroy() { api.stop(); ro.disconnect(); },
    };
    return api;
  }

  window.CKViewer = { create };
})();
