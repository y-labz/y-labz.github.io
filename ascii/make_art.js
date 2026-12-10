//-----------------------------------------------------
const banner = `
░█░░█░░░░█░░█▀▀▄░█▀▀▄░▀▀█
░█▄▄█░▀▀░█░░█▄▄█░█▀▀▄░▄▀▒
░▄▄▄▀░░░░▀▀░▀░░▀░▀▀▀▀░▀▀▀
`;

// config
const DEFAULT_IMAGE = "Famous16289.jpg";
const FONT_PX = 16;   // font size of the art before it is scaled to fit
const MEASURE_PX = 32; // font size used to measure the ink of a char
const WORK_MIN = 320; // uploads are resampled so the long side lands in
const WORK_MAX = 1024; // [WORK_MIN, WORK_MAX] px before the conversion
const SIZE_MIN = 40;  // chars on the long side of the art
const SIZE_MAX = 160;
const INK_LIFT = 0.7; // 0: ink keeps the image color, 1: full brightness
const VARIETY = 0.03; // how freely chars of similar weight are mixed
const DITHER = 0.8;   // emoji sets: how much color error is passed on
const MAX_ZOOM = 3;   // small art is not blown up more than this
const PNG_MAX = 2560; // long side of the saved png, about

// state
let colorFlag = true; // each char takes the color of its image area
let yinFlag = true;   // yin: light ink on dark paper, yang: the opposite
let size = 80;        // chars on the long side
let block = BLOCKS[0]; // the chars the art is built from
let srcW = 0, srcH = 0; // size of the image as uploaded
let pixels = null;    // preprocessed image data, cached per paper color
let result = null;    // the last art: text, grid, chars and colors
const measured = {};  // block id -> measured chars

//-----------------------------------------------------
// small dom helper
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

const mainWindow = document.getElementById("main");
const panel = el('div', { id: 'panel', className: 'box' });
const stage = el('div', { id: 'stage', className: 'box' });
mainWindow.append(panel, stage);

panel.append(
  el('div', { id: 'banner', textContent: banner }),
  el('div', { id: 'title', textContent: '> Chinese ASCII Art' }),
);

//-----------------------------------------------------
// upload: button, file name and a thumbnail of the preprocessed image
const upload = el('input', { type: 'file', id: 'upload', accept: 'image/*' });
const uploadLabel = el('label', { className: 'btn', htmlFor: 'upload' },
  'Upload Image', upload);
const fileName = el('span', { id: 'file-name', textContent: DEFAULT_IMAGE });

// work canvas: the upload, scaled to a standard size, aspect ratio kept
const work = el('canvas', { id: 'thumb', title: 'preprocessed image' });
const workCtx = work.getContext('2d', { willReadFrequently: true });

panel.append(
  el('div', { className: 'row', id: 'upload-row' },
    work, el('div', { className: 'col' }, uploadLabel, fileName)),
);

upload.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) loadFile(file);
  upload.value = ''; // so picking the same file again fires a change
});

// drag and drop an image anywhere on the page
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file) loadFile(file);
});

//-----------------------------------------------------
// building blocks: which chars the art is made of
const blockSelect = el('select', { id: 'blocks' },
  ...BLOCKS.map((b) => el('option', { value: b.id, textContent: b.name })));
const ramp = el('div', { id: 'ramp', title: 'the chars of this set, heavy to light' });

blockSelect.addEventListener('change', () => {
  setBlock(BLOCKS.find((b) => b.id === blockSelect.value));
});

panel.append(
  el('div', { className: 'col' },
    el('label', { htmlFor: 'blocks', textContent: 'Building blocks:' }),
    blockSelect, ramp),
);

//-----------------------------------------------------
// switches: Color and YinYang
function makeSwitch(id, text, checked, onChange) {
  const sw = el('input', { type: 'checkbox', id, className: 'fancy-switch', checked });
  const slider = el('label', { className: 'fancy-slider', htmlFor: id });
  const comment = el('label', { className: 'comment', htmlFor: id, textContent: text });
  sw.addEventListener('change', () => {
    onChange(sw.checked);
    requestRender();
  });
  return el('div', { className: 'switch' }, sw, slider, comment);
}

const colorSwitch = makeSwitch('swColor', 'Color', colorFlag, (v) => { colorFlag = v; });
const yinSwitch = makeSwitch('swYin', 'YinYang', yinFlag, (v) => { yinFlag = v; });
panel.append(el('div', { className: 'row' }, colorSwitch, yinSwitch));

