//-----------------------------------------------------
const banner = `
░█░░█░░░░█░░█▀▀▄░█▀▀▄░▀▀█
░█▄▄█░▀▀░█░░█▄▄█░█▀▀▄░▄▀▒
░▄▄▄▀░░░░▀▀░▀░░▀░▀▀▀▀░▀▀▀
`;

// config
const CW = 960;          // canvas width, the height follows the camera
const HOLD_REACH = 1.5;  // seconds to hold a hand in a ring
const HOLD_WIDE = 3;     // seconds to hold a two hand pose
const CIRCLE_TURNS = 2;  // turns per circle task
const CIRCLE_SECONDS = 6; // seconds per turn, slow is the point
const GAP = 0.8;         // pause between two tasks, seconds
const HAND_LOST = 0.6;   // a hand not seen for this long is gone, seconds
const DROP_AFTER = 0.35; // a carried thing drops when the hand stays open this long
const NO_HANDS_PAUSE = 2; // the clock stops when no hand is seen this long
const BREATH_IN = 4;     // seconds, in through the nose
const BREATH_OUT = 6;    // seconds, a long breath out calms down
const REST_BREATHS = 2;  // breaths in the break at the end of a round
const DRAW_FPS = 60;     // no need to paint faster, even on a 240 Hz screen
const POINTS = { reach: 10, carry: 20, wide: 30, circle: 30, breath: 10 };
const COLORS = {
  bg: '#151823', text: '#C0CAF5', green: '#9ECE6A', orange: '#FF9E64',
  cyan: '#2AC3DE', blue: '#7AA2F7', dim: '#414868', red: '#F7768E',
};
// ?demo in the url: play with the mouse, no camera (for testing only,
// the mouse will not relax your shoulders)
const QUERY = new URLSearchParams(location.search);
const DEMO = QUERY.has('demo');
// the hand tracking library: MediaPipe, or ml5 with ?tracker=ml5
const USE_ML5 = QUERY.get('tracker') === 'ml5';
const MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/' +
  'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const ML5 = 'https://cdn.jsdelivr.net/npm/ml5@1.5.1/dist/ml5.min.js';

// state
let CH = 540;            // canvas height
let phase = 'idle';      // idle, loading, play, done
let hands = [];          // tracked hands, positions 0..1, mirrored like a mirror
let tracker = null;      // the hand tracking model
let stream = null;       // the camera
let queue = [];          // tasks of the current round
let task = null;         // the task on screen
let round = 0;
let gap = 0;             // countdown to the next task
let remaining = 0;       // seconds left on the clock
let noHands = 0;         // seconds without any hand
let score = 0;
let counts = { reach: 0, carry: 0, wide: 0, circle: 0, breath: 0 };
let reachScale = 0.85;   // how far out the targets are
let flash = null;        // "+10" popups
let tracking = { count: 0, since: 0, rate: 0 }; // hand model runs per second
let breathT = 0;         // seconds into the breathing rhythm

//-----------------------------------------------------
// small dom helper
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

const mainWindow = document.getElementById("main");
const canvas = el('canvas', { id: 'game', width: CW, height: CH });
const ctx = canvas.getContext('2d');
const video = el('video', { autoplay: true, muted: true, playsInline: true });
const stage = el('div', { id: 'stage', className: 'box' }, canvas);
const panel = el('div', { id: 'panel', className: 'box' });
mainWindow.append(stage, panel);

const durationSelect = el('select', { id: 'duration' },
  el('option', { value: 120, textContent: '2 min' }),
  el('option', { value: 180, textContent: '3 min', selected: true }),
  el('option', { value: 300, textContent: '5 min' }));
const reachSelect = el('select', { id: 'reach' },
  el('option', { value: 0.7, textContent: 'near' }),
  el('option', { value: 0.85, textContent: 'normal', selected: true }),
  el('option', { value: 1, textContent: 'far' }));
const startBtn = el('button', { className: 'btn primary', textContent: 'Start' });
const statusBar = el('span', { id: 'statusbar' });
const board = el('div', { id: 'board' });
const logWindow = el('div', { id: 'log' });

