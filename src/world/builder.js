// Bộ dựng khối: tường mặt tiền, phào chỉ, mái ngói cong, chi tiết gỗ/kim loại/cây lá.
import * as THREE from 'three';

export const K = { stone: 0, wood: 1, metal: 2, leaf: 3, glow: 4, cloth: 5, copper: 6, brass: 7 };

const face = (yaw, w, d) => { // 4 mặt đứng: pháp tuyến N, tiếp tuyến T
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [
    { nx: -s, nz: c, tx: c, tz: s, hn: d / 2, ht: w / 2, axis: 2, sg: 1 },
    { nx: s, nz: -c, tx: -c, tz: -s, hn: d / 2, ht: w / 2, axis: 2, sg: -1 },
    { nx: c, nz: s, tx: s, tz: -c, hn: w / 2, ht: d / 2, axis: 0, sg: 1 },
    { nx: -c, nz: -s, tx: -s, tz: c, hn: w / 2, ht: d / 2, axis: 0, sg: -1 },
  ];
};
export { face as faces };

export class FacadeBuf {
  constructor() { this.p = []; this.n = []; this.f = []; this.s = []; this.c = []; this.i = []; }
  box(cx, cz, yaw, y0, w, h, d, style, seed, cw, fh, col, top = true) {
    face(yaw, w, d).forEach((F, k) => {
      const W = F.ht * 2, b = this.p.length / 3, X = cx + F.nx * F.hn, Z = cz + F.nz * F.hn;
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        this.p.push(X + F.tx * F.ht * u, y0 + h * v, Z + F.tz * F.ht * u);
        this.n.push(F.nx, 0, F.nz); this.f.push((u * 0.5 + 0.5) * W, h * v, W, h); this.s.push(style, seed + k * 1.37, cw, fh); this.c.push(...col);
      }
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    if (top) {
      const c = Math.cos(yaw), s = Math.sin(yaw), b = this.p.length / 3;
      for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
        const lx = (u * w) / 2, lz = (v * d) / 2;
        this.p.push(cx + lx * c - lz * s, y0 + h, cz + lx * s + lz * c); this.n.push(0, 1, 0);
        this.f.push(lx + w / 2, lz + d / 2, w, d); this.s.push(-1, seed, 1, 1); this.c.push(...col);
      }
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  build() {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3));
    g.setAttribute('aF', new F(this.f, 4)); g.setAttribute('aS', new F(this.s, 4)); g.setAttribute('color', new F(this.c, 3));
    g.setIndex(this.i); return g;
  }
}