//-----------------------------------------------------
// size of the art
const sizeLabel = el('label', { htmlFor: 'size', textContent: 'Size:' });
const sizeInput = el('input', {
  type: 'range', id: 'size', min: SIZE_MIN, max: SIZE_MAX, step: 4, value: size,
});
sizeInput.addEventListener('input', () => {
  size = Number(sizeInput.value);
  requestRender();
});
panel.append(el('div', { className: 'col' }, sizeLabel, sizeInput));

//-----------------------------------------------------
// results: copy as text, save as png
const copyBtn = el('button', { className: 'btn primary', textContent: 'Copy Text' });
const saveBtn = el('button', { className: 'btn', textContent: 'Save PNG' });
panel.append(el('div', { className: 'row' }, copyBtn, saveBtn));

const statusBar = el('span', { id: 'statusbar' });
panel.append(el('div', {}, statusBar));

function setStatus(text, busy) {
  statusBar.textContent = `[ ${text} ]`;
  statusBar.classList.toggle('busy', Boolean(busy));
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (err) {
      // fall through to the old way
    }
  }
  // fallback for old browsers and plain http
  const ta = el('textarea', { value: text });
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('copy failed');
}

copyBtn.addEventListener('click', async () => {
  if (!result) return;
  try {
    await copyText(result.text);
    setStatus(`copied ${result.cols} x ${result.rows} chars`);
  } catch (err) {
    setStatus('copy failed, select the text instead', true);
  }
});

saveBtn.addEventListener('click', () => {
  if (!result) return;
  const canvas = drawPNG();
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    el('a', { download: 'ascii-art.png', href: url }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`saved ${canvas.width} x ${canvas.height} px`);
  }, 'image/png');
});

//-----------------------------------------------------
// the art: real text, laid out at FONT_PX and then scaled to fit the stage
const art = el('pre', { id: 'art' });
// the probe: same text style as the art, never seen, used to measure chars
const probe = el('pre', { id: 'probe' });
const artWrap = el('div', { id: 'art-wrap' }, art, probe);
stage.appendChild(artWrap);

function fitArt() {
  if (!result) return;
  // the size is read from the page, not calculated: browsers do not agree
  // on fonts and some blow the text up (system font size on android)
  const natW = art.offsetWidth;
  const natH = art.offsetHeight;
  if (!natW || !natH) return;
  const pad = 12 + 4; // stage padding and border
  const availW = stage.clientWidth - 12;
  // side by side layout: the art also has to fit the height of the window
  const wide = window.matchMedia('(min-width: 900px)').matches;
  const availH = wide ? window.innerHeight - 16 - pad : Infinity;
  const k = Math.min(availW / natW, availH / natH, MAX_ZOOM);
  art.style.transform = `scale(${k})`;
  artWrap.style.width = natW * k + 'px';
  artWrap.style.height = natH * k + 'px';
}

window.addEventListener('resize', fitArt);
if (document.fonts && document.fonts.addEventListener) {
  document.fonts.addEventListener('loadingdone', fitArt); // a late font
}

//-----------------------------------------------------
// measure the chars of a block: how wide they are and how much ink they
// put on the paper, live in the browser with the real font.
function splitChars(text) {
  const parts = typeof Intl !== 'undefined' && Intl.Segmenter
    ? Array.from(new Intl.Segmenter().segment(text), (s) => s.segment)
    : Array.from(text);
  return [...new Set(parts)];
}

// the width of chars as the page really shows them, in px, and the real
// font size. Canvas and page can pick different fonts for the same char,
// and the page may scale its text, so the page is asked
function measureWidths(b, chars) {
  probe.lang = b.lang;
  probe.style.fontFamily = b.font;
  const spans = chars.map((ch) => el('span', { textContent: ch }));
  probe.replaceChildren(...spans);
  const fontPx = probe.getBoundingClientRect().height || FONT_PX; // one line
  const widths = spans.map((span) => span.getBoundingClientRect().width);
  probe.replaceChildren();
  return { fontPx, widths };
}

