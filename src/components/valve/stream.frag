#version 300 es
precision highp float;
uniform sampler2D uNoise;
uniform vec4 uEnd; // where the surface takes it: y, softness, clock, -
in vec2 vAt;
in vec4 vWater; // across -1..1, moment it left the pipe, time in the air, half width in px
in vec3 vFlow;  // look 0..1, share of the fall, how torn 0..1
out vec4 pixel;
float n(vec2 p){vec2 i=floor(p),f=p-i;return texture(uNoise,(i+f*f*(3.-2.*f)+.5)/256.).r;}
float gauss(float x){return exp(-x*x);}
void main(){
  float lat=vWater.x,born=vWater.y,w=vWater.w,s=vFlow.x,fall=vFlow.y;
  float side=lat>0.?11.:47.;
  // Every mark is tied to the moment the water left the pipe, so it falls and stretches with it.
  float rough=n(vec2(born*30.,side))*.6+n(vec2(born*74.,side+5.))*.4-.5;
  float swell=n(vec2(born*21.,90.))-.5;
  float loose=smoothstep(.05,.8,fall);
  float r=1.-.10*(1.-s)+(.16+.62*s*loose)*rough*smoothstep(-.1,.3,s)+(1.-s)*(.25+.9*loose)*swell;
  // A thin stream necks and parts on the way down.
  float weak=1.-smoothstep(.02,.34,s);
  r-=weak*loose*1.5*smoothstep(.50,.30,n(vec2(born*17.,70.)));
  // The first water of a new stream comes in pieces.
  float piece=.12+.6*n(vec2(born*46.,lat*1.1+31.));
  r-=2.6*smoothstep(piece,piece+.22,vFlow.z);
  float d=(r-abs(lat))*w;
  float cover=smoothstep(-.5,.9,d);
  if(cover<=0.)discard;
  float q=lat/max(r,.05);
  float s1=n(vec2(born*15.,q*2.6+born*3.)),s2=n(vec2(born*36.,q*6.5+20.)),s3=n(vec2(born*88.,q*9.+60.));
  float white=smoothstep(.22,1.,s)*(.62+.38*loose);
  // Clear water: a dark middle between two bright edges, one glint off centre.
  vec3 clear=mix(vec3(.17,.34,.50),vec3(.36,.62,.84),smoothstep(.1,.9,abs(q)));
  clear+=vec3(.55,.68,.76)*gauss((q+.38)*6.)*(.5+.7*s2);
  // Broken water: white, with streaks and dark gaps about a fifth of its width.
  float streak=.5*s1+.32*s2+.18*s3;
  vec3 froth=mix(vec3(.38,.62,.82),vec3(.91,.975,1.),smoothstep(.30,.62,streak));
  froth=mix(froth,vec3(.24,.46,.66),smoothstep(.38,.24,s2)*.6);
  vec3 col=mix(clear,froth,white);
  col*=1.-vec3(.36,.19,.08)*smoothstep(-.2,1.,q);
  col+=vec3(.72,.88,1.)*gauss((d-1.3)*.85)*(.62-.25*white);
  float a=cover*mix(.80,.97,max(white,smoothstep(3.,.5,d)));
  a*=smoothstep(.02,.06,s);
  // Loses its shape as it goes into the surface.
  a*=1.-smoothstep(uEnd.x-uEnd.y,uEnd.x+uEnd.y*.5,vAt.y+(s2-.5)*uEnd.y);
  pixel=vec4(min(col,1.)*a,a);
}
