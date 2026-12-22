(function () {
  var root = document.documentElement;
  var base = document.body.getAttribute("data-base") || "";
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- Intro title card (home): mark as seen for this session, allow skipping
  var intro = document.getElementById("intro");
  if (intro && root.classList.contains("intro-on")) {
    try { sessionStorage.setItem("intro", "1"); } catch (e) {}
    var skip = function () { root.classList.remove("intro-on"); root.classList.add("intro-off"); };
    intro.addEventListener("click", skip);
    document.addEventListener("keydown", skip, { once: true });
    setTimeout(skip, 2000);
  }

  // ---- Copy buttons on code blocks
  document.querySelectorAll(".codehilite").forEach(function (block) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "copy";
    btn.addEventListener("click", function () {
      var pre = block.querySelector("pre");
      if (!pre || !navigator.clipboard) return;
      navigator.clipboard.writeText(pre.innerText).then(function () {
        btn.textContent = "copied";
        setTimeout(function () { btn.textContent = "copy"; }, 1500);
      });
    });
    block.appendChild(btn);
  });

  // ---- Graded background video. Every page is a separate document, so the browser would restart the clip on each
  // click. Instead each page remembers where the video was (per tab) and the next page carries on from there, as if
  // it had kept playing, even through blog pages that have no video. Skipped for reduced motion / data saver.
  var vid = document.getElementById("bg-video");
  if (vid) {
    var VKEY = "bgvideo", saver = navigator.connection && navigator.connection.saveData;
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(VKEY)); } catch (e) {}
    if (saved && (typeof saved.t !== "number" || typeof saved.at !== "number")) saved = null;

    var remember = function () {
      if (vid.readyState < 1 || !isFinite(vid.currentTime)) return;
      try { sessionStorage.setItem(VKEY, JSON.stringify({ t: vid.currentTime, at: Date.now() })); } catch (e) {}
    };
    var resume = function () {                                    // jump to where it would be by now
      if (!saved || !(vid.duration > 0)) return;
      var t = (saved.t + Math.max(0, Date.now() - saved.at) / 1000) % vid.duration;
      try { vid.currentTime = t; } catch (e) {}
    };
    var startVideo = function () {
      if (saved && !calm && !saver) {                             // continuing: no poster flash, no fade
        vid.removeAttribute("poster");
        vid.classList.add("instant");
        vid.addEventListener("loadedmetadata", resume, { once: true });
      }
      vid.classList.add("on");                                    // the poster frame fades in either way
      if (calm || saver) return;
      var p = vid.play();
      if (p && p.catch) p.catch(function () {});
    };
    if (saved || document.readyState === "complete") startVideo(); else window.addEventListener("load", startVideo);

    vid.addEventListener("timeupdate", remember);
    window.addEventListener("pagehide", remember);
    document.addEventListener("visibilitychange", function () {
      if (calm || saver) return;
      if (document.hidden) { remember(); vid.pause(); }
      else { var q = vid.play(); if (q && q.catch) q.catch(function () {}); }
    });
  }

  // ---- ASCII art background: pick a random baked picture/gif and draw it as text
  var bg = document.getElementById("ascii-bg");
  if (bg && bg.getContext) {
    var bctx = bg.getContext("2d"), art = null, frame = 0, timer = null, cw = 0.6;
    var bdpr = Math.min(window.devicePixelRatio || 1, 2);
    var bcolor = function () { return getComputedStyle(root).getPropertyValue("--accent").trim() || "#ffd60a"; };

    var paint = function () {
      if (!art) return;
      var vw = window.innerWidth * bdpr, vh = window.innerHeight * bdpr;
      if (bg.width !== vw || bg.height !== vh) { bg.width = vw; bg.height = vh; }
      var W = vw / vh > art.aspect ? vw : vh * art.aspect;    // cover the viewport, centre-crop
      var H = W / art.aspect;
      var size = W / (art.cols * cw), step = H / art.rows;
      bctx.clearRect(0, 0, vw, vh);
      bctx.font = size + "px ui-monospace, Consolas, Menlo, monospace";
      bctx.textBaseline = "top";
      bctx.fillStyle = bcolor();
      var rows = art.frames[frame % art.frames.length].split("\n"), ox = (vw - W) / 2, oy = (vh - H) / 2;
      for (var i = 0; i < rows.length; i++) { if (rows[i]) bctx.fillText(rows[i], ox, oy + i * step); }
    };
    var measure = function () {
      bctx.font = "100px ui-monospace, Consolas, Menlo, monospace";
      cw = bctx.measureText("M").width / 100 || 0.6;
    };
    var play = function () {
      clearTimeout(timer);
      if (!art || art.frames.length < 2 || calm || document.hidden || root.classList.contains("game-open")) return;
      timer = setTimeout(function () { frame++; paint(); play(); }, 1000 / (art.fps || 8));
    };

    fetch(base + "/assets/ascii/index.json").then(function (r) { return r.json(); }).then(function (list) {
      if (!list.length) return;
      var last = null; try { last = sessionStorage.getItem("lastbg"); } catch (e) {}
      var pool = list.filter(function (x) { return x.id !== last; });
      var want = new URLSearchParams(location.search).get("bg");      // ?bg=<id> pins one picture
      var pinned = list.filter(function (x) { return x.id === want; })[0];
      var pick = pinned || (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))];
      try { sessionStorage.setItem("lastbg", pick.id); } catch (e) {}
      return fetch(base + "/assets/ascii/" + pick.file).then(function (r) { return r.json(); });
    }).then(function (data) {
      if (!data) return;
      art = data; measure(); paint(); bg.classList.add("on"); play();
    }).catch(function () {});

    window.addEventListener("resize", paint);
    document.addEventListener("visibilitychange", play);
  }

  // ---- Blogs: full-text search + tag filter (state lives in the URL: ?q=...&tag=a,b)
  var input = document.getElementById("post-filter");
  if (input) {
    var rows = Array.prototype.slice.call(document.querySelectorAll("#post-list .row"));
    var chips = Array.prototype.slice.call(document.querySelectorAll(".tagbar .chip[data-tag]"));
    var clear = document.getElementById("clear-filters");
    var empty = document.getElementById("no-results");
    var count = document.getElementById("result-count");
    var bodies = {};                                              // slug -> lowercased full text
    var active = {};                                              // tag slug -> true

    var params = new URLSearchParams(location.search);
    input.value = params.get("q") || "";
    (params.get("tag") || "").split(",").filter(Boolean).forEach(function (t) { active[t] = true; });

    function apply() {
      var terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      var tags = Object.keys(active);
      var shown = 0;
      rows.forEach(function (row) {
        var rowTags = (row.getAttribute("data-tags") || "").split(" ");
        var hay = (row.getAttribute("data-search") || "") + " " + (bodies[row.getAttribute("data-slug")] || "");
        var okTags = tags.every(function (t) { return rowTags.indexOf(t) !== -1; });
        var okText = terms.every(function (t) { return hay.indexOf(t) !== -1; });
        row.hidden = !(okTags && okText);
        if (!row.hidden) shown++;
      });
      chips.forEach(function (c) { c.setAttribute("aria-pressed", active[c.getAttribute("data-tag")] ? "true" : "false"); });
      if (clear) clear.hidden = !(tags.length || terms.length);
      if (empty) empty.hidden = shown !== 0;
      if (count) count.textContent = (tags.length || terms.length) ? shown + " of " + rows.length + " blogs" : rows.length + " blogs";
      var q = new URLSearchParams();
      if (input.value.trim()) q.set("q", input.value.trim());
      if (tags.length) q.set("tag", tags.join(","));
      try { history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q.toString() : "") + location.hash); } catch (e) {}
    }

    input.addEventListener("input", apply);
    chips.forEach(function (c) {
      c.addEventListener("click", function () {
        var t = c.getAttribute("data-tag");
        if (active[t]) delete active[t]; else active[t] = true;
        apply();
      });
    });
    if (clear) clear.addEventListener("click", function () { input.value = ""; active = {}; apply(); input.focus(); });
    apply();

    // Full-text index loads in the background; title/tag search works immediately.
    fetch(base + "/search.json").then(function (r) { return r.json(); }).then(function (idx) {
      Object.keys(idx).forEach(function (slug) { bodies[slug] = idx[slug].toLowerCase(); });
      apply();
    }).catch(function () {});

    if (location.hash === "#search") input.focus();
  }

  // ---- Blog posts: reading progress bar, contents box (collapsible, rail on wide screens, highlights where you are), fade-in
  var prose = document.querySelector(".post .prose");
  if (prose) {
    var bar = document.getElementById("progress");
    var toc = document.querySelector(".toc-wrap");

    // Pro Labs review: each lab card sits right under its heading; lift the lab icon out of the card and put it beside the heading
    Array.prototype.forEach.call(prose.querySelectorAll(".lab-map .lab-icon"), function (icon) {
      var card = icon.closest(".lab-map"), h = card && card.previousElementSibling;
      if (!h || !/^H[23]$/.test(h.tagName)) return;
      h.insertBefore(icon, h.firstChild);
      h.classList.add("has-icon");
      card.classList.add("no-icon");
    });
    // the lab maps are collapsed on screen; open them for printing so the PDF keeps them
    var maps = prose.querySelectorAll("details.lab-map"), mapState = [];
    window.addEventListener("beforeprint", function () { mapState = Array.prototype.map.call(maps, function (d) { var o = d.open; d.open = true; return o; }); });
    window.addEventListener("afterprint", function () { Array.prototype.forEach.call(maps, function (d, i) { d.open = mapState[i]; }); });
    var heads = [], tocLinks = [];
    if (toc) {
      var wide = window.matchMedia("(min-width: 1500px)");
      var wasOpen = null;
      var sync = function () { toc.open = wide.matches; };       // open as a rail on wide screens, tucked away otherwise
      sync();
      if (wide.addEventListener) wide.addEventListener("change", sync); else wide.addListener(sync);
      window.addEventListener("beforeprint", function () { wasOpen = toc.open; toc.open = true; });
      window.addEventListener("afterprint", function () { if (wasOpen !== null) toc.open = wasOpen; });
      Array.prototype.forEach.call(toc.querySelectorAll("a[href^='#']"), function (a) {
        var h = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1)));
        if (h) { heads.push(h); tocLinks.push(a); }
      });
    }
    var spying = null, queued = false;
    var onScroll = function () {
      queued = false;
      if (bar) {
        var r = prose.getBoundingClientRect(), total = r.height - window.innerHeight * 0.6;
        bar.style.transform = "scaleX(" + (total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1) + ")";
      }
      if (heads.length) {
        var k = -1;
        for (var i = 0; i < heads.length; i++) { if (heads[i].getBoundingClientRect().top <= 140) k = i; else break; }
        if (k !== spying) {
          if (spying !== null && tocLinks[spying]) tocLinks[spying].classList.remove("on");
          if (k >= 0) tocLinks[k].classList.add("on");
          spying = k;
        }
      }
    };
    var queue = function () { if (!queued) { queued = true; requestAnimationFrame(onScroll); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    onScroll();

    if (!calm && "IntersectionObserver" in window) {
      var seen = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); seen.unobserve(en.target); } });
      }, { rootMargin: "0px 0px -8% 0px" });
      root.classList.add("js-reveal");
      Array.prototype.forEach.call(prose.querySelectorAll("h2, .codehilite, .admonition, table, blockquote, video"), function (el) {
        el.classList.add("reveal"); seen.observe(el);
      });
    }
  }

  // ---- Rain: off / drizzle / storm. The header button cycles it (remembered per browser); storm adds lightning.
  // html[data-rain] drives the CSS, and an inline script in <head> sets it before first paint.
  var rainBtn = document.getElementById("rain-btn");
  var flash = document.getElementById("flash"), toast = document.getElementById("toast");
  var MODES = ["off", "drizzle", "storm"], strikeTimer = null;
  function rainMode() { return root.getAttribute("data-rain") || "drizzle"; }
  function strike() {
    if (!flash || calm) return;                                   // no flashes for visitors who ask for reduced motion
    flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go");
  }
  function weather() {                                            // a bolt every few seconds while it storms
    clearTimeout(strikeTimer);
    if (rainMode() !== "storm" || document.hidden || calm) return;
    strikeTimer = setTimeout(function () { strike(); weather(); }, 4000 + Math.random() * 8000);
  }
  function setRain(mode, remember) {
    root.setAttribute("data-rain", mode);
    if (remember) { try { localStorage.setItem("rain", mode); } catch (e) {} }
    if (rainBtn) {
      rainBtn.setAttribute("aria-label", "Rain: " + mode + ". Press to change.");
      rainBtn.title = "Rain: " + mode + " (click to change)";
    }
    weather();
  }
  if (rainBtn) {
    rainBtn.hidden = false;                                       // the button only exists once the script is here to run it
    setRain(rainMode(), false);
    rainBtn.addEventListener("click", function () {
      var next = MODES[(MODES.indexOf(rainMode()) + 1) % MODES.length];
      setRain(next, true);
      if (next === "storm") strike();
    });
  }
  document.addEventListener("visibilitychange", weather);
  // the 404 page is always stormy (unless you switched the rain off)
  if (document.body.classList.contains("sec-404") && rainMode() !== "off") { setRain("storm", false); setTimeout(strike, 600); }

  // ---- Easter egg: up up down down left right left right b a  -> a thunderstorm for a few seconds
  var KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"], kpos = 0, stormy = false;
  function thunder() {
    if (stormy) return;
    stormy = true;
    var before = rainMode(), main = document.getElementById("main"), n = 0;
    setRain("storm", false);
    if (toast) { toast.textContent = "the weather changed ⚡"; toast.hidden = false; }
    strike();
    var volley = setInterval(function () {
      strike();
      if (!calm && main && n % 2 === 0) { main.classList.remove("shake"); void main.offsetWidth; main.classList.add("shake"); }
      if (++n >= 6) clearInterval(volley);
    }, 1900);
    setTimeout(function () { setRain(before, false); if (toast) toast.hidden = true; stormy = false; }, 13000);
  }
  document.addEventListener("keydown", function (e) {
    var t = e.target, tag = t && t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || (t && t.isContentEditable)) return;
    var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    kpos = key === KONAMI[kpos] ? kpos + 1 : (key === KONAMI[0] ? 1 : 0);
    if (kpos === KONAMI.length) { kpos = 0; thunder(); setTimeout(wander, 1800); }
  });

  // ---- Easter egg, part two: the storm has a tiny 3D island in it (static/game.js, loaded only when asked for).
  // Reached with the konami code, the link on the 404 page, or /#wander.
  var wandering = false, gameLoad = null;
  function note(msg) { if (!toast) return; toast.textContent = msg; toast.hidden = false; setTimeout(function () { toast.hidden = true; }, 3800); }
  function wander() {
    if (wandering) return;
    wandering = true; root.classList.add("game-open"); if (toast) toast.hidden = true;
    if (vid && !vid.paused) vid.pause();                          // nothing behind the game should keep animating
    var done = function () { wandering = false; root.classList.remove("game-open"); if (vid && vid.paused && !calm) vid.play().catch(function () {}); document.dispatchEvent(new Event("visibilitychange")); };
    gameLoad = gameLoad || Promise.all([import(base + "/assets/game.js?v=" + (document.body.getAttribute("data-v") || "")), fetch(base + "/posts.json").then(function (r) { return r.json(); }).catch(function () { return []; })]);
    gameLoad.then(function (r) {
      return Promise.resolve(r[0].startGame({ posts: r[1], onClose: done })).then(function (g) {
        if (!g) { done(); note("this browser can't run WebGL, so no island for you"); }
      });
    }).catch(function () { gameLoad = null; done(); note("the storm couldn't be loaded"); });
  }
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-wander]")) wander(); });
  if (location.hash === "#wander") wander();

  // ---- Hover tilt: the older/newer links lean toward the pointer. Fine pointers only.
  if (!calm && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var tilted = null;
    var flatten = function (el) { if (el) { el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); } };
    document.addEventListener("pointermove", function (e) {
      var el = e.target.closest ? e.target.closest(".post-nav a") : null;
      if (tilted && tilted !== el) flatten(tilted);
      tilted = el;
      if (!el) return;
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", ((x - 0.5) * 12).toFixed(2) + "deg");
      el.style.setProperty("--rx", ((0.5 - y) * 10).toFixed(2) + "deg");
    }, { passive: true });
  }

  // ---- Click-to-zoom on images in posts: opens a full-screen viewer, click the image again for 100% size.
  // Esc or a click outside closes it; the left/right arrow keys move between the post's images.
  var zoomables = Array.prototype.filter.call(document.querySelectorAll(".prose img"), function (img) {
    return !img.closest("a") && !img.classList.contains("lab-icon");
  });
  if (zoomables.length) {
    var box = null, boxImg = null, boxCap = null, boxClose = null, cur = -1, lastFocus = null;

    var show = function (i) {
      var img = zoomables[i];
      cur = i;
      boxImg.src = img.currentSrc || img.src;
      boxImg.alt = img.alt || "";
      boxCap.textContent = (img.alt ? img.alt + "  ·  " : "") + (i + 1) + " / " + zoomables.length + "  ·  click the image for full size, esc to close";
      box.classList.remove("full");
      box.scrollTop = 0; box.scrollLeft = 0;
    };
    var openBox = function (i) {
      if (!box) {
        box = document.createElement("div"); box.className = "lightbox"; box.hidden = true;
        box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Image viewer");
        boxImg = document.createElement("img");
        boxCap = document.createElement("p"); boxCap.className = "lb-cap";
        boxClose = document.createElement("button"); boxClose.type = "button"; boxClose.className = "lb-close"; boxClose.textContent = "close ✕";
        box.appendChild(boxImg); box.appendChild(boxCap); box.appendChild(boxClose);
        document.body.appendChild(box);
        boxImg.addEventListener("click", function (e) { e.stopPropagation(); box.classList.toggle("full"); });
        box.addEventListener("click", closeBox);                  // a click on the dark backdrop
        boxClose.addEventListener("click", closeBox);
      }
      lastFocus = zoomables[i];
      show(i);
      box.hidden = false;
      root.classList.add("lb-open");
      boxClose.focus();
    };
    var closeBox = function () {
      if (!box || box.hidden) return;
      box.hidden = true; box.classList.remove("full"); root.classList.remove("lb-open");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };

    zoomables.forEach(function (img, i) {
      img.classList.add("zoomable");
      img.tabIndex = 0;
      img.addEventListener("click", function () { if (img.getBoundingClientRect().width >= 100) openBox(i); });
      img.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openBox(i); } });
    });
    document.addEventListener("keydown", function (e) {
      if (!box || box.hidden) return;
      if (e.key === "Escape") closeBox();
      else if (e.key === "ArrowRight") show((cur + 1) % zoomables.length);
      else if (e.key === "ArrowLeft") show((cur - 1 + zoomables.length) % zoomables.length);
      else return;
      e.preventDefault();
    });
  }

  // ---- Vim-style keys: j/k scroll, g/G top/bottom, "/" jumps to search
  document.addEventListener("keydown", function (e) {
    var t = e.target, tag = t && t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || (t && t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var step = Math.round(window.innerHeight * 0.3);
    if (e.key === "j") window.scrollBy({ top: step });
    else if (e.key === "k") window.scrollBy({ top: -step });
    else if (e.key === "g") window.scrollTo({ top: 0 });
    else if (e.key === "G") window.scrollTo({ top: document.body.scrollHeight });
    else if (e.key === "/") { e.preventDefault(); if (input) input.focus(); else location.href = base + "/blogs/#search"; }
  });
})();
