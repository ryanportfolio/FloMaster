#version 300 es
precision highp float;
out vec4 pixel;
// Shared by both pictures of the water behind Services. story.ts sets the numbers.
uniform vec4 uSize;   // canvas px, canvas px per CSS px, height in CSS px
uniform vec4 uLine;   // where the surface stands (CSS px from the bottom), wave height, strip of surface behind it, reach of the light (CSS px)
uniform vec4 uWave;   // wave phase, light amount, how clear, how high the surface stands above (CSS px)
uniform vec3 uJoin;   // the band's edge (CSS px up the pipe's picture), how far the light fades there, CSS px between this picture and the pipe's
uniform vec3 uRest;   // how pale the foot of the water is, how calm it is, the least depth the light is dimmed by (CSS px)
uniform sampler2D uNoise, uLight;

const vec3 NAVY=vec3(.10588,.20784,.33725), SKY=vec3(.89412,.94510,.97647);

float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){return textureLod(uNoise,(p+.5)/256.,0.).a;}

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
  return c+vec3(.55,.78,.95)*bub*clean*(1.-.8*uRest.y)*(.05*uWave.y+.6*lit*lit)*smoothstep(4.,26.,near);
}