panel.append(
  el('div', { id: 'banner', textContent: banner }),
  el('div', { id: 'title', textContent: '> Desk Sports' }),
  el('div', { id: 'intro', textContent:
    'Move your arms, relax your shoulders. Sit back until the camera sees ' +
    'your raised hands. Move slow, breathe, stop if something hurts.' }),
  el('div', { className: 'row' },
    el('div', { className: 'field' },
      el('label', { htmlFor: 'duration', textContent: 'Session:' }), durationSelect),
    el('div', { className: 'field' },
      el('label', { htmlFor: 'reach', textContent: 'Reach:' }), reachSelect)),
  el('div', { className: 'row' }, startBtn),
  el('div', {}, statusBar),
  board,
  logWindow,
);

function setStatus(text, busy) {
  statusBar.textContent = `[ ${text} ]`;
  statusBar.classList.toggle('busy', Boolean(busy));
}

const clock = (s) => {
  const t = Math.max(0, Math.ceil(s));
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
};

function log(message) {
  const lines = logWindow.textContent ? logWindow.textContent.split('\n') : [];
  lines.push(message);
  logWindow.textContent = lines.slice(-6).join('\n');
}

function updateBoard() {
  board.textContent =
    `time   ${clock(remaining)}\n` +
    `score  ${score}\n` +
    `reach ${counts.reach}  carry ${counts.carry}  wide ${counts.wide}\n` +
    `circle ${counts.circle}  breath ${counts.breath}` +
    (stream && tracker ? `\ntracking ${tracking.rate}/s ${tracker.name}` : '');
}

reachSelect.addEventListener('change', () => {
  reachScale = Number(reachSelect.value);
});

//-----------------------------------------------------
// hands: from the ml5 results to a few tracked, smoothed hands

// keypoint numbers of the hand model
const WRIST = 0;
const PALM = [0, 5, 9, 17];
const FINGERS = [[6, 8], [10, 12], [14, 16], [18, 20]]; // [middle joint, tip]
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

// found: one entry per hand, { pts: 21 points 0..1 of the picture,
// pts3: the same points in 3d, if the model has them }
function gotHands(found) {
  const now = performance.now();
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;

  const seen = found
    .filter((h) => h.pts && h.pts.length >= 21)
    .map((h) => {
      const k = h.pts;
      // the 3d points do not care which way the hand is turned, so they
      // tell a fist from an open hand better than the flat picture
      const k3 = h.pts3 && h.pts3.length >= 21 ? h.pts3 : null;
      const d = k3
        ? (a, b) => Math.hypot(k3[a].x - k3[b].x, k3[a].y - k3[b].y, k3[a].z - k3[b].z)
        : (a, b) => Math.hypot((k[a].x - k[b].x) * vw, (k[a].y - k[b].y) * vh);
      // a finger is stretched when its tip is further away from the wrist
      // than its middle joint. Measured on photos: the tip is 1.15 to 1.5
      // times as far on an open hand, 0.6 to 0.8 times in a fist
      const stretched = FINGERS.filter(([mid, tip]) => (
        d(tip, WRIST) > d(mid, WRIST)
      )).length;
      let x = 0, y = 0;
      for (const i of PALM) { x += k[i].x / PALM.length; y += k[i].y / PALM.length; }
      return {
        tx: 1 - x, // mirrored
        ty: y,
        pts: k.map((p) => ({ x: 1 - p.x, y: p.y })),
        // 0 or 1 finger out: fist. 3 or 4: open. 2: no idea, keep the last
        pose: stretched <= 1 ? 'fist' : stretched >= 3 ? 'open' : null,
      };
    });

  // match what the model sees to the hands we already follow
  const free = new Set(hands);
  for (const s of seen) {
    let best = null;
    let bestD = 0.35;
    for (const h of free) {
      const dist = Math.hypot(h.tx - s.tx, h.ty - s.ty);
      if (dist < bestD) { best = h; bestD = dist; }
    }
    if (best) {
      free.delete(best);
    } else if (hands.length < 2) {
      best = { x: s.tx, y: s.ty, fist: false, votes: 0 };
      hands.push(best);
    } else {
      continue;
    }
    best.tx = s.tx;
    best.ty = s.ty;
    best.pts = s.pts;
    best.last = now;
    // a pose has to show up twice in a row before it counts
    if (s.pose && (s.pose === 'fist') !== best.fist) {
      if (++best.votes >= 2) { best.fist = !best.fist; best.votes = 0; }
    } else {
      best.votes = 0;
    }
  }
}

