// Quy hoạch và dựng thành phố Vân Đăng: 100 ô phố, tháp tầng, phố thị, tháp đồng, đèn lồng, cây phượng.
import * as THREE from 'three';
import { Rng, TAU, clamp, lerp } from '../core/util.js';
import { CITY_SIZE, SUN, U, std, GLSL_COMMON } from '../core/gfx.js';
import { FacadeBuf, KitBuf, RoofBuf, K, faces } from './builder.js';
import { facadeMaterial, roofMaterial, kitMaterial, groundMaterial } from './materials.js';
import { Collision } from './collision.js';

const PLASTER = [[.70, .45, .17], [.72, .50, .22], [.68, .58, .40], [.40, .50, .40], [.60, .33, .25], [.34, .42, .47], [.64, .61, .54], [.74, .53, .30]];
const BRICK = [[.40, .18, .10], [.34, .20, .14], [.42, .27, .17], [.30, .26, .24]];
const TILE = [[.46, .165, .075], [.40, .14, .07], [.36, .19, .11], [.10, .19, .165], [.075, .235, .19], [.44, .21, .10]];
const SHUT = [[.05, .17, .125], [.06, .26, .26], [.17, .09, .05], [.08, .17, .31], [.30, .08, .05]];
const LANT = [[1, .24, .06], [1, .42, .10], [1, .60, .20], [.16, .85, .55], [.95, .18, .28], [.35, .55, 1]];
const STREETS = [0, 95, 181, 267, 353];

export const BLOCKS = [];
for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
  const f = (k) => (k >= 5 ? 52 + (k - 5) * 86 : -52 - (4 - k) * 86);
  BLOCKS.push({ i, j, x: f(i), z: f(j) });
}

// ---------- Mẫu chi tiết nhân bản ----------
function detailGeos() {
  const G = {}, rng = new Rng(5), W = [1, 1, 1];
  const mk = (fn) => { const k = new KitBuf(); fn(k); const g = k.build(); g.computeBoundingSphere(); return g; };
  // gốc toạ độ: tâm cửa, sát mặt tường, hướng ra +z
  G.shutter = mk((k) => { for (const s of [-1, 1]) { const x = s * .95; k.box(x, .52, .09, .60, 2.2, .05, W, K.wood, s * -.16, false); k.box(x, .50, .10, .64, .07, .07, [.8, .8, .8], K.wood, s * -.16); k.box(x, 1.55, .10, .64, .07, .07, [.8, .8, .8], K.wood, s * -.16); k.box(x, 2.68, .10, .64, .07, .07, [.8, .8, .8], K.wood, s * -.16); } });
  G.balcony = mk((k) => {
    const st = [.56, .50, .41], ir = [.055, .06, .06]; k.box(0, .16, .5, 2.5, .16, 1.0, st); k.box(0, .10, .47, 2.36, .07, .9, [.45, .40, .33]);
    for (const s of [-1, 1]) { k.box(s * .85, -.30, .22, .16, .42, .40, st); k.box(s * .85, -.06, .5, .15, .18, .28, st); }
    for (const [x, z, w, d] of [[0, .96, 2.46, .05], [-1.21, .5, .05, .92], [1.21, .5, .05, .92]]) { k.box(x, 1.28, z, w, .06, d + .02, ir, K.metal); k.box(x, .42, z, w, .035, d, ir, K.metal); }
    for (let i = 0; i <= 12; i++) k.box(-1.2 + i * .2, .32, .96, .024, .98, .024, ir, K.metal); for (const s of [-1, 1]) for (let i = 1; i < 5; i++) k.box(s * 1.21, .32, i * .19, .024, .98, .024, ir, K.metal);
    for (let i = 0; i < 6; i++) k.lathe(-1.0 + i * .4, .86, .97, [[.0, -.11], [.11, 0], [.0, .11]], ir, K.metal, 6);
  });
  G.balconyLo = mk((k) => { const st = [.56, .50, .41], ir = [.055, .06, .06]; k.box(0, .10, .5, 2.5, .22, 1.0, st); for (const s of [-1, 1]) k.box(s * .85, -.30, .3, .16, .42, .5, st, 0, 0, true); for (const [x, z, w, d] of [[0, .96, 2.46, .05], [-1.21, .5, .05, .92], [1.21, .5, .05, .92]]) { k.box(x, 1.26, z, w, .08, d, ir, K.metal, 0, true); } for (let i = 0; i <= 6; i++) k.quad([-1.2 + i * .4 - .03, .32, .97], [-1.2 + i * .4 + .03, .32, .97], [-1.2 + i * .4 + .03, 1.28, .97], [-1.2 + i * .4 - .03, 1.28, .97], ir, K.metal); });
  G.shutterLo = mk((k) => { for (const s of [-1, 1]) { const x = s * .95; k.quad([x - .3, .52, .13 + s * .05], [x + .3, .52, .13 - s * .05], [x + .3, 2.72, .13 - s * .05], [x - .3, 2.72, .13 + s * .05], W, K.wood); } });
  G.flowerLo = mk((k) => { const P = [[.62, .07, .30], [.72, .13, .38], [.13, .22, .06]]; for (let i = 0; i < 4; i++) k.leafBlob(-.8 + i * .5, .5, 1.1, .5, 3, rng, P, 1); });
  G.flower = mk((k) => {
    k.box(0, .34, 1.02, 2.1, .22, .24, [.30, .13, .07]);
    const P = [[.62, .07, .30], [.72, .13, .38], [.55, .05, .22], [.13, .22, .06], [.09, .17, .05]];
    for (let i = 0; i < 5; i++) k.leafBlob(-.9 + i * .45, .55 - rng.range(0, .5), 1.1, .42, 11, rng, P, 1);
  });
  G.awning = mk((k) => { const n = 6; for (let i = 0; i < n; i++) { const c = i % 2 ? [.70, .62, .48] : W, x0 = -1.7 + (i * 3.4) / n, x1 = x0 + 3.4 / n; k.quad([x0, 2.75, 1.7], [x1, 2.75, 1.7], [x1, 3.55, .05], [x0, 3.55, .05], c, K.stone); k.quad([x0, 2.48, 1.72], [x1, 2.48, 1.72], [x1, 2.75, 1.7], [x0, 2.75, 1.7], c, K.stone); } for (const s of [-1, 1]) k.tube([s * 1.66, 2.75, 1.66], [s * 1.66, 2.5, .04], .025, [.1, .1, .1]); });
  G.lamp = mk((k) => {
    const ir = [.05, .062, .06]; k.lathe(0, 0, 0, [[.30, 0], [.30, .18], [.20, .30], [.17, .85], [.10, 1.0], [.075, 1.2], [.06, 3.9], [.10, 4.0], [.05, 4.1], [.05, 4.7]], ir, K.metal, 10);
    for (const s of [-1, 1]) { k.tube([0, 4.3, 0], [s * .45, 4.62, 0], .032, ir); k.tube([s * .45, 4.62, 0], [s * .72, 4.42, 0], .032, ir); k.lathe(s * .72, 4.02, 0, [[.02, -.06], [.13, 0], [.19, .16], [.15, .32], [.03, .38]], [1, .60, .24], K.glow, 10); k.lathe(s * .72, 4.36, 0, [[.23, 0], [.10, .10], [.02, .2]], ir, K.metal, 10); }
  });
  G.tank = mk((k) => { for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.tube([x * 1.15, 0, z * 1.15], [x * .95, 2.1, z * .95], .09, [.12, .08, .05], K.metal, 5); k.tube([-1.1, .3, 1.1], [1, 1.9, 1], .04, [.1, .08, .06]); k.tube([1.1, .3, -1.1], [-1, 1.9, -1], .04, [.1, .08, .06]); k.lathe(0, 2.05, 0, [[1.55, 0], [1.6, .1], [1.6, 2.6], [1.55, 2.7]], [.26, .155, .085], K.wood, 18); k.lathe(0, 4.72, 0, [[1.78, 0], [.9, .7], [.08, 1.15], [.0, 1.5]], W, K.copper, 18); for (const h of [2.4, 3.2, 4.1]) k.lathe(0, h, 0, [[1.63, 0], [1.65, .04], [1.63, .08]], [.10, .09, .08], K.metal, 18); });
  G.vent = mk((k) => { k.box(0, 0, 0, 1.1, .9, 1.1, [.42, .37, .30]); k.lathe(0, .9, 0, [[.34, 0], [.34, 1.4], [.5, 1.5], [.5, 1.7], [.1, 2.1], [0, 2.12]], W, K.copper, 12); k.tube([.5, .4, .3], [2.6, .4, .3], .11, [.45, .22, .10], K.brass, 8); k.tube([2.6, .4, .3], [2.6, 0, .3], .11, [.45, .22, .10], K.brass, 8); });
  G.planter = mk((k) => { k.box(0, 0, 0, 2.2, .55, .8, [.36, .17, .10]); for (let i = 0; i < 4; i++) k.leafBlob(-.8 + i * .53, .85, 0, .52, 12, rng, [[.10, .19, .05], [.15, .24, .07], [.07, .14, .045], [.62, .10, .25]], .9); });
  G.laundry = mk((k) => { for (const s of [-1, 1]) k.tube([s * 2.6, 0, 0], [s * 2.6, 2.3, 0], .045, [.13, .09, .06], K.wood); k.tube([-2.6, 2.2, 0], [2.6, 2.2, 0], .012, [.1, .1, .1]); const C = [[.62, .55, .44], [.50, .12, .09], [.15, .30, .38], [.66, .42, .14], [.60, .58, .52]]; for (let i = 0; i < 5; i++) { const x = -2.2 + i * .92, h = rng.range(.8, 1.35), b = k.p.length / 3; k.quad([x, 2.19 - h, 0], [x + .74, 2.19 - h, 0], [x + .74, 2.19, 0], [x, 2.19, 0], C[i], K.cloth, .74, h); for (let q = 0; q < 4; q++) k.u[(b + q) * 2] = q < 2 ? 1.5 : 0; } });
  G.banner = mk((k) => { k.tube([0, 0, 0], [0, 7, 0], .07, [.16, .10, .06], K.wood, 6); k.lathe(0, 7, 0, [[.05, 0], [.16, .15], [.04, .38], [0, .5]], [.9, .62, .22], K.brass, 8); const n = 9; for (let i = 0; i < n; i++) { const x0 = i * .42, x1 = x0 + .42, t = (q) => .95 * (1 - q / 5); const b = k.p.length / 3; k.quad([x0 + .07, 5.9 - t(x0), 0], [x1 + .07, 5.9 - t(x1), 0], [x1 + .07, 5.9 + t(x1), 0], [x0 + .07, 5.9 + t(x0), 0], W, K.cloth); k.u[b * 2] = x0; k.u[b * 2 + 2] = x1; k.u[b * 2 + 4] = x1; k.u[b * 2 + 6] = x0; } });
  G.bench = mk((k) => { k.box(0, .42, 0, 1.9, .07, .5, [.30, .17, .09], K.wood); k.box(0, .55, -.26, 1.9, .42, .06, [.30, .17, .09], K.wood); for (const s of [-1, 1]) k.box(s * .8, 0, -.05, .07, .5, .5, [.05, .06, .06], K.metal); });
  for (const [name, cols, hh] of [['treeRed', [[.84, .13, .035], [.95, .22, .045], [.72, .085, .035], [.22, .27, .06]], 1], ['treeGreen', [[.12, .23, .06], [.18, .29, .07], [.24, .31, .08], [.09, .17, .05]], 1.1]])
    G[name] = mk((k) => {
      const bark = [.20, .135, .09], tips = []; k.tube([0, 0, 0], [.15, 2.6, .1], .30, bark, K.wood, 8); k.tube([.15, 2.5, .1], [.05, 4.0, 0], .22, bark, K.wood, 7);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rng.range(-.3, .3), r = rng.range(1.7, 2.8), p = [Math.cos(a) * r, rng.range(4.6, 6.2) * hh, Math.sin(a) * r]; k.tube([.08, 3.3 + i * .12, 0], p, .10, bark, K.wood, 5); tips.push(p); }
      tips.push([0, 6.7 * hh, 0]); for (const p of tips) k.leafBlob(p[0], p[1] + .35, p[2], 1.75, 34, rng, cols, .62);
    });
  return G;
}

