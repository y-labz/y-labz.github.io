// Draft A "Pocket": one topic on the screen, flip with the pad or a swipe.
(() => {
  "use strict";

  const PX = 3;   // screen pixels per picture pixel
  const $ = id => document.getElementById(id);
  const n = pages.length;
  let sel = 0;
  try { sel = Math.min(n - 1, parseInt(sessionStorage.getItem("ylabz.pocket") || "0", 10) || 0); } catch (e) { /* private mode */ }

  for (let i = 0; i < n; i++) $("dots").appendChild(document.createElement("i"));

  function paint() {
    // the picture takes the width of the screen and about half of its height
    const lcd = $("lcd");
    const w = Math.floor((lcd.clientWidth - 16 - 4) / PX);
    const h = Math.max(30, Math.min(Math.round(w * 0.7), Math.floor(lcd.clientHeight * 0.48 / PX)));
    retro.paint($("pic"), pages[sel], w, h, PX);
  }

  function show(i, dir = 0) {
    sel = (i + n) % n;
    const p = pages[sel];
    try { sessionStorage.setItem("ylabz.pocket", sel); } catch (e) { /* private mode */ }
    $("count").textContent = String(sel + 1).padStart(2, "0") + "/" + String(n).padStart(2, "0");
    $("tag").textContent = p.tag;
    $("tag").className = "f-" + (TAG_COLORS[p.tag] || "dim");
    $("path").textContent = "/" + p.path + "/";
    $("date").textContent = p.date;
    $("title").textContent = p.title;
    $("desc").textContent = p.desc;
    retro.link($("shot"), retro.url(p));
    [...$("dots").children].forEach((dot, k) => dot.classList.toggle("on", k === sel));
    paint();
    if (dir) {
      const lcd = $("lcd");
      lcd.style.setProperty("--from", dir * 12 + "px");
      lcd.classList.remove("flick");
      void lcd.offsetWidth;   // restart the animation
      lcd.classList.add("flick");
    }
  }

  const open = () => retro.open(retro.url(pages[sel]));
  $("left").onclick = $("up").onclick = () => show(sel - 1, -1);
  $("right").onclick = $("down").onclick = () => show(sel + 1, 1);
  $("a").onclick = open;
  $("b").onclick = () => { show(pages.indexOf(retro.lucky()), 1); setTimeout(open, 350); };
  $("theme").onclick = () => retro.nextTheme();
  $("coffee").onclick = () => retro.open(KOFI);
  $("classic").onclick = () => retro.open(DRAFT.site + "classic/");

  // swipe across the screen
  let startX = null;
  $("lcd").addEventListener("touchstart", e => { startX = e.touches[0].clientX; }, { passive: true });
  $("lcd").addEventListener("touchend", e => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (Math.abs(dx) > 40) { e.preventDefault(); show(sel + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") show(sel - 1, -1);
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") show(sel + 1, 1);
    else if (e.key === "Enter") open();
  });

  retro.onTheme(() => { $("os").textContent = retro.label(); paint(); });
  window.addEventListener("resize", paint);
  const ready = document.fonts && document.fonts.load ? document.fonts.load("18px font0") : Promise.resolve();
  ready.then(() => show(sel), () => show(sel));
})();
