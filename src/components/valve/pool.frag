#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec3 uView;     // canvas size in CSS px, device px per CSS px
uniform vec4 uSurf;     // front edge of the surface, depth of the strip seen from above, floor, clock
uniform vec4 uJet;      // where the water lands: x, how hard, depth of the bubbles below it, foam
uniform vec3 uCalm;     // swell, cells in uLine, share of the full depth
uniform sampler2D uLine;  // per column: wave height, foam, bubbles
uniform sampler2D uNoise;
out vec4 pixel;
float n(vec2 p){vec2 i=floor(p),f=p-i;return texture(uNoise,(i+f*f*(3.-2.*f)+.5)/256.).r;}
float gauss(float x){return exp(-x*x);}
vec4 line(float x){
  float u=clamp(x/uView.x,0.,1.)*(uCalm.y-1.),i=floor(u);
  return mix(texelFetch(uLine,ivec2(int(i),0),0),texelFetch(uLine,ivec2(int(min(i+1.,uCalm.y-1.)),0),0),u-i);
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uView.y*uView.z-gl_FragCoord.y)/uView.z;
  float x=p.x,T=uSurf.w,sw=uCalm.x;
  if(p.y<uSurf.x-uSurf.y-30.){pixel=vec4(0.);return;}
  vec4 here=line(x);
  float front=uSurf.x-here.r-sw*(.62*sin(x*.021+T)+.38*sin(x*.047-T*1.7));
  float back=uSurf.x-uSurf.y-.8*line(x+10.).r-sw*.6*(sin(x*.013-T*.6)+.5*sin(x*.034+T*1.3));
  float near=p.y-front,far=p.y-back,strip=max(front-back,1.),z=clamp(-near/strip,0.,1.);
  float body=smoothstep(-.7,.7,near),top=smoothstep(-.7,.7,far)*(1.-body);
  float dx=x-uJet.x;
  vec3 col=vec3(0.);float a=0.;

  // The surface seen from just above: light running along the ripples, rings, and torn foam stretched
  // along the throw. Up the strip is away from the eye, so marks there are packed closer.
  float away=1.-pow(1.-z,1.6),lively=min(sw*.4,1.);
  vec2 g=vec2(x*.022,away*3.2);
  vec2 bend=vec2(n(g*1.7+vec2(T*.21,3.)),n(g*1.3+vec2(9.,-T*.17)))-.5;
  float v1=n(g*vec2(1.,1.6)+bend*1.8+vec2(-T*.16,T*.10)),v2=n(g*vec2(2.7,2.9)-bend*2.2+vec2(T*.24,20.-T*.13));
  float thread=pow(1.-abs(2.*v1-1.),7.)+.6*pow(1.-abs(2.*v2-1.),9.);
  vec3 sheet=mix(vec3(.215,.385,.54),vec3(.115,.225,.35),away)+vec3(.10,.17,.22)*(v1-.5)*lively;
  sheet+=vec3(.42,.62,.78)*thread*(.10+.52*lively);
  float r=length(vec2(dx,(z-.5)*strip*3.4));
  float ring=sin(r*.19-T*11.+bend.x*1.6)*exp(-r/(70.+130.*uJet.y))*uJet.y*1.1*smoothstep(.12,.55,n(vec2(x*.03-T*.3,z*3.+7.)));
  sheet+=vec3(.42,.58,.70)*pow(max(ring,0.),1.5)*1.9-vec3(.12,.18,.22)*max(-ring,0.);
  // Foam drifts with the surface. Thick only where the water lands; past that holes open in it, then a torn
  // web is left, then loose flecks.
  vec2 k=vec2((x-T*34.)*.036,away*2.6)+bend*.8;
  float f3=n(k*vec2(4.6,5.2)+vec2(-T*.25,80.));
  k.x+=.75*(f3-.5);
  float f1=n(k+vec2(0.,T*.12)),f2=n(k*2.4+vec2(T*.2,40.));
  float froth=(.36*f1+.38*f2+.26*f3-.5)*2.1+.5,past=smoothstep(8.,64.,dx),amt=here.g;
  float thick=amt*(1.45-.42*past)-.22-.12*past-froth;
  float hole=smoothstep(.50,.66,n(k*vec2(1.5,1.3)+vec2(T*.1,130.)))*past;
  float web=smoothstep(.80,.97,1.-abs(2.*n(k*vec2(1.9,1.5)+bend*1.6+vec2(0.,170.))-1.))*smoothstep(.08,.4,amt)*(.45+.55*f3);
  float fleck=smoothstep(.70,.82,f3)*smoothstep(.45,.6,f1)*smoothstep(.03,.25,amt);
  float foam=max(smoothstep(0.,.11,thick)*(1.-hole),max(web*.85,fleck*.9));
  sheet=mix(sheet,mix(vec3(.42,.64,.81),vec3(.93,.985,1.),clamp(smoothstep(0.,.4,thick)*.7+.9*f3-.1,0.,1.)),foam*.95);
  col=mix(col,sheet,top);a=max(a,top*.94);

  // Below it: clear blue, light falling through, bubbles driven down where the water lands.
  float full=max(uSurf.z-front,1.),sink=clamp(near/full,0.,1.),q=near;
  vec3 deep=mix(vec3(.215,.40,.55),vec3(.075,.165,.28),smoothstep(-.05,.95,sink));
  float sl=x+p.y*.42;
  float net=n(vec2(sl*.030+T*.22,3.))*n(vec2(sl*.0113-T*.1,9.));net=net*net*3.2;
  deep+=vec3(.10,.235,.35)*net*(1.-sink)*(1.-sink)*(.45+.55*lively);
  float plume=here.b*exp(-q*q/(uJet.z*uJet.z+1.));
  vec2 c=vec2((dx-q*.32)*.052,q*.046-T*1.7);
  float c1=n(c+vec2(0.,n(c*1.8+30.)*1.3)),c2=n(c*2.9+vec2(5.,-T*1.6)),c3=n(c*7.+60.);
  float milk=smoothstep(.12,.56,plume*(.16+1.05*c1+.5*(c2-.5)+.22*(c3-.5)));
  deep=mix(deep,mix(vec3(.38,.62,.79),vec3(.80,.93,.99),smoothstep(.35,.9,milk*(.6+.7*c2))),milk*clamp(.30+.85*c2+.25*c3,0.,.92));
  vec2 bc=vec2(x*.061+.5*sin(T*1.3+q*.05)*.2,q*.061+T*.62),bi=floor(bc);
  vec4 h=texture(uNoise,(bi+.5)/256.);
  vec2 bo=fract(bc)-.5-.62*(h.gb-.5);
  float rad=.035+.12*h.a*h.a,bub=step(.70,h.r)*((1.-smoothstep(0.,.04,abs(length(bo)-rad)))*(.35+.65*smoothstep(-rad,rad,-bo.y))+.25*(1.-smoothstep(rad*.8,rad,length(bo))));
  deep+=vec3(.50,.74,.90)*bub*smoothstep(.04,.45,here.b+here.g*.6)*(1.-sink)*smoothstep(3.,14.,q);
  col=mix(col,deep,body);a=max(a,body*.97);

  // The site's bright line where the surface meets the eye, and a fainter one along the far edge.
  float lit=(.66+.30*n(vec2(x*.013-T*.2,50.))*(1.+lively)+.12*here.g)*(.50+.50*lively);
  vec3 crest=vec3(.72,.88,1.)*(1.35*gauss(near*.60)*lit+.20*gauss(near*.16)*lit+.26*gauss(far*.8));
  float edge=smoothstep(-34.,-4.,far);
  col=col*a+crest*edge;
  pixel=vec4(min(col,1.),clamp(max(a,max(crest.r,crest.b)*edge*.9),0.,1.));
}
