// Nền tảng tô bóng dùng chung: sương mù theo độ cao, bóng đổ 2 lớp, ánh đèn phố, quầng sáng động.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(-0.58, 0.40, -0.71).normalize();
export const CITY_SIZE = 960; // bề rộng vùng phủ của bản đồ ánh sáng thành phố (m)
const v3 = (v) => `vec3(${v.x.toFixed(6)},${v.y.toFixed(6)},${v.z.toFixed(6)})`;

export const U = {
  uTime: { value: 0 },
  uNoise: { value: null },
  uNoiseN: { value: null },
  uCity: { value: null },
  uFarSh: { value: null },
  uFarM: { value: new THREE.Matrix4() },
  uPl: { value: new THREE.Vector3(0, -999, 0) }, uGlowP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 1)) },
  uGlowC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
};

export const GLSL_COMMON = /* glsl */`
uniform float uTime;
uniform sampler2D uNoise;
uniform sampler2D uNoiseN;
const vec3 SUN = ${v3(SUN)};
float csHash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 csHash3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
// Màu sương theo hướng nhìn: lạnh ở phía khuất nắng, vàng cháy về phía mặt trời
vec3 csHaze(vec3 rd){
  float s=max(dot(rd,SUN),0.);
  float az=dot(normalize(rd.xz+1e-5),normalize(SUN.xz));
  vec3 c=mix(vec3(.185,.325,.445),vec3(.60,.395,.265),smoothstep(-.7,.75,az));
  c+=vec3(1.,.47,.17)*pow(s,4.)*.50+vec3(1.,.60,.27)*pow(s,28.)*.65;
  return c;
}
float csFogAmt(vec3 wp){
  vec3 rd=wp-cameraPosition; float d=length(rd); rd/=max(d,1e-3);
  float b=.030, k=rd.y*b*d;
  float h=.0030*exp(-b*max(cameraPosition.y-2.,0.));
  float fi=h*d*(abs(k)>1e-3?(1.-exp(-k))/k:1.);
  // lớp sương trôi là là sát mặt phố
  float drift=texture2D(uNoise,wp.xz*.0045+vec2(uTime*.006,uTime*.0035)).r;
  fi+=smoothstep(16.,-2.,wp.y)*smoothstep(12.,130.,d)*(.03+drift*.34);
  fi+=.00050*d;
  return 1.-exp(-fi);
}
vec3 csFog(vec3 col,vec3 wp){ return mix(col,csHaze(normalize(wp-cameraPosition)),csFogAmt(wp)); }
`;

const FRAG_PARS = /* glsl */`
varying vec3 vCsW;
${GLSL_COMMON}
uniform sampler2D uCity;
uniform sampler2DShadow uFarSh;
uniform mat4 uFarM;
uniform vec4 uGlowP[4];
uniform vec3 uGlowC[4];
float csFar(vec3 w){
  vec3 c=(uFarM*vec4(w,1.)).xyz;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.) return 1.;
  c.z-=.0011; vec2 t=vec2(1.3/4096.);
  return .25*(texture(uFarSh,c+vec3(t.x,t.y,0.))+texture(uFarSh,c+vec3(-t.x,t.y,0.))+texture(uFarSh,c+vec3(t.x,-t.y,0.))+texture(uFarSh,c+vec3(-t.x,-t.y,0.)));
}
`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = 'varying vec3 vCsW;';
C.fog_vertex = /* glsl */`
{ vec4 csw=vec4(transformed,1.);
#ifdef USE_INSTANCING
  csw=instanceMatrix*csw;
#endif
  vCsW=(modelMatrix*csw).xyz; }
`;
C.fog_pars_fragment = FRAG_PARS;
C.fog_fragment = 'gl_FragColor.rgb=csFog(gl_FragColor.rgb,vCsW);';

// Ghép bóng gần (động, nét) với bóng xa (tĩnh, nướng 1 lần cho cả thành phố)
{
  const src = C.lights_fragment_begin;
  const at = src.indexOf('directionalLightShadow = directionalLightShadows[ i ];');
  const end = src.indexOf('#endif', at);
  if (at < 0) throw new Error('Three.js đổi cấu trúc shader chunk lights_fragment_begin');
  C.lights_fragment_begin = src.slice(0, at) + /* glsl */`directionalLightShadow = directionalLightShadows[ i ];
    if(receiveShadow){
      vec2 nc=abs(vDirectionalShadowCoord[i].xy*2.-1.); float nw=smoothstep(.82,.97,max(nc.x,nc.y)); float s0=1.,s1=1.;
      if(nw<1.) s0=getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
      if(nw>0.) s1=csFar(vCsW);
      directLight.color*=mix(s0,s1,nw);
    }
    ` + src.slice(end);
}

const LIGHT_EXTRA = /* glsl */`
{
  vec4 cm=texture2D(uCity,vCsW.xz/${CITY_SIZE.toFixed(1)}+.5);
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  float open=clamp(1.-(cm.a*110.-vCsW.y)/62.,0.,1.);
  open*=.55+.45*clamp(wn.y*.5+.6,0.,1.);
  reflectedLight.indirectDiffuse*=mix(.30,1.,open);
  reflectedLight.indirectSpecular*=mix(.32,1.,open);
  // ánh đèn đường, đèn lồng đã nướng sẵn thành bản đồ
  vec3 lamp=cm.rgb*4.2*exp(-max(vCsW.y-5.,0.)*.085)*(.55+.45*abs(wn.y));
  for(int i=0;i<4;i++){
    vec3 L=uGlowP[i].xyz-vCsW; float r=uGlowP[i].w; float d2=dot(L,L);
    float a=max(1.-d2/(r*r),0.); if(a>0.) lamp+=uGlowC[i]*a*a/(1.+d2*.03)*(.35+.65*max(dot(wn,L)/sqrt(d2+.01),0.));
  }
  reflectedLight.indirectDiffuse+=lamp*diffuseColor.rgb*.42;
}
`;

