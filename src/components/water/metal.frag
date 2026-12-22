#version 300 es
precision highp float;
out vec4 pixel;
// Draws the metal of the drain once, seen from above: first the flange, then the strainer that sits
// at the foot of its cup. ground() in common.frag lays the two pictures over the floor.
uniform vec2 uPart;   // size of the picture in px, which part
uniform sampler2D uNoise;
const float CUP=.62;
float gauss(float x){return exp(-x*x);}
void main(){
  vec2 p=(gl_FragCoord.xy/uPart.x-.5)*2.5;
  float r=length(p),px=2.5/uPart.x;
  vec2 dir=p/max(r,.001);
  vec3 N,add;float shade,on;vec2 grain=p;
  if(uPart.y<.5){
    // Flange: flat ring, rolled outer edge, rounded lip into the cup.
    float tilt=.9*smoothstep(.93,1.,r)-1.25*smoothstep(CUP+.09,CUP,r)+.05;
    N=vec3(dir.x*tilt,1.,dir.y*tilt);
    add=vec3(.20*gauss((r-.757)/.012));
    shade=(1.-.35*gauss((r-.745)/.012))*(1.-.55*gauss((r-CUP)/.018));
    on=smoothstep(1.+px,1.-px,r)*smoothstep(CUP-px,CUP+px,r);
  }else{
    // Six round holes with a lit far lip, and a centre screw with a crossed slot.
    float edge=smoothstep(CUP-.10,CUP-.02,r);
    float seg=floor((atan(p.y,p.x)+.32)/1.0471976+.5)*1.0471976-.32;
    vec2 hv=p-.385*vec2(cos(seg),sin(seg));
    float hr=length(hv),lip=dot(hv/max(hr,.001),vec2(-.35,-.94));
    float head=smoothstep(.132+px,.132-px,r);
    vec2 q=abs(vec2(p.x*.80+p.y*.60,p.y*.80-p.x*.60));
    float slot=smoothstep(.014+px,.014-px,min(q.x,q.y))*smoothstep(.078+px,.078-px,max(q.x,q.y));
    N=vec3(p.x*mix(-edge*1.4,3.4,head),1.,p.y*mix(-edge*1.4,3.4,head));
    add=vec3(.22*gauss((hr-.119)/.011)*(.5-.5*lip));
    grain=p*1.7+3.;
    shade=mix((.84-.26*edge-.12*dot(p,vec2(-.55,-.78)))*(1.-.45*exp(-max(r-.132,0.)*26.)),1.06-.9*slot,head);
    on=1.-smoothstep(.108+px,.108-px,hr);
  }
  float g=length(grain),a=atan(grain.y,grain.x);
  float brush=textureLod(uNoise,vec2(g*1.9,a*.06),0.).a-.5,fine=textureLod(uNoise,grain*.31,0.).r-.5;
  vec3 d=reflect(normalize(vec3(0.,-.8,-.6)),normalize(normalize(N)+vec3(dir.x,0.,dir.y)*brush*.10));
  // Turned metal throws a fan of light either side of the lamp.
  float fan=abs(sin(a+.62));fan*=fan;fan*=fan;
  vec3 c=mix(vec3(.15,.18,.22),vec3(.58,.63,.68),smoothstep(-.1,.95,d.y))*(.70+.62*fan);
  c=(c+.10*brush+.07*fine+vec3(.115,.12,.125))*shade+add;
  pixel=uPart.y<.5?vec4(c*on,on):vec4(mix(vec3(.012,.022,.038),c,on),1.);
}
