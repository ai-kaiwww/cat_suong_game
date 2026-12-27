// Nặn khối bằng trường khoảng cách rồi bọc lưới (surface nets), tự gán trọng số xương.
import * as THREE from 'three';

const cone = (p, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2]; let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t); };

/** prims: {a,b,ra,rb,bone,col,rough,k,sq:[sx,sy,sz] ép dẹt}. Trả về BufferGeometry có skinIndex/skinWeight. */
export function sculpt(prims, min, max, cell, displace, parent) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), P = [0, 0, 0], q = [0, 0, 0];
  const dist = (p, i) => { const r = prims[i]; if (r.sq) { q[0] = r.a[0] + (p[0] - r.a[0]) / r.sq[0]; q[1] = r.a[1] + (p[1] - r.a[1]) / r.sq[1]; q[2] = r.a[2] + (p[2] - r.a[2]) / r.sq[2]; return cone(q, r.a, r.b, r.ra, r.rb) * Math.min(...r.sq); } return cone(p, r.a, r.b, r.ra, r.rb); };
  const field = (p) => { let d = 9; for (let i = 0; i < prims.length; i++) { const e = dist(p, i), k = prims[i].k ?? .03; if (e > d + k) continue; if (d > e + k) { d = e; continue; } const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; } return displace ? d + displace(p) : d; };
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) { P[0] = min[0] + x * cell; P[1] = min[1] + y * cell; P[2] = min[2] + z * cell; F[i] = field(P); }
  const idx = new Int32Array(nx * ny * nz).fill(-1), pos = [], tri = [], at = (x, y, z) => x + nx * (y + ny * z), C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = C.map((c) => F[at(x + c[0], y + c[1], z + c[2])]); let m = 0; for (let i = 0; i < 8; i++) if (v[i] < 0) m |= 1 << i; if (m === 0 || m === 255) continue; let sx = 0, sy = 0, sz = 0, c = 0;
    for (const [a, b] of E) { if (v[a] < 0 === v[b] < 0) continue; const t = v[a] / (v[a] - v[b]); sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; c++; }
    idx[at(x, y, z)] = pos.length / 3; pos.push(min[0] + (x + sx / c) * cell, min[1] + (y + sy / c) * cell, min[2] + (z + sz / c) * cell);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? tri.push(a, b, c, a, c, d) : tri.push(a, c, b, a, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = F[at(x, y, z)] < 0; if (s !== F[at(x + 1, y, z)] < 0) quad(idx[at(x, y - 1, z - 1)], idx[at(x, y, z - 1)], idx[at(x, y, z)], idx[at(x, y - 1, z)], s);
    if (s !== F[at(x, y + 1, z)] < 0) quad(idx[at(x - 1, y, z - 1)], idx[at(x - 1, y, z)], idx[at(x, y, z)], idx[at(x, y, z - 1)], s); if (s !== F[at(x, y, z + 1)] < 0) quad(idx[at(x - 1, y - 1, z)], idx[at(x, y - 1, z)], idx[at(x, y, z)], idx[at(x - 1, y, z)], s);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), rg = new Float32Array(N), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), e = cell * .6;
  for (let i = 0; i < N; i++) {
    const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], g = [0, 1, 2].map((a) => { const u = p.slice(), v = p.slice(); u[a] += e; v[a] -= e; return field(u) - field(v); }), l = Math.hypot(...g) || 1; nor.set(g.map((c) => c / l), i * 3);
    let bi = 0, bd = 9; const w = {}; for (let j = 0; j < prims.length; j++) { const d = dist(p, j) + (prims[j].bias || 0); if (d < bd) { bd = d; bi = j; } const b = prims[j].bone; w[b] = Math.max(w[b] || 0, Math.exp(-Math.max(d, 0) * 42)); }
    col.set(prims[bi].col, i * 3); rg[i] = prims[bi].rough ?? .8; const mb = prims[bi].bone; for (const b in w) if (+b !== mb && parent[b] !== mb && parent[mb] !== +b) delete w[b]; const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0); top.forEach(([b, k], j) => { si[i * 4 + j] = +b; sw[i * 4 + j] = k / s; });
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('aR', new THREE.BufferAttribute(rg, 1)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); G.setIndex(tri); return G;
}
