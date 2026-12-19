#version 300 es
precision highp float;
out vec4 pixel;
// scene.ts owns the timeline and the camera; this file only draws what it is told.
uniform vec2 uRes;
uniform vec3 uCam, uRt, uUp, uFw, uTrue;
uniform vec4 uView;   // tan(half field of view), picture centre x and y (screen units), unused
uniform float uClock;
uniform vec4 uParts;  // half gap between the pipe ends, old joint shown, new coupling shown, cut marks
uniform vec3 uOld, uNew;
uniform vec4 uWork;   // cleaned bands, water pressure, pointer light x and y
uniform vec4 uJoint;  // solder fill right, left; heat tint right, left
uniform vec4 uHot;    // glow right, left; torch lit; solder wire shown
uniform vec4 uFlame;  // nozzle mouth xy, flame tip xy (screen units)
uniform vec4 uWire;   // far end xy, tip xy (screen units)
uniform vec4 uTorch;  // flame position in the scene, screen units per scene unit there
uniform vec4 uSpray;  // pinhole xy, jet direction xy (screen units)
uniform vec4 uSprayK; // screen units per scene unit, jet length factor, gravity xy
uniform vec4 uDrip;   // drip origin xy, amount, unused
uniform vec4 uXray;   // window centre along the pipe, half width, strength, water front
uniform sampler2D uNoise;
uniform vec2 uWick;   // angle round the pipe where the wire touches: right, left
uniform vec4 uWater;  // rising water: surface height and fully opaque depth (canvas px), amount, canvas px per CSS px
uniform vec4 uWave;   // wave phase, wave height (CSS px), pointer x (CSS px), how hard the pointer stirs
uniform vec3 uPipe;   // the pipe on screen (CSS px): height at the left edge, slope, half thickness

// Pipe runs along x. Outer radius, bore; coupling outer radius, bore; coupling half length.
const vec3 NAVY=vec3(.10588,.20784,.33725); // the page's --navy: deep water meets the next band
const float R0=.135, B0=.122, R1=.159, B1=.136, SOCK=.315, OLDH=.23, STUB=.283, PI=3.14159265;

float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// Value noise read from a small random texture: far less shader for Firefox to build than hashing it.
float n(vec2 p){return texture(uNoise,(p+.5)/256.).r;}
float stone(vec2 p){return n(p)*.44+n(p*2.17)*.28+n(p*4.91)*.16+n(p*13.7)*.12;}
float gauss(float x){return exp(-x*x);}

vec3 ro, rd, hP, hN, hOff;
float tHit, hKind, hEnd, hRad, hAux, hEdge, hCount;
float wet; // 1 under the rising water, where the pipe is seen through like the pressure test
// One length of tube: the barrel, the cut face that looks at the camera, and the wall seen down the bore.
void tube(vec3 off,float lo,float hi,float r,float bore,float kind){
  vec3 o=ro-off;
  float a=dot(rd.yz,rd.yz),b=dot(o.yz,rd.yz),c=dot(o.yz,o.yz)-r*r,h=b*b-a*c;
  if(h>0.){
    float t=(-b-sqrt(h))/a,x=o.x+t*rd.x;
    if(t>0.&&x>=lo&&x<=hi)hCount++;
    if(t>0.&&t<tHit&&x>=lo&&x<=hi){tHit=t;hP=o+t*rd;hN=vec3(0.,hP.yz/r);hKind=kind;hEnd=0.;hRad=r;hOff=off;hEdge=h/(a*2.*r);}
  }
  if(abs(rd.x)<1e-4)return;
  float xc=rd.x<0.?hi:lo,t=(xc-o.x)/rd.x;
  if(t<=0.||t>=tHit)return;
  vec3 p=o+t*rd;float rr=length(p.yz);
  if(rr>=r)return;
  hCount+=2.;
  if(rr>bore){tHit=t;hP=p;hN=vec3(rd.x<0.?1.:-1.,0.,0.);hKind=kind;hEnd=1.;hRad=r;hOff=off;return;}
  float h2=b*b-a*(dot(o.yz,o.yz)-bore*bore);
  if(h2<=0.)return;
  float t2=(-b+sqrt(h2))/a,x2=o.x+t2*rd.x;
  if(x2>=lo&&x2<=hi&&t2<tHit){tHit=t2;hP=o+t2*rd;hN=vec3(0.,-hP.yz/bore);hKind=kind;hEnd=2.;hRad=r;hOff=off;hAux=abs(x2-xc);}
}