function updateHands(dt) {
  const now = performance.now();
  hands = hands.filter((h) => now - h.last < HAND_LOST * 1000);
  const k = Math.min(1, dt * 30);
  for (const h of hands) {
    h.x += (h.tx - h.x) * k;
    h.y += (h.ty - h.y) * k;
  }
}

// demo mode: the mouse is one hand, its mirror image the other one
if (DEMO) {
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, fist: false, votes: 0, last: 0 };
  const twin = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, fist: false, votes: 0, last: 0 };
  const move = (e) => {
    const box = canvas.getBoundingClientRect();
    mouse.tx = (e.clientX - box.left) / box.width;
    mouse.ty = (e.clientY - box.top) / box.height;
    twin.tx = 1 - mouse.tx;
    // diagonal two hand poses need the twin on the other height
    const diagonal = task && task.type === 'wide' && task.a.y !== task.b.y;
    twin.ty = diagonal ? 1 - mouse.ty : mouse.ty;
    mouse.last = twin.last = performance.now() + 1e9; // never lost
    if (!hands.includes(mouse)) hands = [mouse, twin];
  };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', (e) => { move(e); mouse.fist = true; });
  window.addEventListener('pointerup', () => { mouse.fist = false; });
}

//-----------------------------------------------------
// tasks. Positions are 0..1 of the screen, made for a body in the middle:
// up high, far out to the sides, and across.
const R = 0.075 * CW; // radius of a target ring, px

// pull a position towards the middle for a shorter reach
const place = (x, y) => ({
  x: (0.5 + (x - 0.5) * reachScale) * CW,
  y: (0.5 + (y - 0.5) * reachScale) * CH,
});
const px = (h) => ({ x: h.x * CW, y: h.y * CH });
const inside = (h, p, r = R) => {
  const q = px(h);
  return Math.hypot(q.x - p.x, q.y - p.y) < r;
};

function reach(x, y) {
  return {
    type: 'reach',
    hint: 'REACH: hold a hand in the ring',
    at: place(x, y),
    progress: 0,
    update(dt) {
      const hit = hands.some((h) => inside(h, this.at));
      this.progress += hit ? dt / HOLD_REACH : -dt / HOLD_REACH / 2;
      this.progress = Math.max(0, this.progress);
      return this.progress >= 1;
    },
    draw() {
      drawRing(this.at, R, COLORS.orange, this.progress);
    },
  };
}