function measureBlock(b) {
  const font = `${MEASURE_PX}px ${b.font}`;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if ('lang' in ctx) ctx.lang = b.lang;

  const all = splitChars(b.chars);
  const { fontPx, widths } = measureWidths(b, all);
  let glyphs = all.map((ch, i) => ({ ch, adv: widths[i] / fontPx }));

  // the art is a grid, so only chars of the most common width can stay.
  // Chars of one font are exactly equally wide, so the check is strict:
  // a little off per char adds up over a whole row
  const votes = {};
  for (const g of glyphs) {
    const key = g.adv.toFixed(2);
    (votes[key] || (votes[key] = [])).push(g);
  }
  const winners = Object.values(votes).sort((p, q) => q.length - p.length)[0];
  const common = winners[winners.length >> 1].adv;
  glyphs = glyphs.filter((g) => g.adv > 0 && Math.abs(g.adv - common) < 0.004);
  if (!glyphs.length) glyphs = [{ ch: all[0], adv: 1 }]; // nothing to measure
  const adv = glyphs[0].adv; // the exact width, not the rounded one
  const lh = Math.max(1, adv); // line height, in em

  // draw every char in white, alpha tells how much of the cell it covers
  const w = Math.ceil(adv * MEASURE_PX);
  const h = Math.ceil(lh * MEASURE_PX);
  canvas.width = w;
  canvas.height = h;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  // a char that no font has: whatever is drawn for it is the "missing" box
  let tofu = null;
  for (const g of [{ ch: '\u0378' }, ...glyphs]) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillText(g.ch, w / 2, h / 2);
    const data = ctx.getImageData(0, 0, w, h).data;
    if (!tofu) {
      tofu = data;
      continue;
    }
    g.missing = data.every((v, i) => v === tofu[i]);
    let a = 0, r = 0, gr = 0, bl = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      a += alpha;
      r += data[i] * alpha;
      gr += data[i + 1] * alpha;
      bl += data[i + 2] * alpha;
    }
    g.ink = a / (255 * w * h);           // coverage 0..1
    g.rgb = a ? [r / a, gr / a, bl / a] : [0, 0, 0]; // own color, for emojis
  }
  // chars this device has no glyph for are left out
  const usable = glyphs.filter((g) => g.ink > 0 && !g.missing);
  if (usable.length) glyphs = usable;
  // the blank may be of any width, the page gives it the room of a char
  if (b.blank) {
    glyphs.push({ ch: b.blank, adv, ink: 0, rgb: [0, 0, 0] });
  }

  const m = {
    adv, lh, glyphs, kind: b.kind, colorCache: {},
    advPx: adv * fontPx, // the real width of a char on the page
  };
  if (b.kind === 'ink') glyphs.sort((p, q) => q.ink - p.ink); // heavy to light

  if (b.kind === 'ink') {
    // for 256 ink levels: the chars that come closest to that level
    const max = glyphs[0].ink || 1;
    m.lut = [];
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let best = Infinity;
      for (const g of glyphs) best = Math.min(best, Math.abs(g.ink / max - t));
      m.lut.push(glyphs
        .filter((g) => Math.abs(g.ink / max - t) <= best + VARIETY * t)
        .map((g) => g.ch));
    }
  }
  return m;
}

// emojis bring their own color: find the ones closest to an image color
function emojiFor(m, paperValue, r, g, b) {
  const cache = m.colorCache[paperValue] || (m.colorCache[paperValue] = new Map());
  const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  let list = cache.get(key);
  if (list) return list;
  let best = Infinity;
  const all = m.glyphs.map((e) => {
    // the emoji as it looks on the paper, see-through parts included
    const on = e.rgb.map((v) => v * e.ink + paperValue * (1 - e.ink));
    const dr = on[0] - r;
    const dg = on[1] - g;
    const db = on[2] - b;
    const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (d < best) best = d;
    return { ch: e.ch, on, d };
  });
  list = all.filter((e) => e.d <= best + 60);
  cache.set(key, list);
  return list;
}

// stable pseudo random number per cell, to mix chars of the same weight
function cellHash(x, y) {
  let h = (x * 73856093) ^ (y * 19349663);
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}

async function setBlock(b) {
  block = b;
  blockSelect.value = b.id;
  if (!measured[b.id]) {
    setStatus('loading font', true);
    try {
      await document.fonts.load(`${FONT_PX}px ${b.font}`, b.chars);
    } catch (err) {
      // measure with whatever font the browser falls back to
    }
    if (!measured[b.id]) measured[b.id] = measureBlock(b);
  }
  if (block !== b) return; // another set was picked while the font loaded
  ramp.textContent = measured[b.id].glyphs.map((g) => g.ch).join('');
  ramp.style.fontFamily = b.font;
  ramp.lang = b.lang;
  // emojis have their own colors, the switch does nothing for them
  colorSwitch.classList.toggle('disabled', b.kind === 'emoji');
  requestRender();
}

