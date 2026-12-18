// Dresses a demo page like the homepage. Put js/retro.js in the <head>,
// css/retro-page.css after the page's own stylesheet, and js/pages.js and
// this file first in the <body>.
//
// It adds what the homepage of the same look has around its content
// (js/retro.js picks the look, see <html data-look>):
//   desk      a title bar: the close box goes home, the other box changes colours
//   pocket    the brand of the handheld, a status line and three pills
//   scroll    the OS bar, a typed prompt and function keys
//   teletext  page number and clock, a band and four coloured keys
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

  // where this page stands in the list of topics (js/pages.js)
  const list = typeof pages !== "undefined" ? pages : [];
  const at = list.findIndex(p => p.path === name);
  const n = list.length;
  const two = i => String(i).padStart(2, "0");

  const go = url => { window.location.href = url; };
  const tab = url => { window.open(url, "_blank", "noopener"); };
  const actions = {
    home: () => go(HOME),
    theme: () => retro.nextTheme(),
    coffee: () => tab(KOFI),
    top: () => window.scrollTo(0, 0),
    prev: () => go(HOME + list[(at + n - 1) % n].path + "/"),
    next: () => go(HOME + list[(at + 1) % n].path + "/"),
  };

  // ---------- what goes above the page ----------
  const top = {
    desk: `<div id="retro-bar"><a id="retro-close" href="${HOME}" title="Back to y-labz" aria-label="Back to y-labz"></a>` +
      `<span id="retro-title"></span>` +
      `<button id="retro-theme" type="button" data-act="theme" title="Change colours" aria-label="Change colours"></button></div>`,
    pocket: `<div id="retro-bar"><div id="rp-brand"><i id="rp-led"></i>Y-LABZ <span>POCKET</span></div>` +
      `<div id="rp-top"><span class="path"></span><span class="theme"></span>` +
      `<span>${at >= 0 ? two(at + 1) + "/" + two(n) : ""}</span></div></div>`,
    scroll: `<div id="rs-bar"><span><i>▓▒░</i> Y-LABZ OS 2.6 <i>░▒▓</i></span><span class="theme"></span></div>` +
      `<p id="rs-prompt"><i>guest</i><span class="at">@</span><span class="host">y-labz</span><span class="at">:</span>` +
      `<span class="dir">~</span>$ <span class="cmd"></span><span class="cursor">█</span></p>`,
    teletext: `<div id="rt-head"><span>P${at >= 0 ? 101 + at : 100}</span><span class="name">Y-LABZ</span>` +
      `<span class="seek">100</span><span class="clock"></span></div>` +
      `<p id="rt-band"><span>${at >= 0 ? list[at].tag.toUpperCase() : "PAGE"}</span><span class="path"></span></p>`,
  };

  // ---------- the keys at the bottom of a phone ----------
  const surf = at >= 0 && n > 1;   // teletext can step through the topics
  const keys = {
    pocket: [["home", "◄ HOME"], ["theme", "THEME"], ["coffee", "♥ COFFEE"]],
    scroll: [["home", "<b>F1</b> Home"], ["theme", "<b>F2</b> Theme"], ["coffee", "<b>F3</b> Coffee"], ["top", "<b>F4</b> Top"]],
    teletext: [["home", "Index"], ["theme", "Theme"],
      surf ? ["prev", "Prev"] : ["coffee", "Coffee"], surf ? ["next", "Next"] : ["top", "Top"]],
  };

  let html = top[look] || top.desk;
  if (keys[look]) {
    html += `<nav id="retro-keys">` +
      keys[look].map(([act, label]) => `<button type="button" data-act="${act}">${label}</button>`).join("") + `</nav>`;
  }
  document.body.insertAdjacentHTML("afterbegin", html);

  const all = sel => document.querySelectorAll(sel);
  const first = sel => document.querySelector(sel);
  for (const el of all("#retro-bar .path, #rt-band .path")) el.textContent = path;
  for (const b of all("[data-act]")) b.onclick = () => { b.blur(); actions[b.dataset.act](); };
  if (look === "desk") first("#retro-title").textContent = "y-labz — " + path;

  const showTheme = () => { for (const el of all("#retro-bar .theme, #rs-bar .theme")) el.textContent = retro.label(); };
  retro.onTheme(showTheme);
  showTheme();

  // scroll: the command that brought us here, typed once
  if (look === "scroll") {
    const command = "cd " + path, cmd = first("#rs-prompt .cmd");
    let typed = 0;
    const timer = setInterval(() => {
      cmd.textContent = command.slice(0, ++typed);
      if (typed >= command.length) clearInterval(timer);
    }, 35);
  }

  // teletext: the counter runs up to our page number, and the clock ticks
  if (look === "teletext") {
    const to = at >= 0 ? 101 + at : 100, seek = first("#rt-head .seek"), clock = first("#rt-head .clock");
    let no = 100;
    const timer = setInterval(() => {
      seek.textContent = no;
      if (no++ >= to) clearInterval(timer);
    }, 30);
    const tick = () => {
      const now = new Date();
      clock.textContent = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) + " " +
        now.toLocaleTimeString("en-GB", { hour12: false });
    };
    setInterval(tick, 1000);
    tick();
  }
})();
