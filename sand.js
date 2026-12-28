/* ---------- 2. Sand: a height map that slumps at sand's angle of repose. No drawing code here. ---------- */
const drySlope = 0.62;
const Sand = {
  W: 30,
  D: 20,
  NX: 241,
  NZ: 161,
  CELL: 0.125,
  DEPTH: 1.2,
  slope: drySlope,
  setDamp(on) {
    this.damp = Number(on);
    this.slope = on ? 1.35 : drySlope;
    this.busy = true;
  },
  busy: false,
};
{
  const { NX, NZ, CELL, W, D } = Sand,
    h = (Sand.h = new Float32Array(NX * NZ));
  Sand.fresh = () => {
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++)
        h[j * NX + i] =
          Sand.DEPTH +
          0.07 * Math.sin(i * 0.05 + j * 0.03) +
          0.05 * Math.sin(j * 0.09 - i * 0.021) +
          0.03 * Math.sin(i * 0.17 + 2) * Math.sin(j * 0.14);
  };
  const gi = (x) => (x + W / 2) / CELL,
    gj = (z) => (z + D / 2) / CELL,
    cl = (v, a, b) => (v < a ? a : v > b ? b : v);
  Sand.at = (x, z) => {
    const a = cl(gi(x), 0, NX - 1.001),
      b = cl(gj(z), 0, NZ - 1.001),
      i = a | 0,
      j = b | 0,
      u = a - i,
      v = b - j,
      k = j * NX + i;
    return (
      (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) +
      (h[k + NX] * (1 - u) + h[k + NX + 1] * u) * v
    );
  };
  const each = (x, z, r, f) => {
    const a = gi(x),
      b = gj(z),
      q = r / CELL,
      i0 = Math.max(0, Math.ceil(a - q)),
      i1 = Math.min(NX - 1, Math.floor(a + q)),
      j0 = Math.max(0, Math.ceil(b - q)),
      j1 = Math.min(NZ - 1, Math.floor(b + q));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = i - a,
          dz = j - b,
          d = Math.hypot(dx, dz) / q;
        if (d <= 1) f(j * NX + i, d, dx / q, dz / q);
      }
  };
  // push sand out of the way; nothing is lost, it lands in a ring, mostly ahead of the hand
  Sand.dig = (x, z, r, dx, dz, amt, was, cut) => {
    let vol = 0,
      tot = 0;
    const W = was ? 2.5 : 1.9;
    each(x, z, r, (k, d) => {
      let m = Math.min(h[k], amt * (1 - d * d));
      if (was)
        m = Math.max(
          0,
          Math.min(
            h[k],
            amt * (1 - d ** 4),
            h[k] - was[k] + cut * (1 - d ** 4),
          ),
        );
      h[k] -= m;
      vol += m;
    });
    if (!vol) return;
    const wt = (d, a, b) =>
      d < 0.62
        ? 0
        : (1 - Math.abs(d - 0.8) / 0.2) *
          Math.max(0.15, 1 + (a * dx + b * dz) / d);
    each(x, z, r * W, (k, d, a, b) => {
      const w = wt(d, a, b);
      if (w > 0) tot += w;
    });
    if (tot)
      each(x, z, r * W, (k, d, a, b) => {
        const w = wt(d, a, b);
        if (w > 0) h[k] += (vol * w) / tot;
      });
    Sand.busy = true;
  };
  Sand.pour = (x, z, r, amt) => {
    each(x, z, r, (k, d) => {
      if (h[k] < 6) h[k] += amt * (1 - d * d) * (0.7 + Math.random() * 0.6);
    });
    Sand.busy = true;
  };
  Sand.smooth = (x, z, r, amt) => {
    let s = 0,
      n = 0;
    each(x, z, r, (k, d) => {
      const w = 1 - d * d;
      s += h[k] * w;
      n += w;
    });
    if (!n) return;
    s /= n;
    each(x, z, r, (k, d) => {
      h[k] += (s - h[k]) * amt * (1 - d * d);
    });
    Sand.busy = true;
  };
  let flip = 0;
  // the most sand each spot can hold: just under the rim at the walls, higher toward the middle. The rest spills out.
  const lid = new Float32Array(NX * NZ),
    grip = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const k = j * NX + i;
      lid[k] = Math.min(
        6,
        2.45 + Math.min(i, j, NX - 1 - i, NZ - 1 - j) * CELL * 0.6,
      );
      grip[k] =
        1 +
        0.09 *
          Math.sin(i * 0.23 + Math.sin(j * 0.17) * 2) *
          Math.sin(j * 0.21 + Math.sin(i * 0.13) * 2);
    }
  Sand.trim = () => {
    for (let k = 0; k < h.length; k++) if (h[k] > lid[k]) h[k] = lid[k];
  };
  Sand.step = () => {
    // one pass of slumping toward 16 directions, so piles come out round; returns whether anything still moves
    const mx = Sand.slope * CELL;
    let most = 0;
    flip ^= 1;
    const go = (a, b, m) => {
      const d = h[a] - h[b];
      m *= grip[a];
      if (d > m) {
        const q = (d - m) * 0.22;
        h[a] -= q;
        h[b] += q;
        if (q > most) most = q;
      } else if (d < -m) {
        const q = (-d - m) * 0.22;
        h[a] += q;
        h[b] -= q;
        if (q > most) most = q;
      }
    };
    for (let jj = 0; jj < NZ; jj++) {
      const j = flip ? jj : NZ - 1 - jj,
        J = j < NZ - 1,
        JJ = j < NZ - 2;
      for (let ii = 0; ii < NX; ii++) {
        const i = flip ? ii : NX - 1 - ii,
          k = j * NX + i;
        if (i < NX - 1) go(k, k + 1, mx);
        if (J) {
          go(k, k + NX, mx);
          if (i < NX - 1) go(k, k + NX + 1, mx * 1.4142);
          if (i) go(k, k + NX - 1, mx * 1.4142);
          if (i < NX - 2) go(k, k + NX + 2, mx * 2.236);
          if (i > 1) go(k, k + NX - 2, mx * 2.236);
        }
        if (JJ) {
          if (i < NX - 1) go(k, k + 2 * NX + 1, mx * 2.236);
          if (i) go(k, k + 2 * NX - 1, mx * 2.236);
        }
        // a ridge or crack one grain wide cannot stand
        if (i && j && i < NX - 1 && J) {
          const e = h[k] - (h[k - 1] + h[k + 1] + h[k - NX] + h[k + NX]) * 0.25;
          if (e > 0.05 || e < -0.05) {
            const q = (e - Math.sign(e) * 0.05) * 0.5;
            h[k] -= q;
            const w = q * 0.25;
            h[k - 1] += w;
            h[k + 1] += w;
            h[k - NX] += w;
            h[k + NX] += w;
          }
        }
      }
    }
    Sand.trim();
    return (Sand.busy = most > 0.0012);
  };
  Sand.pack = () => {
    const o = new Uint16Array(h.length);
    for (let i = 0; i < o.length; i++)
      o[i] = Math.min(65535, Math.max(0, h[i] * 8000));
    return o;
  };
  Sand.unpack = (o) => {
    for (let i = 0; i < o.length; i++) h[i] = o[i] / 8000;
    Sand.trim();
  };
  Sand.fresh();
}

export default Sand;
