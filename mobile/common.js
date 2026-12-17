// Shared by the three mobile homepages (pocket, scroll, teletext): links,
// the banner and the preview pictures. Builds on js/retro.js, which holds
// the palettes and the picture code, and needs js/pages.js.
//-----------------------------------------------------
"use strict";

// where the site's pages and files live, seen from the homepage
const SITE = {
  pages: "",       // topic pages
  files: "",       // preview pictures
  newTab: false,   // open topics in a new tab
};

Object.assign(retro, {
  // where a topic lives, and how its link should open
  url(p) { return SITE.pages + p.path + "/"; },
  link(a, url) {
    a.href = url;
    if (SITE.newTab || /^https?:/.test(url)) { a.target = "_blank"; a.rel = "noopener"; }
    return a;
  },
  open(url) {
    if (SITE.newTab || /^https?:/.test(url)) {
      const a = retro.link(document.createElement("a"), url);
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      window.location.href = url;
    }
  },
  lucky() {
    const demos = pages.filter(p => p.path !== "about");
    return demos[Math.floor(Math.random() * demos.length)];
  },

  // the banner as coloured spans
  bannerHtml() {
    return BANNER.map(line => [...line].map((ch, x) => {
      let fg = "dim";
      if (ch !== "░" && ch !== "▒") for (const [from, color] of BANNER_COLORS) if (x >= from) fg = color;
      return `<span class="f-${fg}">${ch}</span>`;
    }).join("")).join("\n");
  },

  // Draw a topic's preview picture into a canvas, w x h picture pixels,
  // each shown as px screen pixels, in the colours of the theme.
  paint(canvas, p, w, h, px) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = w * px + "px";
    canvas.style.height = h * px + "px";
    const src = SITE.files + (p.img || p.path + "/preview.jpg");
    const want = src + " " + w + "x" + h + " " + retro.theme;
    canvas.dataset.want = want;
    let im = retro.images[src];
    if (!im) {
      im = retro.images[src] = new Image();
      im.src = src;
    }
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const draw = () => {
      if (canvas.dataset.want !== want) return;   // repainted for something else meanwhile
      try {
        g.putImageData(retro.shrink(im, w, h), 0, 0);
        retro.dither(g, w, h);
      } catch (e) { /* file:// pages cannot read pixels back */ }
    };
    if (im.complete && im.naturalWidth) { draw(); return; }
    // no signal yet: static
    const shades = [retro.color("bg"), retro.color("hi"), retro.color("dim")];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        g.fillStyle = shades[Math.floor(Math.random() * Math.random() * 3)];
        g.fillRect(x, y, 1, 1);
      }
    }
    im.addEventListener("load", draw, { once: true });
  },
  images: {},
});
