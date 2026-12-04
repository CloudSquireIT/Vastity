/* Vastity · sito. Le tappe animate come nell'app, con le stesse texture:
 * Terra e Giove su una sfera WebGL (nuvole che scorrono, bande di Giove a velocità diverse),
 * Via Lattea e Andromeda come dischi che ruotano, Sagittarius A* con il video del disco di accrescimento. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  var FS = [
    'precision highp float;',
    'uniform sampler2D uA, uB, uC;',
    'uniform vec2 uRes; uniform float uR, uT, uMode, uTilt, uSpeed, uU0;',
    'uniform vec3 uL;',
    'void main(){',
    '  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uR;',
    '  float r2 = dot(p, p);',
    '  vec3 L = normalize(uL);',
    '  vec4 outc = vec4(0.0);',
    '  if (r2 < 1.0) {',
    '    vec3 n = vec3(p, sqrt(1.0 - r2));',
    '    float ct = cos(uTilt), st = sin(uTilt);',
    '    vec3 m = vec3(ct * n.x + st * n.y, -st * n.x + ct * n.y, n.z);',
    '    float lat = asin(clamp(m.y, -1.0, 1.0));',
    '    float lon = atan(m.x, m.z);',
    '    float u = lon / 6.2831853 + 0.5 + uU0 - uT * uSpeed;',
    '    float v = 0.5 - lat / 3.14159265;',
    '    float NdL = dot(n, L);',
    '    float light = smoothstep(-0.06, 0.22, NdL) * (0.35 + 0.65 * max(NdL, 0.0));',
    '    vec3 col;',
    '    if (uMode < 0.5) {',
    // Terra: oceani, nuvole che scorrono (canale G), luci delle città di notte, crepuscolo
    '      vec3 base = texture2D(uA, vec2(u, v)).rgb;',
    '      float ocean = texture2D(uC, vec2(u, v)).r;',
    '      float clouds = texture2D(uC, vec2(u + uT * 0.0016, v)).g;',
    '      vec3 day = mix(base, base * vec3(0.5, 0.66, 0.95), ocean * 0.8);',
    '      col = mix(day, vec3(0.97), clouds * 0.95) * light;',
    '      vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));',
    '      col += vec3(1.0, 0.9, 0.75) * pow(max(dot(n, H), 0.0), 120.0) * ocean * (1.0 - clouds) * 0.35;',
    '      float nightSide = 1.0 - smoothstep(-0.18, 0.06, NdL);',
    '      float cities = pow(texture2D(uB, vec2(u, v)).r, 1.15);',
    '      vec3 cityCol = mix(vec3(1.0, 0.5, 0.16), vec3(1.0, 0.93, 0.82), smoothstep(0.45, 0.95, cities));',
    '      col += cityCol * cities * nightSide * (1.0 - clouds * 0.75) * 1.7;',
    '      float dusk = smoothstep(0.28, 0.0, NdL) * smoothstep(-0.16, 0.04, NdL);',
    '      col *= mix(vec3(1.0), vec3(1.2, 0.78, 0.55), dusk * 0.65);',
    '      col += vec3(0.25, 0.5, 1.0) * pow(1.0 - n.z, 3.0) * 0.6 * smoothstep(-0.2, 0.3, NdL);',
    '    } else {',
    // Giove: le bande ruotano a velocità leggermente diverse, come i getti veri; oscuramento al bordo
    '      float drift = 0.006 * sin(lat * 6.0 + uT * 0.35) + 0.003 * sin(lat * 13.0 - uT * 0.5);',
    '      vec3 base = texture2D(uA, vec2(u + drift, v)).rgb;',
    '      float limb = mix(1.0, pow(n.z, 0.35), 0.55);',
    '      col = base * light * limb;',
    '    }',
    '    float edge = smoothstep(1.0, 1.0 - 2.5 / uR, sqrt(r2));',
    '    outc = vec4(col * edge, edge);',
    '  }',
    '  if (uMode < 0.5) {',
    // alone dell'atmosfera, solo dalla parte illuminata
    '    float d = sqrt(r2);',
    '    float halo = smoothstep(1.09, 1.0, d) * smoothstep(0.96, 1.0, d);',
    '    float lit = smoothstep(-0.3, 0.5, dot(normalize(vec3(p, 0.15)), L));',
    '    vec3 hc = vec3(0.35, 0.6, 1.0) * halo * lit * 0.85;',
    '    outc.rgb += hc * (1.0 - outc.a);',
    '    outc.a = max(outc.a, halo * lit * 0.85);',
    '  }',
    '  gl_FragColor = outc;',
    '}'
  ].join('\n');

  var PLANETS = {
    earth: { mode: 0, tex: ['tex/earth.webp', 'tex/earth_lights.webp', 'tex/earth_scl.webp'], radius: 0.44, tilt: 0.41, speed: 1 / 120, u0: 0.04, light: [-0.85, 0.2, 0.55] },
    jupiter: { mode: 1, tex: ['tex/jupiter.webp'], radius: 0.45, tilt: 0.05, speed: 1 / 150, u0: -0.06, light: [-0.6, 0.25, 0.85] }
  };

  var loaded = {};
  function loadImg(src) {
    if (!loaded[src]) loaded[src] = new Promise(function (res, rej) { var i = new Image(); i.decoding = 'async'; i.onload = function () { res(i); }; i.onerror = rej; i.src = src; });
    return loaded[src];
  }

  var planets = [];
  var t0 = performance.now();

  function makePlanet(canvas, kind) {
    var cfg = PLANETS[kind];
    var gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return null;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['uA', 'uB', 'uC', 'uRes', 'uR', 'uT', 'uMode', 'uTilt', 'uSpeed', 'uU0', 'uL'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1); gl.uniform1i(U.uC, 2);
    gl.uniform1f(U.uMode, cfg.mode); gl.uniform1f(U.uTilt, cfg.tilt); gl.uniform1f(U.uSpeed, cfg.speed); gl.uniform1f(U.uU0, cfg.u0);
    gl.uniform3fv(U.uL, cfg.light);
    var P = { canvas: canvas, gl: gl, U: U, cfg: cfg, ready: false, visible: false };
    Promise.all(cfg.tex.map(loadImg)).then(function (imgs) {
      imgs.forEach(function (img, i) {
        var tx = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      });
      P.ready = true; draw(P, performance.now()); kick();
    }).catch(function () {});
    return P;
  }

  function size(P) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.round(P.canvas.clientWidth * dpr), h = Math.round(P.canvas.clientHeight * dpr);
    if (w && h && (P.canvas.width !== w || P.canvas.height !== h)) { P.canvas.width = w; P.canvas.height = h; }
  }
  function draw(P, now) {
    if (!P.ready) return;
    size(P);
    var gl = P.gl, w = P.canvas.width, h = P.canvas.height;
    if (!w || !h) return;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(P.U.uRes, w, h);
    gl.uniform1f(P.U.uR, Math.min(w, h) * P.cfg.radius * (w > h * 1.2 ? 1 : 0.92));
    gl.uniform1f(P.U.uT, reduce ? 0 : (now - t0) / 1000);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  var raf = 0;
  function loop(now) {
    raf = 0;
    var any = false;
    planets.forEach(function (P) { if (P.visible && P.ready) { draw(P, now); any = true; } });
    if (any && !reduce) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && !reduce) raf = requestAnimationFrame(loop); }

  // --- costruisce le scene ----------------------------------------------------------------
  function galaxy(src, cls) {
    return '<div class="sky-bg"></div><div class="gal ' + cls + '"><div class="gal-spin"><img src="' + src + '" alt="" width="1024" height="1024" decoding="async"></div></div>';
  }
  var BUILD = {
    earth: function (el) { el.insertAdjacentHTML('beforeend', '<div class="sky-bg"></div><canvas class="planet"></canvas>'); return makePlanet(el.querySelector('canvas'), 'earth'); },
    jupiter: function (el) { el.insertAdjacentHTML('beforeend', '<div class="sky-bg"></div><canvas class="planet"></canvas>'); return makePlanet(el.querySelector('canvas'), 'jupiter'); },
    milkyway: function (el) { el.insertAdjacentHTML('beforeend', galaxy('tex/gal_mw.webp', 'mw')); },
    andromeda: function (el) { el.insertAdjacentHTML('beforeend', galaxy('tex/gal_m31g.webp', 'm31')); },
    sgra: function (el) {
      el.insertAdjacentHTML('beforeend', '<div class="sky-bg"></div><video class="bh" muted loop playsinline preload="none" poster="video/blackhole.jpg"><source src="video/blackhole.mp4" type="video/mp4"></video>');
    }
  };

  function update(el) {
    var on = !!el._in && (!el.classList.contains('frame') || el.classList.contains('on'));
    if (el._planet) { el._planet.visible = on; if (on) kick(); }
    var v = el.querySelector('video.bh');
    if (v) { if (on && !reduce) { var pp = v.play(); if (pp && pp.catch) pp.catch(function () {}); } else v.pause(); }
    el.classList.toggle('playing', on && !reduce);
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.target._in = e.isIntersecting; update(e.target); });
  }, { rootMargin: '120px 0px' }) : null;
  // nel pannello fisso è animata solo la tappa attiva
  var mo = 'MutationObserver' in window ? new MutationObserver(function (ms) { ms.forEach(function (m) { update(m.target); }); }) : null;

  document.querySelectorAll('[data-scene]').forEach(function (el) {
    var kind = el.getAttribute('data-scene');
    if (!BUILD[kind]) return;
    var P = BUILD[kind](el);
    if (P) { el._planet = P; planets.push(P); }
    if (mo && el.classList.contains('frame')) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    if (io) io.observe(el); else { el._in = true; update(el); }
  });
  addEventListener('resize', function () { planets.forEach(function (P) { if (P.ready) draw(P, performance.now()); }); });
  kick();
})();
