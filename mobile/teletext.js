// Mobile homepage "Teletext": page 100 lists the topics, page 101 and up show one
// topic each. The four coloured keys at the bottom change with the page.
(() => {
  "use strict";

  document.body.insertAdjacentHTML("afterbegin", `
<main id="tt">
  <header id="head"><span>P<span id="pno">100</span></span><span class="f-green">Y-LABZ</span><span id="seek" class="f-yellow">100</span><span id="clock"></span></header>

  <section id="index">
    <div id="hero"><pre id="banner" aria-label="Y-LABZ"></pre></div>
    <p class="band b-yellow">MATH · CODE · MAGIC<span>1/1</span></p>
    <nav id="rows" aria-label="Topics"></nav>
    <p id="quote" class="f-cyan"></p>
    <p class="band b-magenta">♥ COFFEE FUND<span>ko-fi.com/ylabz</span></p>
  </section>

  <section id="sub" hidden>
    <p class="band b-blue" id="sub-band"><span id="sub-tag"></span><span id="sub-path"></span></p>
    <h1 id="sub-title"></h1>
    <a id="sub-shot" aria-label="Open this topic"><canvas class="pic" id="pic"></canvas></a>
    <p id="sub-desc"></p>
    <p id="sub-date" class="f-dim"></p>
    <p id="sub-hint">Press <span class="f-green">GREEN</span> to open this page</p>
  </section>
</main>

<!-- the four coloured keys of a teletext remote -->
<nav id="fastext">
  <button id="k-red"></button>
  <button id="k-green"></button>
  <button id="k-yellow"></button>
  <button id="k-blue"></button>
</nav>
`);

  const PX = 4;   // big mosaic pixels
  const $ = id => document.getElementById(id);
  const n = pages.length;
  let page = 100;   // 100 = index, 101.. = topics
  let seekTimer = 0;

  $("banner").innerHTML = retro.bannerHtml();
  $("quote").textContent = "“" + getQuote() + "”";
  $("index").lastElementChild.onclick = () => retro.open(KOFI);

  pages.forEach((p, i) => {
    const row = document.createElement("a");
    row.href = "#p" + (101 + i);
    row.innerHTML = `<span class="f-${TAG_COLORS[p.tag] || "dim"}">█</span><span class="name"></span><span class="dots"></span><span class="no">${101 + i}</span>`;
    row.querySelector(".name").textContent = p.title;
    $("rows").appendChild(row);
  });

  function paint() {
    if (page === 100) return;
    const w = Math.floor(Math.min($("tt").clientWidth - 20, 440) / PX);
    retro.paint($("pic"), pages[page - 101], w, Math.round(w * 0.56), PX);
  }

  function keys(labels, actions) {
    ["k-red", "k-green", "k-yellow", "k-blue"].forEach((id, k) => {
      $(id).textContent = labels[k];
      $(id).onclick = actions[k];
    });
  }

  function render() {
    const index = page === 100;
    $("index").hidden = !index;
    $("sub").hidden = index;
    $("pno").textContent = page;
    if (index) {
      keys(["Lucky", "Theme", "Coffee", "Classic"], [
        () => go(101 + pages.indexOf(retro.lucky())),
        () => retro.nextTheme(),
        () => retro.open(KOFI),
        () => retro.open(SITE.pages + "classic/"),
      ]);
      return;
    }
    const i = page - 101;
    const p = pages[i];
    $("sub-tag").textContent = p.tag.toUpperCase();
    $("sub-path").textContent = "/" + p.path + "/";
    $("sub-title").textContent = p.title;
    $("sub-title").classList.toggle("long", p.title.length > 30);
    $("sub-desc").textContent = p.desc;
    $("sub-date").textContent = "first broadcast " + p.date;
    retro.link($("sub-shot"), retro.url(p));
    paint();
    $("sub").classList.remove("flash");
    void $("sub").offsetWidth;   // restart the animation
    $("sub").classList.add("flash");
    window.scrollTo(0, 0);
    keys(["Index", "Open", "Prev", "Next"], [
      () => go(100),
      () => retro.open(retro.url(p)),
      () => go(101 + (i + n - 1) % n),
      () => go(101 + (i + 1) % n),
    ]);
  }

  function go(to) {
    location.hash = to === 100 ? "" : "p" + to;
    if (to === 100 && location.hash === "") onHash();   // an empty hash may not fire hashchange
  }

  // like a real set, the counter runs through the pages until it finds ours
  function onHash() {
    const m = /^#p(\d{3})$/.exec(location.hash);
    const to = m && +m[1] > 100 && +m[1] <= 100 + n ? +m[1] : 100;
    clearInterval(seekTimer);
    let at = page;
    page = to;
    render();
    seekTimer = setInterval(() => {
      at += Math.sign(to - at) || 0;
      $("seek").textContent = at;
      if (at === to) clearInterval(seekTimer);
    }, 30);
  }

  function tick() {
    const now = new Date();
    $("clock").textContent = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) + " " +
      now.toLocaleTimeString("en-GB", { hour12: false });
  }

  window.addEventListener("hashchange", onHash);
  window.addEventListener("resize", paint);
  retro.onTheme(paint);
  setInterval(tick, 1000);
  tick();
  onHash();
})();
