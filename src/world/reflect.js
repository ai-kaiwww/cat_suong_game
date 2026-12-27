// Phản chiếu phẳng cho mặt vịnh và đường ướt.
import * as THREE from 'three';
export class Reflection {
  constructor() { this.u = { uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 1 } }; this.cam = new THREE.PerspectiveCamera(); this.scale = .42; this.plane = new THREE.Plane(); this.v = new THREE.Vector4(); this.q = new THREE.Vector4(); }
  resize(w, h) { w = Math.max(16, Math.round(w * this.scale)); h = Math.max(16, Math.round(h * this.scale)); if (this.rt?.width === w && this.rt?.height === h) return; this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.u.uRefl.value = this.rt.texture; }
  render(r, scene, cam, hide) {
    if (this.u.uReflOn.value < .5) return; const c = this.cam;
    const m = cam.matrixWorld.elements, p = new THREE.Vector3(m[12], -m[13], m[14]), f = new THREE.Vector3(-m[8], m[9], -m[10]), up = new THREE.Vector3(m[4], -m[5], m[6]);
    c.position.copy(p); c.up.copy(up).negate(); c.lookAt(f.add(p)); c.up.copy(up); // ảnh gương: lật trục đứng
    c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.u.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // cắt xiên tại mặt nước để vật dưới nước không lọt vào ảnh
    const pl = this.plane.set(new THREE.Vector3(0, 1, 0), .05).clone().applyMatrix4(c.matrixWorldInverse), v = this.v.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = c.projectionMatrix.elements, q = this.q;
    q.x = (Math.sign(v.x) + P[8]) / P[0]; q.y = (Math.sign(v.y) + P[9]) / P[5]; q.z = -1; q.w = (1 + P[10]) / P[14]; v.multiplyScalar(2 / v.dot(q)); P[2] = v.x; P[6] = v.y; P[10] = v.z + 1; P[14] = v.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const vis = hide.map((h) => h.visible); hide.forEach((h) => (h.visible = false)); const sa = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = sa; hide.forEach((h, i) => (h.visible = vis[i]));
  }
}
