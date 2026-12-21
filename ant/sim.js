// Ant Colony Simulation engine (pure headless, no DOM).
// Any number of colonies share one map. Every rule applies to every ant and
// every colony alike; species differ only by the numbers in SPECIES.
//
// One ant:
// - searching ants lay a home trail, carrying ants lay a food trail
// - three sensors steer by relative contrast (Weber's law)
// - a noisy step count points home when the home trail is faint
// - walking costs energy, the nest refills it from the store, zero is death
// - an ant that dies leaves a crumb of food where it fell
// One colony:
// - every ant costs upkeep from the store
// - food above a threshold turns into brood, at a rate proportional to the surplus
// - brood hatches after a delay
// - a queen keeps a handful of workers alive, so a beaten colony can return
// Between colonies:
// - rival scent near a rival nest slows and repels (home turf)
// - ants next to rivals lose energy by the ratio of the two fight strengths
//-----------------------------------------------------
export const WORLD_W = 320;
export const WORLD_H = 220;
export const CELL = 2;
export const GW = WORLD_W / CELL; // 160
export const GH = WORLD_H / CELL; // 110

const TAU = Math.PI * 2;
export const MAX_ANTS = 1800;
const BROOD_CAP = 512;
const BLOCK_SHIFT = 3; // 8x8 cells per coarse food block
const BLOCK_SIZE = 1 << BLOCK_SHIFT;