function wide(a, b) {
  return {
    type: 'wide',
    hint: 'WIDE: one hand in each ring, hold and breathe',
    a: place(a[0], a[1]),
    b: place(b[0], b[1]),
    progress: 0,
    update(dt) {
      const [h1, h2] = hands;
      const hit = h1 && h2 && (
        (inside(h1, this.a) && inside(h2, this.b)) ||
        (inside(h2, this.a) && inside(h1, this.b)));
      this.progress += hit ? dt / HOLD_WIDE : -dt / HOLD_WIDE / 2;
      this.progress = Math.max(0, this.progress);
      return this.progress >= 1;
    },
    draw() {
      ctx.strokeStyle = COLORS.dim;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.moveTo(this.a.x, this.a.y);
      ctx.lineTo(this.b.x, this.b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      drawRing(this.a, R, COLORS.blue, this.progress);
      drawRing(this.b, R, COLORS.blue, this.progress);
    },
  };
}

function carry(from, to) {
  return {
    type: 'carry',
    hint: 'CARRY: make a fist on the ball, bring it to the box',
    item: place(from[0], from[1]),
    box: place(to[0], to[1]),
    holder: null,
    open: 0, // how long the holding hand has been open, seconds
    update(dt) {
      if (this.holder && !hands.includes(this.holder)) this.holder = null; // lost
      if (!this.holder) {
        this.holder = hands.find((h) => h.fist && inside(h, this.item)) || null;
        this.open = 0;
        return false;
      }
      this.item = px(this.holder);
      // in the box: done, no need to let go at the right moment
      if (Math.hypot(this.item.x - this.box.x, this.item.y - this.box.y) < R * 1.2) return true;
      // a fist seen as open for a blink does not drop the ball, only a
      // hand that stays open does
      this.open = this.holder.fist ? 0 : this.open + dt;
      if (this.open > DROP_AFTER) this.holder = null;
      return false;
    },
    draw() {
      const s = R * 1.2;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 4;
      ctx.strokeRect(this.box.x - s, this.box.y - s, s * 2, s * 2);
      label('box', this.box.x, this.box.y + s + 18, COLORS.cyan);
      ctx.fillStyle = this.holder ? COLORS.green : COLORS.orange;
      ctx.beginPath();
      ctx.arc(this.item.x, this.item.y, R * 0.55, 0, Math.PI * 2);
      ctx.fill();
      if (!this.holder) drawRing(this.item, R, COLORS.orange, 0);
    },
  };
}

function circle(x, dir) {
  const radius = 0.3 * CH * reachScale;
  const total = CIRCLE_TURNS * Math.PI * 2;
  return {
    type: 'circle',
    hint: 'CIRCLE: follow the dot, nice and slow',
    c: place(x, 0.5),
    angle: 0,
    progress: 0,
    dot() {
      const a = -Math.PI / 2 + dir * this.angle;
      return { x: this.c.x + Math.cos(a) * radius, y: this.c.y + Math.sin(a) * radius };
    },
    update(dt) {
      // the dot only moves while a hand is on it, so there is no rush
      if (hands.some((h) => inside(h, this.dot(), R * 1.1))) {
        this.angle += dt * Math.PI * 2 / CIRCLE_SECONDS;
      }
      this.progress = this.angle / total;
      return this.progress >= 1;
    },
    draw() {
      ctx.strokeStyle = COLORS.dim;
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 12]);
      ctx.beginPath();
      ctx.arc(this.c.x, this.c.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      label(`${Math.min(CIRCLE_TURNS, Math.floor(this.angle / (Math.PI * 2)) + 1)}/${CIRCLE_TURNS}`,
        this.c.x, this.c.y + 6, COLORS.dim);
      drawRing(this.dot(), R * 0.8, COLORS.green, this.progress);
    },
  };
}

// the breathing rhythm: 0..1 for how full the lungs are
function breathNow() {
  const t = breathT % (BREATH_IN + BREATH_OUT);
  const inhale = t < BREATH_IN;
  const k = inhale
    ? 0.5 - 0.5 * Math.cos(Math.PI * t / BREATH_IN)
    : 0.5 + 0.5 * Math.cos(Math.PI * (t - BREATH_IN) / BREATH_OUT);
  return { inhale, k, left: Math.ceil(inhale ? BREATH_IN - t : BREATH_IN + BREATH_OUT - t) };
}

