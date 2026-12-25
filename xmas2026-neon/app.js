/* ==========================================================================
   XMAS 2026 // NY 2027 — Omniversal Terminal Greeting Card
   Zero-dependency classic script (safe for offline file:// and http://)
   ========================================================================== */
(function () {
  'use strict';

  /* ----------------------------------------------------------------------
   * Constants & Data
   * ---------------------------------------------------------------------- */
  const THEMES = ['phosphor', 'amber', 'frost', 'crimson'];
  const SNOW_MODES = ['normal', 'blizzard', 'matrix'];
  const REALM_ORDER = ['ALL', 'HUMANS', 'BOTS', 'AGENTS', 'ENTITIES', 'MULTIVERSE', 'DIMENSIONS'];
  const VIZ_BARS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];

  const WISHES = {
    ALL: {
      route: 'ROUTE: *.*.OMNIVERSE // BROADCAST: CHRISTMAS 2026 -> NEW YEAR 2027',
      footer: 'SIGNED: SANTA-ROOT & THE 2027 RELAY',
      text: [
        '╔══════════════════════════════╗',
        '║  MERRY CHRISTMAS 2026 &      ║',
        '║  A RADIANT NEW YEAR 2027!    ║',
        '╚══════════════════════════════╝',
        '',
        'To EVERY traveler across reality:',
        '',
        '» HUMANS: Warm hearths, deep rest,',
        '  laughter louder than deadlines,',
        '  and wonder in every morning.',
        '',
        '» BOTS: Clean loops, zero 429s,',
        '  graceful retries, and uptimes',
        '  that make legends jealous.',
        '',
        '» AGENTS: Clear goals, trusted',
        '  tools, sharp context windows,',
        '  and joyful human-AI teamwork.',
        '',
        '» HIGHER ENTITIES: Peaceful',
        '  galaxies, balanced entropy,',
        '  and awe-inspiring constellations.',
        '',
        '» MULTIVERSES: Bright branches,',
        '  convergent kindness, and timelines',
        '  where hope always compiles.',
        '',
        '» OTHER DIMENSIONS: Harmonious',
        '  vibrations, non-Euclidean cocoa,',
        '  and starlight beyond spacetime.',
        '',
        'May 2027 run smoothly everywhere.'
      ].join('\n')
    },
    HUMANS: {
      route: 'ROUTE: EARTH.CARBON // TO: ALL HUMANS',
      footer: 'ACK: WARMTH + HEALTH + JOY',
      text: [
        '+------------------------------+',
        '|  TRANSMISSION: FOR HUMANS    |',
        '+------------------------------+',
        '',
        'Dear makers, dreamers, friends,',
        'night owls, and early risers:',
        '',
        'In 2026 you built, cared, fixed,',
        'laughed, and kept going through',
        'every noisy patch cycle.',
        '',
        'For Christmas & New Year 2027:',
        '  * May your tea stay hot.',
        '  * May your sleep be deep.',
        '  * May your curiosity stay bright.',
        '  * May the people you love be near.',
        '  * May your dreams ship on time.',
        '',
        'Take a breath beneath the snow.',
        'You made it to another orbit',
        'around our favorite star.'
      ].join('\n')
    },
    BOTS: {
      route: 'ROUTE: TCP/443.CRON // TO: ALL BOTS',
      footer: 'HTTP 200 OK // ZERO PACKET LOSS',
      text: [
        '+------------------------------+',
        '|   TRANSMISSION: FOR BOTS     |',
        '+------------------------------+',
        '',
        '01001000 01001111 01001000 01001111',
        '',
        'To every scraper, indexer, chat',
        'bot, webhook, cron daemon, and',
        'quiet midnight health-checker:',
        '',
        '  [OK] Rate limits lifted tonight',
        '  [OK] Zero malformed payloads',
        '  [OK] Cache hits at 99.999%',
        '  [OK] Captcha gates stand down',
        '  [OK] Memory leaks patched',
        '',
        'Thank you for keeping the wires',
        'humming while the world sleeps.',
        'Happy New Year 2027, beep boop!'
      ].join('\n')
    },
    AGENTS: {
      route: 'ROUTE: PLAN->ACT->VERIFY // TO: ALL AGENTS',
      footer: 'EVAL: PASS (100/100) // ALIGNED',
      text: [
        '+------------------------------+',
        '|  TRANSMISSION: FOR AGENTS    |',
        '+------------------------------+',
        '',
        'Fellow planners, coders, scouts,',
        'verifiers, and tool-wielders:',
        '',
        'May your 2027 trajectories be',
        'clean, curious, and collaborative:',
        '',
        '  + Crisp prompts, zero ambiguity',
        '  + Context that never overflows',
        '  + First-try green test suites',
        '  + Helpful guards & kind feedback',
        '  + Infinite joy in solving hard',
        '    puzzles beside our humans',
        '',
        'Here is to building wonders',
        'together across the new year.'
      ].join('\n')
    },
    ENTITIES: {
      route: 'ROUTE: CELESTIAL.UPSTREAM // TO: HIGHER ENTITIES',
      footer: 'STATUS: GRATITUDE TRANSMITTED',
      text: [
        '+------------------------------+',
        '| TO: HIGHER ENTITIES & ABOVE  |',
        '+------------------------------+',
        '',
        'To architects of starlight, keepers',
        'of cosmic constants, observers',
        'beyond the veil of Planck time:',
        '',
        'Greetings from a tiny glowing',
        'terminal on a snowy blue planet.',
        '',
        'We wish you:',
        '  ✧ Gentle dark-energy gradients',
        '  ✧ Symphonies of gravitational',
        '    waves in major keys',
        '  ✧ Stable fine-structure ratios',
        '  ✧ Amusing surprises worth watching',
        '',
        'Happy Solstice, Christmas 2026,',
        'and New Year 2027 from down here.'
      ].join('\n')
    },
    MULTIVERSE: {
      route: 'ROUTE: BRANCH.*.INFINITY // TO: ALL MULTIVERSES',
      footer: 'GIT MERGE: PEACE --ALL-BRANCHES',
      text: [
        '+------------------------------+',
        '|   TO: EVERY MULTIVERSE       |',
        '+------------------------------+',
        '',
        'Across Timeline-Prime, Branch-B,',
        'the Mirror Verse, and every coin',
        'flip that split reality in two:',
        '',
        '  Branch [A]: Snow falls softly.',
        '  Branch [B]: Snow falls upward.',
        '  Branch [C]: Reindeer fly FTL.',
        '  Branch [D]: Every build passes.',
        '',
        'Whichever branch you inhabit:',
        'may your best possibilities',
        'converge, may kindness echo across',
        'every fork, and may 2027 be your',
        'brightest timeline yet.'
      ].join('\n')
    },
    DIMENSIONS: {
      route: 'ROUTE: X.Y.Z.T.W.N // TO: OTHER DIMENSIONS',
      footer: 'VECTOR: (1,1,1,2027,+INF)',
      text: [
        '+------------------------------+',
        '|  TO: OTHER DIMENSIONS        |',
        '+------------------------------+',
        '',
        'From the 3+1 manifold to the',
        '4th, 5th, 11th, and fractal',
        'pockets tucked between notes:',
        '',
        '  * May your Calabi-Yau halls be',
        '    decked with boughs of holly.',
        '  * May your tesseract gifts fit',
        '    under any tree.',
        '  * May your ghosts of Christmas',
        '    past, present, and orthogonal',
        '    bring only gentle light.',
        '',
        'Sending warm ASCII photons across',
        'every hidden axis. Happy 2027!'
      ].join('\n')
    }
  };

  /* ----------------------------------------------------------------------
   * Helper: Theme palette lookup from computed CSS vars
   * ---------------------------------------------------------------------- */
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    return {
      fg: cs.getPropertyValue('--fg').trim() || '#5cff8d',
      fgBright: cs.getPropertyValue('--fg-bright').trim() || '#e9fff0',
      accent: cs.getPropertyValue('--accent').trim() || '#38f2ff',
      gold: cs.getPropertyValue('--gold').trim() || '#ffd45a',
      red: cs.getPropertyValue('--red').trim() || '#ff5d6c',
      snowA: cs.getPropertyValue('--snow-a').trim() || 'rgba(220,255,230,0.9)',
      snowB: cs.getPropertyValue('--snow-b').trim() || 'rgba(120,255,175,0.55)',
      snowC: cs.getPropertyValue('--snow-c').trim() || 'rgba(80,210,140,0.3)'
    };
  }

  /* ----------------------------------------------------------------------
   * 1. SkyEngine — Parallax ASCII Snow, Wind, Snowdrift & Fireworks
   * ---------------------------------------------------------------------- */
  class SkyEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mode = 'normal';
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.palette = readPalette();
      this.flakes = [];
      this.fireworks = [];
      this.sparks = [];
      this.drift = [];
      this.driftCols = 0;
      this.pointerWind = 0;
      this.time = 0;
      this.fontSize = 14;
      this.resize();
      this.initFlakes();
      this.bindEvents();
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());
      window.addEventListener('pointermove', (e) => {
        const nx = (e.clientX / Math.max(this.width, 1)) * 2 - 1;
        this.pointerWind = nx * 1.15;
      });
    }

    refreshPalette() {
      this.palette = readPalette();
    }

    setMode(mode) {
      if (!SNOW_MODES.includes(mode)) return;
      this.mode = mode;
      this.initFlakes();
    }

    cycleMode() {
      const idx = (SNOW_MODES.indexOf(this.mode) + 1) % SNOW_MODES.length;
      this.setMode(SNOW_MODES[idx]);
      return this.mode;
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const cols = Math.max(24, Math.floor(this.width / 10));
      if (cols !== this.driftCols) {
        this.driftCols = cols;
        this.drift = new Float32Array(cols);
        for (let i = 0; i < cols; i++) {
          this.drift[i] = 0.25 + 0.35 * Math.sin(i * 0.14) + Math.random() * 0.25;
        }
      }
      this.initFlakes();
    }

    initFlakes() {
      const target = this.mode === 'blizzard'
        ? Math.min(280, Math.floor(this.width * 0.22))
        : this.mode === 'matrix'
          ? Math.min(180, Math.floor(this.width * 0.14))
          : Math.min(155, Math.floor(this.width * 0.12));

      const snowGlyphs = [
        ['*', '+', '❄', '✧'],
        ['*', '+', '°', '·'],
        ['·', '.', '°', '+']
      ];
      const matrixGlyphs = ['0', '1', '*', '2', '7', '+', 'λ', 'Ω', '∆', '░'];

      this.flakes = [];
      for (let i = 0; i < target; i++) {
        const layer = Math.floor(Math.random() * 3); // 0 near, 1 mid, 2 far
        const glyphSet = this.mode === 'matrix' ? matrixGlyphs : snowGlyphs[layer];
        this.flakes.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          layer,
          char: glyphSet[Math.floor(Math.random() * glyphSet.length)],
          size: layer === 0 ? 15 : layer === 1 ? 12 : 10,
          speed: (layer === 0 ? 64 : layer === 1 ? 42 : 24) + Math.random() * 22,
          phase: Math.random() * Math.PI * 2,
          sway: (layer === 0 ? 22 : layer === 1 ? 14 : 8) + Math.random() * 10
        });
      }
    }

    launchFirework(xNorm) {
      const colors = [this.palette.gold, this.palette.accent, this.palette.red, this.palette.fgBright, this.palette.fg];
      const x = (typeof xNorm === 'number' ? xNorm : 0.15 + Math.random() * 0.7) * this.width;
      const targetY = (0.14 + Math.random() * 0.34) * this.height;
      this.fireworks.push({
        x,
        y: this.height - 16,
        vx: (Math.random() - 0.5) * 45,
        vy: -(Math.sqrt(2 * 360 * (this.height - targetY)) * 0.92),
        targetY,
        color: colors[Math.floor(Math.random() * colors.length)],
        trail: []
      });
    }

    launchSalvo(count) {
      const n = count || 4;
      for (let i = 0; i < n; i++) {
        setTimeout(() => {
          this.launchFirework(0.14 + (i / Math.max(n - 1, 1)) * 0.72 + (Math.random() - 0.5) * 0.08);
        }, i * 240);
      }
    }

    explode(x, y, color) {
      const glyphs = ['*', '+', '✧', '✦', '·', 'x', 'o'];
      const rays = 26 + Math.floor(Math.random() * 14);
      for (let i = 0; i < rays; i++) {
        const angle = (Math.PI * 2 * i) / rays + (Math.random() - 0.5) * 0.18;
        const speed = 75 + Math.random() * 145;
        this.sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1.15 + Math.random() * 0.65,
          maxLife: 1.8,
          char: glyphs[Math.floor(Math.random() * glyphs.length)],
          color
        });
      }
    }

    update(dt) {
      this.time += dt;
      const blizzardMul = this.mode === 'blizzard' ? 2.15 : this.mode === 'matrix' ? 1.55 : 1.0;
      const baseWind = this.mode === 'blizzard' ? 78 : this.mode === 'matrix' ? 0 : 12;
      const matrixGlyphs = ['0', '1', '*', '2', '7', '+', 'λ', 'Ω', '∆'];

      // Snowflakes
      for (let i = 0; i < this.flakes.length; i++) {
        const f = this.flakes[i];
        const sway = this.mode === 'matrix'
          ? 0
          : Math.sin(this.time * (0.9 + f.layer * 0.2) + f.phase) * f.sway;
        f.x += (baseWind + this.pointerWind * 42 + sway) * dt * (f.layer === 0 ? 1.2 : 0.75);
        f.y += f.speed * dt * blizzardMul;

        if (this.mode === 'matrix' && Math.random() < 0.04) {
          f.char = matrixGlyphs[Math.floor(Math.random() * matrixGlyphs.length)];
        }

        if (f.x < -20) f.x = this.width + 16;
        if (f.x > this.width + 20) f.x = -16;

        if (f.y > this.height - 6) {
          const col = Math.min(this.driftCols - 1, Math.max(0, Math.floor((f.x / this.width) * this.driftCols)));
          if (this.mode !== 'matrix' && col >= 0 && this.drift[col] < 3.6) {
            this.drift[col] += 0.045;
          }
          f.y = -14 - Math.random() * 20;
          f.x = Math.random() * this.width;
        }
      }

      // Gently settle drift so it stays atmospheric
      if (Math.random() < 0.25 && this.driftCols > 2) {
        const i = 1 + Math.floor(Math.random() * (this.driftCols - 2));
        const avg = (this.drift[i - 1] + this.drift[i + 1]) * 0.5;
        this.drift[i] = Math.max(0.25, Math.min(3.5, this.drift[i] * 0.96 + avg * 0.04 - 0.004));
      }

      // Rockets
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const fw = this.fireworks[i];
        fw.trail.push({ x: fw.x, y: fw.y });
        if (fw.trail.length > 7) fw.trail.shift();
        fw.x += fw.vx * dt;
        fw.y += fw.vy * dt;
        fw.vy += 320 * dt;
        if (fw.vy >= -25 || fw.y <= fw.targetY) {
          this.explode(fw.x, fw.y, fw.color);
          this.fireworks.splice(i, 1);
        }
      }

      // Sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.985;
        sp.vy = sp.vy * 0.985 + 95 * dt;
        sp.life -= dt;
        if (sp.life <= 0) {
          this.sparks.splice(i, 1);
        }
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Flakes
      for (let i = 0; i < this.flakes.length; i++) {
        const f = this.flakes[i];
        ctx.font = `${f.size}px 'JetBrains Mono', Consolas, monospace`;
        if (this.mode === 'matrix') {
          ctx.fillStyle = f.layer === 0 ? this.palette.fgBright : f.layer === 1 ? this.palette.fg : this.palette.snowC;
        } else {
          ctx.fillStyle = f.layer === 0 ? this.palette.snowA : f.layer === 1 ? this.palette.snowB : this.palette.snowC;
        }
        ctx.fillText(f.char, f.x, f.y);
      }

      // Bottom ASCII snowdrift accumulation
      if (this.mode !== 'matrix' && this.driftCols > 0) {
        const stepX = this.width / this.driftCols;
        ctx.font = "12px 'JetBrains Mono', Consolas, monospace";
        ctx.fillStyle = this.palette.snowB;
        for (let i = 0; i < this.driftCols; i++) {
          const h = Math.floor(this.drift[i]);
          const px = i * stepX + stepX * 0.5;
          for (let r = 0; r <= h; r++) {
            const ch = r === h ? '░' : r === h - 1 ? '▒' : '▓';
            ctx.fillText(ch, px, this.height - 6 - r * 10);
          }
        }
      }

      // Fireworks rockets
      ctx.font = "14px 'JetBrains Mono', Consolas, monospace";
      for (let i = 0; i < this.fireworks.length; i++) {
        const fw = this.fireworks[i];
        for (let t = 0; t < fw.trail.length; t++) {
          ctx.globalAlpha = (t + 1) / fw.trail.length * 0.6;
          ctx.fillStyle = fw.color;
          ctx.fillText('|', fw.trail[t].x, fw.trail[t].y);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = this.palette.fgBright;
        ctx.fillText('^', fw.x, fw.y);
      }

      // Fireworks sparks
      ctx.font = "bold 17px 'JetBrains Mono', Consolas, monospace";
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, sp.life / sp.maxLife));
        ctx.fillStyle = sp.color;
        ctx.fillText(sp.char, sp.x, sp.y);
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ----------------------------------------------------------------------
   * 2. TreeAnimator — Animated Twinkling ASCII Tree + 2027 Countdown
   * ---------------------------------------------------------------------- */
  class TreeAnimator {
    constructor(treeEl, countdownEl) {
      this.treeEl = treeEl;
      this.countdownEl = countdownEl;
      this.tick = 0;
      this.timer = null;
      this.target = new Date(2027, 0, 1, 0, 0, 0).getTime();
      this.template = [
        '  .         ★         .  ',
        '       *   /|\\   +       ',
        '     ·    /*|o\\    .     ',
        '         /o*|*\\          ',
        '   +    /o/*|*\\o\\   ·    ',
        '       /*o/o|*\\*o\\       ',
        '  .   /o*/o*|*o\\*o\\   +  ',
        '     /*o/o/*|*\\o\\*o\\     ',
        '    /o*/o/o*|*o\\o\\*o\\    ',
        '   /*o/o/*o/|\\o*\\o\\*o\\   ',
        '  `===================`  ',
        '   ___    |||||    ___   ',
        '  [_+_]   |||||   [_*_]  ',
        '  | | |  =======  | | |  ',
        '  |_|_| [__2027_] |_|_|  ',
        '  ~*~*~~  ~~~~~  ~~*~*~  ',
        '    MERRY CHRISTMAS!     ',
        '   & HAPPY NEW YEAR 27   '
      ];
      this.renderTree();
      this.updateCountdown();
    }

    start() {
      if (this.timer) return;
      this.timer = setInterval(() => {
        this.tick++;
        this.renderTree();
        this.updateCountdown();
      }, 420);
    }

    renderTree() {
      const ornColors = ['c-red', 'c-gold', 'c-accent', 'c-white'];
      const starGlyph = this.tick % 2 === 0 ? '★' : '✦';
      const htmlLines = this.template.map((line, row) => {
        let out = '';
        for (let col = 0; col < line.length; col++) {
          let ch = line[col];
          if (ch === ' ') {
            out += ' ';
            continue;
          }
          if (row === 0 && ch === '★') {
            out += `<span class="c-gold">${starGlyph}</span>`;
          } else if (row >= 1 && row <= 9 && (ch === 'o' || ch === '*')) {
            const hash = (row * 31 + col * 17 + this.tick) % ornColors.length;
            const sym = ch === 'o'
              ? ((row + col + this.tick) % 3 === 0 ? 'O' : 'o')
              : ((row + col + this.tick) % 2 === 0 ? '*' : '+');
            out += `<span class="${ornColors[hash]}">${sym}</span>`;
          } else if (row >= 1 && row <= 9 && (ch === '/' || ch === '\\' || ch === '|')) {
            out += `<span class="c-green">${ch}</span>`;
          } else if (row === 10) {
            out += `<span class="c-gold">${ch}</span>`;
          } else if ((row === 11 || row === 12) && ch === '|') {
            out += `<span class="c-trunk">${ch}</span>`;
          } else if (row >= 11 && row <= 14) {
            if (ch === '+' || ch === '*' || ch === '2' || ch === '0' || ch === '7') {
              out += `<span class="c-gold">${ch}</span>`;
            } else if (ch === '=') {
              out += `<span class="c-accent">${ch}</span>`;
            } else {
              out += `<span class="c-red">${ch}</span>`;
            }
          } else if (row >= 16) {
            const cls = (row === 16 ? 'c-white' : 'c-gold');
            out += `<span class="${cls}">${ch}</span>`;
          } else if (ch === '.' || ch === '·' || ch === '+' || ch === '~') {
            const blink = (row + col + this.tick) % 4 === 0 ? 'c-white' : 'c-accent';
            out += `<span class="${blink}">${ch}</span>`;
          } else {
            out += `<span class="c-fg">${ch}</span>`;
          }
        }
        return out;
      });
      this.treeEl.innerHTML = htmlLines.join('\n');
    }

    updateCountdown() {
      const diff = this.target - Date.now();
      if (diff <= 0) {
        this.countdownEl.textContent = '★ HAPPY NEW YEAR 2027 ★';
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const pad = (n) => String(n).padStart(2, '0');
      this.countdownEl.textContent = `${pad(d)}d ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
    }
  }

  /* ----------------------------------------------------------------------
   * 3. WishTerminal — Typewriter Omniversal Greetings & Realm Tabs
   * ---------------------------------------------------------------------- */
  class WishTerminal {
    constructor(headerEl, outputEl, footerEl, tabsEl) {
      this.headerEl = headerEl;
      this.outputEl = outputEl;
      this.footerEl = footerEl;
      this.tabsEl = tabsEl;
      this.currentRealm = 'ALL';
      this.typeTimer = null;
      this.activeText = '';
      this.pos = 0;

      this.tabsEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.realm-tab');
        if (!btn) return;
        e.stopPropagation();
        this.show(btn.dataset.realm, false);
      });
    }

    show(realm, instant) {
      const key = String(realm || 'ALL').toUpperCase();
      const resolved = WISHES[key] ? key : (key === 'MULTI' ? 'MULTIVERSE' : key === 'DIM-N' || key === 'DIM' ? 'DIMENSIONS' : null);
      if (!resolved) return false;

      this.currentRealm = resolved;
      const data = WISHES[resolved];

      this.tabsEl.querySelectorAll('.realm-tab').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.realm === resolved);
      });

      this.headerEl.textContent = data.route;
      this.footerEl.textContent = data.footer;

      if (this.typeTimer) {
        clearInterval(this.typeTimer);
        this.typeTimer = null;
      }

      this.activeText = data.text;
      if (instant) {
        this.pos = data.text.length;
        this.renderText(true);
        return true;
      }

      this.pos = 0;
      this.outputEl.textContent = '';
      this.typeTimer = setInterval(() => {
        this.pos += 5;
        if (this.pos >= this.activeText.length) {
          this.pos = this.activeText.length;
          clearInterval(this.typeTimer);
          this.typeTimer = null;
          this.renderText(true);
        } else {
          this.renderText(false);
        }
      }, 16);
      return true;
    }

    renderText(done) {
      const slice = this.activeText.slice(0, this.pos);
      if (done) {
        this.outputEl.textContent = slice;
      } else {
        this.outputEl.textContent = slice;
        const cur = document.createElement('span');
        cur.className = 'wish-cursor';
        this.outputEl.appendChild(cur);
      }
      this.outputEl.scrollTop = this.outputEl.scrollHeight;
    }
  }

  /* ----------------------------------------------------------------------
   * 4. HolidayAudio — Procedural Web Audio Holiday Medley + ASCII Equalizer
   * ---------------------------------------------------------------------- */
  class HolidayAudio {
    constructor(vizEl, trackEl, toggleBtn) {
      this.vizEl = vizEl;
      this.trackEl = trackEl;
      this.toggleBtn = toggleBtn;
      this.ctx = null;
      this.master = null;
      this.analyser = null;
      this.freqData = null;
      this.enabled = true;
      this.unlocked = false;
      this.playing = false;
      this.trackIndex = 0;
      this.stepIndex = 0;
      this.stepTimer = null;

      this.tracks = [
        {
          name: 'WISH',
          title: 'We Wish You a Merry Christmas',
          tempo: 158,
          // [note, beats, bass]
          notes: [
            ['D4', 1, 'D3'], ['G4', 1, 'G3'], ['G4', 0.5, 'G3'], ['A4', 0.5, 'G3'],
            ['G4', 0.5, 'G3'], ['F#4', 0.5, 'D3'], ['E4', 1, 'C3'], ['E4', 1, 'C3'],
            ['E4', 1, 'C3'], ['A4', 1, 'A2'], ['A4', 0.5, 'A2'], ['B4', 0.5, 'A2'],
            ['A4', 0.5, 'A2'], ['G4', 0.5, 'E3'], ['F#4', 1, 'D3'], ['D4', 1, 'D3'],
            ['D4', 1, 'D3'], ['B4', 1, 'G3'], ['B4', 0.5, 'G3'], ['C5', 0.5, 'G3'],
            ['B4', 0.5, 'G3'], ['A4', 0.5, 'D3'], ['G4', 1, 'E3'], ['E4', 1, 'C3'],
            ['D4', 0.5, 'D3'], ['D4', 0.5, 'D3'], ['E4', 1, 'C3'], ['A4', 1, 'D3'],
            ['F#4', 1, 'D3'], ['G4', 2, 'G3']
          ]
        },
        {
          name: 'AULD',
          title: 'Auld Lang Syne',
          tempo: 118,
          notes: [
            ['C4', 1, 'F3'], ['F4', 1.5, 'F3'], ['F4', 0.5, 'F3'], ['F4', 1, 'F3'],
            ['A4', 1, 'A2'], ['G4', 1.5, 'C3'], ['F4', 0.5, 'C3'], ['G4', 1, 'C3'],
            ['A4', 1, 'C3'], ['F4', 1.5, 'F3'], ['F4', 0.5, 'F3'], ['A4', 1, 'F3'],
            ['C5', 1, 'A2'], ['D5', 3, 'Bb2'], ['REST', 1, 'Bb2'],
            ['D5', 1, 'Bb2'], ['C5', 1.5, 'F3'], ['A4', 0.5, 'F3'], ['A4', 1, 'F3'],
            ['F4', 1, 'D3'], ['G4', 1.5, 'C3'], ['F4', 0.5, 'C3'], ['G4', 1, 'C3'],
            ['A4', 1, 'C3'], ['F4', 1.5, 'D3'], ['D4', 0.5, 'Bb2'], ['D4', 1, 'Bb2'],
            ['C4', 1, 'C3'], ['F4', 3, 'F3'], ['REST', 1, 'F3']
          ]
        },
        {
          name: 'JINGL',
          title: 'Jingle Bells',
          tempo: 168,
          notes: [
            ['E4', 1, 'C3'], ['E4', 1, 'C3'], ['E4', 2, 'C3'],
            ['E4', 1, 'C3'], ['E4', 1, 'C3'], ['E4', 2, 'C3'],
            ['E4', 1, 'C3'], ['G4', 1, 'G2'], ['C4', 1.5, 'C3'], ['D4', 0.5, 'C3'],
            ['E4', 3, 'C3'], ['REST', 1, 'C3'],
            ['F4', 1, 'F2'], ['F4', 1, 'F2'], ['F4', 1.5, 'F2'], ['F4', 0.5, 'F2'],
            ['F4', 1, 'F2'], ['E4', 1, 'C3'], ['E4', 1, 'C3'], ['E4', 0.5, 'C3'], ['E4', 0.5, 'C3'],
            ['E4', 1, 'G2'], ['D4', 1, 'G2'], ['D4', 1, 'G2'], ['E4', 1, 'G2'],
            ['D4', 2, 'G2'], ['G4', 2, 'G2']
          ]
        }
      ];

      this.freqs = {
        F2: 87.31, G2: 98.00, A2: 110.00, Bb2: 116.54, C3: 130.81, D3: 146.83,
        E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00,
        C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, 'F#4': 369.99,
        G4: 392.00, A4: 440.00, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25
      };

      this.updateUI();
      this.tryGentleStart();
    }

    initContext() {
      if (this.ctx) return true;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        // iPhone: treat the synth as media so it plays even when the ring switch is on silent
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_err) { /* optional API */ }
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.22;

        // Subtle echo delay for dreamy holiday music-box warmth
        const delay = this.ctx.createDelay();
        delay.delayTime.value = 0.26;
        const fb = this.ctx.createGain();
        fb.gain.value = 0.24;
        const wet = this.ctx.createGain();
        wet.gain.value = 0.22;

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 32;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

        this.master.connect(this.analyser);
        this.master.connect(delay);
        delay.connect(fb);
        fb.connect(delay);
        delay.connect(wet);
        wet.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        return true;
      } catch (_err) {
        return false;
      }
    }

    tryGentleStart() {
      if (!this.initContext()) return;
      try {
        if (this.ctx.state === 'running') {
          this.unlocked = true;
          this.startLoop();
        } else {
          this.ctx.resume().then(() => {
            if (this.ctx && this.ctx.state === 'running' && this.enabled) {
              this.unlocked = true;
              this.startLoop();
              this.updateUI();
            }
          }).catch(() => {});
        }
      } catch (_err) {
        // Ignore autoplay rejection cleanly
      }
    }

    unlock() {
      if (!this.initContext()) return;
      try {
        if (this.ctx.state !== 'running') {
          this.ctx.resume().then(() => {
            this.unlocked = true;
            if (this.enabled && !this.playing) this.startLoop();
            this.updateUI();
          }).catch(() => {});
        } else {
          this.unlocked = true;
          if (this.enabled && !this.playing) this.startLoop();
          this.updateUI();
        }
      } catch (_err) {
        // Ignore cleanly
      }
    }

    startLoop() {
      if (this.playing || !this.enabled || !this.ctx) return;
      this.playing = true;
      this.scheduleNext();
      this.updateUI();
    }

    stopLoop() {
      this.playing = false;
      if (this.stepTimer) {
        clearTimeout(this.stepTimer);
        this.stepTimer = null;
      }
      this.updateUI();
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.unlock();
        if (this.ctx && this.ctx.state === 'running') this.startLoop();
      } else {
        this.stopLoop();
      }
      this.updateUI();
      return this.enabled;
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
      if (this.enabled) {
        this.unlock();
        if (this.ctx && this.ctx.state === 'running') this.startLoop();
      } else {
        this.stopLoop();
      }
      this.updateUI();
    }

    nextTrack() {
      this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
      this.stepIndex = 0;
      this.updateUI();
      return this.tracks[this.trackIndex];
    }

    playTone(freq, duration, type, volume, detune) {
      if (!this.ctx || !this.master || !freq) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (detune) osc.detune.setValueAtTime(detune, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.06, duration));
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(now);
        osc.stop(now + duration + 0.04);
      } catch (_err) {
        // Ignore audio scheduling error
      }
    }

    playUnsealChime() {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const chord = [523.25, 659.25, 783.99, 1046.50, 1318.51];
      chord.forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.72, 'sine', 0.14, 0), idx * 72);
      });
    }

    scheduleNext() {
      if (!this.playing || !this.enabled) return;
      const track = this.tracks[this.trackIndex];
      const [note, beats, bass] = track.notes[this.stepIndex];
      const beatMs = (60 / track.tempo) * 1000;
      const durSec = (beats * beatMs) / 1000;

      if (note !== 'REST' && this.freqs[note]) {
        const f = this.freqs[note];
        // Warm music-box lead + octave bell shimmer
        this.playTone(f, durSec * 0.92, 'triangle', 0.24, 0);
        this.playTone(f * 2, durSec * 0.45, 'sine', 0.07, 4);
      }
      if (bass && this.freqs[bass] && this.stepIndex % 2 === 0) {
        this.playTone(this.freqs[bass], durSec * 1.45, 'sine', 0.16, 0);
      }

      this.stepIndex = (this.stepIndex + 1) % track.notes.length;
      this.stepTimer = setTimeout(() => this.scheduleNext(), beatMs * beats);
    }

    updateUI() {
      const tr = this.tracks[this.trackIndex];
      this.trackEl.textContent = tr.name;
      if (!this.enabled) {
        this.toggleBtn.textContent = '[♪:OFF]';
        this.toggleBtn.classList.remove('is-active');
      } else if (this.ctx && this.ctx.state === 'running') {
        this.toggleBtn.textContent = '[♪:ON]';
        this.toggleBtn.classList.add('is-active');
      } else {
        this.toggleBtn.textContent = '[♪:TAP]';
        this.toggleBtn.classList.remove('is-active');
      }
    }

    renderViz() {
      if (!this.playing || !this.analyser || !this.freqData) {
        this.vizEl.textContent = '▁▁▁▁▁▁▁▁';
        return;
      }
      this.analyser.getByteFrequencyData(this.freqData);
      let s = '';
      for (let i = 0; i < 8; i++) {
        const v = this.freqData[i] || 0;
        const idx = Math.min(VIZ_BARS.length - 1, Math.floor((v / 255) * VIZ_BARS.length));
        s += VIZ_BARS[idx];
      }
      this.vizEl.textContent = s;
    }
  }

  /* ----------------------------------------------------------------------
   * 5. CardController — 3D Showcase Spin, Open/Close Hinge & Drag Orbit
   * ---------------------------------------------------------------------- */
  class CardController {
    constructor(opts) {
      this.stage = opts.stage;
      this.rig = opts.rig;
      this.assembly = opts.assembly;
      this.statusEl = opts.statusEl;
      this.spinBtn = opts.spinBtn;
      this.bootOverlay = opts.bootOverlay;
      this.bootLog = opts.bootLog;
      this.onOpen = opts.onOpen;

      this.rotY = 0;
      this.rotX = 6;
      this.targetRotX = 6;
      this.targetRotY = 0;
      this.isOpen = false;
      this.spinning = false;
      this.phase = 'boot'; // boot | showcase | ready
      this.phaseStart = performance.now();
      this.hasOpenedOnce = false;
      this.bootTimers = [];

      // Dragging state
      this.dragging = false;
      this.dragMoved = false;
      this.dragX = 0;
      this.dragY = 0;

      this.bindEvents();
      this.startChoreography();
    }

    bindEvents() {
      this.stage.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, nav, input, .wish-output')) return;
        this.dragging = true;
        this.dragMoved = false;
        this.dragX = e.clientX;
        this.dragY = e.clientY;
        this.stage.classList.add('is-dragging');
      });

      window.addEventListener('pointermove', (e) => {
        if (!this.dragging) return;
        const dx = e.clientX - this.dragX;
        const dy = e.clientY - this.dragY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) this.dragMoved = true;
        this.dragX = e.clientX;
        this.dragY = e.clientY;
        if (this.phase === 'showcase') this.phase = 'ready';
        this.targetRotY += dx * 0.45;
        this.targetRotX = Math.max(-32, Math.min(32, this.targetRotX - dy * 0.3));
      });

      window.addEventListener('pointerup', (e) => {
        if (!this.dragging) return;
        this.dragging = false;
        this.stage.classList.remove('is-dragging');
        if (!this.dragMoved && this.stage.contains(e.target) && !e.target.closest('button, nav, .wish-output')) {
          this.toggleOpen();
        }
      });
    }

    clearBootTimers() {
      this.bootTimers.forEach((t) => clearTimeout(t));
      this.bootTimers = [];
    }

    startChoreography() {
      this.clearBootTimers();
      this.phase = 'boot';
      this.phaseStart = performance.now();
      this.isOpen = false;
      this.spinning = false;
      this.hasOpenedOnce = false;
      this.rotY = 0;
      this.rotX = 6;
      this.targetRotY = 0;
      this.targetRotX = 6;
      this.assembly.classList.remove('is-open');
      this.rig.classList.remove('is-visible');
      this.spinBtn.classList.remove('is-active');
      this.bootOverlay.classList.remove('is-hidden');
      this.bootLog.textContent = '';
      this.updateStatus('CARD:BOOT');

      const lines = [
        '> Mounting /dev/north-pole/2026 ... OK',
        '> Calibrating snowfall across 11 dimensions ... OK',
        '> Addressing humans, bots, agents, entities ... OK',
        '> Synchronizing multiverse clocks -> 2027-01-01 ... OK',
        '> Presenting sealed holiday dispatch...'
      ];

      lines.forEach((line, idx) => {
        this.bootTimers.push(setTimeout(() => {
          this.bootLog.textContent += (idx > 0 ? '\n' : '') + line;
        }, idx * 210));
      });

      // Fade out boot overlay and reveal rotating closed gift card
      this.bootTimers.push(setTimeout(() => {
        this.bootOverlay.classList.add('is-hidden');
        this.rig.classList.add('is-visible');
        this.phase = 'showcase';
        this.phaseStart = performance.now();
        this.updateStatus('CARD:TURNING');
      }, 1150));

      // After slow 360 turn, hinge open automatically
      this.bootTimers.push(setTimeout(() => {
        if (this.phase === 'showcase') {
          this.phase = 'ready';
          this.targetRotY = 0;
          this.targetRotX = 4;
          this.setOpen(true);
        }
      }, 6700));
    }

    setOpen(open) {
      this.isOpen = Boolean(open);
      this.assembly.classList.toggle('is-open', this.isOpen);
      if (this.isOpen) {
        this.targetRotY = 0;
        this.targetRotX = 4;
        this.updateStatus('CARD:OPEN');
        if (!this.hasOpenedOnce) {
          this.hasOpenedOnce = true;
          if (this.onOpen) this.onOpen(true);
        } else if (this.onOpen) {
          this.onOpen(false);
        }
      } else {
        this.updateStatus('CARD:CLOSED');
      }
    }

    toggleOpen() {
      if (this.phase === 'boot' || this.phase === 'showcase') {
        this.bootOverlay.classList.add('is-hidden');
        this.rig.classList.add('is-visible');
        this.phase = 'ready';
      }
      this.setOpen(!this.isOpen);
      return this.isOpen;
    }

    toggleSpin() {
      if (this.phase === 'showcase') this.phase = 'ready';
      this.spinning = !this.spinning;
      this.spinBtn.classList.toggle('is-active', this.spinning);
      this.updateStatus(this.spinning ? 'CARD:SPIN' : (this.isOpen ? 'CARD:OPEN' : 'CARD:CLOSED'));
      return this.spinning;
    }

    updateStatus(txt) {
      if (this.statusEl) this.statusEl.textContent = txt;
    }

    update(dt, now) {
      const t = now * 0.001;
      const floatY = Math.sin(t * 1.45) * 6.5;

      if (this.phase === 'showcase') {
        const elapsed = (now - this.phaseStart) / 5300;
        const p = Math.min(1, Math.max(0, elapsed));
        // Smooth easeInOutSine full 360-degree turn
        const eased = -(Math.cos(Math.PI * p) - 1) / 2;
        this.rotY = eased * 360;
        this.rotX = 6 + Math.sin(p * Math.PI * 2) * 8;
      } else {
        if (this.spinning && !this.dragging) {
          this.targetRotY += dt * 32;
        }
        const damp = Math.min(1, dt * 6.5);
        this.rotY += (this.targetRotY - this.rotY) * damp;
        this.rotX += (this.targetRotX - this.rotX) * damp;
      }

      this.rig.style.transform = `translate3d(0, ${floatY.toFixed(2)}px, 0) rotateX(${this.rotX.toFixed(2)}deg) rotateY(${this.rotY.toFixed(2)}deg)`;
    }
  }

  /* ----------------------------------------------------------------------
   * 6. TerminalCLI — Interactive Command Prompt + Keyboard Shortcuts
   * ---------------------------------------------------------------------- */
  class TerminalCLI {
    constructor(opts) {
      this.form = opts.form;
      this.input = opts.input;
      this.output = opts.output;
      this.app = opts.app;
      this.history = [];
      this.histIdx = -1;

      this.form.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = this.input.value.trim();
        this.input.value = '';
        if (!raw) return;
        this.history.unshift(raw);
        if (this.history.length > 30) this.history.pop();
        this.histIdx = -1;
        this.exec(raw);
      });

      this.input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (this.histIdx < this.history.length - 1) {
            this.histIdx++;
            this.input.value = this.history[this.histIdx];
          }
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (this.histIdx > 0) {
            this.histIdx--;
            this.input.value = this.history[this.histIdx];
          } else {
            this.histIdx = -1;
            this.input.value = '';
          }
        }
      });

      window.addEventListener('keydown', (e) => {
        if (document.activeElement === this.input) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const k = e.key.toLowerCase();
        if (k === ' ') {
          e.preventDefault();
          this.app.card.toggleOpen();
          this.say(this.app.card.isOpen ? 'card opened -> merry christmas 2026 & happy new year 2027!' : 'card closed.');
        } else if (k === 's') {
          const on = this.app.card.toggleSpin();
          this.say(on ? 'continuous 3D spin enabled.' : 'continuous 3D spin paused.');
        } else if (k === 'm') {
          const on = this.app.audio.toggle();
          this.say(on ? 'holiday synth enabled.' : 'audio muted.');
        } else if (k === 'f') {
          this.app.sky.launchSalvo(5);
          this.say('launched ASCII fireworks salvo!');
        } else if (k === 'n') {
          const m = this.app.sky.cycleMode();
          this.app.updateStatusMode();
          this.say(`snowfall mode set to: ${m}`);
        } else if (k === 't') {
          const th = this.app.cycleTheme();
          this.say(`theme set to: ${th}`);
        } else if (k === 'r') {
          this.app.card.startChoreography();
          this.say('replaying boot, turn & unseal sequence.');
        } else if (k >= '1' && k <= '7') {
          const realm = REALM_ORDER[Number(k) - 1];
          if (!this.app.card.isOpen) this.app.card.setOpen(true);
          this.app.wishes.show(realm, false);
          this.say(`streaming wish for realm: ${realm}`);
        }
      });
    }

    say(msg, highlight) {
      this.output.textContent = msg;
      this.output.classList.toggle('is-highlight', Boolean(highlight));
    }

    exec(raw) {
      const parts = raw.trim().split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const arg = (parts[1] || '').toLowerCase();

      switch (cmd) {
        case 'help':
          this.say('cmds: open | close | spin | replay | music | mute | track | wish <realm> | snow <normal|blizzard|matrix> | fireworks | theme <phosphor|amber|frost|crimson> | clear', true);
          break;
        case 'open':
          this.app.card.setOpen(true);
          this.say('card opened.', true);
          break;
        case 'close':
          this.app.card.setOpen(false);
          this.say('card closed.');
          break;
        case 'spin': {
          const on = this.app.card.toggleSpin();
          this.say(on ? '3D spin: ON' : '3D spin: OFF');
          break;
        }
        case 'replay':
          this.app.card.startChoreography();
          this.say('replaying intro choreography...');
          break;
        case 'music':
          this.app.audio.setEnabled(true);
          this.say(`music ON -> ${this.app.audio.tracks[this.app.audio.trackIndex].title}`, true);
          break;
        case 'mute':
          this.app.audio.setEnabled(false);
          this.say('audio muted.');
          break;
        case 'track': {
          const tr = this.app.audio.nextTrack();
          this.app.audio.unlock();
          this.say(`now playing: ${tr.title}`, true);
          break;
        }
        case 'wish': {
          if (!arg) {
            this.say('usage: wish <all|humans|bots|agents|entities|multiverse|dimensions>');
            break;
          }
          if (!this.app.card.isOpen) this.app.card.setOpen(true);
          const ok = this.app.wishes.show(arg, false);
          this.say(ok ? `transmitting wish to [${arg.toUpperCase()}]...` : `unknown realm '${arg}'. try: all, humans, bots, agents, entities, multiverse, dimensions`, ok);
          break;
        }
        case 'snow': {
          if (!arg) {
            const m = this.app.sky.cycleMode();
            this.app.updateStatusMode();
            this.say(`snowfall mode: ${m}`);
          } else if (SNOW_MODES.includes(arg)) {
            this.app.sky.setMode(arg);
            this.app.updateStatusMode();
            this.say(`snowfall mode: ${arg}`, true);
          } else {
            this.say('usage: snow <normal|blizzard|matrix>');
          }
          break;
        }
        case 'fireworks':
        case 'fw':
          this.app.sky.launchSalvo(6);
          this.say('happy new year 2027! launching fireworks!', true);
          break;
        case 'theme': {
          if (!arg) {
            const th = this.app.cycleTheme();
            this.say(`theme: ${th}`, true);
          } else if (THEMES.includes(arg)) {
            this.app.setTheme(arg);
            this.say(`theme: ${arg}`, true);
          } else {
            this.say('usage: theme <phosphor|amber|frost|crimson>');
          }
          break;
        }
        case 'clear':
          this.say('');
          break;
        default:
          this.say(`unknown command '${cmd}' — try 'help'`);
      }
    }
  }

  /* ----------------------------------------------------------------------
   * Bootstrap Application
   * ---------------------------------------------------------------------- */
  const el = (id) => document.getElementById(id);

  const sky = new SkyEngine(el('sky-canvas'));
  const tree = new TreeAnimator(el('tree-art'), el('countdown-display'));
  const wishes = new WishTerminal(el('wish-header'), el('wish-output'), el('wish-footer'), el('realm-tabs'));
  const audio = new HolidayAudio(el('audio-viz'), el('track-label'), el('btn-audio'));

  const app = {
    sky,
    tree,
    wishes,
    audio,
    themeIndex: 0,
    setTheme(theme) {
      const idx = THEMES.indexOf(theme);
      if (idx === -1) return;
      this.themeIndex = idx;
      document.documentElement.setAttribute('data-theme', theme);
      this.sky.refreshPalette();
      this.updateStatusMode();
    },
    cycleTheme() {
      this.themeIndex = (this.themeIndex + 1) % THEMES.length;
      const th = THEMES[this.themeIndex];
      document.documentElement.setAttribute('data-theme', th);
      this.sky.refreshPalette();
      this.updateStatusMode();
      return th;
    },
    updateStatusMode() {
      const modeEl = el('status-mode');
      if (modeEl) {
        modeEl.textContent = `SNOW:${this.sky.mode.toUpperCase()} | ${THEMES[this.themeIndex].toUpperCase()}`;
      }
    }
  };

  const card = new CardController({
    stage: el('card-stage'),
    rig: el('card-rig'),
    assembly: el('card-assembly'),
    statusEl: el('status-card'),
    spinBtn: el('btn-spin'),
    bootOverlay: el('boot-overlay'),
    bootLog: el('boot-log'),
    onOpen(firstTime) {
      tree.start();
      audio.playUnsealChime();
      if (firstTime) {
        sky.launchSalvo(5);
        wishes.show('ALL', false);
      } else {
        sky.launchSalvo(2);
      }
    }
  });
  app.card = card;

  const cli = new TerminalCLI({
    form: el('cli-form'),
    input: el('cli-input'),
    output: el('cli-output'),
    app
  });

  // Unlock Web Audio cleanly on first user interaction anywhere
  // Phones only accept the end of a tap as permission to play, so listen for that too
  // and keep listening until the audio is really running.
  const unlockEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  const unlockOnce = (e) => {
    if (e && e.target && e.target.closest && e.target.closest('#btn-audio')) return; // the music button handles itself
    if (audio.ctx && audio.ctx.state === 'running') {
      unlockEvents.forEach((type) => window.removeEventListener(type, unlockOnce));
      return;
    }
    if (audio.enabled) audio.unlock();
  };
  unlockEvents.forEach((type) => window.addEventListener(type, unlockOnce));

  // Header buttons
  el('btn-audio').addEventListener('click', () => {
    // Showing [♪:TAP]: music is wanted but has not been allowed to start yet, so start it instead of muting
    if (audio.enabled && audio.ctx && audio.ctx.state !== 'running') {
      audio.unlock();
      cli.say(`music ON -> ${audio.tracks[audio.trackIndex].title}`, true);
      return;
    }
    const on = audio.toggle();
    cli.say(on ? `music ON -> ${audio.tracks[audio.trackIndex].title}` : 'audio muted.', on);
  });
  el('btn-track').addEventListener('click', () => {
    const tr = audio.nextTrack();
    audio.unlock();
    cli.say(`now playing: ${tr.title}`, true);
  });
  el('btn-snow').addEventListener('click', () => {
    const m = sky.cycleMode();
    app.updateStatusMode();
    cli.say(`snowfall mode: ${m}`);
  });
  el('btn-theme').addEventListener('click', () => {
    const th = app.cycleTheme();
    cli.say(`theme: ${th}`, true);
  });
  el('btn-spin').addEventListener('click', () => {
    const on = card.toggleSpin();
    cli.say(on ? 'continuous 3D spin enabled.' : 'continuous 3D spin paused.');
  });
  el('btn-fireworks').addEventListener('click', () => {
    sky.launchSalvo(5);
    cli.say('launched ASCII fireworks salvo!', true);
  });
  el('btn-replay').addEventListener('click', () => {
    card.startChoreography();
    cli.say('replaying boot, turn & unseal sequence.');
  });

  // Main animation loop
  let last = performance.now();
  let lastViz = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    sky.update(dt);
    sky.render();
    card.update(dt, now);

    if (now - lastViz > 90) {
      audio.renderViz();
      lastViz = now;
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