// Heat colours on copper: straw, rose, violet, blue.
vec3 temper(float t){
  vec3 c=mix(vec3(1.),vec3(1.,.72,.5),smoothstep(.02,.25,t));
  c=mix(c,vec3(.74,.34,.32),smoothstep(.2,.45,t));
  c=mix(c,vec3(.52,.3,.62),smoothstep(.4,.62,t));
  return mix(c,vec3(.36,.52,.92),smoothstep(.58,.82,t));
}
// The room the metal reflects: long lights that run with the pipe, so highlights stay unbroken.
vec3 env(vec3 d,float ro_){
  float up=dot(d,uTrue),el=atan(up,d.z),w=.05+ro_*ro_*1.4;
  vec3 c=mix(vec3(.035,.045,.06),vec3(.10,.13,.16),smoothstep(-1.,1.,up));
  float key=gauss((el-.92-uWork.w*.24)/(.17+w));
  key*=.72+.28*smoothstep(.03,.09,abs(fract(d.x*1.3+.2)-.5))+.5*gauss((d.x-uWork.z*.55)/.4);
  c+=vec3(1.,.93,.84)*key*2.7/(1.+ro_*4.);
  c+=vec3(.50,.40,.33)*gauss((el+.9)/(.34+w))*.55/(1.+ro_*3.);
  c+=vec3(.30,.30,.32)*gauss(el/(.5+w))*.35;
  c+=vec3(.55,.72,.90)*gauss((abs(el)-2.35)/(.13+w))*1.2/(1.+ro_*4.);
  c+=vec3(1.,.52,.24)*gauss((el-.16)/(.07+w))*.45/(1.+ro_*5.);
  // Light off the rising water ripples on the underside.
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
  vec3 P=hP,N=hN;float x=P.x,a=atan(P.y,P.z),stopX=uParts.x;
  vec3 W=P+hOff;
  vec2 mm=vec2(x,a*hRad);
  // The marks travel with the retained pipe as it is sprung aside.
  if(hKind==0.)mm.x-=sign(x)*(stopX-STUB);
  float oxide=stone(mm*23.+5.),fine=n(mm*320.),pits=n(mm*760.);
  float grain=n(vec2(mm.x*22.+a*.8,a*1270.));
  vec3 base,emis=vec3(0.);float rough,metal=1.,occl=0.;
  bool pipe=hKind==0.||hKind==3.;
  if(pipe){
    // Twenty years in a wall: brown oxide, darker blotches, a few green freckles near the old joint.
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
    // New copper: salmon bright, fine drawing lines along the tube.
    base=vec3(.94,.55,.36)*(.96+.06*oxide);rough=.13+.08*grain+.04*fine;
  }
  if(hEnd==0.){
    if(hKind==1.||hKind==3.){
      // The pinhole, the wet metal round it and the run down to the underside.
      vec2 scar=mm-vec2(.202,.159*.97);float h=length(scar*vec2(.87,1.));
      float wet=gauss(h*19.)*float(hKind==1.);
      float run=gauss((scar.x-.004*sin(a*3.))*145.)*smoothstep(-.40,-.2,scar.y)*(1.-smoothstep(-.01,.004,scar.y));
      wet=max(wet,run*.85);
      base*=1.-.45*wet;rough=mix(rough,.05,wet);metal=mix(metal,.9,wet*.6);
      base*=1.-.97*(1.-smoothstep(.003,.007,h))*float(hKind==1.);
    }
    if(pipe){
      // The cutter wheel scores a bright ring round each side of the old joint.
      float turn=fract((a+2.)/6.2831853);
      float score=gauss((abs(W.x)-STUB)*420.)*smoothstep(0.,.05,uParts.w*1.06-turn);
      base=mix(base,vec3(.95,.60,.42),score);rough=mix(rough,.2,score);metal=mix(metal,1.,score);
    }
    if(hKind==0.){
      // Emery cloth clears a bright band on each pipe end before the fitting goes on.
      float e=abs(x)-stopX;
      float band=1.-smoothstep(.118,.132,e+.012*(oxide-.5));
      float cl=band*smoothstep(0.,.12,uWork.x*1.12-(a/6.2831853+.5));
      vec3 sanded=vec3(.92,.55,.38)*(.93+.09*n(vec2(mm.x*900.,a*5.)));
      base=mix(base,sanded,cl);rough=mix(rough,.30,cl);metal=mix(metal,1.,cl);
      float seated=uParts.z*(1.-smoothstep(0.,.05,length(uNew)))*(1.-smoothstep(STUB,.30,stopX));
      occl+=.55*exp(-max(abs(x)-SOCK,0.)*38.)*seated;
    }
    if(hKind!=1.&&hKind!=3.){
      // Heat tint fans out from each socket and stays; the glow dies with the flame.
      float d=abs(abs(W.x)-SOCK);
      float tint=W.x>0.?uJoint.z:uJoint.w,hot=W.x>0.?uHot.x:uHot.y;
      float th=tint*exp(-d*(hKind==2.?15.:17.))*(.62+.6*oxide);
      base*=mix(vec3(1.),temper(clamp(th*.95,0.,1.)),.9);
      emis=vec3(.9,.22,.04)*hot*exp(-d*14.)*.2*(.7+.3*fine);
    }
    // Brushed metal scatters the reflection a little; fittings carry a rolled lip at each mouth.
    float a2=a+.02*(fine-.5)+.012*(grain-.5);
    N=vec3(0.,sin(a2),cos(a2));
    if(hKind==1.||hKind==2.){
      float half_=hKind==1.?OLDH:SOCK,edge=abs(abs(x)-half_);
      N=normalize(N+vec3(sign(x)*.38*gauss((edge-.010)*150.)-sign(x)*.3*gauss((edge-.026)*110.),0.,0.));
    }
  }else if(hEnd==1.){
    // A cut face: fresh copper with fine turned circles.
    float r=length(P.yz);
    base=(hKind==1.?vec3(.5,.24,.13):vec3(.93,.56,.38));rough=.34;
    base+=vec3(.2,.16,.12)*gauss((r-hRad+.0014)*660.);
  }else{
    base=vec3(.16,.07,.04)*exp(-hAux*5.);rough=.7;metal=.6;
  }
  vec3 V=-rd;float nv=clamp(dot(N,V),0.,1.);
  vec3 F0=mix(vec3(.04),base,metal);
  vec3 F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough*.7);
  vec3 lit=vec3(.09,.12,.15)+vec3(1.,.93,.84)*max(dot(N,normalize(uTrue*.8+vec3(0.,0.,.6))),0.)*.9;
  vec3 col=env(reflect(rd,N),rough)*F+base*(1.-metal)*lit;
  // The torch lights the copper round it.
  vec3 L=uTorch.xyz-W;float d2=dot(L,L),flick=.8+.2*n(vec2(uClock*17.,3.));
  col+=base*vec3(.35,.55,1.)*uHot.z*flick*max(dot(N,normalize(L)),0.)*.9/(1.+d2*45.);
  col+=emis;
  col*=(1.-occl)*(1.-.6*smoothstep(.9,2.6,abs(W.x)));
  return col;
}

