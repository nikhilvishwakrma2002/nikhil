(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Constellation background (teal particles).
     - Particles keep their places when the window changes size. On phones the address bar
       shows and hides while scrolling, which fires resize events; re-scattering every
       particle at that moment is what caused the visible jump.
     - Movement uses real elapsed time, so it runs at the same speed on 60 Hz and 120 Hz screens.
     - Lines are grouped by brightness, so each frame makes a few stroke calls instead of one per line. */
  var c = document.getElementById("net");
  if (c) {
    var x = c.getContext("2d"), W = 0, H = 0, P = [], last = 0;
    var DOT = "241,255,250", LINE = "125,211,192", BUCKETS = 8, MAX_ALPHA = .26;
    var segs = [];
    for (var b = 0; b < BUCKETS; b++) segs.push([]);

    var resize = function () {
      var w = window.innerWidth, h = window.innerHeight;
      if (W && H) {
        var sx = w / W, sy = h / H;
        P.forEach(function (p) { p.x *= sx; p.y *= sy; });
      } else {
        var n = Math.max(16, Math.min(34, Math.round(w * h / 44000)));
        for (var i = 0; i < n; i++) P.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * 12, vy: (Math.random() - .5) * 12, z: .35 + Math.random() * .65 });
      }
      W = c.width = w;
      H = c.height = h;
    };

    var draw = function () {
      var L = Math.max(116, Math.min(156, Math.min(W, H) * .17)), L2 = L * L;
      x.clearRect(0, 0, W, H);
      for (var i = 0; i < P.length; i++) {
        var a = P[i];
        for (var j = i + 1; j < P.length; j++) {
          var q = P[j], dx = a.x - q.x, dy = a.y - q.y, d2 = dx * dx + dy * dy;
          if (d2 < L2) {
            var t = 1 - Math.sqrt(d2) / L;
            segs[Math.min(BUCKETS - 1, Math.floor(t * BUCKETS))].push(a.x, a.y, q.x, q.y);
          }
        }
      }
      for (var k = 0; k < BUCKETS; k++) {
        var s = segs[k];
        if (!s.length) continue;
        x.strokeStyle = "rgba(" + LINE + "," + (MAX_ALPHA * (k + .5) / BUCKETS).toFixed(3) + ")";
        x.beginPath();
        for (var m = 0; m < s.length; m += 4) { x.moveTo(s[m], s[m + 1]); x.lineTo(s[m + 2], s[m + 3]); }
        x.stroke();
        s.length = 0;
      }
      P.forEach(function (p) {
        x.fillStyle = "rgba(" + DOT + "," + (.45 + p.z * .4).toFixed(3) + ")";
        x.beginPath(); x.arc(p.x, p.y, .75 + p.z, 0, Math.PI * 2); x.fill();
      });
    };

    var frame = function (now) {
      var dt = last ? Math.min((now - last) / 1000, .05) : 0;   // seconds; capped so a backgrounded tab does not jump
      last = now;
      P.forEach(function (p) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
        if (p.y < -20) p.y = H + 20; else if (p.y > H + 20) p.y = -20;
      });
      draw();
      requestAnimationFrame(frame);
    };

    resize();
    if (reduce) draw(); else requestAnimationFrame(frame);
    window.addEventListener("resize", function () { resize(); if (reduce) draw(); });
  }

  /* Scroll reveal */
  var els = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: .12 });
    els.forEach(function (el) { io.observe(el); });
  } else {
    els.forEach(function (el) { el.classList.add("in"); });
  }

  /* Mobile menu */
  var toggle = document.querySelector(".nav-toggle"), nav = document.getElementById("primary-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); });
    });
  }

  /* Current year in footer */
  document.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
