// Application shell controller: initializes palette + look, binds the
// persistent desktop window chrome and mobile scroll chrome, handles
// breakpoint transitions, and starts the hash router.
//-----------------------------------------------------
import { KOFI, retro } from "./retro.js";
import { pages } from "./pages.js";
import { createRouter } from "./router.js";

retro.init();

const root = document.documentElement;
const closebox = document.getElementById("closebox");
const wintitle = document.getElementById("wintitle");
const zoombox = document.getElementById("zoombox");
const themebox = document.getElementById("themebox");
const viewport = document.getElementById("viewport");
const plain = document.getElementById("plain");

const rsTheme = document.getElementById("rs-theme");
const rsPrompt = document.getElementById("rs-prompt");
const rsCmd = document.getElementById("rs-cmd");
const retroKeys = document.getElementById("retro-keys");

// Accessible fallback links for screen readers and Tab navigation
for (const p of pages) {
  const a = document.createElement("a");
  a.href = `#/${p.path}`;
  a.textContent = p.title;
  plain.appendChild(a);
}
const tip = document.createElement("a");
tip.href = KOFI;
tip.target = "_blank";
tip.rel = "noopener";
tip.textContent = "Buy me a coffee on Ko-fi";
plain.appendChild(tip);

let initialBooted = false;
try { initialBooted = sessionStorage.getItem("ylabz.booted") === "1"; } catch (e) { /* private mode */ }

const shellState = {
  booted: initialBooted,
  homeSel: 0,
  homeTop: 0,
  powerOff: null,
  reboot: null,
};

let cmdTimer = 0;

function openTab(url) {
  window.open(url, "_blank", "noopener");
}

function luckySlug() {
  const demos = pages.filter(p => p.path !== "about");
  return demos[Math.floor(Math.random() * demos.length)].path;
}

function typeMobileCmd(command) {
  clearInterval(cmdTimer);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    rsCmd.textContent = command;
    return;
  }
  rsCmd.textContent = "";
  let typed = 0;
  cmdTimer = setInterval(() => {
    rsCmd.textContent = command.slice(0, ++typed);
    if (typed >= command.length) clearInterval(cmdTimer);
  }, 35);
}

function renderMobileKeys(items) {
  retroKeys.innerHTML = items
    .map(([act, label]) => `<button type="button" data-act="${act}">${label}</button>`)
    .join("");
}

const router = createRouter({
  viewport,
  retro,
  shellState,
  onRoute(route) {
    const isHome = route.kind === "home";
    root.dataset.route = route.kind;
    document.title = isHome ? "Y-Labz." : `${route.page.title} — Y-Labz.`;

    // Desktop titlebar (consistent Power off + Full screen on all desktop pages)
    wintitle.textContent = isHome
      ? "y-labz — guest@tty1 — 110×34"
      : `y-labz — guest@tty1:/${route.slug} — 110×34`;
    closebox.title = "Power off";
    closebox.setAttribute("aria-label", "Power off");
    zoombox.hidden = false;
    themebox.hidden = true;

    // Mobile scroll chrome
    clearInterval(cmdTimer);
    if (isHome) {
      rsPrompt.hidden = true;
      renderMobileKeys([
        ["lucky", "<b>F1</b> Lucky"],
        ["theme", "<b>F2</b> Theme"],
        ["crt", "<b>F3</b> CRT"],
        ["top", "<b>F4</b> Top"],
      ]);
    } else {
      rsPrompt.hidden = false;
      typeMobileCmd(`cd /${route.slug}/`);
      renderMobileKeys([
        ["home", "<b>F1</b> Home"],
        ["theme", "<b>F2</b> Theme"],
        ["crt", "<b>F3</b> CRT"],
        ["top", "<b>F4</b> Top"],
      ]);
    }
  },
});

const mobileActions = {
  home: () => router.navigate(""),
  lucky: () => router.navigate(luckySlug()),
  theme: () => retro.nextTheme(),
  crt: () => retro.applyCrt(!retro.crt),
  coffee: () => openTab(KOFI),
  top: () => window.scrollTo(0, 0),
};

retroKeys.addEventListener("click", e => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  btn.blur();
  const fn = mobileActions[btn.dataset.act];
  if (fn) fn();
});

closebox.addEventListener("click", e => {
  e.currentTarget.blur();
  if (viewport.classList.contains("off")) {
    if (shellState.reboot) shellState.reboot();
    else viewport.classList.remove("off");
  } else if (shellState.powerOff) {
    shellState.powerOff();
  } else {
    viewport.classList.add("off");
  }
});

// Wake up powered-off topic pages on any click or keypress without leaking input
document.addEventListener("keydown", e => {
  if (!viewport.classList.contains("off")) return;
  const cur = router.current();
  if (!cur || cur.kind !== "topic") return;
  e.preventDefault();
  e.stopPropagation();
  viewport.classList.remove("off");
}, true);

viewport.addEventListener("click", e => {
  if (!viewport.classList.contains("off")) return;
  const cur = router.current();
  if (!cur || cur.kind !== "topic") return;
  e.preventDefault();
  e.stopPropagation();
  viewport.classList.remove("off");
}, true);

zoombox.addEventListener("click", e => {
  e.currentTarget.blur();
  if (document.fullscreenElement) document.exitFullscreen();
  else if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
});

themebox.addEventListener("click", e => {
  e.currentTarget.blur();
  retro.nextTheme();
});

const syncThemeLabel = () => {
  rsTheme.textContent = retro.label();
};
retro.onTheme(syncThemeLabel);
syncThemeLabel();

// Re-mount cleanly if the window crosses the desktop <-> mobile breakpoint
const mq = window.matchMedia("(max-width: 760px), (max-height: 440px)");
const onBreakpoint = () => {
  const nextLook = retro.detectLook();
  if (nextLook !== retro.look) {
    retro.setLook(nextLook);
    router.remount({ animate: false });
  }
};
if (mq.addEventListener) mq.addEventListener("change", onBreakpoint);

router.start();