//-----------------------------------------------------
// preprocess: bring any upload to a standard size, keep the aspect ratio
function preprocess(img) {
  srcW = img.naturalWidth;
  srcH = img.naturalHeight;
  const long = Math.max(srcW, srcH);
  const target = Math.min(WORK_MAX, Math.max(WORK_MIN, long));
  const k = target / long;
  work.width = Math.max(1, Math.round(srcW * k));
  work.height = Math.max(1, Math.round(srcH * k));
  workCtx.imageSmoothingEnabled = true;
  workCtx.imageSmoothingQuality = 'high';
  workCtx.drawImage(img, 0, 0, work.width, work.height);
  pixels = null;
}

// pixel data of the work image on top of the paper color,
// so transparent areas turn into empty paper
function getPixels(paper) {
  if (pixels && pixels.paper === paper) return pixels.data;
  const tmp = el('canvas', { width: work.width, height: work.height });
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, tmp.width, tmp.height);
  ctx.drawImage(work, 0, 0);
  pixels = { paper, data: ctx.getImageData(0, 0, tmp.width, tmp.height).data };
  return pixels.data;
}

//-----------------------------------------------------
const hex = (v) => Math.min(15, Math.round(v / 17)).toString(16);
const escapeHtml = (s) => s.replace(/[&<>]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]
));

function generateASCII() {
  const m = measured[block.id];
  if (!m || !work.width || !srcW) return;
  const W = work.width;
  const H = work.height;
  const paper = yinFlag ? '#000000' : '#ffffff';
  const ink = yinFlag ? '#ffffff' : '#000000';
  const data = getPixels(paper);
  const emoji = m.kind === 'emoji';
  const colored = colorFlag && !emoji;

  // grid: the long side of the art is `size` lines long. A char cell is
  // m.adv wide and m.lh high, so the picture keeps its shape with any kind
  // of char, and half width chars simply get twice as many per line
  const long = size * m.lh; // in em
  const artW = W >= H ? long : long * W / H;
  const artH = W >= H ? long * H / W : long;
  const cols = Math.max(1, Math.round(artW / m.adv));
  const rows = Math.max(1, Math.round(artH / m.lh));
  const n = cols * rows;

  // average color of the image area behind each char
  const R = new Uint8ClampedArray(n);
  const G = new Uint8ClampedArray(n);
  const B = new Uint8ClampedArray(n);
  const L = new Float32Array(n); // brightness 0..1
  for (let cy = 0; cy < rows; cy++) {
    const y0 = Math.floor(cy * H / rows);
    const y1 = Math.max(y0 + 1, Math.floor((cy + 1) * H / rows));
    for (let cx = 0; cx < cols; cx++) {
      const x0 = Math.floor(cx * W / cols);
      const x1 = Math.max(x0 + 1, Math.floor((cx + 1) * W / cols));
      let r = 0, g = 0, b = 0;
      for (let y = y0; y < y1; y++) {
        let i = (y * W + x0) * 4;
        for (let x = x0; x < x1; x++, i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
      }
      const count = (x1 - x0) * (y1 - y0);
      const c = cy * cols + cx;
      R[c] = r / count;
      G[c] = g / count;
      B[c] = b / count;
      L[c] = (0.299 * R[c] + 0.587 * G[c] + 0.114 * B[c]) / 255;
    }
  }

  // auto levels: stretch the brightness so the whole char ramp is used
  const sorted = Float32Array.from(L).sort();
  let lo = sorted[Math.floor(n * 0.01)];
  let hi = sorted[Math.min(n - 1, Math.floor(n * 0.99))];
  if (hi - lo < 0.1) { lo = 0; hi = 1; } // flat image, leave it alone

  const chars = new Array(n);
  const colors = colored ? new Array(n) : null;
  const paperValue = yinFlag ? 0 : 255;
  // emojis are few and far between in color space, so the color that one
  // emoji misses is handed on to its neighbours (error diffusion)
  const err = emoji ? new Float32Array(n * 3) : null;
  const spread = (c, k, d) => {
    err[c * 3] += d[0] * k;
    err[c * 3 + 1] += d[1] * k;
    err[c * 3 + 2] += d[2] * k;
  };
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const c = cy * cols + cx;
      const pick = cellHash(cx, cy);
      if (emoji) {
        const want = [R[c], G[c], B[c]].map((v, i) => (
          Math.min(255, Math.max(0, Math.round(v + err[c * 3 + i])))
        ));
        const list = emojiFor(m, paperValue, want[0], want[1], want[2]);
        const e = list[pick % list.length];
        chars[c] = e.ch;
        const d = want.map((v, i) => (v - e.on[i]) * DITHER);
        if (cx + 1 < cols) spread(c + 1, 7 / 16, d);
        if (cy + 1 < rows) {
          if (cx > 0) spread(c + cols - 1, 3 / 16, d);
          spread(c + cols, 5 / 16, d);
          if (cx + 1 < cols) spread(c + cols + 1, 1 / 16, d);
        }
      } else {
        const level = Math.min(1, Math.max(0, (L[c] - lo) / (hi - lo)));
        // yang: dark area -> heavy char, yin: bright area -> heavy char
        const list = m.lut[Math.round((yinFlag ? level : 1 - level) * 255)];
        chars[c] = list[pick % list.length];
      }

      if (colored) {
        // on dark paper the char weight already carries the brightness,
        // so lift the ink color, else dark areas get dimmed twice
        const k = yinFlag
          ? Math.pow(255 / Math.max(R[c], G[c], B[c], 1), INK_LIFT)
          : 1;
        colors[c] = '#' + hex(R[c] * k) + hex(G[c] * k) + hex(B[c] * k);
      }
    }
  }

  // put it on the page as text, one span per run of the same color.
  // Blanks get a box of exactly the right width: the blank char is often
  // not in the font of the set, and then every device has its own idea
  // of how wide it is
  const lines = [];
  const html = [];
  const blank = block.blank;
  for (let cy = 0; cy < rows; cy++) {
    const from = cy * cols;
    const row = chars.slice(from, from + cols);
    lines.push(row.join(''));
    let out = '';
    for (let cx = 0; cx < cols;) {
      const start = cx;
      if (row[cx] === blank) {
        while (cx < cols && row[cx] === blank) cx++;
        const width = ((cx - start) * m.advPx).toFixed(2);
        out += `<span class="gap" style="width:${width}px">${blank.repeat(cx - start)}</span>`;
      } else if (colored) {
        const color = colors[from + cx];
        while (cx < cols && colors[from + cx] === color && row[cx] !== blank) cx++;
        out += `<span style="color:${color}">${escapeHtml(row.slice(start, cx).join(''))}</span>`;
      } else {
        while (cx < cols && row[cx] !== blank) cx++;
        out += escapeHtml(row.slice(start, cx).join(''));
      }
    }
    html.push(out);
  }
  art.innerHTML = html.join('\n');

  art.lang = block.lang;
  art.style.fontFamily = block.font;
  art.style.lineHeight = m.lh;
  art.style.background = paper;
  art.style.color = ink;

  // the text to copy: no trailing blanks
  const text = block.blank
    ? lines.map((line) => {
      let end = line.length;
      while (end > 0 && line[end - 1] === block.blank) end--;
      return line.slice(0, end);
    }).join('\n')
    : lines.join('\n');

  result = { text, cols, rows, chars, colors, paper, ink, m, font: block.font };
  fitArt();
  sizeLabel.textContent = `Size: ${cols} x ${rows} chars`;
  setStatus(`${srcW}x${srcH} px -> ${cols}x${rows} chars, ${yinFlag ? 'yin' : 'yang'}`);
}

