#version 300 es
precision highp float;
out vec4 pixel;
// scene.ts owns the timeline and the camera; this file only draws what it is told.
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
uniform vec4 uFlame;  // nozzle mouth xy, flame tip xy (screen units)
uniform vec4 uWire;   // far end xy, tip xy (screen units)
uniform vec4 uTorch;  // flame position in the scene, screen units per scene unit there
uniform vec4 uSpray;  // pinhole xy, jet direction xy (screen units)
uniform vec4 uSprayK; // screen units per scene unit, jet length factor, gravity xy
uniform vec4 uDrip;   // drip origin xy, amount, screen units per scene unit
uniform vec4 uXray;   // window centre along the pipe, half width, strength, water front
uniform sampler2D uNoise;
uniform vec2 uWick;   // angle round the pipe where the wire touches: right, left
uniform vec4 uWater;  // rising water: surface height and fully opaque depth (canvas px), amount, canvas px per CSS px
uniform vec4 uDeep;   // light in the deep water, 0 until the rise covers the next band's edge; how far this picture
                      // has left with the page, so the shafts stay put on the screen; the band's edge (CSS px);
                      // how far shafts and bubbles fade there while both pictures move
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

vec3 ro, rd, hP, hN;
float tHit, hKind, hEnd, hRad, hAux, hEdge, hCount;
float wet; // 1 under the rising water, where the pipe is seen through like the pressure test
// One length of tube: the barrel, the cut face that looks at the camera, and the wall seen down the bore.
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
  float keyAngle=el-.92-uWork.w*.24;
  float key=gauss(keyAngle/(.14+w));
  key*=.72+.28*smoothstep(.03,.09,abs(fract(d.x*1.3+.2)-.5))+.5*gauss((d.x-uWork.z*.55)/.4);
  c+=vec3(1.,.93,.84)*key*2.7/(1.+ro_*4.);
  // A narrow strip of reflected light along the lower edge of the softbox.
  c+=vec3(1.,.83,.64)*gauss((keyAngle+.18)/(.014+w*.55))*.48/(1.+ro_*6.);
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
  vec3 P=hP,N=hN;float x=P.x,a=atan(P.y,P.z),stopX=x<0.?uParts.x:uView.w;
  vec3 W=ro+tHit*rd;
  vec2 mm=vec2(x,a*hRad);
  // The marks travel with the retained pipe as it is sprung aside.
  if(hKind==0.)mm.x-=sign(x)*(stopX-STUB);
  float oxide=stone(mm*23.+5.),fine=n(mm*320.),pits=n(mm*760.);
  float grain=n(vec2(mm.x*14.+a*.8,a*178.));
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
    base=vec3(.96,.48,.27)*(.89+.10*oxide+.12*grain);
    rough=.115+.07*grain+.035*fine;
  }
  if(hEnd==0.){
    if(hKind==1.||hKind==3.){
      // The pinhole, the wet metal round it and the run down to the underside.
      vec2 scar=mm-vec2(.202,.159*.97);float h=length(scar*vec2(.87,1.));
      float wet=gauss(h*19.)*float(hKind==1.);
      float run=gauss((scar.x-.004*sin(a*3.))*145.)*smoothstep(-.45,-.38,scar.y)*(1.-smoothstep(-.01,.004,scar.y));
      wet=max(wet,run*.85);
      base*=1.-.45*wet;rough=mix(rough,.05,wet);metal=mix(metal,.9,wet*.6);
      emis+=vec3(.11,.18,.21)*run*(1.-run)*smoothstep(.31,.72,fine);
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
      float seated=uParts.z*(1.-smoothstep(0.,.05,length(uNew)))*(1.-smoothstep(SOCK,SOCK+.065,stopX));
      float gap=max(abs(x)-SOCK,0.);
      occl+=(.43*exp(-gap*36.)+.44*exp(-gap*125.))*seated;
    }
    if(hKind!=1.&&hKind!=3.){
      // Heat tint fans out from each socket and stays; the glow dies with the flame.
      float d=abs(abs(W.x)-SOCK);
      float tint=W.x>0.?uJoint.z:uJoint.w,hot=W.x>0.?uHot.x:uHot.y;
      float th=tint*exp(-d*(hKind==2.?15.:17.))*(.62+.6*oxide);
      base*=mix(vec3(1.),temper(clamp(th*.86,0.,1.)),.72);
      emis=vec3(.9,.22,.04)*hot*exp(-d*14.)*.2*(.7+.3*fine);
    }
    // Brushed metal scatters the reflection a little; fittings carry a rolled lip at each mouth.
    float a2=a+.009*(fine-.5)+.016*(grain-.5);
    N=vec3(0.,sin(a2),cos(a2));
    if(hKind==1.||hKind==2.){
      float half_=hKind==1.?OLDH:SOCK,edge=abs(abs(x)-half_);
      float lip=1.-smoothstep(0.,.008,edge);
      N=normalize(N+vec3(sign(x)*(lip-.14*gauss((edge-.014)*180.)),0.,0.));
    }
  }else if(hEnd==1.){
    // A cut face: fresh copper with fine turned circles.
    float r=length(P.yz);
    base=(hKind==1.?vec3(.5,.24,.13):vec3(.93,.51,.30));rough=.25;
    float rim=(hKind==2.||hKind==1.) ? .008 : .003;
    float bevel=1.-smoothstep(0.,rim,hRad-r);
    N=normalize(N+vec3(0.,P.yz/r)*bevel);
    base*=.88+.20*n(vec2(r*1650.,a*3.));
  }else{
    // Only the first few millimetres of the bore catch the studio lights.
    base=vec3(.42,.16,.068)*(.8+.25*grain);rough=.48;metal=.78;
    occl=.97*(1.-exp(-hAux*18.));
  }
  if(hKind==2.){
    // As the pipe enters the socket it cuts off light reaching the inside lip.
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
  // The torch lights the copper round it.
  vec3 L=uTorch.xyz-W;float d2=dot(L,L),flick=.8+.2*n(vec2(uClock*17.,3.));
  col+=vec3(.08,.27,.85)*uHot.z*flick*max(dot(N,normalize(L)),0.)/(1.+d2*90.);
  col+=emis;
  col*=max(1.-occl,0.)*(1.-.6*smoothstep(.9,2.6,abs(W.x)));
  return col;
}

