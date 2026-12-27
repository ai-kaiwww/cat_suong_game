// Thợ săn sương: thân hình nặn bằng SDF, khung xương, hoạt ảnh thủ tục bằng lò xo, áo choàng và dải lụa mô phỏng vải.
import * as THREE from 'three';
import { std } from '../core/gfx.js';
import { sculpt } from './sdf.js';
import { KitBuf, K } from '../world/builder.js';
import { kitMaterial } from '../world/materials.js';
import { clamp, damp, lerp, smooth, noise3, TAU } from '../core/util.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const B = { hips: 0, spine: 1, chest: 2, neck: 3, uaL: 4, faL: 5, haL: 6, uaR: 7, faR: 8, haR: 9, thL: 10, shL: 11, ftL: 12, thR: 13, shR: 14, ftR: 15 };
const NAMES = Object.keys(B), A = 0.72; // góc dang tay lúc nặn
const TEAL = [.040, .150, .160], TEAL2 = [.060, .215, .215], PANT = [.150, .118, .096], LEATH = [.150, .078, .044], SKIN = [.55, .33, .22], SASH = [.70, .20, .035], DARK = [.030, .030, .036];

export class Hunter {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root); this.bones = NAMES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; }); const b = this.bones, S = (i, p, x, y, z) => { b[i].position.set(x, y, z); if (p >= 0) b[p].add(b[i]); };
    S(0, -1, 0, .95, 0); S(1, 0, 0, .13, 0); S(2, 1, 0, .20, 0); S(3, 2, 0, .23, .0);
    for (const [s, u, f, h] of [[1, 4, 5, 6], [-1, 7, 8, 9]]) { S(u, 2, s * .185, .155, 0); S(f, u, 0, -.29, 0); S(h, f, 0, -.26, 0); b[u].rotation.z = s * A; }
    for (const [s, t, k, f] of [[1, 10, 11, 12], [-1, 13, 14, 15]]) { S(t, 0, s * .098, -.03, 0); S(k, t, 0, -.43, 0); S(f, k, 0, -.41, 0); }
    this.root.add(b[0]); this.root.updateMatrixWorld(true);
    const W = (i, x, y, z) => new V(x, y, z).applyMatrix4(b[i].matrixWorld).toArray(), P = [], c = (i, a, d, ra, rb, col, o = {}) => P.push({ a: W(i, ...a), b: W(i, ...d), ra, rb, bone: i, col, ...o });
    c(0, [-.05, -.01, 0], [.05, -.01, 0], .115, .115, PANT, { sq: [1.12, 1, .92] }); c(1, [0, -.05, 0], [0, .10, 0], .124, .130, TEAL, { sq: [1.12, 1, .84] }); c(2, [0, -.05, .005], [0, .09, 0], .135, .150, TEAL, { sq: [1.20, 1, .84], k: .06 }); c(2, [-.14, .15, -.01], [.14, .15, -.01], .076, .076, TEAL2, { k: .07 });
    c(3, [0, -.03, 0], [0, .06, .01], .055, .052, DARK); c(3, [0, .135, .012], [0, .165, .012], .098, .102, DARK, { sq: [.92, 1.08, 1.02] }); c(3, [0, .085, .045], [0, .10, .05], .058, .062, LEATH, { rough: .5, bias: -.012 }); // mặt nạ da
    c(3, [0, .145, -.012], [0, .165, -.035], .112, .108, TEAL2, { sq: [.94, 1.04, 1.04], bias: .016 }); c(3, [0, .03, -.06], [0, .14, -.08], .088, .092, TEAL2, { k: .05 }); c(3, [0, -.02, -.03], [0, .0, -.03], .118, .10, SASH, { sq: [1.1, .72, 1.05], k: .03 }); // mũ trùm + khăn quấn
    for (const [s, u, f, h] of [[1, 4, 5, 6], [-1, 7, 8, 9]]) { c(u, [0, 0, 0], [0, -.13, 0], .079, .074, TEAL2, { k: .06 }); c(u, [0, -.12, 0], [0, -.27, 0], .074, .066, TEAL); c(f, [0, -.02, 0], [0, -.12, .002], .052, .053, LEATH, { rough: .55 }); c(f, [0, -.12, 0], [0, -.25, 0], .052, .040, LEATH, { rough: .55 }); c(h, [0, -.01, 0], [0, -.075, .006], .036, .034, DARK, { sq: [.8, 1, 1.15] }); c(h, [0, -.07, .012], [0, -.115, .03], .026, .018, DARK); c(h, [-s * .02, -.03, .03], [-s * .03, -.075, .05], .015, .013, DARK); }
    for (const [s, t, k, f] of [[1, 10, 11, 12], [-1, 13, 14, 15]]) { c(t, [0, .0, 0], [0, -.20, .000], .108, .100, PANT, { k: .05 }); c(t, [0, -.20, .000], [0, -.42, .000], .100, .084, PANT); c(k, [0, 0, .000], [0, -.095, -.008], .083, .080, PANT, { k: .02 }); c(k, [0, -.13, -.008], [0, -.36, 0], .070, .050, LEATH, { rough: .5 }); c(k, [0, -.150, -.008], [0, -.165, -.008], .078, .078, LEATH, { rough: .5, k: .010 }); c(f, [0, -.02, -.02], [0, -.045, .10], .050, .043, LEATH, { rough: .5, k: .05 }); c(f, [0, -.055, .10], [0, -.055, .155], .038, .032, LEATH, { rough: .5 }); c(f, [0, -.055, -.030], [0, -.055, .02], .040, .040, LEATH, { rough: .5, k: .06 }); }
    const wr = (p) => { const y = p[1], ax = Math.abs(p[0]), k = y < .37 ? .0012 : y < .95 ? .011 : y < 1.44 ? (ax > .40 ? .0012 : .0085) : .0010; const f = 1 - Math.abs(noise3(p[0] * 10 + 7, y * 21 + ax * 16, p[2] * 10) * 2 - 1); return -(f * f - .35) * k; }; // nếp vải chéo, da và mặt nạ thì gần như phẳng
    const g = sculpt(P, [-.72, -.02, -.24], [.72, 1.96, .28], .0140, wr, [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]);
    this.mat = std({ vertexColors: true, roughness: .8 }, { key: 'hunter', vPars: 'attribute float aR; varying float vR; varying vec3 vBp;', vBegin: 'vR=aR; vBp=position;', fPars: 'varying float vR; varying vec3 vBp; uniform float uHit;', uniforms: { uHit: (this.uHit = { value: 0 }) },
      fColor: `{ vec4 n=texture2D(uNoise,vBp.xy*1.7+vBp.z*1.3), m=texture2D(uNoise,vBp.xy*6.+vBp.z*4.); diffuseColor.rgb*=(.7+.55*n.r)*(.82+.36*m.b); if(vR>.7){ vec2 w=vBp.xy*900.; float fw=clamp(1.2-max(fwidth(w.x),fwidth(w.y))*.5,0.,1.); diffuseColor.rgb*=.96+.10*fw*sin(w.x)*sin(w.y); } else diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+.004,smoothstep(.45,.85,m.r)*.5); }`,
      fRough: 'roughnessFactor=vR;', fEmis: `{ float f=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.2); totalEmissiveRadiance+=(vec3(1.,.55,.22)*max(dot(inverseTransformDirection(normal,viewMatrix),SUN)*.6+.5,0.)*.42+vec3(.10,.26,.34)*.35)*f+vec3(1.2,.12,.05)*uHit; }` });
    const sk = (this.mesh = new THREE.SkinnedMesh(g, this.mat)); sk.castShadow = sk.receiveShadow = true; sk.frustumCulled = false; this.root.add(sk); sk.bind(new THREE.Skeleton(b));
    this.gear(); this.cloth();
    this.a = new Float32Array(48); this.av = new Float32Array(48); this.t = new Float32Array(48); this.quat = new Q(); this.flip = 0; this.flipT = -1; this.phase = 0; this.slashT = 9; this.slashN = 0; this.aimW = [0, 0]; this.aimP = [new V(), new V()]; this.state = 'air'; this.bladeOut = 0; this.up = new V(0, 1, 0); this.fw = new V(0, 0, 1);
    this.handW = [new V(), new V()]; this.tipW = new V(); this.hiltW = new V(); this.boilW = new V();
  }

  gear() {
    const km = kitMaterial({ double: true }), add = (i, fn) => { const k = new KitBuf(); fn(k); const m = new THREE.Mesh(k.build(), km); m.castShadow = true; m.frustumCulled = false; this.bones[i].add(m); return m; }, br = [.86, .55, .20], st = [.42, .43, .45], le = [.17, .08, .04], W = [1, 1, 1];
    // bầu hơi nước sau lưng
    add(2, (k) => {
      for (const s of [-1, 1]) { k.lathe(s * .075, -.17, -.205, [[0, 0], [.040, .005], [.060, .03], [.062, .06], [.062, .26], [.058, .29], [.036, .325], [.016, .335], [.016, .37], [.026, .375], [.026, .395], [0, .40]], br, K.brass, 16); for (const y of [-.06, .07]) k.lathe(s * .075, y, -.205, [[.063, -.012], [.068, -.008], [.068, .008], [.063, .012]], [.12, .12, .13], K.metal, 16); k.tube([s * .075, .10, -.255], [s * .15, .17, -.10], .010, [.30, .14, .07], K.brass, 6); }
      k.box(0, -.10, -.15, .20, .24, .035, le, K.stone); k.lathe(0, .015, -.262, [[.0, -.0], [.036, .0], [.036, .012]], br, K.brass, 14); k.box(0, -.04, -.235, .055, .11, .05, [.10, .10, .11], K.metal); k.box(0, -.022, -.262, .022, .07, .008, [1, .52, .16], K.glow); k.tube([-.075, .16, -.205], [.075, .16, -.205], .012, br, K.brass, 6);
      for (const s of [-1, 1]) { k.tube([s * .115, -.09, -.13], [s * .135, .02, .105], .013, le, K.stone, 5); k.tube([s * .135, .02, .105], [s * .10, .165, .10], .014, le, K.stone, 5); k.tube([s * .10, .165, .10], [s * .09, .20, -.09], .014, le, K.stone, 5); } k.lathe(0, .04, .125, [[0, 0], [.022, .002], [.022, .02]], br, K.brass, 10); k.tube([-.13, .03, .105], [.13, .03, .105], .011, le, K.stone, 5);
    });
    // miếng giáp vai trái
    add(4, (k) => { for (let i = 0; i < 3; i++) k.lathe(.012, -.10 + i * .045, 0, [[.090 - i * .006, 0], [.094 - i * .008, .012], [.074 - i * .010, .052], [.05 - i * .01, .066]], i === 2 ? br : [.50, .36, .20], i === 2 ? K.brass : K.metal, 14, 1, 1.02); });
    // găng phóng móc hai tay
    for (const i of [5, 8]) add(i, (k) => { const s = i === 5 ? 1 : -1; k.lathe(0, -.235, 0, [[.050, 0], [.054, .01], [.058, .15], [.053, .165]], [.09, .09, .10], K.metal, 14); k.box(s * .052, -.235, 0, .040, .17, .060, br, K.brass); k.tube([s * .066, -.29, 0], [s * .066, -.07, 0], .016, st, K.metal, 10); k.lathe(s * .066, -.315, 0, [[0, 0], [.012, .0], [.020, .02], [.020, .03]], [1, .5, .15], K.glow, 8); k.lathe(0, -.225, 0, [[.059, 0], [.062, .008], [.059, .016]], br, K.brass, 14); k.lathe(0, -.10, 0, [[.0595, 0], [.063, .008], [.0595, .016]], br, K.brass, 14); });
    for (const i of [11, 14]) add(i, (k) => { k.lathe(0, -.03, .025, [[.030, -.055], [.054, -.02], [.052, .03], [.02, .062]], [.45, .32, .18], K.metal, 12, 1, .9); });
    for (const i of [12, 15]) add(i, (k) => { k.box(0, -.100, .100, .082, .020, .135, [.05, .035, .028], K.stone); k.box(0, -.100, -.022, .072, .034, .078, [.05, .035, .028], K.stone); k.lathe(0, .052, -.004, [[.064, 0], [.069, .006], [.069, .020], [.064, .026]], le, K.stone, 14); k.box(.0, .060, .068, .030, .022, .012, br, K.brass); });
    add(0, (k) => { k.lathe(0, .035, 0, [[.138, 0], [.143, .006], [.143, .044], [.138, .05]], le, K.stone, 20, 1, .84); k.box(0, .03, .118, .06, .058, .014, br, K.brass); for (const s of [-1, 1]) { k.box(s * .135, -.03, .02, .05, .085, .08, [.15, .075, .04], K.stone); k.box(s * .135, .045, .02, .056, .02, .086, br, K.brass); } k.box(-.07, -.03, -.115, .075, .08, .045, [.15, .075, .04], K.stone); });
    // nón lá bọc đồng: dáng nhận ra ngay từ sau lưng
    this.hat = add(3, (k) => {
      const lf = [.66, .52, .27], ld = [.40, .27, .12], R = .325, H = .205, y0 = .150, rad = (t) => R * (1 - t), hy = (t) => y0 + H * (t * .90 + t * t * .10), N = 9;
      const pr = []; for (let i = 0; i <= N; i++) { const t = i / N * .94; pr.push([rad(t), hy(t) - y0]); } k.lathe(0, y0, -.012, pr, lf, K.wood, 40);
      for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, c = Math.cos(a), q = Math.sin(a); k.tube([c * rad(.02), hy(.02) + .001, q * rad(.02) - .012], [c * rad(.90), hy(.90) + .001, q * rad(.90) - .012], .0028, i % 2 ? ld : [.78, .62, .34], K.wood, 4); }
      for (const t of [.20, .40, .58, .74]) k.lathe(0, hy(t), -.012, [[rad(t) + .001, -.004], [rad(t) + .005, 0], [rad(t) - .003, .004]], ld, K.wood, 40);
      k.lathe(0, y0, -.012, [[R - .006, -.008], [R + .006, -.007], [R + .007, .003], [R - .008, .007]], br, K.brass, 40); k.lathe(0, hy(.80), -.012, [[rad(.80) + .003, -.004], [rad(.84) + .004, .008], [.022, .050], [.008, .078], [.010, .086], [0, .10]], br, K.brass, 18);
      for (const s of [-1, 1]) k.tube([s * .16, y0 + .055, .0], [s * .085, .045, .045], .006, le, K.stone, 5);
    });
    add(3, (k) => { k.box(0, .128, .105, .115, .020, .022, [1, .50, .15], K.glow); k.box(0, .118, .100, .135, .040, .020, [.10, .10, .11], K.metal); for (const s of [-1, 1]) k.lathe(s * .036, .07, .102, [[0, -.018], [.018, -.016], [.018, .016], [0, .018]], br, K.brass, 10); });
    // đại đao lưỡi cong, cạnh sắc phát sáng
    const sh = [[.0, .0], [.030, .10], [.036, .35], [.030, .60], [.034, .85], [.062, 1.06], [.075, 1.16], [.030, 1.34]], n = sh.length, kb = new KitBuf(), ed = new KitBuf(), cz = (i) => -.10 * Math.pow(sh[i][1] / 1.34, 2) + .03, wd = (i) => [.030, .052, .060, .060, .068, .086, .080, .004][i];
    for (let i = 0; i < n - 1; i++) { const p = (j, u, w) => [w, sh[j][1], cz(j) + u * wd(j)]; for (const s of [1, -1]) { const q = (a, b, c, d, bf, col, kd) => (s > 0 ? bf.quad(a, b, c, d, col, kd) : bf.quad(d, c, b, a, col, kd)); q(p(i, -.7, s * .008), p(i, .45, s * .009), p(i + 1, .45, s * .009), p(i + 1, -.7, s * .008), kb, [.34, .36, .40], K.metal); q(p(i, .45, s * .009), p(i, .86, s * .003), p(i + 1, .86, s * .003), p(i + 1, .45, s * .009), kb, [.72, .74, .78], K.brass); q(p(i, .84, s * .0035), p(i, 1.0, 0), p(i + 1, 1.0, 0), p(i + 1, .84, s * .0035), ed, W, 0); } kb.quad(p(i, -.7, -.008), p(i, -.7, .008), p(i + 1, -.7, .008), p(i + 1, -.7, -.008), [.25, .26, .29], K.metal); }
    kb.box(0, -.022, .02, .035, .026, .17, br, K.brass); kb.lathe(0, -.29, .015, [[.0, -.03], [.024, -.022], [.024, .0], [.015, .01], [.017, .14], [.015, .27]], le, K.wood, 10); kb.lathe(0, -.315, .015, [[0, -.02], [.026, -.01], [.026, .012], [0, .02]], br, K.brass, 10); for (const y of [.10, .22, .34]) kb.lathe(0, y, -.012, [[.0, 0], [.012, .001], [.012, .003]], br, K.brass, 8);
    this.blade = new THREE.Group(); const m1 = new THREE.Mesh(kb.build(), km); m1.castShadow = true; m1.frustumCulled = false; this.edgeU = { value: 1 };
    const m2 = new THREE.Mesh(ed.build(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uK: this.edgeU }, vertexShader: 'varying float vy; void main(){ vy=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vy; uniform float uK; void main(){ gl_FragColor=vec4(mix(vec3(1.,.42,.08),vec3(1.,.78,.36),clamp(uK*.4,0.,1.))*(.9+uK*2.6)*smoothstep(-.02,.2,vy),1.); }' })); m2.frustumCulled = false; this.blade.add(m1, m2);
    this.blade.position.set(0, -.075, .02); this.blade.rotation.set(Math.PI / 2 + .25, 0, 0); this.bones[9].add(this.blade);
  }

  cloth() { // hai dải lụa dài + tà áo choàng sau lưng
    this.strips = [];
    const mk = (bone, off, n, len, w0, w1, col, side, stiff, out) => { const g = new THREE.BufferGeometry(), N = (n + 1) * 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); const uv = new Float32Array(N * 2), id = []; for (let i = 0; i <= n; i++) for (let j = 0; j < 3; j++) { uv[(i * 3 + j) * 2] = j / 2; uv[(i * 3 + j) * 2 + 1] = i / n; } for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; id.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(id);
      const m = new THREE.Mesh(g, this.silk(col)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); this.strips.push({ bone, off: new V(...off), n, seg: len / n, w0, w1, g, m, side: new V(...side), stiff, out: new V(...(out || [0, 0, -1])).normalize(), p: Array.from({ length: n + 1 }, () => new V()), o: Array.from({ length: n + 1 }, () => new V()), sd: new V(1, 0, 0), init: false }); };
    mk(3, [.050, -.015, -.115], 15, 1.62, .030, .062, [.92, .26, .035], [.9, .2, 0], 0); mk(3, [-.045, -.02, -.115], 13, 1.25, .028, .055, [.84, .20, .03], [.9, -.2, 0], 0);
    const co = [.034, .135, .140]; mk(0, [.082, .045, -.110], 9, .80, .088, .170, co, [1, 0, -.25], .12, [.25, 0, -1]); mk(0, [-.082, .045, -.110], 9, .80, .088, .170, co, [1, 0, .25], .12, [-.25, 0, -1]);
    mk(0, [.150, .045, .010], 8, .62, .085, .135, co, [0, 0, -1], .12, [1, 0, 0]); mk(0, [-.150, .045, .010], 8, .62, .085, .135, co, [0, 0, 1], .12, [-1, 0, 0]);
  }
  silk(c) { return std({ color: new THREE.Color(...c), side: THREE.DoubleSide, roughness: .62 }, { key: 'silk', vPars: 'varying vec2 vSu;', vBegin: 'vSu=uv;', fPars: 'varying vec2 vSu;', fColor: `{ float w=texture2D(uNoise,vSu*vec2(.6,2.4)).b; diffuseColor.rgb*=.72+.5*w; float e=smoothstep(.10,.06,min(vSu.x,1.-vSu.x)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.35+vec3(.20,.12,.03),e*.8); }`, fEmis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.10+.75*pow(max(dot(normalize(vCsW-cameraPosition),SUN),0.),3.));' }); }

  // ---------- tư thế ----------
  set(b, x = 0, y = 0, z = 0) { const i = B[b] * 3; this.t[i] = x; this.t[i + 1] = y; this.t[i + 2] = z; }
  pose(s, P, dt) {
    const T = this.t; T.fill(0); const sp = P.speed, t = P.time, lean = P.lean, br = Math.sin(t * 2.1) * .02; let k = 170, d = 20;
    const arms = (a, b, c, e, f = 0, g = 0) => { this.set('uaL', a, f, b); this.set('faL', -c); this.set('uaR', e ?? a, -f, -(g || b)); this.set('faR', -c); };
    if (s === 'ground') {
      const v = clamp(sp / 15), ph = this.phase, S = Math.sin(ph), C = Math.cos(ph), amp = lerp(.25, 1.08, v) * smooth(.4, 3, sp);
      if (sp < .6) { this.set('hips', 0, .28); this.set('chest', .05 + br, -.12); this.set('neck', -.04, -.16); arms(.05, .20, .28, -.02); this.set('thL', -.10, .1, .07); this.set('thR', .12, -.1, -.07); this.set('shL', .14); this.set('shR', .12); this.set('ftR', -.2); this.hipY = -.015 + br * .4; } else {
        this.set('hips', .10 + v * .16, S * .14 * v, -lean * .16); this.set('spine', .08 + v * .08, -S * .10); this.set('chest', .06 + v * .10, -S * .24 * v); this.set('neck', -.22 * v - .05, S * .16 * v);
        this.set('thL', -S * amp - .18 * v, 0, .03); this.set('thR', S * amp - .18 * v, 0, -.03); this.set('shL', Math.max(0, .22 + C * 1.05 * v + .35 * v)); this.set('shR', Math.max(0, .22 - C * 1.05 * v + .35 * v)); this.set('ftL', .18 * S); this.set('ftR', -.18 * S);
        this.set('uaL', S * .95 * v + .12, 0, .22); this.set('faL', -1.15 * v - .2 + S * .3); this.set('uaR', .55 * v - S * .35, 0, -.38); this.set('faR', -.55 * v); this.hipY = Math.abs(C) * .07 * v - .05 * v; }
    } else if (s === 'slide') { this.set('hips', -.55, .5); this.set('spine', .25); this.set('chest', .25, -.4); this.set('neck', .25, -.1); this.set('thL', -1.35, 0, .12); this.set('shL', .35); this.set('thR', -.65, 0, -.25); this.set('shR', 1.75); arms(.5, 1.0, .3, .9); this.hipY = -.52; k = 260; } else if (s === 'swing') {
      const u = P.swing; // -1 đang rơi xuống, 0 đáy, +1 vút lên
      const dn = clamp(-u), upw = clamp(u), sd = P.hand ? -1 : 1; this.set('hips', .10 - upw * .55 + dn * .25, 0, lean * .2); this.set('spine', .12 * dn - .18 * upw, sd * .10); this.set('chest', .05 - upw * .10, sd * .22); this.set('neck', -.15 - dn * .25 + upw * .25, -sd * .15);
      this.set('thL', lerp(.42, -1.15, upw) - dn * .1, 0, .10); this.set('thR', lerp(.18, -.62, upw) + dn * .25, 0, -.10); this.set('shL', .55 + dn * .55 + upw * .25); this.set('shR', .95 + dn * .25 + upw * .55); this.set('ftL', .55); this.set('ftR', .5);
      this.set('uaL', .75, 0, .75 + dn * .3); this.set('faL', -.35); this.set('uaR', .75, 0, -.75 - dn * .3); this.set('faR', -.35); k = 120; d = 15;
    } else if (s === 'zip' || s === 'lunge') { this.set('hips', .25, 0, 0); this.set('spine', .15); this.set('chest', .10, s === 'lunge' ? .75 : .2); this.set('neck', -.55, s === 'lunge' ? -.6 : -.1); this.set('thL', .25, 0, .06); this.set('thR', -.55, 0, -.05); this.set('shL', .5); this.set('shR', 1.35); this.set('ftL', .6); this.set('ftR', .6); this.set('uaL', -.6, 0, .5); this.set('faL', -.6); this.set('uaR', .9, 0, -1.25); this.set('faR', -.55); k = 300; d = 26; } else if (s === 'wall') { const S = Math.sin(this.phase), C = Math.cos(this.phase); this.set('hips', .15, S * .15); this.set('chest', .1, -S * .3); this.set('neck', -.35); this.set('thL', -S * 1.05 - .35); this.set('thR', S * 1.05 - .35); this.set('shL', .5 + C * .8); this.set('shR', .5 - C * .8); this.set('uaL', S * .9, 0, .4); this.set('faL', -1); this.set('uaR', .5 - S * .4, 0, -.5); this.set('faR', -.6); k = 260; } else if (s === 'hurt') { this.set('hips', -.4, t * 2 % 1); this.set('chest', -.5); arms(-1.2, 1.1, .3); this.set('thL', -.8, 0, .3); this.set('thR', .3, 0, -.3); this.set('shL', .8); this.set('shR', .9); } else { // trên không
      const f = clamp(-P.vy / 32), r = clamp(P.vy / 20), w = Math.sin(t * 3.1) * .06; // lao đầu khi rơi, ưỡn người khi bay lên
      this.set('hips', .12 + f * .3 - r * .08, 0, -lean * .35); this.set('spine', .05 - r * .12, lean * .15); this.set('chest', -.02 - r * .16 + f * .06, lean * .2); this.set('neck', -.25 - f * .55 + r * .1);
      this.set('thL', lerp(-.55, .22, f) - r * .35 + w, 0, .10 + f * .04); this.set('thR', lerp(.12, .30, f) + r * .22 - w, 0, -.10); this.set('shL', lerp(1.05, .28, f) + r * .3); this.set('shR', lerp(.70, .35, f)); this.set('ftL', .6); this.set('ftR', .65);
      this.set('uaL', lerp(-.15, 1.05, f) + w, 0, lerp(1.05, .42, f) + r * .3); this.set('faL', -.35 + f * .2); this.set('uaR', lerp(.25, 1.10, f) - w, 0, -lerp(.95, .40, f) - r * .2); this.set('faR', -.30); k = 95; d = 13.5; }
    // chém
    const q = this.slashT; if (q < .42) { const n = this.slashN % 3, w = smooth(0, .07, q), e = smooth(.05, .17, q), o = 1 - smooth(.27, .42, q), m = (i, v, z) => { T[i] = lerp(T[i], v, z ?? o); }; const h = B.uaR * 3, f = B.faR * 3, c = B.chest * 3, s2 = B.spine * 3;
      if (n === 0) { m(c + 1, lerp(1.05 * w, -1.15, e)); m(s2 + 1, lerp(.35 * w, -.5, e)); m(h, lerp(-1.1, -1.35, e)); m(h + 1, lerp(.6, -.9, e)); m(h + 2, lerp(-1.75, .75, e)); m(f, lerp(-.9, -.08, e)); } else if (n === 1) { m(c + 1, lerp(-1.0 * w, 1.15, e)); m(s2 + 1, lerp(-.4 * w, .5, e)); m(h, lerp(-1.6, -1.2, e)); m(h + 1, lerp(-.9, .4, e)); m(h + 2, lerp(.95, -1.75, e)); m(f, lerp(-.9, -.06, e)); } else { m(c, lerp(-.35 * w, .55, e)); m(h, lerp(-3.3, -.35, e)); m(h + 2, lerp(-.35, .1, e)); m(f, lerp(-1.1, -.05, e)); m(s2, lerp(-.2, .35, e)); } k = 900; d = 52; }
    const a = this.a, v = this.av, h = Math.min(dt, .033), st = Math.ceil(h / .006), hh = h / st; for (let r = 0; r < st; r++) for (let i = 0; i < 48; i++) { v[i] += ((T[i] - a[i]) * k - v[i] * d) * hh; a[i] += v[i] * hh; }
    for (let i = 0; i < 16; i++) this.bones[i].rotation.set(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
  }

  slash(n) { this.slashT = 0; this.slashN = n; }
  somersault(dir = 1) { this.flipT = 0; this.flipD = dir; }

  /** P: {state,pos,speed,vy,time,lean,swing,hand,up,fw,aimL,aimR} */
  update(P, dt) {
    this.slashT += dt; const st = P.state; if (st === 'ground' || st === 'wall') this.phase += dt * lerp(7, 12.5, clamp(P.speed / 18)) * (P.speed > .6 ? 1 : 0);
    this.hipT = 0; this.hipY = 0; this.pose(st, P, dt); this.hy = damp(this.hy ?? 0, this.hipY, 16, dt); this.bones[0].position.y = .95 + this.hy;
    // hướng thân
    const z = this._z ||= new V(), x = this._x ||= new V(), y = this._y ||= new V(), m = this._m ||= new THREE.Matrix4(), tq = this._q ||= new Q(); y.copy(P.up).normalize(); z.copy(P.fw).addScaledVector(y, -P.fw.dot(y)); if (z.lengthSq() < 1e-4) z.set(0, 0, 1).addScaledVector(y, -y.z); z.normalize(); x.crossVectors(y, z); m.makeBasis(x, y, z); tq.setFromRotationMatrix(m); this.quat.slerp(tq, 1 - Math.exp(-(st === 'lunge' ? 26 : 11) * dt));
    this.root.position.copy(P.pos); this.root.quaternion.copy(this.quat);
    if (this.flipT >= 0) { this.flipT += dt / .62; const f = smooth(0, 1, this.flipT); if (this.flipT >= 1) this.flipT = -1; else { tq.setFromAxisAngle(x.set(1, 0, 0), f * TAU * this.flipD); this.root.quaternion.multiply(tq); const c = this._c ||= new V(); c.set(0, .95, 0).applyQuaternion(this.quat); this.root.position.add(c); c.set(0, .95, 0).applyQuaternion(this.root.quaternion); this.root.position.sub(c); } }
    this.root.updateMatrixWorld(true);
    // tay vươn đúng về phía điểm móc
    for (let i = 0; i < 2; i++) { const tg = i ? P.aimR : P.aimL; this.aimW[i] = damp(this.aimW[i], tg ? 1 : 0, tg ? 26 : 9, dt); if (tg) this.aimP[i].copy(tg); const w = this.aimW[i]; if (w < .02) continue; const u = this.bones[i ? 7 : 4], f = this.bones[i ? 8 : 5], d = this._d ||= new V(); d.copy(this.aimP[i]); u.parent.worldToLocal(d); d.sub(u.position).normalize(); tq.setFromUnitVectors(x.set(0, -1, 0), d); u.quaternion.slerp(tq, w); f.rotation.x = lerp(f.rotation.x, -.12, w); u.updateMatrixWorld(true); }
    this.uHit.value = damp(this.uHit.value, 0, 6, dt); this.edgeU.value = damp(this.edgeU.value, this.slashT < .3 ? 3 : clamp(P.speed / 60), 14, dt);
    for (let i = 0; i < 2; i++) this.bones[i ? 9 : 6].getWorldPosition(this.handW[i]); this.blade.updateWorldMatrix(true, false); this.tipW.set(0, 1.34, -.07).applyMatrix4(this.blade.matrixWorld); this.hiltW.set(0, .25, .03).applyMatrix4(this.blade.matrixWorld); this.boilW.set(0, -.12, -.2).applyMatrix4(this.bones[2].matrixWorld);
    this.simCloth(P, dt);
  }

  simCloth(P, dt) {
    const w = this._w ||= new V(), e = this._e ||= new V(), sd = this._s ||= new V(), nn = this._n ||= new V(), c = this._cc ||= new V(), h = Math.min(dt, .033), t = P.time, back = this._b ||= new V();
    for (const s of this.strips) {
      w.copy(s.off).applyMatrix4(this.bones[s.bone].matrixWorld); if (!s.init || w.distanceToSquared(s.p[0]) > 400) { s.p.forEach((p, i) => { p.copy(w); p.y -= i * s.seg; s.o[i].copy(p); }); s.init = true; }
      s.p[0].copy(w); s.o[0].copy(w); sd.copy(s.side).transformDirection(this.bones[s.bone].matrixWorld); s.sd.lerp(sd, 1 - Math.exp(-14 * dt)).normalize(); this.bones[2].getWorldPosition(c); back.copy(s.out).applyQuaternion(this.root.quaternion);
      for (let i = 1; i <= s.n; i++) { const p = s.p[i], o = s.o[i], vx = (p.x - o.x) * .965, vy = (p.y - o.y) * .965, vz = (p.z - o.z) * .965; o.copy(p); const f = i / s.n, a = (6 + P.speed * 1.1) * f, q = t * (5 + P.speed * .16) - i * .75 + s.off.x * 30; p.x += vx + (-P.vel.x * 1.1 + Math.sin(q) * a * s.sd.x + Math.sin(q * .63) * a * .5) * h * h; p.y += vy + (-13 - P.vel.y * 1.1 + Math.cos(q * 1.17) * a * .75) * h * h; p.z += vz + (-P.vel.z * 1.1 + Math.sin(q + .8) * a * s.sd.z) * h * h; }
      for (let r = 0; r < 5; r++) for (let i = 1; i <= s.n; i++) { const a = s.p[i - 1], b = s.p[i]; e.subVectors(b, a); const l = e.length() || 1e-6, k = (l - s.seg) / l; if (i === 1) b.addScaledVector(e, -k); else { a.addScaledVector(e, k * .5); b.addScaledVector(e, -k * .5); } }
      for (let i = 2; i <= s.n; i++) { const a = s.p[i - 2], b = s.p[i - 1], p = s.p[i]; p.x += (b.x * 2 - a.x - p.x) * .16; p.y += (b.y * 2 - a.y - p.y) * .16; p.z += (b.z * 2 - a.z - p.z) * .16; } // chống gấp khúc
      s.p[0].copy(w); for (let i = 1; i <= s.n; i++) { const p = s.p[i]; e.subVectors(p, c); const l = e.length(); if (l < .26) p.addScaledVector(e, .26 / l - 1); const bk = e.dot(back), mn = .15 + .10 * (i / s.n); if (s.stiff && bk < mn) p.addScaledVector(back, (mn - bk) * .5); }
      const A = s.g.attributes.position, N = s.g.attributes.normal; for (let i = 0; i <= s.n; i++) { const p = s.p[i], q = s.p[Math.min(s.n, i + 1)], r = s.p[Math.max(0, i - 1)]; e.subVectors(q, r).normalize(); sd.copy(s.sd).addScaledVector(e, -s.sd.dot(e)); const tw = Math.sin(t * 3 - i * .5 + s.off.x * 20) * .35 * (i / s.n); nn.crossVectors(sd, e).normalize(); sd.addScaledVector(nn, tw).normalize(); nn.crossVectors(sd, e).normalize(); const f = i / s.n, wd = lerp(s.w0, s.w1, f) * (s.stiff ? 1 : f > .93 ? .55 : 1); for (let j = 0; j < 3; j++) { const u = j - 1, o = i * 3 + j, bl = u ? 0 : wd * .16; A.setXYZ(o, p.x + sd.x * wd * u + nn.x * bl, p.y + sd.y * wd * u + nn.y * bl, p.z + sd.z * wd * u + nn.z * bl); N.setXYZ(o, nn.x + sd.x * u * .5, nn.y + sd.y * u * .5, nn.z + sd.z * u * .5); } } A.needsUpdate = N.needsUpdate = true;
    }
  }
}