export class KitBuf {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.k = []; this.i = []; this.m = null; }
  v(x, y, z, nx, ny, nz, u, v, c, k) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.k.push(k); return this.p.length / 3 - 1; }
  quad(a, b, c, d, col, k, uw, vh) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    uw ??= Math.hypot(ux, uy, uz); vh ??= Math.hypot(vx, vy, vz);
    const i = this.v(...a, nx, ny, nz, 0, 0, col, k); this.v(...b, nx, ny, nz, uw, 0, col, k); this.v(...c, nx, ny, nz, uw, vh, col, k); this.v(...d, nx, ny, nz, 0, vh, col, k);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Hộp tâm đáy (x,y,z), xoay yaw */
  box(x, y, z, w, h, d, col, k = 0, yaw = 0, skipBottom = false) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b, e) => [x + (a * w * c - e * d * s) / 2, y + b * h, z + (a * w * s + e * d * c) / 2];
    const q = [P(-1, 0, 1), P(1, 0, 1), P(1, 0, -1), P(-1, 0, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)];
    this.quad(q[0], q[1], q[5], q[4], col, k); this.quad(q[1], q[2], q[6], q[5], col, k); this.quad(q[2], q[3], q[7], q[6], col, k); this.quad(q[3], q[0], q[4], q[7], col, k);
    this.quad(q[4], q[5], q[6], q[7], col, k); if (!skipBottom) this.quad(q[3], q[2], q[1], q[0], col, k);
  }
  /** Khối tròn xoay quanh trục đứng; prof = [[bán kính, y], ...] */
  lathe(x, y, z, prof, col, k = 0, seg = 12, sx = 1, sz = 1) {
    let vv = 0; const base = this.p.length / 3;
    prof.forEach(([r, h], i) => {
      const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)]; const dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1;
      if (i) vv += Math.hypot(r - prof[i - 1][0], h - prof[i - 1][1]);
      for (let j = 0; j <= seg; j++) { const t = (j / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.v(x + c * r * sx, y + h, z + s * r * sz, (c * dh) / l, -dr / l, (s * dh) / l, (j / seg) * 6.283 * Math.max(r, 0.1), vv, col, k); }
    });
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  /** Ống nối hai điểm */
  tube(a, b, r, col, k = 2, seg = 5) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
    const h = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]]; const ul = Math.hypot(...u); u = u.map((q) => q / ul);
    const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; const base = this.p.length / 3;
    for (let j = 0; j <= seg; j++) { const t = (j / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = u[0] * c + w[0] * s, ny = u[1] * c + w[1] * s, nz = u[2] * c + w[2] * s;
      this.v(a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, j, 0, col, k); this.v(b[0] + nx * r, b[1] + ny * r, b[2] + nz * r, nx, ny, nz, j, l, col, k); }
    for (let j = 0; j < seg; j++) { const q = base + j * 2; this.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  /** Phào chạy quanh hình chữ nhật; prof = [[độ nhô, y], ...] từ dưới lên */
  ring(cx, cz, yaw, w, d, y, prof, col, k = 0, cap = false) {
    for (const F of face(yaw, w, d)) {
      const P = (sg, o, h) => { const t = F.ht + o, n = F.hn + o; return [cx + F.nx * n + F.tx * t * sg, y + h, cz + F.nz * n + F.tz * t * sg]; };
      for (let i = 0; i < prof.length - 1; i++) { const [o0, h0] = prof[i], [o1, h1] = prof[i + 1]; this.quad(P(-1, o0, h0), P(1, o0, h0), P(1, o1, h1), P(-1, o1, h1), col, k, F.ht * 2, Math.hypot(o1 - o0, h1 - h0)); }
    }
  }
  leafBlob(x, y, z, r, n, rng, cols, flat = 1) {
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, 6.283), e = Math.acos(rng.range(-0.5, 1)), rr = r * Math.cbrt(rng.range(0.25, 1)), s = r * rng.range(0.22, 0.42);
      const nx = Math.sin(e) * Math.cos(a), ny = Math.cos(e), nz = Math.sin(e) * Math.sin(a), px = x + nx * rr, py = y + ny * rr * flat, pz = z + nz * rr;
      const b = rng.range(0, 6.283), tx = Math.cos(b), tz = Math.sin(b), ty = rng.range(-0.6, 0.6), l = Math.hypot(tx, ty, tz), T = [tx / l, ty / l, tz / l];
      const B = [T[1] * nz - T[2] * ny + rng.range(-.3, .3), T[2] * nx - T[0] * nz, T[0] * ny - T[1] * nx]; const bl = Math.hypot(...B) || 1; const col = rng.pick(cols), sh = 0.55 + 0.6 * (ny * 0.5 + 0.5), c = col.map((q) => q * sh);
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => this.v(px + (T[0] * u + (B[0] / bl) * v) * s, py + (T[1] * u + (B[1] / bl) * v) * s, pz + (T[2] * u + (B[2] / bl) * v) * s, nx, ny * 0.8 + 0.3, nz, u * .5 + .5, v * .5 + .5, c, 3));
      this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  build() {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.u, 2)); g.setAttribute('color', new F(this.c, 3)); g.setAttribute('aK', new F(this.k, 1));
    g.setIndex(this.i); return g;
  }
}