const float BEAD_END=SOCK+.012, BEAD_RADIUS=.1449;
// The solder ring just outside a coupling mouth. It runs both ways round from where the wire touches.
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
  // Concave meniscus. Small changes along the bead break the reflection of the torch.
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

float chord(float r,float b,float h){return (sqrt(max(r*r-h*h,0.))-sqrt(max(b*b-h*h,0.)))/sqrt(r*r-b*b);}

// Deep water below the rise. water.frag draws the same light in the band under this picture, so the
// shafts carry on across the join. How bright it is depends only on the place on the screen, and
// is even over the top third, where both pictures move: that one comes a frame or two late, and any
// difference would show as a line where they meet.
vec3 under(vec2 w,float ph){
  float on=uDeep.x,tall=uRes.y/uWater.w,lit=on*exp(-max(.7*tall-w.y,.14*tall)/(.4*tall));
  float sl=w.x+w.y*.42;
  float net=n(vec2(sl*.034+ph*.22,3.))*n(vec2(sl*.0113-ph*.1,9.));
  float clean=1.-uDeep.w*(1.-smoothstep(40.,150.,w.y-uDeep.y-uDeep.z));
  net=net*net*3.2*clean;
  vec2 bc=vec2(w.x*.03,w.y*.03-ph*1.3),bi=floor(bc);
  float br=hash(bi);
  vec2 bo=fract(bc)-.5-.5*(vec2(hash(bi+5.),hash(bi+9.))-.5)-vec2(.07*sin(ph*4.+br*40.),0.);
  float rad=.05+.09*br,bub=step(.7,br)*(1.-smoothstep(.0,.03,abs(length(bo)-rad)))*(.5+.5*smoothstep(-rad,rad,bo.y));
  vec3 c=mix(NAVY,vec3(.10,.26,.44),.8*lit);
  c+=vec3(.14,.30,.44)*net*(.07*on+.93*lit*lit);
  return c+vec3(.55,.78,.95)*bub*clean*(.05*on+.6*lit*lit);
}

