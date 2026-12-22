// The water itself: one ribbon that follows the whole route inside the pipes, filled up to where
// the water has come and always running. The engraved lines are printed over it.
import { clamp, mix } from "./engrave.mjs";
import { R } from "./plan.mjs";

const LIT = [-0.6, 0.8];
// How wide the water stands in each stretch, how full the pipe runs, and whether it is only a
// current inside a larger body of water (the tank, the tub).
export function stretches(l) {
  const { S } = l, out = [];
  const add = (a, b, w, full = 1.15, soft = 0) => out.push({ a, b, w, full, soft });
  add(S.tap - 0.5, S.meter, R.service * 0.62);
  add(S.meter, S.yard, (R.main + 0.03) * 0.62);
  add(S.yard, S.cold, R.main * 0.62);
  add(S.cold, S.dip, 0.14);
  add(S.dip, S.hot, 0.5, 1.15, 1);
  add(S.hot, S.wall, R.main * 0.62);
  add(S.wall, S.spout, R.half * 0.62);
  add(S.spout, S.splash, 0.13, 1.2);
  add(S.splash, S.drain, 0.45, 1.2, 1);
  add(S.drain, S.arm, R.tub * 0.62);
  add(S.arm, S.vent, R.tub * 0.66, 0.62);
  add(S.vent, S.stack, R.branch * 0.66, 0.62);
  add(S.stack, S.out, R.stack * 0.66, 0.6);
  add(S.out, S.city, R.sewer * 0.8, 0.5);
  return out;
}

export const WATER_FLOATS = 11;
// Two corners per route point: x, y, distance, side | width, softness, fullness, heat | uprightness, light,
// distance counted in pipe widths, so the pattern runs through a change of pipe without a seam.
export function ribbon(l) {
  const f = [], put = (x, y, s, v, w, soft, full, heat, ny, light, u) => f.push(x, y, s, v, w, soft, full, heat, ny, light, u);
  let u = 0;
  for (const { a, b, w, full, soft } of stretches(l)) {
    let was = a;
    for (const [x, y, nx, ny, s] of l.span(a, b)) {
      u += (s - was) / w;
      was = s;
      for (const v of [-1, 1]) put(x + nx * v * w, y + ny * v * w, s, v, w, soft, full, l.heat(s), ny, nx * LIT[0] + ny * LIT[1], u);
    }
  }
  const count = f.length / WATER_FLOATS;
  // The city main is full from the start.
  const [cx, cy] = l.water, r = 1.42;
  for (let i = 0; i <= 40; i++) { const x = -Math.cos((i / 40) * Math.PI) * r, h = Math.sqrt(Math.max(0, r * r - x * x)); for (const v of [-1, 1]) put(cx + x, cy + v * h, x - 100, v, Math.max(h, 0.01), 0, 9, 0, 1, 0.8, 0); }
  return { data: new Float32Array(f), count, pool: f.length / WATER_FLOATS - count };
}

// The two banks of the filled part of each stretch, for the still drawings.
export function outlines(l, end) {
  return stretches(l).filter((t) => t.a < end && !t.soft).map(({ a, b, w, full }) => {
    const one = [], two = [];
    for (const [x, y, nx, ny] of l.span(a, Math.min(b, end))) {
      const top = mix(1, 2 * clamp(full) - 1, ny * ny), hi = ny >= 0 ? top : 1, lo = ny >= 0 ? -1 : -top;
      one.push([x + nx * hi * w, y + ny * hi * w]);
      two.push([x + nx * lo * w, y + ny * lo * w]);
    }
    return [one, two];
  });
}

