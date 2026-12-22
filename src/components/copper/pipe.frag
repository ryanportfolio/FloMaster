#version 300 es
precision highp float;
out vec4 pixel;
// Pass 1 of the copper repair scene: backdrop, pipe geometry, surface shading and solder fillets.
// Split from post.frag so Firefox ESR compiles two small shaders across frames instead of one
// second-long freeze.
uniform vec2 uRes;
uniform vec3 uCam, uRt, uUp, uFw, uTrue;
uniform vec4 uView;   // tan(half field of view), picture centre x and y, right pipe end
uniform mat2 uTilt;   // loose coupling to world, in the xy plane
uniform float uClock;
uniform vec4 uParts;  // distance to left pipe end, old joint shown, new coupling shown, cut marks
uniform vec3 uOld, uNew;
uniform vec4 uWork;   // cleaned bands, water pressure, pointer light x and y
uniform vec4 uJoint;  // solder fill right, left; heat tint right, left
uniform vec4 uHot;    // glow right, left; torch lit; solder wire shown
uniform vec4 uTorch;  // flame position in the scene, screen units per scene unit there
uniform sampler2D uNoise;
uniform vec2 uWick;   // angle round the pipe where the wire touches: right, left
uniform vec4 uWater;  // rising water: surface height and fully opaque depth (canvas px), amount, canvas px per CSS px
uniform vec4 uWave;   // wave phase, wave height (CSS px), pointer x (CSS px), how hard the pointer stirs
uniform int uZero;    // always 0: keeps loops as loops so Firefox/FXC builds far faster
uniform float uPack;  // 0 for RGBA16F HDR target, 1 for Reinhard-packed RGBA8 fallback

const float R0=.135, B0=.122, R1=.159, B1=.136, SOCK=.315, OLDH=.23, STUB=.283, PI=3.14159265;
const float BEAD_END=SOCK+.012, BEAD_RADIUS=.1449;

float n(vec2 p){return texture(uNoise,(p+.5)/256.).r;}
float stone(vec2 p){return n(p)*.44+n(p*2.17)*.28+n(p*4.91)*.16+n(p*13.7)*.12;}
float gauss(float x){return exp(-x*x);}

vec3 ro, rd, hP, hN;
float tHit, hKind, hEnd, hRad, hAux, hEdge, hCount;
void tube(vec3 off,float lo,float hi,float r,float bore,float kind){
  vec3 o=ro-off;
  float a=dot(rd.yz,rd.yz),b=dot(o.yz,rd.yz),c=dot(o.yz,o.yz)-r*r,h=b*b-a*c;
  if(h>0.){
    float t=(-b-sqrt(h))/a,x=o.x+t*rd.x;
    if(t>0.&&x>=lo&&x<=hi)hCount++;
    if(t>0.&&t<tHit&&x>=lo&&x<=hi){tHit=t;hP=o+t*rd;hN=vec3(0.,hP.yz/r);hKind=kind;hEnd=0.;hRad=r;hEdge=h/(a*2.*r);}
  }
  if(abs(rd.x)<1e-4)return;
  float xc=rd.x<0.?hi:lo,t=(xc-o.x)/rd.x;
  if(t<=0.||t>=tHit)return;
  vec3 p=o+t*rd;float rr=length(p.yz);
  if(rr>=r)return;
  hCount+=2.;
  if(rr>bore){tHit=t;hP=p;hN=vec3(rd.x<0.?1.:-1.,0.,0.);hKind=kind;hEnd=1.;hRad=r;return;}
  float h2=b*b-a*(dot(o.yz,o.yz)-bore*bore);
  if(h2<=0.)return;
  float t2=(-b+sqrt(h2))/a,x2=o.x+t2*rd.x;
  if(x2>=lo&&x2<=hi&&t2<tHit){tHit=t2;hP=o+t2*rd;hN=vec3(0.,-hP.yz/bore);hKind=kind;hEnd=2.;hRad=r;hAux=abs(x2-xc);}
}

