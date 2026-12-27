// Vật lý thợ săn: chạy, nhảy, đu dây, phụt hơi, chạy tường, lao chém.
import * as THREE from 'three';
import { Hunter } from './hunter.js';
import { Cable } from './cable.js';
import { clamp, damp, lerp, angDiff, smooth } from '../core/util.js';

const V = THREE.Vector3, R = .55, H = .92; // bán kính va chạm, tâm thân so với gót
// Cú đu là con lắc thật: rơi nhanh dần, nhẹ bẫng ở đỉnh. Dùng chung cho đường bay thử (arc) và vật lý thật (step).
// gd/gu: trọng lực lúc xuống/lên, vt/k/push: tốc độ và lực đẩy tới, reel/drift: tời kéo ngắn dây, slack: cuốn phần dây chùng, keep: phần năng lượng giữ lại khi dây căng, start: tốc độ lấy đà
const SW = { gd: 26, gu: 21, vt: 37, k: .6, push: 8, reel: 8, drift: 1.2, slack: 26, slack0: 2, keep: .88, start: 16 };
export class Player {
  constructor(game) {
    this.g = game; this.col = game.city.col; this.pos = new V(); this.vel = new V(); this.model = new Hunter(game.scene); this.cables = [new Cable(game.scene), new Cable(game.scene)];
    this.fw = new V(0, 0, 1); this.up = new V(0, 1, 0); this.anchor = new V(); this.aimA = null; this.tmp = [...Array(8)].map(() => new V()); this.reset(0, 60, 150);
  }
  reset(x, y, z, yaw = Math.PI) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.state = 'air'; this.hp = 100; this.gas = 100; this.yaw = yaw; this.fw.set(Math.sin(yaw), 0, Math.cos(yaw)); this.hand = 0; this.hookT = 0; this.L = 0; this.jumpT = 0; this.coyote = 0; this.inv = 0; this.atk = 0; this.cd = 0; this.wallT = 0; this.zipT = 0; this.slideT = 0; this.combo = 0; this.lastRel = 0; this.hurtT = 0; this.noHook = 0; this.lean = 0; this.boosting = false; this.swingU = 0; this.airT = 0; this.sinceHit = 9; this.anchorDyn = null; this.target = null; this.preview = null; this.slashN = 0; this.nearT = 0; this.dead = false; this.cables.forEach((c) => { c.state = 0; c.mesh.visible = c.hook.visible = false; });
  }
  get speed() { return this.vel.length(); }
  center(o = this.tmp[7]) { return o.set(this.pos.x, this.pos.y + H, this.pos.z); }

  /** Tìm điểm móc tốt nhất: ưu tiên phía trước, trên cao, đủ xa để có một cú đu dài. */
  findAnchor(look, out) {
    const p = this.center(), T = this._ray ||= {}, f = this.tmp[0].set(look.x, 0, look.z).normalize(), hv = this.tmp[1].set(this.vel.x, 0, this.vel.z), hs = hv.length(); if (hs > 12) f.addScaledVector(hv, .45 / hs).normalize();
    const w = this.wish; if (w && w.lengthSq() > .1) f.addScaledVector(w, .55).normalize(); const yaw = Math.atan2(f.x, f.z), alt = p.y; let best = -1e9, ok = false; const C = (this._cand ||= []); C.length = 0;
    const lift = clamp(look.y * .55, -.12, .35);
    for (let i = 0; i < 15; i++) for (let j = 0; j < 5; j++) {
      const dy = (i === 0 ? 0 : (i & 1 ? 1 : -1) * Math.ceil(i / 2)) * .155, pt = .30 + j * .21 + lift, c = Math.cos(pt), dx = Math.sin(yaw + dy) * c, dz = Math.cos(yaw + dy) * c, s = Math.sin(pt), h = this.col.ray(p.x, p.y, p.z, dx, s, dz, 100, T); if (!h || h.t < 11) continue;
      const up = h.y - p.y; if (up < 6) continue; const side = Math.abs(dy); let sc = -Math.abs(h.t - (36 + hs * .34)) * .022 - Math.max(0, 26 - h.t) * .07 - Math.abs(side - .34) * .85 - Math.abs(pt - .72) * .7 + Math.min(up, 26) * .012; if ((dy > 0 ? 0 : 1) === this.hand) sc -= .20; if (h.y < 13) sc -= .5; if (h.ny < -.5) sc -= .25;
      C.push([sc, h.x + h.nx * .06, h.y, h.z + h.nz * .06]);
    }
    // thử trước đường cong của các điểm tốt nhất: chọn cú đu thoáng, dài, không đâm vào nhà
    if (C.length) { C.sort((a, b) => b[0] - a[0]); const hx = this.tmp[6].set(look.x, 0, look.z).normalize(); if (w && w.lengthSq() > .1) hx.lerp(w, .6).normalize(); let n = 0, px = 1e9, pz = 1e9, py = 0; for (const q of C) { if (n >= 7) break; if (Math.abs(q[1] - px) + Math.abs(q[2] - py) + Math.abs(q[3] - pz) < 5) continue; px = q[1]; py = q[2]; pz = q[3]; n++; for (const k of [.96, .78, .60]) { const r = this.arc(q[1], q[2], q[3], k, hx), sc = q[0] + Math.min(r, 1.5) * 1.15 - (.96 - k) * .9 - Math.max(0, 1.7 - this.arcT) * 1.1; if (sc > best) { best = sc; ok = true; out.set(q[1], q[2], q[3]); this.LtK = k; } if (r >= 1.5) break; } } this.arcOK = best; }
    if (ok) return 'swing';
    // đang bay cao hơn mái nhà: móc xuống mép mái phía trước để giật người đi
    best = -1e9; for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const dy = (i === 0 ? 0 : (i & 1 ? 1 : -1) * Math.ceil(i / 2)) * .13, pt = .16 - j * .15, c = Math.cos(pt), h = this.col.ray(p.x, p.y, p.z, Math.sin(yaw + dy) * c, Math.sin(pt), Math.cos(yaw + dy) * c, 110, T); if (!h || h.t < 16) continue; const sc = -Math.abs(dy) * 1.2 - Math.abs(h.t - 48) * .014 + (h.y - alt) * .012; if (sc > best) { best = sc; ok = true; out.set(h.x, h.y, h.z); } }
    return ok ? 'yank' : null;
  }

  /** Tâm quay ảo: kéo điểm móc lệch bên về gần đường bay để cú đu phẳng, vút thẳng chứ không quay vòng. */
  pivotOf(ax, az, f, o) { const hs = Math.hypot(this.vel.x, this.vel.z); let dx = f.x, dz = f.z; if (hs > 12) { dx = this.vel.x / hs * .6 + f.x * .4; dz = this.vel.z / hs * .6 + f.z * .4; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } const lat = (ax - this.pos.x) * -dz + (az - this.pos.z) * dx; return o.set(ax + dz * lat * .72, 0, az - dx * lat * .72); }

  /** Bay thử một cú đu (bước thô). Trả về số giây trước khi va chạm; 1.6 nếu thông suốt. */
  arc(ax, ay, az, k, f) {
    const pv = this.pivotOf(ax, az, f, this._pv2 ||= new V()); ax = pv.x; az = pv.z; const c = this.center(), v = this._av ||= new V(); v.copy(this.vel); const hs = Math.hypot(v.x, v.z); if (hs < SW.start) v.addScaledVector(f, (SW.start - hs) * .62); if (v.y > 14) v.y = 14;
    let x = c.x, y = c.y, z = c.z, L = Math.hypot(x - ax, y - ay, z - az); const Lt = Math.max(9, Math.min(L * k, ay - 6.5)), rl = clamp((L - Lt) / 1.15, SW.reel, 38), h = .11, T = this._r4 ||= {};
    for (let i = 0; i < 28; i++) {
      this.arcT = i * h; v.y -= (v.y < 0 ? SW.gd : SW.gu) * h; let nx = x - ax, ny = y - ay, nz = z - az, d = Math.hypot(nx, ny, nz); L = Math.max(9, L - (L > Lt ? rl : SW.drift) * h - (d < L - .4 ? Math.min((-(nx * v.x + nz * v.z) / (Math.hypot(v.x, v.z) || 1) > -ny * .31 ? SW.slack0 : SW.slack) * h, L - .4 - d) : 0)); const fn = (f.x * nx + f.z * nz) / d; let tx = f.x - nx / d * fn, ty = -ny / d * fn, tz = f.z - nz / d * fn; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; const al = v.x * tx + v.y * ty + v.z * tz, a = clamp((SW.vt - al) * SW.k, 0, SW.push) * h; v.x += tx * a; v.y += ty * a; v.z += tz * a;
      let qx = x + v.x * h, qy = y + v.y * h, qz = z + v.z * h; nx = qx - ax; ny = qy - ay; nz = qz - az; d = Math.hypot(nx, ny, nz); if (d > L) { nx /= d; ny /= d; nz /= d; const vr = v.x * nx + v.y * ny + v.z * nz; if (vr > 0) { const s0 = v.length(); v.x -= nx * vr; v.y -= ny * vr; v.z -= nz * vr; const s1 = v.length() || 1; v.multiplyScalar(lerp(s1, s0, SW.keep) / s1); } const e = Math.min(d - L, 4); qx -= nx * e; qy -= ny * e; qz -= nz * e; }
      if (qy < 2.2) return i * h; const mx = qx - x, my = qy - y, mz = qz - z, m = Math.hypot(mx, my, mz) || 1e-6; const hit = this.col.ray(x, y, z, mx / m, my / m, mz / m, m + 1.4, T); if (hit) return i * h + (hit.t / m) * h; x = qx; y = qy; z = qz;
      if (((x - ax) * v.x + (z - az) * v.z) / (Math.hypot(v.x, v.z) || 1) > (ay - y) * .75 && v.y > 0) return 1.6;
    } return 1.6;
  }

  /** Đệm gió hai bên: giữ đường bay ở giữa phố cho thoáng mắt, trừ khi người chơi cố ý lái áp vào tường. */
  cushion(dt, w) {
    const v = this.vel, hs = Math.hypot(v.x, v.z); if (hs < 16) return; const c = this.center(), sx = -v.z / hs, sz = v.x / hs; let a = 0; for (const s of [1, -1]) { if ((w.x * sx + w.z * sz) * s > .35) continue; const h = this.col.ray(c.x, c.y, c.z, sx * s, 0, sz * s, 9, this._r7 ||= {}); if (h) a -= s * (9 - h.t) * 2.6; }
    this.cu = damp(this.cu || 0, a, 6, dt); v.x += sx * this.cu * dt; v.z += sz * this.cu * dt;
  }

  /** Lách tường: khi sắp đâm sầm vào mặt nhà thì bẻ hướng bay trượt theo tường, sắp vấp mép mái thì nâng nhẹ. */
  avoid(dt, w) {
    const v = this.vel, sp = v.length(); if (sp < 20 || this.jumpT > 0) return; const c = this.center(), len = sp * .50 + 2, h = this.col.ray(c.x, c.y, c.z, v.x / sp, v.y / sp, v.z / sp, len, this._r5 ||= {}); if (!h) { this.side = 0; return; } const k = 1 - h.t / len;
    if (h.ny > .5) { if (this.state === 'swing') { v.y += (28 + sp * .7) * k * dt; this.L = Math.max(8, this.L - 16 * k * dt); } return; } if (Math.abs(h.ny) > .5) return;
    const hs = Math.hypot(v.x, v.z), into = -(v.x * h.nx + v.z * h.nz) / hs; if (into <= .05 || (into > .8 && w.lengthSq() > .1 && -(w.x * h.nx + w.z * h.nz) > .86 && this.state === 'air')) return; // cố ý lao thẳng vào tường thì để chạy tường
    let tx = -h.nz, tz = h.nx, s = tx * v.x + tz * v.z; if (Math.abs(s) < hs * .35) { if (!this.side) { const a = this.col.ray(c.x, c.y, c.z, tx, 0, tz, 60, this._r6 ||= {}), at = a ? a.t : 60, b = this.col.ray(c.x, c.y, c.z, -tx, 0, -tz, 60, this._r6), bt = b ? b.t : 60; this.side = at + tx * w.x * 14 + tz * w.z * 14 >= bt - tx * w.x * 14 - tz * w.z * 14 ? 1 : -1; } s = this.side; } if (s < 0) { tx = -tx; tz = -tz; }
    this.steer(this.tmp[6].set(tx + h.nx * .18, 0, tz + h.nz * .18).normalize(), (1.2 + 5.2 * k) * dt);
  }

  fire(to, mode) {
    this.hand ^= 1; const from = this.model.handW[this.hand], d = from.distanceTo(to); this.cables[this.hand].fire(to, clamp(d / 420, .035, .13)); this.cables[this.hand ^ 1].release(); this.anchor.copy(to); this.g.audio.hook(); this.hookT = 0; this.mode = mode;
  }

  tryHook(look, fresh) {
    const a = this._a ||= new V(), m = this.findAnchor(look, a); if (m === 'yank' && !fresh) { this.noHook = .06; return; } if (!m) { this.g.hud?.miss?.(); this.noHook = .25; return; }
    this.fire(a, m); this.anchorDyn = null; const p = this.center(), f = this.tmp[2].set(look.x, 0, look.z).normalize(), hs = Math.hypot(this.vel.x, this.vel.z);
    if (m === 'swing') {
      this.state = 'swing'; const hx = this.tmp[6].copy(f); if (this.wish?.lengthSq() > .1) hx.lerp(this.wish, .6).normalize(); this.pivotOf(a.x, a.z, hx, this.piv ||= new V()); this.piv.y = a.y; this.swingAng = -1; const d = p.distanceTo(this.piv); this.L = d; const floor = this.floorUnder(p.x + f.x * 14, p.z + f.z * 14, p.y); this.Lt = clamp(Math.min(d * (this.LtK || .96), a.y - floor * .5 - 6.5), 9, 75); this.reel = clamp((d - this.Lt) / 1.15, SW.reel, 38); this.turn = hs > 6 && this.vel.x * (this.piv.x - p.x) + this.vel.z * (this.piv.z - p.z) < 0;
      if (hs < SW.start) this.vel.addScaledVector(f, (SW.start - hs) * .62); if (this.vel.y > 14) this.vel.y = 14; this.swT = 0; this.g.onHook(this, a);
    } else { const d = this.tmp[3].subVectors(a, p).normalize(); const k = clamp(this.speed + 4, 24, 38); this.vel.x = lerp(this.vel.x, d.x * k, .8); this.vel.z = lerp(this.vel.z, d.z * k, .8); this.vel.y = Math.max(this.vel.y, -6) * .4 + 6 + d.y * 12; this.state = 'air'; this.yankT = .24; this.noHook = .34; this.g.onHook(this, a); this.g.fx.steam(this.model.boilW, this.vel, 8); this.g.cam.kick(.35); }
  }
  floorUnder(x, z, y) { const h = this.col.ray(x, y, z, 0, -1, 0, 120, this._r2 ||= {}); return h && h.ny > .5 ? h.y : 0; }

  release(perfectOk = true) {
    this.cables[this.hand].release(); if (this.state !== 'swing') return; this.state = 'air'; this.noHook = .10; this.lastRel = 0; const d = this.tmp[2].set(this.vel.x, 0, this.vel.z), s = d.length() || 1; d.multiplyScalar(1 / s); const u = this.turn ? 9 : this.swingAng, vy = this.vel.y;
    if (perfectOk && u > .36 && u < 1.16 && vy > 3.5) { this.vel.addScaledVector(d, 4); this.vel.y += 6.5; this.model.somersault(this.g.rng.chance(.75) ? 1 : -1); this.gas = Math.min(100, this.gas + 16); this.g.onPerfect(this); } else { this.vel.addScaledVector(d, 1.2); this.vel.y += vy > 0 ? 3.2 : 1; }
  }

  zipTo(t) { this.state = 'zip'; this.target = t; this.zipT = 0; this.fire(t.world, 'zip'); this.cables[this.hand].dyn = t; this.g.onHook(this, t.world, true); }

  attack(look) {
    if (this.cd > 0) return; this.cd = .27; this.atk = .26; this.slashN++; this.model.slash(this.slashN); this.g.audio.slash(this.speed); this.g.trail.begin(this.slashN); const t = this.g.giants.pick(this.center(), look, 34, .52) || (this.target && this.state === 'zip' ? this.target : null);
    if (t && this.state !== 'zip') { this.cables[this.hand].release(); this.state = 'lunge'; this.target = t; this.lungeT = 0; this.lungeV = Math.max(42, this.speed + 8); } else if (!t && this.state === 'air') { const f = this.tmp[2].copy(look); this.vel.addScaledVector(f, 5); this.vel.y = Math.max(this.vel.y, -4) + 2.5; }
  }

  hurt(dmg, dir, k = 34) { if (this.inv > 0 || this.dead) return; this.hp -= dmg; this.inv = 1.15; this.hurtT = .55; this.cables.forEach((c) => c.release()); this.state = 'air'; this.vel.copy(dir).multiplyScalar(k); this.vel.y = Math.max(this.vel.y, 14); this.model.uHit.value = 1.6; this.g.onHurt(dmg); if (this.hp <= 0) { this.hp = 0; this.dead = true; this.g.onDeath(); } }

  update(dt, inp, look, time) {
    const T = this.tmp, g = this.g; for (const k of ['inv', 'cd', 'atk', 'noHook', 'hurtT', 'jumpT']) this[k] = Math.max(0, this[k] - dt); this.lastRel += dt; this.sinceHit += dt; this.hookT += dt; if (this.yankT > 0) { this.yankT -= dt; if (this.yankT <= 0) this.cables[this.hand].release(); }
    // hướng muốn đi theo camera
    const fx = look.x, fz = look.z, fl = Math.hypot(fx, fz) || 1, f = (inp.down('KeyW', 'ArrowUp') ? 1 : 0) - (inp.down('KeyS', 'ArrowDown') ? 1 : 0), r = (inp.down('KeyD', 'ArrowRight') ? 1 : 0) - (inp.down('KeyA', 'ArrowLeft') ? 1 : 0), w = (this.wish ||= new V()).set((fx * f - fz * r) / fl, 0, (fz * f + fx * r) / fl); if (w.lengthSq() > 0) w.normalize(); const ctl = this.dead || this.hurtT > .2 ? 0 : 1; if (!ctl) w.set(0, 0, 0);
    const hold = ctl && (inp.down('Space') || inp.rmb), tapJ = ctl && inp.hit('Space'), boost = ctl && inp.down('ShiftLeft', 'ShiftRight') && this.gas > 0;
    if (ctl && inp.hit('LMB', 'KeyJ')) this.attack(look);
    if (ctl && inp.hit('KeyE', 'KeyF', 'MMB') && this.state !== 'zip') { const t = g.giants.pick(this.center(), look, 125, .22, true); if (t) this.zipTo(t); }
    // --- chuyển trạng thái móc ---
    if (this.state === 'ground') { if (tapJ || (inp.hit('RMB') && ctl)) { this.vel.y = inp.hit('RMB') ? 17 : 14.5; this.state = 'air'; this.jumpT = .16; this.coyote = 0; g.audio.jump(); g.fx.dust(this.pos, 6, .8); } } else if (this.state === 'wall' && (tapJ || inp.hit('RMB'))) { const n = this.wallN; this.vel.addScaledVector(n, 13).addScaledVector(w, 6); this.vel.y = Math.max(this.vel.y, 6) + 9; this.state = 'air'; this.jumpT = .14; g.audio.jump(); }
    if (this.state === 'swing' && !hold) this.release(); else if (this.state === 'air' && hold && this.jumpT <= 0 && this.noHook <= 0 && this.hurtT <= .1) this.tryHook(look, tapJ || inp.hit('RMB'));
    // --- phụt hơi nước ---
    const was = this.boosting; this.boosting = boost && this.state !== 'zip' && this.state !== 'lunge'; const D = T[4]; if (this.boosting) { D.copy(look); if (this.state === 'ground') D.set(w.x || fx / fl, 0, w.z || fz / fl); else D.y = clamp(D.y + .16, -1, .95); D.normalize(); if (!was) { this.vel.addScaledVector(D, 5); g.audio.burst(); g.cam.kick(.45); g.fx.steam(this.model.boilW, this.vel, 14); } const sp = this.vel.dot(D); this.vel.addScaledVector(D, clamp((52 - sp) * 1.4, 0, 32) * dt); if (this.state !== 'ground') this.vel.y += 7 * dt; this.gas = Math.max(0, this.gas - 34 * dt); if (this.gas <= 0) this.boosting = false; } else this.gas = Math.min(100, this.gas + dt * (this.state === 'ground' ? 60 : this.state === 'swing' ? 30 : 13)); g.audio.steam(this.boosting ? 1 : 0);
    // --- tích phân ---
    if (ctl && (this.state === 'swing' || this.state === 'air')) { this.avoid(dt, w); this.cushion(dt, w); }
    const steps = clamp(Math.ceil((this.speed * dt) / .45), 1, 9), h = dt / steps; for (let i = 0; i < steps; i++) this.step(h, w, f, look);
    // thân người đá là khối đặc: bay chạm vào thì trượt ra ngoài
    if (this.state !== 'zip' && this.state !== 'lunge') for (const G of g.giants.list) { if (G.st === 'dying' || G.rise < .6) continue; const r = G.H * .15, y = (this.pos.y + H) / G.H, x = this.pos.x - G.pos.x, z = this.pos.z - G.pos.z, d = Math.hypot(x, z); if (y < .36 || y > .98 || d > r || d < .01) continue; const nx = x / d, nz = z / d, vn = this.vel.x * nx + this.vel.z * nz, k = Math.min(1, dt * 14); this.pos.x += nx * (r - d) * k; this.pos.z += nz * (r - d) * k; if (vn < 6) { this.vel.x += nx * (6 - vn) * k; this.vel.z += nz * (6 - vn) * k; } }
    // giới hạn vùng chơi: gió vịnh đẩy ngược về phố
    const rad = Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)); if (rad > 455) { const k = Math.min(1, (rad - 455) / 60) * 90 * dt, l = Math.hypot(this.pos.x, this.pos.z); this.vel.x -= (this.pos.x / l) * k; this.vel.z -= (this.pos.z / l) * k; } if (this.pos.y > 230) this.vel.y -= (this.pos.y - 230) * 2 * dt;
    // --- hướng nhìn của thân ---
    const hs = Math.hypot(this.vel.x, this.vel.z), ty = hs > 2 && this.state !== 'ground' ? Math.atan2(this.vel.x, this.vel.z) : w.lengthSq() > .01 ? Math.atan2(w.x, w.z) : this.yaw, dy = angDiff(this.yaw, ty); this.yaw += dy * (1 - Math.exp(-(this.state === 'ground' ? 13 : 9) * dt)); this.lean = damp(this.lean, clamp(dy * 2.2, -1, 1), 7, dt);
    this.fw.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.up.set(0, 1, 0);
    if (this.state === 'swing') { const n = T[5].subVectors(this.anchor, this.center()).normalize(); this.up.lerp(n, .72).normalize(); const s = this.speed || 1; this.fw.lerp(T[6].copy(this.vel).multiplyScalar(1 / s), .8); } else if (this.state === 'air') { const s = clamp((this.speed - 14) / 40), dn = clamp(-this.vel.y / 40); this.fw.y = clamp(this.vel.y / (this.speed + 8), -.95, .5) * s; this.fw.normalize(); this.up.addScaledVector(T[5].set(this.vel.x, 0, this.vel.z).normalize(), s * .42 + dn * .75).normalize(); this.up.addScaledVector(T[5].set(-this.fw.z, 0, this.fw.x), -this.lean * .3 * s).normalize(); if (this.boosting) this.up.addScaledVector(T[5].copy(look), .7).normalize(); } else if (this.state === 'zip' || this.state === 'lunge') { const s = this.speed || 1; this.fw.copy(this.vel).multiplyScalar(1 / s); this.up.set(0, 1, 0).addScaledVector(this.fw, .85).normalize(); this.fw.y -= .4; } else if (this.state === 'wall') { this.fw.copy(this.vel).normalize(); this.up.copy(this.wallN).multiplyScalar(.75).add(T[5].set(0, 1, 0)).normalize(); if (this.vel.y > hs) { this.fw.set(0, 1, 0); this.up.copy(this.wallN).add(T[5].set(0, .25, 0)).normalize(); } } else this.up.addScaledVector(T[5].set(-this.fw.z, 0, this.fw.x), -this.lean * .22 * clamp(this.speed / 14)).normalize();
    const st = this.hurtT > .15 ? 'hurt' : this.state === 'ground' && this.slideT > 0 ? 'slide' : this.state, hooked = this.cables[this.hand].state === 1 || this.cables[this.hand].state === 2; this.swingU = damp(this.swingU, clamp(this.vel.y / 22, -1, 1), 7, dt);
    // đúng nhịp thả: dây rực lên + tiếng tách; đáy cú đu: máy quay gằn theo tốc độ
    const sw = this.state === 'swing' && !this.turn && this.swingAng > .36 && this.swingAng < 1.16 && this.vel.y > 3.5; if (sw && !this.sweet) g.audio.tick2?.(); this.sweet = sw; for (const q of this.cables) q.sweet = damp(q.sweet, sw && q === this.cables[this.hand] ? 1 : 0, sw ? 30 : 12, dt);
    if (this.state === 'swing') { if (this.pvy < -5 && this.vel.y > -5 && this.speed > 22) g.onBottom(this); this.pvy = this.vel.y; } else this.pvy = 0;
    const c = this.cables[this.hand]; if (c.dyn && this.state === 'zip') c.end.copy(c.dyn.world); else c.dyn = null;
    this.model.update({ state: st, pos: this.pos, vel: this.vel, speed: this.speed, vy: this.vel.y, time, lean: this.lean, swing: this.swingU, hand: this.hand, up: this.up, fw: this.fw, aimL: hooked && this.hand === 0 ? c.tip : null, aimR: hooked && this.hand === 1 ? c.tip : null }, dt);
    this.cables[this.hand].slack = this.state === 'swing' ? Math.max(0, this.L - T[5].subVectors(this.center(), this.piv).length()) : 0; for (let i = 0; i < 2; i++) this.cables[i].update(this.model.handW[i], dt, time); if (this.boosting) g.fx.jet(this.model.boilW, D, this.vel, dt);
    // lướt sát tường
    if (this.speed > 28 && this.state !== 'wall' && this.state !== 'ground') { this.nearT -= dt; if (this.nearT <= 0) { const p = this.center(), s = T[5].set(-this.vel.z, 0, this.vel.x).normalize(); for (const q of [1, -1]) { const hit = this.col.ray(p.x, p.y, p.z, s.x * q, 0, s.z * q, 3.4, this._r3 ||= {}); if (hit) { this.nearT = 1.1; g.onNear(this, q); break; } } } }
  }

  step(h, w, f, look) {
    const v = this.vel, p = this.pos, T = this.tmp; const s = this.state;
    if (s === 'ground') {
      const sp = Math.hypot(v.x, v.z), max = 15; if (this.slideT > 0) { this.slideT -= h; const k = Math.exp(-.75 * h); v.x *= k; v.z *= k; v.x += w.x * 9 * h; v.z += w.z * 9 * h; if (sp < 13) this.slideT = 0; } else if (w.lengthSq() > 0) { const k = 1 - Math.exp(-(sp > max + 2 && !this.boosting ? 2.2 : 9) * h), m = Math.max(max, this.boosting ? 40 : 0); v.x = lerp(v.x, w.x * m, k); v.z = lerp(v.z, w.z * m, k); } else { const k = Math.exp(-9 * h); v.x *= k; v.z *= k; }
      v.y -= 40 * h;
    } else if (s === 'swing') {
      const c = this.center(), n = T[0].subVectors(c, this.piv), d0 = n.length(); n.multiplyScalar(1 / d0); this.swT += h; v.y -= (v.y < 0 ? SW.gd : SW.gu) * h; const L = this.L, pull = L > this.Lt ? this.reel : SW.drift; this.L = Math.max(9, L - pull * h - (d0 < L - .4 ? Math.min((this.swingAng < -.30 ? SW.slack0 : SW.slack) * h, L - .4 - d0) : 0)); // tời cuốn phần dây chùng
      const lf = T[1].set(look.x, 0, look.z).normalize(); if (w.lengthSq() > 0) lf.lerp(w, .6).normalize(); const t = T[2].copy(lf).addScaledVector(n, -lf.dot(n)); if (t.lengthSq() > 1e-4) { t.normalize(); const al = v.dot(t); v.addScaledVector(t, clamp((SW.vt - al) * SW.k, 0, SW.push) * h); }
      this.steer(lf, 1.15 * h); // lái cú đu theo hướng camera
      p.addScaledVector(v, h); c.set(p.x, p.y + H, p.z); n.subVectors(c, this.piv); const d = n.length(); n.multiplyScalar(1 / d);
      if (d > this.L) { const vr = v.dot(n); if (vr > 0) { const a = v.length(); v.addScaledVector(n, -vr * (1 - Math.exp(-(15 + (d - this.L) * 9) * h))); const b = v.length() || 1; v.multiplyScalar(lerp(b, a, SW.keep) / b); } p.addScaledVector(n, -(d - this.L) * (1 - Math.exp(-7 * h))); } // dây đàn hồi: căng dần chứ không khựng
      const ax = this.piv.x - c.x, az = this.piv.z - c.z, hs = Math.hypot(v.x, v.z) || 1, ahead = (ax * v.x + az * v.z) / hs, dy = this.piv.y - c.y; this.swingAng = Math.atan2(-ahead, Math.max(dy, .01));
      if (this.turn) { if (this.swT > 2.2 || this.swingAng < .2) this.turn = false; else { const sp = v.length(); if (sp > 44) v.multiplyScalar(1 - (sp - 44) * .05 * h); this.collide(h, w, f); return; } }
      if ((this.swingAng > 1.12 && v.y > 0) || dy < 1.2 || (this.swT > .8 && this.swingAng > .9 && v.y < 2)) { this.release(false); this.noHook = .20; } if (this.swT > 4.5) { this.release(false); this.noHook = .2; }
      const sp = v.length(); if (sp > 44) v.multiplyScalar(1 - (sp - 44) * .05 * h); this.collide(h, w, f); return;
    } else if (s === 'zip') {
      const t = this.target; this.zipT += h; if (!t || t.dead || this.zipT > 3) { this.state = 'air'; this.cables[this.hand].release(); return; } const d = T[0].subVectors(t.world, this.center()), l = d.length(); d.multiplyScalar(1 / l); const k = Math.min(60, 24 + this.zipT * 80); v.lerp(T[1].copy(d).multiplyScalar(k), 1 - Math.exp(-7 * h)); p.addScaledVector(v, h); if (l < t.r + 2.6 || (this.atk > 0 && l < t.r + 5)) { this.strike(t); return; } this.collide(h, w, f, true); return;
    } else if (s === 'lunge') {
      const t = this.target; this.lungeT += h; if (!t || t.dead || this.lungeT > 1.1) { this.state = 'air'; return; } const d = T[0].subVectors(t.world, this.center()), l = d.length(); d.multiplyScalar(1 / l); v.lerp(T[1].copy(d).multiplyScalar(this.lungeV), 1 - Math.exp(-22 * h)); p.addScaledVector(v, h); if (l < t.r + 2.4) { this.strike(t); return; } this.collide(h, w, f, true); return;
    } else if (s === 'wall') {
      this.wallT += h; const n = this.wallN; v.addScaledVector(n, -v.dot(n) - 2.5); v.y -= (this.wallT < .9 ? 5 : 26) * h; const hs = Math.hypot(v.x, v.z); if (hs > 1 && hs < 30) { const k = 1 + 9 * h / hs; v.x *= k; v.z *= k; } p.addScaledVector(v, h); this.wallHit = false; this.collide(h, w, f); if (!this.wallHit || this.wallT > 1.7 || (this.state === 'wall' && v.length() < 5) || f <= 0) { if (this.state === 'wall') { this.state = 'air'; v.addScaledVector(n, 3); if (!this.wallHit && v.y > 4) v.y += 4; } } return;
    } else { // trên không
      v.y -= (v.y < 0 ? 21 : 23) * h; if (look.y < -.35 && f > 0) v.y -= 20 * h; const hs = Math.hypot(v.x, v.z); if (w.lengthSq() > 0) { const al = v.x * w.x + v.z * w.z; const k = clamp((24 - al) * 1.6, 0, 26) * h; v.x += w.x * k; v.z += w.z * k; if (hs > 10) this.steer(w, 1.5 * h); } if (v.y < -36) v.y += (-36 - v.y) * 1.8 * h; const sp = v.length(); if (sp > 42) v.multiplyScalar(1 - (sp - 42) * .03 * h); const dr = Math.exp(-.05 * h); v.x *= dr; v.z *= dr; this.airT += h;
      for (const t of this.g.giants.targets) if (this.atk > 0 && !t.dead && t.world.distanceToSquared(this.center()) < (t.r + 3) ** 2) { this.strike(t); return; }
    }
    p.addScaledVector(v, h); this.collide(h, w, f);
  }

  steer(dir, a) { const v = this.vel, hs = Math.hypot(v.x, v.z); if (hs < 1) return; const c = Math.atan2(v.x, v.z), d = angDiff(c, Math.atan2(dir.x, dir.z)); if (Math.abs(d) > 2.3) return; const n = c + clamp(d, -a, a); v.x = Math.sin(n) * hs; v.z = Math.cos(n) * hs; }

  strike(t) { // chém trúng lõi
    const v = this.vel, sp = v.length(); this.cables[this.hand].release(); this.state = 'air'; this.target = null; if (this.atk <= 0) { this.slashN++; this.model.slash(this.slashN); this.g.trail.begin(this.slashN); this.g.audio.slash(sp); } this.atk = 0; this.cd = .10; this.g.onStrike(this, t, sp); this.sinceHit = 0; this.inv = Math.max(this.inv, .55); const k = this.tmp[2].set(v.x, 0, v.z), l = k.length() || 1; v.set((k.x / l) * Math.max(14, l * .42), 17, (k.z / l) * Math.max(14, l * .42));
    if (t.giant) { const G = t.giant, x = this.pos.x - G.pos.x, z = this.pos.z - G.pos.z, d = Math.hypot(x, z) || 1, nx = x / d, nz = z / d, vn = v.x * nx + v.z * nz; if (vn < 9) { v.x += nx * (9 - vn); v.z += nz * (9 - vn); } } // đạp vào thân đá bật ngược ra, không xuyên qua người nó
    this.gas = Math.min(100, this.gas + 30); this.noHook = .12; }

  collide(h, w, f, soft = false) {
    const p = this.pos, v = this.vel, c = this.tmp[3]; let ground = false; const fast = Math.hypot(v.x, v.z);
    const land = (vy) => { ground = true; if (this.state === 'air' || this.state === 'swing' || this.state === 'wall') { if (this.state === 'swing') { if (vy > -9) { v.y = Math.max(v.y, 0); return; } this.release(false); } if (this.vel.y > 2 && this.jumpT > 0) return; this.state = 'ground'; this.airT = 0; const imp = -vy; if (imp > 9) this.g.onLand(this, imp); if (fast > 21 || imp > 26) { this.slideT = .55 + Math.min(.5, fast / 90); if (imp > 26 && fast > 12) this.model.somersault(1); } } };
    for (const y of [R, H + .35]) { c.set(p.x, p.y + y, p.z); const bx = c.x, by = c.y, bz = c.z; this.col.resolve(c, R, (nx, ny, nz, b) => { const vn = v.x * nx + v.y * ny + v.z * nz; if (ny > .55) { const vy = v.y; if (vn < 0) { v.x -= nx * vn; v.y -= ny * vn; v.z -= nz * vn; } land(vy); return; } if (vn < 0) { v.x -= nx * vn; v.y -= ny * vn; v.z -= nz * vn; if (Math.abs(ny) < .35 && !soft) { this.wallHit = true; if (this.state === 'air' || this.state === 'swing') { const into = -vn; if ((fast > 9 || into > 8) && f > 0 && p.y > 2.5 && this.jumpT <= 0 && b.y1 - p.y > 1) { if (this.state === 'swing') this.release(false); this.state = 'wall'; this.wallT = 0; this.wallN = (this.wallN || new V()).set(nx, 0, nz).normalize(); v.y = Math.max(v.y * .6, 0) + into * .62 + 3; this.g.onWall(this, into); } } } } else if (Math.abs(ny) < .35) this.wallHit = true; }); p.x += c.x - bx; p.y += c.y - by; p.z += c.z - bz; }
    if (p.y <= 0) { p.y = 0; const vy = v.y; if (v.y < 0) v.y = 0; land(vy); }
    if (ground) this.coyote = .09;
    if (this.state === 'ground' && !ground) { this.coyote -= h; if (this.coyote <= 0) { const q = this.floorUnder(p.x, p.z, p.y + .6); if (p.y - q < .55 && v.y <= 0) { p.y = Math.max(q, p.y - 9 * h); } else { this.state = 'air'; if (v.y < 0) v.y = Math.max(v.y, -2); } } }
  }
}
