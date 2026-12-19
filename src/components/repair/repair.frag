#version 300 es
precision highp float;
out vec4 pixel;
uniform vec2 uRes;
uniform vec3 uCam, uTarget;
uniform float uTan;
// Per joint: 0 old, then clean, flux, heat, solder, cool by 1. Per part: 0 old copper, 1 new.
uniform float uE[9];
uniform float uR[10];
uniform int uZero;
// The X-ray loupe: centre and radius in canvas pixels, how far it is open (0..1), magnification,
// and the pulse of the fault glow while the loupe holds on the bad joint.
uniform vec4 uLens;
uniform vec2 uFocus;
uniform float uMag, uPulse;

// A copper run strapped to a painted wall (z = 0). Units are arbitrary; the pipe is 0.1 in radius.
const float R=.1, RF=.122, ZC=.17, Y0=-.5, Y1=.5, XE=-.45, RB=.2, XT=1.05, XC=-1.6, HUB=.15, HE=.1, XF=3.6, PI=3.14159265;
const float RI=R+.011, WALL=.016, SD=.1;
const vec3 L=vec3(-.36,.56,.75);
const vec3 LR=vec3(.86,.3,.41);
// Joint mouths (where solder shows) and the direction of the pipe leaving each fitting.
const vec2 JP[9]=vec2[9](vec2(XC-HUB,Y0),vec2(XC+HUB,Y0),vec2(XE-RB-HE,Y0),vec2(XE,Y0+RB+HE),vec2(XE,Y1-RB-HE),vec2(XE+RB+HE,Y1),vec2(XT-HUB,Y1),vec2(XT+HUB,Y1),vec2(XT,Y1-HUB));
const vec2 JD[9]=vec2[9](vec2(-1,0),vec2(1,0),vec2(-1,0),vec2(0,1),vec2(0,-1),vec2(1,0),vec2(-1,0),vec2(1,0),vec2(0,-1));

float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.1)*.25+vn(p*4.07+3.3)*.15+vn(p*8.3+1.7)*.1;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}

float cx(vec3 p,float a,float b,float y,float r){vec2 d=vec2(length(vec2(p.y-y,p.z-ZC))-r,abs(p.x-.5*(a+b))-.5*(b-a));return min(max(d.x,d.y),0.)+length(max(d,0.));}
float cy(vec3 p,float a,float b,float x,float r){vec2 d=vec2(length(vec2(p.x-x,p.z-ZC))-r,abs(p.y-.5*(a+b))-.5*(b-a));return min(max(d.x,d.y),0.)+length(max(d,0.));}
// Fitting hubs: rounded edges at the mouth.
float rx(vec3 p,float a,float b,float y,float r){return cx(p,a+.009,b-.009,y,r-.009)-.009;}
float ry(vec3 p,float a,float b,float x,float r){return cy(p,a+.009,b-.009,x,r-.009)-.009;}
// Quarter torus about the bend centre c; s flips the kept quadrant to +x, +y.
float bend(vec3 p,vec2 c,float r,vec2 s){vec2 q=(p.xy-c)*s;float a=clamp(atan(q.y,q.x),0.,1.5707963);return length(vec3(q-RB*vec2(cos(a),sin(a)),p.z-ZC))-r;}

