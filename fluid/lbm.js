// Lattice Boltzmann solver: D2Q9 for the flow, plus an optional D2Q5
// temperature field coupled by Boussinesq buoyancy.
//
// Built to survive whatever gets drawn into it at low viscosity:
//  - recursive regularised collision (Latt & Chopard 2006, Malaspinas 2015):
//    each step the cell is rebuilt from equilibrium + stress, which throws
//    away the grid-scale noise plain BGK lets pile up;
//  - a Smagorinsky eddy viscosity where the strain is high;
//  - compression relaxed at once, which damps sound waves;
//  - an inlet pump that eases off when the channel is dammed (see step()).
//
// Lattice y = 0 is the BOTTOM row. Cell codes in `solid`:
//   0 fluid, 1 wall (hot wall in Rayleigh-Benard), 2 cold wall, 3 obstacle.
// The floor and lid (rows 0 and ny-1) are free-slip walls: flow slides
// along them without friction. Drawn obstacles are no-slip. For heat, walls 1/2
// hold a fixed temperature and obstacles are insulating.
//-----------------------------------------------------
const FLUID = 0, WALL = 1, COLD = 2, OBST = 3;
// Speed limits, in lattice units (sound travels at 0.577). From USOFT up the
// fluid is made thicker, fully so at UFULL; at UHARD it is simply held back.
// Normally none of them is reached, because the pump keeps the flow slower.
const USOFT = 0.25, UFULL = 0.33, UHARD = 0.45;
// Inlet pump: aims to keep the fastest speed anywhere under VSAFE (easing off
// at rate PRATE per step, never below PMIN of full speed), and eases off as
// the density just inside the inlet rises from DR0 to DRMAX above the outlet's
// (followed at rate PRATE_P, and not during the first PSTART steps, when the
// fluid is still being set in motion). Past DRMAX a relief valve opens, fully
// so at DRMAX + RW.
const VSAFE = 0.25, PMIN = 0.3, PRATE = 0.002, PRATE_P = 0.004, PSTART = 1500;
const DR0 = 0.055, DRMAX = 0.09, RW = 0.05;

// write the equilibrium for density r and velocity (vx, vy) into cell k of fo
function putEquilibrium(fo, N, k, r, vx, vy) {
  const r1 = r / 9, r2 = r / 36;
  const vsq = 1.5 * (vx * vx + vy * vy), a = vx + vy, b = -vx + vy;
  fo[k] = r * 4 / 9 * (1 - vsq);
  fo[N + k] = r1 * (1 + 3 * vx + 4.5 * vx * vx - vsq);
  fo[2 * N + k] = r1 * (1 + 3 * vy + 4.5 * vy * vy - vsq);
  fo[3 * N + k] = r1 * (1 - 3 * vx + 4.5 * vx * vx - vsq);
  fo[4 * N + k] = r1 * (1 - 3 * vy + 4.5 * vy * vy - vsq);
  fo[5 * N + k] = r2 * (1 + 3 * a + 4.5 * a * a - vsq);
  fo[6 * N + k] = r2 * (1 + 3 * b + 4.5 * b * b - vsq);
  fo[7 * N + k] = r2 * (1 - 3 * a + 4.5 * a * a - vsq);
  fo[8 * N + k] = r2 * (1 - 3 * b + 4.5 * b * b - vsq);
}

export class LBM {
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
    this.omBulk = 1;               // relaxation rate of compression (1 = at once)
    this.PrT = 0.85;               // turbulent Prandtl number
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
    this.pump = this.pumpV = this.pumpP = 1;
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
    const tauT0 = 3 * this.kappa + 0.5;
    const iprt = 1 / this.PrT;
    const keepBulk = 1 - this.omBulk;
    const gbeta = this.gbeta;
    const x0 = periodic ? 0 : 1, x1 = periodic ? nx : nx - 1;
    const w0 = 4 / 9, w1 = 1 / 9, w2 = 1 / 36;
    let vmax2 = 0;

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
        // Boussinesq buoyancy: warm fluid is pushed up, cool fluid down
        const Fy = thermal ? gbeta * (Tk - 0.5) * r : 0;
        // fluid velocity (with half of this step's push, after Guo et al.)
        let vx = (f1 - f3 + f5 - f6 - f7 + f8) * ir;
        let vy = (f2_ - f4 + f5 + f6 - f7 - f8 + 0.5 * Fy) * ir;
        // speed limits: the method only holds well below the lattice speed
        // of sound, so a jet that gets near it is thickened, then held back
        const sp2 = vx * vx + vy * vy;
        if (sp2 > vmax2) vmax2 = sp2;
        let thick = 0;
        if (sp2 > USOFT * USOFT) {
          const sp = Math.sqrt(sp2);
          thick = Math.min(1, (sp - USOFT) / (UFULL - USOFT));
          if (sp > UHARD) { const c = UHARD / sp; vx *= c; vy *= c; }
        }

