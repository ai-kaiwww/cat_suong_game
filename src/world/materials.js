// Vật liệu của thành phố, tất cả hoa văn đều tính bằng công thức trong shader nên nét ở mọi khoảng cách.
import * as THREE from 'three';
import { std } from '../core/gfx.js';

export function facadeMaterial() {
  return std({ vertexColors: true, roughness: .9 }, {
    key: 'facade',
    vPars: 'attribute vec4 aF; attribute vec4 aS; varying vec4 vF; varying vec4 vS; varying vec3 vWN;',
    vBegin: 'vF=aF; vS=aS; vWN=normal;',
    fPars: /* glsl */`
      varying vec4 vF; varying vec4 vS; varying vec3 vWN;
      float csRough; vec3 csN; vec3 csEm; float csMetal;
      float sdWin(vec2 q,vec3 w,float arch){ vec2 c=vec2(q.x,q.y-(w.y+w.z)*.5); vec2 d=abs(c)-vec2(w.x,(w.z-w.y)*.5); float r=max(d.x,d.y); if(arch>.5&&q.y>w.z-w.x) r=length(vec2(q.x,q.y-(w.z-w.x)))-w.x; return r; }
      vec2 grWin(vec2 q,vec3 w,float arch){ if(arch>.5&&q.y>w.z-w.x) return normalize(vec2(q.x,q.y-(w.z-w.x))+1e-5); vec2 c=vec2(q.x,q.y-(w.y+w.z)*.5); vec2 d=abs(c)-vec2(w.x,(w.z-w.y)*.5); return d.x>d.y?vec2(sign(c.x),0.):vec2(0.,sign(c.y)); }
      float ln(float d,float w,float f){ return 1.-smoothstep(w-f,w+f,abs(d)); }
      vec3 room(vec2 p,vec3 rd,float cw,float fh,float R,float h,out float dep){
        vec3 b=vec3(rd.x>0.?cw*.5:-cw*.5, rd.y>0.?fh:0., -R);
        float tx=(b.x-p.x)/(abs(rd.x)<1e-4?1e-4:rd.x), ty=(b.y-p.y)/(abs(rd.y)<1e-4?1e-4:rd.y), tz=b.z/rd.z;
        float t=min(tx,min(ty,tz)); vec3 q=vec3(p,0.)+rd*t; dep=clamp(-q.z/R,0.,1.);
        vec3 wall=mix(vec3(.62,.44,.27),vec3(.45,.50,.40),step(.6,h)); vec3 c;
        if(t==tz){ c=wall; float pic=step(abs(q.x-cw*(h-.5)*.4),.42)*step(abs(q.y-1.7),.34); c=mix(c,vec3(.20,.12,.10)+h*.25,pic); c*=mix(.55,1.,step(.95,q.y)); }
        else if(t==ty){ c=rd.y>0.?vec3(.75,.66,.52):vec3(.24,.13,.07)*(.8+.4*step(.5,fract(q.x*2.5))); }
        else { c=wall*.8; float sh=step(.4,fract(h*7.))*step(abs(q.z+R*.55),R*.22)*step(q.y,2.1); c=mix(c,vec3(.13,.07,.04)+.10*step(.5,fract(q.y*2.6)),sh); }
        float lamp=length(vec2(q.x,q.y-fh+.5))*.35+abs(q.z+R*.5)*.18; return c*(.45+1.5*exp(-lamp*1.6));
      }`,
    fMap: /* glsl */`
      csRough=.92; csEm=vec3(0.); csMetal=0.;
      vec3 N=normalize(vWN), V=normalize(cameraPosition-vCsW);
      vec2 P=vF.xy; vec2 fw=max(fwidth(P),vec2(1e-3)); float fp=max(fw.x,fw.y); float lod=1.-smoothstep(.05,.40,fp);
      vec3 base=vColor.rgb; float seed=vS.y; vec3 tn=vec3(0.,0.,1.);
      if(vS.x<-.5){ // sân thượng lát gạch
        vec2 g=P/.55; vec2 gi=floor(g),gf=abs(fract(g)-.5); vec4 a=texture2D(uNoise,P*.03+seed); float e=smoothstep(.5,.5-.05-fp,max(gf.x,gf.y)); 
        base=mix(vec3(.30,.20,.15),vec3(.36,.33,.29),a.r)*(.8+.3*csHash(gi)*lod)*mix(1.,.6+.4*e,lod); base*=.65+.5*a.b; base=mix(base,vec3(.06,.085,.04),smoothstep(.55,.75,a.r+a.b*.2)*.6);
        vec2 nn=texture2D(uNoiseN,P*.25).xy*2.-1.; csN=normalize((viewMatrix*vec4(normalize(vec3(nn.x*.3,1.,nn.y*.3)),0.)).xyz); csRough=.88;
      } else {
        vec3 T=normalize(cross(vec3(0.,1.,0.),N)); vec3 vt=vec3(dot(V,T),V.y,max(dot(V,N),.02));
        float W=vF.z,H=vF.w; float grd=step(9.5,vS.x); float sty=vS.x-grd*10.; 
        float nc=max(1.,floor(W/vS.z+.5)),cw=W/nc,nf=max(1.,floor(H/vS.w+.5)),fh=H/nf;
        vec2 ci=vec2(clamp(floor(P.x/cw),0.,nc-1.),clamp(floor(P.y/fh),0.,nf-1.)); vec2 q=vec2(P.x-(ci.x+.5)*cw,P.y-ci.y*fh);
        float h1=csHash(ci+seed*17.3),h2=csHash(ci*1.7+seed*9.1+4.),h3=csHash(ci*2.3+seed*5.7+8.);
        vec4 a=texture2D(uNoise,P*.045+seed*.37), b=texture2D(uNoise,P*.31+seed); vec2 nn=texture2D(uNoiseN,P*.42+seed).xy*2.-1.;
        float strk=texture2D(uNoise,vec2(P.x*.33+seed,P.y*.013+seed*.7)).r;
        bool shop=grd>.5&&ci.y<.5;
        // --- tường nền ---
        float raise=0.; vec3 wall=base; tn.xy+=nn*.22*lod;
        float brickMix=sty<.5?smoothstep(.60,.67,a.r*.80+b.b*.22+.10*smoothstep(8.,0.,vCsW.y)):(sty>.5&&sty<1.5?1.:0.);
        if(brickMix>.01){ vec2 bs=vec2(.46,.155); vec2 bp=P/bs; bp.x+=.5*mod(floor(bp.y),2.); vec2 bi=floor(bp),bf=(fract(bp)-.5)*bs; vec2 be=bs*.5-abs(bf); float m=smoothstep(.006-fw.x*.5,.016+fw.x*.7,min(be.x,be.y)); float bl=1.-smoothstep(.02,.13,fp);
          vec3 bc=(sty>.5?base:vec3(.36,.155,.085))*(.68+.62*mix(.5,csHash(bi+seed),bl)); vec3 brick=mix(vec3(.30,.27,.23),bc,mix(.86,m,bl)); wall=mix(wall,brick,brickMix); 
          vec2 bg=be.x<be.y?vec2(sign(bf.x),0.):vec2(0.,sign(bf.y)); tn.xy+=bg*(1.-smoothstep(.012,.032,min(be.x,be.y)))*.55*bl*brickMix; tn.xy+=(csHash3(bi).xy-.5)*.16*bl*brickMix; }
        wall*=.72+.50*a.r; wall*=.88+.24*b.b;
        wall=mix(wall,wall*vec3(.42,.43,.38),smoothstep(.50,.76,strk)*.75);           // vệt nước mưa
        wall=mix(wall,wall*vec3(.34,.38,.30),smoothstep(5.5,0.,vCsW.y+a.r*3.-1.)*.8); // ẩm chân tường
        wall*=1.-.42*smoothstep(1.6,0.,H-P.y);                                        // bóng dưới phào
        // góc nhà ốp đá so le
        float ed=min(P.x,W-P.x); float qr=mod(floor(P.y/.62),2.); float qw=mix(.55,.85,qr);
        if(sty<1.5&&ed<qw){ float qj=min(fract(P.y/.62)*.62,.62-fract(P.y/.62)*.62); float j=smoothstep(.012,.03+fp,min(qj,qw-ed)); wall=mix(wall,mix(vec3(.50,.45,.37),base,.35)*(.75+.4*b.r),.85)*mix(1.,.55+.45*j,lod); tn.y+=(1.-smoothstep(.0,.05,qj))*sign(fract(P.y/.62)-.5)*.6*lod; }
        vec3 trimC=mix(base*1.18,vec3(.62,.57,.47),.55)*(.78+.4*a.r)*(.85+.3*b.b);
        // gờ phân tầng
        float by=q.y; if(sty<1.5&&ci.y>.5&&by<.24){ wall=trimC*(.7+.3*smoothstep(0.,.1,by)); tn.y+=(smoothstep(.17,.24,by)-smoothstep(.07,0.,by))*.9*lod; }
        if(ci.y>.5&&by>.24&&by<.5) wall*=mix(1.,.80,lod);
        // --- cửa ---
        vec3 w; float arch=0.; float glassH=.30; bool lattice=false;
        if(shop){ w=vec3(cw*.5-.42,.0,fh-.75); arch=step(cw*.5-.42,fh*.55)*step(sty,1.5); }
        else if(sty<.5){ w=vec3(.62,.50,2.78); arch=step(.5,fract(seed*3.7)); }
        else if(sty<1.5){ w=vec3(min(cw*.5-.55,1.05),.85,fh-.62); arch=step(.62,fract(seed*5.1)); }
        else if(sty<2.5){ w=vec3(cw*.5-.36,.85,fh-.16); glassH=.42; }
        else { w=vec3(cw*.5-.20,.42,fh-.38); lattice=true; glassH=.12; }
        float d=sdWin(q,w,arch); vec2 g=grWin(q,w,arch); float aa=fp*.75;
        if(sty>1.5&&sty<2.5){ // tháp kính đồng: trụ đứng chạy suốt, ô đồng gỉ xanh giữa các tầng
          float pil=smoothstep(cw*.5-.34-aa,cw*.5-.34+aa,abs(q.x)); float rib=abs(abs(q.x)-(cw*.5-.17)); 
          vec3 cop=mix(vec3(.10,.27,.23),vec3(.26,.13,.06),smoothstep(.45,.7,strk*.6+b.r*.4)); float fl=abs(fract(q.x*2.2)-.5); vec3 sp=cop*(.6+.8*smoothstep(.0,.3,fl));
          tn.x+=mix((fract(q.x*2.2)-.5)*.9,0.,pil)*lod; wall=mix(sp,wall,pil); csMetal=mix(.35,0.,pil); csRough=mix(.55,.85,pil); tn.x+=pil*sign(q.x)*-(smoothstep(.10,.17,rib))*.0; tn.x+=pil*sign(q.x)*(smoothstep(cw*.5-.26,cw*.5-.34,abs(q.x))*-1.)*.7*lod; }
        if(lattice){ float col=smoothstep(cw*.5-.20-aa,cw*.5-.20+aa,abs(q.x)); wall=mix(vec3(.17,.045,.028),vec3(.24,.055,.03),col)*(.7+.6*b.r); csRough=.42; float cx=(abs(q.x)-cw*.5)/.2; tn.x+=col*(-sign(q.x))*-cx*.9*lod; }
        // khuôn cửa nổi
        float fr=(sty<1.5||shop)?.17:.07; if(d>0.&&d<fr){ wall=mix(wall,lattice?wall*.8:trimC*1.08,smoothstep(fr+aa,fr-aa,d)); tn.xy+=g*(smoothstep(fr-.05,fr,d)-smoothstep(.05,0.,d))*.85*lod; }
        if(sty<1.5&&!shop){ float sy=w.y-q.y; if(sy>0.&&sy<.16&&abs(q.x)<w.x+.24){ wall=trimC*1.1; tn.y+=(smoothstep(.05,0.,sy)-smoothstep(.11,.16,sy))*.9*lod; } wall*=1.-.45*smoothstep(.75,.16,sy)*step(.16,sy)*step(abs(q.x),w.x+.15)*(.4+.6*strk); }
        diffuseColor.rgb=wall; 
        float litK=smoothstep(.50,.54,h1);
        float near=1.-smoothstep(.16,.62,fp);
        if(d<aa){
          vec2 pg=q-vt.xy/vt.z*glassH*near; float dg=sdWin(pg,w,arch); vec3 inC; vec3 inE=vec3(0.); float inR=.08; vec3 inN=vec3(0.,0.,1.); float inM=0.;
          vec3 warm=mix(vec3(1.,.56,.22),vec3(1.,.74,.42),h2); if(h3>.93) warm=vec3(.45,.95,.80);
          if(dg>0.&&near>.02){ float dq=clamp((length(pg-q)>1e-4?abs(d)/(abs(d)+dg):1.),0.,1.); inC=trimC*mix(.85,.40,dq); inR=.9; inN=vec3(-g*.9,.35); inE=warm*trimC*.12*litK*dq; }
          else if(lattice){ // cửa bức bàn dán giấy, sáng từ trong
            vec2 l=abs(fract(pg/vec2(.36,.42))-.5)*vec2(.36,.42); float br=max(1.-smoothstep(.018,.03+fp*.6,l.x),1.-smoothstep(.018,.03+fp*.6,l.y)); br=max(br,1.-smoothstep(.05,.07+fp*.6,abs(abs(pg.x)-w.x*.5))); br=max(br,1.-smoothstep(.10,.13+fp*.6,abs(pg.y-w.y-.55))); br=mix(.30,br,1.-smoothstep(.05,.22,fp));
            float glow=(.55+.75*exp(-length(vec2(pg.x*.6,pg.y-1.3))*.8))*mix(.22,1.,step(.28,h1)); inC=mix(vec3(.42,.32,.20),vec3(.13,.035,.02),br); inE=mix(vec3(1.,.50,.17)*glow*1.25,vec3(.03,.008,.004),br); inR=mix(.75,.4,br); }
          else {
            // chấn song
            vec2 m=shop?vec2(w.x*2./max(2.,floor(w.x*2./.9+.5)),1.25):vec2(sty<.5?.62:(sty<1.5?.52:cw*.32),sty<1.5?.58:1.45); vec2 mq=vec2(pg.x+w.x,pg.y-w.y); vec2 mf=abs(fract(mq/m+.0)-.5)*m; float bw=shop?.045:.028; float mu=max(smoothstep(m.x*.5-bw-aa,m.x*.5-bw+aa,mf.x),smoothstep(m.y*.5-bw-aa,m.y*.5-bw+aa,mf.y)); mu=max(mu,smoothstep(-.085-aa,-.085+aa,dg)); mu=mix(.22,mu,1.-smoothstep(.05,.25,fp));
            vec3 frameC=sty<.5?mix(vec3(.055,.15,.115),vec3(.20,.11,.06),step(.5,fract(seed*2.9))):vec3(.07,.06,.055);
            float closed=(!shop&&sty<.5)?step(.80,h2):0.;
            if(closed>.5){ float lv=fract(pg.y/.085); float ll=1.-smoothstep(.02,.07,fp); inC=frameC*(1.35*mix(.75,.45+.8*lv,ll)); inN=vec3(0.,mix(0.,.55,ll),.8); inR=.62; float cs=ln(pg.x,.015,aa); inC*=1.-.7*cs; }
            else {
              float dep; vec3 rm; if(near>.02){ rm=room(pg,normalize(-vt),cw,fh,shop?6.:4.2,h2,dep); } else { rm=vec3(.5,.38,.25); dep=.5; }
              if(shop) litK=smoothstep(.22,.26,h1);
              float cur=(!shop)?smoothstep(w.x*(.25+.7*h3)-aa,w.x*(.25+.7*h3)+aa+.02,abs(pg.x))*step(.35,h3):0.; vec3 cc=mix(vec3(.70,.52,.34),vec3(.62,.22,.14),step(.7,fract(h3*9.)))*(.72+.28*sin(pg.x*38.)*near);
              vec3 e=rm*warm*mix(1.75,1.1,dep)*(shop?1.55:1.25); e=mix(e,cc*warm*.85,cur); 
              float Fr=pow(1.-vt.z,4.); inE=e*litK*(1.-Fr*.8)+rm*.018*(1.-litK); inC=vec3(.012,.018,.022); inR=.06; vec2 pi2=floor(mq/m); vec3 wb=csHash3(pi2+ci*13.+seed)-.5; inN=normalize(vec3(wb.xy*.045+(b.rg-.5)*.02,1.)); inM=0.;
              inC=mix(inC,frameC,mu); inE*=1.-mu; inR=mix(inR,.55,mu); }
          }
          float k=smoothstep(aa,-aa,d); diffuseColor.rgb=mix(wall,inC,k); csEm=inE*k; csRough=mix(csRough,inR,k); csMetal=mix(csMetal,inM,k); tn=mix(tn,inN,k);
        }
        tn=normalize(tn); csN=normalize((viewMatrix*vec4(T*tn.x+vec3(0.,1.,0.)*tn.y+N*tn.z,0.)).xyz);
        base=diffuseColor.rgb;
      }
      diffuseColor.rgb=base;`,
    fColor: 'diffuseColor.rgb=base;',
    fRough: 'roughnessFactor=csRough; metalnessFactor=csMetal;',
    fNormal: 'normal=csN;',
    fEmis: 'totalEmissiveRadiance+=csEm;',
  });
}

