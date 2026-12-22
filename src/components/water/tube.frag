// The tube of air seen from the side through the glass, from the surface down into the drain. Laid
// over side.frag, in the few columns it takes up.
void main(){
  vec2 f=gl_FragCoord.xy;
  float L=uSea.x;
  vec3 d=sight(f);
  float tg=(uAim.w-uEye.z)/d.z,unit=uSize.w/(2.*uAim.x*tg);
  vec3 ro=uEye+d*tg,rd=refract(normalize(d),vec3(0.,0.,1.),.80);
  float near=uLine.x+wobble(f.x/uSize.z)-f.y/uSize.z-unit*uSea.y/(dot(ro.xz,ro.xz)+uSea.z);
  float tt=-ro.z/rd.z,spin=uMore.z;
  vec3 Q=ro+rd*tt;
  float below=L-Q.y;
  pixel=vec4(0.);
  if(below<.02||below>uMore.w||Q.y<-.2||near<-1.)return;
  float v=below/max(L,.2);
  float lean=(.115*sin(v*2.6+.4+spin*.35)*(1.-.2*v)+.04*sin(v*6.5-spin*.9))*smoothstep(0.,.35,v)*smoothstep(1.05,.72,v)*smoothstep(1.2,1.9,L);
  float tip=min((1.-below/uMore.w)*7.,1.),flare=sqrt(max(uSea.y/below-uSea.z,0.));
  float turns=log(1.+below/uSea.w*.55)*-7.5-spin*4.;
  float R=max((uSea.w*sqrt(tip*(2.-tip))+flare)*(1.+.09*cos(turns*2.+(n(vec2(Q.y*3.3,spin*.7))-.5)*3.)*smoothstep(.1,.5,below)),.001);
  float x=(Q.x-lean)/R,fine=1.4/(unit*uSize.z*R),in_=smoothstep(1.+fine,1.-fine,abs(x))*smoothstep(-.2,.05,Q.y);
  // Ribs wrap the wall like a loose rope: the near wall leans one way, the far wall the other.
  x=clamp(x,-.999,.999);
  float z=sqrt(1.-x*x),fa=asin(x)+turns,ba=3.1415927-fa+2.*turns;
  float w1=n(vec2(fa*1.1,Q.y*2.1))-.5,w2=n(vec2(ba*.9+40.,Q.y*1.6))-.5;
  float ra=fa*2.+w1*3.6,rf=cos(ra),df=-sin(ra),rb=cos(ba*2.+w2*3.6);
  // Side on, the wall is a mirror (air behind water); face on, you look through to the far wall.
  vec3 rr=reflect(rd,normalize(vec3(x+.55*df,.55*df+min(flare/below*.5,1.2),z+.12)));
  vec3 mirror=mix(vec3(.05,.13,.24),vec3(.50,.74,.90),smoothstep(-.55,.75,rr.y+.25*rr.x));
  mirror+=vec3(.85,.92,.95)*(gauss((rr.x+.62)*5.)+.7*gauss((rr.x-.80)*7.))*smoothstep(-.5,.2,rr.y);
  vec3 thru=mix(vec3(.36,.60,.80),vec3(.86,.94,.98),.46+.30*rf)-vec3(.40,.31,.22)*smoothstep(.2,.95,rb)*(.5+.5*smoothstep(.3,-.6,rf));
  vec3 tube=mix(thru,mirror,smoothstep(.42,.80,abs(x)+.20*rf));
  float hot=max(rf,0.);hot*=hot;hot*=hot;hot*=hot;
  tube+=vec3(.9,.95,1.)*hot*(.35+.6*smoothstep(.1,.5,-x)*smoothstep(.95,.6,-x));
  tube=tube*(1.-.72*smoothstep(.80,.97,abs(x)))+vec3(.55,.75,.88)*gauss((abs(x)-.80)*12.)*(.5+.5*w1);
  vec3 pass=exp(-uMore.y*vec3(.95,.60,.42)*tt);
  tube=tube*pass+vec3(.13,.30,.47)*(1.-dot(pass,vec3(.2,.4,.4)));
  pixel=vec4(tube+vec3(.72,.88,1.)*.62*gauss(near*.55),1.)*in_*smoothstep(-1.,1.,near)*smoothstep(.55,1.,uWave.z);
}