        // equilibrium
        const usq = 1.5 * (vx * vx + vy * vy);
        const e1 = r * w1, e5 = r * w2;
        const q0 = r * w0 * (1 - usq);
        const q1 = e1 * (1 + 3 * vx + 4.5 * vx * vx - usq);
        const q3 = e1 * (1 - 3 * vx + 4.5 * vx * vx - usq);
        const q2 = e1 * (1 + 3 * vy + 4.5 * vy * vy - usq);
        const q4 = e1 * (1 - 3 * vy + 4.5 * vy * vy - usq);
        const a = vx + vy, b = -vx + vy;
        const q5 = e5 * (1 + 3 * a + 4.5 * a * a - usq);
        const q7 = e5 * (1 - 3 * a + 4.5 * a * a - usq);
        const q6 = e5 * (1 + 3 * b + 4.5 * b * b - usq);
        const q8 = e5 * (1 - 3 * b + 4.5 * b * b - usq);
        // how far the cell is from equilibrium, as a stress tensor
        const n1 = f1 - q1, n2 = f2_ - q2, n3 = f3 - q3, n4 = f4 - q4;
        const n5 = f5 - q5, n6 = f6 - q6, n7 = f7 - q7, n8 = f8 - q8;
        const pxx = n1 + n3 + n5 + n6 + n7 + n8;
        const pyy = n2 + n4 + n5 + n6 + n7 + n8;
        const pxy = n5 - n6 + n7 - n8;
        // Smagorinsky: more viscosity where the strain rate is high
        const Q = Math.sqrt(pxx * pxx + pyy * pyy + 2 * pxy * pxy);
        let tau = 0.5 * (tau0 + Math.sqrt(tau0sq + smag * Q * ir));
        if (thick > 0 && tau < 1) tau += thick * (1 - tau);
        const om = 1 / tau;

        // Regularised collision: rebuild the cell from equilibrium plus its
        // stress only. Everything else in the nine numbers is grid noise
        // ("ghost modes") and is thrown away every step. Shear relaxes at
        // the rate that sets the viscosity; compression relaxes fast, which
        // damps the sound waves that drawing and melting kick up.
        const tr = keepBulk * (pxx + pyy);
        const dv = (1 - om) * (pxx - pyy), sxy = (1 - om) * pxy;
        const sxx = 0.5 * (tr + dv), syy = 0.5 * (tr - dv);
        const a1 = sxx / 3 - syy / 6, a2 = syy / 3 - sxx / 6;
        // third-order terms (the two this lattice can carry): without them a
        // short shear wave grows in fast flow and shows up as ripples
        const A3 = r * vx * vx * vy + 2 * vx * sxy + vy * sxx;
        const B3 = r * vx * vy * vy + 2 * vy * sxy + vx * syy;
        const hA = 0.5 * A3, hB = 0.5 * B3, dP = 0.25 * (A3 + B3), dM = 0.25 * (A3 - B3);
        const a5 = tr / 12 + sxy / 4, a6 = tr / 12 - sxy / 4;
        if (thermal) {
          // buoyancy enters as a source term: half a push of momentum (the
          // other half is already in vy) plus its small share of the stress
          const h1 = 1.5 * Fy * w1, h5 = h1 * 0.25;
          const c1 = (1 - 0.5 * om) * Fy * w1, c5 = c1 * 0.25, y6 = 6 * vy, x9 = 9 * vx;
          fo[k] = q0 - tr * (2 / 3) - 12 * c1 * vy;
          fo[N + k] = q1 + a1 - hB - 3 * c1 * vy;
          fo[2 * N + k] = q2 + a2 - hA + h1 + c1 * y6;
          fo[3 * N + k] = q3 + a1 + hB - 3 * c1 * vy;
          fo[4 * N + k] = q4 + a2 + hA - h1 + c1 * y6;
          fo[5 * N + k] = q5 + a5 + dP + h5 + c5 * (x9 + y6);
          fo[6 * N + k] = q6 + a6 + dM + h5 + c5 * (y6 - x9);
          fo[7 * N + k] = q7 + a5 - dP - h5 + c5 * (x9 + y6);
          fo[8 * N + k] = q8 + a6 - dM - h5 + c5 * (y6 - x9);
        } else {
          fo[k] = q0 - tr * (2 / 3);
          fo[N + k] = q1 + a1 - hB;
          fo[2 * N + k] = q2 + a2 - hA;
          fo[3 * N + k] = q3 + a1 + hB;
          fo[4 * N + k] = q4 + a2 + hA;
          fo[5 * N + k] = q5 + a5 + dP;
          fo[6 * N + k] = q6 + a6 + dM;
          fo[7 * N + k] = q7 + a5 - dP;
          fo[8 * N + k] = q8 + a6 - dM;
        }
        rho[k] = r; ux[k] = vx; uy[k] = vy;

