#version 300 es
precision highp float;
out vec4 pixel;
// Shared by every picture of the water. One camera looks at a pale shallow bowl with a round metal
// drain at the origin, through a glass front that slides out of the picture. story.ts moves the
// camera, the glass and the water level. Lengths are in flange radii (the drain's outer ring is 1).
uniform vec4 uSize;   // canvas px, canvas px per CSS px, height in CSS px
uniform vec3 uEye, uUp, uFw;
uniform vec4 uAim;    // tan(half field of view), drain's height in the picture (-1 to 1), lens shift, where the glass stands
uniform vec4 uLine;   // where the surface meets the glass (CSS px from the bottom), wave height, strip behind it, reach of the light (CSS px)
uniform vec4 uWave;   // wave phase, light amount, how clear, how high the surface stands above (CSS px)
uniform vec4 uSea;    // water level, dip strength, dip width, radius of the core
uniform vec4 uFlow;   // inflow travelled, turn of the ripples, swirl, ripple height
uniform vec4 uEnd;    // wet film, beads, shade in the mouth, rings from the last gulp
uniform vec4 uMore;   // CSS px between this picture and the pipe's, how strongly water takes the light, spin, how deep the core reaches
uniform float uDim;   // the least depth the light is dimmed by (CSS px), 0 once the surface is in the picture
uniform vec3 uJoin;   // the band's edge (CSS px up the pipe's picture), how far the light fades there, how much of the drain shows through the top of the water
uniform vec2 uShape;   // canvas px per px of shape.frag's picture
uniform sampler2D uNoise, uLight, uWater;
uniform mediump sampler2DArray uDrain;
uniform int uZero;    // always 0: keeps a loop a loop, which Firefox builds faster

const vec3 NAVY=vec3(.10588,.20784,.33725), SKY=vec3(.89412,.94510,.97647);
const float CUP=.62, PLATE=-.24, BOWL=.021;

float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){return textureLod(uNoise,(p+.5)/256.,0.).a;}
float gauss(float x){return exp(-x*x);}
float wobble(float x){return uLine.y*(.62*sin(x*.021+uWave.x)+.38*sin(x*.047-uWave.x*1.7));}

// Water below the surface, seen level through it. copper.frag draws the same light above the join.
vec3 under(vec2 w,float near){
  float ph=uWave.x,lit=uWave.y*exp(-max(near,0.)/uLine.w);
  float sl=w.x+w.y*.42;
  float net=n(vec2(sl*.034+ph*.22,3.))*n(vec2(sl*.0113-ph*.1,9.));
  float clean=1.-uJoin.y*(1.-smoothstep(40.,150.,uJoin.x-w.y));
  net=net*net*3.2*clean;
  vec2 bc=vec2(w.x*.03,w.y*.03-ph*1.3),bi=floor(bc);
  float br=hash(bi);
  vec2 bo=fract(bc)-.5-.5*(vec2(hash(bi+5.),hash(bi+9.))-.5)-vec2(.07*sin(ph*4.+br*40.),0.);
  float rad=.05+.09*br,bub=step(.7,br)*(1.-smoothstep(.0,.03,abs(length(bo)-rad)))*(.5+.5*smoothstep(-rad,rad,bo.y));
  vec3 c=mix(NAVY,vec3(.10,.26,.44),.8*lit);
  c+=vec3(.14,.30,.44)*net*(.07*uWave.y+.93*lit*lit);
  return c+vec3(.55,.78,.95)*bub*clean*(.05*uWave.y+.6*lit*lit)*smoothstep(4.,26.,near);
}

vec3 sight(vec2 f){
  vec2 s=(f-.5*uSize.xy)/uSize.y*2.;
  return uFw+vec3(uAim.x*s.x,0.,0.)+(uAim.x*(s.y-uAim.y)-uAim.z)*uUp;
}

// Two copies of the light net, turned and sized differently, where they agree: it never repeats.
float caustic(vec2 p){
  float a=texture(uLight,p*.27+.5).r,b=texture(uLight,mat2(.79,.61,-.61,.79)*p*.203+.23).r;
  float c=a*b*3.2;
  return c/(.34+c);
}

// What a ray meets when it reaches the bowl: floor, flange, cup, strainer. The metal is a picture
// made once by metal.frag, so its edges stay smooth however far the water bends them.
vec3 floorAt;
vec3 ground(vec3 o,vec3 d){
  float a=BOWL*dot(d.xz,d.xz),b=2.*BOWL*dot(o.xz,d.xz)-d.y,c=BOWL*dot(o.xz,o.xz)-o.y;
  float t=-2.*c/(b+sqrt(max(b*b-4.*a*c,0.))+1e-5);
  vec3 Q=o+t*d;floorAt=Q;
  float r=length(Q.xz),out_=max(r-1.,0.),side=dot(Q.xz,vec2(.576,.817))/max(r,.001);
  vec3 col=SKY*(1.-(.20*exp(-out_*(15.-6.*side))+.10*exp(-out_*4.5)*(.6+.4*side))*smoothstep(2.4,1.6,r));
  // Down the wall of the cup, or on to the strainer at its foot.
  vec2 S=Q.xz+(PLATE-Q.y)/min(d.y,-.2)*d.xz;
  float rs=length(S),deep=clamp((rs-CUP)/max(length(S-Q.xz),.01),0.,1.);
  vec3 wall=mix(vec3(.11,.15,.20),vec3(.42,.49,.56),deep*(.55-.45*dot(S,vec2(.35,.94))/max(rs,.01)));
  vec3 cup=mix(texture(uDrain,vec3(S*.4+.5,1.)).rgb,wall,smoothstep(CUP-.035,CUP,rs));
  vec4 ring=texture(uDrain,vec3(Q.xz*.4+.5,0.));
  cup*=1.-uEnd.z*smoothstep(CUP+.10,CUP*.55,rs);
  col=mix(col,cup,smoothstep(.82,.78,r));
  return col*(1.-ring.a)+ring.rgb;
}
