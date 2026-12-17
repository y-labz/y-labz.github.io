// Lattice Boltzmann solver: D2Q9 for the flow (BGK collision with a
// Smagorinsky eddy viscosity so hand-drawn shapes don't blow it up),
// plus an optional D2Q5 temperature field coupled by Boussinesq buoyancy.
//
// Lattice y = 0 is the BOTTOM row. Cell codes in `solid`:
//   0 fluid, 1 wall (hot wall in Rayleigh-Benard), 2 cold wall, 3 obstacle.
// The floor and lid (rows 0 and ny-1) are free-slip walls: flow slides
// along them without friction. Drawn obstacles are no-slip. For heat, walls 1/2
// hold a fixed temperature and obstacles are insulating.
//-----------------------------------------------------
const FLUID = 0, WALL = 1, COLD = 2, OBST = 3;
const UMAX2 = 0.22 * 0.22;   // speed cap (lattice units), see step()

class LBM {
  constructor(o) {
    this.kind = o.kind;            // "channel" or "rb"
    this.nx = o.nx; this.ny = o.ny;
    const N = this.N = o.nx * o.ny;
    this.thermal = o.kind === "rb";
    this.nu = o.nu;                // kinematic viscosity (lattice units)
    this.kappa = o.kappa || 0;     // thermal diffusivity
    this.gbeta = o.gbeta || 0;     // buoyancy g*beta (DeltaT = 1)
    this.U0 = o.U0 || 0;           // inlet speed
    this.Cs = 0.12;                // Smagorinsky constant
    this.f = new Float32Array(9 * N);
    this.f2 = new Float32Array(9 * N);
    if (this.thermal) {
      this.g = new Float32Array(5 * N);
      this.g2 = new Float32Array(5 * N);
    }
    this.rho = new Float32Array(N);
    this.ux = new Float32Array(N);
    this.uy = new Float32Array(N);
    this.T = new Float32Array(N);
    this.solid = new Uint8Array(N);
    this.owner = new Int32Array(N);   // which drawn obstacle owns a cell
    this.reset();
  }

  reset() {
    const { nx, ny, N } = this;
    this.steps = 0;
    this.solid.fill(0);
    this.owner.fill(0);
    for (let x = 0; x < nx; x++) {
      this.solid[x] = WALL;                                       // bottom
      this.solid[(ny - 1) * nx + x] = this.thermal ? COLD : WALL; // top
    }
    for (let k = 0; k < N; k++) {
      const y = (k / nx) | 0;
      let T = 0.5;
      if (this.thermal) {
        // conduction profile (hot below, cold above) plus a little noise:
        // unstable, so it soon rolls over into convection
        const h = (y - 0.5) / (ny - 2), x = k % nx;
        T = 1 - h + Math.sin(Math.PI * h) * (0.06 * (Math.random() - 0.5)
          + 0.08 * Math.cos(2 * Math.PI * 2 * x / nx));
        if (y === 0) T = 1; else if (y === ny - 1) T = 0;
      }
      this.T[k] = T;
      this.setEquilibrium(k, 1, 0, 0, T);
    }
  }

  // write equilibrium populations into the current buffers at cell k
  setEquilibrium(k, rho, ux, uy, T) {
    const { N, f } = this;
    const usq = 1.5 * (ux * ux + uy * uy);
    const eq = (w, cu) => w * rho * (1 + 3 * cu + 4.5 * cu * cu - usq);
    f[k] = eq(4 / 9, 0);
    f[N + k] = eq(1 / 9, ux);
    f[2 * N + k] = eq(1 / 9, uy);
    f[3 * N + k] = eq(1 / 9, -ux);
    f[4 * N + k] = eq(1 / 9, -uy);
    f[5 * N + k] = eq(1 / 36, ux + uy);
    f[6 * N + k] = eq(1 / 36, -ux + uy);
    f[7 * N + k] = eq(1 / 36, -ux - uy);
    f[8 * N + k] = eq(1 / 36, ux - uy);
    this.rho[k] = rho; this.ux[k] = ux; this.uy[k] = uy;
    if (this.thermal) {
      const g = this.g;
      g[k] = T / 3;
      g[N + k] = T / 6 * (1 + 3 * ux);
      g[2 * N + k] = T / 6 * (1 + 3 * uy);
      g[3 * N + k] = T / 6 * (1 - 3 * ux);
      g[4 * N + k] = T / 6 * (1 - 3 * uy);
      this.T[k] = T;
    }
  }

