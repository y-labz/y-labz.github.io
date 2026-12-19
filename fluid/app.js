// Draw in a Fluid: SPA topic module.
// Two lattice Boltzmann sandboxes (lbm.js). Strokes you draw become solid
// obstacles; after a while each one shatters into debris particles that
// the flow carries away.
//-----------------------------------------------------
import { LBM } from "./lbm.js";
import { KOFI, THEME_NAMES, THEMES } from "../js/core/retro.js";
import { promptHtml } from "../js/core/desk-frame.js";

export const style = new URL("./style.css", import.meta.url).href;

const fmt = n => Math.round(n).toLocaleString("en-US");
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

function ramp(stops) {
  const lut = new Uint8Array(256 * 3);
  const cs = stops.map(([t, h]) => [t, hex(h)]);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let j = 0;
    while (j < cs.length - 2 && t > cs[j + 1][0]) j++;
    const [ta, ca] = cs[j];
    const [tb, cb] = cs[j + 1];
    const s = Math.min(1, Math.max(0, (t - ta) / (tb - ta)));
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = Math.round(ca[c] + (cb[c] - ca[c]) * s);
  }
  return lut;
}

const mix = (a, b, t) => {
  const ca = hex(a);
  const cb = hex(b);
  return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

const TIMERS = [3, 6, 12, Infinity];
const MAX_PARTICLES = 7000;

const FLUID_FKEYS = [
  ["F1", "Help", "help"],
  ["F2", "Theme", "theme"],
  ["F3", "Shatter", "shatter"],
  ["F4", "CRT", "crt"],
  ["F7", "Reset", "reset"],
  ["F8", "EN/CN", "lang"],
  ["F10", "Home", "home"],
];

const FLUID_TAGLINE_SEGS = [
  ["πάντα ῥεῖ, everything flows.  ·  draw a wall · the flow takes it apart", "dim"],
];

const FLUID_HELP = [
  [["DRAWING", "green"]],
  [["  drag on either canvas  ", "yellow"], ["paint solid walls into the flow", "fg"]],
  [["  melt / shatter         ", "yellow"], ["walls burst into drifting debris", "fg"]],
  [["  Re / Ra button         ", "yellow"], ["tune Reynolds or Rayleigh number", "fg"]],
  [],
  [["FUNCTION KEYS", "green"]],
  [["  F1  Help      ", "cyan"], ["show this help box", "fg"]],
  [["  F2  Theme     ", "cyan"], ["cycle colour palette", "fg"]],
  [["  F3  Shatter   ", "cyan"], ["shatter all drawn walls now", "fg"]],
  [["  F4  CRT       ", "cyan"], ["toggle scanlines and glow", "fg"]],
  [["  F7  Reset     ", "cyan"], ["reset both sandboxes", "fg"]],
  [["  F8  EN/CN     ", "cyan"], ["switch story language", "fg"]],
  [["  F10 Home      ", "cyan"], ["return to topics (cd ..)", "fg"]],
  [],
  [["COMMANDS", "green"]],
  [["  cd ..  home   ", "cyan"], ["return to the homepage", "fg"]],
  [["  shatter reset ", "cyan"], ["control both simulations", "fg"]],
  [["  lang [en|zh]  ", "cyan"], ["switch story language", "fg"]],
  [["  font [n|+|-]  ", "cyan"], ["size 10-32, +, -, or auto", "fg"]],
  [["  theme [name]  ", "cyan"], [THEME_NAMES.join(" | "), "fg"]],
  [["  crt  coffee   ", "cyan"], ["toggle CRT / open ko-fi", "fg"]],
];

const VISIBLE_CMDS = ["help", "cd", "home", "shatter", "reset", "lang", "en", "zh", "font", "theme", "crt", "coffee", "clear"];

const STORY_EN = `
  <p>
    Stir your tea, watch smoke rise from a candle, or look down at clouds
    from a plane window. The same few patterns turn up again and again:
    whirls, plumes, rolls. Fluids are simple to describe and endlessly
    hard to predict, which is why people have stared at them for
    centuries. Leonardo da Vinci filled pages with drawings of eddies
    behind obstacles in a stream. The two boxes beside this story hold two
    of the most famous patterns, and you can poke both.
  </p>

  <h3>the street of whirls</h3>
  <p>
    Put a stick in a slow stream and the water closes smoothly behind it.
    Speed the stream up and something odd happens. The wake starts to
    swing, and whirls peel off, one from the left, one from the right, in
    strict turn. They drift away in two neat rows, like footprints.
  </p>
  <p>
    In 1911 a student in Göttingen, Karl Hiemenz, was trying to measure the
    steady flow past a cylinder in a water channel. It would not hold
    still. He polished the cylinder, he trued the channel, and the flow
    still swung from side to side. A young Hungarian down the corridor,
    <b>Theodore von Kármán</b>, asked him each morning whether the flow was
    steady yet. The answer was always no. So one weekend Kármán did the
    sums. He showed that two rows of whirls are only stable when they are
    staggered, with the rows about 0.28 of a whirl spacing apart. The
    wobble was not the student's fault. The wobble was the answer.
  </p>
  <p>
    The pattern is now the <b>Kármán vortex street</b>. A Frenchman,
    Henri Bénard, had already filmed those whirls in Lyon in 1908 and did
    not care for the name. Kármán, who liked a joke, offered to call it
    “Boulevard d'Henri Bénard” in Paris.
  </p>
  <p>
    Once you know it, you see it everywhere. Wires hum in the wind because
    each whirl gives them a small kick (Strouhal measured the note back in
    1878). Tall chimneys wear spiral fins to break the rhythm before it
    shakes them. From space, clouds behind a lonely island line up in the
    same two rows, each whirl tens of kilometres wide.
  </p>

  <h3>the boiling layer</h3>
  <p>
    Bénard has a pattern of his own. Around 1900, in Paris, he melted a
    film of whale wax about a millimetre thick on a hot metal plate and
    looked down at it. The surface had broken into a honeycomb of small
    six-sided cells, each one a little fountain: warm liquid rising in the
    middle, cooler liquid sinking at the edges.
  </p>
  <p>
    In 1916 Lord Rayleigh explained why a layer heated from below has to
    do this. Warm fluid is lighter and wants to rise, but friction and
    heat leaking away sideways hold it back. One number weighs the two
    sides: the <b>Rayleigh number</b> Ra. Below a threshold the heat just
    creeps through and nothing moves. Above it the layer rolls over. For
    a layer between two frictionless plates, as in the box beside this text,
    his threshold is 27π<sup>4</sup>/4, about 657.5.
  </p>
  <p>
    There is a twist. Forty years later it turned out that Bénard's own
    cells were driven mostly by surface tension, not by buoyancy. Rayleigh
    had solved a slightly different experiment from the one that inspired
    him. The name <b>Rayleigh–Bénard</b> stuck anyway.
  </p>
  <p>
    This one is everywhere too: in a bowl of miso soup, on the grainy
    face of the Sun, where each grain is a convection cell the size of a
    country, and deep inside the Earth, where rock creeps round the same
    loops and carries the continents along. In 1963 Edward Lorenz cut the
    equations for exactly this heated layer down to three and found that
    their solutions never repeat. That was the birth of chaos theory.
  </p>

  <h3>why it is beautiful</h3>
  <p>
    What makes fluids so pleasing is how little they need. Everything
    above follows from one rule, written down by Navier in 1822 and
    Stokes in 1845: a small parcel of fluid is pushed by pressure, dragged
    by its neighbours, and otherwise keeps going. Nobody has yet proved
    that these equations always have a smooth solution. A million-dollar
    prize has been waiting for that proof since 2000.
  </p>
  <p>
    And the details hardly matter. Honey creeping round a pin and air
    rushing round a chimney draw the same picture if one number matches:
    the <b>Reynolds number</b> Re = speed × size / viscosity. Small Re is
    syrup. Large Re is a storm. The street of whirls lives in between.
  </p>

  <h3>how this page does it</h3>
  <p>
    The page does not solve those equations. It uses the <b>lattice
    Boltzmann method</b>, born in the late 1980s, which takes a shortcut
    through the crowd of molecules. Every square of the grid holds nine
    numbers: how much fluid is heading each of nine ways (staying put, the
    four sides, the four diagonals). Each tick, every number hops one
    square in its own direction, and then the nine numbers on a square are
    nudged towards balance. That is all. Do it hundreds of times a second
    and whirls and plumes appear by themselves. A second set of numbers
    carries the heat. When your drawing melts, its squares turn back into
    fluid and leave the green dust behind.
  </p>
  <p class="dim">
    This page is a small 2D cousin of xLB, a thermal lattice Boltzmann
    solver (D3Q19, CUDA, a few GPUs) from 2016 that blew air through a
    ventilated room. Here it all runs on the CPU in your browser.
  </p>
`;

const STORY_ZH = `
  <p>
    攪一攪杯裡的茶，看蠟燭的煙慢慢升起，或者從飛機舷窗往下看雲。同樣的幾種圖案一再出現：旋渦、羽流、對流卷。流體描述起來很簡單，預測起來卻沒有盡頭，所以幾百年來人們一直盯著它看。達·芬奇畫了一頁又一頁溪水繞過障礙物時的旋渦。旁邊兩個方框，是其中最有名的兩種圖案，而且你可以親手去撥弄。
  </p>

  <h3>旋渦之街</h3>
  <p>
    在緩緩的溪流裡插一根木棍，水會在它身後平順地合攏。水流快一點，怪事就來了：尾流開始左右擺動，旋渦一個接一個地脫落，左邊一個，右邊一個，嚴格輪流。它們排成整齊的兩行漂走，像一串腳印。
  </p>
  <p>
    1911 年，哥廷根的學生卡爾·希門茨（Karl Hiemenz）想在水槽裡測量繞過圓柱的定常流動。可水流就是靜不下來。他把圓柱磨了又磨，把水槽校了又校，它還是左右搖擺。隔壁一位年輕的匈牙利人<b>西奧多·馮·卡門</b>每天早上都問他：流動穩住了嗎？回答總是：沒有。於是某個週末，馮·卡門動手算了一遍。他證明：兩行旋渦只有交錯排列才穩定，而且兩行的間距約為同一行裡相鄰旋渦間距的 0.28 倍。擺動不是學生的錯。擺動本身就是答案。
  </p>
  <p>
    這個圖案如今叫作<b>卡門渦街</b>。其實法國人亨利·貝納爾早在 1908 年就在里昂把這些旋渦拍成了電影，他對這個名字並不服氣。愛開玩笑的馮·卡門提議：在巴黎，就叫它「亨利·貝納爾大道」好了。
  </p>
  <p>
    認識了它，你就會到處看見它。風中的電線會嗡嗡作響，因為每個旋渦都輕輕推它一下（斯特勞哈爾早在 1878 年就測過這個音調）。高高的煙囪外面繞著螺旋形的肋片，為的是在節拍把它搖垮之前先把節拍打亂。從太空看，孤島背風一側的雲也排成同樣的兩行，每個旋渦有幾十公里寬。
  </p>

  <h3>沸騰的薄層</h3>
  <p>
    貝納爾也有屬於自己的圖案。1900 年前後，他在巴黎把一層大約一毫米厚的鯨蠟放在熱金屬板上熔化，然後從上往下看。液面裂成了蜂窩一樣的六邊形小格子，每一格都是一座小噴泉：熱的液體從中間升起，涼一些的從邊緣沉下去。
  </p>
  <p>
    1916 年，瑞利勳爵解釋了為什麼從下面加熱的液層非這樣不可。熱的流體更輕，想往上浮；可是黏性和向四周散掉的熱量又把它拖住。有一個數來衡量這兩方的較量，叫<b>瑞利數</b> Ra。低於某個門檻，熱量只是靜靜地傳過去，什麼都不動。超過它，整層流體就翻滾起來。對於夾在兩塊無摩擦平板之間的液層（旁邊的方框正是如此），他算出的門檻是 27π<sup>4</sup>/4，約等於 657.5。
  </p>
  <p>
    故事還有個轉折。四十年後人們才發現，貝納爾當年看到的格子主要是表面張力驅動的，而不是浮力。瑞利解出的，是一個和啟發他的那個實驗略有不同的問題。不過<b>「瑞利–貝納爾」</b>這個名字還是留了下來。
  </p>
  <p>
    這種圖案同樣無處不在：在一碗味噌湯裡；在太陽粒狀的表面上，每一顆「米粒」都是一個有一個國家那麼大的對流胞；也在地球深處，岩石沿著同樣的環路緩緩蠕動，馱著大陸一起走。1963 年，愛德華·洛倫茲把描述這層受熱流體的方程砍到只剩三個，發現它們的解永不重複。混沌理論由此誕生。
  </p>

  <h3>它為什麼美</h3>
  <p>
    流體讓人著迷，是因為它需要的東西太少了。上面的一切都出自同一條規則，由納維在 1822 年、斯托克斯在 1845 年寫下：一小團流體被壓力推著，被鄰居拖著，除此之外就保持原來的運動。至今沒有人能證明這組方程總有光滑的解。一百萬美元的獎金從 2000 年起就在等這個證明。
  </p>
  <p>
    而且細節幾乎無關緊要。蜂蜜慢慢繞過一根針，空氣呼嘯著繞過一座煙囪，只要一個數相同，畫出的就是同一幅圖。這個數叫<b>雷諾數</b> Re = 速度 × 尺寸 / 黏度。Re 小，是糖漿；Re 大，是風暴。渦街就住在兩者之間。
  </p>

  <h3>這個頁面怎麼算</h3>
  <p>
    這個頁面並不去解那組方程。它用的是 1980 年代末誕生的<b>格子玻爾茲曼方法</b>，從分子的人群裡抄了條近路。網格的每個小方格裡存著九個數：流體朝九個方向（原地不動、上下左右、四個對角）各走多少。每一拍，每個數沿自己的方向跳一格，然後同一格裡的九個數被朝著平衡輕輕推一把。就這麼多。每秒做上幾百次，旋渦和羽流就自己長出來了。另一組數用同樣的辦法攜帶熱量。你畫的障礙物融化時，它佔的方格變回流體，留下那些綠色的塵埃。
  </p>
  <p class="dim">
    這個頁面是 xLB 的二維小表親。xLB 是 2016 年的一個熱格子玻爾茲曼求解器（D3Q19、CUDA、幾塊 GPU），用來模擬房間裡的通風氣流。這裡的一切都在你瀏覽器的 CPU 上運行。
  </p>
`;

export function mount(ctx) {
  const {
    el,
    retro,
    signal,
    onCleanup,
    onTheme,
    onBeforeLeave,
    navigate,
    look,
    deskFrame,
    animateBottom,
    entryCommand,
  } = ctx;

  const isTiled = look === "desk" && Boolean(deskFrame);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let currentLang = "en";
  try { if (localStorage.getItem("fluid-lang") === "zh") currentLang = "zh"; } catch (e) { /* ignore */ }

  if (isTiled) {
    el.innerHTML = `
      <div class="fluid-desk-shell">
        <div class="fluid-tiled">
          <div class="fluid-left">
            <section class="panel fluid-sim-panel">
              <div class="panel-head">
                <span class="title-box">channel flow</span>
                <span class="hint-box">draw anywhere</span>
              </div>
              <div class="stage">
                <canvas id="channel"></canvas>
                <span class="hint" id="hint-channel">✎ draw here</span>
              </div>
              <div class="panel-bar">
                <div class="actions main-actions">
                  <button id="ch-shatter" class="primary">shatter</button>
                  <button id="ch-timer" class="toggle">melt 3s</button>
                  <button id="ch-re" class="toggle">Re 300</button>
                  <button id="ch-reset">reset</button>
                </div>
                <p class="meta-line">
                  <span class="legend" id="ch-legend">
                    <span class="c">■ cw</span>
                    <span class="o">■ ccw</span>
                    <span class="g">■ wall</span>
                  </span>
                  <span class="status" id="ch-status"></span>
                </p>
              </div>
            </section>

            <section class="panel fluid-sim-panel">
              <div class="panel-head">
                <span class="title-box">Rayleigh–Bénard</span>
                <span class="hint-box">hot floor, cold lid</span>
              </div>
              <div class="stage">
                <canvas id="convection"></canvas>
                <span class="hint" id="hint-convection">✎ draw here</span>
              </div>
              <div class="panel-bar">
                <div class="actions main-actions">
                  <button id="rb-shatter" class="primary">shatter</button>
                  <button id="rb-timer" class="toggle">melt 3s</button>
                  <button id="rb-ra" class="toggle">Ra 1e6</button>
                  <button id="rb-reset">reset</button>
                </div>
                <p class="meta-line">
                  <span class="legend">
                    <span class="o">■ hot</span>
                    <span class="c">■ cold</span>
                    <span class="g">■ wall</span>
                  </span>
                  <span class="status" id="rb-status"></span>
                </p>
              </div>
            </section>
          </div>

          <section class="panel notes" id="notes">
            <div class="panel-head">
              <span class="title-box" id="notes-title">the story</span>
              <span class="tabs" role="tablist">
                <button id="tab-en" class="tab on" role="tab" aria-selected="true" aria-controls="text-en">EN</button>
                <button id="tab-zh" class="tab" role="tab" aria-selected="false" aria-controls="text-zh">CN</button>
              </span>
            </div>
            <div class="story-body">
              <div id="text-en" lang="en" role="tabpanel">${STORY_EN}</div>
              <div id="text-zh" lang="zh-Hant" role="tabpanel" hidden>${STORY_ZH}</div>
            </div>
          </section>
        </div>

        <div class="fluid-prompt-line" id="fluid-prompt" aria-label="Terminal prompt"></div>
      </div>
    `;
  } else {
    el.innerHTML = `
      <header>
        <h1 id="banner">πάντα ῥεῖ, everything flows.</h1>
        <p class="tagline">draw a wall · the flow takes it apart</p>
      </header>

      <main>
        <section class="panel">
          <h2 class="tui-heading"><span class="title-box">channel flow</span><span class="hint-box">draw anywhere</span></h2>
          <div class="stage">
            <canvas id="channel"></canvas>
            <span class="hint" id="hint-channel">✎ draw here</span>
          </div>
          <div class="actions main-actions">
            <button id="ch-shatter" class="primary">shatter now</button>
            <button id="ch-timer" class="toggle">melt 3s</button>
            <button id="ch-re" class="toggle">Re 300</button>
            <button id="ch-reset">reset</button>
          </div>
          <p class="legend" id="ch-legend">
            <span class="c">■ spins clockwise</span>
            <span class="o">■ spins counter-clockwise</span>
            <span class="g">■ obstacles &amp; debris</span>
          </p>
          <p class="status" id="ch-status"></p>
        </section>

        <section class="panel">
          <h2 class="tui-heading"><span class="title-box">Rayleigh–Bénard</span><span class="hint-box">hot floor, cold lid</span></h2>
          <div class="stage">
            <canvas id="convection"></canvas>
            <span class="hint" id="hint-convection">✎ draw here</span>
          </div>
          <div class="actions main-actions">
            <button id="rb-shatter" class="primary">shatter now</button>
            <button id="rb-timer" class="toggle">melt 3s</button>
            <button id="rb-ra" class="toggle">Ra 1e6</button>
            <button id="rb-reset">reset</button>
          </div>
          <p class="legend">
            <span class="o">■ hot</span>
            <span class="c">■ cold</span>
            <span class="g">■ obstacles &amp; debris</span>
          </p>
          <p class="status" id="rb-status"></p>
        </section>

        <section class="panel notes" id="notes">
          <h2 class="tui-heading">
            <span class="title-box" id="notes-title">the story</span>
            <span class="tabs" role="tablist">
              <button id="tab-en" class="tab on" role="tab" aria-selected="true" aria-controls="text-en">English</button>
              <button id="tab-zh" class="tab" role="tab" aria-selected="false" aria-controls="text-zh">CN</button>
            </span>
          </h2>
          <div id="text-en" lang="en" role="tabpanel">${STORY_EN}</div>
          <div id="text-zh" lang="zh-Hant" role="tabpanel" hidden>${STORY_ZH}</div>
        </section>
      </main>

      <footer><a href="#/">← y-labz</a></footer>
    `;
  }

  const $ = id => el.querySelector("#" + id);
  const C = {
    bg: retro.color("bg"),
    line: retro.color("dim"),
    fg: retro.color("fg"),
    green: retro.color("green"),
    yellow: retro.color("yellow"),
    cyan: retro.color("cold"),
    orange: retro.color("hot"),
  };

  let DIVERGE, GREEN, YELLOW, WALLC;
  function usePalette() {
    C.bg = retro.color("bg");
    C.line = retro.color("dim");
    C.fg = retro.color("fg");
    C.green = retro.color("green");
    C.yellow = retro.color("yellow");
    C.cyan = retro.color("cold");
    C.orange = retro.color("hot");
    DIVERGE = ramp([
      [0, mix(C.cyan, "#FFFFFF", 0.6)],
      [0.15, C.cyan],
      [0.38, mix(C.cyan, C.bg, 0.72)],
      [0.5, C.bg],
      [0.62, mix(C.orange, C.bg, 0.72)],
      [0.85, C.orange],
      [1, mix(C.orange, "#FFFFFF", 0.6)],
    ]);
    GREEN = hex(C.green);
    YELLOW = hex(C.yellow);
    WALLC = hex(C.line);
  }
  usePalette();
  onTheme(usePalette);

  class Sandbox {
    constructor(opts) {
      Object.assign(this, opts);
      this.sim = new LBM(opts.lbm);
      const { nx, ny } = this.sim;
      this.img = new ImageData(nx, ny);
      this.off = document.createElement("canvas");
      this.off.width = nx;
      this.off.height = ny;
      this.octx = this.off.getContext("2d");
      this.ctx = this.canvas.getContext("2d");
      this.stage = this.canvas.parentElement;
      if (!isTiled) {
        this.canvas.style.aspectRatio = `${nx} / ${ny}`;
      }
      this.objects = new Map();
      this.nextId = 1;
      this.particles = [];
      this.timer = 3;
      this.clock = 0;
      this.msPerStep = 1;
      this.stepsPerSec = 0;
      this.visible = true;
      this.v = [0, 0];

      this.resize();
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(isTiled ? this.stage : this.canvas);
      const io = new IntersectionObserver(es => { this.visible = es[0].isIntersecting; });
      io.observe(this.canvas);
      onCleanup(() => { ro.disconnect(); io.disconnect(); });

      this.bindPointer();
      if (this.init) this.init(this);
    }

    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (isTiled && this.stage) {
        const sw = Math.max(1, this.stage.clientWidth);
        const sh = Math.max(1, this.stage.clientHeight);
        const aspect = this.sim.nx / this.sim.ny;
        let dw = sw;
        let dh = sw / aspect;
        if (dh > sh) {
          dh = sh;
          dw = sh * aspect;
        }
        dw = Math.max(1, Math.floor(dw));
        dh = Math.max(1, Math.floor(dh));
        this.canvas.style.width = dw + "px";
        this.canvas.style.height = dh + "px";
        this.canvas.width = Math.max(1, Math.round(dw * dpr));
        this.canvas.height = Math.max(1, Math.round(dh * dpr));
        return;
      }
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      this.canvas.width = Math.max(1, Math.round(w * dpr));
      this.canvas.height = Math.max(1, Math.round(h * dpr));
    }

    toLattice(ev) {
      const r = this.canvas.getBoundingClientRect();
      const { nx, ny } = this.sim;
      return [
        (ev.clientX - r.left) / r.width * nx - 0.5,
        (1 - (ev.clientY - r.top) / r.height) * ny - 0.5,
      ];
    }

    bindPointer() {
      const cv = this.canvas;
      let cur = null;
      let last = null;
      cv.addEventListener("pointerdown", ev => {
        ev.preventDefault();
        cv.setPointerCapture(ev.pointerId);
        this.hint?.classList.add("gone");
        cur = { id: this.nextId++, cells: [], age: 0, drawing: true };
        this.objects.set(cur.id, cur);
        last = this.toLattice(ev);
        this.stamp(cur, last[0], last[1]);
      }, { signal });
      cv.addEventListener("pointermove", ev => {
        if (!cur) return;
        const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
        for (const e of evs.length ? evs : [ev]) {
          const p = this.toLattice(e);
          const d = Math.hypot(p[0] - last[0], p[1] - last[1]);
          const n = Math.max(1, Math.ceil(d / 0.8));
          for (let i = 1; i <= n; i++) {
            this.stamp(cur, last[0] + (p[0] - last[0]) * i / n, last[1] + (p[1] - last[1]) * i / n);
          }
          last = p;
        }
      }, { signal });
      const end = () => {
        if (!cur) return;
        cur.drawing = false;
        if (!cur.cells.length) this.objects.delete(cur.id);
        cur = null;
      };
      cv.addEventListener("pointerup", end, { signal });
      cv.addEventListener("pointercancel", end, { signal });
    }

    stamp(obj, cx, cy) {
      const sim = this.sim;
      const { nx, ny } = sim;
      const r = this.brush;
      for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
        if (y < 1 || y > ny - 2) continue;
        for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
          let xx = x;
          if (sim.kind === "rb") xx = ((x % nx) + nx) % nx;
          else if (x < 3 || x > nx - 4) continue;
          if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
          const k = y * nx + xx;
          if (sim.block(k, obj.id)) obj.cells.push(k);
        }
      }
    }

    addDisc(cx, cy, r) {
      const obj = { id: this.nextId++, cells: [], age: 0, drawing: false, permanent: true };
      const save = this.brush;
      this.brush = r;
      this.stamp(obj, cx, cy);
      this.brush = save;
      this.objects.set(obj.id, obj);
    }

    shatter(obj) {
      const sim = this.sim;
      const nx = sim.nx;
      for (const k of obj.cells) {
        if (sim.owner[k] !== obj.id) continue;
        sim.release(k);
        const x = k % nx;
        const y = (k / nx) | 0;
        for (let i = 0; i < 2; i++) {
          this.particles.push({ x: x + Math.random() - 0.5, y: y + Math.random() - 0.5, age: 0 });
        }
      }
      this.objects.delete(obj.id);
      if (this.particles.length > MAX_PARTICLES) {
        this.particles.splice(0, this.particles.length - MAX_PARTICLES);
      }
    }

    shatterAll() {
      for (const o of [...this.objects.values()]) this.shatter(o);
    }

    reset() {
      this.sim.reset();
      this.objects.clear();
      this.particles.length = 0;
      this.clock = 0;
      if (this.init) this.init(this);
    }

    update(dt, budgetMs) {
      const sim = this.sim;
      const n = Math.max(1, Math.min(12, Math.floor(budgetMs / this.msPerStep)));
      const t0 = performance.now();
      for (let i = 0; i < n; i++) sim.step();
      const ms = (performance.now() - t0) / n;
      this.msPerStep = this.msPerStep * 0.9 + ms * 0.1;
      this.stepsPerSec = this.stepsPerSec * 0.95 + (n / Math.max(dt, 1e-3)) * 0.05;
      if (!sim.healthy()) { this.reset(); return; }

      this.clock += dt;
      for (const o of [...this.objects.values()]) {
        if (o.drawing || o.permanent) continue;
        o.age += dt;
        if (o.age >= this.timer) this.shatter(o);
      }
      this.advect(n, dt);
    }

    advect(n, dt) {
      const sim = this.sim;
      const { nx, ny, solid } = sim;
      const v = this.v;
      const rb = sim.kind === "rb";
      const keep = [];
      for (const p of this.particles) {
        p.age += dt;
        sim.velocityAt(p.x, p.y, v);
        const mx = p.x + v[0] * n * 0.5;
        const my = p.y + v[1] * n * 0.5;
        sim.velocityAt(mx, my, v);
        let x = p.x + v[0] * n;
        let y = p.y + v[1] * n;
        if (y < 0.6) y = 0.6;
        if (y > ny - 1.6) y = ny - 1.6;
        if (rb) x = (x + nx) % nx;
        const k = Math.round(y) * nx + Math.round(rb ? x % nx : Math.min(nx - 1, Math.max(0, x)));
        if (solid[k] !== 3) { p.x = x; p.y = y; }
        if (!rb && p.x > nx - 1.5) continue;
        if (rb && p.age > 90) continue;
        keep.push(p);
      }
      this.particles = keep;
    }

    render() {
      const sim = this.sim;
      const { nx, ny, solid, owner, T } = sim;
      const d = this.img.data;
      const mode = this.view;
      const scale = this.vortScale;
      for (let y = 0; y < ny; y++) {
        const row = (ny - 1 - y) * nx;
        for (let x = 0; x < nx; x++) {
          const k = y * nx + x;
          const o = (row + x) * 4;
          const s = solid[k];
          let c;
          let idx = 0;
          if (s === 3) {
            const obj = this.objects.get(owner[k]);
            let col = GREEN;
            if (obj && !obj.permanent && !obj.drawing && this.timer !== Infinity) {
              const left = this.timer - obj.age;
              if (left < 1.5 && ((left * 8) | 0) % 2 === 0) col = YELLOW;
            }
            d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
            continue;
          }
          if (mode === "temperature") idx = T[k] * 255;
          else if (s) { d[o] = WALLC[0]; d[o + 1] = WALLC[1]; d[o + 2] = WALLC[2]; d[o + 3] = 255; continue; }
          else {
            const kc = y * nx + (x < 1 ? 1 : x > nx - 3 ? nx - 3 : x);
            const w = (y < 2 || y > ny - 3) ? (sim.uy[kc + 1] - sim.uy[kc - 1]) * 0.5 : sim.curl(kc);
            idx = (0.5 + w * scale) * 255;
          }
          idx = idx < 0 ? 0 : idx > 255 ? 255 : idx | 0;
          c = idx * 3;
          d[o] = DIVERGE[c]; d[o + 1] = DIVERGE[c + 1]; d[o + 2] = DIVERGE[c + 2]; d[o + 3] = 255;
        }
      }
      this.octx.putImageData(this.img, 0, 0);
      const c2 = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;
      c2.imageSmoothingEnabled = true;
      c2.imageSmoothingQuality = "high";
      c2.drawImage(this.off, 0, 0, W, H);

      const sx = W / nx;
      const sy = H / ny;
      const sz = Math.max(1.5, sx * 0.55);
      c2.fillStyle = C.green;
      for (const p of this.particles) {
        const a = sim.kind === "rb" ? Math.min(1, (90 - p.age) / 20) : 1;
        c2.globalAlpha = a;
        c2.fillRect((p.x + 0.5) * sx - sz / 2, (ny - 0.5 - p.y) * sy - sz / 2, sz, sz);
      }
      c2.globalAlpha = 1;
    }
  }

  const RE_D = 16;
  const RE_U = 0.1;
  const channel = new Sandbox({
    canvas: $("channel"),
    hint: $("hint-channel"),
    lbm: { kind: "channel", nx: 240, ny: 96, nu: RE_U * RE_D / 300, U0: RE_U },
    brush: 2.2,
    view: "vorticity",
    vortScale: 22,
    init: sb => sb.addDisc(48, 48.6, RE_D / 2),
  });

  const RB_H = 78;
  const RB_GB = 1.2e-4;
  const PR = 0.71;
  const RAS = [1e6, 1e5, 1e4];
  function setRa(sb, Ra) {
    sb.Ra = Ra;
    sb.sim.nu = Math.sqrt(RB_GB * RB_H ** 3 * PR / Ra);
    sb.sim.kappa = sb.sim.nu / PR;
  }
  const convection = new Sandbox({
    canvas: $("convection"),
    hint: $("hint-convection"),
    lbm: { kind: "rb", nx: 160, ny: 80, nu: 0.02, kappa: 0.02 / PR, gbeta: RB_GB },
    brush: 2.2,
    view: "temperature",
  });
  setRa(convection, RAS[0]);

  function wire(sb, prefix) {
    $(prefix + "-shatter").onclick = () => sb.shatterAll();
    $(prefix + "-reset").onclick = () => sb.reset();
    const tb = $(prefix + "-timer");
    const showTimer = () => { tb.textContent = "melt " + (sb.timer === Infinity ? "never" : sb.timer + "s"); };
    tb.onclick = () => { sb.timer = TIMERS[(TIMERS.indexOf(sb.timer) + 1) % TIMERS.length]; showTimer(); };
    showTimer();
  }
  wire(channel, "ch");
  wire(convection, "rb");

  const RES = [100, 200, 300];
  const reBtn = $("ch-re");
  reBtn.onclick = () => {
    const Re = RES[(RES.indexOf(Math.round(RE_U * RE_D / channel.sim.nu)) + 1) % RES.length];
    channel.sim.nu = RE_U * RE_D / Re;
    reBtn.textContent = "Re " + Re;
  };
  const raBtn = $("rb-ra");
  raBtn.onclick = () => {
    setRa(convection, RAS[(RAS.indexOf(convection.Ra) + 1) % RAS.length]);
    raBtn.textContent = "Ra " + convection.Ra.toExponential(0).replace("e+", "e");
  };

  function showLang(lang) {
    currentLang = lang === "zh" ? "zh" : "en";
    for (const l of ["en", "zh"]) {
      const on = l === currentLang;
      const tab = $("tab-" + l);
      $("text-" + l).hidden = !on;
      tab.classList.toggle("on", on);
      tab.setAttribute("aria-selected", on);
    }
    $("notes-title").textContent = "the story";
    try { localStorage.setItem("fluid-lang", currentLang); } catch (e) { /* private mode */ }
  }
  $("tab-en").onclick = () => showLang("en");
  $("tab-zh").onclick = () => showLang("zh");
  showLang(currentLang);

  // ---------- desktop tiled terminal prompt, F-keys, help & auto-type ----------
  if (isTiled) {
    const promptEl = $("fluid-prompt");
    let input = "";
    let hideCursor = false;
    let feedback = "";
    let feedbackColor = "green";
    let feedbackTimer = 0;
    let typingAway = false;
    let userTypedHome = false;
    const timers = new Set();

    onCleanup(() => {
      if (feedbackTimer) clearTimeout(feedbackTimer);
      for (const id of timers) clearTimeout(id);
      timers.clear();
    });

    const renderPrompt = () => {
      if (feedback && !input) {
        promptEl.innerHTML =
          promptHtml("~/fluid", "", { cursor: false }) +
          `<span class="f-${feedbackColor}">${feedback}</span>`;
      } else {
        promptEl.innerHTML = promptHtml("~/fluid", input, { cursor: !hideCursor });
      }
    };

    const flash = (msg, color = "green") => {
      feedback = msg;
      feedbackColor = color;
      if (feedbackTimer) clearTimeout(feedbackTimer);
      renderPrompt();
      feedbackTimer = setTimeout(() => {
        feedback = "";
        if (!signal.aborted) renderPrompt();
      }, 2200);
    };

    const nap = ms => new Promise(resolve => {
      const id = setTimeout(() => {
        timers.delete(id);
        resolve();
      }, ms);
      timers.add(id);
    });

    const runAction = act => {
      if (typingAway) return;
      if (act === "help") {
        deskFrame.showDialog("HELP — /fluid/", FLUID_HELP);
      } else if (act === "theme") {
        retro.nextTheme();
        flash("theme: " + retro.theme, "green");
      } else if (act === "shatter") {
        channel.shatterAll();
        convection.shatterAll();
        flash("shattered all walls", "orange");
      } else if (act === "crt") {
        retro.applyCrt(!retro.crt);
        flash("crt effects " + (retro.crt ? "on" : "off"), "green");
      } else if (act === "reset") {
        channel.reset();
        convection.reset();
        flash("sandboxes reset", "cyan");
      } else if (act === "lang") {
        showLang(currentLang === "en" ? "zh" : "en");
        flash("story: " + (currentLang === "zh" ? "CN" : "EN"), "cyan");
      } else if (act === "home") {
        navigate("");
      }
    };

    const exec = line => {
      const words = line.trim().split(/\s+/);
      const cmd = words[0].toLowerCase();
      const arg = (words[1] || "").toLowerCase();

      if (cmd === "cd" && (!arg || arg === ".." || arg === "~" || arg === "/" || arg === "home")) {
        userTypedHome = true;
        navigate("");
      } else if (cmd === "home" || cmd === "back" || cmd === "exit" || cmd === "q" || cmd === "quit") {
        userTypedHome = true;
        navigate("");
      } else if (cmd === "help" || cmd === "?" || cmd === "man") {
        runAction("help");
      } else if (cmd === "shatter" || cmd === "melt") {
        runAction("shatter");
      } else if (cmd === "reset") {
        runAction("reset");
      } else if (cmd === "lang") {
        if (arg === "zh" || arg === "en") showLang(arg);
        else showLang(currentLang === "en" ? "zh" : "en");
        flash("story: " + (currentLang === "zh" ? "CN" : "EN"), "cyan");
      } else if (cmd === "zh" || cmd === "en") {
        showLang(cmd);
        flash("story: " + (currentLang === "zh" ? "CN" : "EN"), "cyan");
      } else if (cmd === "theme" || cmd === "themes") {
        if (!arg) {
          runAction("theme");
        } else if (THEMES[arg]) {
          retro.applyTheme(arg);
          flash("theme: " + retro.theme, "green");
        } else {
          flash("theme: " + THEME_NAMES.join(" | "), "red");
        }
      } else if (cmd === "font" || cmd === "fontsize" || cmd === "fs") {
        if (!arg) {
          const mode = retro.fontSize === null ? "auto" : "custom";
          flash(`font: ${deskFrame.fs}px (${mode}) — try 'font 14', '+', '-', or 'auto'`, "cyan");
        } else {
          const res = retro.setFontSize(arg);
          if (!res.ok) flash("font: use 10-32, +, -, or auto", "red");
          else flash(`font size: ${res.fs}px${res.mode === "auto" ? " (auto)" : ""}`, "green");
        }
      } else if (cmd === "crt") {
        runAction("crt");
      } else if (cmd === "coffee" || cmd === "kofi") {
        window.open(KOFI, "_blank", "noopener");
        flash("opening ko-fi.com/ylabz ...", "magenta");
      } else if (cmd === "clear" || cmd === "cls") {
        feedback = "";
        renderPrompt();
      } else if (cmd === "pwd") {
        flash("/topics/fluid", "fg");
      } else if (cmd === "ls") {
        flash("channel.lbm  convection.lbm  story.md  ..", "cyan");
      } else if (cmd === "whoami") {
        flash("guest (fluid curious)", "fg");
      } else {
        flash("sh: " + words[0] + ": command not found. try 'help' or 'cd ..'", "red");
      }
    };

    const complete = () => {
      if (!input) return;
      const hits = VISIBLE_CMDS.filter(c => c.startsWith(input.toLowerCase()));
      if (hits.length === 1) {
        input = hits[0] + (hits[0] === "cd" || hits[0] === "theme" || hits[0] === "lang" || hits[0] === "font" ? " " : "");
      } else if (hits.length > 1) {
        let common = hits[0];
        for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
        input = common;
        flash(hits.join("  "), "dim");
      }
    };

    onBeforeLeave(async (targetRoute) => {
      if (!targetRoute || targetRoute.kind !== "home") return;
      typingAway = true;
      feedback = "";

      if (userTypedHome || reducedMotion) {
        input = input || "cd ..";
        hideCursor = true;
        renderPrompt();
        return;
      }

      const cmd = "cd ..";
      input = "";
      hideCursor = false;
      renderPrompt();
      for (let k = 1; k <= cmd.length; k++) {
        if (signal.aborted) return;
        input = cmd.slice(0, k);
        renderPrompt();
        await nap(32);
      }
      hideCursor = true;
      renderPrompt();
      await nap(70);
    });

    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (typingAway) { e.preventDefault(); return; }
      if (deskFrame.isDialogOpen()) {
        e.preventDefault();
        deskFrame.hideDialog({ notify: true });
        return;
      }
      const fkey = FLUID_FKEYS.find(f => f[0] === e.key);
      if (fkey) {
        e.preventDefault();
        runAction(fkey[2]);
        return;
      }
      const k = e.key;
      if (k === "Enter") {
        const line = input.trim();
        input = "";
        feedback = "";
        if (line) exec(line);
        renderPrompt();
        e.preventDefault();
      } else if (k === "Backspace") {
        input = input.slice(0, -1);
        feedback = "";
        renderPrompt();
        e.preventDefault();
      } else if (k === "Escape") {
        input = "";
        feedback = "";
        renderPrompt();
        e.preventDefault();
      } else if (k === "Tab") {
        complete();
        renderPrompt();
        e.preventDefault();
      } else if (k.length === 1 && input.length < 70) {
        input += k;
        feedback = "";
        renderPrompt();
        e.preventDefault();
      }
    };

    document.addEventListener("keydown", onKey, { signal });

    deskFrame.setBottom({
      hintSegs: FLUID_TAGLINE_SEGS,
      fkeys: FLUID_FKEYS,
      onAction: runAction,
      animate: animateBottom,
    });
    renderPrompt();
  }

  const stCh = $("ch-status");
  const stRb = $("rb-status");
  let last = performance.now();
  let statusAt = 0;
  let rafId = 0;

  function frame(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const live = [channel, convection].filter(s => s.visible && !document.hidden);
    const budget = live.length > 1 ? 6 : 10;
    for (const sb of live) { sb.update(dt, budget); sb.render(); }
    if (now - statusAt > 400) {
      statusAt = now;
      const pump = channel.sim.pump;
      stCh.textContent = isTiled
        ? `Re ${Math.round(RE_U * RE_D / channel.sim.nu)}` +
          (pump < 0.9 ? ` · ${Math.round(pump * 100)}%` : "") +
          ` · ${fmt(channel.particles.length)} pts · ${fmt(channel.stepsPerSec)}/s`
        : `Re ${Math.round(RE_U * RE_D / channel.sim.nu)} · ` +
          (pump < 0.9 ? `pump ${Math.round(pump * 100)}% · ` : "") +
          `${fmt(channel.particles.length)} debris · ${fmt(channel.stepsPerSec)} steps/s`;
      stRb.textContent = isTiled
        ? `Ra ${convection.Ra.toExponential(0).replace("e+", "e")} · ${fmt(convection.particles.length)} pts · ${fmt(convection.stepsPerSec)}/s`
        : `Ra ${convection.Ra.toExponential(0).replace("e+", "e")} · Pr ${PR} · ` +
          `${fmt(convection.particles.length)} debris · ${fmt(convection.stepsPerSec)} steps/s`;
    }
    rafId = requestAnimationFrame(frame);
  }

  channel.render();
  convection.render();
  rafId = requestAnimationFrame(frame);
  onCleanup(() => cancelAnimationFrame(rafId));
}