// the same art, painted on a canvas for the png download
function drawPNG() {
  const { cols, rows, chars, colors, paper, ink, m, font } = result;
  const px = Math.max(8, Math.min(32,
    Math.floor(PNG_MAX / Math.max(cols * m.adv, rows * m.lh))));
  const cw = m.adv * px;
  const ch = m.lh * px;
  const canvas = el('canvas', {
    width: Math.round(cols * cw), height: Math.round(rows * ch),
  });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${px}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const c = cy * cols + cx;
      if (colors) ctx.fillStyle = colors[c];
      ctx.fillText(chars[c], (cx + 0.5) * cw, (cy + 0.5) * ch);
    }
  }
  return canvas;
}

// at most one render per frame, the size slider fires a lot
let renderQueued = false;
function requestRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    generateASCII();
  });
}

//-----------------------------------------------------
function loadImage(src, name, isObjectUrl) {
  setStatus(`reading ${name}`, true);
  const img = new Image();
  img.onload = () => {
    if (isObjectUrl) URL.revokeObjectURL(src);
    if (!img.naturalWidth || !img.naturalHeight) {
      setStatus('this image has no size', true);
      return;
    }
    fileName.textContent = name;
    preprocess(img);
    requestRender();
  };
  img.onerror = () => {
    if (isObjectUrl) URL.revokeObjectURL(src);
    setStatus(`cannot read ${name} as image`, true);
  };
  img.src = src;
}

function loadFile(file) {
  loadImage(URL.createObjectURL(file), file.name, true);
}

// default
function init() {
  loadImage(DEFAULT_IMAGE, DEFAULT_IMAGE, false);
  setBlock(block);
}

init();
