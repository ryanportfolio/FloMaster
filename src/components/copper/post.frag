#version 300 es
precision highp float;
out vec4 pixel;
// Pass 2 of the copper repair scene: spray, drip, torch, solder wire, tone-mapping, X-ray pressure
// test and rising water. Samples Pass 1's linear HDR copper image from uBase.
uniform vec2 uRes;
uniform vec3 uCam, uRt, uUp, uFw;
uniform vec4 uView;
uniform float uClock;
uniform vec4 uParts;
uniform vec3 uOld, uNew;
uniform vec4 uWork;
uniform vec4 uJoint;
uniform vec4 uHot;
uniform vec4 uFlame;
uniform vec4 uWire;
uniform vec4 uTorch;
uniform vec4 uSpray;
uniform vec4 uSprayK;
uniform vec4 uDrip;
uniform vec4 uXray;
uniform sampler2D uNoise;
uniform sampler2D uBase;
uniform vec4 uWater;
uniform vec4 uDeep;
uniform vec4 uWave;
uniform vec3 uPipe;
uniform int uZero;
uniform float uPack;

const vec3 NAVY=vec3(.10588,.20784,.33725);
const float R0=.135, B0=.122, R1=.159, B1=.136, SOCK=.315;
const float BEAD_END=SOCK+.012, BEAD_RADIUS=.1449;

float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){return texture(uNoise,(p+.5)/256.).r;}
float gauss(float x){return exp(-x*x);}
float chord(float r,float b,float h){return (sqrt(max(r*r-h*h,0.))-sqrt(max(b*b-h*h,0.)))/sqrt(r*r-b*b);}

vec3 under(vec2 w,float ph,out float oNet,out float oBub){
  float on=uDeep.x,tall=uRes.y/uWater.w,lit=on*exp(-max(.7*tall-w.y,.14*tall)/(.4*tall));
  float sl=w.x+w.y*.42;
  float net0=n(vec2(sl*.034+ph*.22,3.))*n(vec2(sl*.0113-ph*.1,9.));
  net0=net0*net0*3.2;
  float clean=1.-uDeep.w*(1.-smoothstep(40.,150.,w.y-uDeep.y-uDeep.z));
  float net=net0*clean;
  vec2 bc=vec2(w.x*.03,w.y*.03-ph*1.3),bi=floor(bc);
  float br=hash(bi);
  vec2 bo=fract(bc)-.5-.5*(vec2(hash(bi+5.),hash(bi+9.))-.5)-vec2(.07*sin(ph*4.+br*40.),0.);
  float rad=.05+.09*br,bub=step(.7,br)*(1.-smoothstep(.0,.03,abs(length(bo)-rad)))*(.5+.5*smoothstep(-rad,rad,bo.y));
  oNet=net0;oBub=bub;
  vec3 c=mix(NAVY,vec3(.10,.26,.44),.8*lit);
  c+=vec3(.14,.30,.44)*net*(.07*on+.93*lit*lit);
  return c+vec3(.55,.78,.95)*bub*clean*(.05*on+.6*lit*lit);
}

