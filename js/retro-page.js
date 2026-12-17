// Dresses a demo page like the homepage. Put js/retro.js in the <head>,
// css/retro-page.css after the page's own stylesheet, and this file first
// in the <body>. It adds the title bar: the close box goes home, the box on
// the right steps through the palettes.
//
// A page that draws on a canvas can read the colours with retro.color("bg")
// and repaint from retro.onTheme(fn) when the palette changes.
//-----------------------------------------------------
(() => {
  "use strict";

  const parts = location.pathname.replace(/index\.html$/, "").split("/").filter(Boolean);
  const name = parts.length ? parts[parts.length - 1] : "";

  const bar = document.createElement("div");
  bar.id = "retro-bar";
  bar.innerHTML = `<a id="retro-close" href="../" title="Back to y-labz" aria-label="Back to y-labz"></a>` +
    `<span id="retro-title"></span>` +
    `<button id="retro-theme" type="button" title="Change colours" aria-label="Change colours"></button>`;
  bar.querySelector("#retro-title").textContent = "y-labz — /" + name + "/";
  bar.querySelector("#retro-theme").onclick = e => { e.currentTarget.blur(); retro.nextTheme(); };
  document.body.prepend(bar);
})();
