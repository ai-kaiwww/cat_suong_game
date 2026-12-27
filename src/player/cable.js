// Dây móc: phóng xoắn lượn, căng thẳng khi đu, rung khi nhả. Vẽ bằng dải quay mặt về camera.
import * as THREE from 'three';
const N = 36;
export class Cable {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), t = new Float32Array((N + 1) * 2 * 2), id = []; this.posA = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3); this.tanA = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3);
    for (let i = 0; i <= N; i++) for (let s = 0; s < 2; s++) { t[(i * 2 + s) * 2] = i / N; t[(i * 2 + s) * 2 + 1] = s * 2 - 1; } for (let i = 0; i < N; i++) { const a = i * 2; id.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', this.posA); g.setAttribute('aT', this.tanA); g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); g.setIndex(id);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 1 }, uTen: { value: 0 }, uH: { value: 900 }, uTime: { value: 0 } },
      vertexShader: 'attribute vec3 aT; varying vec2 vUv; varying float vFade; uniform float uH; void main(){ vUv=uv; vec4 m=modelViewMatrix*vec4(position,1.); vec3 t=normalize(mat3(modelViewMatrix)*aT); vec3 s=normalize(cross(t,normalize(m.xyz))+1e-5); float px=-m.z/(uH*projectionMatrix[1][1]); float w=max(.011,px*1.1); vFade=min(1.,.011/w+.5); m.xyz+=s*w*uv.y*2.2; gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying vec2 vUv; varying float vFade; uniform float uK,uTen,uTime; void main(){ float a=abs(vUv.y); float core=smoothstep(.42,.18,a), glow=pow(1.-a,2.); float p=smoothstep(.12,0.,abs(fract(vUv.x*1.-uTime*2.4)-.5)); vec3 c=vec3(.92,.80,.62)*core*.75+vec3(1.,.46,.12)*glow*(.35+uTen*1.5+p*uTen*1.6); float al=max(core,glow*(.25+uTen*.35))*uK*vFade; gl_FragColor=vec4(c*al,al); }', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 70; this.mesh.visible = false; scene.add(this.mesh);
    const h = new THREE.ConeGeometry(.10, .34, 6); h.rotateX(-Math.PI / 2); this.hook = new THREE.Mesh(h, new THREE.ShaderMaterial({ vertexShader: 'varying float vz; void main(){ vz=position.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vz; void main(){ gl_FragColor=vec4(mix(vec3(.35,.22,.10),vec3(3.,1.5,.5),smoothstep(-.05,.17,vz)),1.); }' })); this.hook.visible = false; scene.add(this.hook);
    this.state = 0; this.t = 0; this.end = new THREE.Vector3(); this.tip = new THREE.Vector3(); this.seed = Math.random() * 9; this.vib = 0; this.sweet = 0; this.slack = 0; this.sag = 0;
  }
  fire(to, dur) { this.state = 1; this.t = 0; this.dur = dur; this.end.copy(to); this.mesh.visible = this.hook.visible = true; this.mat.uniforms.uK.value = 1; }
  attach() { if (this.state === 1) { this.state = 2; this.vib = 1; } }
  release() { if (this.state) { this.state = 3; this.t = 0; this.tip.copy(this.end); } }
  update(from, dt, time) {
    if (!this.state) return; this.t += dt; const wd = this.state === 2 ? Math.min(9, Math.sqrt(.375 * this.slack * from.distanceTo(this.end))) : 0; this.sag += (wd - this.sag) * Math.min(1, dt * 7); const sg = this.sag, u = this.mat.uniforms; u.uTime.value = time; let amp = 0, k = 1;
    if (this.state === 1) { k = Math.min(1, this.t / this.dur); this.tip.lerpVectors(from, this.end, k); amp = .5 * (1 - k * .55); u.uTen.value = .6; if (k >= 1) this.attach(); } else if (this.state === 2) { this.tip.copy(this.end); this.vib *= Math.exp(-dt * 7); amp = this.vib * .22; u.uTen.value = Math.min(1, .55 + this.vib) + this.sweet * 1.9; } else { const f = this.t / .26; if (f >= 1) { this.state = 0; this.mesh.visible = this.hook.visible = false; return; } this.tip.lerpVectors(this.end, from, f * f * .9); amp = .9 * f; u.uK.value = 1 - f; u.uTen.value = .4; }
    const a = this.posA.array, tt = this.tanA.array, dx = this.tip.x - from.x, dy = this.tip.y - from.y, dz = this.tip.z - from.z, L = Math.hypot(dx, dy, dz) || 1e-3; let sx = dz, sz = -dx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl; const ux = (dy * sz) / L, uy = (dz * sx - dx * sz) / L, uz = (-dy * sx) / L; let px, py, pz;
    for (let i = 0; i <= N; i++) { const f = i / N, e = Math.sin(f * Math.PI), q = f * (8 + L * .22) - time * 34 + this.seed, c = Math.cos(q) * amp * e, s = Math.sin(q) * amp * e, x = from.x + dx * f + sx * c + ux * s, y = from.y + dy * f + uy * s - 4 * f * (1 - f) * sg, z = from.z + dz * f + sz * c + uz * s; const o = i * 6; a[o] = a[o + 3] = x; a[o + 1] = a[o + 4] = y; a[o + 2] = a[o + 5] = z; if (i) { const p = (i - 1) * 6; tt[p] = tt[p + 3] = x - px; tt[p + 1] = tt[p + 4] = y - py; tt[p + 2] = tt[p + 5] = z - pz; if (i === N) for (let j = 0; j < 6; j++) tt[o + j] = tt[p + j]; } px = x; py = y; pz = z; }
    this.posA.needsUpdate = this.tanA.needsUpdate = true; this.hook.position.copy(this.tip); this.hook.lookAt(this.tip.x + dx, this.tip.y + dy, this.tip.z + dz);
  }
}
