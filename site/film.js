// The site's one script, on every page; each part looks for what it works on and does nothing
// where it isn't. Nothing here is needed to read a page: without it the opening is the headline
// and the picture, the videos have their own controls, the layouts are shown one under another,
// and on a narrow screen the footer lists the pages the bar can't fit.
//
// The opening scene: scrolling through `.film` scrubs it from 0 to 1:
//   0.00  six camera pictures adrift around the headline
//   0.45  they have come together into the grid they have in the window
//   0.53  the window itself has faded in around them
//   0.84  the window has changed to another layout
// Only transform, opacity and filter change, on nine elements. No library, nothing loaded from
// anywhere else.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const mix = (a, b, t) => a + (b - a) * t;

  // The transport at the foot of the window plays the opening scene: scrolling through it is the
  // playhead, in the time of the event shown (13:32:48, 10 minutes 49 seconds long). Past the
  // scene it goes away, so nothing lies over the device pictures below: Apple's product bezels
  // may not be covered by anything.
  const played = document.getElementById("played");
  const clock = document.getElementById("clock");
  const scrub = document.querySelector(".scrub");
  const scene = document.getElementById("film");
  const start = 13 * 3600 + 32 * 60 + 48, length = 649;
  const two = (n) => String(n).padStart(2, "0");
  function transport() {
    if (!scene || !scrub) return;
    const room = scene.offsetHeight - innerHeight;
    const at = room > 0 ? clamp((scrollY - scene.offsetTop) / room) : 0;
    played.style.transform = `scaleX(${at})`;
    const t = Math.round(start + at * length);
    clock.textContent = `${two(Math.floor(t / 3600))}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
    scrub.classList.toggle("gone", scrollY > scene.offsetTop + room + innerHeight * 0.1);
  }

  // The pages' names, behind a button where the bar is too narrow for them (see the stylesheet).
  function menu() {
    const bar = document.querySelector(".nav");
    const button = bar && bar.querySelector(".nav-toggle");
    if (!button) return;
    button.hidden = false;
    const open = (on) => {
      bar.classList.toggle("open", on);
      button.setAttribute("aria-expanded", String(on));
      document.documentElement.classList.toggle("menu-open", on);
    };
    button.addEventListener("click", () => open(!bar.classList.contains("open")));
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && bar.classList.contains("open")) { open(false); button.focus(); }
    });
    bar.querySelectorAll(".nav-links a").forEach((a) => a.addEventListener("click", () => open(false)));
    // Wide enough for the names in the bar again: the panel is gone, so nothing may stay locked.
    matchMedia("(min-width: 920px)").addEventListener("change", (e) => { if (e.matches) open(false); });
  }

  // Things rise a few points into place as they first come into view.
  function reveal() {
    if (still || !("IntersectionObserver" in window)) return;
    const items = document.querySelectorAll(".reveal");
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    document.documentElement.classList.add("reveal-on");
    items.forEach((el) => seen.observe(el));
  }

  // Videos play, muted, while they are in view, and each has a button beside it to pause. With
  // motion turned down they wait for the button.
  function videos() {
    for (const button of document.querySelectorAll(".play-toggle")) {
      const video = document.getElementById(button.dataset.video);
      if (!video) continue;
      video.removeAttribute("controls");
      button.hidden = false;
      let chosen = still ? "paused" : "playing";   // what the reader asked for last
      const show = () => {
        const paused = video.paused;
        button.dataset.state = paused ? "paused" : "playing";
        button.textContent = paused ? "Play" : "Pause";
        button.setAttribute("aria-label", `${paused ? "Play" : "Pause"} the video`);
      };
      video.addEventListener("play", show);
      video.addEventListener("pause", show);
      button.addEventListener("click", () => {
        if (video.paused) { chosen = "playing"; video.play().catch(() => {}); }
        else { chosen = "paused"; video.pause(); }
      });
      let inView = false;
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(([e]) => {
          inView = e.isIntersecting;
          if (e.isIntersecting && chosen === "playing") video.play().catch(show);
          else if (!e.isIntersecting && !video.paused) video.pause();
        }, { threshold: 0.35 }).observe(video);
      }
      // A video recorded in light and dark follows the reader's appearance: the poster here, the
      // file through its sources' media, which a browser weighs only when the video loads.
      if (video.dataset.posterDark) {
        const light = video.getAttribute("poster");
        const dark = matchMedia("(prefers-color-scheme: dark)");
        const follow = (reload) => {
          video.poster = dark.matches ? video.dataset.posterDark : light;
          if (!reload) return;
          const was = video.currentTime;
          video.load();
          video.addEventListener("loadedmetadata", () => {
            video.currentTime = was;
            if (inView && chosen === "playing") video.play().catch(show);
          }, { once: true });
        };
        follow(false);
        dark.addEventListener("change", () => follow(true));
      }
      show();
    }
  }

  // The layouts: one at a time, chosen like a segmented control, with arrow keys between them. The
  // pill slides to the choice, and the chosen layout fades in over the one before (see the
  // stylesheet), which is hidden once it is covered.
  function tabs() {
    const box = document.getElementById("layout-tabs");
    if (!box) return;
    const list = [...box.querySelectorAll('[role="tab"]')];
    const panels = list.map((t) => document.getElementById(t.getAttribute("aria-controls")));
    const segments = box.querySelector(".segments");
    const thumb = document.createElement("span");
    thumb.className = "thumb";
    thumb.setAttribute("aria-hidden", "true");
    segments.prepend(thumb);
    let current = null;
    const place = (tab, animate) => {
      segments.classList.toggle("snap", !animate);
      thumb.style.width = `${tab.offsetWidth}px`;
      thumb.style.transform = `translateX(${tab.offsetLeft}px)`;
    };
    const choose = (tab, focus, animate = true) => {
      const next = panels[list.indexOf(tab)];
      list.forEach((t, k) => {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        panels[k].hidden = false;
      });
      place(tab, animate);
      if (next !== current) {
        if (current) {
          const old = current;
          old.classList.remove("on", "enter");
          old.classList.add("leaving");
          clearTimeout(old.leaving);
          old.leaving = setTimeout(() => old.classList.remove("leaving"), 700);
        }
        clearTimeout(next.leaving);
        next.classList.remove("leaving", "enter");
        next.classList.add("on");
        if (animate) { void next.offsetWidth; next.classList.add("enter"); }
        current = next;
      }
      if (focus) tab.focus();
    };
    list.forEach((tab, i) => {
      tab.addEventListener("click", () => choose(tab, false));
      tab.addEventListener("keydown", (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (step) { e.preventDefault(); choose(list[(i + step + list.length) % list.length], true); }
        if (e.key === "Home") { e.preventDefault(); choose(list[0], true); }
        if (e.key === "End") { e.preventDefault(); choose(list[list.length - 1], true); }
      });
    });
    // Panels that are not chosen are hidden by visibility, which also keeps them from assistive
    // technology; a resize or the fonts arriving can move the buttons, so the pill follows.
    const stack = document.createElement("div");
    stack.className = "layout-stack";
    panels[0].before(stack);
    panels.forEach((p) => stack.appendChild(p));
    box.classList.add("tabs-live");
    choose(list[0], false, false);
    const follow = () => place(list.find((t) => t.getAttribute("aria-selected") === "true"), false);
    if ("ResizeObserver" in window) new ResizeObserver(follow).observe(segments);
    document.fonts?.ready.then(follow);
  }

  function film() {
    const film = document.getElementById("film");
    const stage = document.getElementById("stage");
    if (!film || !stage || still) return;

    // Where each camera's card is in the screenshot (fractions of it), measured on the 3024 by
    // 1764 window, and where it drifts before the scene begins: across (of the viewport's width),
    // down (of its height), size, turn in degrees, and how far away it is (blur, and how slowly
    // it bobs).
    const X = [0.005, 0.3366, 0.668], Y = [0.0805, 0.4864], W = 0.3274, H = 0.3673;
    const adrift = [
      [-0.2, -0.27, 0.72, -7, 3], [0.03, -0.4, 0.5, 3, 6], [0.22, -0.25, 0.86, 6, 1],
      [-0.24, 0.27, 1.2, 5, 0], [-0.04, 0.4, 0.56, -3, 5], [0.23, 0.3, 1.1, -6, 2],
    ];
    const shotA = document.getElementById("shot-a");
    const shotB = document.getElementById("shot-b");
    const tiles = adrift.map((drift, i) => {
      const [x, y] = [X[i % 3], Y[Math.floor(i / 3)]];
      const tile = document.createElement("div");
      tile.className = "tile";
      tile.setAttribute("aria-hidden", "true");
      Object.assign(tile.style, {
        left: `${x * 100}%`, top: `${y * 100}%`, width: `${W * 100}%`, height: `${H * 100}%`,
        backgroundSize: `${100 / W}% ${100 / H}%`,
        backgroundPosition: `${(x / (1 - W)) * 100}% ${(y / (1 - H)) * 100}%`,
      });
      stage.appendChild(tile);
      return { tile, drift };
    });
    // The pictures are cut from the same file the window shows (light or dark, 1x or 2x), so
    // nothing is fetched twice.
    const paint = () => {
      const src = shotA.currentSrc || shotA.src;
      tiles.forEach(({ tile }) => { tile.style.backgroundImage = `url("${src}")`; });
    };
    paint();
    shotA.addEventListener("load", paint);
    // If the second layout's picture fails to arrive, the scene stays on the first rather than
    // fading in a broken image over it.
    shotB.addEventListener("error", () => { shotB.hidden = true; });
    shotB.addEventListener("load", () => { shotB.hidden = false; });

    const lines = [...document.querySelectorAll(".line")];
    // When each line is on: from, to (the last one stays).
    const on = [[-1, 0.09], [0.2, 0.47], [0.53, 0.72], [0.8, 2]];
    document.documentElement.classList.add("live");

    function draw(now) {
      const box = film.getBoundingClientRect();
      // Off screen, nothing is drawn but the transport.
      if (box.bottom > 0 && box.top < innerHeight) {
        const room = film.offsetHeight - innerHeight;
        const p = room > 0 ? clamp(-box.top / room) : 1;
        const together = ease(clamp((p - 0.06) / 0.39));
        const apart = 1 - together;
        const phone = innerWidth < 700;

        tiles.forEach(({ tile, drift: [dx, dy, size, turn, far] }, i) => {
          const bob = Math.sin(now / (1400 + far * 260) + i * 1.7) * 10 * apart;
          const x = dx * innerWidth * (phone ? 1.5 : 1) * apart;
          const y = dy * innerHeight * apart + bob;
          tile.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${mix(size, 1, together)}) rotate(${turn * apart}deg)`;
          tile.style.filter = apart > 0.01 ? `blur(${far * apart}px)` : "none";
          // Once the window is fully there the pictures are part of it.
          tile.style.opacity = 1 - clamp((p - 0.55) / 0.04);
        });

        shotA.style.opacity = clamp((p - 0.45) / 0.08);
        shotB.style.opacity = clamp((p - 0.76) / 0.08);
        stage.style.transform = `scale(${mix(0.9, 1, ease(clamp((p - 0.4) / 0.3)))})`;

        lines.forEach((line, k) => {
          const [from, to] = on[k];
          const shown = Math.min(clamp((p - from) / 0.05), clamp((to - p) / 0.05));
          line.style.opacity = shown;
          line.style.transform = `translate3d(0, ${(1 - shown) * (p < from ? 14 : -14)}px, 0)`;
        });
      }
      transport();
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
    return true;
  }

  menu();
  reveal();
  videos();
  tabs();
  if (!film() && scrub) {
    addEventListener("scroll", transport, { passive: true });
    addEventListener("resize", transport);
    transport();
  }
})();