export function roofMaterial(fade) {
  return std({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }, {
    fade,
    key: 'roof',
    vPars: 'varying vec2 vRu;', vBegin: 'vRu=uv;',
    fPars: 'varying vec2 vRu; vec3 csTn; float csR;',
    fColor: /* glsl */`
      vec2 ts=vec2(.36,.42); vec2 p=vRu/ts; vec2 fw=fwidth(p); float f=max(fw.x,fw.y); float lod=1.-smoothstep(.25,1.1,f);
      float row=floor(p.y); vec2 id=vec2(floor(p.x),row); float fx=fract(p.x)-.5, fy=fract(p.y);
      vec4 a=texture2D(uNoise,vCsW.xz*.022+vCsW.y*.01), b=texture2D(uNoise,vRu*.21);
      float hump=sqrt(max(1.-fx*fx*3.4,0.)); float edge=smoothstep(.0,.16,fy); 
      vec3 c=vColor.rgb*(.62+.75*mix(.5,csHash(id),lod))*(.72+.55*a.r);
      c=mix(c,c*vec3(.55,.58,.52),smoothstep(.45,.75,b.r)*.7);
      c=mix(c,vec3(.075,.105,.045)*(.6+b.b),smoothstep(.53,.70,a.r*.75+b.b*.30)*.75);
      c*=mix(.86,(.30+.70*hump)*mix(.35,1.,edge),lod);
      diffuseColor.rgb=c; csTn=vec3(fx*1.7,-(1.-smoothstep(.0,.22,fy))*.9+.14,1.)*vec3(lod,lod,1.); csTn.xy+=(texture2D(uNoiseN,vRu*.5).xy*2.-1.)*.18*lod; csR=mix(.62,.9,b.r);`,
    fRough: 'roughnessFactor=csR;',
    fNormal: /* glsl */`{ vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition); vec2 du=dFdx(vRu),dv=dFdy(vRu); vec3 t=dpx*dv.y-dpy*du.y, bt=dpy*du.x-dpx*dv.x; float dt=du.x*dv.y-dv.x*du.y; float sg=dt<0.?-1.:1.; t=normalize(t*sg+1e-9); bt=normalize(bt*sg+1e-9); normal=normalize(t*csTn.x+bt*csTn.y+normal*csTn.z); }`,
  });
}

