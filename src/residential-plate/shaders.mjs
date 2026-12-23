// One small program draws every line. The vertex stage thins line sets that would crowd at this
// scale and opens each pipe behind the front of the water, its walls staying where they are; the fragment stage lets
// the drawing sink into the page towards the words. Each line knows its object (0 is the drop's own
// pipe), and objects are shown or left out as a whole.
export const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec4 a;
layout(location=1) in vec4 b;
layout(location=2) in vec2 c;
layout(location=3) in vec4 n;
layout(location=4) in vec3 r;
uniform vec4 cam;
uniform vec4 view;
uniform vec4 drop;
uniform vec4 path;
uniform vec3 ink[16];
uniform float part[48];
out vec3 q;
flat out vec4 f;
flat out vec3 col;
float kind,own;
float after(float s){return smoothstep(-.4,.9,path.x-s);}
vec2 place(vec2 p,vec2 m,float s){
  if(s>=0.&&kind<.5){
    float v=abs(r.x),o=after(s)*.64;
    return p+m*(sign(r.x)*(o+(1.-o)*v)-r.x)*step(.001,v);
  }
  vec2 e=p-drop.xy;
  float l=length(e)+1e-4;
  if(kind==1.)p+=e/l*drop.z*1.1*exp(-l*l/(drop.z*drop.z*9.));
  return p;
}
// Where a pipe opens its inner lines fade instead of bending together, so the walls run straight.
float gone(float s){float a=after(s);return 1.-min(1.,5.*a*(1.-a))*(1.-smoothstep(.72,.92,abs(r.x)));}
vec2 screen(vec2 p){return ((p-cam.xy)*vec2(cam.z,-cam.z)+view.xy*.5)*view.z;}
void main(){
  own=floor(c.y/8.+.01);
  kind=c.y-own*8.;
  vec2 t=b.xy*1.5;
  float id=b.w*255.,live=step(3.5,kind),fine=smoothstep(view.w*.76,view.w,c.x*cam.z);
  t*=mix(fine*smoothstep(0.,.3,path.w*1.3-b.z),1.,live);
  vec2 p=screen(place(a.xy,n.xy,r.y)),e=screen(place(a.zw,n.zw,r.z));
  t*=part[int(own+.5)];
  if(r.y>=0.&&kind<.5)t*=vec2(gone(r.y),gone(r.z));
  if(r.y>=0.&&kind==2.)t*=vec2(after(r.y+.5),after(r.z+.5))*(1.-.8*smoothstep(12.,24.,cam.z));
  // Standing water (tub, trap, tank, mains) is never still: its lines rock and a light runs along them.
  if((id>3.5&&id<4.5&&kind<3.5)||(kind==1.&&(id>4.5&&id<5.5||id>6.5&&id<7.5))){
    vec4 k=vec4(a.x,a.z,a.x,a.z)*vec4(1.9,1.9,.8,.8)+vec4(a.y,a.w,a.y,a.w)*vec4(1.3,1.3,3.1,3.1)-path.y*vec4(9.,9.,14.,14.);
    p.y+=sin(k.x)*.055*cam.z*view.z;
    e.y+=sin(k.y)*.055*cam.z*view.z;
    t*=.72+.5*sin(k.zw);
  }
  vec2 w=t*cam.w*view.z,d=e-p;
  float len=max(length(d),1e-3),hw=max(max(w.x,w.y),1.)*.5+1.;
  vec2 u=d/len,g=vec2(gl_VertexID&1,gl_VertexID>>1);
  float x=mix(-hw,len+hw,g.x),y=mix(-hw,hw,g.y);
  vec2 s=p+u*x+vec2(-u.y,u.x)*y;
  if(max(w.x,w.y)<.04)s=vec2(-1e4);
  gl_Position=vec4(s/(view.xy*view.z)*vec2(2,-2)+vec2(-1,1),0,1);
  q=vec3(x,y,len);
  f=vec4(w,b.z,live>.5?3.:own>.5?0.:r.y>=0.?2.:1.);
  int i=int(id+.5);
  col=ink[i];
  if(r.y>=0.&&live<.5&&kind!=2.)col*=mix(.7,1.06,after(r.y));
}`;

// How strongly the drawing stands at a point of the screen. It sinks over a wide, uneven distance
// towards the words, and a trace of it carries on behind them, so the words never sit in a box.
// calm: how far the fade reaches in under the words, how far out, and what is left behind them.
export const SINK = `
uniform vec4 text[10];
uniform vec4 calm;
uniform vec4 show[3];
uniform float near;
uniform float fade;
float spot(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*17.);}
float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(spot(i),spot(i+vec2(1,0)),f.x),mix(spot(i+vec2(0,1)),spot(i+vec2(1,1)),f.x),f.y);}
// The unevenness is wide outside the edge of the words and small inside it.
float rise(float d,float n,float out_){return smoothstep(-calm.x,out_,d+n*mix(calm.x,calm.y,smoothstep(-calm.x,calm.y,d)));}
// l: how far the front of the water is; only its own pipe is lit by it. A negative near leaves the
// open pictures out: on a phone they are drawn on their own.
float sink(vec2 p,float jag,float l){
  vec2 q=vec2(p.x,p.y+show[0].w)/calm.y;
  float n=(cloud(q*1.1)+.5*cloud(q*2.7+9.)-.75)*.6+(jag-.5)*.35,d=1e4,open=0.;
  for(int i=0;i<10;i++){vec2 h=(text[i].zw-text[i].xy)*.5,e=abs(p-text[i].xy-h)-h;d=min(d,length(max(e,0.))+min(max(e.x,e.y),0.));}
  for(int i=0;i<3;i++)open=max(open,rise(min(p.y-show[i].x,show[i].y-p.y),n,calm.y*.6)*show[i].z*step(.5,show[i].y-show[i].x));
  float s=abs(near),lit=1.-smoothstep(s*.4,s*1.15,l),t=rise(d,n,calm.y);
  return fade*(near<0.?mix(calm.z,1.,t*lit)*(1.-open):mix(calm.z,1.,t*max(open,lit)));
}`;

export const FRAG = `#version 300 es
precision highp float;
in vec3 q;
flat in vec4 f;
flat in vec3 col;
uniform vec4 view;
uniform vec4 lamp;
out vec4 o;
${SINK}
void main(){
  float t=clamp(q.x/q.z,0.,1.),h=mix(f.x,f.y,t)*.5;
  vec2 p=vec2(gl_FragCoord.x,view.y*view.z-gl_FragCoord.y)/view.z;
  float l=length(p-lamp.xy);
  if(f.w<2.5)h*=mix(1.12,calm.w,smoothstep(lamp.w*.25,lamp.w,l));
  float s=max(h,.42),a=clamp(s+.5-length(vec2(q.x-t*q.z,q.y)),0.,1.)*min(1.,h/.42)*sink(p,f.z,f.w>.5?l:1e5);
  o=vec4(col*a,a);
}`;
