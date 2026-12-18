// Hash router + lifecycle & View Transition manager for the Single HTML Shell.
// Routes:
//   #/ or ""      -> home view (desktop terminal or mobile scroll)
//   #/<slug>      -> <slug>/app.js module
//-----------------------------------------------------
import { findPage } from "./pages.js";

export function parseHash(hash = location.hash) {
  const raw = String(hash || "").replace(/^#/, "").trim();
  if (!raw || raw === "/" || raw === "scroll") {
    return { kind: "home", slug: "", page: null };
  }
  const page = findPage(raw);
  if (page) return { kind: "topic", slug: page.path, page };
  return { kind: "home", slug: "", page: null };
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
  let currentNavId = 0;
  let currentRoute = null;
  let currentLook = null;

  function teardown() {
    if (!activeCleanup) return;
    const fn = activeCleanup;
    activeCleanup = null;
    try { fn(); } catch (err) { console.error("Route cleanup error:", err); }
  }

  async function render(route, { animate = true, force = false } = {}) {
    if (!force && currentRoute && currentRoute.kind === route.kind &&
        currentRoute.slug === route.slug && currentLook === retro.look) {
      return;
    }
    const id = ++currentNavId;

    const moduleUrl = route.kind === "home"
      ? (retro.look === "scroll" ? "../views/home-mobile.js" : "../views/home-desk.js")
      : new URL(`../../${route.page.path}/app.js`, import.meta.url).href;

    let mod;
    try {
      mod = await import(moduleUrl);
    } catch (err) {
      console.error("Failed to load view:", moduleUrl, err);
      if (id === currentNavId && route.kind !== "home") {
        navigate("", { replace: true });
      }
      return;
    }
    if (id !== currentNavId) return;

    const styleHref = mod.style || null;
    await loadStyle(styleHref);
    if (id !== currentNavId) return;

    const swap = () => {
      teardown();
      pruneStyles(styleHref);

      const ac = new AbortController();
      const cleanupFns = [];
      const onCleanup = fn => {
        if (typeof fn === "function") cleanupFns.push(fn);
      };
      const onTheme = fn => {
        const unsub = retro.onTheme(fn);
        cleanupFns.push(unsub);
        return unsub;
      };

      activeCleanup = () => {
        ac.abort();
        for (let i = cleanupFns.length - 1; i >= 0; i--) {
          try { cleanupFns[i](); } catch (err) { console.error("Cleanup callback error:", err); }
        }
      };

      viewport.className = route.kind === "home"
        ? "is-home"
        : `is-topic topic-${route.slug}`;
      viewport.innerHTML = "";
      viewport.scrollTop = 0;
      viewport.scrollLeft = 0;
      if (retro.look === "scroll") window.scrollTo(0, 0);

      onRoute(route);

      const ctx = {
        el: viewport,
        viewport,
        retro,
        navigate,
        signal: ac.signal,
        onCleanup,
        onTheme,
        look: retro.look || "desk",
        shellState,
        page: route.page,
      };

      const ret = mod.mount(ctx);
      if (typeof ret === "function") onCleanup(ret);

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
    const clean = String(to || "").trim().replace(/^#?\/+|\/+$/g, "");
    return clean ? `#/${clean}` : "#/";
  }

  function navigate(to = "", { replace = false } = {}) {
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

  function remount({ animate = false } = {}) {
    render(parseHash(location.hash), { animate, force: true });
  }

  function start() {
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
