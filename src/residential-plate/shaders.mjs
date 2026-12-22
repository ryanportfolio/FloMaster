// One small program draws every line. The vertex stage thins line sets that would crowd at this
// scale and opens each pipe behind the front of the water, its walls staying where they are; the fragment stage lets strokes run out
// raggedly before they reach a block of text. Each line knows its object (0 is the drop's own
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

export const FRAG = `#version 300 es
precision highp float;
in vec3 q;
flat in vec4 f;
flat in vec3 col;
uniform vec4 view;
uniform vec4 text[5];
uniform vec4 calm;
uniform vec4 lamp;
uniform vec4 show[2];
uniform float near;
out vec4 o;
void main(){
  float t=clamp(q.x/q.z,0.,1.),h=mix(f.x,f.y,t)*.5,d=1e4;
  vec2 p=vec2(gl_FragCoord.x,view.y*view.z-gl_FragCoord.y)/view.z;
  for(int i=0;i<5;i++){vec2 e=max(max(text[i].xy-p,p-text[i].zw),0.);d=min(d,length(e));}
  float l=length(p-lamp.xy),body=1.-smoothstep(lamp.z*1.6,lamp.z*3.2,l),w=0.;
  for(int i=0;i<2;i++)w=max(w,clamp((min(p.y-show[i].x,show[i].y-p.y)-9.*f.z)/9.,0.,1.)*smoothstep(0.,.3,show[i].z*1.3-f.z));
  if(f.w>2.5)h*=max(clamp((d-1.)/4.,0.,1.),body);
  else if(f.w>.5){
    h*=max(clamp((d-4.-calm.x*f.z)/7.,0.,1.),body);
    h*=max(w,1.-smoothstep(near*(.55+.3*f.z),near*(.75+.3*f.z),l));
  }else h*=clamp((d-calm.x-calm.y*f.z)/calm.z,0.,1.)*w;
  if(f.w<1.5)h*=smoothstep(lamp.z*.92,lamp.z*1.5+.01,l);
  if(f.w<2.5)h*=mix(1.12,calm.w,smoothstep(lamp.w*.25,lamp.w,l));
  float s=max(h,.42),a=clamp(s+.5-length(vec2(q.x-t*q.z,q.y)),0.,1.)*min(1.,h/.42);
  o=vec4(col*a,a);
}`;