vec3 temper(float t){
  vec3 c=mix(vec3(1.),vec3(1.,.72,.5),smoothstep(.02,.25,t));
  c=mix(c,vec3(.74,.34,.32),smoothstep(.2,.45,t));
  c=mix(c,vec3(.52,.3,.62),smoothstep(.4,.62,t));
  return mix(c,vec3(.36,.52,.92),smoothstep(.58,.82,t));
}
vec3 env(vec3 d,float ro_){
  float up=dot(d,uTrue),el=atan(up,d.z),w=.05+ro_*ro_*1.4;
  vec3 c=mix(vec3(.035,.045,.06),vec3(.10,.13,.16),smoothstep(-1.,1.,up));
  float keyAngle=el-.92-uWork.w*.24;
  float key=gauss(keyAngle/(.14+w));
  key*=.72+.28*smoothstep(.03,.09,abs(fract(d.x*1.3+.2)-.5))+.5*gauss((d.x-uWork.z*.55)/.4);
  c+=vec3(1.,.93,.84)*key*2.7/(1.+ro_*4.);
  c+=vec3(1.,.83,.64)*gauss((keyAngle+.18)/(.014+w*.55))*.48/(1.+ro_*6.);
  c+=vec3(.50,.40,.33)*gauss((el+.9)/(.34+w))*.55/(1.+ro_*3.);
  c+=vec3(.30,.30,.32)*gauss(el/(.5+w))*.35;
  c+=vec3(.55,.72,.90)*gauss((abs(el)-2.35)/(.13+w))*1.2/(1.+ro_*4.);
  c+=vec3(1.,.52,.24)*gauss((el-.16)/(.07+w))*.45/(1.+ro_*5.);
  c+=vec3(.16,.40,.72)*uWater.z*(1.-smoothstep(-.75,.15,up))*(.35+1.3*n(vec2(d.x*7.+uWave.x*2.2,d.z*7.-uWave.x*1.3)))/(1.+ro_*2.);
  return c;
}
vec3 backdrop(vec3 d){
  vec3 xh=vec3(uTrue.y,-uTrue.x,0.);
  float az=atan(dot(d,xh),-d.z),el=dot(d,uTrue);
  float fog=stone(vec2(az,el)*6.+vec2(8.,4.));
  vec3 c=mix(vec3(.0035,.008,.015),vec3(.026,.048,.066),fog*smoothstep(-.9,.5,az+el*.3));
  c+=vec3(.045,.022,.010)*gauss((az+.33+el*.25)*12.)*(.3+fog);
  c+=vec3(.045,.075,.09)*gauss((az-.42-el*.1)*13.)*(.3+fog);
  c+=vec3(.03,.05,.07)*gauss((az-.95)*5.)*(.3+fog);
  c+=vec3(.035,.018,.010)*gauss((az+1.)*5.)*(.3+fog);
  c*=1.-.5*gauss((el+.09)*9.);
  c+=vec3(.012,.034,.062)*uWater.z*(1.-smoothstep(-.5,.25,el))*(.5+fog);
  return c;
}