  inletSpeed() {
    // ramp up gently so the start doesn't slam the walls
    return this.U0 * Math.min(1, this.steps / 400);
  }

  // turn a cell into an obstacle
  block(k, id) {
    if (this.solid[k] !== FLUID) return false;
    this.solid[k] = OBST;
    this.owner[k] = id;
    this.ux[k] = 0; this.uy[k] = 0;
    return true;
  }

  // turn an obstacle cell back into resting fluid
  release(k) {
    if (this.solid[k] !== OBST) return;
    this.solid[k] = FLUID;
    this.owner[k] = 0;
    let T = 0.5;
    if (this.thermal) {
      // borrow the temperature of the surrounding fluid
      const { nx, solid } = this;
      let s = 0, n = 0;
      for (const d of [1, -1, nx, -nx]) {
        const j = k + d;
        if (j >= 0 && j < this.N && solid[j] !== OBST) { s += this.T[j]; n++; }
      }
      if (n) T = s / n;
    }
    this.setEquilibrium(k, 1, 0, 0, T);
  }

  step() {
    const { nx, ny, N, solid, rho, ux, uy, T } = this;
    const f = this.f, fo = this.f2;
    const thermal = this.thermal;
    const g = this.g, go = this.g2;
    const periodic = this.kind === "rb";
    const tau0 = 3 * this.nu + 0.5;
    const tau0sq = tau0 * tau0;
    const smag = 18 * Math.SQRT2 * this.Cs * this.Cs;
    const omT = 1 / (3 * this.kappa + 0.5);
    const gbeta = this.gbeta;
    const x0 = periodic ? 0 : 1, x1 = periodic ? nx : nx - 1;
    const w0 = 4 / 9, w1 = 1 / 9, w2 = 1 / 36;

    for (let y = 1; y < ny - 1; y++) {
      const row = y * nx, rowm = row - nx, rowp = row + nx;
      for (let x = x0; x < x1; x++) {
        const k = row + x;
        if (solid[k]) continue;
        const xm = x === 0 ? nx - 1 : x - 1;
        const xp = x === nx - 1 ? 0 : x + 1;
        const s1 = row + xm, s2 = rowm + x, s3 = row + xp, s4 = rowp + x;
        const s5 = rowm + xm, s6 = rowm + xp, s7 = rowp + xp, s8 = rowp + xm;

        // ---- temperature: stream (pull) + macroscopic T
        let Tk = 0.5, g0, g1, g2, g3, g4;
        if (thermal) {
          g0 = g[k];
          g1 = solid[s1] ? wallT(solid[s1], g[3 * N + k]) : g[N + s1];
          g2 = solid[s2] ? wallT(solid[s2], g[4 * N + k]) : g[2 * N + s2];
          g3 = solid[s3] ? wallT(solid[s3], g[N + k]) : g[3 * N + s3];
          g4 = solid[s4] ? wallT(solid[s4], g[2 * N + k]) : g[4 * N + s4];
          Tk = g0 + g1 + g2 + g3 + g4;
        }

        // ---- flow: stream (pull, half-way bounce-back at solids)
        const f0 = f[k];
        const f1 = solid[s1] ? f[3 * N + k] : f[N + s1];
        const f2_ = solid[s2] ? f[4 * N + k] : f[2 * N + s2];
        const f3 = solid[s3] ? f[N + k] : f[3 * N + s3];
        const f4 = solid[s4] ? f[2 * N + k] : f[4 * N + s4];
        // diagonals: the floor and lid are free-slip (mirror reflection, no
        // friction), drawn obstacles are no-slip (bounce straight back)
        const km = row + xm, kp = row + xp;
        const f5 = !solid[s5] ? f[5 * N + s5]
          : (y === 1 && !solid[km]) ? f[8 * N + km] : f[7 * N + k];
        const f6 = !solid[s6] ? f[6 * N + s6]
          : (y === 1 && !solid[kp]) ? f[7 * N + kp] : f[8 * N + k];
        const f7 = !solid[s7] ? f[7 * N + s7]
          : (y === ny - 2 && !solid[kp]) ? f[6 * N + kp] : f[5 * N + k];
        const f8 = !solid[s8] ? f[8 * N + s8]
          : (y === ny - 2 && !solid[km]) ? f[5 * N + km] : f[6 * N + k];

        const r = f0 + f1 + f2_ + f3 + f4 + f5 + f6 + f7 + f8;
        const ir = 1 / r;
        let vx = (f1 - f3 + f5 - f6 - f7 + f8) * ir;
        let vy = (f2_ - f4 + f5 + f6 - f7 - f8) * ir;
        // Boussinesq buoyancy: warm fluid is pushed up, cool fluid down
        const Fy = thermal ? gbeta * (Tk - 0.5) * r : 0;
        let ex = vx, ey = vy + tau0 * Fy * ir; // velocity-shift forcing
        // speed limit: a drawing that blocks most of the channel squeezes
        // the flow into jets fast enough to break the method (it only holds
        // well below the lattice speed of sound), so relax them to a cap
        const sp2 = ex * ex + ey * ey;
        if (sp2 > UMAX2) { const c = Math.sqrt(UMAX2 / sp2); ex *= c; ey *= c; }

        const usq = 1.5 * (ex * ex + ey * ey);
        const e1 = r * w1, e5 = r * w2;
        const q0 = r * w0 * (1 - usq);
        const q1 = e1 * (1 + 3 * ex + 4.5 * ex * ex - usq);
        const q3 = e1 * (1 - 3 * ex + 4.5 * ex * ex - usq);
        const q2 = e1 * (1 + 3 * ey + 4.5 * ey * ey - usq);
        const q4 = e1 * (1 - 3 * ey + 4.5 * ey * ey - usq);
        const a = ex + ey, b = -ex + ey;
        const q5 = e5 * (1 + 3 * a + 4.5 * a * a - usq);
        const q7 = e5 * (1 - 3 * a + 4.5 * a * a - usq);
        const q6 = e5 * (1 + 3 * b + 4.5 * b * b - usq);
        const q8 = e5 * (1 - 3 * b + 4.5 * b * b - usq);
        const n1 = f1 - q1, n2 = f2_ - q2, n3 = f3 - q3, n4 = f4 - q4;
        const n5 = f5 - q5, n6 = f6 - q6, n7 = f7 - q7, n8 = f8 - q8;
        // Smagorinsky: more viscosity where the strain rate is high
        const pxx = n1 + n3 + n5 + n6 + n7 + n8;
        const pyy = n2 + n4 + n5 + n6 + n7 + n8;
        const pxy = n5 - n6 + n7 - n8;
        const Q = Math.sqrt(pxx * pxx + pyy * pyy + 2 * pxy * pxy);
        const om = 2 / (tau0 + Math.sqrt(tau0sq + smag * Q * ir));

        fo[k] = f0 - om * (f0 - q0);
        fo[N + k] = f1 - om * n1;
        fo[2 * N + k] = f2_ - om * n2;
        fo[3 * N + k] = f3 - om * n3;
        fo[4 * N + k] = f4 - om * n4;
        fo[5 * N + k] = f5 - om * n5;
        fo[6 * N + k] = f6 - om * n6;
        fo[7 * N + k] = f7 - om * n7;
        fo[8 * N + k] = f8 - om * n8;

        vy += 0.5 * Fy * ir;
        rho[k] = r; ux[k] = vx; uy[k] = vy;

        if (thermal) {
          const t6 = Tk / 6;
          go[k] = g0 - omT * (g0 - Tk / 3);
          go[N + k] = g1 - omT * (g1 - t6 * (1 + 3 * vx));
          go[2 * N + k] = g2 - omT * (g2 - t6 * (1 + 3 * vy));
          go[3 * N + k] = g3 - omT * (g3 - t6 * (1 - 3 * vx));
          go[4 * N + k] = g4 - omT * (g4 - t6 * (1 - 3 * vy));
          T[k] = Tk;
        }
      }
    }

    if (!periodic) {
      // inlet: column 0 is held at equilibrium with the inlet speed
      const U = this.inletSpeed();
      const usq = 1.5 * U * U;
      const eqs = [
        w0 * (1 - usq),
        w1 * (1 + 3 * U + 4.5 * U * U - usq), w1 * (1 - usq),
        w1 * (1 - 3 * U + 4.5 * U * U - usq), w1 * (1 - usq),
        w2 * (1 + 3 * U + 4.5 * U * U - usq), w2 * (1 - 3 * U + 4.5 * U * U - usq),
        w2 * (1 - 3 * U + 4.5 * U * U - usq), w2 * (1 + 3 * U + 4.5 * U * U - usq),
      ];
      for (let y = 1; y < ny - 1; y++) {
        const k0 = y * nx, kl = k0 + nx - 1;
        for (let i = 0; i < 9; i++) fo[i * N + k0] = eqs[i];
        ux[k0] = U; uy[k0] = 0; rho[k0] = 1;
        // outlet: equilibrium at density 1 with the velocity next to it
        const vx = ux[kl - 1], vy = uy[kl - 1];
        const vsq = 1.5 * (vx * vx + vy * vy);
        const a = vx + vy, b = -vx + vy;
        fo[kl] = w0 * (1 - vsq);
        fo[N + kl] = w1 * (1 + 3 * vx + 4.5 * vx * vx - vsq);
        fo[2 * N + kl] = w1 * (1 + 3 * vy + 4.5 * vy * vy - vsq);
        fo[3 * N + kl] = w1 * (1 - 3 * vx + 4.5 * vx * vx - vsq);
        fo[4 * N + kl] = w1 * (1 - 3 * vy + 4.5 * vy * vy - vsq);
        fo[5 * N + kl] = w2 * (1 + 3 * a + 4.5 * a * a - vsq);
        fo[6 * N + kl] = w2 * (1 + 3 * b + 4.5 * b * b - vsq);
        fo[7 * N + kl] = w2 * (1 - 3 * a + 4.5 * a * a - vsq);
        fo[8 * N + kl] = w2 * (1 - 3 * b + 4.5 * b * b - vsq);
        ux[kl] = vx; uy[kl] = vy; rho[kl] = 1;
      }
    }

    this.f = fo; this.f2 = f;
    if (thermal) { this.g = go; this.g2 = g; }
    this.steps++;
  }

