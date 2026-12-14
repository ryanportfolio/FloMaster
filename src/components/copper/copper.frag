#version 300 es
precision highp float;
out vec4 pixel;
uniform vec2 size, pointer;
uniform float progress, clock;
const float C=.8660254, S=.5;
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float stone(vec2 p){return n(p)*.44+n(p*2.17)*.28+n(p*4.91)*.16+n(p*13.7)*.12;}
float gauss(float x){return exp(-x*x);}
// Orthographic rays intersect the barrel and the annular cut face separately. In the
// gap the dark bore is visible; at full insertion the same lip occludes the pipe.
float depth=-100.; vec3 loc; float kind, end, radius;
void tube(vec2 q,float lift,float lo,float hi,float r,float bore,float mat){
 float y=q.y-lift,d=r*r-y*y;
 if(d<=0.)return;
 float z=sqrt(d),t=(z+q.x*S)/C,x=q.x*C+t*S;
 if(x>=lo&&x<=hi&&t>depth){depth=t;loc=vec3(x,y,z);kind=mat;end=0.;radius=r;}
 float ct=(hi-q.x*C)/S,cz=-q.x*S+ct*C,rr=length(vec2(y,cz));
 if(ct>depth&&rr<r){depth=ct;loc=vec3(hi,y,cz);kind=mat;end=rr>bore?1.:2.;radius=r;}
}
void main(){
 vec2 uv=gl_FragCoord.xy/size, m=pointer;float asp=size.x/size.y,mobile=1.-smoothstep(.64,1.,asp);
 float p=progress,close=smoothstep(.44,.68,p)*(1.-smoothstep(.81,1.,p));
 float zoom=mix(1.,1.21,close),ang=mix(.20,.34,mobile);
 vec2 st=(uv-vec2(mix(.56,.50,mobile),mix(.48,.46,mobile)))*vec2(asp,1.);st/=mix(1.,.66,mobile)*zoom;st-=m*.006;
 vec2 q=vec2(dot(st,vec2(cos(ang),sin(ang))),dot(st,vec2(-sin(ang),cos(ang))))+vec2(.12,.018)*close;
 vec2 bg=q+m*.012;
 float fog=stone(bg*3.7+vec2(8.,4.));
 vec3 col=mix(vec3(.021,.040,.059),vec3(.14,.20,.22),fog* smoothstep(-1.,.65,bg.x)*.9);
 col+=vec3(.17,.094,.047)*gauss((bg.x+.48+bg.y*.12)*11.)*(.26+fog);
 col+=vec3(.14,.18,.19)*gauss((bg.x-.73-bg.y*.08)*18.)*(.25+fog);
 col*=1.-.45*gauss((q.y+.18)*8.);
 // Elastic load, one rebound, then rest; independent of camera and clock.
 float load=smoothstep(.825,.879,p)-1.34*smoothstep(.879,.929,p)+.34*smoothstep(.929,.977,p);
 q-=vec2(.0035,-.009)*load;
 float inspect=smoothstep(.86,.995,p);
 // A cut spool carries its own short pipe tails. Lift it clear before lifting it out of view.
 // Open an axial gap before either part crosses the pipe axis. At .52
 // even the projected rims clear: (.52-.315)*C > (.159+.135)*S.
 float spread=smoothstep(.2,.265,p)*(1.-smoothstep(.49,.575,p));
 float stopX=mix(.283,.52,spread);
 float lift=smoothstep(.265,.37,p),exitOld=smoothstep(.355,.465,p);
 vec2 carry=vec2(-.095*exitOld,.37*lift+mix(.55,.85,mobile)*exitOld);
 vec2 old=q-carry;
 float newLift=-(1.-smoothstep(.315,.49,p))*mix(.78,1.05,mobile);
 tube(q,0.,-8.,-stopX,.135,.122,0.);tube(q,0.,stopX,8.,.135,.122,0.);
 if(p<.465){tube(old,0.,-.281,.281,.135,.122,3.);tube(old,0.,-.23,.23,.159,.136,1.);}
 // Sockets telescope .032 over each retained tube. No new butt-cut tails.
 const float socket=.315;
 if(p>.315)tube(q,newLift,-socket,socket,.159,.135,2.);
 float aFront=mix(-1.70,1.83,smoothstep(.6,.8,p));
 if(depth>-99.){
   float a=atan(loc.y,loc.z), x=loc.x;vec2 mm=vec2(x,a*radius);
   // Carry the machining marks with the retained pipe as it slides.
   if(kind==0.)mm.x-=sign(x)*(stopX-.283);
   float oxide=stone(mm*23.+5.),scale=n(mm*320.),pits=n(mm*760.);
   float edge=abs(abs(x)-((kind==1. || kind==3.) ? .23 : socket)),lip=gauss((edge-.002)*480.);
   float roll=(kind==1.||kind==2.)?-.23*gauss((edge-.008)*167.)+.12*lip:0.;
   float tarnish=smoothstep(.38,.72,oxide+scale*.10)*mix(.53,1.,float(kind==1.));
  if(kind==2.)tarnish*=.19;
  float crust=smoothstep(.53,.68,oxide+.095*scale+.11*gauss((x-.10)*9.))*float(kind==1.);
  float turn= a+roll+.024*(scale-.5)+.023*sin(x*24.+a)+.13*m.y+.018*sin(clock*.69);
  float broad=gauss((turn-.64)*2.7), strip=gauss((turn-.77)*11.5),bounce=gauss((turn+.72)*3.7),rim=gauss((abs(turn)-1.45)*7.);
  float grain=n(vec2(mm.x*22.+a*.8,a*1270.));float sand=n(vec2(mm.x*960.+sin(a*2.)*4.,a*11.));
  vec3 metal=mix(vec3(.64,.294,.157),vec3(.88,.46,.253),oxide);
  if(kind==2.){metal=mix(vec3(.87,.407,.209),vec3(.96,.56,.34),oxide*.55);
     broad=gauss((turn-.50)*3.5);strip=gauss((turn-.62)*16.);bounce*=.45;}
   if(kind==0.)metal*=vec3(.82,.89,.86);
   float quiet=1.-.60*smoothstep(.47,.55,p)*gauss((x-socket)*4.);
   col=metal*(.27+(.41+.56*quiet)*broad+.28*bounce)*(.88+.22*grain+.13*sand-.33*tarnish);
  col+=vec3(.85,.73,.60)*strip*(.19+.22*grain)*quiet*(1.-.7*tarnish);
  col+=vec3(.26,.39,.47)*(bounce*.47+rim*.68)+vec3(.22,.11,.044)*gauss((turn-.17)*14.)*.4;
  col*=1.-.59*gauss((edge-.008)*105.)*float(kind==0.)*(1.-spread);
  col=mix(col,vec3(.062,.096,.082)+vec3(.20,.25,.19)*(scale*.55+pits*.45)+vec3(.05,.16,.14)*oxide,crust*(.53+.42*scale));
  col*=1.-.36*smoothstep(.81,.98,pits)*tarnish;
   if(end==1.){
     // Plane of cut: fine turned circles, specular bevel, no stretched barrel texture.
     float r=length(loc.yz),phase=r*2050.;
     float rings=cos(phase)*.019*(1.-smoothstep(1.,3.,2050./(size.y*zoom*mix(1.,.66,mobile))));
     float sweep=gauss(sin(a-.72)*2.7);
     vec3 cut=kind==2.?vec3(.90,.47,.28):vec3(.64,.32,.18);
     col=cut*(.36+.36*sweep+rings)+vec3(.32,.27,.21)*gauss((r-radius+.0014)*660.)*(.26+.74*sweep);
   }
   if(end==1.&&kind==0.)col+=vec3(.41,.32,.23)*gauss((a-.72)*1.9);
    if(end==2.)col=vec3(.025,.018,.018)+metal*.16*pow(length(loc.yz)/radius,7.);
   if(kind==1.||kind==3.){
     vec2 scar=(mm-vec2(.202,.159*.97))*vec2(.87,1.);float h=length(scar);
     float wet=gauss(h*19.);col*=1.-.52*wet;
     col+=vec3(.37,.47,.48)*wet*pow(scale,4.);
     float runoff=gauss((scar.x-.004*sin(a*3.))*145.)*smoothstep(-.24,-.12,scar.y)*(1.-smoothstep(-.01,.004,scar.y));
     col*=1.-.37*runoff;col+=vec3(.46,.59,.63)*runoff*gauss((turn-.73)*10.);
     col*=1.-.97*(1.-smoothstep(.003,.007,h));
   }
   if(p>=.575 && x>socket-.085){
     float dx=x-socket,arc=(a-aFront)*.138;
     float groove=end==1.?gauss((length(loc.yz)-.1365)*470.):gauss((dx-.003)*172.);
     col*=1.-.59*groove;
     float heat=smoothstep(.59,.63,p)*(1.-smoothstep(.75,.8,p));
     float flux=heat*gauss(dx*32.)*gauss((arc-.004)*31.);
     col*=1.-.43*flux;
     float trace=arc-.012-dx*.51;
     float feather=gauss(trace/(.004+.23*abs(dx)))*gauss((dx-.003)*40.);
     col+=heat*feather*vec3(.30,.17,.095)+vec3(.29,.32,.33)*flux*gauss((trace-.007)*235.);
   }
   // A reflected strip crosses the collar and rests at the dry toe.
   if(p>.86){float path=mix(-.30,socket+.028,inspect), sheet=gauss((x-path+.018*sin(a))*20.);
     col+=vec3(.34,.38,.39)*inspect*sheet*(.22+.78*gauss((a-.44)*1.8));}
 }
 // Intersect the meridian of one concave spun fillet, independent of the copper
 // face/barrel hit. Its circular shoulder and tangential toe share one surface.
 const float width=.009;
 if(p>=.6 && abs(q.y)<.160 && abs(q.x-socket*C)<.12){
   float lo=socket,hi=socket+width;
   vec2 yz0=vec2(q.y,(lo*C-q.x)/S),yz1=vec2(q.y,(hi*C-q.x)/S);
   if(length(yz0)<=.141 && length(yz1)>=.135){
     for(int i=0;i<9;i++){
       float mid=.5*(lo+hi),u=(mid-socket)/width;
       float r=.141-.006*sqrt(u*(2.-u));
       if(length(vec2(q.y,(mid*C-q.x)/S))>r)hi=mid;else lo=mid;
     }
     float x=.5*(lo+hi),t=(x-q.x*C)/S;
     if(t>=depth-.0003){
       vec2 yz=vec2(q.y,(x*C-q.x)/S);float a=atan(yz.x,yz.y),u=clamp((x-socket)/width,0.,1.);
       // Cap the advancing strip with a rounded planform in unwrapped metal coordinates.
       float crossBand=(u-.5)*2.,cap=sqrt(max(0.,1.-crossBand*crossBand));
       // Only the thin return of the rim is visible beyond the front hemisphere.
       // Complete that return as the last glint slips out of view.
       float seamAngle=a-sign(a)*max(abs(a)-1.57,0.)*.92;
       float along=(aFront-seamAngle)*.146;
       float advance=along+.007*cap;
       float aa=clamp(1./(size.y*mix(1.,.66,mobile)*zoom),.0004,.003);
       float cover=smoothstep(-aa,aa,advance)*(1.-smoothstep(1.-aa/width,1.,u));
       float slope=.006/width*(1.-u)/sqrt(max(.001,u*(2.-u)));
       vec3 norm=normalize(vec3(slope,normalize(yz)));
       float nose=gauss(along*125.);
       norm=normalize(norm+nose*(.47*vec3(0.,cos(a),-sin(a))+.33*crossBand*vec3(1.,0.,0.)));
       vec3 refl=reflect(-vec3(S,0.,C),norm);
       float panel=dot(refl,normalize(vec3(.43,.82,.38)));
       float wall=dot(refl,normalize(vec3(-.63,-.56,.54)));
       vec3 mirror=mix(vec3(.047,.083,.12),vec3(.73,.36,.19),smoothstep(-.12,.02,wall));
       mirror=mix(mirror,vec3(.91,.96,.99),smoothstep(.13,.20,panel)*(1.-smoothstep(.50,.57,panel)));
       mirror+=vec3(.73,.86,.95)*gauss((refl.x+.32)*18.);
       vec3 satin=mix(vec3(.22,.26,.27),vec3(.65,.70,.70),smoothstep(-.47,.62,panel));
       satin+=vec3(.30,.34,.36)*gauss((refl.x+.32)*7.);
       float wet=(1.-smoothstep(.014,.073,along))*(1.-smoothstep(.79,.84,p));
       col=mix(col,mix(satin,mirror,wet),cover);
       if(cover>.98)depth=t;
     }
   }
 }
 // Convex liquid nose: intersect an ellipsoid in the moving tangential frame.
 if(p>.6 && p<.8 && abs(q.x-socket*C)<.12){
   vec2 radial=vec2(sin(aFront),cos(aFront)), tangent=vec2(radial.y,-radial.x);
   vec3 center=vec3(socket+.005,.1388*radial), axes=vec3(.0068,.0053,.010);
   vec3 ray=vec3(S,C*radial.y,C*tangent.y);
   vec3 o=vec3(q.x*C,q.y,-q.x*S)-center;
   o=vec3(o.x,dot(o.yz,radial),dot(o.yz,tangent))/axes;
   vec3 d=ray/axes;float dd=dot(d,d),nearT=-dot(o,d)/dd;
   vec3 nearest=o+nearT*d;float disc=1.-dot(nearest,nearest);
   if(disc>0.){float t=nearT+sqrt(disc/dd);
     if(t>depth-.0001){vec3 g=(o+t*d)/axes;
       vec3 normal=normalize(vec3(g.x,g.y*radial+g.z*tangent));
       vec3 r=reflect(-vec3(S,0.,C),normal);
       float key=dot(r,normalize(vec3(.24,.73,.64)));
       vec3 silver=mix(vec3(.26,.30,.31),vec3(.79,.57,.39),smoothstep(-.42,.22,r.y));
       silver+=vec3(.59,.68,.72)*gauss((key-.52)*4.)+vec3(.25)*gauss((r.x+.30)*8.);
       col=mix(col,silver,smoothstep(0.,.20,disc));}
   }
 }
 // Backlit water: coherent vena contracta, torn rim, then free drops diverging from the core.
 vec2 src=vec2(.202*C-S*.159*cos(.97),.159*sin(.97)),w=q-src;
 float reach=1.-smoothstep(.055,.145,p);
 if(reach>0.&&w.x>0.&&w.x<.34*reach){
   float t=w.x,slope=mix(.90,.72,mobile),offset=w.y-t*slope;
   float pulse=n(vec2(t*102.-clock*13.,4.));
   float d=offset/(.0022+.0010*pulse);
   float core=(1.-smoothstep(.042*reach,.115*reach,t))*gauss(d*.84);
   col=mix(col,vec3(.15,.23,.26)+vec3(.69,.74,.75)*gauss((d-.48)*2.2)*(.48+.52*pulse),core);
   float tail=smoothstep(.027,.098,t)*(1.-smoothstep(.17*reach,.34*reach,t));
   float cloud=gauss(offset/(.004+.14*t))*tail;
   col=mix(col,vec3(.39,.46,.48),cloud*(.05+.26*n(vec2(t*135.-clock*9.,offset*420.))));
   for(int i=0;i<6;i++){
     float k=float(i),phase=t*22.-clock*(3.4+.27*k)+k*.38,id=floor(phase),r=hash(vec2(id,k));
     float dx=fract(phase)-.5;
     float dy=offset-t*((k-2.5)*.062+(r-.5)*.068);
     float streak=(1.-smoothstep(.09+.09*r,.30+.14*r,abs(dx)))*gauss(dy/(.00085+.00055*r));
     col=mix(col,mix(vec3(.32,.43,.46),vec3(.89,.92,.92),r),tail*streak*(.46+.50*r));
   }
 }
 col*=1.-.18*min(1.,length(uv-.5)*1.6);col+=(hash(gl_FragCoord.xy)-.5)*.015;
 pixel=vec4(col,1.);
}