vec3 surface(){
  vec3 P=hP,N=hN;float x=P.x,a=atan(P.y,P.z),stopX=x<0.?uParts.x:uView.w;
  vec3 W=ro+tHit*rd;
  vec2 mm=vec2(x,a*hRad);
  if(hKind==0.)mm.x-=sign(x)*(stopX-STUB);
  float oxide=stone(mm*23.+5.),fine=n(mm*320.),pits=n(mm*760.);
  float grain=n(vec2(mm.x*14.+a*.8,a*178.));
  vec3 base,emis=vec3(0.);float rough,metal=1.,occl=0.;
  bool pipe=hKind==0.||hKind==3.;
  if(pipe){
    float blot=stone(mm*vec2(6.,9.)+11.);
    base=mix(vec3(.30,.115,.055),vec3(.52,.235,.115),oxide);
    base*=1.-.32*smoothstep(.45,.75,blot);
    base*=.88+.24*n(vec2(mm.x*3.,a*40.));
    rough=.36+.2*oxide+.1*blot;metal=.9;
    float freck=smoothstep(.45,.95,stone(mm*17.+3.)*.55+.5*gauss((abs(W.x)-.27)*6.))*.5;
    base=mix(base,vec3(.06,.13,.105),freck);rough=mix(rough,.85,freck);metal=mix(metal,.2,freck);
    occl+=.5*gauss((abs(x)-OLDH-.004)*60.)*float(hKind==3.);
  }else if(hKind==1.){
    base=mix(vec3(.13,.065,.04),vec3(.25,.13,.08),oxide);rough=.55;
    float gather=.16*gauss((abs(x)-OLDH)*7.)+.12*gauss((x-.2)*8.)-.06;
    float crust=smoothstep(.40,.74,oxide*.6+stone(mm*7.+2.)*.4+.07*fine+gather);
    vec3 verd=vec3(.025,.06,.05)+vec3(.09,.16,.12)*(fine*.55+pits*.45)+vec3(.02,.09,.08)*oxide;
    base=mix(base,verd,crust*(.6+.38*fine));rough=mix(rough,.95,crust);metal=mix(.9,.05,crust);
    base*=1.-.3*smoothstep(.81,.98,pits);
  }else{
    base=vec3(.96,.48,.27)*(.89+.10*oxide+.12*grain);
    rough=.115+.07*grain+.035*fine;
  }
  if(hEnd==0.){
    if(hKind==1.||hKind==3.){
      vec2 scar=mm-vec2(.202,.159*.97);float h=length(scar*vec2(.87,1.));
      float wet=gauss(h*19.)*float(hKind==1.);
      float run=gauss((scar.x-.004*sin(a*3.))*145.)*smoothstep(-.45,-.38,scar.y)*(1.-smoothstep(-.01,.004,scar.y));
      wet=max(wet,run*.85);
      base*=1.-.45*wet;rough=mix(rough,.05,wet);metal=mix(metal,.9,wet*.6);
      emis+=vec3(.11,.18,.21)*run*(1.-run)*smoothstep(.31,.72,fine);
      base*=1.-.97*(1.-smoothstep(.003,.007,h))*float(hKind==1.);
    }
    if(pipe){
      float turn=fract((a+2.)/6.2831853);
      float score=gauss((abs(W.x)-STUB)*420.)*smoothstep(0.,.05,uParts.w*1.06-turn);
      base=mix(base,vec3(.95,.60,.42),score);rough=mix(rough,.2,score);metal=mix(metal,1.,score);
    }
    if(hKind==0.){
      float e=abs(x)-stopX;
      float band=1.-smoothstep(.118,.132,e+.012*(oxide-.5));
      float cl=band*smoothstep(0.,.12,uWork.x*1.12-(a/6.2831853+.5));
      vec3 sanded=vec3(.92,.55,.38)*(.93+.09*n(vec2(mm.x*900.,a*5.)));
      base=mix(base,sanded,cl);rough=mix(rough,.30,cl);metal=mix(metal,1.,cl);
      float seated=uParts.z*(1.-smoothstep(0.,.05,length(uNew)))*(1.-smoothstep(SOCK,SOCK+.065,stopX));
      float gap=max(abs(x)-SOCK,0.);
      occl+=(.43*exp(-gap*36.)+.44*exp(-gap*125.))*seated;
    }
    if(hKind!=1.&&hKind!=3.){
      float d=abs(abs(W.x)-SOCK);
      float tint=W.x>0.?uJoint.z:uJoint.w,hot=W.x>0.?uHot.x:uHot.y;
      float th=tint*exp(-d*(hKind==2.?15.:17.))*(.62+.6*oxide);
      base*=mix(vec3(1.),temper(clamp(th*.86,0.,1.)),.72);
      emis=vec3(.9,.22,.04)*hot*exp(-d*14.)*.2*(.7+.3*fine);
    }
    float a2=a+.009*(fine-.5)+.016*(grain-.5);
    N=vec3(0.,sin(a2),cos(a2));
    if(hKind==1.||hKind==2.){
      float half_=hKind==1.?OLDH:SOCK,edge=abs(abs(x)-half_);
      float lip=1.-smoothstep(0.,.008,edge);
      N=normalize(N+vec3(sign(x)*(lip-.14*gauss((edge-.014)*180.)),0.,0.));
    }
  }else if(hEnd==1.){
    float r=length(P.yz);
    base=(hKind==1.?vec3(.5,.24,.13):vec3(.93,.51,.30));rough=.25;
    float rim=(hKind==2.||hKind==1.) ? .008 : .003;
    float bevel=1.-smoothstep(0.,rim,hRad-r);
    N=normalize(N+vec3(0.,P.yz/r)*bevel);
    base*=.88+.20*n(vec2(r*1650.,a*3.));
  }else{
    base=vec3(.42,.16,.068)*(.8+.25*grain);rough=.48;metal=.78;
    occl=.97*(1.-exp(-hAux*18.));
  }
  if(hKind==2.){
    N.xy=uTilt*N.xy;
    float shadow=1.-smoothstep(SOCK,SOCK+.065,stopX);
    float depth=hEnd==2. ? .85 : .32*gauss((abs(x)-SOCK)*125.);
    occl+=depth*shadow*(1.-smoothstep(.136,.158,length(P.yz)));
  }
  vec3 V=-rd;float nv=clamp(dot(N,V),0.,1.);
  vec3 F0=mix(vec3(.04),base,metal);
  vec3 F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough*.7);
  vec3 lit=vec3(.09,.12,.15)+vec3(1.,.93,.84)*max(dot(N,normalize(uTrue*.8+vec3(0.,0.,.6))),0.)*.9;
  vec3 col=env(reflect(rd,N),rough)*F+base*(1.-metal)*lit;
  vec3 L=uTorch.xyz-W;float d2=dot(L,L),flick=.8+.2*n(vec2(uClock*17.,3.));
  col+=vec3(.08,.27,.85)*uHot.z*flick*max(dot(N,normalize(L)),0.)/(1.+d2*90.);
  col+=emis;
  col*=max(1.-occl,0.)*(1.-.6*smoothstep(.9,2.6,abs(W.x)));
  return col;
}