// Species trait table: the only place where species differ.
//   speed, wander, upkeep, deposit: multipliers on the base parameters
//   carry: crumbs per trip   eavesdrop: pull of rival food trails (0..1)
//   fightStr: strength in contact with rivals
export const SPECIES = {
  classic: {
    id: "classic",
    label: "Colony",
    short: "ant",
    speed: 1.0,
    wander: 1.0,
    upkeep: 1.0,
    carry: 1,
    deposit: 1.0,
    eavesdrop: 0,
    fightStr: 1.0,
  },
  scouts: {
    id: "scouts",
    label: "Scouts",
    short: "sct",
    speed: 1.2,
    wander: 1.45,
    upkeep: 0.85,
    carry: 1,
    deposit: 0.85,
    eavesdrop: 0,
    fightStr: 0.75,
  },
  harvesters: {
    id: "harvesters",
    label: "Harvesters",
    short: "hrv",
    speed: 0.85,
    wander: 0.75,
    upkeep: 1.0,
    carry: 2,
    deposit: 1.3,
    eavesdrop: 0.65,
    fightStr: 1.0,
  },
  fighters: {
    id: "fighters",
    label: "Fighters",
    short: "fgt",
    speed: 1.0,
    wander: 0.95,
    upkeep: 1.0,
    carry: 1,
    deposit: 1.0,
    eavesdrop: 0.25,
    fightStr: 1.85,
  },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class AntSim {
  constructor(opts = {}) {
    // Seeded RNG
    this._seed = (opts.seed ?? ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0)) >>> 0;
    this.rand = mulberry32(this._seed);

    // World dimensions (configurable per preset)
    this.worldW = WORLD_W;
    this.worldH = WORLD_H;
    this.gw = GW;
    this.gh = GH;
    this.gn = GW * GH;
    this.bw = Math.ceil(this.gw / BLOCK_SIZE);
    this.bh = Math.ceil(this.gh / BLOCK_SIZE);

    this.wall = new Uint8Array(this.gn);
    this.food = new Uint8Array(this.gn);
    this.foodBlock = new Uint16Array(this.bw * this.bh);
    this.tmpPher = new Float32Array(this.gn);

    // Pre-allocated ant arrays (SOA for speed & zero GC)
    this.ax = new Float32Array(MAX_ANTS);
    this.ay = new Float32Array(MAX_ANTS);
    this.ah = new Float32Array(MAX_ANTS);      // heading angle (radians)
    this.astate = new Uint8Array(MAX_ANTS);    // 0 = searching, 1 = carrying food
    this.acol = new Uint8Array(MAX_ANTS);      // colony index
    this.acarry = new Uint8Array(MAX_ANTS);    // crumbs carried (0..2)
    this.atrail = new Float32Array(MAX_ANTS);  // exponential trail strength [0..1]
    this.ahx = new Float32Array(MAX_ANTS);     // noisy path-integration x offset
    this.ahy = new Float32Array(MAX_ANTS);     // noisy path-integration y offset
    this.aconf = new Float32Array(MAX_ANTS);   // path-integration confidence [0..1]
    this.aenergy = new Float32Array(MAX_ANTS); // individual energy [0..1]
    this.aage = new Float32Array(MAX_ANTS);    // current age (s)
    this.alife = new Float32Array(MAX_ANTS);   // max lifespan (s)
    this.arepel = new Float32Array(MAX_ANTS);  // remaining no-entry deposit timer (s)
    this.abounce = new Float32Array(MAX_ANTS); // recent wall-bounce cooldown (s)
    this.totalCount = 0;

    // Global tunable parameters (sliders act as multipliers)
    this.baseCount = 300;
    this.speed = 48;            // world units/s
    this.evapRate = 0.085;      // pheromone evaporation per second
    this.diffuse = 0.16;        // gentle diffusion weight
    this.wander = 0.55;         // random turn jitter
    this.sensorAngle = 0.52;    // radians (~30 deg)
    this.sensorDist = 14;       // world units ahead
    this.turnRate = 5.4;        // steering responsiveness (rad/s)
    this.trailDecay = 0.14;     // exponential per-ant trail decay (1/s)
    this.depositAmt = 1.65;     // deposit multiplier per second

    // Part 1 economy & steady-state parameters
    this.upkeepRate = 0.0065;   // food per ant per second
    this.refillCost = 1.0;      // food cost per full energy refill (0..1)
    this.spawnThreshold = 20;   // stored food the nest keeps in reserve
    this.spawnCost = 2.5;       // food spent per queued brood
    this.birthRate = 0.02;      // brood per second per unit of surplus food
    this.broodTime = 25;        // incubation delay in seconds
    this.queenFloor = 5;        // free trickle spawn below this count + brood
    this.queenInterval = 5;     // seconds between queen trickle hatches

    // Food regrowth patch spawner
    this.regrowth = true;
    this.patchInterval = 15.0;
    this.maxMapFood = 1200;
    this.patchRadius = 9;
    this.patchAmount = 5;
    this.patchTimer = 0;
    this.patchMinNestDist = 30;

    // Part 2 & 3 competition parameters
    this.homeTurf = true;
    this.contactRate = 0.0;     // energy/s lost per equal-strength rival in the 3x3 cells around
    this.turfBonus = 1.5;       // extra contact drain multiplier per unit rival homePher
    this.turfAvoid = 0.08;      // mild searching avoidance weight on normalized rival homePher
    this.turfSlow = 0.12;       // mild speed slowdown factor inside normalized rival homePher

    // Colonies array
    this.colonies = [];
    this._foodIn = new Float64Array(8);
    this._foodOut = new Float64Array(8);
    this.preset = "open";
    this.foodLeft = 0;
    this.elapsed = 0;
    this._pherAcc = 0;

    const startPreset = opts.preset || "open";
    if (!opts.skipPreset) this.loadPreset(startPreset);
  }

  setSeed(seed) {
    this._seed = seed >>> 0;
    this.rand = mulberry32(this._seed);
  }

  _initWorld(w, h) {
    this.worldW = w;
    this.worldH = h;
    this.gw = Math.round(w / CELL);
    this.gh = Math.round(h / CELL);
    this.gn = this.gw * this.gh;
    this.bw = Math.ceil(this.gw / BLOCK_SIZE);
    this.bh = Math.ceil(this.gh / BLOCK_SIZE);
    if (this.wall.length !== this.gn) {
      this.wall = new Uint8Array(this.gn);
      this.food = new Uint8Array(this.gn);
      this.tmpPher = new Float32Array(this.gn);
    } else {
      this.wall.fill(0);
      this.food.fill(0);
      this.tmpPher.fill(0);
    }
    if (this.foodBlock.length !== this.bw * this.bh) {
      this.foodBlock = new Uint16Array(this.bw * this.bh);
    } else {
      this.foodBlock.fill(0);
    }
    this.foodLeft = 0;
    this.elapsed = 0;
    this.patchTimer = 0;
    this._pherAcc = 0;
    this.totalCount = 0;
  }

  _makeColony(id, speciesKey, nest, cap, startFood, traitsOverride = null) {
    const base = SPECIES[speciesKey] || SPECIES.classic;
    const traits = traitsOverride ? { ...base, ...traitsOverride } : { ...base };
    return {
      id,
      species: traits.id,
      label: traits.label,
      short: traits.short,
      nest: { x: nest.x, y: nest.y, r: nest.r },
      food: startFood,
      broodAcc: 0,
      brood: new Float32Array(BROOD_CAP),
      broodHead: 0,
      broodTail: 0,
      broodCount: 0,
      queenTimer: 0,
      count: 0,
      cap,
      births: 0,
      deaths: 0,
      delivered: 0,
      netFoodFlow: 0,
      hatchPulse: 0,
      traits,
      homePher: new Float32Array(this.gn),
      foodPher: new Float32Array(this.gn),
      noEntryPher: new Float32Array(this.gn),
      inVx: new Float32Array(this.gn),
      inVy: new Float32Array(this.gn),
      antDens: new Uint16Array(this.gn),
    };
  }

  // ---- Backwards-compatibility accessors for single-colony callers ----
  get count() { return this.colonies[0] ? this.colonies[0].count : 0; }
  set count(v) {
    if (!this.colonies[0]) return;
    if (this.colonies.length === 1) {
      const target = Math.max(0, Math.min(this.colonies[0].cap, Math.round(v)));
      while (this.colonies[0].count < target && this.totalCount < MAX_ANTS) {
        this._spawnAnt(0, false);
      }
      while (this.colonies[0].count > target) {
        this._killAnt(this.totalCount - 1);
      }
    }
  }
  get nest() { return this.colonies[0] ? this.colonies[0].nest : { x: 160, y: 110, r: 14 }; }
  set nest(v) { if (this.colonies[0]) this.colonies[0].nest = v; }
  get colonyFood() { return this.colonies[0] ? this.colonies[0].food : 0; }
  set colonyFood(v) { if (this.colonies[0]) this.colonies[0].food = v; }
  get homePher() { return this.colonies[0] ? this.colonies[0].homePher : null; }
  get foodPher() { return this.colonies[0] ? this.colonies[0].foodPher : null; }
  get noEntryPher() { return this.colonies[0] ? this.colonies[0].noEntryPher : null; }
  get delivered() { return this.colonies[0] ? this.colonies[0].delivered : 0; }
  get births() { return this.colonies[0] ? this.colonies[0].births : 0; }
  get deaths() { return this.colonies[0] ? this.colonies[0].deaths : 0; }
  get netFoodFlow() { return this.colonies[0] ? this.colonies[0].netFoodFlow : 0; }
  get hatchPulse() { return this.colonies[0] ? this.colonies[0].hatchPulse : 0; }

  getColonyState(c = 0) {
    const col = this.colonies[c];
    if (!col || col.count === 0) return "extinct";
    if (col.food < 1) return "starving";
    if (col.netFoodFlow < -0.4 && col.food < 30) return "draining";
    if (col.netFoodFlow > 0.35 && col.food >= this.spawnThreshold) return "growing";
    return "steady";
  }

  _setFoodCell(k, nextVal) {
    const prev = this.food[k];
    if (prev === nextVal) return;
    this.food[k] = nextVal;
    const delta = nextVal - prev;
    this.foodLeft += delta;
    const gx = k % this.gw;
    const gy = (k / this.gw) | 0;
    const bk = (gy >> BLOCK_SHIFT) * this.bw + (gx >> BLOCK_SHIFT);
    if (prev === 0 && nextVal > 0) this.foodBlock[bk]++;
    else if (prev > 0 && nextVal === 0 && this.foodBlock[bk] > 0) this.foodBlock[bk]--;
  }

  _clearFood() {
    this.food.fill(0);
    this.foodBlock.fill(0);
    this.foodLeft = 0;
  }

  _spawnAnt(c, randomInit = false) {
    if (this.totalCount >= MAX_ANTS) return -1;
    const col = this.colonies[c];
    if (!col || col.count >= col.cap) return -1;
    const i = this.totalCount++;
    const a = this.rand() * TAU;
    const r = this.rand() * col.nest.r * 0.65;
    this.ax[i] = col.nest.x + Math.cos(a) * r;
    this.ay[i] = col.nest.y + Math.sin(a) * r;
    this.ah[i] = this.rand() * TAU;
    this.astate[i] = 0;
    this.acol[i] = c;
    this.acarry[i] = 0;
    this.atrail[i] = 1;
    this.ahx[i] = 0;
    this.ahy[i] = 0;
    this.aconf[i] = 1;
    this.aenergy[i] = 1;
    this.alife[i] = 150 + this.rand() * 80;
    this.aage[i] = randomInit ? this.rand() * this.alife[i] * 0.45 : 0;
    this.arepel[i] = 0;
    this.abounce[i] = 0;
    col.count++;
    return i;
  }

  _killAnt(i) {
    const last = this.totalCount - 1;
    if (i < 0 || i > last) return;
    const c = this.acol[i];
    if (this.colonies[c]) {
      this.colonies[c].count--;
      this.colonies[c].deaths++;
    }
    if (i !== last) {
      this.ax[i] = this.ax[last];
      this.ay[i] = this.ay[last];
      this.ah[i] = this.ah[last];
      this.astate[i] = this.astate[last];
      this.acol[i] = this.acol[last];
      this.acarry[i] = this.acarry[last];
      this.atrail[i] = this.atrail[last];
      this.ahx[i] = this.ahx[last];
      this.ahy[i] = this.ahy[last];
      this.aconf[i] = this.aconf[last];
      this.aenergy[i] = this.aenergy[last];
      this.aage[i] = this.aage[last];
      this.alife[i] = this.alife[last];
      this.arepel[i] = this.arepel[last];
      this.abounce[i] = this.abounce[last];
    }
    this.totalCount = last;
  }

  // Death in the field: the body stays behind as one crumb, plus its load.
  _die(i) {
    const gx = Math.floor(this.ax[i] / CELL);
    const gy = Math.floor(this.ay[i] / CELL);
    if (gx >= 0 && gx < this.gw && gy >= 0 && gy < this.gh) {
      const k = gy * this.gw + gx;
      if (!this.wall[k]) {
        this._setFoodCell(k, Math.min(20, this.food[k] + 1 + this.acarry[i]));
      }
    }
    this._killAnt(i);
  }

  _respawnAntInPlace(i) {
    const col = this.colonies[this.acol[i]];
    if (!col) return;
    const a = this.rand() * TAU;
    const r = this.rand() * col.nest.r * 0.65;
    this.ax[i] = col.nest.x + Math.cos(a) * r;
    this.ay[i] = col.nest.y + Math.sin(a) * r;
    this.ah[i] = this.rand() * TAU;
    this.astate[i] = 0;
    this.acarry[i] = 0;
    this.atrail[i] = 1;
    this.ahx[i] = 0;
    this.ahy[i] = 0;
    this.aconf[i] = 1;
    this.aenergy[i] = 1;
    this.arepel[i] = 0;
    this.abounce[i] = 0;
  }

  _enqueueBrood(col) {
    if (col.broodCount >= BROOD_CAP) return false;
    col.brood[col.broodTail] = this.elapsed + this.broodTime;
    col.broodTail = (col.broodTail + 1) % BROOD_CAP;
    col.broodCount++;
    return true;
  }

  _hatchDueBrood(c) {
    const col = this.colonies[c];
    while (col.broodCount > 0 && this.elapsed >= col.brood[col.broodHead]) {
      if (col.count >= col.cap || this.totalCount >= MAX_ANTS) break;
      col.broodHead = (col.broodHead + 1) % BROOD_CAP;
      col.broodCount--;
      if (this._spawnAnt(c, false) >= 0) {
        col.births++;
        col.hatchPulse = 1;
      }
    }
  }

  setCount(n) {
    const nCol = this.colonies.length;
    if (nCol === 0) return;
    if (nCol === 1) {
      const target = Math.max(0, Math.min(this.colonies[0].cap, Math.round(n)));
      this.baseCount = target;
      this.count = target;
      return;
    }
    let totalCap = 0;
    for (let c = 0; c < nCol; c++) totalCap += this.colonies[c].cap;
    const target = Math.max(0, Math.min(MAX_ANTS, totalCap, Math.round(n)));
    const base = Math.floor(target / nCol);
    const rem = target % nCol;
    for (let c = 0; c < nCol; c++) {
      const col = this.colonies[c];
      const goal = Math.min(col.cap, base + (c < rem ? 1 : 0));
      while (col.count < goal && this.totalCount < MAX_ANTS && col.count < col.cap) {
        this._spawnAnt(c, false);
      }
      if (col.count > goal) {
        for (let i = this.totalCount - 1; i >= 0 && col.count > goal; i--) {
          if (this.acol[i] === c) this._killAnt(i);
        }
      }
    }
  }

  _isNearAnyNest(wx, wy, pad) {
    for (let c = 0; c < this.colonies.length; c++) {
      const n = this.colonies[c].nest;
      const r = n.r + pad;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  _respawnInDisc(wx, wy, r, protectPad) {
    const r2 = (r + 1.5) * (r + 1.5);
    for (let i = 0; i < this.totalCount; i++) {
      const col = this.colonies[this.acol[i]];
      if (!col) continue;
      const pr = col.nest.r + protectPad;
      const dxN = this.ax[i] - col.nest.x;
      const dyN = this.ay[i] - col.nest.y;
      if (dxN * dxN + dyN * dyN < pr * pr) continue;
      const dx = this.ax[i] - wx;
      const dy = this.ay[i] - wy;
      if (dx * dx + dy * dy <= r2) this._respawnAntInPlace(i);
    }
  }

  paintWall(wx, wy, r = 5, respawn = true) {
    const cx = wx / CELL;
    const cy = wy / CELL;
    const gr = r / CELL;
    const gw = this.gw;
    const gh = this.gh;
    const x0 = Math.max(0, Math.floor(cx - gr));
    const x1 = Math.min(gw - 1, Math.ceil(cx + gr));
    const y0 = Math.max(0, Math.floor(cy - gr));
    const y1 = Math.min(gh - 1, Math.ceil(cy + gr));
    const gr2 = gr * gr;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > gr2) continue;
        if (this._isNearAnyNest(x * CELL, y * CELL, 3)) continue;
        const k = y * gw + x;
        if (this.food[k]) this._setFoodCell(k, 0);
        this.wall[k] = 1;
        for (let c = 0; c < this.colonies.length; c++) {
          const col = this.colonies[c];
          col.homePher[k] = 0;
          col.foodPher[k] = 0;
          col.noEntryPher[k] = 0;
        }
      }
    }
    if (respawn) this._respawnInDisc(wx, wy, r, 3);
  }

  paintFood(wx, wy, r = 8, amount = 4, respawn = true) {
    const cx = wx / CELL;
    const cy = wy / CELL;
    const gr = r / CELL;
    const gw = this.gw;
    const gh = this.gh;
    const x0 = Math.max(1, Math.floor(cx - gr));
    const x1 = Math.min(gw - 2, Math.ceil(cx + gr));
    const y0 = Math.max(1, Math.floor(cy - gr));
    const y1 = Math.min(gh - 2, Math.ceil(cy + gr));
    const gr2 = gr * gr;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d2 = (x - cx) ** 2 + (y - cy) ** 2;
        if (d2 > gr2) continue;
        if (this._isNearAnyNest(x * CELL, y * CELL, 6)) continue;
        const k = y * gw + x;
        if (this.wall[k]) continue;
        const add = Math.max(1, Math.round(amount * (1 - 0.45 * Math.sqrt(d2) / gr)));
        const next = Math.min(20, this.food[k] + add);
        this._setFoodCell(k, next);
        for (let c = 0; c < this.colonies.length; c++) {
          this.colonies[c].noEntryPher[k] = 0;
        }
      }
    }
    if (respawn) this._respawnInDisc(wx, wy, r, 6);
  }

  erase(wx, wy, r = 9) {
    const cx = wx / CELL;
    const cy = wy / CELL;
    const gr = r / CELL;
    const gw = this.gw;
    const gh = this.gh;
    const x0 = Math.max(0, Math.floor(cx - gr));
    const x1 = Math.min(gw - 1, Math.ceil(cx + gr));
    const y0 = Math.max(0, Math.floor(cy - gr));
    const y1 = Math.min(gh - 1, Math.ceil(cy + gr));
    const gr2 = gr * gr;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > gr2) continue;
        const k = y * gw + x;
        this.wall[k] = 0;
        if (this.food[k]) this._setFoodCell(k, 0);
        for (let c = 0; c < this.colonies.length; c++) {
          this.colonies[c].noEntryPher[k] = 0;
        }
      }
    }
  }

  _spawnFoodPatch() {
    if (this.foodLeft >= this.maxMapFood) return false;
    const pad = this.patchRadius + 8;
    for (let tries = 0; tries < 24; tries++) {
      const wx = pad + this.rand() * (this.worldW - pad * 2);
      const wy = pad + this.rand() * (this.worldH - pad * 2);
      const gx = Math.floor(wx / CELL);
      const gy = Math.floor(wy / CELL);
      if (gx < 2 || gx >= this.gw - 2 || gy < 2 || gy >= this.gh - 2) continue;
      if (this.wall[gy * this.gw + gx]) continue;
      if (this._isNearAnyNest(wx, wy, this.patchMinNestDist)) continue;
      this.paintFood(wx, wy, this.patchRadius, this.patchAmount, false);
      return true;
    }
    return false;
  }

  _drawLineWall(x0, y0, x1, y1, r = 4.2) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.paintWall(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, false);
    }
  }

  _drawArcWall(cx, cy, radius, a0, a1, r = 4.0) {
    const arc = Math.abs(a1 - a0) * radius;
    const steps = Math.max(1, Math.ceil(arc / 2.2));
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      this.paintWall(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, r, false);
    }
  }

  _carveCircle(wx, wy, r) {
    const cx = wx / CELL;
    const cy = wy / CELL;
    const gr = r / CELL;
    const x0 = Math.max(2, Math.floor(cx - gr));
    const x1 = Math.min(this.gw - 3, Math.ceil(cx + gr));
    const y0 = Math.max(2, Math.floor(cy - gr));
    const y1 = Math.min(this.gh - 3, Math.ceil(cy + gr));
    const gr2 = gr * gr;
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.gw;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= gr2) this.wall[row + x] = 0;
      }
    }
  }

  _carveChamber(cx, cy, r) {
    this._carveCircle(cx, cy, r);
    for (let i = 0; i < 2; i++) {
      const a = this.rand() * TAU;
      const off = r * (0.3 + this.rand() * 0.25);
      this._carveCircle(cx + Math.cos(a) * off, cy + Math.sin(a) * off, r * (0.62 + this.rand() * 0.22));
    }
  }

  _carveTunnel(x0, y0, x1, y1, rMin = 6.5, rMax = 11.5) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const nx = -dy / dist;
    const ny = dx / dist;
    const bend = Math.min(48, dist * 0.36);
    const clampX = v => Math.max(16, Math.min(this.worldW - 16, v));
    const clampY = v => Math.max(16, Math.min(this.worldH - 16, v));
    const s1 = (this.rand() - 0.5) * 2 * bend;
    const s2 = (this.rand() - 0.5) * 2 * bend;
    const c1x = clampX(x0 + dx * 0.33 + nx * s1);
    const c1y = clampY(y0 + dy * 0.33 + ny * s1);
    const c2x = clampX(x0 + dx * 0.67 + nx * s2);
    const c2y = clampY(y0 + dy * 0.67 + ny * s2);
    const phase = this.rand() * TAU;
    const freq = 2.5 + this.rand() * 3.5;
    const steps = Math.max(12, Math.ceil(dist / 2.2));
    const rMid = (rMin + rMax) * 0.5;
    const rAmp = (rMax - rMin) * 0.5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const px = mt * mt * mt * x0 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x1;
      const py = mt * mt * mt * y0 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y1;
      const r = rMid + Math.sin(phase + t * freq * Math.PI) * rAmp;
      this._carveCircle(px, py, r);
    }
  }

  _smoothTerrain() {
    const src = this.wall;
    const next = new Uint8Array(src);
    const gw = this.gw;
    const gh = this.gh;
    for (let y = 2; y < gh - 2; y++) {
      const row = y * gw;
      for (let x = 2; x < gw - 2; x++) {
        const k = row + x;
        let walls = 0;
        let opens = 0;
        for (let oy = -1; oy <= 1; oy++) {
          const r = (y + oy) * gw;
          for (let ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oy === 0) continue;
            if (src[r + x + ox]) walls++;
            else opens++;
          }
        }
        if (src[k] && opens >= 5) next[k] = 0;
        else if (!src[k] && walls >= 6) next[k] = 1;
      }
    }
    this.wall.set(next);
  }

  _buildTerrain(nest) {
    const rand = (a, b) => a + this.rand() * (b - a);
    this.wall.fill(1);
    const j1 = { x: rand(112, 144), y: rand(88, 132), r: rand(14, 18) };
    const j2 = { x: rand(198, 232), y: rand(82, 138), r: rand(14, 18) };
    const foods = [
      { x: rand(135, 195), y: rand(36, 66), r: rand(16, 20) },
      { x: rand(135, 200), y: rand(154, 184), r: rand(16, 20) },
      { x: rand(248, 284), y: rand(58, 162), r: rand(18, 22) },
    ];
    this._carveChamber(nest.x, nest.y, 21);
    this._carveChamber(j1.x, j1.y, j1.r);
    this._carveChamber(j2.x, j2.y, j2.r);
    for (const f of foods) this._carveChamber(f.x, f.y, f.r);

    this._carveTunnel(nest.x, nest.y, j1.x, j1.y, 7.5, 12);
    this._carveTunnel(j1.x, j1.y, foods[0].x, foods[0].y, 6.5, 11);
    this._carveTunnel(j1.x, j1.y, foods[1].x, foods[1].y, 6.5, 11);
    this._carveTunnel(j1.x, j1.y, j2.x, j2.y, 6.5, 10.5);
    this._carveTunnel(foods[0].x, foods[0].y, j2.x, j2.y, 6.5, 10.5);
    this._carveTunnel(foods[1].x, foods[1].y, j2.x, j2.y, 6.5, 10.5);
    this._carveTunnel(j2.x, j2.y, foods[2].x, foods[2].y, 7.0, 11.5);

    if (this.rand() < 0.75) {
      const target = foods[this.rand() < 0.5 ? 0 : 1];
      this._carveTunnel(nest.x, nest.y, target.x, target.y, 6.5, 10);
    }
    if (this.rand() < 0.65) {
      const fIdx = this.rand() < 0.5 ? 0 : 1;
      this._carveTunnel(foods[fIdx].x, foods[fIdx].y, foods[2].x, foods[2].y, 6.5, 10.5);
    }
    const spurs = 1 + (this.rand() < 0.6 ? 1 : 0);
    const hubs = [j1, j2, foods[0], foods[1]];
    for (let i = 0; i < spurs; i++) {
      const h = hubs[Math.floor(this.rand() * hubs.length)];
      const a = this.rand() * TAU;
      const len = rand(24, 42);
      const ex = Math.max(22, Math.min(this.worldW - 22, h.x + Math.cos(a) * len));
      const ey = Math.max(22, Math.min(this.worldH - 22, h.y + Math.sin(a) * len));
      this._carveTunnel(h.x, h.y, ex, ey, 5.5, 8.5);
      this._carveCircle(ex, ey, rand(7, 10));
    }
    this._smoothTerrain();
    this._carveCircle(nest.x, nest.y, 20);
    for (const f of foods) {
      this._carveCircle(f.x, f.y, 15);
      this.paintFood(f.x, f.y, 12, 7, false);
    }
  }

  loadPreset(name, opts = {}) {
    const valid = ["open", "bridges", "maze", "terrain", "duel", "tri"];
    this.preset = valid.includes(name) ? name : "open";

    // Default economy/competition settings per preset mode
    this.regrowth = true;
    this.refillCost = 1.0;
    this.broodTime = 25;
    this.queenFloor = 5;
    this.queenInterval = 5;
    this.upkeepRate = 0.0065;
    this.homeTurf = true;
    this.contactRate = 0.0;
    this.turfBonus = 1.5;
    this.turfAvoid = 0.12;
    this.turfSlow = 0.12;

    // Maps with rivals: many small patches, so every new one restarts the
    // race. No colony has a cap of its own, food is the only limit.
    if (this.preset === "tri") {
      this._initWorld(460, 330);
      this.patchInterval = 6.5;
      this.maxMapFood = 2200;
      this.patchRadius = 7;
      this.patchAmount = 5;
      this.contactRate = 0.004;
      const cx = this.worldW * 0.5;
      const cy = this.worldH * 0.52;
      const R = 118;
      const specs = opts.species || ["scouts", "harvesters", "fighters"];
      this.colonies = [];
      for (let i = 0; i < specs.length; i++) {
        const a = -Math.PI / 2 + (i * TAU) / specs.length;
        const nest = { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, r: 14 };
        this.colonies.push(this._makeColony(i, specs[i], nest, MAX_ANTS, 70));
      }
      // Mirrored starting food between corners + center
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + ((i + 0.5) * TAU) / 3;
        this.paintFood(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124, 9, 4, false);
      }
      this.paintFood(cx, cy, 9, 4, false);
      const startN = opts.counts || [180, 180, 180];
      for (let c = 0; c < this.colonies.length; c++) {
        const n = startN[c] ?? 180;
        for (let i = 0; i < n; i++) this._spawnAnt(c, true);
      }
      return;
    }

    if (this.preset === "duel") {
      this._initWorld(WORLD_W, WORLD_H);
      this.patchInterval = 9.0;
      this.maxMapFood = 1600;
      this.patchRadius = 7;
      this.patchAmount = 5;
      this.contactRate = 0.004;
      const specs = opts.species || ["scouts", "harvesters"];
      this.colonies = [
        this._makeColony(0, specs[0], { x: 56, y: 110, r: 14 }, MAX_ANTS, 70),
        this._makeColony(1, specs[1], { x: this.worldW - 56, y: 110, r: 14 }, MAX_ANTS, 70),
      ];
      // Symmetric mirrored starting food clusters
      this.paintFood(114, 48, 8, 4, false);
      this.paintFood(this.worldW - 114, 48, 8, 4, false);
      this.paintFood(114, 172, 8, 4, false);
      this.paintFood(this.worldW - 114, 172, 8, 4, false);
      this.paintFood(this.worldW * 0.5, 110, 9, 4, false);
      const startN = opts.counts || [200, 200];
      for (let c = 0; c < this.colonies.length; c++) {
        const n = startN[c] ?? 200;
        for (let i = 0; i < n; i++) this._spawnAnt(c, true);
      }
      return;
    }

    // Single-colony presets
    this._initWorld(WORLD_W, WORLD_H);
    this.patchInterval = 15.0;
    this.maxMapFood = 1200;
    this.patchRadius = 9;
    this.patchAmount = 5;

    let nest;
    if (this.preset === "open") {
      nest = { x: 160, y: 110, r: 14 };
      this.colonies = [this._makeColony(0, "classic", nest, 1000, 70)];
      this.paintFood(62, 54, 9, 4, false);
      this.paintFood(258, 56, 9, 4, false);
      this.paintFood(66, 168, 9, 4, false);
      this.paintFood(256, 166, 9, 4, false);
      this._drawArcWall(160, 110, 48, -0.75, 0.75, 3.8);
      this._drawArcWall(160, 110, 48, Math.PI - 0.75, Math.PI + 0.75, 3.8);
    } else if (this.preset === "maze") {
      nest = { x: 42, y: 110, r: 13 };
      this.colonies = [this._makeColony(0, "classic", nest, 1000, 70)];
      this.paintFood(276, 62, 16, 7, false);
      this.paintFood(276, 162, 16, 7, false);
      // The two far heaps alone would fill the map and stop regrowth: leave
      // room for it, and put a snack in the first corridor to start on.
      this.maxMapFood = 2600;
      this.paintFood(62, 36, 9, 5, false);
      this.paintFood(62, 184, 9, 5, false);
      this._drawLineWall(102, 0, 102, 156, 4.5);
      this._drawLineWall(166, 66, 166, 220, 4.5);
      this._drawLineWall(226, 0, 226, 152, 4.5);
    } else if (this.preset === "terrain") {
      nest = { x: 44 + this.rand() * 24, y: 60 + this.rand() * 100, r: 14 };
      this.colonies = [this._makeColony(0, "classic", nest, 1000, 70)];
      this._buildTerrain(nest);
    } else {
      nest = { x: 52, y: 110, r: 14 };
      this.colonies = [this._makeColony(0, "classic", nest, 1000, 70)];
      this.paintFood(268, 110, 18, 8, false);
      this.paintFood(248, 58, 10, 5, false);
      this._drawLineWall(148, 0, 148, 42, 5.2);
      this._drawLineWall(148, 84, 148, 152, 5.2);
      this._drawLineWall(148, 192, 148, 220, 5.2);
      this._drawLineWall(194, 140, 194, 196, 4.4);
    }
    const startN = opts.counts ? opts.counts[0] : this.baseCount;
    for (let i = 0; i < startN; i++) this._spawnAnt(0, true);
  }

  _sampleSensor(x, y, heading, offsetAngle, field, negField = null, negWeight = 0) {
    const a = heading + offsetAngle;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const gw = this.gw;
    const gh = this.gh;
    const wall = this.wall;
    const mx = Math.floor((x + dx * this.sensorDist * 0.5) / CELL);
    const my = Math.floor((y + dy * this.sensorDist * 0.5) / CELL);
    if (mx < 0 || mx >= gw || my < 0 || my >= gh || wall[my * gw + mx]) return NaN;

    const sx = Math.floor((x + dx * this.sensorDist) / CELL);
    const sy = Math.floor((y + dy * this.sensorDist) / CELL);
    if (sx < 0 || sx >= gw || sy < 0 || sy >= gh) return NaN;
    if (wall[sy * gw + sx]) return NaN;

    let sum = 0;
    let cnt = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const yy = sy + oy;
      if (yy < 0 || yy >= gh) continue;
      for (let ox = -1; ox <= 1; ox++) {
        const xx = sx + ox;
        if (xx < 0 || xx >= gw) continue;
        const kk = yy * gw + xx;
        if (!wall[kk]) {
          sum += negField ? (field[kk] - negWeight * negField[kk]) : field[kk];
          cnt++;
        }
      }
    }
    return cnt > 0 ? sum / cnt : NaN;
  }

  _sampleFoodForColony(x, y, heading, offsetAngle, cIdx) {
    const col = this.colonies[cIdx];
    const nCol = this.colonies.length;
    if (nCol === 1) {
      return this._sampleSensor(x, y, heading, offsetAngle, col.foodPher, col.noEntryPher, 1.35);
    }
    const a = heading + offsetAngle;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const gw = this.gw;
    const gh = this.gh;
    const wall = this.wall;
    const mx = Math.floor((x + dx * this.sensorDist * 0.5) / CELL);
    const my = Math.floor((y + dy * this.sensorDist * 0.5) / CELL);
    if (mx < 0 || mx >= gw || my < 0 || my >= gh || wall[my * gw + mx]) return NaN;

    const sx = Math.floor((x + dx * this.sensorDist) / CELL);
    const sy = Math.floor((y + dy * this.sensorDist) / CELL);
    if (sx < 0 || sx >= gw || sy < 0 || sy >= gh) return NaN;
    if (wall[sy * gw + sx]) return NaN;

    const eave = col.traits.eavesdrop;
    const turfAvoid = this.homeTurf ? this.turfAvoid : 0;
    const ownFood = col.foodPher;
    const ownNeg = col.noEntryPher;
    const cols = this.colonies;

    let sum = 0;
    let cnt = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const yy = sy + oy;
      if (yy < 0 || yy >= gh) continue;
      for (let ox = -1; ox <= 1; ox++) {
        const xx = sx + ox;
        if (xx < 0 || xx >= gw) continue;
        const kk = yy * gw + xx;
        if (wall[kk]) continue;
        let v = ownFood[kk] - 1.35 * ownNeg[kk];
        if (eave > 0 || turfAvoid > 0) {
          for (let r = 0; r < nCol; r++) {
            if (r === cIdx) continue;
            const rv = cols[r];
            if (eave > 0) v += eave * rv.foodPher[kk];
            if (turfAvoid > 0) v -= turfAvoid * (rv.homePher[kk] / rv.traits.deposit);
          }
        }
        sum += v;
        cnt++;
      }
    }
    return cnt > 0 ? sum / cnt : NaN;
  }

  _findFoodNearby(x, y) {
    const gx = Math.floor(x / CELL);
    const gy = Math.floor(y / CELL);
    const gw = this.gw;
    const gh = this.gh;
    const bw = this.bw;
    const bh = this.bh;
    // Coarse block reject (8x8 cells per block)
    const bx0 = Math.max(0, (gx - 6) >> BLOCK_SHIFT);
    const bx1 = Math.min(bw - 1, (gx + 6) >> BLOCK_SHIFT);
    const by0 = Math.max(0, (gy - 6) >> BLOCK_SHIFT);
    const by1 = Math.min(bh - 1, (gy + 6) >> BLOCK_SHIFT);
    let any = false;
    for (let by = by0; by <= by1 && !any; by++) {
      const br = by * bw;
      for (let bx = bx0; bx <= bx1; bx++) {
        if (this.foodBlock[br + bx]) { any = true; break; }
      }
    }
    if (!any) return -1;

    const food = this.food;
    const wall = this.wall;
    let bestK = -1;
    let bestD2 = 36;
    for (let oy = -6; oy <= 6; oy++) {
      const yy = gy + oy;
      if (yy < 0 || yy >= gh) continue;
      const row = yy * gw;
      for (let ox = -6; ox <= 6; ox++) {
        const xx = gx + ox;
        if (xx < 0 || xx >= gw) continue;
        const d2 = ox * ox + oy * oy;
        if (d2 >= bestD2) continue;
        const k = row + xx;
        if (food[k] > 0) {
          const mx = (gx + xx) >> 1;
          const my = (gy + yy) >> 1;
          if (!wall[my * gw + mx]) {
            bestD2 = d2;
            bestK = k;
          }
        }
      }
    }
    return bestK;
  }

  _diffuseAndEvaporate(field, dt, evapMult = 1) {
    const evap = Math.max(0, 1 - this.evapRate * evapMult * dt);
    const d = Math.min(0.4, this.diffuse * dt * 10);
    const keep = 1 - d;
    const tmp = this.tmpPher;
    const wall = this.wall;
    const gw = this.gw;
    const gh = this.gh;
    for (let y = 1; y < gh - 1; y++) {
      const row = y * gw;
      for (let x = 1; x < gw - 1; x++) {
        const k = row + x;
        if (wall[k]) {
          tmp[k] = 0;
          continue;
        }
        const avg = (field[k - 1] + field[k + 1] + field[k - gw] + field[k + gw]) * 0.25;
        const v = (field[k] * keep + avg * d) * evap;
        tmp[k] = v < 0.002 ? 0 : v;
      }
    }
    field.set(tmp);
  }

  _steerWeber(h, sL, sC, sR, dt, avoidNeg = false) {
    const bL = Number.isNaN(sL);
    const bR = Number.isNaN(sR);
    if (bL && !bR) h += this.turnRate * dt * 0.45;
    else if (bR && !bL) h -= this.turnRate * dt * 0.45;

    const vL = bL ? 0 : sL;
    const vC = Number.isNaN(sC) ? 0 : sC;
    const vR = bR ? 0 : sR;

    const pL = vL > 0 ? vL : 0;
    const pC = vC > 0 ? vC : 0;
    const pR = vR > 0 ? vR : 0;
    const sum = pL + pC + pR;
    if (sum > 0.004) {
      const bias = (pR - pL) / (pR + pL + pC * 0.45 + 0.015);
      if (pC >= pL && pC >= pR) {
        h += bias * this.turnRate * dt * 0.9;
      } else {
        h += bias * this.turnRate * dt * 1.65;
        if (pC < pL && pC < pR && Math.abs(pR - pL) < 0.004) {
          h += (this.rand() < 0.5 ? -1 : 1) * this.turnRate * dt * 0.45;
        }
      }
    }

    if (avoidNeg && (vL < -0.01 || vC < -0.01 || vR < -0.01)) {
      const bias = (vR - vL) / (Math.abs(vR) + Math.abs(vL) + 0.02);
      h += bias * this.turnRate * dt * 1.2;
      if (vC < -0.04) {
        const dir = vR > vL ? 1 : (vL > vR ? -1 : (this.rand() < 0.5 ? -1 : 1));
        h += dir * this.turnRate * dt * 1.1;
      }
    }
    return h;
  }

  step(dt) {
    this.elapsed += dt;
    const cols = this.colonies;
    const nCol = cols.length;
    const gw = this.gw;
    const gh = this.gh;
    const gn = this.gn;
    const worldW = this.worldW;
    const worldH = this.worldH;
    const wall = this.wall;
    const food = this.food;
    const baseSpd = this.speed;
    const baseWander = this.wander;
    const decay = Math.exp(-dt * this.trailDecay);
    const confDecay = Math.exp(-dt * 0.035);
    const baseDep = this.depositAmt * dt;
    const fDecay = Math.max(0, 1 - dt * 6);
    const refillCost = this.refillCost;
    const hasContact = nCol > 1 && this.contactRate > 0;
    const rand = this.rand;

    // Periodic random food regrowth
    if (this.regrowth && this.patchInterval > 0) {
      this.patchTimer += dt;
      if (this.patchTimer >= this.patchInterval) {
        this.patchTimer -= this.patchInterval;
        this._spawnFoodPatch();
      }
    }

    // Per-colony pre-step: decay flow, rebuild ant density if needed, upkeep, brood, queen trickle
    if (this._foodIn.length < nCol) {
      this._foodIn = new Float64Array(nCol);
      this._foodOut = new Float64Array(nCol);
    }
    const foodIn = this._foodIn;
    const foodOut = this._foodOut;
    for (let c = 0; c < nCol; c++) {
      foodIn[c] = 0;
      foodOut[c] = 0;
      const col = cols[c];
      const inVx = col.inVx;
      const inVy = col.inVy;
      for (let k = 0; k < gn; k++) {
        inVx[k] *= fDecay;
        inVy[k] *= fDecay;
      }
      if (hasContact) col.antDens.fill(0);

      col.hatchPulse = Math.max(0, col.hatchPulse - dt * 2.2);

      // Upkeep: every ant costs the store a little food per second
      const burn = col.count * this.upkeepRate * col.traits.upkeep * dt;
      const actualBurn = Math.min(col.food, burn);
      col.food -= actualBurn;
      foodOut[c] += actualBurn;

      // Brood incubation & hatching
      this._hatchDueBrood(c);
      // Surplus food becomes brood, at a rate proportional to the surplus
      const surplus = col.food - this.spawnThreshold;
      if (surplus > 0) col.broodAcc += this.birthRate * surplus * dt;
      while (col.broodAcc >= 1) {
        if (
          col.food < this.spawnThreshold + this.spawnCost
          || col.count + col.broodCount >= col.cap
          || col.broodCount >= BROOD_CAP
        ) {
          col.broodAcc = 0;
          break;
        }
        col.broodAcc -= 1;
        col.food -= this.spawnCost;
        foodOut[c] += this.spawnCost;
        if (this.broodTime <= 0.01) {
          if (this._spawnAnt(c, false) >= 0) {
            col.births++;
            col.hatchPulse = 1;
          }
        } else {
          this._enqueueBrood(col);
        }
      }

      // Queen trickle prevents permanent extinction
      if (col.count + col.broodCount < this.queenFloor) {
        col.queenTimer += dt;
        if (col.queenTimer >= this.queenInterval) {
          col.queenTimer = 0;
          if (this._spawnAnt(c, false) >= 0) {
            col.births++;
            col.hatchPulse = 1;
          }
        }
      } else {
        col.queenTimer = 0;
      }
    }

    // Rebuild per-colony density grid O(N) for contact interactions
    if (hasContact) {
      for (let i = 0; i < this.totalCount; i++) {
        const gx = Math.floor(this.ax[i] / CELL);
        const gy = Math.floor(this.ay[i] / CELL);
        if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) {
          cols[this.acol[i]].antDens[gy * gw + gx]++;
        }
      }
    }

    // Iterate backwards so O(1) swap-remove in _killAnt(i) never skips an ant
    for (let i = this.totalCount - 1; i >= 0; i--) {
      const c = this.acol[i];
      const col = cols[c];
      const tr = col.traits;
      const home = col.homePher;
      const foodP = col.foodPher;
      const repel = col.noEntryPher;
      const inVx = col.inVx;
      const inVy = col.inVy;
      const nestX = col.nest.x;
      const nestY = col.nest.y;
      const nestR2 = (col.nest.r * 0.9) ** 2;
      const nestSight2 = (col.nest.r + 14) ** 2;
      const dep = baseDep * tr.deposit;
      const starving = col.food <= 0.01;

      let x = this.ax[i];
      let y = this.ay[i];
      const curGx = Math.floor(x / CELL);
      const curGy = Math.floor(y / CELL);
      if (curGx >= 0 && curGx < gw && curGy >= 0 && curGy < gh && wall[curGy * gw + curGx]) {
        this._respawnAntInPlace(i);
        continue;
      }

      // Natural lifespan aging
      const age = this.aage[i] + dt;
      if (age >= this.alife[i]) {
        this._die(i);
        continue;
      }

      let h = this.ah[i];
      let state = this.astate[i];
      let carry = this.acarry[i];
      let trail = this.atrail[i] * decay;
      let hx = this.ahx[i];
      let hy = this.ahy[i];
      let conf = this.aconf[i] * confDecay;
      let energy = this.aenergy[i];
      let repelT = this.arepel[i];
      let bounceT = this.abounce[i] > 0 ? this.abounce[i] - dt : 0;
      let stepSpd = baseSpd * tr.speed;

      const curK = (curGy >= 0 && curGy < gh && curGx >= 0 && curGx < gw) ? curGy * gw + curGx : -1;
      const dxN = nestX - x;
      const dyN = nestY - y;
      const d2N = dxN * dxN + dyN * dyN;
      const inNest = d2N < nestR2;

      // Charged nest refill & path-integration reset
      if (inNest) {
        hx = 0;
        hy = 0;
        conf = 1;
        if (col.food > 0 && energy < 1) {
          if (refillCost <= 0) {
            energy = 1;
          } else {
            const need = (1 - energy) * refillCost;
            const paid = need < col.food ? need : col.food;
            col.food -= paid;
            foodOut[c] += paid;
            energy = Math.min(1, energy + paid / refillCost);
          }
        }
      }

      // Ongoing foraging travel cost vs. starvation drain
      let drain = 0;
      if (!inNest) {
        drain = state === 1 ? 0.0105 : 0.0085;
        if (starving) drain += 0.011 * (0.85 + 0.3 * ((i % 7) / 6));
      } else if (starving) {
        drain = 0.009;
      }

      // Multi-colony rival home-turf slowdown & contact energy cost
      if (nCol > 1 && curK >= 0) {
        let rivalHome = 0;
        if (this.homeTurf) {
          for (let r = 0; r < nCol; r++) {
            if (r !== c) rivalHome += cols[r].homePher[curK] / cols[r].traits.deposit;
          }
          if (rivalHome > 0.05) {
            stepSpd *= Math.max(0.55, 1 - this.turfSlow * Math.min(1, rivalHome));
          }
        }
        if (hasContact) {
          const turfMult = this.homeTurf ? (1 + this.turfBonus * rivalHome) : 1;
          const x0 = curGx > 0 ? curGx - 1 : 0;
          const x1 = curGx < gw - 1 ? curGx + 1 : gw - 1;
          const y0 = curGy > 0 ? curGy - 1 : 0;
          const y1 = curGy < gh - 1 ? curGy + 1 : gh - 1;
          let contact = 0;
          for (let r = 0; r < nCol; r++) {
            if (r === c) continue;
            const rDens = cols[r].antDens;
            let cnt = 0;
            for (let yy = y0; yy <= y1; yy++) {
              const row = yy * gw;
              for (let xx = x0; xx <= x1; xx++) cnt += rDens[row + xx];
            }
            if (cnt > 0) contact += cnt * cols[r].traits.fightStr;
          }
          if (contact > 0) drain += this.contactRate * (contact / tr.fightStr) * turfMult;
        }
      }

      energy -= drain * dt;
      if (energy <= 0) {
        this._die(i);
        continue;
      }

      if (state === 0) {
        const fk = this._findFoodNearby(x, y);
        if (fk >= 0) {
          const fx = (fk % gw) * CELL + 1;
          const fy = ((fk / gw) | 0) * CELL + 1;
          const dx = fx - x;
          const dy = fy - y;
          if (dx * dx + dy * dy < 16) {
            const take = Math.min(tr.carry, food[fk]);
            this._setFoodCell(fk, food[fk] - take);
            carry = take;
            if (food[fk] === 0 && this._findFoodNearby(x, y) < 0) {
              repel[fk] = Math.min(1, repel[fk] + 0.85);
              repelT = 1.35;
            }
            state = 1;
            h += Math.PI + (rand() - 0.5) * 0.4;
            trail = 1;
          } else {
            const target = Math.atan2(dy, dx);
            let diff = target - h;
            while (diff > Math.PI) diff -= TAU;
            while (diff < -Math.PI) diff += TAU;
            h += Math.max(-this.turnRate * dt * 2.2, Math.min(this.turnRate * dt * 2.2, diff));
          }
        } else {
          const sC = this._sampleFoodForColony(x, y, h, 0, c);
          const sL = this._sampleFoodForColony(x, y, h, -this.sensorAngle, c);
          const sR = this._sampleFoodForColony(x, y, h, this.sensorAngle, c);
          h = this._steerWeber(h, sL, sC, sR, dt, true);

          if (curK >= 0 && foodP[curK] > 0.14 && !Number.isNaN(sC) && sC < 0.03) {
            repelT = Math.max(repelT, 1.0);
          }

          const lx = Math.floor((x + Math.cos(h) * 5) / CELL);
          const ly = Math.floor((y + Math.sin(h) * 5) / CELL);
          if (lx >= 0 && lx < gw && ly >= 0 && ly < gh) {
            const lk = ly * gw + lx;
            if (Math.cos(h) * inVx[lk] + Math.sin(h) * inVy[lk] < -0.15) {
              h += 2.3 * dt;
              stepSpd *= 0.84;
            }
          }
        }
      } else {
        if (inNest) {
          const amt = carry > 0 ? carry : 1;
          col.delivered += amt;
          col.food += amt;
          foodIn[c] += amt;
          carry = 0;
          if (refillCost <= 0) {
            energy = 1;
          } else {
            const need = (1 - energy) * refillCost;
            const paid = need < col.food ? need : col.food;
            col.food -= paid;
            foodOut[c] += paid;
            energy = Math.min(1, energy + paid / refillCost);
          }
          hx = 0;
          hy = 0;
          conf = 1;
          state = 0;
          h += Math.PI + (rand() - 0.5) * 0.45;
          trail = 1;
        } else if (d2N < nestSight2) {
          const target = Math.atan2(dyN, dxN);
          let diff = target - h;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          h += Math.max(-this.turnRate * dt * 2.2, Math.min(this.turnRate * dt * 2.2, diff));
        } else {
          const sC = this._sampleSensor(x, y, h, 0, home);
          const sL = this._sampleSensor(x, y, h, -this.sensorAngle, home);
          const sR = this._sampleSensor(x, y, h, this.sensorAngle, home);
          h = this._steerWeber(h, sL, sC, sR, dt, false);

          const homeSig = (Number.isNaN(sL) || sL < 0 ? 0 : sL)
            + (Number.isNaN(sC) || sC < 0 ? 0 : sC)
            + (Number.isNaN(sR) || sR < 0 ? 0 : sR);
          if (hx * hx + hy * hy > 64) {
            const homeAng = Math.atan2(-hy, -hx);
            let diff = homeAng - h;
            while (diff > Math.PI) diff -= TAU;
            while (diff < -Math.PI) diff += TAU;
            const piWeight = conf * Math.max(0.08, 1 - homeSig * 2.2);
            const maxTurn = this.turnRate * dt * 0.85;
            h += Math.max(-maxTurn, Math.min(maxTurn, diff)) * piWeight;
          }
        }
      }

      // Organic wander jitter (scaled by species; scouts break out of stale loops after long search)
      const loopBreak = (state === 0 && trail < 0.05) ? 2.2 : 1.0;
      h += (rand() - 0.5) * baseWander * tr.wander * loopBreak * dt * 5.2;

      const ch = Math.cos(h);
      const sh = Math.sin(h);
      let nx = x + ch * stepSpd * dt;
      let ny = y + sh * stepSpd * dt;

      let bounced = false;
      if (nx < 3) { nx = 3; h = Math.PI - h + (rand() - 0.5) * 0.4; bounced = true; }
      else if (nx > worldW - 3) { nx = worldW - 3; h = Math.PI - h + (rand() - 0.5) * 0.4; bounced = true; }
      if (ny < 3) { ny = 3; h = -h + (rand() - 0.5) * 0.4; bounced = true; }
      else if (ny > worldH - 3) { ny = worldH - 3; h = -h + (rand() - 0.5) * 0.4; bounced = true; }

      const gx = Math.floor(nx / CELL);
      const gy = Math.floor(ny / CELL);
      if (!bounced && gx >= 0 && gx < gw && gy >= 0 && gy < gh && wall[gy * gw + gx]) {
        const prevGx = Math.floor(x / CELL);
        const prevGy = Math.floor(y / CELL);
        const hitX = gx !== prevGx && wall[prevGy * gw + gx];
        const hitY = gy !== prevGy && wall[gy * gw + prevGx];
        if (hitX && !hitY) {
          h = Math.PI - h + (rand() - 0.5) * 0.5;
        } else if (hitY && !hitX) {
          h = -h + (rand() - 0.5) * 0.5;
        } else {
          h += Math.PI + (rand() - 0.5) * 1.1;
          if (state === 0) repelT = Math.max(repelT, 1.25);
        }
        if (state === 0 && bounceT > 0) repelT = Math.max(repelT, 1.25);
        bounceT = 0.75;
        nx = x;
        ny = y;
      }

      const mdx = nx - x;
      const mdy = ny - y;
      const mdist = Math.hypot(mdx, mdy);
      if (mdist > 0) {
        hx += mdx + (rand() - 0.5) * mdist * 0.22;
        hy += mdy + (rand() - 0.5) * mdist * 0.22;
      }

      const dk = Math.floor(ny / CELL) * gw + Math.floor(nx / CELL);
      if (dk >= 0 && dk < gn && !wall[dk]) {
        if (trail > 0.02) {
          const dropField = state === 0 ? home : foodP;
          const cur = dropField[dk] + dep * trail * 1.45;
          dropField[dk] = cur > 1 ? 1 : cur;
        }
        if (repelT > 0) {
          repelT -= dt;
          const rCur = repel[dk] + dep * 0.95;
          repel[dk] = rCur > 1 ? 1 : rCur;
        }
        if (state === 1) {
          const vx = inVx[dk] + ch * 0.55;
          const vy = inVy[dk] + sh * 0.55;
          inVx[dk] = vx > 1 ? 1 : (vx < -1 ? -1 : vx);
          inVy[dk] = vy > 1 ? 1 : (vy < -1 ? -1 : vy);
        }
      }

      this.ax[i] = nx;
      this.ay[i] = ny;
      this.ah[i] = h;
      this.astate[i] = state;
      this.acarry[i] = carry;
      this.atrail[i] = trail;
      this.ahx[i] = hx;
      this.ahy[i] = hy;
      this.aconf[i] = conf;
      this.aenergy[i] = energy;
      this.aage[i] = age;
      this.arepel[i] = repelT > 0 ? repelT : 0;
      this.abounce[i] = bounceT > 0 ? bounceT : 0;
    }

    // Update smoothed net food flow per colony
    const alpha = Math.min(1, dt * 0.35);
    for (let c = 0; c < nCol; c++) {
      const instFlow = (foodIn[c] - foodOut[c]) / dt;
      cols[c].netFoodFlow += (instFlow - cols[c].netFoodFlow) * alpha;
    }

    // Throttle pheromone diffusion/evaporation to 20 Hz for speed
    this._pherAcc += dt;
    if (this._pherAcc >= 0.05) {
      const pdt = this._pherAcc;
      this._pherAcc = 0;
      for (let c = 0; c < nCol; c++) {
        const col = cols[c];
        this._diffuseAndEvaporate(col.homePher, pdt, 1);
        this._diffuseAndEvaporate(col.foodPher, pdt, 1);
        this._diffuseAndEvaporate(col.noEntryPher, pdt, 2.6);
      }
    }
  }
}