        if (thermal) {
          // Heat, same recipe: equilibrium plus the heat flux only. Where the
          // flow is turbulent the eddies mix heat too (turbulent Prandtl PRT).
          const tauT = tauT0 + (tau - tau0) * iprt;
          const kp = 0.5 * (1 - 1 / tauT);
          const hx = kp * (g1 - g3 - Tk * vx), hy = kp * (g2 - g4 - Tk * vy);
          const t6 = Tk / 6;
          go[k] = Tk / 3;
          go[N + k] = t6 * (1 + 3 * vx) + hx;
          go[2 * N + k] = t6 * (1 + 3 * vy) + hy;
          go[3 * N + k] = t6 * (1 - 3 * vx) - hx;
          go[4 * N + k] = t6 * (1 - 3 * vy) - hy;
          T[k] = Tk;
        }
      }
    }

    if (!periodic) {
      // Inlet: a pump that pushes fluid in at a set speed. A drawing that
      // blocks most of the channel would make it force the same flow through
      // a narrow gap, as a jet near the speed of sound, which neither this
      // method nor a real pump can deliver. So the pump eases off in two cases:
      //  - the fastest speed anywhere is above VSAFE (slowly, down to PMIN);
      //  - pressure is building behind a dam: the density just inside the
      //    inlet has risen DR0 above the outlet's (stops at DRMAX).
      let sum = 0;
      for (let y = 1; y < ny - 1; y++) sum += rho[y * nx + 2];
      const drho = sum / (ny - 2) - 1;
      this.pumpV = Math.min(1, Math.max(PMIN,
        this.pumpV + PRATE * (1 - Math.sqrt(vmax2) / VSAFE)));
      const want = this.steps < PSTART ? 1
        : Math.min(1, Math.max(0, (DRMAX - drho) / (DRMAX - DR0)));
      this.pumpP += (want - this.pumpP) * PRATE_P;   // slowly: a jittery pump makes ripples
      this.pump = this.pumpV * this.pumpP;
      const U = this.inletSpeed() * this.pump;
      // outlet: the density copies its neighbour, shifted so that the mean
      // over the outlet stays 1 (whirls leave without being squeezed)
      let so = 0;
      for (let y = 1; y < ny - 1; y++) so += rho[y * nx + nx - 2];
      const shift = 1 - so / (ny - 2);
      for (let y = 1; y < ny - 1; y++) {
        const k0 = y * nx, kl = k0 + nx - 1, kn = k0 + 1;
        // inlet: equilibrium at the pump speed and the density next door.
        // Only the speed along the channel is set: the sideways speed is
        // taken from next door (averaged over three rows), or the inlet
        // would shed a sheet of spin whenever the flow inside swayed.
        // Relief valve: where the density inside is over the limit, the
        // inlet turns from a pump into an open end held at the limit, so
        // fluid can flow back out through it.
        const rn = rho[kn];
        let open = (rn - 1 - DRMAX) / RW;
        open = open < 0 ? 0 : open > 1 ? 1 : open;
        const ri = rn + open * (1 + DRMAX - rn);
        const ui = U * (1 - open) + open * Math.min(0, ux[kn]);
        const vi = 0.5 * uy[kn] + 0.25 * (uy[kn - nx] + uy[kn + nx]);
        putEquilibrium(fo, N, k0, ri, ui, vi);
        ux[k0] = ui; uy[k0] = vi; rho[k0] = ri;
        // outlet: equilibrium with the velocity next to it; anything that
        // flows back in through the outlet enters at rest
        let vx = ux[kl - 1], vy = uy[kl - 1];
        if (vx < 0) { vx = 0; vy = 0; }
        const ro = rho[kl - 1] + shift;
        putEquilibrium(fo, N, kl, ro, vx, vy);
        ux[kl] = vx; uy[kl] = vy; rho[kl] = ro;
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