  // vorticity (curl of u) at an interior cell
  curl(k) {
    const { nx, uy, ux } = this;
    return (uy[k + 1] - uy[k - 1] - ux[k + nx] + ux[k - nx]) * 0.5;
  }

  // bilinear velocity at a point (cell centres sit on integer coords)
  velocityAt(px, py, out) {
    const { nx, ny, ux, uy } = this;
    if (this.kind === "rb") px = ((px % nx) + nx) % nx;
    let x = Math.floor(px), y = Math.floor(py);
    const fx = px - x, fy = py - y;
    if (y < 0) y = 0; if (y > ny - 2) y = ny - 2;
    let xa = x, xb = x + 1;
    if (this.kind === "rb") { xa = (xa + nx) % nx; xb = xb % nx; }
    else { if (xa < 0) xa = 0; if (xb > nx - 1) xb = nx - 1; if (xa > nx - 1) xa = nx - 1; }
    const k00 = y * nx + xa, k10 = y * nx + xb, k01 = k00 + nx, k11 = k10 + nx;
    const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    out[0] = ux[k00] * a + ux[k10] * b + ux[k01] * c + ux[k11] * d;
    out[1] = uy[k00] * a + uy[k10] * b + uy[k01] * c + uy[k11] * d;
  }

  healthy() {
    const r = this.rho[(this.ny >> 1) * this.nx + (this.nx >> 1)];
    return Number.isFinite(r) && r > 0.2 && r < 5;
  }
}

// thermal boundary seen from fluid: fixed-temperature walls use
// anti-bounce-back (T_wall = 1 hot, 0 cold), obstacles are insulating
function wallT(code, gopp) {
  if (code === OBST) return gopp;
  return code === WALL ? -gopp + 1 / 3 : -gopp;
}