/** Tán lá sát máy quay, hoặc nằm giữa máy quay và nhân vật, tan hẳn đi: bay xuyên vòm cây mà không bị mảng lá lớn quét qua mắt. */
const LEAF_FADE = '{ vec3 e=vCsW-cameraPosition,d=uPl-cameraPosition; float L=length(d),n=length(e); d/=L; float u=dot(e,d); float f=max(smoothstep(6.5,3.,n),u>0.&&u<L-.6&&L<16.?smoothstep(3.6,2.,length(e-d*u)):0.); if(f>fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+.02) discard; }';

/** Vật liệu đa năng cho phào chỉ, gỗ, sắt, cây lá, vải, đồng; loại chất liệu nằm ở thuộc tính aK. */
export function kitMaterial(o = {}) {
  return std({ vertexColors: true, roughness: .8, side: o.double ? THREE.DoubleSide : THREE.FrontSide }, {
    fade: o.fade,
    key: 'kit' + (o.double ? 'D' : ''),
    vPars: 'attribute float aK; varying float vK; varying vec2 vKu;',
    vBegin: /* glsl */`vK=aK; vKu=uv;
      { vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
      #ifdef USE_INSTANCING
        wp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #endif
      if(aK>2.5&&aK<3.5){ transformed+=normal*0.+vec3(sin(uTimeV*1.7+wp.x*.7+wp.y*.5),sin(uTimeV*2.3+wp.z*.8)*.5,cos(uTimeV*1.5+wp.z*.6))*.045; }
      if(aK>4.5&&aK<5.5){ float k=uv.x*.32; transformed+=normal*sin(uTimeV*4.2-uv.x*2.1+wp.x)*k*.55; transformed.y+=sin(uTimeV*3.1-uv.x*1.6)*k*.18; } }`,
    fPars: 'varying float vK; varying vec2 vKu; float csR; float csMt; vec3 csE; vec2 csB;',
    fColor: /* glsl */`
      vec4 a=texture2D(uNoise,vCsW.xz*.05+vCsW.y*.043), b=texture2D(uNoise,vKu*.33+a.rg*.1); float fp=max(fwidth(vKu.x),fwidth(vKu.y)); csE=vec3(0.); csMt=0.; csR=.86; csB=(texture2D(uNoiseN,vKu*.45).xy*2.-1.)*.25;
      vec3 c=diffuseColor.rgb; int k=int(vK+.5);
      if(k==0){ vec3 wn=abs(inverseTransformDirection(normalize(vNormal),viewMatrix)); vec2 wq=wn.y>.6?vCsW.xz:(wn.x>wn.z?vCsW.zy:vCsW.xy); b=texture2D(uNoise,wq*.21); csB=(texture2D(uNoiseN,wq*.45).xy*2.-1.)*.25; c*=(.70+.42*a.r)*(.84+.32*b.b); c=mix(c,c*vec3(.45,.46,.40),smoothstep(.52,.78,b.r)*.6); }
      else if(k==1){ float g=texture2D(uNoise,vKu*vec2(.08,1.3)).r; c*=.62+.75*g; float lv=fract(vKu.y/.085); float l=1.-smoothstep(.02,.07,fp); c*=mix(.85,.55+.65*lv,l*.65); csB.y+=.35*l; csR=.68; }
      else if(k==2){ c*=.75+.5*b.r; csMt=.75; csR=.42+.3*b.b; c=mix(c,vec3(.16,.075,.035),smoothstep(.55,.75,b.r)*.6); }
      else if(k==3){ vec2 q=vKu-.5; float r=length(q)*2.; float an=atan(q.y,q.x); float lf=r-(.62+.38*abs(sin(an*2.5+vCsW.x*3.))); if(lf>0.) discard; ${o.fade ? LEAF_FADE : ''} c*=.75+.6*b.b; csR=.75; csB=q*.9; csE=c*(.10+max(dot(normalize(vCsW-cameraPosition),SUN),0.)*.60); }
      else if(k==4){ csE=c*3.4; c*=.2; }
      else if(k==5){ float w=texture2D(uNoise,vKu*2.).b; c*=.8+.35*w; csR=.95; csE=c*pow(max(dot(normalize(vCsW-cameraPosition),SUN),0.),2.)*.5; }
      else if(k==6){ float s=texture2D(uNoise,vec2(vKu.x*.4,vKu.y*.05)).r; c=mix(vec3(.13,.33,.27),vec3(.30,.14,.055),smoothstep(.48,.72,s*.7+b.r*.4))*(.7+.6*b.b); csMt=.45; csR=.55; }
      else { c*=.82+.3*b.r; csMt=.95; csR=.24+.28*b.b; }
      diffuseColor.rgb=c;`,
    fRough: 'roughnessFactor=csR; metalnessFactor=csMt;',
    fNormal: 'normal=normalize(normal+(viewMatrix*vec4(csB.x,csB.y*.6,csB.x*.5-csB.y*.5,0.)).xyz*.5*(1.-smoothstep(.03,.2,fwidth(vKu.x))));',
    fEmis: 'totalEmissiveRadiance+=csE;',
  });
}