// a break: no hands needed, just follow the big circle
function breathe(n) {
  return {
    type: 'breath',
    rest: true, // the clock keeps running without hands
    hint: 'BREATHE: hands down, shoulders loose',
    c: { x: CW / 2, y: CH / 2 },
    time: 0,
    started: false,
    update(dt) {
      if (!this.started) { this.started = true; breathT = 0; } // start with a breath in
      this.time += dt;
      return this.time >= n * (BREATH_IN + BREATH_OUT);
    },
    draw() {
      const b = breathNow();
      const r = (0.12 + 0.2 * b.k) * CH;
      ctx.fillStyle = COLORS.cyan;
      ctx.globalAlpha = 0.12 + 0.18 * b.k;
      ctx.beginPath();
      ctx.arc(this.c.x, this.c.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = COLORS.dim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.c.x, this.c.y, 0.32 * CH, 0, Math.PI * 2);
      ctx.stroke();
      label(b.inhale ? 'breathe in' : 'breathe out', this.c.x, this.c.y, COLORS.text, 28);
      label(String(b.left), this.c.x, this.c.y + 34, COLORS.cyan, 24);
    },
  };
}

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// one round: reach up and out, carry across the body, open the chest,
// roll the shoulders, breathe. Where exactly is new every time, but both
// sides always get the same amount of work.
function buildRound() {
  const first = pick([0, 1]);          // the side that starts
  const side = (i, x) => ((i + first) % 2 ? 1 - x : x);
  const tasks = [];

  // reach: up high, far out, or right over the head
  for (let i = 0; i < 4; i++) {
    const zone = pick(['high', 'high', 'out', 'top']);
    if (zone === 'high') tasks.push(reach(side(i, rnd(0.1, 0.38)), rnd(0.08, 0.22)));
    else if (zone === 'out') tasks.push(reach(side(i, rnd(0.04, 0.12)), rnd(0.28, 0.62)));
    else tasks.push(reach(side(i, rnd(0.4, 0.5)), rnd(0.06, 0.1)));
  }

  // carry: across the body, mostly from high to low, sometimes lifting
  for (let i = 0; i < 2; i++) {
    const high = [side(i, rnd(0.1, 0.4)), rnd(0.1, 0.25)];
    const low = [side(i + 1, rnd(0.1, 0.3)), rnd(0.68, 0.8)];
    tasks.push(Math.random() < 0.3 ? carry(low, high) : carry(high, low));
  }

  // wide: two of the two hand poses
  const poses = ['Y', 'T', 'diagonal', 'diagonal2'];
  for (let i = 0; i < 2; i++) {
    const pose = poses.splice(Math.floor(Math.random() * poses.length), 1)[0];
    if (pose === 'Y') {
      const x = rnd(0.18, 0.3), y = rnd(0.08, 0.16);
      tasks.push(wide([x, y], [1 - x, y]));
    } else if (pose === 'T') {
      const x = rnd(0.05, 0.1), y = rnd(0.38, 0.5);
      tasks.push(wide([x, y], [1 - x, y]));
    } else {
      const x = rnd(0.1, 0.2), y = rnd(0.1, 0.2);
      const flip = pose === 'diagonal2';
      tasks.push(wide([flip ? 1 - x : x, y], [flip ? x : 1 - x, 1 - y]));
    }
  }

  // circle: one on each side
  for (let i = 0; i < 2; i++) {
    tasks.push(circle(side(i, rnd(0.24, 0.3)), pick([-1, 1])));
  }

  tasks.push(breathe(REST_BREATHS));
  return tasks;
}

function nextTask() {
  if (!queue.length) { queue = buildRound(); round++; }
  task = queue.shift();
}