vec3 render(vec2 frag){
  vec2 s=(frag-.5*uRes)/uRes.y*2.-uView.yz;
  ro=uCam;rd=normalize(uFw+uView.x*(s.x*uRt+s.y*uUp));
  vec3 col=backdrop(rd);
  tHit=1e9;hKind=-1.;hAux=0.;hEdge=1.;hCount=0.;
  tube(vec3(0.),-8.,-uParts.x,R0,B0,0.);tube(vec3(0.),uView.w,8.,R0,B0,0.);
  if(uParts.y>0.){tube(uOld,-STUB,STUB,R0,B0,3.);tube(uOld,-OLDH,OLDH,R1,B1,1.);}
  vec3 ray=rd;
  if(uParts.z>0.){
    // Trace the rotating sleeve in its own coordinates, then light it in world space.
    ro-=uNew;
    ro.xy=transpose(uTilt)*ro.xy;
    rd.xy=transpose(uTilt)*rd.xy;
    tube(vec3(0.),-SOCK,SOCK,R1,B1,2.);
    ro=uCam;
    if(hKind!=2.)rd=ray;
  }
  if(hKind>=0.){
    float pixelSize=2.*uView.x*tHit/uRes.y;
    float soft=hCount<1.5&&hEnd==0.?clamp(hEdge/pixelSize,0.,1.):1.;
    // Round the projected corners without tracing a second ray through the scene.
    if(hKind==2.||hKind==1.){
      // Measure both faces in the same plane so the barrel and end cap meet at a tangent.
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
  fillet(1.,uJoint.x,uWick.x,uHot.x,col);
  fillet(-1.,uJoint.y,uWick.y,uHot.y,col);

  // Backlit water: a tight jet, a torn rim, then free drops that fall away from the core.
  float reach=uWork.y;
  vec2 w=(s-uSpray.xy)/uSprayK.x,jv=uSpray.zw,jn=vec2(-jv.y,jv.x);
  float jt=dot(w,jv)/uSprayK.y;
  if(reach>0.&&jt>0.&&jt<.5*reach+.02){
    float offset=dot(w,jn)-(.55+1.6*(1.-reach))*jt*jt*dot(uSprayK.zw,jn);
    float pulse=n(vec2(jt*102.-uClock*13.,4.));
    float d=(offset-.014*jt*(pulse-.5))/(.0023+.0015*pulse+.012*jt);
    float core=(1.-smoothstep(.055*reach,.24*reach,jt))*gauss(d*.84);
    vec3 jet=vec3(.016,.044,.065)+vec3(.74,.94,1.1)*(gauss((d-.55)*3.)+.36*gauss((d+.75)*4.));
    col=mix(col,jet*(.48+.74*pulse),core);
    float tail=smoothstep(.027,.098,jt)*(1.-smoothstep(.22*reach,.5*reach,jt));
    float cloud=gauss(offset/(.004+.14*jt))*tail;
    col=mix(col,vec3(.16,.21,.24),cloud*(.06+.3*n(vec2(jt*135.-uClock*9.,offset*420.))));
    for(int i=0;i<6;i++){
      float k=float(i),phase=jt*33.-uClock*(6.4+.57*k)+k*.38,id=floor(phase),r=hash(vec2(id,k));
      float dx=fract(phase)-.5;
      float dy=offset-jt*((k-2.5)*.031+(r-.5)*.11);
      float streak=gauss(dx/(.055+.21*r*r))*gauss(dy/(.00078+.0011*r));
      col=mix(col,mix(vec3(.10,.17,.2),vec3(1.1,1.2,1.2),r),tail*streak*(.46+.50*r));
    }
  }
  // A bead swells under the wet track. Its neck narrows as the previous drop falls.
  if(uDrip.z>0.){
    vec2 g=uSprayK.zw,gn=vec2(-g.y,g.x);
    vec2 delta=(s-uDrip.xy)/uDrip.w;
    vec2 local=vec2(dot(delta,gn),dot(delta,g));
    if(abs(local.x)<.016&&local.y>-.012){
      float phase=fract(uClock*1.67+.37);
      float grow=smoothstep(.08,.93,phase);
      float stretch=smoothstep(.75,1.,phase);
      for(int i=0;i<2;i++){
        bool free=i==1;
        float radius=free ? .010 : mix(.003,.010,grow);
        float centre=free ? .017+.055*phase+1.55*phase*phase : .007*grow+.010*stretch;
        vec2 q=(local-vec2(0.,centre))/radius;
        q.y/=free ? 1.+.32*exp(-phase*12.)+.85*phase : 1.+.32*stretch;
        float edge=length(q);
        if(!free){
          float neck=length(vec2(q.x/(1.-.71*stretch),local.y/(.004+.010*grow)));
          edge=min(edge,neck);
        }
        float coat=1.-smoothstep(.83,1.06,edge);
        float gleam=gauss(length(q-vec2(-.35,-.37))*4.)+.44*gauss((edge-.76)*7.)*smoothstep(-.5,.7,q.y);
        vec3 glass=vec3(.015,.038,.055)+vec3(.85,1.,1.18)*gleam+vec3(.08,.105,.12)*edge*edge;
        col=mix(col,glass,coat*uDrip.z);
      }
    }
  }
  // Torch: a brass nozzle and its flame, in front of everything.
  if(uHot.z>0.){
    vec2 ab=uFlame.zw-uFlame.xy;float len=length(ab);vec2 dir=ab/len,pf=s-uFlame.xy;
    float u=dot(pf,dir)/len,dp=dot(pf,vec2(-dir.y,dir.x))/uTorch.w;
    float flick=n(vec2(u*7.-uClock*15.,dp*30.)),lick=.82+.36*flick;
    dp+=.009*(flick-.5)*smoothstep(.24,.95,u);
    float width=mix(.017,.034,smoothstep(0.,.34,u))-.021*smoothstep(.36,1.1,u);
    float outer=gauss(dp/(width*lick))*smoothstep(-.12,.25,u)*(1.-smoothstep(.8,1.18,u));
    float inner=gauss(dp/(.014*max(1.-u*1.48,.02)))*smoothstep(-.015,.055,u)*(1.-smoothstep(.32,.67,u));
    float cone=gauss((abs(dp)-.015*(1.-u))/.004)*smoothstep(0.,.12,u)*(1.-smoothstep(.42,.71,u));
    col+=uHot.z*(vec3(.055,.31,1.65)*outer*(.7+.4*flick)+vec3(.32,.95,1.8)*(inner*1.8+cone*.62));
    vec2 tip=(s-uFlame.zw)/uTorch.w;
    col+=smoothstep(.94,1.,uHot.z)*vec3(1.,.42,.10)*gauss(length(tip*vec2(1.,1.6))/.05)*.5*(.7+.5*flick);
    float nozzle=.026+.003*smoothstep(-.23,-.18,u);
    if(u<.027&&u>-4.&&abs(dp)<nozzle){
      float cyl=dp/nozzle;
      vec3 brass=vec3(.50,.36,.14)*(.2+1.5*gauss((cyl+.35)*2.2))+vec3(.5,.6,.8)*gauss((cyl-.8)*5.)*.2;
      brass*=1.-.55*gauss((u+.12)*95.)-.34*gauss((u+.16)*115.);
      brass+=vec3(.65,.82,1.)*gauss((u+.016)*90.)*(1.-cyl*cyl);
      brass+=vec3(.10,.25,.6)*uHot.z*smoothstep(-.25,0.,u)*.6;
      float rim=length(vec2(cyl,u/.026));
      vec3 opening=vec3(.013,.03,.09)+vec3(.06,.46,1.6)*gauss(cyl*1.8);
      brass=mix(brass,opening,1.-smoothstep(.67,.84,rim));
      float edge=u>0. ? rim : abs(cyl);
      col=mix(col,brass,1.-smoothstep(.93,1.,edge));
    }
  }
  // Solder wire.
  if(uHot.w>0.){
    vec2 ab=uWire.zw-uWire.xy;float len=length(ab);vec2 dir=ab/len,pf=s-uWire.xy;
    float u=dot(pf,dir)/len,dp=dot(pf,vec2(-dir.y,dir.x))/uTorch.w;
    // A gentle feed curve with a fixed tip at the seam.
    dp+=.045*(1.-u)*(1.-u);
    float tipDist=length(vec2(dp,max(u-1.,0.)*len/uTorch.w));
    if(tipDist<.0062){
      float cyl=dp/.0062;
      vec3 wire=vec3(.16,.17,.18)+vec3(.8,.84,.86)*gauss((cyl+.3)*2.4);
      wire+=vec3(1.,.7,.4)*smoothstep(.9,1.,u)*.8;
      col=mix(col,wire,(1.-smoothstep(.0048,.0062,tipDist))*uHot.w);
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
    float stopX=xw<0.?uParts.x:uView.w;
    // Reveal the bore from the repaired pinhole, keeping the outer copper rim in view.
    float px=2.*uView.x*tp/uRes.y;
    float radius=abs(xw)<SOCK?R1:R0;
    float scan=length(vec2(xw-uXray.x,(v+.12*(1.-uXray.z))*.78))-uXray.y;
    float shell=1.-smoothstep(radius-.017,radius,hh);
    float inside=max((1.-smoothstep(-.055,.055,scan))*smoothstep(0.,.20,uXray.z)*shell,wet);
    if(inside>0.){
      vec3 film=vec3(.035,.075,.14)*(1.-.25*smoothstep(.2,.9,hh));
      float lum=0.;
      float lw=px*1.3;
      if(abs(xw)>stopX)lum+=chord(R0,B0,hh)*.6+.3*gauss((hh-R0)/lw)+.2*gauss((hh-B0)/lw);
      // Under water mid-repair the gap can be empty: show a fitting only while one sits on the pipe.
      float fit=max(uParts.z*(1.-smoothstep(0.,.05,length(uNew))),uParts.y*(1.-smoothstep(0.,.05,length(uOld))));
      if(abs(xw)<SOCK)lum+=fit*(chord(R1,B1,hh)*.6+.34*gauss((hh-R1)/lw)+.2*gauss((hh-B1)/lw)+.3*gauss((abs(xw)-SOCK)/lw)*step(hh,R1));
      float fill=xw>0.?uJoint.x:uJoint.y;
      float seal=smoothstep(stopX-.003,stopX+.005,abs(xw))*(1.-smoothstep(SOCK,BEAD_END,abs(xw)));
      lum+=seal*fill*chord(BEAD_RADIUS,R0,hh)*.77;
      float bore=abs(xw)<stopX?B1:B0;
      float inb=(1.-smoothstep(bore-px*2.,bore,hh))*(abs(xw)<stopX?fit:1.);
      // The centre advances faster than water against the wall. Carry the small
      // ripples and trapped air downstream instead of flashing a stripe across it.
      float round_=sqrt(max(1.-hh*hh/(bore*bore),0.));
      float along=xw-uClock*.50;
      float wave=n(vec2(along*8.,v*18.))-.5;
      float stream=v+.025*wave;
      float flow=n(vec2(along*17.,stream*90.));
      float front=xw-uXray.w+.115*(1.-round_)+.044*wave+.013*(flow-.5);
      float behind=1.-smoothstep(-.018,.004,front);
      float ripple=gauss((flow-.68)*8.);
      lum+=inb*behind*(.08+.11*flow+.11*round_+.12*ripple+.15*gauss((hh-bore+.012)*125.));
      vec2 bc=vec2(along*18.,stream*21.),bi=floor(bc);
      vec2 q=fract(bc)-.5-.52*(vec2(hash(bi),hash(bi+7.))-.5);
      float seed=hash(bi+3.),r=.04+.115*seed*seed;
      float air=gauss((length(q)-r)*34.)*.24+gauss(length(q+vec2(.36,.54)*r)*23.)*.45;
      lum+=inb*behind*air*step(.64,seed);
      lum+=inb*(.46*gauss(front*100.)+.21*gauss((front+.035)*28.))*round_*min(1.,uXray.z*8.);
      lum*=1.+.3*wet;
      vec3 xr=mix(film,vec3(.42,.68,.86),clamp(lum*1.2,0.,1.));
      xr=mix(xr,vec3(.93,.97,1.),smoothstep(.8,1.08,lum));
      xr+=col*.14*(1.-wet)+vec3(.01,.07,.085)*behind*inb*round_;
      col=mix(col,xr,inside);
    }
  }
  return col;
}

void main(){
  vec2 f=gl_FragCoord.xy;
  // Water rises up the picture ahead of the next band. near and far are CSS px below the near and
  // far edge of its surface; the strip between them is the surface seen from just above.
  float k=uWater.w,wx=f.x/k,wy=f.y/k,ph=uWave.x,near=-99.,far=-99.,deep=1.,body=0.;
  vec3 below=NAVY;
  if(uWater.z>0.){
    near=(uWater.x-f.y)/k+uWave.y*(.62*sin(wx*.021+ph)+.38*sin(wx*.047-ph*1.7));
    // A pointer dragged across the picture sends ripples out along the surface.
    near+=uWave.w*9.*cos(abs(wx-uWave.z)*.075-ph*7.)*gauss((wx-uWave.z)/130.);
    far=near+9.+uWave.y*(1.+.7*sin(wx*.013-ph*.6)+.3*sin(wx*.034+ph*1.3));
    deep=uWater.y/k;
    below=under(vec2(wx,wy+uDeep.y),ph);
    if(near>=deep){pixel=vec4(below+(hash(f)-.5)*.010,1.);return;}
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
    float wl=wy+uDeep.y,sl=wx+wl*.42;
    float net=n(vec2(sl*.034+ph*.22,3.))*n(vec2(sl*.0113-ph*.1,9.));
    net=net*net*3.2;
    vec2 bc=vec2(wx*.03,wl*.03-ph*1.3),bi=floor(bc);
    float br=hash(bi);
    vec2 bo=fract(bc)-.5-.5*(vec2(hash(bi+5.),hash(bi+9.))-.5)-vec2(.07*sin(ph*4.+br*40.),0.);
    float rad=.05+.09*br,bub=step(.7,br)*(1.-smoothstep(.0,.03,abs(length(bo)-rad)))*(.5+.5*smoothstep(-rad,rad,bo.y));
    float shallow=body*(1.-sink)*(1.-sink);
    col+=vec3(.14,.30,.44)*net*shallow+vec3(.55,.78,.95)*bub*shallow*smoothstep(4.,26.,near);
    col=mix(col,mix(vec3(.10,.26,.44),below,smoothstep(0.,.7,sink)),body*(.06+.94*sink*sink*sink));
    float top=smoothstep(-1.,1.,far)*(1.-body);
    col=mix(col,vec3(.40,.62,.82)+.10*sin(wx*.03+ph*2.3),top*(.42+.2*sin(wx*.017-ph)));
    // Where the surface crosses the copper it glints, and lights the metal just above it.
    float onPipe=1.-smoothstep(uPipe.z*.82,uPipe.z*1.04,abs(wy-uPipe.x-uPipe.y*wx));
    col+=vec3(.10,.27,.44)*onPipe*step(near,0.)*exp(near/18.)*(.7+.3*sin(wx*.09+ph*5.));
    col+=vec3(.72,.88,1.)*(.5*gauss(near*.55)*(1.+1.5*onPipe)+.16*gauss(far*.7));
  }
  pixel=vec4(col,1.);
}