// The solder ring just outside a coupling mouth. It runs both ways round from where the wire touches.
void fillet(float sgn,float fill,float aw,float hot,inout vec3 col){
  if(fill<=0.)return;
  vec3 o=ro,d=rd;o.x*=sgn;d.x*=sgn;
  const float lo=SOCK,hi=SOCK+.010,k=.78;
  float A=.1430-k*(o.x-lo);
  float a=dot(d.yz,d.yz)-k*k*d.x*d.x,b=dot(o.yz,d.yz)+A*k*d.x,h=b*b-a*(dot(o.yz,o.yz)-A*A);
  if(h<=0.||a<=0.)return;
  float t=(-b-sqrt(h))/a,x=o.x+t*d.x;
  if(t<=0.||t>=tHit||x<lo||x>hi)return;
  vec3 P=o+t*d;float ang=atan(P.y,P.z);
  float front=PI*fill*1.04-abs(atan(sin(ang-aw),cos(ang-aw)));
  float cov=smoothstep(0.,.035,front);
  if(cov<=0.)return;
  float u=(x-lo)/(hi-lo);
  vec3 N=normalize(vec3(mix(1.1,.35,u),normalize(P.yz)));N.x*=sgn;
  vec3 base=vec3(.86,.88,.88);
  vec3 c=env(reflect(rd,N),mix(.16,.06,hot))*(base+(1.-base)*pow(1.-max(dot(N,-rd),0.),5.))*1.5+base*.10;
  c+=vec3(1.,.82,.55)*exp(-front*front*700.)*hot*1.8;
  col=mix(col,c,cov);
  if(cov>.9)tHit=t;
}