float pipeX(vec3 p,float a,float b,float y){return max(cx(p,a,b,y,R),-cx(p,a-.02,b+.02,y,R-WALL));}
float pipeY(vec3 p,float a,float b,float x){return max(cy(p,a,b,x,R),-cy(p,a-.02,b+.02,x,R-WALL));}
float fitC(vec3 p){
  float d=rx(p,XC-HUB,XC+HUB,Y0,RF);
  d=max(d,-(length(vec2(length(vec2(p.y-Y0,p.z-ZC))-RF,p.x-XC))-.0075));
  d=max(d,-cx(p,XC-HUB-.02,XC+HUB+.02,Y0,RI));
  // The pinhole: through the bottom of the socket wall, just inside the mouth; it closes when repaired.
  float hole=1.-smoothstep(.6,.88,uE[1]);
  if(hole>.01)d=max(d,-max(length(vec2(p.x-(XC+HUB-.035),p.z-ZC))-.0075*hole,p.y-Y0));
  return d;
}
float fitE1(vec3 p){
  float o=min(bend(p,vec2(XE-RB,Y0+RB),RF,vec2(1,-1)),min(rx(p,XE-RB-HE,XE-RB+.03,Y0,RF),ry(p,Y0+RB-.03,Y0+RB+HE,XE,RF)));
  float i=min(bend(p,vec2(XE-RB,Y0+RB),RI,vec2(1,-1)),min(cx(p,XE-RB-HE-.02,XE-RB+.03,Y0,RI),cy(p,Y0+RB-.03,Y0+RB+HE+.02,XE,RI)));
  return max(o,-i);
}
float fitE2(vec3 p){
  float o=min(bend(p,vec2(XE+RB,Y1-RB),RF,vec2(-1,1)),min(ry(p,Y1-RB-HE,Y1-RB+.03,XE,RF),rx(p,XE+RB-.03,XE+RB+HE,Y1,RF)));
  float i=min(bend(p,vec2(XE+RB,Y1-RB),RI,vec2(-1,1)),min(cy(p,Y1-RB-HE-.02,Y1-RB+.03,XE,RI),cx(p,XE+RB-.03,XE+RB+HE+.02,Y1,RI)));
  return max(o,-i);
}
float fitT(vec3 p){return max(smin(rx(p,XT-HUB,XT+HUB,Y1,RF),ry(p,Y1-HUB,Y1+.02,XT,RF),.03),-min(cx(p,XT-HUB-.02,XT+HUB+.02,Y1,RI),cy(p,Y1-HUB-.02,Y1,XT,RI)));}

