// SPA router + lifecycle & View Transition manager for the Single HTML Shell.
// Uses clean History API paths (/ and /<slug>/) over http/https for WeChat and
// social-network sharing previews, with hash fallback (#/<slug>) on file://.
//-----------------------------------------------------
import { findPage } from "./pages.js";
import { createDeskFrame } from "./desk-frame.js";

const USE_PATH = location.protocol === "http:" || location.protocol === "https:";

export function parseHash(hash = location.hash) {
  const raw = String(hash || "").replace(/^#/, "").trim();
  if (!raw || raw === "/" || raw === "scroll") {
    return { kind: "home", slug: "", page: null };
  }
  const page = findPage(raw);
  if (page) return { kind: "topic", slug: page.path, page };
  return { kind: "home", slug: "", page: null };
}

export function parseLocation() {
  const params = new URLSearchParams(location.search);
  const p = params.get("p");
  if (p) {
    const page = findPage(p);
    if (page) return { kind: "topic", slug: page.path, page };
  }
  if (location.hash && location.hash !== "#" && location.hash !== "#/" && location.hash !== "#scroll") {
    return parseHash(location.hash);
  }
  if (USE_PATH) {
    const path = location.pathname.replace(/^\/+|\/+$/g, "");
    if (path) {
      const page = findPage(path);
      if (page) return { kind: "topic", slug: page.path, page };
    }
  }
  return { kind: "home", slug: "", page: null };
}

function buildUrl(route) {
  const params = new URLSearchParams(location.search);
  params.delete("p");
  const qs = params.toString();
  const base = route.kind === "topic" ? `/${route.slug}/` : "/";
  return qs ? `${base}?${qs}` : base;
}

function cleanSlug(to) {
  return String(to || "").trim().replace(/^#?\/+|\/+$/g, "");
}

function loadStyle(href) {
  if (!href) return Promise.resolve();
  const existing = [...document.head.querySelectorAll("link[data-topic-css]")]
    .find(l => l.dataset.href === href);
  if (existing) return Promise.resolve();

  return new Promise(resolve => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.dataset.topicCss = "1";
    link.dataset.href = href;
    link.href = href;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    link.addEventListener("load", finish, { once: true });
    link.addEventListener("error", finish, { once: true });
    setTimeout(finish, 4000);
    document.head.appendChild(link);
  });
}

function pruneStyles(keepHref) {
  for (const link of document.head.querySelectorAll("link[data-topic-css]")) {
    if (link.dataset.href !== (keepHref || "")) link.remove();
  }
}

export function createRouter({ viewport, retro, shellState, onRoute }) {
  let activeCleanup = null;
  let activeBeforeLeave = null;
  let activeSlot = null;
  let deskFrame = null;
  let currentNavId = 0;
  let currentRoute = null;
  let currentLook = null;
  let leaving = false;
  let pendingEntryCommand = null;

  function isDeskFramed(route) {
    return !retro.look;
  }

  function teardownActive() {
    activeBeforeLeave = null;
    if (!activeCleanup) return;
    const fn = activeCleanup;
    activeCleanup = null;
    try { fn(); } catch (err) { console.error("Route cleanup error:", err); }
  }

  function teardownFrame() {
    if (!deskFrame) return;
    const df = deskFrame;
    deskFrame = null;
    activeSlot = null;
    try { df.destroy(); } catch (err) { console.error("Desk frame destroy error:", err); }
  }

  function makeCtx(el, route, { animateBottom = false, entryCommand = "" } = {}) {
    const ac = new AbortController();
    const cleanupFns = [];
    let beforeLeaveFn = null;
    const onCleanup = fn => {
      if (typeof fn === "function") cleanupFns.push(fn);
    };
    const onTheme = fn => {
      const unsub = retro.onTheme(fn);
      cleanupFns.push(unsub);
      return unsub;
    };
    const onBeforeLeave = fn => {
      beforeLeaveFn = typeof fn === "function" ? fn : null;
    };
    const cleanup = () => {
      ac.abort();
      for (let i = cleanupFns.length - 1; i >= 0; i--) {
        try { cleanupFns[i](); } catch (err) { console.error("Cleanup callback error:", err); }
      }
    };
    const ctx = {
      el,
      viewport,
      retro,
      navigate,
      signal: ac.signal,
      onCleanup,
      onTheme,
      onBeforeLeave,
      look: retro.look || "desk",
      shellState,
      page: route.page,
      deskFrame,
      animateBottom,
      entryCommand,
    };
    return { ctx, cleanup, getBeforeLeave: () => beforeLeaveFn };
  }

  async function render(route, { animate = true, force = false } = {}) {
    if (!force && currentRoute && currentRoute.kind === route.kind &&
        currentRoute.slug === route.slug && currentLook === retro.look) {
      return;
    }
    const id = ++currentNavId;
    const entryCommand = pendingEntryCommand || "";
    pendingEntryCommand = null;

    const moduleUrl = route.kind === "home"
      ? (retro.look === "scroll" ? "../views/home-mobile.js" : "../views/home-desk.js")
      : new URL(`../../${route.page.path}/app.js`, import.meta.url).href;

    let mod;
    try {
      mod = await import(moduleUrl);
    } catch (err) {
      console.error("Failed to load view:", moduleUrl, err);
      if (id === currentNavId && route.kind !== "home") {
        navigate("", { replace: true, skipBeforeLeave: true });
      }
      return;
    }
    if (id !== currentNavId) return;

    const styleHref = mod.style || null;
    await loadStyle(styleHref);
    if (id !== currentNavId) return;

    const nextFramed = isDeskFramed(route);
    const prevFramed = Boolean(deskFrame && activeSlot && currentLook === retro.look);

    // Desktop framed -> Desktop framed: keep top/bottom bands fixed & roll up middle slot
    if (nextFramed && prevFramed) {
      const overlapFirstRow = false;

      // Interrupt any running transition and clean up old slot immediately
      deskFrame.cancelTransition();
      deskFrame.hideDialog();
      deskFrame.clearBoot();

      const oldCleanup = activeCleanup;
      const oldSlot = activeSlot;
      activeCleanup = null;
      activeBeforeLeave = null;

      // Remove old topic stylesheet only after transition finishes if leaving a topic;
      // keep incoming stylesheet loaded right away.
      const slotCls = route.kind === "home" ? "slot-home" : `slot-topic topic-${route.slug}`;
      const inSlot = deskFrame.createSlot(slotCls);

      onRoute(route);
      viewport.className = "is-desk-frame";
      viewport.classList.remove("off");

      const handle = makeCtx(inSlot, route, { animateBottom: animate, entryCommand });
      const ret = mod.mount(handle.ctx);
      if (typeof ret === "function") handle.ctx.onCleanup(ret);

      activeCleanup = handle.cleanup;
      activeBeforeLeave = handle.getBeforeLeave();
      activeSlot = inSlot;
      currentRoute = route;
      currentLook = retro.look;

      const finishOld = () => {
        if (oldCleanup) {
          try { oldCleanup(); } catch (err) { console.error("Route cleanup error:", err); }
        }
        pruneStyles(styleHref);
      };

      if (animate) {
        deskFrame.transitionSlots({
          outSlot: oldSlot,
          inSlot,
          overlapFirstRow,
          onComplete: finishOld,
        });
      } else {
        deskFrame.setSlot(inSlot);
        finishOld();
      }
      return;
    }

    const swap = () => {
      teardownActive();
      pruneStyles(styleHref);

      if (nextFramed) {
        if (!deskFrame) {
          viewport.className = "is-desk-frame";
          viewport.innerHTML = "";
          deskFrame = createDeskFrame(viewport, retro);
        } else {
          deskFrame.hideDialog();
          deskFrame.clearBoot();
          viewport.className = "is-desk-frame";
        }
        viewport.scrollTop = 0;
        viewport.scrollLeft = 0;

        const slotCls = route.kind === "home" ? "slot-home" : `slot-topic topic-${route.slug}`;
        const slot = deskFrame.createSlot(slotCls);
        deskFrame.setSlot(slot);
        onRoute(route);

        const handle = makeCtx(slot, route, { animateBottom: false, entryCommand });
        const ret = mod.mount(handle.ctx);
        if (typeof ret === "function") handle.ctx.onCleanup(ret);

        activeCleanup = handle.cleanup;
        activeBeforeLeave = handle.getBeforeLeave();
        activeSlot = slot;
        currentRoute = route;
        currentLook = retro.look;
        return;
      }

      teardownFrame();

      viewport.className = route.kind === "home"
        ? "is-home"
        : `is-topic topic-${route.slug}`;
      viewport.innerHTML = "";
      viewport.scrollTop = 0;
      viewport.scrollLeft = 0;
      if (retro.look === "scroll") window.scrollTo(0, 0);

      onRoute(route);

      const handle = makeCtx(viewport, route, { animateBottom: false, entryCommand });
      const ret = mod.mount(handle.ctx);
      if (typeof ret === "function") handle.ctx.onCleanup(ret);

      activeCleanup = handle.cleanup;
      activeBeforeLeave = handle.getBeforeLeave();

      if (route.kind === "topic" && !retro.look) {
        viewport.focus({ preventScroll: true });
      }

      currentRoute = route;
      currentLook = retro.look;
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (animate && !reduced && typeof document.startViewTransition === "function") {
      try {
        const vt = document.startViewTransition(swap);
        vt.finished.catch(() => {});
      } catch (err) {
        swap();
      }
    } else {
      swap();
      if (animate && !reduced) {
        viewport.classList.remove("vt-enter");
        void viewport.offsetWidth;
        viewport.classList.add("vt-enter");
      }
    }
  }

  function targetHash(to) {
    const clean = cleanSlug(to);
    return clean ? `#/${clean}` : "#/";
  }

  function targetRouteFrom(to) {
    const clean = cleanSlug(to);
    if (!clean) return { kind: "home", slug: "", page: null };
    const page = findPage(clean);
    if (page) return { kind: "topic", slug: page.path, page };
    return { kind: "home", slug: "", page: null };
  }

  function commitNavigate(targetRoute, to, { replace = false } = {}) {
    if (USE_PATH) {
      const nextUrl = buildUrl(targetRoute);
      const curUrl = location.pathname + location.search;
      if (nextUrl !== curUrl || location.hash) {
        if (replace) history.replaceState(null, "", nextUrl);
        else history.pushState(null, "", nextUrl);
      }
      if (viewport.classList.contains("off")) {
        remount({ animate: false });
      } else {
        render(targetRoute, { animate: true });
      }
      return;
    }

    const hash = targetHash(to);
    if (replace) {
      history.replaceState(null, "", hash);
      render(parseHash(hash), { animate: true });
      return;
    }
    if (location.hash !== hash) {
      location.hash = hash;
    } else if (viewport.classList.contains("off")) {
      remount({ animate: false });
    }
  }

  function navigate(to = "", opts = {}) {
    const targetRoute = targetRouteFrom(to);

    if (opts.entryCommand) {
      pendingEntryCommand = opts.entryCommand;
    }

    if (
      !opts.skipBeforeLeave &&
      activeBeforeLeave &&
      !leaving &&
      !(currentRoute && currentRoute.kind === targetRoute.kind && currentRoute.slug === targetRoute.slug)
    ) {
      leaving = true;
      const hook = activeBeforeLeave;
      const hookOpts = { ...opts };
      Promise.resolve()
        .then(() => hook(targetRoute, hookOpts))
        .catch(() => {})
        .finally(() => {
          leaving = false;
          if (hookOpts.entryCommand) pendingEntryCommand = hookOpts.entryCommand;
          commitNavigate(targetRoute, to, hookOpts);
        });
      return;
    }

    commitNavigate(targetRoute, to, opts);
  }

  function remount({ animate = false } = {}) {
    render(parseLocation(), { animate, force: true });
  }

  function start() {
    if (USE_PATH) {
      window.addEventListener("popstate", () => {
        render(parseLocation(), { animate: true });
      });
      window.addEventListener("hashchange", () => {
        if (!location.hash || location.hash === "#" || location.hash === "#scroll") return;
        const route = parseHash(location.hash);
        history.replaceState(null, "", buildUrl(route));
        render(route, { animate: true });
      });
      // Intercept internal SPA anchor links so History API + roll-up transitions stay intact
      document.addEventListener("click", e => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest("a[href]");
        if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
        const href = a.getAttribute("href");
        if (!href) return;
        if (href === "/" || href === "#/" || href === "#") {
          e.preventDefault();
          navigate("");
          return;
        }
        if (href.startsWith("#/")) {
          const slug = cleanSlug(href);
          if (findPage(slug)) {
            e.preventDefault();
            navigate(slug);
          }
          return;
        }
        if (href.startsWith("/") && !href.startsWith("//")) {
          const pathOnly = href.split(/[?#]/)[0];
          const slug = cleanSlug(pathOnly);
          if (!slug) {
            e.preventDefault();
            navigate("");
          } else if (findPage(slug)) {
            e.preventDefault();
            navigate(slug);
          }
        }
      });

      const initial = parseLocation();
      const normalized = buildUrl(initial);
      if (normalized !== location.pathname + location.search || location.hash) {
        history.replaceState(null, "", normalized);
      }
      render(initial, { animate: false });
      return;
    }

    window.addEventListener("hashchange", () => {
      render(parseHash(location.hash), { animate: true });
    });

    if (!location.hash || location.hash === "#" || location.hash === "#scroll") {
      history.replaceState(null, "", "#/");
    }
    render(parseHash(location.hash), { animate: false });
  }

  return {
    start,
    navigate,
    remount,
    current: () => currentRoute,
  };
}
