// Bầu trời hoàng hôn, núi đá vôi giữa vịnh, và bản đồ môi trường để vật liệu phản chiếu.
import * as THREE from 'three';
import { GLSL_COMMON, U, std } from '../core/gfx.js';
import { Rng, fbm3, noise3, TAU } from '../core/util.js';

export const GLSL_SKY = /* glsl */`
vec3 csSky(vec3 rd,float detail){
  float y=max(rd.y,0.); float s=max(dot(rd,SUN),0.);
  vec3 zen=vec3(.050,.115,.235), mid=vec3(.20,.31,.44);
  vec3 c=mix(mid,zen,smoothstep(.08,.75,y));
  c+=vec3(1.,.42,.12)*pow(s,2.6)*.52*(1.-y*.6);
  // mây tầng: hai lớp trôi khác tốc độ, viền hắt nắng
  vec2 uv=rd.xz/(y+.16);
  vec2 w=uv*.055+vec2(uTime*.0011,0.);
  vec4 n1=texture2D(uNoise,w), n2=texture2D(uNoise,w*2.7+n1.rg*.012+vec2(-uTime*.0008,.3));
  float d=n1.r*.72+n2.r*.36;
  float n3=texture2D(uNoise,w*7.1+n2.rg*.01).b; d+=(n3-.5)*.16; float cov=smoothstep(.50,.74,d)*smoothstep(.015,.16,y);
  vec2 sd=normalize(SUN.xz)*.012;
  float d2=texture2D(uNoise,w+sd).r*.72+texture2D(uNoise,(w+sd)*2.7+n1.rg*.012+vec2(-uTime*.0008,.3)).r*.36;
  float lit=clamp((d-d2)*5.+.45,0.,1.);
  vec3 cc=mix(vec3(.15,.19,.29),vec3(1.15,.62,.36),lit*(.35+.65*pow(s*.5+.5,2.)));
  cc+=vec3(1.4,.75,.35)*pow(s,10.)*(1.-cov)*.9;
  c=mix(c,cc,cov*.82*detail);
  // ti mây mỏng trên cao
  float ci=texture2D(uNoise,uv*vec2(.02,.07)+.4).a; c+=vec3(.75,.42,.30)*smoothstep(.62,1.,ci)*.10*smoothstep(.12,.5,y)*detail;
  float disc=smoothstep(.99968,.99982,dot(rd,SUN));
  c+=vec3(1.,.66,.34)*(pow(s,1400.)*1.5+pow(s,160.)*.34)+vec3(18.,10.5,5.2)*disc*(1.-cov*.7);
  float hz=exp(-y*7.5); 
  return mix(c,csHaze(normalize(vec3(rd.x,0.,rd.z)+vec3(0.,y*.6,0.))),hz);
}
`;

