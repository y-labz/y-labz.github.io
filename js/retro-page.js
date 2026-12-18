// Dresses a demo page like the homepage. Put js/retro.js in the <head>,
// css/retro-page.css after the page's own stylesheet, and js/retro-page.js
// right after the page's HTML content (before the page's own scripts).
//
// It adds what the homepage of the same look has around its content
// (js/retro.js picks the look, see <html data-look>):
//   desk    the same fixed-size window frame and scrollable inner screen
//   scroll  the OS bar, a typed prompt and function keys
//
// A page that draws on a canvas can read the colours with retro.color("bg")
// and repaint from retro.onTheme(fn) when the palette changes.
//-----------------------------------------------------
(() => {
  "use strict";

  const look = document.documentElement.dataset.look || "desk";
  const parts = location.pathname.replace(/index\.html$/, "").split("/").filter(Boolean);
  const name = parts.length ? parts[parts.length - 1] : "";
  const path = "/" + name + "/";
  const HOME = "../";

  const go = url => { window.location.href = url; };
  const tab = url => { window.open(url, "_blank", "noopener"); };
  const actions = {
    home: () => go(HOME),
    theme: () => retro.nextTheme(),
    coffee: () => tab(KOFI),
    top: () => {
      const screen = document.getElementById("retro-screen");
      if (screen) screen.scrollTo(0, 0);
      else window.scrollTo(0, 0);
    },
  };

  // ---------- what goes above the page ----------
  const top = {
    desk: `<div id="retro-bar"><a id="retro-close" href="${HOME}" title="Back to y-labz" aria-label="Back to y-labz"></a>` +
      `<span id="retro-title"></span>` +
      `<button id="retro-theme" type="button" data-act="theme" title="Change colours" aria-label="Change colours"></button></div>`,
    scroll: `<div id="rs-bar"><span><i>▓▒░</i> Y-LABZ OS 2.6 <i>░▒▓</i></span><span class="theme"></span></div>` +
      `<p id="rs-prompt"><i>guest</i><span class="at">@</span><span class="host">y-labz</span><span class="at">:</span>` +
      `<span class="dir">~</span>$ <span class="cmd"></span><span class="cursor">█</span></p>`,
  };

  // ---------- the keys at the bottom of a phone ----------
  const keys = {
    scroll: [["home", "<b>F1</b> Home"], ["theme", "<b>F2</b> Theme"], ["coffee", "<b>F3</b> Coffee"], ["top", "<b>F4</b> Top"]],
  };

  if (look === "desk") {
    const win = document.createElement("div");
    win.id = "retro-win";
    win.innerHTML = top.desk;
    const screen = document.createElement("div");
    screen.id = "retro-screen";
    screen.tabIndex = -1;
    win.appendChild(screen);

    const moveContent = () => {
      const nodes = [];
      for (const child of document.body.childNodes) {
        if (child === win) continue;
        if (child.nodeType === 1 && child.tagName === "SCRIPT") continue;
        nodes.push(child);
      }
      for (const node of nodes) screen.appendChild(node);
    };

    document.body.prepend(win);
    moveContent();
    if (!screen.children.length && document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", moveContent, { once: true });
    }
    screen.focus({ preventScroll: true });
  } else {
    let html = top[look] || "";
    if (keys[look]) {
      html += `<nav id="retro-keys">` +
        keys[look].map(([act, label]) => `<button type="button" data-act="${act}">${label}</button>`).join("") + `</nav>`;
    }
    document.body.insertAdjacentHTML("afterbegin", html);
  }

  const all = sel => document.querySelectorAll(sel);
  const first = sel => document.querySelector(sel);
  for (const b of all("[data-act]")) b.onclick = () => { b.blur(); actions[b.dataset.act](); };
  if (look === "desk") first("#retro-title").textContent = "y-labz — " + path;

  const showTheme = () => { for (const el of all("#rs-bar .theme")) el.textContent = retro.label(); };
  retro.onTheme(showTheme);
  showTheme();

  // scroll: the command that brought us here, typed once
  if (look === "scroll") {
    const command = "cd " + path, cmd = first("#rs-prompt .cmd");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cmd.textContent = command;
    } else {
      let typed = 0;
      const timer = setInterval(() => {
        cmd.textContent = command.slice(0, ++typed);
        if (typed >= command.length) clearInterval(timer);
      }, 35);
    }
  }
})();
