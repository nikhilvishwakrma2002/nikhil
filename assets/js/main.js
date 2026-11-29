(function(){
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canObserve = "IntersectionObserver" in window;

  /* Constellation background: depth-layered particles that drift along gentle currents and wrap at the edges */
  var networkCanvas = document.getElementById("ambient-network");
  var networkCtx = networkCanvas && networkCanvas.getContext ? networkCanvas.getContext("2d", { alpha:true }) : null;
  var networkWidth = 0;
  var networkHeight = 0;
  var networkDpr = 1;
  var networkPoints = [];
  var networkPaths = [];
  var networkFrame = null;
  var networkLastFrame = 0;
  var networkResizeTimer = null;
  var networkScrollTimer = null;
  var LINK_BUCKETS = 5;
  var LINK_ALPHA = .26;
  var EDGE = 20;

  /* Soft glow sprite is drawn once and stamped many times, which is far cheaper than building gradients every frame */
  function makeGlow(size, stops){
    var glow = document.createElement("canvas");
    glow.width = glow.height = size;
    var g = glow.getContext("2d");
    var half = size / 2;
    var grad = g.createRadialGradient(half, half, 0, half, half, half);
    for (var s = 0; s < stops.length; s++) grad.addColorStop(stops[s][0], stops[s][1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return glow;
  }
  var networkGlow = makeGlow(24, [[0,"rgba(241,223,180,.55)"],[.4,"rgba(241,223,180,.12)"],[1,"rgba(241,223,180,0)"]]);

  function newNetworkPoint(){
    var angle = Math.random() * Math.PI * 2;
    var depth = .35 + Math.random() * .65; /* .35 = far and dim and slow, 1 = near and bright and a little quicker */
    var speed = (6 + Math.random() * 8) * (.45 + depth * .7);
    var vx = Math.cos(angle) * speed;
    var vy = Math.sin(angle) * speed;
    return { x:Math.random() * networkWidth, y:Math.random() * networkHeight, vx:vx, vy:vy, bx:vx, by:vy, z:depth, phase:Math.random() * Math.PI * 2 };
  }
  function resizeNetwork(){
    if (!networkCanvas || !networkCtx) return;
    networkWidth = Math.max(1, window.innerWidth || document.documentElement.clientWidth);
    networkHeight = Math.max(1, window.innerHeight || document.documentElement.clientHeight);
    networkDpr = Math.min(window.devicePixelRatio || 1, 1.25);
    networkCanvas.width = Math.round(networkWidth * networkDpr);
    networkCanvas.height = Math.round(networkHeight * networkDpr);
    networkCtx.setTransform(networkDpr, 0, 0, networkDpr, 0, 0);
    var pointCount = Math.max(16, Math.min(34, Math.round(networkWidth * networkHeight / 44000)));
    while (networkPoints.length < pointCount) networkPoints.push(newNetworkPoint());
    networkPoints.length = pointCount;
    networkPoints.forEach(function(point){
      point.x = Math.min(point.x, networkWidth);
      point.y = Math.min(point.y, networkHeight);
    });
    if (reduce) drawNetwork(0);
  }
  function drawNetwork(timestamp){
    networkFrame = null;
    if (!networkCtx || (!reduce && document.hidden)) return;
    if (!reduce && networkLastFrame && timestamp - networkLastFrame < 33) {
      networkFrame = window.requestAnimationFrame(drawNetwork);
      return;
    }
    var delta = networkLastFrame ? Math.min((timestamp - networkLastFrame) / 1000, .05) : 0;
    networkLastFrame = timestamp;
    networkCtx.clearRect(0, 0, networkWidth, networkHeight);
    var linkDistance = Math.max(116, Math.min(156, Math.min(networkWidth, networkHeight) * .17));
    var relax = Math.min(1, delta * 1.5);
    /* Links breathe very slowly, so the whole field seems to shimmer rather than sit still */
    var breathe = reduce ? 1 : 1 + Math.sin(timestamp * .00045) * .12;

    if (!reduce) {
      networkPoints.forEach(function(point){
        /* Each drift direction turns slowly, so paths curve like a gentle current instead of moving in straight lines */
        var turn = Math.sin(timestamp * .00022 + point.phase) * .12 * delta;
        var cosT = Math.cos(turn);
        var sinT = Math.sin(turn);
        var rotatedX = point.bx * cosT - point.by * sinT;
        point.by = point.bx * sinT + point.by * cosT;
        point.bx = rotatedX;
        point.vx += (point.bx - point.vx) * relax;
        point.vy += (point.by - point.vy) * relax;
        point.x += point.vx * delta;
        point.y += point.vy * delta;
        /* Wrap around the edges so the field keeps an even density instead of bunching at the borders */
        if (point.x < -EDGE) point.x += networkWidth + EDGE * 2;
        else if (point.x > networkWidth + EDGE) point.x -= networkWidth + EDGE * 2;
        if (point.y < -EDGE) point.y += networkHeight + EDGE * 2;
        else if (point.y > networkHeight + EDGE) point.y -= networkHeight + EDGE * 2;
      });
    }

    /* Links are grouped into opacity buckets, so each frame needs only a handful of stroke calls */
    networkCtx.strokeStyle = "#d8c18e";
    networkCtx.lineWidth = .8;
    for (var b = 0; b < LINK_BUCKETS; b++) networkPaths[b] = new Path2D();
    var count = networkPoints.length;
    for (var i = 0; i < count; i++) {
      var a = networkPoints[i];
      for (var j = i + 1; j < count; j++) {
        var c = networkPoints[j];
        var dx = a.x - c.x;
        var dy = a.y - c.y;
        var distSq = dx * dx + dy * dy;
        if (distSq < linkDistance * linkDistance) {
          var distance = Math.sqrt(distSq);
          var strength = (1 - distance / linkDistance) * (.45 + .55 * (a.z + c.z) / 2);
          var bucket = Math.min(LINK_BUCKETS - 1, Math.floor(strength * LINK_BUCKETS));
          networkPaths[bucket].moveTo(a.x, a.y);
          networkPaths[bucket].lineTo(c.x, c.y);
        }
      }
    }
    for (var k = 0; k < LINK_BUCKETS; k++) {
      networkCtx.globalAlpha = (k + .5) / LINK_BUCKETS * LINK_ALPHA * breathe;
      networkCtx.stroke(networkPaths[k]);
    }

    /* Particles: nearer ones get a larger glow and a brighter core, each twinkling on its own rhythm */
    networkPoints.forEach(function(point){
      var pulse = reduce ? 0 : Math.sin(timestamp * .0012 + point.phase);
      var glowSize = 10 + point.z * 10;
      networkCtx.globalAlpha = Math.max(0, (.22 + point.z * .3) * (1 + pulse * .2));
      networkCtx.drawImage(networkGlow, point.x - glowSize / 2, point.y - glowSize / 2, glowSize, glowSize);
      networkCtx.globalAlpha = Math.min(1, .45 + point.z * .4 + pulse * .1);
      networkCtx.fillStyle = "#f1dfb4";
      networkCtx.beginPath();
      networkCtx.arc(point.x, point.y, .75 + point.z * 1 + (pulse + 1) * .15 * point.z, 0, Math.PI * 2);
      networkCtx.fill();
    });
    networkCtx.globalAlpha = 1;
    if (!reduce && !document.hidden) networkFrame = window.requestAnimationFrame(drawNetwork);
  }
  function startNetwork(){
    if (!networkCtx) return;
    if (reduce) { drawNetwork(0); return; }
    if (!document.hidden && networkFrame === null) {
      networkLastFrame = 0;
      networkFrame = window.requestAnimationFrame(drawNetwork);
    }
  }
  resizeNetwork();
  if (!reduce) startNetwork();

  /* Resize the canvas only for real size changes; phone address-bar shifts fire resize events while scrolling */
  window.addEventListener("resize", function(){
    clearTimeout(networkResizeTimer);
    networkResizeTimer = setTimeout(function(){
      var widthChanged = Math.abs((window.innerWidth || 0) - networkWidth) > 0;
      var heightChanged = Math.abs((window.innerHeight || 0) - networkHeight) > 120;
      if (widthChanged || heightChanged) resizeNetwork();
    }, 180);
  }, { passive:true });
  document.addEventListener("visibilitychange", function(){
    if (document.hidden && networkFrame !== null) {
      window.cancelAnimationFrame(networkFrame);
      networkFrame = null;
    } else startNetwork();
  });

  /* Year in footer */
  document.getElementById("year").textContent = String(new Date().getFullYear());

  /* Header state and scroll progress */
  var header = document.querySelector(".site-header");
  var progress = document.querySelector(".progress");
  var ticking = false;
  function onScroll(){
    var y = window.pageYOffset || document.documentElement.scrollTop;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var isScrolled = y > 12;
    if (isScrolled !== header.classList.contains("is-scrolled")) header.classList.toggle("is-scrolled", isScrolled);
    progress.style.transform = "scaleX(" + (max > 0 ? Math.min(y / max, 1) : 0) + ")";
    ticking = false;
  }
  window.addEventListener("scroll", function(){
    if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); }
    if (navLock) { clearTimeout(navLockTimer); navLockTimer = setTimeout(releaseNavLock, 200); }
    /* Pause the background network during active scrolling so scrolling stays smooth, then resume it */
    if (!reduce && networkCtx) {
      if (networkFrame !== null) { window.cancelAnimationFrame(networkFrame); networkFrame = null; }
      clearTimeout(networkScrollTimer);
      networkScrollTimer = setTimeout(function(){ networkLastFrame = 0; startNetwork(); }, 160);
    }
  }, { passive: true });
  onScroll();

  /* Mobile navigation (original menu behaviour) */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("primary-nav");
  var navShell = document.querySelector(".nav-shell");
  function setMenu(open){
    nav.classList.toggle("is-open", open);
    navShell.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  }
  toggle.addEventListener("click", function(){
    setMenu(toggle.getAttribute("aria-expanded") !== "true");
  });
  nav.querySelectorAll("a").forEach(function(link){
    link.addEventListener("click", function(){
      setMenu(false);
      var target = link.getAttribute("href");
      if (target && target.charAt(0) === "#") holdNavLock(target.slice(1));
    });
  });
  document.addEventListener("keydown", function(event){
    if (event.key === "Escape" && nav.classList.contains("is-open")) {
      setMenu(false);
      toggle.focus();
    }
  });
  window.addEventListener("resize", function(){
    if (window.innerWidth > 860) setMenu(false);
    paintPill(currentPillTarget(), true);
  });

  /* Sliding pill: one element, moved with transform and width only (no scaling, so its ends keep their shape). It follows the mouse pointer or keyboard focus on the menu, and otherwise rests on the section in view. Mouse-only hover, so a tap on a phone never leaves it behind */
  var pill = nav.querySelector(".nav-pill");
  var activeLink = null;
  var hoverLink = null;
  var focusLink = null;
  var pillReady = false;
  function currentPillTarget(){ return hoverLink || focusLink || activeLink; }
  function paintPill(link, instant){
    if (!pill) return;
    if (!link || window.innerWidth <= 860) { pill.style.opacity = "0"; return; }
    var jump = instant || !pillReady;
    pillReady = true;
    if (jump) pill.style.transition = "none";
    pill.style.width = link.offsetWidth + "px";
    pill.style.transform = "translate3d(" + link.offsetLeft + "px,0,0)";
    pill.style.opacity = "1";
    if (jump) { void pill.offsetWidth; pill.style.transition = ""; }
  }
  Array.prototype.slice.call(nav.querySelectorAll("a:not(.nav-contact)")).forEach(function(link){
    link.addEventListener("pointerenter", function(event){
      if (event.pointerType !== "mouse") return;
      hoverLink = link;
      paintPill(link);
    });
    link.addEventListener("focus", function(){
      if (!link.matches(":focus-visible")) return;
      focusLink = link;
      paintPill(link);
    });
  });
  nav.addEventListener("pointerleave", function(event){
    if (event.pointerType !== "mouse") return;
    hoverLink = null;
    paintPill(currentPillTarget());
  });
  nav.addEventListener("focusout", function(){
    focusLink = null;
    paintPill(currentPillTarget());
  });
  window.addEventListener("load", function(){ paintPill(currentPillTarget(), true); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ paintPill(currentPillTarget(), true); });

  /* Highlight the nav link for the section in view. After a nav click, the pill stays on the clicked link until the scroll settles, instead of sliding through every section it passes */
  var links = Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]'));
  var navSections = Array.prototype.slice.call(document.querySelectorAll("#about, #experience, #work, #research, #skills, #journey, #contact"));
  var navLock = false;
  var navLockTimer = null;
  function setActiveSection(id, instant){
    links.forEach(function(link){
      var active = link.getAttribute("href") === "#" + id;
      link.classList.toggle("is-active", active);
      if (active) { link.setAttribute("aria-current", "location"); activeLink = link.classList.contains("nav-contact") ? null : link; }
      else link.removeAttribute("aria-current");
    });
    paintPill(currentPillTarget(), instant);
  }
  /* The section that sits in the same reading band the observer uses (45% to 50% of the viewport) */
  function sectionInBand(){
    var band = window.innerHeight * .475;
    var found = null;
    navSections.forEach(function(section){
      var rect = section.getBoundingClientRect();
      if (rect.top <= band && rect.bottom >= band) found = section;
    });
    return found;
  }
  function releaseNavLock(){
    navLock = false;
    var current = sectionInBand();
    if (current) setActiveSection(current.id);
  }
  function holdNavLock(id){
    setActiveSection(id, true);
    navLock = true;
    clearTimeout(navLockTimer);
    navLockTimer = setTimeout(releaseNavLock, 900);
  }
  if (canObserve) {
    var navObserver = new IntersectionObserver(function(entries){
      if (navLock) return;
      entries.forEach(function(entry){
        if (entry.isIntersecting) setActiveSection(entry.target.id);
      });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
    navSections.forEach(function(section){
      navObserver.observe(section);
    });
  }

  /* Staggered reveal on scroll */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll(".reveal, .watch"));
  revealEls.forEach(function(el){
    if (!el.classList.contains("reveal") || el.style.getPropertyValue("--d")) return;
    var siblings = Array.prototype.filter.call(el.parentElement.children, function(child){
      return child.classList.contains("reveal");
    });
    el.style.setProperty("--d", Math.min(siblings.indexOf(el), 5) * 110 + "ms");
  });
  if (reduce || !canObserve) {
    revealEls.forEach(function(el){ el.classList.add("in"); });
  } else {
    var revealObserver = new IntersectionObserver(function(entries, observer){
      entries.forEach(function(entry){
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach(function(el){ revealObserver.observe(el); });
  }

  /* Count-up numbers in the stat cards */
  var counters = Array.prototype.slice.call(document.querySelectorAll("[data-count]"));
  function format(n){ return Math.round(n).toLocaleString("en-US"); }
  function countUp(el){
    var target = parseFloat(el.getAttribute("data-count")) || 0;
    var start = null;
    var duration = 1600;
    function frame(ts){
      if (start === null) start = ts;
      var t = Math.min((ts - start) / duration, 1);
      el.textContent = format(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) window.requestAnimationFrame(frame);
    }
    window.requestAnimationFrame(frame);
  }
  if (!reduce && canObserve) {
    counters.forEach(function(el){ el.textContent = format(0); });
    var countObserver = new IntersectionObserver(function(entries, observer){
      entries.forEach(function(entry){
        if (entry.isIntersecting) {
          countUp(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    counters.forEach(function(el){ countObserver.observe(el); });
  }

  /* Project notes: animate open and close so the cards below glide instead of jumping */
  Array.prototype.slice.call(document.querySelectorAll("details.note")).forEach(function(d){
    var summary = d.querySelector("summary");
    var body = d.querySelector("p");
    var running = null;
    var wantOpen = d.open;
    if (!summary || !body) return;
    var EASE = "cubic-bezier(.2,.7,.2,1)";
    function openNote(){
      if (running) running.cancel();
      d.open = true;
      var h = body.offsetHeight;                    /* natural height while the note is open */
      var pad = getComputedStyle(body);
      running = body.animate([
        { height:"0px", paddingTop:"0px", paddingBottom:"0px", marginTop:"0px", overflow:"hidden" },
        { height:h+"px", paddingTop:pad.paddingTop, paddingBottom:pad.paddingBottom, marginTop:pad.marginTop, overflow:"hidden" }
      ], { duration:380, easing:EASE });
      running.onfinish = function(){ running = null; };
    }
    function closeNote(){
      var h = body.offsetHeight;                    /* current height, even mid-animation */
      var pad = getComputedStyle(body);
      if (running) running.cancel();
      running = body.animate([
        { height:h+"px", paddingTop:pad.paddingTop, paddingBottom:pad.paddingBottom, marginTop:pad.marginTop, overflow:"hidden" },
        { height:"0px", paddingTop:"0px", paddingBottom:"0px", marginTop:"0px", overflow:"hidden" }
      ], { duration:300, easing:EASE });
      running.onfinish = function(){ running = null; d.open = false; };
    }
    summary.addEventListener("click", function(event){
      if (reduce) return;                           /* reduced motion: let the browser toggle instantly */
      event.preventDefault();
      wantOpen = !wantOpen;
      if (wantOpen) openNote(); else closeNote();
    });
  });

})();