export const WATER_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec4 a;
layout(location=1) in vec4 b;
layout(location=2) in vec3 c;
uniform vec4 cam;
uniform vec4 view;
out vec4 m;
out vec4 g;
flat out float warm;
void main(){
  vec2 s=(a.xy-cam.xy)*cam.z*2./view.xy;
  gl_Position=vec4(s,0,1);
  m=vec4(a.zw,b.xy);
  g=vec4(b.z,c);
  warm=b.w;
}`;

export const WATER_FRAG = `#version 300 es
precision highp float;
in vec4 m;
in vec4 g;
flat in float warm;
uniform vec4 cam;
uniform vec4 view;
uniform vec4 run;
uniform vec4 text[5];
uniform vec4 lamp;
uniform vec4 show[2];
uniform float near;
out vec4 o;
float rnd(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*17.);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x),f.y);}
float hump(float d){return exp(-d*d);}
void main(){
  float s=m.x,v=m.y,w=m.z,u=g.w,soft=m.w,full=g.x,ny=g.y,t=run.y,px=w*cam.z,aa=1.3/max(px,1.),pool=step(5.,full);
  float x=(run.x-s)/w,fine=smoothstep(4.,13.,px);
  vec2 p=pool>.5?vec2(s*1.3-t*.25,v*w*2.6):vec2(u*.26-t*2.4+20.,v*1.15);
  float bend=ns(p*vec2(1.3,.9)+vec2(0,t*.35))-.5;
  p.y+=bend*1.1;
  float n=ns(p*vec2(1,1.6))*.62+ns(p*vec2(2.7,3.4)+vec2(-t*.5,9.))*.38;
  // How high the water stands here: it runs in low and rises behind its front, and the drains
  // never fill. In an upright pipe the front is a round nose.
  float wave=.05*sin(u*1.04-t*4.6)+.13*(ns(vec2(u*.7-t*2.2,4.))-.5);
  float level=min(full,1.15)*(1.-exp(-max(x,0.)*.55)),h=mix(.1+.45*v*v,(1.+v*sign(ny))*.5,ny*ny);
  float over=level+wave*mix(.35,1.,ny*ny)*(1.-.75*smoothstep(1.,1.1,full)*smoothstep(3.,9.,x))-h;
  over-=.3*smoothstep(.6,-.3,x);
  if(pool>.5){over=1.;x=99.;}
  float a=smoothstep(0.,aa*.7+.02,over)*smoothstep(0.,aa*1.6,1.-abs(v));
  float round=sqrt(max(0.,1.-v*v));
  vec3 c=mix(vec3(.035,.20,.36),vec3(.13,.50,.76),smoothstep(.22,.78,n));
  c*=.55+.6*round;
  // Threads of light drawn out along the current, and a steady sheen on the lit side.
  float thread=smoothstep(.60,.86,ns(p*vec2(.75,3.6)+vec2(3.,bend*2.)));
  c+=vec3(.42,.72,.86)*thread*.62*fine*(.35+.65*round);
  float sheen=hump((v-g.z*.5)/.13)*(.35+.75*n);
  c+=vec3(.62,.84,.94)*sheen*.55*mix(.5,1.,fine)*(1.-pool);
  // The surface, and the broken white water at the front.
  float skin=hump(over/(aa+.045))*(1.-pool)*(1.-soft);
  c=mix(c,vec3(.86,.96,1.),skin*.75);
  float froth=smoothstep(5.5,.3,x)*(1.-pool),grain=ns(vec2(u*3.2-t*1.8,v*4.+t*.7))*.6+ns(vec2(u*7.-t*3.,v*8.))*.4;
  c=mix(c,vec3(.93,.98,1.),froth*smoothstep(.50-.16*froth,.86-.1*froth,grain)*.8*mix(.6,1.,fine));
  c=mix(c,dot(c,vec3(.3,.5,.2))*vec3(1.22,1.05,.9)+vec3(.05,.03,.0),warm*.42);
  a*=mix(.94,.5*smoothstep(.3,.75,n)*round*round,soft);
  a*=mix(1.,.62,pool);
  // The stream into the tub is there only while the tub is.
  if(full>1.18&&full<1.3)a*=run.w;
  // Like every line, it runs out before the words and keeps to the open pictures.
  vec2 q=vec2(gl_FragCoord.x,view.y*view.z-gl_FragCoord.y)/view.z;
  float d=1e4,open=0.;
  for(int i=0;i<5;i++){vec2 e=max(max(text[i].xy-q,q-text[i].zw),0.);d=min(d,length(e));}
  for(int i=0;i<2;i++)open=max(open,clamp((min(q.y-show[i].x,show[i].y-q.y)-3.)/9.,0.,1.)*show[i].z);
  a*=clamp((d-5.)/9.,0.,1.)*max(open,1.-smoothstep(near*.6,near*.95,length(q-lamp.xy)))*run.z;
  o=vec4(c*a,a);
}`;