export function buildSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uNoise: U.uNoise, uNoiseN: U.uNoiseN },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; ${GLSL_COMMON}${GLSL_SKY} void main(){ gl_FragColor=vec4(csSky(normalize(vD),1.),1.); }`,
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat);
  dome.frustumCulled = false; dome.renderOrder = 50; // vẽ sau cùng để khỏi tô chồng
  dome.name = 'sky';

  // Bản đồ môi trường: trời + mặt đất tối ấm bên dưới
  const envScene = new THREE.Scene();
  const envMat = new THREE.ShaderMaterial({
    uniforms: mat.uniforms, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; ${GLSL_COMMON}${GLSL_SKY} void main(){ vec3 d=normalize(vD); vec3 s=min(csSky(vec3(d.x,abs(d.y),d.z),1.),vec3(6.)); vec3 g=vec3(.075,.070,.078)+csHaze(d)*.16; gl_FragColor=vec4(mix(g,s,smoothstep(-.10,.03,d.y)),1.); }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), envMat));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0, 0.1, 50).texture;
  scene.environmentIntensity = 1.25;
  pm.dispose();
  scene.add(dome);
  return dome;
}

/** Quần thể núi đá vôi mọc lên từ mặt vịnh quanh thành phố. */
export function buildKarsts(scene) {
  const rng = new Rng(77);
  const geos = [];
  for (let n = 0; n < 8; n++) { // 0-3 bản gần, 4-7 bản xa ít tam giác
    const k = n % 4, A = n < 4 ? 60 : 32, Hn = n < 4 ? 34 : 18, g = new THREE.CylinderGeometry(1, 1, 1, A, Hn, false);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position, s = k * 13.7;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x), r0 = Math.hypot(x, z), ca = Math.cos(a), sa = Math.sin(a);
      // vách gần thẳng đứng, đỉnh nhọn lệch, nhiều gân dọc như núi đá vôi thật
      const prof = Math.pow(Math.max(1 - Math.pow(y, 2.6 + k * 0.7), 0), 0.56) * (1 - y * 0.18) + 0.01;
      const big = fbm3(ca * 1.6 + s, y * 1.9, sa * 1.6 + s, 4) - 0.47, rib = Math.abs(noise3(ca * 4.2 + s, y * 0.9, sa * 4.2) - 0.5) * 2, fine = fbm3(ca * 9 + s, y * 7, sa * 9, 3) - 0.45;
      const ledge = (Math.abs(noise3(s, y * 7, 0) - 0.5) - 0.2) * 0.14;
      const r = r0 * prof * (1 + big * 1.55 - rib * 0.42 * (1 - y * 0.6) + fine * 0.34 + ledge);
      const yy = y * (1 + (noise3(ca * r * 2.4 + s, 3, sa * r * 2.4) - 0.5) * 0.62 * y) + fine * 0.09 * y * Math.min(1, r * 4);
      p.setXYZ(i, ca * r + y * y * 0.12, yy, sa * r);
    }
    g.computeVertexNormals();
    const nn = g.attributes.normal; // hàn đường nối pháp tuyến
    for (let j = 0; j <= Hn; j++) { const a = j * (A + 1), b = a + A, x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1; nn.setXYZ(a, x / l, y / l, z / l); nn.setXYZ(b, x / l, y / l, z / l); }
    geos.push(g);
  }
  const mat = std({ roughness: 0.95 }, {
    key: 'karst', vPars: 'varying vec3 vKn;', vBegin: 'vKn=mat3(instanceMatrix)*normal;', fPars: 'varying vec3 vKn; vec2 csKb;', fNormal: 'normal=normalize(normal+(viewMatrix*vec4(csKb.x,csKb.y,csKb.x*.6-csKb.y*.6,0.)).xyz*.55);',
    fMap: /* glsl */`
      vec3 bl=abs(normalize(vKn)); bl/=bl.x+bl.y+bl.z;
      vec4 na=texture2D(uNoise,vCsW.zy*.011)*bl.x+texture2D(uNoise,vCsW.xz*.011)*bl.y+texture2D(uNoise,vCsW.xy*.011)*bl.z;
      vec4 nb=texture2D(uNoise,vCsW.zy*vec2(.05,.012))*bl.x+texture2D(uNoise,vCsW.xy*vec2(.05,.012))*bl.z+texture2D(uNoise,vCsW.xz*.04)*bl.y;
      vec3 rock=mix(vec3(.105,.108,.112),vec3(.34,.31,.265),na.r*.7+nb.r*.45-.05)*(.50+.50*nb.g)*(.72+.5*texture2D(uNoise,vec2(vCsW.x+vCsW.z,vCsW.y*.22)*.028).r);
      vec4 nc=texture2D(uNoise,vCsW.zy*.034)*bl.x+texture2D(uNoise,vCsW.xy*.034)*bl.z+texture2D(uNoise,vCsW.xz*.034)*bl.y; float veg=smoothstep(.40,.56,normalize(vKn).y*.50+na.r*.42+nc.r*.42+nb.b*.22-.22); csKb=(texture2D(uNoiseN,vCsW.zy*.018).zw*2.-1.)*bl.x+(texture2D(uNoiseN,vCsW.xy*.018).zw*2.-1.)*bl.z+(texture2D(uNoiseN,vCsW.xz*.05).xy*2.-1.)*.8;
      vec3 leaf=mix(vec3(.030,.062,.030),vec3(.115,.150,.045),nb.b*nb.b+na.b*.3);
      diffuseColor.rgb=mix(rock,leaf,veg);
      diffuseColor.rgb*=mix(.5,1.,smoothstep(0.,14.,vCsW.y));`,
  });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const lists = new Map();
  for (let i = 0; i < 96; i++) {
    const ring = i < 34 ? rng.range(640, 860) : i < 66 ? rng.range(900, 1350) : rng.range(1400, 2300);
    const a = (i * 2.399963) + rng.range(-0.2, 0.2);
    const h = rng.range(95, 235) * (0.75 + ring / 1900), w = h * rng.range(0.26, 0.50);
    q.setFromAxisAngle(up, rng.range(0, TAU));
    // chừa cửa vịnh về phía mặt trời để thấy vệt nắng trên nước
    const toSun = Math.abs(Math.atan2(Math.sin(a - Math.atan2(-0.71, -0.58)), Math.cos(a - Math.atan2(-0.71, -0.58))));
    if (toSun < 0.13 && ring < 1500) continue;
    const id = (ring > 900 ? 4 : 0) + i % 4, sec = Math.floor(((a % TAU + TAU) % TAU) / TAU * 8), ky = id + ',' + sec; if (!lists.has(ky)) lists.set(ky, []);
    lists.get(ky).push(M.compose(new THREE.Vector3(Math.cos(a) * ring, -6, Math.sin(a) * ring), q, new THREE.Vector3(w, h, w * rng.range(0.7, 1.2))).clone());
  }
  const grp = new THREE.Group();
  lists.forEach((l, ky) => {
    const m = new THREE.InstancedMesh(geos[ky[0]], mat, l.length);
    l.forEach((x, i) => m.setMatrixAt(i, x));
    m.computeBoundingSphere(); m.matrixAutoUpdate = false; grp.add(m);
  });
  scene.add(grp);
  return grp;
}
