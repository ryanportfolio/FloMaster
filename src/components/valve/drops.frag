#version 300 es
precision highp float;
uniform sampler2D uNoise;
uniform vec4 uEnd;
in vec2 vQ;    // -1..1 in the quad
in vec4 vKind; // kind, half width, half height, strength
out vec4 pixel;
float n(vec2 p){vec2 i=floor(p),f=p-i;return texture(uNoise,(i+f*f*(3.-2.*f)+.5)/256.).r;}
void main(){
  vec2 q=vQ;
  if(vKind.x>1.5){
    // White water heaped up round the landing point.
    vec2 p=q*vKind.yz;
    float t=uEnd.z,up=-q.y;
    float a=n(vec2(p.x*.085-t*1.6,p.y*.10+t*6.)),b=n(vec2(p.x*.20+a*1.5,p.y*.21+t*10.)),c=n(vec2(p.x*.47,p.y*.45+t*15.));
    float hill=(1.-q.x*q.x)*(.55+.55*n(vec2(p.x*.07+t*4.,t*5.)));
    float m=smoothstep(.02,.42,hill-abs(up+.18)*1.05+.8*(.54*a+.36*b+.10*c-.5))*vKind.w*smoothstep(1.05,.6,abs(q.x))*smoothstep(1.05,.6,abs(q.y));
    pixel=vec4(mix(vec3(.50,.73,.89),vec3(.98,1.,1.),smoothstep(.30,.58,.4*a+.35*b+.25*c)),1.)*m*.94;
    return;
  }
  // A drop: teardrop while it hangs and falls, clear in the middle, lit at the rim and at one point.
  float taper=vKind.x>.5?mix(1.,.55,smoothstep(.2,-1.,q.y)):1.;
  float r=length(vec2(q.x/taper,q.y)),px=1.2/min(vKind.y,vKind.z);
  float in_=1.-smoothstep(1.-px,1.+px*.2,r);
  vec3 c=mix(vec3(.42,.68,.88),vec3(.93,.98,1.),max(smoothstep(.45,.95,r),1.-smoothstep(.1,.42,length(q-vec2(-.3,-.25)))));
  pixel=vec4(c,1.)*in_*vKind.w;
}