//-----------------------------------------------------
// drawing
function label(text, x, y, color, size = 20, align = 'center') {
  ctx.font = `${size}px "font0", "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// a target ring with a progress arc
function drawRing(p, r, color, progress) {
  ctx.lineWidth = 4;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
  if (progress > 0) {
    ctx.lineWidth = 10;
    ctx.strokeStyle = COLORS.green;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress));
    ctx.stroke();
  }
}

function drawHands() {
  for (const h of hands) {
    const color = h.fist ? COLORS.orange : COLORS.cyan;
    if (h.pts) {
      ctx.strokeStyle = COLORS.green;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      for (const [a, b] of BONES) {
        ctx.moveTo(h.pts[a].x * CW, h.pts[a].y * CH);
        ctx.lineTo(h.pts[b].x * CW, h.pts[b].y * CH);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // the cursor: a ring for an open hand, a disc for a fist
    const p = px(h);
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, h.fist ? 16 : 22, 0, Math.PI * 2);
    if (h.fist) ctx.fill();
    else ctx.stroke();
  }
}

// the small breathing guide in the corner: grows on the way in,
// shrinks on the way out
function drawBreath() {
  const b = breathNow();
  const x = 56;
  const y = CH - 56;
  ctx.strokeStyle = COLORS.dim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.cyan;
  ctx.globalAlpha = 0.25 + 0.35 * b.k;
  ctx.beginPath();
  ctx.arc(x, y, 10 + 26 * b.k, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  label(b.inhale ? 'breathe in' : 'breathe out', x + 48, y + 6, COLORS.cyan, 20, 'left');
}

function drawCenter(lines) {
  ctx.fillStyle = 'rgba(21, 24, 35, 0.75)';
  ctx.fillRect(0, 0, CW, CH);
  const top = CH / 2 - (lines.length - 1) * 18;
  lines.forEach(([text, color, size], i) => {
    label(text, CW / 2, top + i * 36, color || COLORS.text, size || 22);
  });
}

function draw() {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, CW, CH);
  if (stream && video.readyState >= 2) {
    // the camera as a dim mirror
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.translate(CW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, CW, CH);
    ctx.restore();
  }

  if (phase === 'play') {
    if (!(task && task.rest && gap <= 0)) drawBreath();
    if (task && gap <= 0) task.draw();
    drawHands();
    label(clock(remaining), 16, 30, COLORS.green, 24, 'left');
    label(String(score), CW - 16, 30, COLORS.green, 24, 'right');
    if (paused()) {
      label('paused: show me your hands', CW / 2, CH / 2, COLORS.red, 24);
    } else if (task && gap <= 0) {
      label(task.hint, CW / 2, CH - 16, COLORS.text, 20);
    }
    if (flash && flash.t > 0) {
      ctx.globalAlpha = Math.min(1, flash.t * 2);
      label(flash.text, flash.x, flash.y - (1 - flash.t) * 40, COLORS.green, 32);
      ctx.globalAlpha = 1;
    }
  } else if (phase === 'idle') {
    drawCenter([
      ['DESK SPORTS', COLORS.orange, 32],
      ['a few minutes for your arms and shoulders'],
      ['REACH  hold a hand in the ring', COLORS.blue, 20],
      ['CARRY  fist to grab, bring it to the box', COLORS.blue, 20],
      ['WIDE   both hands, hold and breathe', COLORS.blue, 20],
      ['CIRCLE follow the dot, slow', COLORS.blue, 20],
      ['and keep breathing with the blue circle', COLORS.cyan, 20],
      [DEMO ? 'demo mode: the mouse is your hand' : 'press Start, allow the camera', COLORS.green],
    ]);
  } else if (phase === 'loading') {
    drawHands();
    drawCenter([['getting ready ...', COLORS.orange, 28]]);
  } else if (phase === 'done') {
    drawCenter([
      ['WELL DONE', COLORS.orange, 32],
      [`score ${score}`, COLORS.green, 28],
      [`reach ${counts.reach}  carry ${counts.carry}  wide ${counts.wide}  circle ${counts.circle}  breath ${counts.breath}`],
      ['roll your shoulders once more and get some water', COLORS.blue, 20],
    ]);
  }
}

//-----------------------------------------------------
// game loop
// no hands in sight: the clock waits, except in a breathing break
const paused = () => noHands > NO_HANDS_PAUSE && !(task && task.rest);

let lastFrame = performance.now();
let lastDraw = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  updateHands(dt);

  if (phase === 'play') {
    breathT += dt;
    noHands = hands.length ? 0 : noHands + dt;
    if (!paused()) {
      remaining -= dt;
      if (flash) flash.t -= dt;
      if (gap > 0) {
        gap -= dt;
      } else if (task && task.update(dt)) {
        const points = POINTS[task.type];
        score += points;
        counts[task.type]++;
        log(`[${clock(remaining)}] +${points} ${task.type}`);
        const at = task.at || task.box || task.c || { x: CW / 2, y: CH / 2 };
        flash = { text: `+${points}`, x: at.x, y: at.y, t: 1 };
        gap = GAP;
        nextTask();
      }
      updateBoard();
      if (remaining <= 0) finish();
    }
  }
  // painting is the heavy part and shares the graphics card with the
  // hand model, so do not paint more often than needed
  if (now - lastDraw >= 1000 / (DRAW_FPS + 1)) {
    lastDraw = now;
    draw();
  }
  requestAnimationFrame(frame);
}

//-----------------------------------------------------
// start and stop
async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('this browser gives no camera access');
  }
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    // a small picture is plenty for the hand model and much less work
    video: {
      facingMode: 'user',
      width: { ideal: 640 },
      height: { ideal: 360 },
      frameRate: { ideal: 30 },
    },
  });
  video.srcObject = stream;
  await video.play();
  // ml5 reads the size from these two attributes. Without them it gets
  // a 0 x 0 picture and never finds a hand
  video.width = video.videoWidth;
  video.height = video.videoHeight;
  // the canvas takes the shape of the camera picture
  CH = Math.round(CW * video.videoHeight / video.videoWidth);
  canvas.height = CH;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const tag = el('script', { src, onload: resolve });
    tag.onerror = () => reject(new Error('cannot load ' + src));
    document.head.appendChild(tag);
  });
}

// both libraries end up as the same thing for the game: detect(video)
// gives the hands as 21 points each, 0..1 of the picture
async function loadTracker() {
  if (USE_ML5) {
    await loadScript(ML5);
    const model = await ml5.handPose({ maxHands: 2, flipped: false });
    return {
      name: 'ml5 ' + ml5.tf.getBackend(),
      async detect() {
        const vw = video.videoWidth, vh = video.videoHeight;
        return (await model.detect(video)).map((h) => ({
          pts: h.keypoints.map((p) => ({ x: p.x / vw, y: p.y / vh })),
          pts3: h.keypoints3D,
        }));
      },
    };
  }
  const { FilesetResolver, HandLandmarker } = await import(MEDIAPIPE + '/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(MEDIAPIPE + '/wasm');
  const create = (delegate) => HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: HAND_MODEL, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
  // on the graphics card if possible, else on the processor
  let model;
  let where = 'gpu';
  try {
    model = await create('GPU');
  } catch (err) {
    where = 'cpu';
    model = await create('CPU');
  }
  return {
    name: 'mediapipe ' + where,
    async detect() {
      const r = model.detectForVideo(video, performance.now());
      return r.landmarks.map((pts, i) => ({ pts, pts3: r.worldLandmarks[i] }));
    },
  };
}

// look for hands once per new camera picture, never two runs at a time.
let detecting = false;
let loopId = 0; // a new id for every camera start, old loops see it and end
async function detectLoop(id) {
  if (!stream || id !== loopId) return;
  if (!detecting && video.readyState >= 2) {
    detecting = true;
    try {
      gotHands(await tracker.detect());
      const now = performance.now();
      tracking.count++;
      if (now - tracking.since >= 1000) {
        tracking.rate = Math.round(tracking.count * 1000 / (now - tracking.since));
        tracking.count = 0;
        tracking.since = now;
      }
    } catch (err) {
      console.error(err);
    }
    detecting = false;
  }
  if (!stream || id !== loopId) return;
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => detectLoop(id));
  else setTimeout(() => detectLoop(id), 33);
}

function stopCamera() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  if (!DEMO) hands = [];
}

async function start() {
  phase = 'loading';
  startBtn.disabled = true;
  try {
    if (!DEMO) {
      setStatus('waiting for the camera', true);
      await startCamera();
      if (!tracker) {
        setStatus('loading the hand model', true);
        tracker = await loadTracker();
      }
      tracking = { count: 0, since: performance.now(), rate: 0 };
      detectLoop(++loopId);
    }
  } catch (err) {
    stopCamera();
    phase = 'idle';
    startBtn.disabled = false;
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
    setStatus(denied ? 'camera not allowed' : 'no camera or no model', true);
    log(String(err && err.message ? err.message : err));
    log('tip: add ?demo to the url to look at the game with the mouse');
    return;
  }

  score = 0;
  counts = { reach: 0, carry: 0, wide: 0, circle: 0, breath: 0 };
  breathT = 0;
  round = 0;
  queue = [];
  gap = GAP;
  noHands = 0;
  flash = null;
  remaining = Number(durationSelect.value);
  reachScale = Number(reachSelect.value);
  logWindow.textContent = '';
  nextTask();
  updateBoard();
  phase = 'play';
  startBtn.disabled = false;
  startBtn.textContent = 'Stop';
  setStatus(DEMO ? 'demo mode, mouse only' : 'playing, camera is on');
}

function finish() {
  phase = 'done';
  task = null;
  stopCamera();
  startBtn.textContent = 'Again';
  setStatus(`done, score ${score}, camera is off`);
  log(`[00:00] session over, score ${score}`);
}

startBtn.addEventListener('click', () => {
  if (phase === 'play') finish();
  else if (phase !== 'loading') start();
});

setStatus(DEMO ? 'demo mode, mouse only' : 'camera is off');
remaining = Number(durationSelect.value);
updateBoard();
document.fonts.load('20px "font0"').catch(() => {});
requestAnimationFrame(frame);
