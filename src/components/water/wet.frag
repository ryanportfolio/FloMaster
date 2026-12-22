// The water seen from above, laid over dry.frag: what lies under it and the light on its floor.
// sheen.frag goes on top of this: two small programs, because Firefox stops the page to build one.
void main(){
  vec2 f=gl_FragCoord.xy;
  pool(f);
  // What lies below is bent by the smooth shape of the water, with only a little of the ripple:
  // the full ripple tears the metal to shreds.
  vec2 G=e*slope*.5+rip*mix(.18,1.,smoothstep(1.,2.8,r));
  vec3 dir=refract(rd,normalize(vec3(-G.x,1.,-G.y)),.75);
  dir=normalize(vec3(dir.x,min(dir.y,-.2),dir.z));
  vec3 col=mix(SKY,ground(P,dir),uJoin.z);
  vec2 q=floorAt.xz;
  float fr=length(q),path=length(floorAt-P),thin=max(depth,L-PLATE-.2*step(.02,L));

  // Light through the ripples: a soft net far out, streaks near the drain, and the dark disc with a
  // bright edge that a dip leaves under it.
  float focus=smoothstep(0.,.4,thin)*exp(-path*.28),dip=clamp(uSea.y*3.,0.,1.);
  float beam=1.+(.62*caustic(q)*(1.-.75*swirl)-.08+br*.5)*focus;
  beam*=1.-.20*dip*exp(-pow(fr/1.25,4.))+.18*dip*gauss((fr-1.42)/.13)*smoothstep(.1,.6,L);
  col*=max(beam,.35)*mix(vec3(1.),vec3(.84,.92,.965),smoothstep(0.,.5,thin));
  vec3 pass=exp(-(path+.08*smoothstep(0.,.05,thin))*vec3(.95,.60,.42)*uMore.y);
  col=col*pass+vec3(.115,.275,.46)*(1.-dot(pass,vec3(.2,.4,.4)));

  // Down the middle of the swirl nothing but the dark of the pipe.
  col=mix(vec3(.02,.045,.075),col,max(smoothstep(.05,.32,r),smoothstep(.024,.006,uSea.y)));
  pixel=vec4(col+(hash(f)-.5)*.010,1.)*wet;
}