export function groundMaterial(refl) {
  return std({ roughness: .9 }, {
    key: 'ground', uniforms: refl,
    vPars: 'uniform mat4 uReflM; varying vec4 vRef;', vEnd: 'vRef=uReflM*vec4(vCsW,1.);',
    fPars: /* glsl */`uniform sampler2D uRefl; uniform float uReflOn; varying vec4 vRef; float csR; vec3 csN; float csWet;
      float blk(float a){ float k=clamp(floor((a-15.)/86.),0.,4.); return abs(a-22.-86.*k-30.)-30.; }`,
    fMap: /* glsl */`
      vec2 P=vCsW.xz, A=abs(P); float fp=max(fwidth(P.x),fwidth(P.y)); float lod=1.-smoothstep(.04,.30,fp);
      float bx=blk(A.x), bz=blk(A.y); float dB=max(bx,bz); float rim=max(A.x,A.y)-436.; float plaza=length(P)-62.; dB=max(dB,-(plaza)); 
      vec4 a=texture2D(uNoise,P*.021), b=texture2D(uNoise,P*.17), a2=texture2D(uNoise,P*.0061+.3); vec3 tn=vec3(0.,0.,1.); vec3 c; csWet=0.; csR=.9;
      if(rim>0.){ // mặt vịnh
        vec2 w1=texture2D(uNoiseN,P*.011+vec2(uTime*.006,uTime*.004)).xy*2.-1., w2=texture2D(uNoiseN,P*.043-vec2(uTime*.011,-uTime*.008)).xy*2.-1., w3=texture2D(uNoiseN,P*.17+vec2(uTime*.02,0.)).xy*2.-1.;
        float ds=length(cameraPosition-vCsW); tn.xy=(w1*.10+w2*.12*exp(-ds*.003)+w3*.08*exp(-ds*.012)); c=vec3(.010,.040,.046); csR=.07+.10*smoothstep(100.,900.,ds); csWet=1.;
        float foam=smoothstep(3.5,0.,rim+b.r*3.-1.+sin(uTime*.7+a.r*20.)*.6); c=mix(c,vec3(.42,.46,.45),foam*.55*b.b*1.6); csR=mix(csR,.6,foam*.5);
        float st=smoothstep(-.6,1.2,rim); if(st<1.){ c=mix(vec3(.24,.21,.18)*(.6+.6*b.r),c,st); csWet=st; csR=mix(.8,csR,st);} 
      } else if(dB<0.){ // vỉa hè lát đá lục giác
        vec2 u=P/1.05; const vec2 s=vec2(1.,1.7320508); vec2 ha=mod(u,s)-s*.5,hb=mod(u-s*.5,s)-s*.5; vec2 h=dot(ha,ha)<dot(hb,hb)?ha:hb; vec2 id=u-h; vec2 ah=abs(h); float e=.5-max(ah.x,dot(ah,normalize(s))); float j=smoothstep(.015,.05+fp,e);
        c=mix(vec3(.24,.21,.19),vec3(.38,.33,.28),csHash(floor(id*7.)+.5)*lod+.5*(1.-lod))*mix(.8,.40+.60*j,lod)*(.6+.65*a.r); tn.xy+=(csHash3(floor(id*7.)).xy-.5)*.10*lod; 
        float cb=smoothstep(-.34,-.30,dB); c=mix(c,vec3(.36,.33,.30)*(.7+.5*b.r),cb); c*=1.-.55*smoothstep(-.07,0.,dB); csR=.85;
        csWet=smoothstep(.60,.72,a.r*.8+b.r*.22)*.75;
      } else { // lòng đường đá hộc
        bool ax=bx<0.?false:(bz<0.?true:A.x<A.y); vec2 q=ax?P:P.yx; if(plaza<0.){ float r=length(P); q=vec2(r*1.,atan(P.y,P.x)*floor(r/.34+.5)*.34); q=q.yx; }
        vec2 bs=vec2(.30,.20); vec2 bp=q.yx/bs; if(plaza<0.) bp=q/bs; bp.x+=.5*mod(floor(bp.y),2.); vec2 bi=floor(bp),bf=(fract(bp)-.5)*bs; vec2 be=bs*.5-abs(bf); float m=smoothstep(.0,.045+fp*.5,min(be.x,be.y)); 
        float hh=mix(.5,csHash(bi),lod); c=mix(vec3(.125,.122,.130),vec3(.265,.235,.215),hh)*(.55+.7*a.r)*mix(.80,.28+.72*m,lod); vec2 bn=bf/bs*2.; tn.xy+=vec2(bn.x*bn.x*bn.x,bn.y*bn.y*bn.y)*.40*lod+(csHash3(bi).xy-.5)*.16*lod;
        csR=mix(.62,.82,hh); float mid=ax?A.x:A.y; 
        float gut=smoothstep(1.6,.2,dB); c*=1.-.45*gut;
        csWet=smoothstep(.485,.60,a.r*.66+a2.r*.36+b.r*.08+gut*.10);
        // đường ray tàu điện trên hai đại lộ
        float lane=A.x<22.&&A.y>62.?A.x:(A.y<22.&&A.x>62.?A.y:99.); float rl=abs(abs(lane-4.2)-.72); if(rl<.16+fp){ float rk=smoothstep(.075+fp,.055,rl); c=mix(c*.6,vec3(.52,.46,.40),rk); csR=mix(csR,.22,rk); csWet*=1.-rk; tn.xy*=1.-rk; }
      }
      if(rim<=0.){ float wr=smoothstep(.15,.95,csWet); vec2 rp=(texture2D(uNoiseN,P*.10+uTime*.012).xy*2.-1.)*.035+(texture2D(uNoiseN,P*.31-uTime*.021).xy*2.-1.)*.02; tn=mix(tn,vec3(rp,1.),wr); c*=mix(1.,.34,csWet); csR=mix(csR,.045,wr); csWet=wr; tn.xy+=(texture2D(uNoiseN,P*.33).xy*2.-1.)*.12*(1.-wr)*lod; }
      diffuseColor.rgb=c; tn=normalize(tn); csN=normalize((viewMatrix*vec4(tn.x,tn.z,tn.y,0.)).xyz);
      vec3 csTn=tn;`,
    fRough: 'roughnessFactor=csR; metalnessFactor=0.;',
    fNormal: 'normal=csN;',
    fOut: /* glsl */`
      if(uReflOn>.5&&csWet>.02){ vec3 V=normalize(cameraPosition-vCsW); float F=.035+.965*pow(1.-max(dot(V,normalize(vec3(csTn.x*.6,1.,csTn.y*.6))),0.),5.); vec2 ru=vRef.xy/vRef.w+csTn.xy*vec2(.55,.9)*.55; vec3 rc=texture2D(uRefl,ru).rgb; outgoingLight=mix(outgoingLight-totalSpecular*csWet*.92,rc,F*csWet*.95)+0.; }`,
  });
}