export class RoofBuf {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  /** Mái ngói cong hất góc. inner = [iw, id] nửa bề rộng phần đỉnh (mái cụt) hoặc null = mái nóc */
  roof(kit, cx, cz, yaw, y, w, d, ov, h, inner, lift, col, trim) {
    let iw, id; if (inner) [iw, id] = inner; else { iw = Math.max(0.12, (w - d * 0.86) / 2); id = Math.max(0.12, (d - w * 0.86) / 2); }
    const NU = 10, NT = 5, th = 0.22, wood = [0.12, 0.062, 0.035];
    const corners = [];
    for (const F of face(yaw, w, d)) {
      const it = F.axis === 2 ? iw : id, inn = F.axis === 2 ? id : iw, ot = F.ht + ov, on = F.hn + ov, len = Math.hypot(on - inn, h);
      const P = (u, t) => { const au = Math.abs(u), q = 1 - t, fl = lift * 0.45 * Math.pow(au, 7) * q * q; const T = (ot + (it - ot) * t + fl) * u, N = on + (inn - on) * t + fl; return [cx + F.nx * N + F.tx * T, y + h * Math.pow(t, 1.45) + lift * Math.pow(au, 4.5) * Math.pow(q, 2.4), cz + F.nz * N + F.tz * T, T]; };
      const b = this.p.length / 3, e = 0.012;
      for (let j = 0; j <= NT; j++) for (let i = 0; i <= NU; i++) {
        let u = (i / NU) * 2 - 1; u = Math.sign(u) * Math.pow(Math.abs(u), 0.75); const t = j / NT, p = P(u, t);
        const pu0 = P(Math.max(-1, u - e), t), pu1 = P(Math.min(1, u + e), t), pt0 = P(u, Math.max(0, t - e)), pt1 = P(u, Math.min(1, t + e));
        const a = [pu1[0] - pu0[0], pu1[1] - pu0[1], pu1[2] - pu0[2]], c = [pt1[0] - pt0[0], pt1[1] - pt0[1], pt1[2] - pt0[2]];
        let n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; const l = Math.hypot(...n); n = l > 1e-9 ? n.map((q) => q / l) : [0, 1, 0];
        this.p.push(p[0], p[1], p[2]); this.n.push(...n); this.u.push(p[3], t * len); this.c.push(...col);
      }
      for (let j = 0; j < NT; j++) for (let i = 0; i < NU; i++) { const a = b + j * (NU + 1) + i, c = a + NU + 1; this.i.push(a, a + 1, c + 1, a, c + 1, c); }
      // diềm mái và mặt dưới bằng gỗ
      for (let i = 0; i < NU; i++) {
        const f = (q) => { const u = (q / NU) * 2 - 1; return Math.sign(u) * Math.pow(Math.abs(u), 0.75); };
        const A = P(f(i), 0), B = P(f(i + 1), 0), C = P(f(i + 1), 0.34), D = P(f(i), 0.34);
        const dn = (q, o) => [q[0], q[1] - o, q[2]];
        kit.quad(dn(A, th), dn(B, th), [B[0], B[1], B[2]], [A[0], A[1], A[2]], trim, K.stone);
        kit.quad(dn(D, th + .1), dn(C, th + .1), dn(B, th), dn(A, th), wood, K.wood);
      }
      corners.push([0, .14, .3, .5, .75, 1].map((t) => P(1, t)));
    }
    for (const c of corners) {
      for (let i = 0; i < c.length - 1; i++) kit.tube([c[i][0], c[i][1] + .08, c[i][2]], [c[i + 1][0], c[i + 1][1] + .08, c[i + 1][2]], .2, trim, K.stone, 5);
      const a = c[0], b = c[1], dx = a[0] - b[0], dz = a[2] - b[2], l = Math.hypot(dx, dz) || 1; // đầu đao
      kit.tube([a[0], a[1] + .08, a[2]], [a[0] + (dx / l) * .55, a[1] + .62, a[2] + (dz / l) * .55], .13, trim, K.stone, 5);
    }
    if (!inner) {
      const c = Math.cos(yaw), s = Math.sin(yaw), W = iw > id, L = Math.max(iw, id), ax = W ? [c, s] : [-s, c];
      kit.tube([cx - ax[0] * L, y + h + .1, cz - ax[1] * L], [cx + ax[0] * L, y + h + .1, cz + ax[1] * L], .3, trim, K.stone, 6);
    }
    return { h, ow: w / 2 + ov, od: d / 2 + ov, iw, id };
  }
  build() {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.u, 2)); g.setAttribute('color', new F(this.c, 3));
    g.setIndex(this.i); return g;
  }
}