/** Vật chắn giữa máy quay và nhân vật thì tan dần theo lưới chấm. */
const FADE = (k) => `{ vec3 a=vCsW-cameraPosition,d=uPl-cameraPosition; float L=length(d); d/=L; float u=dot(a,d); if(u<L-.9&&L<14.){ float l=length(a-d*u), k=max(smoothstep(${(1.9 * k).toFixed(2)},${(.9 * k).toFixed(2)},l)*step(0.,u),smoothstep(${(1.5 * k).toFixed(2)},${(.5 * k).toFixed(2)},length(a))); if(k>fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+.02) discard; } }\n`;

/** Gắn các khối tô bóng chung + đoạn GLSL riêng của từng vật liệu. */
export function patch(mat, o = {}) {
  const key = (o.key || 'base') + (o.fade ? '~' : '');
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    let v = s.vertexShader, f = s.fragmentShader;
    v = v.replace('#include <common>', '#include <common>\nuniform float uTimeV;\n' + (o.vPars || ''));
    s.uniforms.uTimeV = U.uTime;
    if (o.vNormal) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vNormal);
    if (o.vBegin) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vBegin);
    if (o.vEnd) v = v.replace('#include <fog_vertex>', '#include <fog_vertex>\n' + o.vEnd);
    if (o.fPars) f = f.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + o.fPars);
    if (o.fMap) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.fMap);
    if (o.fColor) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.fColor);
    if (o.fRough) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.fRough);
    if (o.fNormal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fNormal);
    if (o.fEmis) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.fEmis);
    if (o.fade) f = f.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nuniform vec3 uPl;').replace('#include <map_fragment>', FADE(+o.fade) + '#include <map_fragment>');
    if (o.lit !== false) f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LIGHT_EXTRA);
    if (o.fOut) f = f.replace('#include <opaque_fragment>', o.fOut + '\n#include <opaque_fragment>');
    s.vertexShader = v; s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

export const std = (params, o) => patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1, ...params }), o);

// ---------- Nhiễu lát gạch sinh trên GPU ----------
const FS_VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
fsGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class FSPass {
  constructor(frag, uniforms, extra = {}) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.mesh = new THREE.Mesh(fsGeo, this.mat); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, fsCam); }
}

export function buildNoise(renderer) {
  const size = 1024;
  const mk = () => new THREE.WebGLRenderTarget(size, size, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: 8 });
  const a = mk(), b = mk();
  new FSPass(/* glsl */`
    varying vec2 vUv;
    float h(vec2 p,float P){ p=mod(p,P); vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec2 g(vec2 p,float P){ float a=h(p,P)*6.2831853; return vec2(cos(a),sin(a)); }
    float pn(vec2 p,float P){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
      return mix(mix(dot(g(i,P),f),dot(g(i+vec2(1,0),P),f-vec2(1,0)),u.x),mix(dot(g(i+vec2(0,1),P),f-vec2(0,1)),dot(g(i+vec2(1,1),P),f-vec2(1,1)),u.x),u.y); }
    float fbm(vec2 p,float P){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*pn(p,P); p*=2.; P*=2.; a*=.5; } return s; }
    vec2 wor(vec2 p,float P){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec2 c=o+vec2(h(i+o,P),h(i+o+71.,P))-f; float d=dot(c,c); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(vec2(a,b)); }
    void main(){
      float r=fbm(vUv*6.,6.)*1.25+.5;
      vec2 q=vUv*9.+vec2(fbm(vUv*8.,8.),fbm(vUv*8.+3.,8.))*.55; vec2 w=wor(q,9.);
      float cr=smoothstep(.0,.16,w.y-w.x);
      float gr=fbm(vUv*48.,48.)*1.2+.5;
      float ri=1.-abs(fbm(vUv*7.+11.,7.))*3.2;
      gl_FragColor=vec4(clamp(vec4(r,cr,gr,ri),0.,1.));
    }`, {}).render(renderer, a);
  new FSPass(/* glsl */`
    varying vec2 vUv; uniform sampler2D t;
    float A(vec2 o){ vec4 c=texture2D(t,vUv+o/${size}.); return c.b*.55+c.r*1.3; }
    float B(vec2 o){ vec4 c=texture2D(t,vUv+o/${size}.); return c.g*.55+c.b*.45+c.r*2.2; }
    void main(){
      vec2 a=vec2(A(vec2(-1,0))-A(vec2(1,0)),A(vec2(0,-1))-A(vec2(0,1)))*5.;
      vec2 b=vec2(B(vec2(-1,0))-B(vec2(1,0)),B(vec2(0,-1))-B(vec2(0,1)))*4.;
      gl_FragColor=vec4(clamp(a*.5+.5,0.,1.),clamp(b*.5+.5,0.,1.));
    }`, { t: { value: a.texture } }).render(renderer, b);
  renderer.setRenderTarget(null);
  U.uNoise.value = a.texture; U.uNoiseN.value = b.texture;
}