void fillet(float sgn,float fill,float aw,float hot,inout vec3 col){
  if(fill<=0.)return;
  vec3 o=ro,d=rd;o.x*=sgn;d.x*=sgn;
  const float lo=SOCK,hi=BEAD_END,k=.83;
  float A=BEAD_RADIUS-k*(o.x-lo);
  float a=dot(d.yz,d.yz)-k*k*d.x*d.x,b=dot(o.yz,d.yz)+A*k*d.x,h=b*b-a*(dot(o.yz,o.yz)-A*A);
  if(h<=0.||a<=0.)return;
  float t=(-b-sqrt(h))/a,x=o.x+t*d.x;
  if(t<=0.||t>=tHit||x<lo||x>hi)return;
  vec3 P=o+t*d;float ang=atan(P.y,P.z);
  float front=PI*fill*1.04-abs(atan(sin(ang-aw),cos(ang-aw)));
  float u=(x-lo)/(hi-lo);
  front-=.045*pow(abs(2.*u-1.),2.);
  float cov=smoothstep(0.,.045,front);
  if(cov<=0.)return;
  float ripple=n(P.yz*56.)-.5;
  float bend=mix(1.36,.12,smoothstep(0.,1.,u+.13*ripple));
  vec3 N=vec3(sgn*sin(bend),cos(bend)*normalize(P.yz));
  vec3 c=env(reflect(rd,N),mix(.22,.08,hot))*vec3(.82,.85,.88);
  c+=vec3(.12,.067,.042)*(1.-u)+vec3(.032,.04,.05);
  c*=.58+.42*smoothstep(0.,.22,min(u,1.-u));
  c+=vec3(1.,.82,.55)*exp(-front*front*700.)*hot*1.8;
  col=mix(col,c,cov);
  if(cov>.9)tHit=t;
}

void main(){
  vec2 s=(gl_FragCoord.xy-.5*uRes)/uRes.y*2.-uView.yz;
  ro=uCam;rd=normalize(uFw+uView.x*(s.x*uRt+s.y*uUp));
  vec3 col=backdrop(rd);
  tHit=1e9;hKind=-1.;hAux=0.;hEdge=1.;hCount=0.;
  vec3 ray=rd,rD2=rd;
  for(int i=uZero;i<5;i++){
    if((i==2||i==3)&&uParts.y<=0.)continue;
    if(i==4&&uParts.z<=0.)continue;
    vec3 off=i==2||i==3?uOld:vec3(0.);
    float lo=i==0?-8.:i==1?uView.w:i==2?-STUB:i==3?-OLDH:-SOCK;
    float hi=i==0?-uParts.x:i==1?8.:i==2?STUB:i==3?OLDH:SOCK;
    float r=i==3||i==4?R1:R0,bore=i==3||i==4?B1:B0;
    float kind=i<2?0.:i==2?3.:i==3?1.:2.;
    if(i==4){
      ro=uCam-uNew;ro.xy=transpose(uTilt)*ro.xy;
      rd=ray;rd.xy=transpose(uTilt)*rd.xy;
      rD2=rd;
    }else{
      ro=uCam;rd=ray;
    }
    tube(off,lo,hi,r,bore,kind);
  }
  ro=uCam;
  rd=hKind==2.?rD2:ray;
  if(hKind>=0.){
    float pixelSize=2.*uView.x*tHit/uRes.y;
    float soft=hCount<1.5&&hEnd==0.?clamp(hEdge/pixelSize,0.,1.):1.;
    if(hKind==2.||hKind==1.){
      float axisX=hP.x-rd.x*dot(hP.yz,rd.yz)/dot(rd.yz,rd.yz);
      float axial=(hKind==2.?SOCK:OLDH)-abs(axisX);
      float radial=R1-abs(dot(hP.yz,normalize(vec2(rd.z,-rd.y))));
      float roundness=.007*(1.-smoothstep(.03,.32,abs(rd.x)));
      vec2 corner=max(vec2(roundness)-max(vec2(axial,radial),0.),0.);
      soft*=1.-smoothstep(roundness,roundness+pixelSize,length(corner));
    }
    rd=ray;
    col=mix(col,surface(),soft);
  }
  for(int i=uZero;i<2;i++){
    fillet(i==0?1.:-1.,i==0?uJoint.x:uJoint.y,i==0?uWick.x:uWick.y,i==0?uHot.x:uHot.y,col);
  }
  if(uPack>.5)col=sqrt(max(col,0.)/(1.+max(col,0.)));
  pixel=vec4(col,1.);
}
