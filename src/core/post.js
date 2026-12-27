// Chuỗi hậu kỳ HDR: MSAA → SSAO nửa phân giải → bloom nhiều tầng → tia nắng → nhoè chuyển động → chỉnh màu.
import * as THREE from 'three';
import { FSPass, SUN } from './gfx.js';

const HF = THREE.HalfFloatType;
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.q = { ao: true, rays: true, mblur: 1, samples: 4 }; // mblur: 0 tắt … 1 đủ
    this.levels = 6;
    this.speed = 0; this.hurt = 0; this.flash = 0; this.focus = 0; this.fade = 1; this.playerDist = 8;
    this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.invVP = new THREE.Matrix4();
    const t = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });

    // độ sâu tuyến tính nửa phân giải: AO và tia nắng đọc ảnh nhỏ này cho nhẹ bộ nhớ đệm
    this.pLin = new FSPass(/* glsl */`
      uniform highp sampler2D tD; uniform vec2 uNF;
      void main(){ float d=texelFetch(tD,ivec2(gl_FragCoord.xy)*2,0).r; gl_FragColor=vec4(uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)),0.,0.,1.); }`, { tD: t(), uNF: v2() });
    this.pAO = new FSPass(/* glsl */`
      varying vec2 vUv; uniform highp sampler2D tL; uniform vec2 uT,uPx;
      vec3 vp(vec2 u){ float z=texture2D(tL,u).r; return vec3((u*2.-1.)*uT*z,-z); }
      void main(){
        vec3 p=vp(vUv); float z=-p.z; if(z>260.){ gl_FragColor=vec4(1.,z,0.,1.); return; }
        vec3 r=vp(vUv+vec2(uPx.x,0.)),l=vp(vUv-vec2(uPx.x,0.)),u=vp(vUv+vec2(0.,uPx.y)),b=vp(vUv-vec2(0.,uPx.y));
        vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l, dy=abs(u.z-p.z)<abs(b.z-p.z)?u-p:p-b;
        vec3 n=normalize(cross(dx,dy));
        float ph=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
        float R=clamp(z*.045,.45,3.2), sr=min(R/(uT.y*z)*.5,.16); float o=0.; vec2 asp=vec2(uT.y/uT.x,1.);
        for(int i=0;i<8;i++){
          float f=(float(i)+.5)/8.; float a=ph+float(i)*2.39996; float rr=sr*sqrt(f)*f+uPx.y*1.5;
          vec3 s=vp(vUv+vec2(cos(a),sin(a))*asp*rr)-p; float dd=dot(s,s);
          o+=max(dot(s,n)-.00216*z,0.)/(dd+.02*R)*R*smoothstep(R*R*3.,R*R*.3,dd);
        }
        float ao=clamp(1.-o*2.1/8.,0.,1.);
        gl_FragColor=vec4(mix(ao*ao*.35+ao*.65,1.,smoothstep(90.,260.,z)),z,0.,1.);
      }`, { tL: t(), uT: v2(), uPx: v2() });
    this.pBlur = new FSPass(/* glsl */`
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uD;
      void main(){ vec2 c=texture2D(t,vUv).rg; float s=c.r,w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 q=texture2D(t,vUv+uD*float(i)).rg; float k=exp(-abs(q.g-c.g)*4./(1.+c.g*.06))*(1.-abs(float(i))*.22); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`,
      { t: t(), uD: v2() });
    this.pDown = new FSPass(/* glsl */`
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform float uFirst;
      vec3 S(vec2 o){ vec3 c=min(texture2D(t,vUv+o*uPx).rgb,vec3(40.)); return c; }
      vec3 K(vec3 c){ return uFirst>.5? c/(1.+max(c.r,max(c.g,c.b))) : c; }
      void main(){
        vec3 a=K(S(vec2(-1,-1)))+K(S(vec2(1,-1)))+K(S(vec2(-1,1)))+K(S(vec2(1,1)));
        vec3 b=K(S(vec2(-2,-2)))+K(S(vec2(2,-2)))+K(S(vec2(-2,2)))+K(S(vec2(2,2)));
        vec3 c=K(S(vec2(-2,0)))+K(S(vec2(2,0)))+K(S(vec2(0,-2)))+K(S(vec2(0,2)));
        vec3 r=a*.125+b*.03125+c*.0625+K(S(vec2(0)))*.125;
        if(uFirst>.5){ r=r/max(1.-max(r.r,max(r.g,r.b)),.02); float l=max(r.r,max(r.g,r.b)); r*=smoothstep(.75,2.2,l); }
        gl_FragColor=vec4(r,1.);
      }`, { t: t(), uPx: v2(), uFirst: { value: 0 } });
    this.pUp = new FSPass(/* glsl */`
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform float uK;
      void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.); s+=texture2D(t,vUv+vec2(x,y)*uPx).rgb*w; } gl_FragColor=vec4(s/16.*uK,1.); }`,
      { t: t(), uPx: v2(), uK: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.pRays = new FSPass(/* glsl */`
      varying vec2 vUv; uniform highp sampler2D tL; uniform sampler2D tC; uniform vec2 uS; uniform float uAsp;
      void main(){ vec2 d=(uS-vUv); float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 s=vec3(0.); float w=1.;
        d*=min(1.,.75/max(length(d),.001));
        for(int i=0;i<18;i++){ vec2 u=vUv+d*(float(i)+n)/18.; float z=texture2D(tL,u).r; vec2 q=(u-uS)*vec2(uAsp,1.);
          s+=(z>4000.?min(texture2D(tC,u).rgb,vec3(3.)):vec3(0.))*exp(-dot(q,q)*5.)*w; w*=.946; }
        gl_FragColor=vec4(s/18.,1.); }`, { tL: t(), tC: t(), uS: v2(), uAsp: { value: 1 } });
    this.pFinal = new FSPass(/* glsl */`
      varying vec2 vUv; uniform sampler2D tC,tD,tA,tB,tR; uniform mat4 uInv,uPrev; uniform vec2 uPx;
      uniform float uSpd,uHurt,uFlash,uFocus,uFade,uT,uAO,uRay,uMB,uPd,uRayK,uNear,uFar;
      float sl(vec3 c){ float l=dot(c,vec3(.30,.59,.11)); return sqrt(l/(1.+l)); }
      float lin(float d){ return uNear*uFar/(uFar-d*(uFar-uNear)); }
      vec3 film(vec3 x){ // đường cong phim ACES (Hill)
        const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
        const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
        x=A*x; vec3 a=x*(x+.0245786)-.000090537, b=x*(.983729*x+.4329510)+.238081; return clamp(B*(a/b),0.,1.); }
      void main(){
        vec2 c=vUv-.5; float r2=dot(c,c);
        float d=texture2D(tD,vUv).r, z=lin(d);
        float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec3 ce=texture2D(tC,vUv).rgb, cN=texture2D(tC,vUv+vec2(0.,uPx.y)).rgb, cS=texture2D(tC,vUv-vec2(0.,uPx.y)).rgb, cE=texture2D(tC,vUv+vec2(uPx.x,0.)).rgb, cW=texture2D(tC,vUv-vec2(uPx.x,0.)).rgb;
        // khử răng cưa bổ sung: tìm viền theo độ sáng rồi trộn dọc theo viền
        float lM=sl(ce),lN=sl(cN),lS=sl(cS),lE=sl(cE),lW=sl(cW), hi=max(lM,max(max(lN,lS),max(lE,lW))), rg=hi-min(lM,min(min(lN,lS),min(lE,lW))), eg=smoothstep(max(.035,hi*.10),max(.09,hi*.28),rg); vec3 aa=ce;
        if(eg>0.){ vec2 g=vec2(lE-lW,lN-lS); vec2 dr=vec2(-g.y,g.x); dr/=max(max(abs(dr.x),abs(dr.y)),.02); dr*=uPx*.85; vec3 p=texture2D(tC,vUv+dr).rgb,q=texture2D(tC,vUv-dr).rgb; vec3 m=p/(1.+max(p.r,max(p.g,p.b)))+q/(1.+max(q.r,max(q.g,q.b)))+ce/(1.+max(ce.r,max(ce.g,ce.b))); m/=3.; m/=max(1.-max(m.r,max(m.g,m.b)),.02); aa=mix(ce,m,eg*.85); }
        vec3 col;
        if(uMB>0.){
          vec4 wp=uInv*vec4(vec3(vUv,d)*2.-1.,1.); vec4 pp=uPrev*(wp/wp.w); vec2 v=(vUv-(pp.xy/pp.w*.5+.5))*uMB;
          v*=smoothstep(uPd+.6,uPd+4.,z); float l=length(v); v*=min(1.,.045/max(l,1e-5));
          if(l<.0008) col=aa; else {
            col=vec3(0.); float w=0.; for(int i=0;i<9;i++){ vec2 u=vUv-v*((float(i)+jit)/9.-.35); float zz=lin(texture2D(tD,u).r); float k=step(uPd+1.2,zz)+.02; col+=texture2D(tC,u).rgb*k; w+=k; } col/=w; }
        } else col=aa;
        float ca=(uSpd*.0024+uHurt*.010)*r2*4.;
        if(ca>.0006){ col.r=mix(col.r,texture2D(tC,vUv-c*ca).r,.75); col.b=mix(col.b,texture2D(tC,vUv+c*ca).b,.75); }
        if(uAO>.5) col*=mix(vec3(1.),pow(vec3(texture2D(tA,vUv).r),vec3(1.05,1.,.95)),.85*(1.-smoothstep(120.,260.,z)));
        // làm nét nhẹ
        col=max(col+clamp(ce-(cN+cS+cE+cW)*.25,-.12,.12)*.32*(1.-uSpd*.6)*(1.-eg*.8),0.);
        vec3 bl=texture2D(tB,vUv).rgb; col+=bl*.105;
        if(uRay>.5) col+=texture2D(tR,vUv).rgb*vec3(1.,.70,.42)*uRayK;
        col*=1.12;
        col=film(col);
        float lu=dot(col,vec3(.2126,.7152,.0722));
        // tách tông: bóng ngả lam lục, vùng sáng ngả vàng
        col=mix(col,col*mix(vec3(.90,1.01,1.09),vec3(1.05,1.0,.93),smoothstep(.0,.75,lu)),.8);
        col=mix(vec3(lu),col,1.13-uFocus*.35);
        col=mix(col,col*col*(3.-2.*col),.22);
        float vig=smoothstep(1.05,.22,sqrt(r2)*(1.12+uSpd*.16+uFocus*.25)); col*=mix(.50,1.,vig);
        col=mix(col,vec3(.62,.03,.02)*(.25+lu),clamp(uHurt*smoothstep(.10,.55,sqrt(r2)),0.,.85));
        col+=vec3(1.,.93,.80)*uFlash;
        col+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.0045;
        col=pow(clamp(col,0.,1.),vec3(1./2.2))*uFade;
        gl_FragColor=vec4(col,1.);
      }`, { tC: t(), tD: t(), tA: t(), tB: t(), tR: t(), uInv: { value: this.invVP }, uPrev: { value: this.prevVP }, uPx: v2(), uSpd: { value: 0 }, uHurt: { value: 0 }, uFlash: { value: 0 }, uFocus: { value: 0 }, uFade: { value: 1 }, uT: { value: 0 }, uAO: { value: 1 }, uRay: { value: 0 }, uMB: { value: 0 }, uPd: { value: 8 }, uRayK: { value: 1 }, uNear: { value: .3 }, uFar: { value: 4000 } });
    this.sun = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.first = true;
  }

  resize(w, h) {
    w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h));
    if (this.w === w && this.h === h && this.main?.samples === this.q.samples) return;
    this.w = w; this.h = h;
    for (const x of [this.main, this.lz, this.ao1, this.ao2, this.ray, ...(this.mips || [])]) x?.dispose();
    this.main?.depthTexture?.dispose();
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.main = rt(w, h, { depthBuffer: true, samples: this.q.samples, depthTexture: dt });
    const hw = w >> 1, hh = h >> 1;
    this.lz = rt(hw, hh, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.ao1 = rt(hw, hh); this.ao2 = rt(hw, hh); this.ray = rt(w >> 2, h >> 2);
    this.mips = []; let a = hw, b = hh;
    for (let i = 0; i < this.levels; i++) { this.mips.push(rt(Math.max(a, 2), Math.max(b, 2))); a >>= 1; b >>= 1; }
  }

  render(scene, camera, dt) {
    const r = this.r, m = this.main;
    r.setRenderTarget(m); r.clear(); r.render(scene, camera);
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.invVP.copy(this.vp).invert();
    if (this.first) { this.prevVP.copy(this.vp); this.first = false; }
    const ac = r.autoClear; r.autoClear = false;

    const facing = SUN.dot(camera.getWorldDirection(this.dir)), rayK = this.q.rays ? Math.max(0, Math.min(1, (facing - 0.15) * 2.2)) : 0;
    if (this.q.ao || rayK > 0.01) { const u = this.pLin.mat.uniforms; u.tD.value = m.depthTexture; u.uNF.value.set(camera.near, camera.far); this.pLin.render(r, this.lz); }
    if (this.q.ao) {
      const u = this.pAO.mat.uniforms, P = camera.projectionMatrix.elements; u.tL.value = this.lz.texture; u.uT.value.set(1 / P[0], 1 / P[5]); u.uPx.value.set(1 / this.ao1.width, 1 / this.ao1.height);
      this.pAO.render(r, this.ao1);
      const b = this.pBlur.mat.uniforms;
      b.t.value = this.ao1.texture; b.uD.value.set(1 / this.ao1.width, 0); this.pBlur.render(r, this.ao2);
      b.t.value = this.ao2.texture; b.uD.value.set(0, 1 / this.ao1.height); this.pBlur.render(r, this.ao1);
    }
    const d = this.pDown.mat.uniforms; let src = m;
    this.mips.forEach((mp, i) => { d.t.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i === 0 ? 1 : 0; this.pDown.render(r, mp); src = mp; });
    const up = this.pUp.mat.uniforms;
    for (let i = this.levels - 1; i > 0; i--) { up.t.value = this.mips[i].texture; up.uPx.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); up.uK.value = 0.92; this.pUp.render(r, this.mips[i - 1]); }

    const f = this.pFinal.mat.uniforms;
    this.sun.copy(SUN).multiplyScalar(1000).add(camera.position).project(camera);
    if (rayK > 0.01) {
      const u = this.pRays.mat.uniforms; u.tL.value = this.lz.texture; u.tC.value = m.texture; u.uS.value.set(this.sun.x * .5 + .5, this.sun.y * .5 + .5); u.uAsp.value = camera.aspect; this.pRays.render(r, this.ray);
    }
    f.tC.value = m.texture; f.tD.value = m.depthTexture; f.tA.value = this.ao1.texture; f.tB.value = this.mips[0].texture; f.tR.value = this.ray.texture;
    f.uPx.value.set(1 / this.w, 1 / this.h); f.uSpd.value = this.speed; f.uHurt.value = this.hurt; f.uFlash.value = this.flash; f.uFocus.value = this.focus; f.uFade.value = this.fade;
    f.uT.value = (f.uT.value + 0.137) % 10; f.uAO.value = this.q.ao ? 1 : 0; f.uRay.value = rayK > 0.01 ? 1 : 0; f.uRayK.value = rayK * 0.42; f.uNear.value = camera.near; f.uFar.value = camera.far; f.uPd.value = this.playerDist;
    f.uMB.value = this.q.mblur > 0 && dt > 0.0005 ? Math.min(0.6 * (1 / 60) / dt, 1.2) * this.q.mblur : 0;
    this.pFinal.render(r, null);
    this.prevVP.copy(this.vp); r.autoClear = ac;
  }
}