void main(){
  vec2 f=gl_FragCoord.xy;
  float k=uWater.w,wx=f.x/k,wy=f.y/k,ph=uWave.x,near=-99.,far=-99.,deep=1.,body=0.,uNet=0.,uBub=0.;
  vec3 below=NAVY;
  if(uWater.z>0.){
    near=(uWater.x-f.y)/k+uWave.y*(.62*sin(wx*.021+ph)+.38*sin(wx*.047-ph*1.7));
    near+=uWave.w*9.*cos(abs(wx-uWave.z)*.075-ph*7.)*gauss((wx-uWave.z)/130.);
    far=near+9.+uWave.y*(1.+.7*sin(wx*.013-ph*.6)+.3*sin(wx*.034+ph*1.3));
    deep=uWater.y/k;
    below=under(vec2(wx,wy+uDeep.y),ph,uNet,uBub);
    if(near>=deep){pixel=vec4(below+(hash(f)-.5)*.010,1.);return;}
    body=smoothstep(-1.,1.,near);
  }
  float wet=body;
  vec2 bend=body*k*vec2(2.5*sin(wy*.05+ph*1.6),5.+near*.12+min(near*.15,1.)*(3.*sin(wx*.045+ph*2.1)+2.*sin(wx*.1-ph*2.9)));
  vec2 frag=f-bend;
  vec2 s=(frag-.5*uRes)/uRes.y*2.-uView.yz;
  vec3 col=texture(uBase,frag/uRes).rgb;
  if(uPack>.5){col*=col;col=col/max(1.-col,vec3(1e-4));}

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
    for(int i=uZero;i<6;i++){
      float fi=float(i),phase=jt*33.-uClock*(6.4+.57*fi)+fi*.38,id=floor(phase),r=hash(vec2(id,fi));
      float dx=fract(phase)-.5;
      float dy=offset-jt*((fi-2.5)*.031+(r-.5)*.11);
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
      for(int i=uZero;i<2;i++){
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

  // Pressure test, seen through the copper.
  if(uXray.z>0.||wet>0.){
    vec3 ro=uCam,rd=normalize(uFw+uView.x*(s.x*uRt+s.y*uUp));
    vec3 np=normalize(uFw-vec3(uFw.x,0.,0.));
    float tp=-dot(ro,np)/dot(rd,np);vec3 Q=ro+tp*rd;
    float xw=Q.x,v=dot(Q,cross(np,vec3(1.,0.,0.))),hh=abs(v);
    float stopX=xw<0.?uParts.x:uView.w;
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
      float fit=max(uParts.z*(1.-smoothstep(0.,.05,length(uNew))),uParts.y*(1.-smoothstep(0.,.05,length(uOld))));
      if(abs(xw)<SOCK)lum+=fit*(chord(R1,B1,hh)*.6+.34*gauss((hh-R1)/lw)+.2*gauss((hh-B1)/lw)+.3*gauss((abs(xw)-SOCK)/lw)*step(hh,R1));
      float fill=xw>0.?uJoint.x:uJoint.y;
      float seal=smoothstep(stopX-.003,stopX+.005,abs(xw))*(1.-smoothstep(SOCK,BEAD_END,abs(xw)));
      lum+=seal*fill*chord(BEAD_RADIUS,R0,hh)*.77;
      float bore=abs(xw)<stopX?B1:B0;
      float inb=(1.-smoothstep(bore-px*2.,bore,hh))*(abs(xw)<stopX?fit:1.);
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

  vec2 uv=f/uRes;
  col*=1.-.2*min(1.,length(uv-.5)*1.6);
  col+=(hash(f)-.5)*.014;
  if(far>-70.){
    float sink=smoothstep(0.,deep,near);
    float shallow=body*(1.-sink)*(1.-sink);
    col+=vec3(.14,.30,.44)*uNet*shallow+vec3(.55,.78,.95)*uBub*shallow*smoothstep(4.,26.,near);
    col=mix(col,mix(vec3(.10,.26,.44),below,smoothstep(0.,.7,sink)),body*(.06+.94*sink*sink*sink));
    float top=smoothstep(-1.,1.,far)*(1.-body);
    col=mix(col,vec3(.40,.62,.82)+.10*sin(wx*.03+ph*2.3),top*(.42+.2*sin(wx*.017-ph)));
    float onPipe=1.-smoothstep(uPipe.z*.82,uPipe.z*1.04,abs(wy-uPipe.x-uPipe.y*wx));
    col+=vec3(.10,.27,.44)*onPipe*step(near,0.)*exp(near/18.)*(.7+.3*sin(wx*.09+ph*5.));
    col+=vec3(.72,.88,1.)*(.5*gauss(near*.55)*(1.+1.5*onPipe)+.16*gauss(far*.7));
  }
  pixel=vec4(col,1.);
}
