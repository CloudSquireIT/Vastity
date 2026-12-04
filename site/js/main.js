/* Vastity · sito. GSAP + ScrollTrigger per apertura, viaggio e rivelazioni; canvas per le stelle a curvatura. */
(function () {
  'use strict';
  var root = document.documentElement;
  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduce = mqReduce.matches;
  var hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  // --- lingua ------------------------------------------------------------------------
  var L = ['it', 'en', 'fr'];
  var q = new URLSearchParams(location.search).get('lang');
  var saved = null; try { saved = localStorage.getItem('vastity.site.lang'); } catch (e) {}
  var n = (navigator.language || 'it').slice(0, 2).toLowerCase();
  var lang = L.indexOf(q) >= 0 ? q : L.indexOf(saved) >= 0 ? saved : L.indexOf(n) >= 0 ? n : 'en';
  var titles = { it: "Vastity · Il cielo di stanotte e tutto quello che c'è oltre", en: "Vastity · Tonight's sky and everything beyond it", fr: "Vastity · Le ciel de ce soir et tout ce qu'il y a au-delà" };
  var pauseLbl = { it: ['Pausa', 'Riproduci'], en: ['Pause', 'Play'], fr: ['Pause', 'Lecture'] };
  var counts = [].slice.call(document.querySelectorAll('.count'));
  function fmt(v) { return new Intl.NumberFormat(lang === 'it' ? 'it-IT' : lang === 'fr' ? 'fr-FR' : 'en-GB').format(v); }
  function paint(c) { c.textContent = fmt(c._shown == null ? +c.dataset.to : c._shown); }

  var video = document.getElementById('flight');
  var film = document.querySelector('.film');
  var filmBtn = document.getElementById('filmBtn');
  function syncFilm() { var p = video.paused; film.classList.toggle('paused', p); filmBtn.setAttribute('aria-label', pauseLbl[lang][p ? 1 : 0]); }

  function setLang(x, remember) {
    lang = x; root.lang = x; document.title = titles[x];
    document.querySelectorAll('.langs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.set === x)); });
    document.getElementById('privacy').href = 'privacy.html?lang=' + x;
    counts.forEach(paint);
    syncFilm();
    if (remember) try { localStorage.setItem('vastity.site.lang', x); } catch (e) {}
    if (hasGsap) ScrollTrigger.refresh();
  }
  document.querySelectorAll('.langs button').forEach(function (b) { b.addEventListener('click', function () { setLang(b.dataset.set, true); }); });

  // --- il volo ------------------------------------------------------------------------
  filmBtn.addEventListener('click', function () { if (video.paused) video.play(); else video.pause(); });
  video.addEventListener('play', syncFilm); video.addEventListener('pause', syncFilm);
  if (reduce) { video.removeAttribute('autoplay'); video.pause(); }
  setLang(lang, false);

  // --- barra: vetro dopo l'apertura ---------------------------------------------------------
  var bar = document.querySelector('.bar');
  var hero = document.querySelector('.hero');
  function onScrollBar() { bar.classList.toggle('solid', window.scrollY > hero.offsetHeight - 120); }
  function barHeight() { root.style.setProperty('--bar-h', bar.offsetHeight + 'px'); }
  addEventListener('scroll', onScrollBar, { passive: true }); onScrollBar();
  addEventListener('resize', barHeight); barHeight();

  // --- il viaggio: immagine attiva, righello, contatori ----------------------------------------
  var steps = [].slice.call(document.querySelectorAll('.step'));
  var frames = [].slice.call(document.querySelectorAll('.frame'));
  var ticks = [].slice.call(document.querySelectorAll('.ruler .tick'));
  var ruler = document.querySelector('.ruler');
  var track = document.querySelector('.ruler .track');
  var dot = document.querySelector('.ruler .dot');
  var pos = ticks.map(function (t) { return parseFloat(t.style.getPropertyValue('--t')) / 100; });
  var colors = steps.map(function (s) { return s.style.getPropertyValue('--c').trim(); });
  var active = -1;

  function countUp(el) {
    if (el._done) return; el._done = true;
    var to = +el.dataset.to;
    if (reduce || !hasGsap) { el._shown = to; paint(el); return; }
    var o = { v: 0 };
    gsap.to(o, { v: to, duration: 1.4, ease: 'power3.out', onUpdate: function () { el._shown = Math.round(o.v); paint(el); } });
  }

  function setActive(i) {
    if (i === active) return;
    var prev = active; active = i;
    ruler.style.setProperty('--c', colors[i]);
    ticks.forEach(function (t, k) { t.classList.toggle('lit', k <= i); });
    var c = steps[i].querySelector('.count'); if (c) countUp(c);
    if (!frames.length) return;
    frames.forEach(function (f, k) { if (k !== i && k !== prev) { f.classList.remove('on'); if (hasGsap) gsap.set(f, { opacity: 0 }); } });
    var f = frames[i];
    if (!hasGsap || reduce) {
      frames.forEach(function (g, k) { g.classList.toggle('on', k === i); g.style.opacity = k === i ? 1 : 0; });
      return;
    }
    // la nuova tappa «arriva» come la navicella che frena davanti al bersaglio
    if (prev >= 0) gsap.to(frames[prev], { opacity: 0, duration: .5, ease: 'power2.out', onComplete: function () { frames[prev].classList.remove('on'); } });
    f.classList.add('on');
    gsap.fromTo(f, { opacity: 0, scale: 1.16, filter: 'blur(8px) brightness(.45)' },
      { opacity: 1, scale: 1, filter: 'blur(0px) brightness(1)', duration: 1.1, ease: 'expo.out', overwrite: true });
  }

  function placeDot(p) {
    // p in [0,1] lungo tutte le tappe: il punto resta sulla tappa e scivola alla successiva verso la fine di ciascuna
    var n = steps.length, seg = Math.min(n - 1, p * n), i = Math.floor(seg), local = seg - i;
    var k = Math.max(0, Math.min(1, (local - 0.55) / 0.45)); k = k * k * (3 - 2 * k);
    var x = i >= n - 1 ? pos[n - 1] : pos[i] + (pos[i + 1] - pos[i]) * k;
    var w = track.clientWidth;
    dot.style.setProperty('--px', (x * w).toFixed(1) + 'px');
    track.style.setProperty('--k', x.toFixed(4));
    setActive(Math.min(n - 1, Math.floor(p * n + 0.0001)));
  }

  // --- stelle a curvatura: più scorri veloce, più si allungano ------------------------------------
  var cv = document.getElementById('warp'), cx = cv.getContext('2d');
  var stars = [], W = 0, H = 0, vel = 0, lastY = scrollY, raf = 0;
  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var count = Math.round(Math.min(420, W * H / 3800));
    stars = [];
    for (var i = 0; i < count; i++) stars.push({ a: Math.random() * Math.PI * 2, d: Math.pow(Math.random(), .6), r: Math.random() * 1.1 + .25, b: Math.random() * .6 + .25, warm: Math.random() < .12 });
    draw();
  }
  function draw() {
    cx.clearRect(0, 0, W, H);
    var mx = W / 2, my = H * .45, R = Math.hypot(W, H) * .55, s = Math.min(1, Math.abs(vel) / 60);
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i], ca = Math.cos(st.a), sa = Math.sin(st.a);
      var x = mx + ca * st.d * R, y = my + sa * st.d * R;
      var len = s * st.d * (40 + 140 * st.d) * Math.sign(vel || 1);
      cx.globalAlpha = st.b * (0.55 + 0.45 * s);
      cx.strokeStyle = cx.fillStyle = st.warm ? '#ffe3b8' : '#dfe8ff';
      if (Math.abs(len) < 1) { cx.beginPath(); cx.arc(x, y, st.r, 0, 6.283); cx.fill(); }
      else { cx.lineWidth = st.r; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x - ca * len, y - sa * len); cx.stroke(); }
    }
    cx.globalAlpha = 1;
  }
  function tick() {
    var y = scrollY, dy = y - lastY; lastY = y;
    vel = vel * 0.86 + dy * 0.6; draw();
    if (Math.abs(vel) > 0.3) raf = requestAnimationFrame(tick); else { vel = 0; draw(); raf = 0; }
  }
  addEventListener('resize', resize);
  if (!reduce) addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
  resize();

  // --- senza GSAP: tutto visibile, viaggio guidato dallo scroll ------------------------------------
  if (!hasGsap) {
    root.classList.remove('js');
    counts.forEach(function (c) { c._done = true; });
    var list = document.querySelector('.steps');
    var fallback = function () { var r = list.getBoundingClientRect(); placeDot(Math.max(0, Math.min(.9999, (innerHeight * .5 - r.top) / r.height))); };
    addEventListener('scroll', fallback, { passive: true }); fallback();
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  counts.forEach(function (c) { c._shown = 0; paint(c); });

  // il viaggio si guida con lo scroll, anche con meno movimento (è navigazione, non decorazione)
  ScrollTrigger.create({
    trigger: '.steps', start: 'top center', end: 'bottom center',
    onUpdate: function (self) { placeDot(Math.min(.9999, self.progress)); },
    onRefresh: function (self) { placeDot(Math.min(.9999, self.progress)); }
  });
  placeDot(0);

  var mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', function () {
    // apertura in quattro tempi: marchio, titolo, testo e azioni, il volo
    var tl = gsap.timeline({ delay: .1, defaults: { ease: 'expo.out' } });
    tl.to('.bar .mark .ln', { strokeDashoffset: 0, duration: 1.3, ease: 'power3.inOut', stagger: .08 })
      .fromTo('.bar .mark .sp', { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: .5, stagger: .06, ease: 'back.out(2)' }, .5)
      .fromTo('h1 .ln > span', { y: 0, yPercent: 108 }, { y: 0, yPercent: 0, duration: 1.1, stagger: .11 }, .25)
      .to('.hero [data-rise]', { opacity: 1, duration: .9, stagger: .12, ease: 'power2.out' }, .85)
      .to('.hero video', { opacity: 1, duration: 2.2, ease: 'power1.out' }, .4);

    // il video si allontana appena mentre lasci l'apertura
    gsap.to('.hero video', { scale: 1.08, yPercent: 6, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-text', { yPercent: -18, opacity: .2, ease: 'none', scrollTrigger: { trigger: '.hero', start: '40% top', end: 'bottom top', scrub: true } });

    gsap.utils.toArray('[data-reveal]').forEach(function (el) {
      gsap.from(el, { opacity: 0, y: 28, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 86%', once: true } });
    });
    gsap.utils.toArray('[data-reveal-group]').forEach(function (g) {
      gsap.from(g.children, { opacity: 0, y: 24, duration: .8, stagger: .12, ease: 'power3.out', scrollTrigger: { trigger: g, start: 'top 84%', once: true } });
    });
    gsap.utils.toArray('.step .body, .step .dist').forEach(function (el) {
      gsap.from(el, { opacity: 0, y: 22, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 78%', once: true } });
    });

    // il marchio finale ondeggia piano, le scintille brillano
    gsap.to('.end .mark .tilt', { rotation: 3, duration: 7, ease: 'sine.inOut', yoyo: true, repeat: -1, transformOrigin: '50% 54%', startAt: { rotation: -3 } });
    gsap.utils.toArray('.end .mark .sp').forEach(function (s, i) {
      gsap.to(s, { opacity: .35, scale: .6, duration: 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * .15 });
    });
  });

  mm.add('(prefers-reduced-motion: reduce)', function () {
    gsap.set(['.hero video', '.hero [data-rise]'], { opacity: 1 });
    gsap.set('h1 .ln > span', { y: 0, yPercent: 0 });
    gsap.set('.bar .mark .ln', { strokeDashoffset: 0 });
  });

  // contatori fuori dal viaggio
  gsap.utils.toArray('.stats .count, .step .count').forEach(function (c) {
    ScrollTrigger.create({ trigger: c, start: 'top 88%', once: true, onEnter: function () { countUp(c); } });
  });

  document.fonts && document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