const LANTERN_PROF = [[.05, -.52], [.16, -.50], [.30, -.36], [.40, -.16], [.43, .02], [.40, .20], [.30, .38], [.16, .50], [.05, .52]];
function lanternGeo(lo) {
  const k = new KitBuf(); if (lo) { k.lathe(0, 0, 0, [[.05, -.60], [.30, -.36], [.43, .02], [.30, .38], [.08, .62]], [1, 1, 1], 0, 7); return k.build(); } k.lathe(0, 0, 0, LANTERN_PROF.filter((_, i) => i !== 1 && i !== 7), [1, 1, 1], 0, 12);
  const cap = [.10, .055, .03]; k.lathe(0, .50, 0, [[.18, 0], [.17, .09], [.02, .3]], cap, 1, 7); k.lathe(0, -.62, 0, [[.05, 0], [.18, .08]], cap, 1, 7);
  k.lathe(0, -1.12, 0, [[.04, 0], [.03, .5]], [.75, .20, .06], 1, 4);
  return k.build();
}

function signAtlas() {
  const W = ['PHỞ', 'TRÀ SEN', 'LÒ RÈN', 'ĐÈN LỒNG', 'CÀ PHÊ', 'THUỐC NAM', 'BÁNH MÌ', 'TƠ LỤA', 'GỐM SỨ', 'NHÀ SÁCH', 'RƯỢU NẾP', 'CHÈ SEN', 'MẮM NGON', 'ĐỒNG HỒ', 'MAY ĐO', 'NHÃ NHẠC'];
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 2048; const c = cv.getContext('2d');
  const bg = [['#7e1a10', '#ffd27a'], ['#0d3b38', '#ffe0a0'], ['#1b1411', '#ff9a4a'], ['#8a5a14', '#fff2cf'], ['#123049', '#9fe8ff']];
  W.forEach((w, i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 512, [b, f] = bg[(i * 3) % 5]; c.fillStyle = b; c.fillRect(x, y, 256, 512); c.strokeStyle = f; c.lineWidth = 7; c.strokeRect(x + 18, y + 18, 220, 476); c.lineWidth = 2; c.strokeRect(x + 30, y + 30, 196, 452);
    const chars = [...w.replace(' ', '·')], n = chars.length, s = Math.min(150, 430 / n); c.fillStyle = f; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${s}px "Big Shoulders Variable","Be Vietnam Pro",sans-serif`; c.shadowColor = f; c.shadowBlur = 16;
    chars.forEach((ch, k) => c.fillText(ch, x + 128, y + 256 + (k - (n - 1) / 2) * s * 1.0 + s * .06)); c.shadowBlur = 0;
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class City {
  constructor(scene, quality) {
    this.scene = scene; this.col = new Collision(); this.rng = new Rng(20261);
    this.chunks = new Map(); this.det = new Map(); this.lights = []; this.glows = []; this.fallback = []; this.details = []; this.roofSpots = [];
    this.heights = new Float32Array(256 * 256);
    this.signs = { p: [], n: [], u: [], i: [] };
    this.beaconPos = new THREE.Vector3(0, 0, 0);
    this.layout(); this.beacon(); this.streets(); this.strings();
    this.finish();
  }
  chunk(x, z) { const k = Math.floor((x + 480) / 172) + ',' + Math.floor((z + 480) / 172); let c = this.chunks.get(k); if (!c) this.chunks.set(k, (c = { fac: new FacadeBuf(), kit: new KitBuf(), roof: new RoofBuf() })); return c; }
  detail(type, x, y, z, yaw = 0, s = 1, col = null, sy = s) {
    const k = Math.floor((x + 480) / 86) + ',' + Math.floor((z + 480) / 86); let d = this.det.get(k); if (!d) this.det.set(k, (d = { x: 0, z: 0, t: {} }));
    (d.t[type] ||= []).push(x, y, z, yaw, s, sy, ...(col || [1, 1, 1]));
  }
  hmark(x, z, w, d, h) { const f = 256 / CITY_SIZE, i0 = Math.floor((x - w / 2 + CITY_SIZE / 2) * f), i1 = Math.ceil((x + w / 2 + CITY_SIZE / 2) * f), j0 = Math.floor((z - d / 2 + CITY_SIZE / 2) * f), j1 = Math.ceil((z + d / 2 + CITY_SIZE / 2) * f); for (let j = Math.max(0, j0); j < Math.min(256, j1); j++) for (let i = Math.max(0, i0); i < Math.min(256, i1); i++) this.heights[j * 256 + i] = Math.max(this.heights[j * 256 + i], h); }

  layout() {
    const rng = this.rng;
    for (const B of BLOCKS) {
      const inner = Math.abs(B.x) < 60 && Math.abs(B.z) < 60;
      if (inner) {
        const sx = Math.sign(B.x), sz = Math.sign(B.z);
        this.tower(sx * 66, sz * 66, 26, 26, rng.range(58, 74), rng); this.house(sx * 69.5, sz * 34, 18, 20, rng.range(22, 30), rng); this.house(sx * 34, sz * 69.5, 20, 18, rng.range(22, 30), rng);
        continue;
      }
      const lots = []; const split = (x, z, w, d, dep) => {
        if ((w < 27 && d < 27) || dep > 4) { lots.push([x, z, w, d]); return; }
        const g = rng.chance(.45) ? rng.range(2.6, 5) : 0, r = rng.range(.40, .60);
        if (w > d) { const a = (w - g) * r, b = w - g - a; split(x - w / 2 + a / 2, z, a, d, dep + 1); split(x + w / 2 - b / 2, z, b, d, dep + 1); } else { const a = (d - g) * r, b = d - g - a; split(x, z - d / 2 + a / 2, w, a, dep + 1); split(x, z + d / 2 - b / 2, w, b, dep + 1); }
      };
      const r = Math.hypot(B.x, B.z) / 470, garden = !inner && rng.chance(.09);
      if (garden) { this.garden(B.x, B.z, rng); continue; }
      split(B.x, B.z, 53, 53, 0);
      const ti = rng.chance(.70 - r * .25) ? lots.map((l, i) => [l[2] * l[3], i]).sort((a, b) => b[0] - a[0])[0][1] : -1;
      lots.forEach(([x, z, w, d], i) => {
        const h0 = lerp(46, 21, clamp(r)) * rng.range(.62, 1.32);
        if (i === ti) { const h = lerp(98, 56, clamp(r)) * rng.range(.78, 1.18); if (rng.chance(.5)) this.tower(x, z, w - 1, d - 1, h, rng); else this.deco(x, z, w - 1, d - 1, h, rng); } else if (rng.chance(.20)) this.mill(x, z, w, d, h0 * .9, rng); else this.house(x, z, w, d, h0, rng);
      });
    }
  }

  tier(ch, x, z, w, d, y0, h, style, seed, cw, fh, col, roof = null, top = true) { ch.fac.box(x, z, 0, y0, w, h, d, style + (y0 < .1 ? 10 : 0), seed, cw, fh, col, top); this.hmark(x, z, w, d, y0 + h); return this.col.add(x, z, 0, w / 2, d / 2, y0, y0 + h, roof); }

  dress(x, z, w, d, y0, h, cw, fh, rng, dens = 1) { // gắn cửa chớp, ban công, giàn hoa đúng vị trí từng ô cửa trong shader
    const nf = Math.max(1, Math.floor(h / fh + .5)), f2 = h / nf, sc = SHUT[rng.int(0, 4)];
    for (const F of faces(0, w, d)) {
      const W = F.ht * 2, n = Math.max(1, Math.floor(W / cw + .5)), c2 = W / n, yaw = Math.atan2(-F.nx, F.nz);
      for (let i = 0; i < n; i++) {
        const u = (i + .5) * c2 - F.ht, px = x + F.nx * F.hn + F.tx * u, pz = z + F.nz * F.hn + F.tz * u, balc = rng.chance(.24 * dens);
        for (let j = y0 < .1 ? 1 : 0; j < nf; j++) {
          const y = y0 + j * f2; if (c2 > 2.35 && rng.chance(.62)) this.detail('shutter', px, y, pz, yaw, 1, sc);
          if (balc && c2 > 2.3) { this.detail('balcony', px, y, pz, yaw, Math.min(1, c2 / 2.6)); if (rng.chance(.42)) this.detail('flower', px, y, pz, yaw, Math.min(1, c2 / 2.6)); }
        }
        if (y0 < .1 && rng.chance(.40)) this.detail('awning', px, 0, pz, yaw, Math.min(1.12, c2 / 3.5), rng.pick([[.55, .10, .07], [.08, .28, .24], [.60, .34, .09], [.13, .22, .36]]), 1);
      }
      if (y0 < .1) { for (let u = -F.ht + 3; u < F.ht; u += 6) this.lights.push([x + F.nx * (F.hn + 2) + F.tx * u, z + F.nz * (F.hn + 2) + F.tz * u, 8, 1, .52, .21, .26]); if (rng.chance(.5) && h > 12) this.sign(x + F.nx * F.hn + F.tx * (F.ht - .9), rng.range(5.4, 8), z + F.nz * F.hn + F.tz * (F.ht - .9), F, rng); }
    }
  }
  sign(x, y, z, F, rng) { // biển hiệu dọc vuông góc với tường
    const s = this.signs, i = rng.int(0, 15), u0 = (i % 4) / 4, v1 = 1 - Math.floor(i / 4) / 4, w = 1.5, h = 3.0, o = .35, ax = [x + F.nx * o, z + F.nz * o], bx = [x + F.nx * (o + w), z + F.nz * (o + w)];
    for (const sg of [1, -1]) { const A = sg > 0 ? ax : bx, B = sg > 0 ? bx : ax, nx = -(B[1] - A[1]) / w, nz = (B[0] - A[0]) / w, b = s.p.length / 3, e = .065; [[A, 0, 0], [B, 1, 0], [B, 1, 1], [A, 0, 1]].forEach(([p, q, v]) => { s.p.push(p[0] + nx * e, y + v * h, p[1] + nz * e); s.n.push(nx, 0, nz); s.u.push(u0 + q / 4, v1 - .25 + v / 4); }); s.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const k = this.chunk(x, z).kit, cx = (ax[0] + bx[0]) / 2, cz = (ax[1] + bx[1]) / 2, yaw = Math.atan2(F.nz, F.nx); k.box(cx, y - .08, cz, w + .16, .08, .16, [.09, .06, .04], K.wood, yaw); k.box(cx, y + h, cz, w + .16, .10, .16, [.09, .06, .04], K.wood, yaw); k.tube([x, y + h - .3, z], [ax[0], y + h - .3, ax[1]], .04, [.06, .06, .06]); k.tube([x, y + .3, z], [ax[0], y + .3, ax[1]], .04, [.06, .06, .06]); this.lights.push([cx + F.nx, cz + F.nz, 6, 1, .40, .18, .22]);
  }
  cornice(k, x, z, w, d, y, c, s = 1) { k.ring(x, z, 0, w, d, y, [[0, -.95 * s], [.12 * s, -.90 * s], [.12 * s, -.62 * s], [.34 * s, -.46 * s], [.40 * s, -.22 * s], [.66 * s, -.12 * s], [.70 * s, .10 * s], [.70 * s, .24 * s], [0, .30 * s]], c); }
  parapet(k, x, z, w, d, y, c) { k.ring(x, z, 0, w - .1, d - .1, y, [[.05, 0], [.05, .95], [.14, 1.0], [.14, 1.16], [-.30, 1.16], [-.30, 0]], c); }
  plinth(k, x, z, w, d, c) { k.ring(x, z, 0, w, d, 0, [[.22, 0], [.22, .55], [.10, .66], [0, .70]], c); }

  roofStuff(x, z, w, d, y, rng, tank = .5) {
    if (rng.chance(tank) && w > 11 && d > 11) this.detail('tank', x + rng.range(-w / 4, w / 4), y, z + rng.range(-d / 4, d / 4), rng.range(0, 6), rng.range(.8, 1.1));
    const n = rng.int(2, 5), ps = ['vent', 'planter', 'planter', 'laundry', 'vent', 'bench'];
    for (let i = 0; i < n; i++) this.detail(rng.pick(ps), x + rng.range(-w / 2 + 2.6, w / 2 - 2.6), y, z + rng.range(-d / 2 + 2.6, d / 2 - 2.6), rng.int(0, 3) * 1.5708, 1);
    if (rng.chance(.45)) this.detail('banner', x + (w / 2 - .7) * (rng.chance(.5) ? 1 : -1), y + .9, z + (d / 2 - .7) * (rng.chance(.5) ? 1 : -1), rng.range(-.5, .5) + 2.4, 1, rng.pick([[.60, .09, .05], [.72, .38, .07], [.05, .32, .30], [.50, .07, .20]]));
    this.roofSpots.push([x, y, z]);
  }

  house(x, z, w, d, h, rng) {
    const ch = this.chunk(x, z), col = rng.pick(PLASTER).map((q) => q * rng.range(.86, 1.06)), seed = rng.range(0, 40), tc = [.60, .53, .42], tile = rng.pick(TILE), rt = tile.map((q) => q * .62);
    h = Math.max(11, Math.round(h / 3.5) * 3.5); const cw = rng.range(2.7, 3.4);
    this.plinth(ch.kit, x, z, w, d, [.42, .38, .32]);
    if (rng.chance(.62)) { // mái ngói
      const s = Math.min(w, d), rh = s * rng.range(.30, .40), R = ch.roof.roof(ch.kit, x, z, 0, h + .1, w, d, 1.25, rh, null, 1.0, tile, rt);
      this.tier(ch, x, z, w, d, 0, h, 0, seed, cw, 3.5, col, R, false); this.cornice(ch.kit, x, z, w, d, h - .1, tc, .8);
      if (rng.chance(.5)) { const cx = x + w * .22, cz = z + d * .2; ch.kit.box(cx, h, cz, 1.1, rh + 1.6, 1.1, [.36, .17, .10]); ch.kit.box(cx, h + rh + 1.6, cz, 1.4, .25, 1.4, tc); }
    } else {
      this.tier(ch, x, z, w, d, 0, h, 0, seed, cw, 3.5, col); this.cornice(ch.kit, x, z, w, d, h, tc); this.parapet(ch.kit, x, z, w, d, h + .25, tc);
      if (rng.chance(.55) && w > 13 && d > 13) { // lầu nghỉ mát trên sân thượng
        const pw = w * .46, pd = d * .46, px = x + rng.range(-w, w) * .14, pz = z + rng.range(-d, d) * .14, R = ch.roof.roof(ch.kit, px, pz, 0, h + 3.9, pw, pd, 1.3, Math.min(pw, pd) * .42, null, 1.1, tile, rt);
        this.tier(ch, px, pz, pw, pd, h, 3.9, 3, seed + 3, 1.7, 3.9, [.3, .1, .05], R, false); this.lights.push([px, pz, 9, 1, .5, .2, .15]);
      } else this.roofStuff(x, z, w, d, h + .02, rng);
    }
    this.dress(x, z, w, d, 0, h, cw, 3.5, rng);
  }

  mill(x, z, w, d, h, rng) {
    const ch = this.chunk(x, z), col = rng.pick(BRICK), seed = rng.range(0, 40), tc = [.44, .37, .29]; h = Math.max(12, Math.round(h / 4) * 4);
    this.plinth(ch.kit, x, z, w, d, tc); this.tier(ch, x, z, w, d, 0, h, 1, seed, 3.4, 4, col); this.cornice(ch.kit, x, z, w, d, h, tc, .8); this.parapet(ch.kit, x, z, w, d, h + .2, [.36, .19, .12]);
    this.roofStuff(x, z, w, d, h + .02, rng, .85);
    if (rng.chance(.6)) { const cx = x - w * .28, cz = z + d * .26, hh = rng.range(12, 20); ch.kit.lathe(cx, h, cz, [[1.5, 0], [1.4, .8], [1.05, 1.2], [.85, hh], [1.1, hh + .2], [1.1, hh + .8], [.7, hh + .8]], [.36, .16, .095], 0, 14); this.col.add(cx, cz, 0, 1, 1, h, h + hh); (this.smokes ||= []).push([cx, h + hh + .8, cz]); }
    for (const F of faces(0, w, d)) for (let u = -F.ht + 3; u < F.ht; u += 7) this.lights.push([x + F.nx * (F.hn + 2) + F.tx * u, z + F.nz * (F.hn + 2) + F.tz * u, 7, 1, .5, .2, .20]);
  }

  tower(x, z, w, d, h, rng) { // tháp tầng mái cong
    const ch = this.chunk(x, z), seed = rng.range(0, 40), col = rng.pick(PLASTER), tile = rng.pick(TILE), rt = tile.map((q) => q * .6), n = h > 80 ? 5 : h > 58 ? 4 : 3, tc = [.58, .50, .39];
    let y = 0, tw = w, td = d; this.plinth(ch.kit, x, z, w, d, [.42, .38, .32]);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, th = last ? 5.2 : Math.max(8, Math.round((h * (i === 0 ? .36 : .64 / (n - 1.35))) / 3.6) * 3.6), nw = tw * .80, nd = td * .80, st = last ? 3 : i === 0 || i % 2 === 0 ? 0 : 3, cw = st === 3 ? 1.9 : 3.0, fh = st === 3 ? (last ? 5.2 : 3.6) : 3.6;
      const R = last ? ch.roof.roof(ch.kit, x, z, 0, y + th, tw, td, 2.0, Math.min(tw, td) * .62, [.25, .25], 1.7, tile, rt) : ch.roof.roof(ch.kit, x, z, 0, y + th, tw, td, 1.9, 2.5, [nw / 2, nd / 2], 1.35, tile, rt);
      this.tier(ch, x, z, tw, td, y, th, st, seed + i * 5, cw, fh, col, R, false); this.cornice(ch.kit, x, z, tw, td, y + th, st === 3 ? [.22, .06, .035] : tc, .75);
      if (st === 0) this.dress(x, z, tw, td, y, th, cw, fh, rng, .7);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.glows.push([x + sx * (tw / 2 + 1.75), y + th + .05, z + sz * (td / 2 + 1.75), LANT[(i + 1) % 3], .95, true]); // đèn treo góc mái
      this.lights.push([x, z, tw * .8, 1, .5, .2, .10]);
      y += th; if (!last) { y += 2.3; this.tier(ch, x, z, nw, nd, y - 2.4, 2.4, 3, seed, 2, 2.4, col, null, false); tw = nw; td = nd; } else { y += Math.min(tw, td) * .62; ch.kit.lathe(x, y - .3, z, [[.5, 0], [.55, .3], [.22, .6], [.42, 1.1], [.18, 1.5], [.28, 2.0], [.10, 2.4], [.06, 5.5], [0, 6.2]], [.95, .66, .24], K.brass, 12); ch.kit.lathe(x, y + 1.95, z, [[.1, -.3], [.34, 0], [.1, .3]], [1, .55, .2], K.glow, 10); this.glows.push([x, y + 1.95, z, [1, .55, .2], 3, false]); }
    }
  }

  deco(x, z, w, d, h, rng) { // tháp đồng tân nghệ thuật
    const ch = this.chunk(x, z), seed = rng.range(0, 40), col = rng.pick([[.62, .55, .44], [.52, .44, .34], [.66, .50, .30], [.42, .40, .38]]), tc = col.map((q) => q * .92); let y = 0, tw = w, td = d; const T = [.52, .28, .20]; this.plinth(ch.kit, x, z, w, d, tc);
    T.forEach((f, i) => {
      const th = Math.round((h * f) / 4) * 4; this.tier(ch, x, z, tw, td, y, th, 2, seed + i * 3, 2.9, 4, col); this.cornice(ch.kit, x, z, tw, td, y + th, tc, i ? .8 : 1.15);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const fx = x + sx * (tw / 2 - .4), fz = z + sz * (td / 2 - .4); ch.kit.box(fx, y, fz, 1.5, th + 2.4, 1.5, tc); ch.kit.box(fx, y + th + 2.4, fz, 1.1, .8, 1.1, tc); ch.kit.lathe(fx, y + th + 3.2, fz, [[.5, 0], [.36, .4], [.06, 1.5], [0, 1.6]], [1, 1, 1], K.copper, 8); }
      if (i < 2) this.roofStuff2(x, z, tw, td, y + th, tw * .74, rng);
      y += th; tw *= .74; td *= .74;
    });
    tw /= .74; td /= .74; const r = Math.min(tw, td) * .46; ch.kit.lathe(x, y, z, [[r * 1.05, 0], [r * 1.05, .8], [r, 1], [r, 3.2], [r * 1.08, 3.4], [r * 1.08, 3.8]], tc, 0, 24);
    ch.kit.lathe(x, y + 3.8, z, [[r, 0], [r * .985, r * .3], [r * .88, r * .62], [r * .66, r * .92], [r * .36, r * 1.12], [r * .16, r * 1.2], [r * .16, r * 1.5], [r * .2, r * 1.55], [.12, r * 1.95], [.07, r * 2.7], [0, r * 2.8]], [1, 1, 1], K.copper, 24);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; ch.kit.box(x + Math.cos(a) * r * .99, y + 1.2, z + Math.sin(a) * r * .99, .9, 1.8, .9, [1, .55, .22], K.glow, -a); }
    this.col.add(x, z, .785, r * .78, r * .78, y, y + 3.8 + r); this.glows.push([x, y + 3.8 + r * 1.52, z, [1, .5, .2], 2.4, false]);
  }
  roofStuff2(x, z, w, d, y, inner, rng) { const e = (w + inner) / 4 + .1; if (w - inner > 3.4) for (let i = 0; i < 3; i++) { const s = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), o = rng.range(-.3, .3) * w; this.detail(rng.pick(['planter', 'bench', 'planter']), x + s[0] * e + s[1] * o, y + .02, z + s[1] * e * (d / w) + s[0] * o, s[0] ? 1.57 : 0, .8); } }

  garden(x, z, rng) {
    this.tower(x, z, 17, 17, rng.range(62, 84), rng);
    for (let i = 0; i < 26; i++) { const a = rng.range(0, TAU), r = rng.range(15, 26), px = clamp(Math.cos(a) * r * 1.2, -26, 26), pz = clamp(Math.sin(a) * r * 1.2, -26, 26); this.detail(rng.chance(.45) ? 'treeRed' : 'treeGreen', x + px, 0, z + pz, rng.range(0, 6), rng.range(.8, 1.35)); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + .39; this.lamp(x + Math.cos(a) * 20, z + Math.sin(a) * 20, a); }
    for (let i = 0; i < 10; i++) this.detail('planter', x + rng.range(-24, 24), 0, z + (rng.chance(.5) ? 1 : -1) * rng.range(12, 25), 0, 1.2);
  }
  lamp(x, z, yaw) { this.detail('lamp', x, 0, z, yaw); this.lights.push([x, z, 13, 1, .60, .27, .85]); const c = Math.cos(yaw), s = Math.sin(yaw); for (const q of [-1, 1]) this.glows.push([x + c * q * .72, 4.18, z + s * q * .72, [1, .58, .24], .8, false]); }

  streets() {
    const rng = this.rng;
    for (const B of BLOCKS) for (const F of faces(0, 57.6, 57.6)) for (const u of [-19, 0, 19]) { const px = B.x + F.nx * F.hn + F.tx * u, pz = B.z + F.nz * F.hn + F.tz * u; if (Math.hypot(px, pz) < 60) continue; this.lamp(px, pz, F.axis === 2 ? 0 : 1.5708); if (rng.chance(.30)) this.detail('bench', px + F.tx * 3.5, 0, pz + F.tz * 3.5, Math.atan2(-F.nx, F.nz)); }
    for (let t = 72; t < 430; t += 13) for (const s of [-1, 1]) for (const q of [-1, 1]) { if (STREETS.some((k) => k && Math.abs(t - k) < 14)) continue; this.detail('treeRed', q * 13.5, 0, s * t, rng.range(0, 6), rng.range(.85, 1.15)); this.detail('treeRed', s * t, 0, q * 13.5, rng.range(0, 6), rng.range(.85, 1.15)); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + .2; if (Math.min(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) < .2) continue; this.detail('treeGreen', Math.cos(a) * 52, 0, Math.sin(a) * 52, i, 1.1); this.lamp(Math.cos(a + .19) * 47, Math.sin(a + .19) * 47, a); }
    // cầu mái che bắc ngang phố
    const out = {}; let made = 0;
    for (let n = 0; n < 220 && made < 30; n++) {
      const st = rng.pick(STREETS.slice(1)) * (rng.chance(.5) ? 1 : -1), t = rng.range(-400, 400), y = rng.range(13, 26), ax = rng.chance(.5); if (STREETS.some((k) => Math.abs(Math.abs(t) - k) < 19)) continue;
      const ox = ax ? st : t, oz = ax ? t : st, a = this.col.ray(ox, y, oz, ax ? 1 : 0, 0, ax ? 0 : 1, 21, out), l = a && a.t, top = a && a.box.y1, ed = a && (ax ? a.box.hd - Math.abs(oz - a.box.z) : a.box.hw - Math.abs(ox - a.box.x)); const b = a && this.col.ray(ox, y, oz, ax ? -1 : 0, 0, ax ? 0 : -1, 21, out); if (!b || top < y + 6 || b.box.y1 < y + 6) continue; const ed2 = ax ? b.box.hd - Math.abs(oz - b.box.z) : b.box.hw - Math.abs(ox - b.box.x); if (ed < 3 || ed2 < 3) continue;
      const len = l + b.t + .6, off = (l - b.t) / 2, cx = ox + (ax ? off : 0), cz = oz + (ax ? 0 : off), w = ax ? len : 4.2, d = ax ? 4.2 : len, ch = this.chunk(cx, cz), tl = rng.pick(TILE), R = ch.roof.roof(ch.kit, cx, cz, 0, y + 3.6, w, d, .8, 1.7, ax ? [w / 2 - .4, .12] : [.12, d / 2 - .4], .5, tl, tl.map((q) => q * .6));
      ch.fac.box(cx, cz, 0, y, w, 3.6, d, 3, n, 1.7, 3.6, [.3, .1, .05], false); ch.kit.box(cx, y - .5, cz, w, .5, d + (ax ? .3 : 0), [.20, .075, .04], K.wood); for (const s of [-1, 1]) ch.kit.box(cx + (ax ? 0 : s * 2.1), y - .9, cz + (ax ? s * 2.1 : 0), ax ? w : .3, .8, ax ? .3 : d, [.17, .06, .035], K.wood);
      this.col.add(cx, cz, 0, w / 2, d / 2, y - .9, y + 3.6, R); this.lights.push([cx, cz, 13, 1, .5, .2, .35]); made++;
    }
  }

  strings() { // dây đèn lồng vắt ngang phố
    const rng = this.rng, out = {}, k = (this.wires = new KitBuf()); let n = 0; const pts = [];
    for (let t = 0; t < 900 && n < 170; t++) {
      const st = rng.pick([0, 95, 95, 181, 181, 267, 353]) * (rng.chance(.5) ? 1 : -1), s = rng.range(-425, 425), ax = rng.chance(.5), y = rng.range(8.5, 15); if (Math.abs(st) < 1 && Math.abs(s) < 66) continue; if (STREETS.some((q) => Math.abs(Math.abs(s) - q) < 16)) continue;
      const sk = rng.range(-.22, .22), L = Math.hypot(1, sk), ox = ax ? st : s, oz = ax ? s : st, dx = (ax ? 1 : sk) / L, dz = (ax ? sk : 1) / L; const a = this.col.ray(ox, y, oz, dx, 0, dz, 34, out); if (!a || a.box.top < y + 1) continue; const A = [a.x, y, a.z]; const b = this.col.ray(ox, y, oz, -dx, 0, -dz, 34, out); if (!b || b.box.top < y + 1) continue; const Bp = [b.x, y + rng.range(-1, 1), b.z];
      if (pts.some((p) => Math.abs(p[0] - ox) + Math.abs(p[1] - oz) < 7)) continue; pts.push([ox, oz]);
      const len = Math.hypot(A[0] - Bp[0], A[2] - Bp[2]), sag = len * .085, m = Math.floor(len / 2.5); let prev = null; const c0 = rng.int(0, 5), mono = rng.chance(.55);
      for (let i = 0; i <= 14; i++) { const f = i / 14, p = [lerp(A[0], Bp[0], f), lerp(A[1], Bp[1], f) - sag * 4 * f * (1 - f), lerp(A[2], Bp[2], f)]; if (prev) k.tube(prev, p, .022, [.03, .025, .02], K.wood, 3); prev = p; }
      for (let i = 1; i < m; i++) { const f = i / m, c = LANT[mono ? c0 % 3 : (c0 + i) % 6], x = lerp(A[0], Bp[0], f), z = lerp(A[2], Bp[2], f), yy = lerp(A[1], Bp[1], f) - sag * 4 * f * (1 - f); this.glows.push([x, yy - .75, z, c, rng.range(.85, 1.15), true]); this.lights.push([x, z, 9, c[0], c[1], c[2], .20]); }
      n++;
    }
  }

  beacon() { // Hải Đăng Vân: trái tim thành phố, thứ người chơi phải bảo vệ
    const ch = this.chunk(1, 1), k = ch.kit, st = [.60, .53, .42], dk = [.36, .32, .27];
    k.lathe(0, 0, 0, [[27, 0], [27, .5], [25.6, .5], [25.6, 1], [24.2, 1], [24.2, 1.5], [0, 1.5]], [.46, .41, .34], 0, 64);
    this.col.add(0, 0, 0, 18, 18, 0, 1.5); this.col.add(0, 0, .785, 18, 18, 0, 1.5);
    ch.fac.box(0, 0, 0, 1.5, 22, 18, 22, 0, 3.3, 3.1, 3.6, [.70, .47, .20]); this.col.add(0, 0, 0, 11, 11, 1.5, 19.5); this.hmark(0, 0, 22, 22, 40); this.cornice(k, 0, 0, 22, 22, 19.5, st, 1.2); this.parapet(k, 0, 0, 22, 22, 19.9, st); this.dress(0, 0, 22, 22, 1.5, 18, 3.1, 3.6, new Rng(9), 1);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16, c = Math.cos(a), s = Math.sin(a); k.box(c * 7.2, 19.5, s * 7.2, 2.2, 13, 1.6, dk, 0, -a); k.tube([c * 7.4, 32, s * 7.4], [c * 5.0, 41, s * 5.0], .55, dk, 0, 6); }
    k.lathe(0, 19.5, 0, [[7.6, 0], [7.4, 1], [6.6, 2], [6.0, 12], [5.6, 24], [5.0, 40], [4.6, 54], [4.5, 62], [5.2, 63.5], [6.8, 65], [7.4, 65.4], [7.4, 66.4], [6.9, 66.5], [0, 66.5]], [.68, .60, .47], 0, 40);
    for (const y of [28, 38, 48, 58, 68, 78]) { const r = lerp(6.7, 4.75, (y - 22) / 60); k.lathe(0, y, 0, [[r, -.7], [r + .38, -.4], [r + .42, .35], [r, .7]], [.9, .6, .22], K.brass, 40); }
    for (let i = 0; i < 48; i++) { const y = 25 + (i % 8) * 7.1, a = Math.floor(i / 8) * (TAU / 6) + (i % 8) * .5, r = lerp(6.45, 4.7, (y - 22) / 60); k.box(Math.cos(a) * r, y, Math.sin(a) * r, .55, 2.6, 1.15, [1, .54, .2], K.glow, -a); }
    this.col.add(0, 0, 0, 5.4, 5.4, 19.5, 85); this.col.add(0, 0, .785, 5.4, 5.4, 19.5, 85); this.col.add(0, 0, 0, 6.4, 6.4, 84, 86); this.col.add(0, 0, .785, 6.4, 6.4, 84, 86);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.tube([Math.cos(a) * 7.1, 86, Math.sin(a) * 7.1], [Math.cos(a) * 7.1, 87.3, Math.sin(a) * 7.1], .05, [.06, .06, .06], K.metal, 5); } k.lathe(0, 87.3, 0, [[7.05, 0], [7.17, .06], [7.05, .12]], [.95, .66, .24], K.brass, 40);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + .39; k.tube([Math.cos(a) * 4.2, 86, Math.sin(a) * 4.2], [Math.cos(a) * 4.2, 94, Math.sin(a) * 4.2], .26, [.9, .6, .22], K.brass, 8); }
    k.lathe(0, 94, 0, [[4.9, -.3], [5.5, 0], [5.5, .5], [4.8, .7], [4.4, 2.4], [3.4, 4.2], [2.0, 5.5], [.9, 6.1], [.9, 7.3], [1.2, 7.6], [.5, 8.6], [.16, 9.2], [.1, 15], [0, 15.6]], [1, 1, 1], K.copper, 32);
    const roofG = ch.roof.roof(k, 0, 0, .785, 93.2, 7.4, 7.4, 3.2, 2.6, [2.4, 2.4], 2.0, [.075, .235, .19], [.05, .15, .12]); this.col.add(0, 0, .785, 3.7, 3.7, 93, 95.5, roofG);
    this.lampMat = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(9, 5.6, 2.4) } }, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor=vec4(uC,1.); }' }); this.lampMesh = new THREE.Mesh(new THREE.SphereGeometry(2.1, 24, 16), this.lampMat); this.lampMesh.position.set(0, 90, 0); this.scene.add(this.lampMesh); this.glows.push([0, 90, 0, [1, .62, .28], 22, false]);
    // chùm sáng quét
    const bg = new THREE.CylinderGeometry(.8, 11, 230, 28, 1, true); bg.translate(0, -115, 0); bg.rotateX(-Math.PI / 2 + .05);
    this.beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 1 } }, vertexShader: 'varying vec2 vUv; varying vec3 vN,vV; void main(){ vUv=uv; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec2 vUv; varying vec3 vN,vV; uniform float uK; void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float a=pow(f,2.2)*pow(max(vUv.y,0.),2.4)*.20*uK; gl_FragColor=vec4(vec3(1.,.70,.36)*a,a); }' });
    this.beams = new THREE.Group(); this.beams.position.set(0, 90, 0); for (const r of [0, Math.PI]) { const m = new THREE.Mesh(bg, this.beamMat); m.rotation.y = r; m.frustumCulled = false; this.beams.add(m); } this.scene.add(this.beams);
  }

  finish() {
    const s = this.scene, fm = facadeMaterial(), rm = roofMaterial(), km = kitMaterial(), kd = kitMaterial({ double: true }), rf = roofMaterial(true), kf = kitMaterial({ fade: true }), kdf = kitMaterial({ double: true, fade: true }); this.nearM = []; const swap = (me, a, b, x, y, z, r) => this.nearM.push({ me, a, b, x, y, z, r: (r + 9) ** 2 }); this.stat = new THREE.Group(); this.mats = [fm, rm, km, kd];
    let tri = 0;
    for (const c of this.chunks.values()) for (const [b, m] of [[c.fac, fm], [c.kit, km], [c.roof, rm]]) { if (!b.i.length) continue; const g = b.build(); g.computeBoundingSphere(); const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; me.position.copy(g.boundingSphere.center); g.translate(-me.position.x, -me.position.y, -me.position.z); g.computeBoundingSphere(); me.matrixAutoUpdate = false; me.updateMatrix(); this.stat.add(me); if (m !== fm) swap(me, m, m === rm ? rf : kf, me.position.x, me.position.y, me.position.z, g.boundingSphere.radius); tri += b.i.length / 3; }
    s.add(this.stat); const wm = new THREE.Mesh(this.wires.build(), km); wm.frustumCulled = false; s.add(wm);
    // chi tiết nhân bản theo ô, chỉ vẽ khi ở gần
    const G = detailGeos(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), CC = new THREE.Color();
    { const h = G.balcony, l = G.balconyLo, n0 = h.attributes.position.count, nh = h.index.count, nl = l.index.count, m = new THREE.BufferGeometry(); for (const k in h.attributes) { const A = h.attributes[k], B = l.attributes[k], f = new Float32Array(A.array.length + B.array.length); f.set(A.array); f.set(B.array, A.array.length); m.setAttribute(k, new THREE.BufferAttribute(f, A.itemSize)); } m.setIndex([...h.index.array, ...Array.from(l.index.array, (i) => i + n0)]); m.setDrawRange(0, nh); m.userData.sh = [nh, nl]; G.balcony = m; }
    const LO = { balcony: 38, shutter: 30, flower: 40 }, RANGE = { shutter: 170, balcony: 210, flower: 210, awning: 220, lamp: 260, bench: 120, treeRed: 900, treeGreen: 900, tank: 520, banner: 420, vent: 260, planter: 220, laundry: 200 }, CAST = { balcony: 1, awning: 1, lamp: 1, treeRed: 1, treeGreen: 1, tank: 1, banner: 1, vent: 1, planter: 1, laundry: 1 };
    for (const [key, d] of this.det) { const [a, b] = key.split(',').map(Number), cx = a * 86 - 480 + 43, cz = b * 86 - 480 + 43; for (const t in d.t) { const L = d.t[t], n = L.length / 9, im = new THREE.InstancedMesh(G[t], kd, n); for (let i = 0; i < n; i++) { const o = i * 9; q.setFromAxisAngle(up, -L[o + 3]); M.compose(P.set(L[o], L[o + 1], L[o + 2]), q, S.set(L[o + 4], L[o + 5], L[o + 4])); im.setMatrixAt(i, M); im.setColorAt(i, CC.setRGB(L[o + 6], L[o + 7], L[o + 8])); } im.computeBoundingSphere(); im.castShadow = !!CAST[t]; im.receiveShadow = true; { const g = G[t], r = g.userData.sh; if (r) { im.onBeforeShadow = () => g.setDrawRange(r[0], r[1]); im.onAfterShadow = () => g.setDrawRange(0, r[0]); } } im.matrixAutoUpdate = false; im.userData = { x: cx, z: cz, r: RANGE[t], r0: -1, keep: t === 'treeRed' || t === 'treeGreen' || t === 'lamp' }; this.details.push(im); s.add(im); if (im.castShadow) swap(im, kd, kdf, im.boundingSphere.center.x, im.boundingSphere.center.y, im.boundingSphere.center.z, im.boundingSphere.radius);
      if (G[t + 'Lo']) { const lo = new THREE.InstancedMesh(G[t + 'Lo'], kd, n); lo.instanceMatrix = im.instanceMatrix; lo.instanceColor = im.instanceColor; lo.computeBoundingSphere(); lo.receiveShadow = true; lo.matrixAutoUpdate = false; lo.userData = { x: cx, z: cz, r: RANGE[t], r0: LO[t] }; im.userData.r = LO[t]; this.details.push(lo); s.add(lo); } } }
    // biển hiệu
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(this.signs.p, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(this.signs.n, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(this.signs.u, 2)); sg.setIndex(this.signs.i); const at = signAtlas();
    s.add(new THREE.Mesh(sg, std({ map: at, roughness: .5, emissiveMap: at, emissive: 0xffffff, emissiveIntensity: 1.25 }, { key: 'sign' })));
    this.lanterns(s); this.cityMap(); this.tris = tri; this.chunks = null; this.det = null;
  }

  lanterns(s) {
    const L = this.glows.filter((g) => g[5]), hi = lanternGeo(), lo = lanternGeo(true), mat = std({ vertexColors: true, roughness: .6 }, {
      key: 'lantern', vPars: 'attribute float aK; varying float vK; varying vec3 vL;',
      vBegin: `vK=aK; vL=position; { vec3 o=instanceMatrix[3].xyz; float a=sin(uTimeV*1.25+o.x*.35+o.z*.21)*.16; float y=transformed.y-.95; transformed.x+=y*sin(a); transformed.z+=y*sin(a*.7+.3)*.5; }`,
      fPars: 'varying float vK; varying vec3 vL;',
      fEmis: `if(vK<.5){ float an=atan(vL.z,vL.x); float rb=abs(sin(an*7.)); float g=exp(-pow(vL.y*1.5+.1,2.)); totalEmissiveRadiance+=vColor.rgb*(.7+2.6*g)*mix(.45,1.,smoothstep(.05,.35,rb)); diffuseColor.rgb=vColor.rgb*.5; } else { diffuseColor.rgb*=.8; }`,
    }); const M = new THREE.Matrix4(), c = new THREE.Color(), cell = new Map(); for (const g of L) { const a = Math.floor((g[0] + 480) / 86), b = Math.floor((g[2] + 480) / 86), k = a + ',' + b; if (!cell.has(k)) cell.set(k, { x: a * 86 - 437, z: b * 86 - 437, l: [] }); cell.get(k).l.push(g); }
    for (const { x, z, l } of cell.values()) { const a = new THREE.InstancedMesh(hi, mat, l.length), b = new THREE.InstancedMesh(lo, mat, l.length); l.forEach((g, i) => { M.makeScale(g[4], g[4], g[4]); M.setPosition(g[0], g[1], g[2]); a.setMatrixAt(i, M); a.setColorAt(i, c.setRGB(...g[3])); }); b.instanceMatrix = a.instanceMatrix; b.instanceColor = a.instanceColor; for (const m of [a, b]) { m.computeBoundingSphere(); m.matrixAutoUpdate = false; s.add(m); this.details.push(m); } a.userData = { x, z, r: 26, r0: -1, keep: true }; b.userData = { x, z, r: 2000, r0: 26, keep: true }; }
    // quầng sáng quanh đèn
    const g = new THREE.BufferGeometry(), p = [], col = [], sz = []; for (const q of this.glows) { p.push(q[0], q[1], q[2]); col.push(...q[3]); sz.push(q[5] ? q[4] * 3.4 : q[4] * 4.2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sz, 1));
    this.glowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uNoiseN: U.uNoiseN, uH: { value: 800 } }, vertexShader: `attribute vec3 color; attribute float aS; varying vec3 vC; uniform float uH; ${GLSL_COMMON} void main(){ vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(aS*uH*projectionMatrix[1][1]/-m.z,260.); float fl=.86+.14*sin(uTime*7.+position.x*3.+position.z)*sin(uTime*4.3+position.x); vC=color*fl*(1.-csFogAmt(position)*.75)*smoothstep(.6,5.,-m.z); }`, fragmentShader: 'varying vec3 vC; void main(){ vec2 q=gl_PointCoord-.5; float r=max(1.-length(q)*2.,0.); float a=r*r*r*.34; gl_FragColor=vec4(vC*a,a); }' });
    const pt = new THREE.Points(g, this.glowMat); pt.frustumCulled = false; pt.renderOrder = 60; s.add(pt);
  }

  cityMap() { // nướng ánh đèn + độ che khuất bầu trời thành một ảnh phủ cả thành phố
    const N = 512, f = N / CITY_SIZE, rgb = new Float32Array(N * N * 3);
    for (const [x, z, r, cr, cg, cb, k] of this.lights) { const px = (x + CITY_SIZE / 2) * f, pz = (z + CITY_SIZE / 2) * f, R = r * f; for (let j = Math.max(0, Math.floor(pz - R)); j <= Math.min(N - 1, pz + R); j++) for (let i = Math.max(0, Math.floor(px - R)); i <= Math.min(N - 1, px + R); i++) { const d = Math.hypot(i + .5 - px, j + .5 - pz) / R; if (d > 1) continue; const a = (1 - d) * (1 - d) * k, o = (j * N + i) * 3; rgb[o] += cr * a; rgb[o + 1] += cg * a; rgb[o + 2] += cb * a; } }
    let h = this.heights; for (let it = 0; it < 3; it++) for (const [dx, dz] of [[1, 0], [0, 1]]) { const o = new Float32Array(65536); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let q = 0; for (let k = -4; k <= 4; k++) q += h[clamp(j + dz * k, 0, 255) * 256 + clamp(i + dx * k, 0, 255)]; o[j * 256 + i] = q / 9; } h = o; }
    const data = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (j * N + i) * 4, b = (j * N + i) * 3; for (let c = 0; c < 3; c++) data[a + c] = Math.min(255, 255 * (1 - Math.exp(-rgb[b + c] * .85))); data[a + 3] = Math.min(255, (h[(j >> 1) * 256 + (i >> 1)] / 110) * 255); }
    const t = new THREE.DataTexture(data, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uCity.value = t;
  }

  /** Bóng tĩnh cho toàn thành phố, vẽ đúng một lần. */
  bakeFarShadow(renderer) {
    const S = 4096, dt = new THREE.DepthTexture(S, S, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
    const t = new THREE.WebGLRenderTarget(S, S, { depthTexture: dt }); const c = new THREE.OrthographicCamera(-500, 500, 330, -330, 10, 1700); c.position.copy(SUN).multiplyScalar(850); c.lookAt(0, 20, 0); c.updateMatrixWorld();
    const sc = new THREE.Scene(); sc.overrideMaterial = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }', side: THREE.DoubleSide }); const par = this.stat.parent; sc.add(this.stat); renderer.setRenderTarget(t); renderer.clear(); renderer.render(sc, c); renderer.setRenderTarget(null); par.add(this.stat);
    U.uFarSh.value = dt; U.uFarM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }

  ground(refl) { const g = new THREE.PlaneGeometry(6000, 6000, 1, 1); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, groundMaterial(refl)); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 5; this.groundMesh = m; this.scene.add(m); return m; }

  /** Vật nhỏ không cần có mặt trong ảnh phản chiếu */
  smallDetails() { return (this._small ||= this.details.filter((d) => !d.userData.keep)); }

  update(cam, t, k = 1) { for (const n of this.nearM) { const d = (cam.x - n.x) ** 2 + (cam.y - n.y) ** 2 + (cam.z - n.z) ** 2, m = d < n.r ? n.b : n.a; if (n.me.material !== m) n.me.material = m; } for (const d of this.details) { const u = d.userData, dx = Math.max(0, Math.abs(cam.x - u.x) - 43), dz = Math.max(0, Math.abs(cam.z - u.z) - 43); const q = dx * dx + dz * dz; d.visible = q < (u.r * k) ** 2 && (u.r0 < 0 || q >= (u.r0 * k) ** 2); } this.beams.rotation.y = t * .22; }
}