float chord(float r,float b,float h){return (sqrt(max(r*r-h*h,0.))-sqrt(max(b*b-h*h,0.)))/sqrt(r*r-b*b);}

vec3 render(vec2 frag){
  vec2 s=(frag-.5*uRes)/uRes.y*2.-uView.yz;
  ro=uCam;rd=normalize(uFw+uView.x*(s.x*uRt+s.y*uUp));
  vec3 col=backdrop(rd);
  tHit=1e9;hKind=-1.;hAux=0.;hEdge=1.;hCount=0.;
  float stopX=uParts.x;
  tube(vec3(0.),-8.,-stopX,R0,B0,0.);tube(vec3(0.),stopX,8.,R0,B0,0.);
  if(uParts.y>0.){tube(uOld,-STUB,STUB,R0,B0,3.);tube(uOld,-OLDH,OLDH,R1,B1,1.);}
  if(uParts.z>0.)tube(uNew,-SOCK,SOCK,R1,B1,2.);
  if(hKind>=0.){
    float soft=hCount<1.5&&hEnd==0.?clamp(hEdge/(2.*uView.x*tHit/uRes.y),0.,1.):1.;
    col=mix(col,surface(),soft);
  }
  fillet(1.,uJoint.x,uWick.x,uHot.x,col);
  fillet(-1.,uJoint.y,uWick.y,uHot.y,col);

  // Backlit water: a tight jet, a torn rim, then free drops that fall away from the core.
  float reach=uWork.y;
  vec2 w=(s-uSpray.xy)/uSprayK.x,jv=uSpray.zw,jn=vec2(-jv.y,jv.x);
  float jt=dot(w,jv)/uSprayK.y;
  if(reach>0.&&jt>0.&&jt<.5*reach+.02){
    float offset=dot(w,jn)-(.55+1.6*(1.-reach))*jt*jt*dot(uSprayK.zw,jn);
    float pulse=n(vec2(jt*102.-uClock*13.,4.));
    float d=offset/(.0022+.0010*pulse);
    float core=(1.-smoothstep(.042*reach,.115*reach,jt))*gauss(d*.84);
    col=mix(col,vec3(.02,.045,.06)+vec3(.9,1.,1.05)*gauss((d-.48)*2.2)*(.48+.52*pulse),core);
    float tail=smoothstep(.027,.098,jt)*(1.-smoothstep(.22*reach,.5*reach,jt));
    float cloud=gauss(offset/(.004+.14*jt))*tail;
    col=mix(col,vec3(.16,.21,.24),cloud*(.06+.3*n(vec2(jt*135.-uClock*9.,offset*420.))));
    for(int i=0;i<6;i++){
      float k=float(i),phase=jt*22.-uClock*(3.4+.27*k)+k*.38,id=floor(phase),r=hash(vec2(id,k));
      float dx=fract(phase)-.5;
      float dy=offset-jt*((k-2.5)*.062+(r-.5)*.068);
      float streak=(1.-smoothstep(.09+.09*r,.30+.14*r,abs(dx)))*gauss(dy/(.00085+.00055*r));
      col=mix(col,mix(vec3(.10,.17,.2),vec3(1.1,1.2,1.2),r),tail*streak*(.46+.50*r));
    }
  }
  // Drops let go of the underside.
  if(uDrip.z>0.){
    vec2 g=uSprayK.zw,gn=vec2(-g.y,g.x);
    for(int i=0;i<3;i++){
      float k=float(i),ph=fract(uClock*(.62+.11*k)+k*.37),fall=ph*ph*.62;
      vec2 q=(s-uDrip.xy)/uSprayK.x-g*fall-gn*(k-1.)*.035;
      float drop=1.-smoothstep(.0045,.0075,length(vec2(dot(q,gn),dot(q,g)/(1.+3.*ph))));
      col=mix(col,vec3(.10,.15,.18)+vec3(.9,1.,1.05)*gauss((dot(q,gn)-.002)*420.),drop*uDrip.z*(1.-ph*ph));
    }
  }
  // Torch: a brass nozzle and its flame, in front of everything.
  if(uHot.z>0.){
    vec2 ab=uFlame.zw-uFlame.xy;float len=length(ab);vec2 dir=ab/len,pf=s-uFlame.xy;
    float u=dot(pf,dir)/len,dp=dot(pf,vec2(-dir.y,dir.x))/uTorch.w;
    float flick=n(vec2(u*7.-uClock*15.,dp*30.)),lick=.82+.36*flick;
    float outer=gauss(dp/(mix(.034,.013,clamp(u,0.,1.))*lick))*smoothstep(-.03,.08,u)*(1.-smoothstep(.8,1.18,u));
    float inner=gauss(dp/(.0125*max(1.-u*1.9,.02)))*step(0.,u)*(1.-smoothstep(.3,.52,u));
    col+=uHot.z*(vec3(.08,.26,1.1)*outer*(.7+.4*flick)+vec3(.6,.95,1.3)*inner*2.2);
    vec2 tip=(s-uFlame.zw)/uTorch.w;
    col+=uHot.z*vec3(1.,.42,.10)*gauss(length(tip*vec2(1.,1.6))/.05)*.5*(.7+.5*flick);
    if(u<0.&&u>-3.&&abs(dp)<.026){
      float cyl=dp/.026;
      vec3 brass=vec3(.50,.36,.14)*(.2+1.5*gauss((cyl+.35)*2.2))+vec3(.5,.6,.8)*gauss((cyl-.8)*5.)*.2;
      brass+=vec3(.10,.25,.6)*uHot.z*smoothstep(-.25,0.,u)*.6;
      col=mix(col,brass,1.-smoothstep(.0235,.026,abs(dp)));
    }
  }
  // Solder wire.
  if(uHot.w>0.){
    vec2 ab=uWire.zw-uWire.xy;float len=length(ab);vec2 dir=ab/len,pf=s-uWire.xy;
    float u=dot(pf,dir)/len,dp=dot(pf,vec2(-dir.y,dir.x))/uTorch.w;
    if(u<1.&&abs(dp)<.0062){
      float cyl=dp/.0062;
      vec3 wire=vec3(.16,.17,.18)+vec3(.8,.84,.86)*gauss((cyl+.3)*2.4);
      wire+=vec3(1.,.7,.4)*smoothstep(.9,1.,u)*.8;
      col=mix(col,wire,(1.-smoothstep(.0048,.0062,abs(dp)))*uHot.w);
    }
  }
  col=1.-exp(-col*1.25);
  col=pow(col,vec3(1./2.2));

  // Pressure test, seen through the copper: the same radiograph as the loupe above, as a window
  // across the pipe. Water runs through the bore, solder fills both sockets, nothing gets out.
  // The water that rises at the end shows the same view below its surface.
  if(uXray.z>0.||wet>0.){
    vec3 np=normalize(uFw-vec3(uFw.x,0.,0.));
    float tp=-dot(ro,np)/dot(rd,np);vec3 Q=ro+tp*rd;
    float xw=Q.x,v=dot(Q,cross(np,vec3(1.,0.,0.))),hh=abs(v);
    float px=2.*uView.x*tp/uRes.y,open=uXray.y*2.,cr=min(.06,.27*open);
    float vo=v+.13*(1.-open);
    vec2 bq=abs(vec2(xw-uXray.x,vo))-vec2(uXray.y,.27*open)+cr;
    float e1=length(max(bq,0.))+min(max(bq.x,bq.y),0.)-cr;
    float inside=max((1.-smoothstep(-px,px,e1))*smoothstep(0.,.25,uXray.z),wet);
    if(inside>0.){
      vec3 film=vec3(.035,.075,.14)*(1.-.25*smoothstep(.2,.9,hh));
      vec2 g=fract(vec2(xw,v)*10.);
      film+=vec3(.02,.04,.06)*(smoothstep(1.-px*14.,1.,g.x)+smoothstep(1.-px*14.,1.,g.y))*.5;
      float lum=0.;
      float lw=px*1.3;
      if(abs(xw)>stopX)lum+=chord(R0,B0,hh)*.6+.3*gauss((hh-R0)/lw)+.2*gauss((hh-B0)/lw);
      // Under water mid-repair the gap can be empty: show a fitting only while one sits on the pipe.
      float fit=max(uParts.z*(1.-smoothstep(0.,.05,length(uNew))),uParts.y*(1.-smoothstep(0.,.05,length(uOld))));
      if(abs(xw)<SOCK)lum+=fit*(chord(R1,B1,hh)*.6+.34*gauss((hh-R1)/lw)+.2*gauss((hh-B1)/lw)+.3*gauss((abs(xw)-SOCK)/lw)*step(hh,R1));
      float fill=xw>0.?uJoint.x:uJoint.y;
      lum+=step(stopX,abs(xw))*step(abs(xw),SOCK+.010)*fill*chord(.1405,R0,hh)*1.15;
      float bore=abs(xw)<stopX?B1:B0;
      float inb=(1.-smoothstep(bore-px*2.,bore,hh))*(abs(xw)<stopX?fit:1.);
      float behind=1.-smoothstep(-.05,.03,xw-uXray.w);
      float flow=n(vec2(xw*26.-uClock*7.,v*90.))*.5+n(vec2(xw*9.-uClock*4.,v*30.+4.))*.5;
      float round_=sqrt(max(1.-hh*hh/(bore*bore),0.));
      lum+=inb*behind*(.09+.22*flow*round_);
      vec2 bc=vec2(xw*14.-uClock*5.,v*14.);vec2 bi=floor(bc);
      float bub=(1.-smoothstep(.10,.16,length(fract(bc)-.5-.25*(vec2(hash(bi),hash(bi+7.))-.5))))*step(.82,hash(bi+3.));
      lum+=inb*behind*bub*.22;
      lum+=inb*gauss((xw-uXray.w)*9.)*(.35+.55*n(vec2(v*60.,uClock*9.)))*round_*min(1.,uXray.z*8.);
      lum*=1.+.3*wet;
      vec3 xr=mix(film,vec3(.42,.68,.86),clamp(lum*1.2,0.,1.));
      xr=mix(xr,vec3(.93,.97,1.),smoothstep(.8,1.08,lum));
      col=mix(col,xr,inside);
    }
    // Window edges, with ruler marks like the loupe rim.
    float line=1.-smoothstep(.4*px,1.7*px,abs(e1));
    float mark=fract(v*20.),long_=step(abs(fract(v*4.+.5)-.5),.06);
    float tick=(1.-smoothstep(.06,.12,min(mark,1.-mark)))*step(e1,0.)*step(-mix(.010,.020,long_),e1)*step(abs(vo),.27*open-cr);
    col=mix(col,vec3(.89,.95,.99),max(line,tick*.75)*smoothstep(.02,.3,uXray.z)*.9);
  }
  return col;
}

