// Mobile homepage "Scroll": banner, a typed ls, then one card per topic.
(() => {
  "use strict";

  document.body.insertAdjacentHTML("afterbegin", `
<header id="bar"><span><span class="f-green">▓▒░</span> Y-LABZ OS 2.6 <span class="f-green">░▒▓</span></span><span id="theme-name"></span></header>

<main>
  <pre id="banner" aria-label="Y-LABZ"></pre>
  <p id="tagline"><span class="f-orange">Y-LABZ</span> math, code &amp; magic<br /><span class="f-dim">warm-up sessions | playground</span></p>
  <p id="palette" aria-hidden="true"></p>

  <p class="prompt"><span class="f-green">guest</span><span class="f-dim">@</span><span class="f-cyan">y-labz</span><span class="f-dim">:</span><span class="f-blue">~</span>$ <span id="cmd"></span><span id="cmd-cursor" class="f-orange">█</span></p>
  <p id="total" class="f-dim"></p>

  <section id="list" aria-label="Topics"></section>

  <p id="quote" class="f-yellow"></p>
  <p><a id="kofi"><span class="f-red">♥</span> enjoying the lab? <span class="f-dim">buy me a coffee:</span> <span class="f-cyan nowrap">ko-fi.com/ylabz</span></a></p>
  <p class="prompt"><span class="f-green">guest</span><span class="f-dim">@</span><span class="f-cyan">y-labz</span><span class="f-dim">:</span><span class="f-blue">~</span>$ <span class="f-orange blink">█</span></p>
</main>

<nav id="keys">
  <button id="lucky"><b>F1</b> Lucky</button>
  <button id="theme"><b>F2</b> Theme</button>
  <button id="coffee"><b>F3</b> Coffee</button>
  <button id="classic"><b>F4</b> Classic</button>
</nav>
`);

  const PX = 3;            // screen pixels per picture pixel
  const W = 40, H = 30;    // thumbnail size, in picture pixels
  const $ = id => document.getElementById(id);

  $("banner").innerHTML = retro.bannerHtml();
  for (const color of ["red", "orange", "yellow", "green", "cyan", "blue", "magenta", "fg"]) {
    const block = document.createElement("i");
    block.style.background = `var(--c-${color})`;
    $("palette").appendChild(block);
  }

  const canvases = [];
  pages.forEach((p, i) => {
    const card = retro.link(document.createElement("a"), retro.url(p));
    card.className = "card";
    card.style.setProperty("--i", i);
    card.innerHTML = `
      <span class="no">${String(i + 1).padStart(2, "0")}</span>
      <span class="tag f-${TAG_COLORS[p.tag] || "dim"}">${p.tag}</span>
      <canvas class="pic"></canvas>
      <span class="info"><span class="title"></span><span class="path"></span><span class="date"></span></span>
      <span class="desc"></span>`;
    card.querySelector(".title").textContent = p.title;
    card.querySelector(".path").textContent = "/" + p.path + "/";
    card.querySelector(".date").textContent = p.date;
    card.querySelector(".desc").textContent = p.desc;
    $("list").appendChild(card);
    canvases.push([card.querySelector("canvas"), p]);
  });

  const paintAll = () => canvases.forEach(([canvas, p]) => retro.paint(canvas, p, W, H, PX));
  paintAll();

  $("quote").textContent = "“" + getQuote() + "”";
  $("total").textContent = "total " + pages.length;
  retro.link($("kofi"), KOFI);

  // type the command once
  const command = "ls -l /topics";
  let typed = 0;
  const timer = setInterval(() => {
    $("cmd").textContent = command.slice(0, ++typed);
    if (typed >= command.length) { clearInterval(timer); $("cmd-cursor").hidden = true; }
  }, 35);

  $("lucky").onclick = () => retro.open(retro.url(retro.lucky()));
  $("theme").onclick = () => retro.nextTheme();
  $("coffee").onclick = () => retro.open(KOFI);
  $("classic").onclick = () => retro.open(SITE.pages + "classic/");

  const showTheme = () => { $("theme-name").textContent = retro.label(); };
  retro.onTheme(() => { showTheme(); paintAll(); });
  showTheme();
})();
