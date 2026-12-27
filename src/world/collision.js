// Va chạm: hộp xoay quanh trục đứng + mái dốc, tra cứu nhanh bằng lưới ô.
const CELL = 24, N = 48, OFF = (N * CELL) / 2;

export class Collision {
  constructor() { this.list = []; this.grid = Array.from({ length: N * N }, () => []); this.stamp = 0; }

  /** Hộp: tâm (x,z), góc xoay yaw, nửa bề rộng hw/hd, từ cao độ y0 đến y1. roof = {h, ow, od, iw, id} nếu có mái dốc. */
  add(x, z, yaw, hw, hd, y0, y1, roof = null) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const b = { x, z, c, s, hw, hd, y0, y1, roof, stamp: 0, top: roof ? y1 + roof.h : y1 };
    const ow = roof ? Math.max(roof.ow, hw) : hw, od = roof ? Math.max(roof.od, hd) : hd;
    const ex = Math.abs(c) * ow + Math.abs(s) * od, ez = Math.abs(s) * ow + Math.abs(c) * od;
    b.ex = ex; b.ez = ez;
    this.list.push(b);
    const i0 = this.ci(x - ex), i1 = this.ci(x + ex), j0 = this.ci(z - ez), j1 = this.ci(z + ez);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) this.grid[i * N + j].push(b);
    return b;
  }
  ci(v) { const i = Math.floor((v + OFF) / CELL); return i < 0 ? 0 : i >= N ? N - 1 : i; }

  /** Đẩy hình cầu ra khỏi vật cản. Gọi cb(nx,ny,nz) cho mỗi mặt chạm. */
  resolve(p, r, cb) {
    const st = ++this.stamp;
    const i0 = this.ci(p.x - r), i1 = this.ci(p.x + r), j0 = this.ci(p.z - r), j1 = this.ci(p.z + r);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cell = this.grid[i * N + j];
      for (let k = 0; k < cell.length; k++) {
        const b = cell[k]; if (b.stamp === st) continue; b.stamp = st;
        if (p.y + r < b.y0 || p.y - r > b.top) continue;
        const dx = p.x - b.x, dz = p.z - b.z;
        const lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
        if (b.roof && p.y > b.y1 - 0.6) { if (this.roofHit(b, p, lx, lz, r, cb)) continue; }
        const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz)), qy = Math.max(b.y0, Math.min(b.y1, p.y));
        let nx = lx - qx, ny = p.y - qy, nz = lz - qz; const d2 = nx * nx + ny * ny + nz * nz;
        if (d2 > r * r) continue;
        let pen;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); nx /= d; ny /= d; nz /= d; pen = r - d; } else {
          const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz), pt = b.y1 - p.y;
          nx = ny = nz = 0;
          if (pt < px && pt < pz) { ny = 1; pen = pt + r; } else if (px < pz) { nx = Math.sign(lx) || 1; pen = px + r; } else { nz = Math.sign(lz) || 1; pen = pz + r; }
        }
        const wx = nx * b.c - nz * b.s, wz = nx * b.s + nz * b.c;
        p.x += wx * pen; p.y += ny * pen; p.z += wz * pen;
        cb(wx, ny, wz, b);
      }
    }
  }
  roofHit(b, p, lx, lz, r, cb) {
    const R = b.roof, ax = Math.abs(lx), az = Math.abs(lz);
    if (ax > R.ow || az > R.od) return false;
    const tx = (R.ow - ax) / (R.ow - R.iw), tz = (R.od - az) / (R.od - R.id), onX = tx < tz, t = Math.min(tx, tz, 1);
    const y = b.y1 + R.h * Math.pow(t, 1.45);
    if (p.y - r > y || p.y < y - 3.2) return p.y > b.y1 + R.h * 0.4;
    const run = onX ? R.ow - R.iw : R.od - R.id, sl = t >= 1 ? 0 : (R.h * 1.45 * Math.pow(Math.max(t, 0.02), 0.45)) / run;
    const l = Math.hypot(1, sl); let nx = 0, nz = 0; const ny = 1 / l;
    if (onX) nx = (Math.sign(lx) * sl) / l; else nz = (Math.sign(lz) * sl) / l;
    p.y = y + r;
    cb(nx * b.c - nz * b.s, ny, nx * b.s + nz * b.c, b);
    return true;
  }

  /** Bắn tia; trả về {t, x,y,z, nx,ny,nz, box} hoặc null. */
  ray(ox, oy, oz, dx, dy, dz, max, out = {}) {
    const st = ++this.stamp; let best = max, hit = null, bnx = 0, bny = 0, bnz = 0;
    // duyệt ô theo DDA
    let i = Math.floor((ox + OFF) / CELL), j = Math.floor((oz + OFF) / CELL);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, tdx = Math.abs(CELL / (dx || 1e-9)), tdz = Math.abs(CELL / (dz || 1e-9));
    let tx = ((dx > 0 ? (i + 1) * CELL : i * CELL) - OFF - ox) / (dx || 1e-9), tz = ((dz > 0 ? (j + 1) * CELL : j * CELL) - OFF - oz) / (dz || 1e-9), tc = 0;
    if (dx === 0) tx = Infinity; if (dz === 0) tz = Infinity;
    while (tc <= best) {
      if (i >= 0 && j >= 0 && i < N && j < N) {
        const cell = this.grid[i * N + j];
        for (let k = 0; k < cell.length; k++) {
          const b = cell[k]; if (b.stamp === st) continue; b.stamp = st;
          const px = ox - b.x, pz = oz - b.z;
          const lx = px * b.c + pz * b.s, lz = -px * b.s + pz * b.c, rx = dx * b.c + dz * b.s, rz = -dx * b.s + dz * b.c;
          const y1 = b.roof ? b.y1 + b.roof.h * 0.35 : b.y1;
          let t0 = 0, t1 = best, ax = -1, sg = 0;
          let inv = 1 / (rx || 1e-9), a = (-b.hw - lx) * inv, c = (b.hw - lx) * inv, s = -1; if (a > c) { const q = a; a = c; c = q; s = 1; }
          if (a > t0) { t0 = a; ax = 0; sg = s; } if (c < t1) t1 = c; if (t0 > t1) continue;
          inv = 1 / (dy || 1e-9); a = (b.y0 - oy) * inv; c = (y1 - oy) * inv; s = -1; if (a > c) { const q = a; a = c; c = q; s = 1; }
          if (a > t0) { t0 = a; ax = 1; sg = s; } if (c < t1) t1 = c; if (t0 > t1) continue;
          inv = 1 / (rz || 1e-9); a = (-b.hd - lz) * inv; c = (b.hd - lz) * inv; s = -1; if (a > c) { const q = a; a = c; c = q; s = 1; }
          if (a > t0) { t0 = a; ax = 2; sg = s; } if (c < t1) t1 = c; if (t0 > t1 || ax < 0) continue;
          if (t0 < best) { best = t0; hit = b; bnx = ax === 0 ? sg * b.c : ax === 2 ? -sg * b.s : 0; bny = ax === 1 ? sg : 0; bnz = ax === 0 ? sg * b.s : ax === 2 ? sg * b.c : 0; }
        }
      }
      if (tx < tz) { tc = tx; tx += tdx; i += si; } else { tc = tz; tz += tdz; j += sj; }
      if (tc === Infinity) break;
    }
    if (!hit) return null;
    out.t = best; out.x = ox + dx * best; out.y = oy + dy * best; out.z = oz + dz * best; out.nx = bnx; out.ny = bny; out.nz = bnz; out.box = hit;
    return out;
  }
}