// Solder fillet at a joint mouth. Its section shrinks to nothing where solder has not reached.
float startAngle(int j){vec2 d=JD[j];vec3 s=normalize(vec3(-.25,.8,.55));return atan(dot(s.xy,vec2(-d.y,d.x)),s.z);}
float fillet(int j,float ang){
  float e=uE[j];
  float old=1.-smoothstep(.18,.3,e);
  if(j==1)old*=smoothstep(.2,.42,vn(vec2(ang*2.6,3.)));
  float s=smoothstep(.55,.8,e)*1.06;
  float da=abs(mod(ang-startAngle(j)+PI,2.*PI)-PI)/PI;
  float cov=smoothstep(da-.035,da+.035,s);
  float nose=exp(-pow((s-da)*16.,2.))*step(s,1.);
  return .0105*max(old,cov)+.0045*nose*cov*(1.-smoothstep(.78,.9,e));
}
float ring(vec3 p,int j){
  vec2 q=p.xy-JP[j],d=JD[j];
  float a=dot(q,d)-.0075;
  float u=dot(q,vec2(-d.y,d.x)),w=p.z-ZC,rad=length(vec2(u,w));
  if(abs(a)>.03||abs(rad-R)>.035)return max(abs(a)-.016,abs(rad-R-.001)-.016);
  float r=fillet(j,atan(u,w));
  if(r<.0006)return 1e3;
  return length(vec2(rad-R-.001,a*1.25))-r;
}
float lap(vec3 p,int j){
  vec2 q=p.xy-JP[j],d=JD[j];
  float a=dot(q,d),u=dot(q,vec2(-d.y,d.x)),w=p.z-ZC,rad=length(vec2(u,w));
  float b=max(max(a,-a-SD),abs(rad-.5*(R+RI))-.5*(RI-R));
  if(b>.02||j!=1)return b;
  float fill=smoothstep(.12,.8,uE[j]);
  if(fill>.995)return b;
  float ang=atan(u,w),dv=abs(mod(ang+1.5707963+PI,2.*PI)-PI);
  // The dry gap: a sector along the bottom, from the solder front (deep end first) to the mouth.
  float dry=max((dv-.6)*rad,(-SD+fill*(SD+.004))-a);
  return max(b,-dry);
}
float sdEll(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float leak(){return 1.-smoothstep(.1,.22,uE[1]);}
float bead(vec3 p){float lk=leak();if(lk<.02)return 1e3;vec3 c=vec3(XC+HUB+.03,Y0-R-.012-.034*lk,ZC+.035);return sdEll(p-c,vec3(.03,.041,.03)*lk+.001);}
// Two-hole strap: arch over the pipe, legs back to the wall, ears with screws. q = (along pipe, across).
float strap(vec2 q,float w){
  float rr=R+.012;
  vec2 pw=vec2(q.y,w-ZC);
  float arch=max(abs(length(pw)-rr)-.0055,ZC-w);
  float leg=max(abs(abs(q.y)-rr)-.0055,max(w-ZC,-w));
  float ear=max(abs(w-.006)-.0055,max(abs(q.y)-(rr+.08),rr-.004-abs(q.y)));
  return max(min(arch,min(leg,ear)),abs(q.x)-.042)-.0015;
}
float screw(vec2 q,float w){return max(length(vec2(q.x,abs(q.y)-(R+.062)))-.019,abs(w-.017)-.006)-.002;}
// Strap positions: x or y along the pipe, the pipe's other coordinate, 1 for the vertical branch.
const vec3 ST[5]=vec3[5](vec3(-2.12,Y0,0),vec3(-.98,Y0,0),vec3(.3,Y1,0),vec3(1.5,Y1,0),vec3(-.42,XT,1));
vec2 strapQ(vec3 p,int i){vec3 s=ST[i];return s.z>.5?vec2(p.y-s.x,p.x-s.y):vec2(p.x-s.x,p.y-s.y);}

// Loops start at uZero (always 0) so the compiler keeps them as loops instead of unrolling and
// inlining the whole scene at every call; that took 35 s to compile on Windows.
// D also records which surface is nearest (kind: 0 pipe, 1 fitting, 2 solder, 3 strap, 4 screw,
// 5 water; part or joint index), so the hit needs no second pass to find its material.
float gD;int gK,gP;bool gCut=false;
void take(float d,int k,int i){if(d<gD){gD=d;gK=k;gP=i;}}
float D(vec3 p){
  gD=1e3;gK=0;gP=0;
  // Skip a group only when its bound is beyond the reach of shadow and occlusion rays.
  float gl=abs(p.y-Y0)-.26;
  if(gl<.3){take(pipeX(p,-XF,XC-HUB+SD,Y0),0,0);take(fitC(p),1,1);take(pipeX(p,XC+HUB-SD,XE-RB,Y0),0,2);}else take(gl,0,0);
  float gu=abs(p.y-Y1)-.26;
  if(gu<.3){take(pipeX(p,XE+RB,XT-HUB+SD,Y1),0,6);take(fitT(p),1,7);take(pipeX(p,XT+HUB-SD,XF,Y1),0,8);}else take(gu,0,0);
  float gr=abs(p.x-XE)-.36;
  if(gr<.3){take(fitE1(p),1,3);take(pipeY(p,Y0+RB,Y1-RB,XE),0,4);take(fitE2(p),1,5);}else take(gr,0,0);
  float gb=max(abs(p.x-XT)-.26,p.y-Y1);
  if(gb<.3)take(pipeY(p,-2.4,Y1-HUB+SD,XT),0,9);else take(gb,0,0);
  if(!gCut)for(int i=uZero;i<5;i++){vec2 q=strapQ(p,i);float b=max(abs(q.x)-.06,abs(q.y)-.22);if(b>.3)take(b,3,i);else{take(strap(q,p.z),3,i);take(screw(q,p.z),4,i);}}
  for(int j=uZero;j<9;j++){take(ring(p,j),2,j);take(lap(p,j),2,j);}
  take(bead(p),5,0);
  // Inside the loupe the front half of everything is cut away.
  return gCut?max(gD,p.z-ZC):gD;
}

// A bright room: a large window up and to the left, a cool strip light on the right, the pale wall behind.
vec3 env(vec3 d,float ro,float sh){
  float up=d.y*.5+.5;
  // Dark room toward the viewer, bright ceiling: the contrast that makes polished copper read as metal.
  vec3 c=mix(vec3(.1,.105,.115),vec3(.85,.86,.85),smoothstep(.45,.97,up));
  c=mix(c,vec3(.32,.33,.35),smoothstep(.0,-.6,d.y)*.6);
  c=mix(c,vec3(.9,.91,.93),smoothstep(.05,-.5,d.z)*.92);
  float w=.016+ro*ro*1.1;
  float key=exp(-(1.-dot(d,L))/w);
  // Mullions break the window reflection on smooth metal only.
  vec2 pane=d.xy-L.xy*dot(d,L);
  key*=1.-.55*(1.-smoothstep(0.,.35,ro))*smoothstep(.006,.0,abs(pane.x+pane.y*.3+.02))*step(.0,.6-ro);
  float rim=exp(-(1.-dot(d,LR))/(.01+ro*ro*.7));
  float side=atan(d.x,d.z)+.5,tall=exp(-side*side/(.05+ro*ro*.8))*smoothstep(-.55,.25,d.y)*step(0.,d.z);
  c+=vec3(.95,.93,.9)*tall*(1.6/(1.+ro*5.));
  return c+vec3(1.,.96,.9)*key*mix(.25,1.,sh)*(3.4/(1.+ro*5.))+vec3(.55,.75,.95)*rim*(1.5/(1.+ro*4.));
}
vec3 ambient(vec3 n){return mix(vec3(.2,.21,.23),vec3(.74,.75,.77),n.y*.5+.5)+vec3(.3,.31,.32)*smoothstep(.0,-.8,n.z);}
vec3 temper(float t){
  vec3 c=mix(vec3(1.),vec3(1.,.72,.5),smoothstep(.02,.25,t));
  c=mix(c,vec3(.74,.34,.32),smoothstep(.2,.45,t));
  c=mix(c,vec3(.52,.3,.62),smoothstep(.4,.62,t));
  return mix(c,vec3(.36,.52,.92),smoothstep(.58,.82,t));
}
float fadeAt(vec3 p){vec2 s=gl_FragCoord.xy/uRes;return (1.-smoothstep(2.15,3.25,abs(p.x-.1)))*smoothstep(-1.75,-.95,p.y)*smoothstep(0.,.09,s.x)*smoothstep(1.,.91,s.x)*smoothstep(0.,.16,s.y)*smoothstep(1.,.94,s.y);}

// Radiograph inside the loupe: dense metal glows, the cut faces brightest, solder nearly white;
// a navy film behind. The fault glows warm while the loupe holds on it.
vec4 xray(bool hit,vec3 p,vec3 n,vec3 v,int kind,int part,float open,float rr){
  vec3 film=vec3(.035,.075,.14)*(1.1-.35*rr*rr);
  vec2 g=fract(p.xy*10.);film+=vec3(.02,.04,.06)*(smoothstep(.97,1.,g.x)+smoothstep(.97,1.,g.y))*.5;
  vec3 col=film;
  if(hit){
    float nv=clamp(dot(n,v),0.,1.);
    bool face=abs(p.z-ZC)<.0025&&n.z>.6;
    float dens=kind==2?1.:kind==5?.3:kind==3?.42:kind==4?.6:.58;
    float lum=face?dens:(.1+.6*pow(1.-nv,2.2))*dens*1.25;
    col=mix(film,vec3(.42,.68,.86),clamp(lum*1.25,0.,1.));
    col=mix(col,vec3(.93,.97,1.),smoothstep(.78,1.,lum));
  }
  // The leak: a warm glow at the dry gap and the pinhole until solder fills them.
  float fill=smoothstep(.12,.8,uE[1]),fault=1.-smoothstep(.85,.97,uE[1]);
  vec2 fp=p.xy-vec2(XC+HUB-mix(.06,.0,fill),Y0-R*.85);
  col+=vec3(1.,.42,.12)*fault*(1.-.8*fill)*uPulse*exp(-dot(fp,fp)*260.)*.9;
  col+=(hash(gl_FragCoord.xy)-.5)/255.;
  return vec4(col,1.);
}
// The loupe's rim: a bright inner edge, a navy bezel with a scale of ticks, a soft shadow on the paper.
vec4 rim(vec4 c,float ld,float lr){
  if(lr<1.)return c;
  float on=smoothstep(.12,.32,uLens.w);
  float px=uRes.y/600.;
  float sh=smoothstep(lr+18.*px,lr,ld)*step(lr,ld)*.28*on;
  c=c+(vec4(vec3(.02,.05,.11),1.)*sh)*(1.-c.a);
  float bez=smoothstep(4.5*px,3.*px,abs(ld-lr-2.*px));
  c=mix(c,vec4(.07,.15,.25,1.),bez*on);
  float edge=smoothstep(1.4*px,.2*px,abs(ld-lr+1.*px));
  c=mix(c,vec4(.89,.95,.99,1.),edge*.9*on);
  vec2 dd=gl_FragCoord.xy-uLens.xy;float ang=atan(dd.y,dd.x)/(2.*PI)*60.;
  float tick=(1.-smoothstep(.05,.1,min(fract(ang),1.-fract(ang))))*step(ld,lr-2.*px)*step(lr-(mod(floor(ang),5.)<.5?11.:6.)*px,ld);
  c=mix(c,vec4(.66,.82,.92,1.),tick*.75*uLens.w);
  return c;
}

void main(){
  vec3 f=normalize(uTarget-uCam),rt=normalize(cross(f,vec3(0,1,0))),up=cross(rt,f);
  vec2 fc=gl_FragCoord.xy;
  float lr=uLens.w>.02?uLens.z*uLens.w:0.,ld=length(fc-uLens.xy);
  gCut=lr>1.&&ld<lr;
  if(gCut)fc=uFocus+(fc-uLens.xy)/uMag;
  vec2 uv=(fc-.5*uRes)/(.5*uRes.y);
  vec3 ro=uCam,rd=normalize(f+(uv.x*rt+uv.y*up)*uTan);
  float tw=-ro.z/rd.z,t=max(0.,(ZC+RF+.045-ro.z)/rd.z);
  // Every distance query (march, normal, soft shadow, occlusion) runs through this one loop, so
  // the scene function is compiled once. Firefox compiles shaders on the main thread, and four
  // inlined copies took about 3 s there.
  int phase=0,k=0,kind=0,part=0;bool hit=false;
  vec3 p=ro+rd*tw,n=vec3(0,0,1),nacc=vec3(0),v=-rd;
  float st=.01,res=1.,occ=0.,ow=1.;
  for(int i=uZero;i<190;i++){
    vec3 q,e=vec3(0);
    if(phase==0)q=ro+rd*t;
    else if(phase==1){e=.5773*(2.*vec3((((k+3)>>1)&1),((k>>1)&1),(k&1))-1.);q=p+.0004*e;}
    else if(phase==2)q=p+n*.003+L*st;
    else q=p+n*(.02*float(k+1));
    float h=D(q);
    if(phase==0){
      if(h<.00012*t){hit=true;p=q;kind=gK;part=gP;phase=1;}
      else{t+=h;if(t>tw){phase=2;}}
    }else if(phase==1){
      nacc+=e*h;k++;
      if(k==4){n=normalize(nacc);phase=2;k=0;if(gCut)break;}
    }else if(phase==2){
      res=min(res,6.*h/st);st+=clamp(h*.8,.004,.035);
      if(res<.002||(p+n*.003+L*st).z>ZC+RF+.04)phase=3;
    }else{
      occ+=(.02*float(k+1)-h)*ow;ow*=.62;k++;
      if(k==4)break;
    }
  }
  res=clamp(res,0.,1.);
  if(gCut){vec4 xr=xray(hit,p,n,v,kind,part,uLens.w,ld/max(lr,1.));float on=smoothstep(.12,.32,uLens.w);pixel=rim(vec4(xr.rgb*on,on),ld,lr);return;}
  float sh=phase>=2?res*res*(3.-2.*res):1.,oc=phase==3?clamp(1.-occ*4.2,0.,1.):1.;
  if(!hit){
    float lk=leak(),dx=p.x-(XC+HUB+.03);
    float damp=lk*exp(-dx*dx*500.)*smoothstep(Y0-R-.02,Y0-R-.1,p.y)*smoothstep(-1.25,-.75,p.y);
    float a=((1.-sh)*.24+(1.-oc)*.42+damp*.14)*fadeAt(p);
    // Warm light on the wall while a joint is being heated.
    float glow=0.;
    for(int j=uZero;j<9;j++){float m=smoothstep(.48,.58,uE[j])*(1.-smoothstep(.72,.86,uE[j]));vec2 dj=p.xy-JP[j]+vec2(0,.05);glow+=m*exp(-dot(dj,dj)*22.);}
    pixel=rim(vec4(vec3(.02,.05,.11)*a+vec3(.42,.17,.04)*glow*.32*fadeAt(p),a),ld,lr);
    return;
  }
  int jr=part;
  // Surface coordinates along and around the nearest axis.
  vec2 tc=vec2(p.x+p.y,atan(p.y-Y0,p.z-ZC)*R);
  if(part==4||part==9)tc=vec2(p.y+p.x,atan(p.x-(part==4?XE:XT),p.z-ZC)*R);
  else if(abs(p.y-Y1)<abs(p.y-Y0))tc.y=atan(p.y-Y1,p.z-ZC)*R;
  // Nearest joint and the signed distance from its mouth (+ toward the pipe).
  int jn=-1;float ax=9.,au=0.;
  for(int j=0;j<9;j++){vec2 q=p.xy-JP[j];float a=dot(q,JD[j]),u=abs(dot(q,vec2(-JD[j].y,JD[j].x)));if(u<RF+.04&&abs(a)<abs(ax)&&abs(a)<.45){ax=a;jn=j;}}
  if(kind==2)jn=jr;
  float e=jn>=0?uE[jn]:0.;
  float clean=smoothstep(.18,.38,e),flux=smoothstep(.36,.46,e),heat=smoothstep(.45,.62,e),molten=smoothstep(.5,.6,e)*(1.-smoothstep(.78,.92,e)),cooled=smoothstep(.78,.95,e);
  vec2 wp=p.xy+vec2(p.z*.7,-p.z*.9);float n1=fbm(wp*7.+float(part)*5.7),n2=fbm(wp*26.+3.1),n3=vn(wp*90.);
  vec3 base;float metal=1.,rough=.3;vec3 extra=vec3(0);
  float lk=leak();
  if(kind<=1){
    float r=uR[part];
    // Old copper: years of brown oxide, blotchy, dust settled on the top surfaces.
    float blot=smoothstep(.3,.7,n1);
    vec3 oldC=mix(vec3(.07,.03,.019),vec3(.17,.075,.042),blot)*(.82+.36*n2)*(.9+.2*n3);
    float oldR=.5+.25*n2;
    float dust=smoothstep(.35,.95,n.y)*(.55+.45*n2);
    oldC=mix(oldC,vec3(.3,.28,.25),dust*.45);
    oldR=mix(oldR,.85,dust*.6);
    // New copper: salmon bright, with fine drawing lines along the tube.
    float lines=vn(vec2(tc.x*2.5,tc.y*300.));
    vec3 newC=vec3(.96,.58,.4)*(.95+.07*n2)*(.985+.025*lines);
    float newR=.1+.07*lines+.04*n2;
    // Renewed parts: the patina gives way in flakes.
    float renew=smoothstep(.3,.7,r);
    base=mix(oldC,newC,renew);rough=mix(oldR,newR,renew);metal=mix(.6-.4*dust,1.,renew);
    // Emery cloth clears a band around the joint before soldering (circumferential scratches).
    if(jn>=0){
      float edge=.105+.008*(n1-.5);
      float band=(1.-smoothstep(edge-.02,edge+.01,ax))*(1.-smoothstep(.11,.14,-ax));
      float c=clean*band*(1.-renew);
      vec3 sanded=vec3(.93,.58,.44)*(.97+.03*vn(vec2(tc.x*120.,tc.y*4.)));
      base=mix(base,sanded,c);rough=mix(rough,.3+.08*n3,c);metal=mix(metal,1.,c);
      // Heat tint fans out from the mouth: straw, rose, violet, blue.
      float th=heat*exp(-abs(ax)*13.)*(.8+.3*n1)*smoothstep(.0,.015,abs(ax));
      base*=mix(vec3(1.),temper(clamp(th*.62,0.,1.)),.75);
      // Flux: wet and glossy while hot, a faint brown ring once cool.
      float fz=flux*exp(-pow(ax*14.,2.));
      rough=mix(rough,.05,fz*(1.-cooled));
      base=mix(base,base*vec3(.78,.62,.42),fz*cooled*.45);
      // A brief shimmer of heat while the solder runs.
      extra+=vec3(.35,.12,.03)*molten*exp(-abs(ax)*28.)*.5;
    }
    // The failing joint: green crust and a wet run down the underside.
    if(jn==1){
      float corr=(1.-clean)*(1.-uR[1]*uR[2]);
      float m=smoothstep(.6,.78,fbm(wp*34.)+.55*exp(-abs(ax-.004)*26.))*smoothstep(.1,.0,abs(ax-.004));
      vec3 verd=mix(vec3(.04,.09,.075),vec3(.1,.2,.16),n2);
      base=mix(base,verd,m*corr);rough=mix(rough,.92,m*corr);metal=mix(metal,0.,m*corr);
      float down=smoothstep(.0,-.08,p.y-Y0);
      float wet=lk*down*smoothstep(-.06,.02,ax)*(1.-smoothstep(.12,.34,ax));
      base*=1.-.5*wet;rough=mix(rough,.04,wet);metal=mix(metal,.85,wet);
      float crust=(1.-clean)*down*smoothstep(.55,.75,n2+.3*exp(-abs(ax-.06)*9.))*(1.-smoothstep(.1,.3,ax));
      base=mix(base,vec3(.42,.42,.38),crust*.22);metal=mix(metal,0.,crust*.22);rough=mix(rough,.9,crust*.22);
    }
  }else if(kind==2){
    float fresh=smoothstep(.55,.62,e);
    vec3 oldS=vec3(.15,.14,.13)*(.75+.5*n2);
    vec3 newS=vec3(.83,.83,.8);
    base=mix(oldS,newS,fresh);rough=mix(.75+.15*n3,mix(.03,.24+.06*n3,cooled),fresh);metal=mix(.6,1.,fresh);
  }else if(kind==3){
    // Galvanized steel strap: grey zinc with faint spangle.
    base=vec3(.5,.51,.52)*(.85+.25*vn(p.xy*180.));rough=.42+.15*n3;metal=.9;
  }else if(kind==4){
    base=vec3(.6,.6,.58);rough=.35;
  }
  float nv=clamp(dot(n,v),0.,1.);
  vec3 col;float clear=1.;
  if(kind==5){
    // Water: mostly reflection at the rim, the copper behind dark through the bead, a caustic below.
    float fr=.02+.98*pow(1.-nv,5.);
    vec3 rf=env(reflect(rd,n),.02,sh);
    vec3 tr=vec3(.78,.83,.88)*(.2+.8*nv*nv)+vec3(1.,.95,.85)*pow(max(dot(-n,L),0.),6.)*.5;
    // The copper above shows in the top of the drop.
    tr=mix(tr,vec3(.38,.16,.08),smoothstep(.1,.85,n.y)*.75);
    col=mix(tr,rf,fr)+vec3(1.)*pow(max(dot(reflect(rd,n),L),0.),150.)*2.5;
    clear=.5+.5*(1.-nv);
  }else{
    vec3 F0=mix(vec3(.04),base,metal);
    vec3 F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough*.6);
    vec3 spec=env(reflect(rd,n),rough,sh)*F;
    vec3 dif=base*(1.-metal)*(ambient(n)+vec3(1.,.96,.9)*max(dot(n,L),0.)*sh*1.15);
    col=(dif+spec)*mix(.35,1.,oc)+extra;
  }
  // Filmic shoulder, then sRGB.
  col*=1.05;
  col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=pow(clamp(col,0.,1.),vec3(1./2.2));
  col+=(hash(gl_FragCoord.xy)-.5)/255.;
  float a=fadeAt(p)*clear;
  pixel=rim(vec4(col*a,a),ld,lr);
}