void main(){
  vec2 f=gl_FragCoord.xy;
  // Water rises up the picture ahead of the next band. near and far are CSS px below the near and
  // far edge of its surface; the strip between them is the surface seen from just above.
  float k=uWater.w,wx=f.x/k,wy=f.y/k,ph=uWave.x,near=-99.,far=-99.,deep=1.,body=0.;
  if(uWater.z>0.){
    near=(uWater.x-f.y)/k+uWave.y*(.62*sin(wx*.021+ph)+.38*sin(wx*.047-ph*1.7));
    // A pointer dragged across the picture sends ripples out along the surface.
    near+=uWave.w*9.*cos(abs(wx-uWave.z)*.075-ph*7.)*gauss((wx-uWave.z)/130.);
    far=near+9.+uWave.y*(1.+.7*sin(wx*.013-ph*.6)+.3*sin(wx*.034+ph*1.3));
    deep=uWater.y/k;
    if(near>=deep){pixel=vec4(NAVY,1.);return;}
    body=smoothstep(-1.,1.,near);
  }
  wet=body;
  // Under water the picture is bent: lifted at the surface, then swaying.
  vec2 bend=body*k*vec2(2.5*sin(wy*.05+ph*1.6),5.+near*.12+min(near*.15,1.)*(3.*sin(wx*.045+ph*2.1)+2.*sin(wx*.1-ph*2.9)));
  vec3 col=render(f-bend);
  vec2 uv=f/uRes;
  col*=1.-.2*min(1.,length(uv-.5)*1.6);
  col+=(hash(f)-.5)*.014;
  if(far>-70.){
    float sink=smoothstep(0.,deep,near);
    // Shafts of light through the surface, and a few bubbles on their way up.
    float sl=wx+wy*.42;
    float net=n(vec2(sl*.034+ph*.22,3.))*n(vec2(sl*.0113-ph*.1,9.));
    net=net*net*3.2;
    vec2 bc=vec2(wx*.03,wy*.03-ph*1.3),bi=floor(bc);
    float br=hash(bi);
    vec2 bo=fract(bc)-.5-.5*(vec2(hash(bi+5.),hash(bi+9.))-.5)-vec2(.07*sin(ph*4.+br*40.),0.);
    float rad=.05+.09*br,bub=step(.7,br)*(1.-smoothstep(.0,.03,abs(length(bo)-rad)))*(.5+.5*smoothstep(-rad,rad,bo.y));
    float shallow=body*(1.-sink)*(1.-sink);
    col+=vec3(.14,.30,.44)*net*shallow+vec3(.55,.78,.95)*bub*shallow*smoothstep(4.,26.,near);
    col=mix(col,mix(vec3(.10,.26,.44),NAVY,smoothstep(0.,.7,sink)),body*(.06+.94*sink*sink*sink));
    float top=smoothstep(-1.,1.,far)*(1.-body);
    col=mix(col,vec3(.40,.62,.82)+.10*sin(wx*.03+ph*2.3),top*(.42+.2*sin(wx*.017-ph)));
    // Where the surface crosses the copper it glints, and lights the metal just above it.
    float onPipe=1.-smoothstep(uPipe.z*.82,uPipe.z*1.04,abs(wy-uPipe.x-uPipe.y*wx));
    col+=vec3(.10,.27,.44)*onPipe*step(near,0.)*exp(near/18.)*(.7+.3*sin(wx*.09+ph*5.));
    col+=vec3(.72,.88,1.)*(.5*gauss(near*.55)*(1.+1.5*onPipe)+.16*gauss(far*.7));
  }
  pixel=vec4(col,1.);
}
