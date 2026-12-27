// Máy quay bám theo. Mặc định "Êm": chân trời luôn phẳng, góc nhìn gần như cố định, không tự rung.
// Sức nặng của cú đu thể hiện bằng nhân vật trĩu xuống / nổi lên trong khung hình, không phải bằng lắc máy quay.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, noise3, angDiff } from '../core/util.js';
const V = THREE.Vector3;
// roll: nghiêng theo cú đu, wide: góc nhìn nở thêm khi nhanh, shake: rung va chạm, kick: giật góc nhìn, wind: rung gió, turn: tốc độ tự xoay tối đa (rad/s), blur: nhoè chuyển động, fx: vệt gió + viền màu
export const CAM = {
  em: { roll: 0, wide: 3, shake: .10, kick: 0, wind: 0, turn: .42, dist: 7.4, blur: 0, fx: .35 },
  vua: { roll: .22, wide: 8, shake: .4, kick: .35, wind: 0, turn: .75, dist: 6.6, blur: .45, fx: .7 },
  manh: { roll: .8, wide: 17, shake: 1, kick: .9, wind: 1, turn: 1.3, dist: 5.4, blur: 1, fx: 1 },
};
const WX = 8, WY = 7.5; // độ cứng lò xo ngang / dọc: dọc mềm hơn để cú nhún của dây được lọc bớt
export class ChaseCam {
  constructor(cam, col) { this.c = cam; this.col = col; this.yaw = Math.PI; this.pitch = -.08; this.pos = new V(); this.tgt = new V(); this.cv = new V(); this.lt = new V(); this.look = new V(0, 0, -1); this.dist = 7; this.roll = 0; this.fovBase = 64; this.fov = 64; this.trauma = 0; this.kickV = 0; this.kickX = 0; this.idle = 0; this.init = false; this.t = 0; this.yr = 0; this.cut = 12; this.mode = 'em'; }
  get m() { return CAM[this.mode] || CAM.em; }
  kick(k) { this.kickV += k * 60 * this.m.kick; }
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  aim(inp) { const s = .00215 * inp.sens; if (inp.mx || inp.my) this.idle = 0; this.yaw -= inp.mx * s; this.pitch = clamp(this.pitch - inp.my * s * (inp.invert ? -1 : 1), -1.35, 1.25); this.face(); }
  face() { const c = Math.cos(this.pitch); this.look.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); }
  update(p, dt, rdt) {
    this.t += rdt; this.idle += rdt; const M = this.m, v = p.vel, sp = v.length(), hs = Math.hypot(v.x, v.z), T = this._t ||= new V(); T.set(p.pos.x, p.pos.y + 1.45, p.pos.z);
    if (!this.init || T.distanceToSquared(this.lt) > 400) { this.tgt.copy(T); this.lt.copy(T); this.cv.copy(v); this.init = true; this.cut = 12; this.yr = 0; }
    // thả chuột một lúc thì máy quay từ từ quay về hướng bay, luôn có trần tốc độ và vào/ra êm
    let yw = 0; if (this.idle > 1.6 && hs > 12) { const d = angDiff(this.yaw, Math.atan2(v.x, v.z)), a = Math.abs(d); if (a > .10 && a < 2.4) yw = Math.sign(d) * Math.min(M.turn, (a - .10) * .9); this.pitch += clamp(-.10 - this.pitch, -.09, .09) * Math.min(1, rdt * 1.2); }
    this.yr = damp(this.yr, yw, this.idle < .1 ? 12 : 2.4, rdt); this.yaw += this.yr * dt; this.face();
    // lò xo tắt dần tới hạn đuổi theo cả vị trí lẫn vận tốc: bay đều thì không trễ, đổi hướng gấp thì máy quay vẫn lượn mềm
    if (dt > 1e-5) { const n = Math.max(1, Math.ceil(dt / .006)), h = dt / n, x0 = this.lt.x, y0 = this.lt.y, z0 = this.lt.z, dx = (T.x - x0) / dt, dy = (T.y - y0) / dt, dz = (T.z - z0) / dt, c = this.cv, g = this.tgt; for (let i = 1; i <= n; i++) { const k = i * h; c.x += (WX * WX * (x0 + dx * k - g.x) + 2 * WX * (v.x - c.x)) * h; c.y += (WY * WY * (y0 + dy * k - g.y) + 2 * WY * (v.y - c.y)) * h; c.z += (WX * WX * (z0 + dz * k - g.z) + 2 * WX * (v.z - c.z)) * h; g.addScaledVector(c, h); } this.lt.copy(T); const e = g.distanceTo(T); if (e > 2.3) g.lerp(T, (1 - 2.3 / e) * (1 - Math.exp(-9 * dt))); }
    const s = smooth(12, 52, sp); this.dist = damp(this.dist, M.dist + s * .9 + (p.state === 'zip' ? .8 : 0), 1.8, dt); this.kickV += (-this.kickX * 160 - this.kickV * 17) * rdt; this.kickX += this.kickV * rdt; this.fov = damp(this.fov, this.fovBase + s * M.wide + (p.boosting ? M.wide * .3 : 0), 1.8, dt);
    const right = this._r ||= new V(); right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); let rt = 0; if (M.roll) { rt = clamp(v.dot(right) * .0045, -.10, .10); if (p.state === 'swing') rt += clamp(p.anchor.clone().sub(p.pos).normalize().dot(right) * .20, -.18, .18) * smooth(8, 36, sp); if (p.state === 'wall') rt = clamp(-p.wallN.dot(right) * .26, -.26, .26); } this.roll = damp(this.roll, rt * M.roll, 3, dt);
    const L = this.look, D = this.dist, c = this.pos; c.set(this.tgt.x - L.x * D, this.tgt.y - L.y * D + .7, this.tgt.z - L.z * D).addScaledVector(right, .35);
    this.clear(c, right, v, dt); if (c.y < .5) c.y = .5;
    this.trauma = Math.max(0, this.trauma - rdt * 1.7); const q = this.trauma * this.trauma * M.shake, wind = M.wind * smooth(30, 62, sp) * .10, tt = this.t, n = (i, f) => (noise3(tt * f, i * 7.3, 1.5) - .5) * 2;
    this.c.position.copy(c); if (q + wind > 1e-4) { this.c.position.x += n(1, 19) * q * .55 + n(4, 11) * wind * .35; this.c.position.y += n(2, 21) * q * .55 + n(5, 12) * wind * .35; } this.c.fov = this.fov + this.kickX * 5; this.c.updateProjectionMatrix();
    const at = this._a ||= new V(); at.copy(c).addScaledVector(L, 30); this.c.up.set(0, 1, 0); this.c.lookAt(at); if (M.roll) this.c.rotateZ(this.roll + (n(3, 17) * q * .07 + n(6, 9) * wind * .035)); this.c.updateMatrixWorld();
  }
  /** Tránh tường: dò cả vị trí sắp tới và hai bên để thu máy quay vào từ từ. Không bao giờ nhảy cóc: lỡ lọt vào trong nhà vài khung thì tường nhìn từ trong ra vốn trong suốt, vẫn thấy nhân vật. */
  clear(c, right, v, dt) {
    const g = this.tgt, o = this._o ||= new V(), h = this._h ||= {}, r = (x, y, z, ex, ey, ez) => { const dx = ex - x, dy = ey - y, dz = ez - z, l = Math.hypot(dx, dy, dz) || 1, q = this.col.ray(x, y, z, dx / l, dy / l, dz / l, l + .5, h); return q ? Math.max(1.2, q.t - .5) : 99; };
    o.subVectors(c, g); const l = o.length(), now = r(g.x, g.y, g.z, c.x, c.y, c.z); let want = Math.min(now, l);
    for (const t of [.12, .26]) { const x = g.x + v.x * t, y = g.y + v.y * t, z = g.z + v.z * t; want = Math.min(want, r(x, y, z, x + o.x, y + o.y, z + o.z) + t * 5); } for (const s of [-1, 1]) want = Math.min(want, r(g.x, g.y, g.z, c.x + right.x * s * 1.1, c.y, c.z + right.z * s * 1.1) + 1);
    want = Math.max(1.6, want); this.cut = Math.min(this.cut, l); const e = want - this.cut, sp = e < 0 ? Math.max(e * 9, -24) : e * 1.6; this.cs = damp(this.cs || 0, sp, 16, dt); this.cut = clamp(this.cut + this.cs * dt, 1.6, 12); if (this.cut < l) c.copy(g).addScaledVector(o, this.cut / l);
  }
}
