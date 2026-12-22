// What the surface of the water adds over wet.frag: the room it mirrors, and its edge.
// The pale room the water reflects: soft all round, darker low down, one window.
vec3 env(vec3 d,float blur){
  vec3 c=mix(vec3(.34,.50,.66),vec3(.86,.93,.98),smoothstep(0.,.75,d.y));
  vec2 w=d.xz/max(d.y,.05)-vec2(-.55,-.78);
  w=vec2(w.x*.94+w.y*.34,w.y*.94-w.x*.34);
  vec2 e=smoothstep(vec2(.40,.52)+blur,vec2(.40,.52)-blur-.02,abs(w));
  float bar=smoothstep(.0,.05+blur,abs(w.x))*smoothstep(0.,.05+blur,abs(w.y-.05));
  return c+vec3(1.,1.02,1.04)*e.x*e.y*mix(bar,1.,min(blur*3.,1.))*1.9;
}

void main(){
  vec2 f=gl_FragCoord.xy;
  pool(f);
  vec2 G=e*(slope*(1.+.10*br)+uEnd.w*.5*sin(r*26.-uFlow.x*7.)*exp(-r*.9))+rip;
  vec3 N=normalize(vec3(-G.x,1.,-G.y));
  float nv=1.-clamp(dot(-rd,N),0.,1.),nv2=nv*nv,shine=min(.02+.98*nv2*nv2*nv,.86)*smoothstep(PLATE,.02,L)*smoothstep(.12,.45,r);
  vec3 refl=env(reflect(rd,N),.05+min(px*7.,.4)+.5*(1.-smoothstep(.6,1.,uFlow.z)));
  vec4 c=vec4(refl,1.)*shine;
  c.rgb+=vec3(.9,.97,1.)*max(refl.r-1.25,0.)*.10*smoothstep(.03,.4,L);
  c=mix(c,vec4(.40,.62,.82,1.),uLine.z*.42);

  // The sum and the share of the picture below that is covered, ready to be laid over it.
  // The edge of the pool is the rise's line again, thin: a bright thread with a pale blue side.
  float out_=smoothstep(.95,1.12,length(F.xz))*smoothstep(0.,.03,L);
  c=mix(c,vec4(.52,.76,.92,1.),.22*exp(-max(edge,0.)/6.)*out_);
  c.rgb+=vec3(.30,.22,.14)*gauss((edge-1.9)*.75)*out_;
  // Just outside it the water is a film: a faint strip, then a second fine line.
  float rim=step(.03,L)*smoothstep(15.,12.,r)*(1.-shore)*over*mix(.13,.24,smoothstep(.05,.5,L))*(smoothstep(-4.8,-3.8,edge)+.4*exp(min(edge+4.5,0.)/4.));
  c=mix(vec4(vec3(.55,.75,.90)*rim,rim),c,wet);
  // The strip of surface just behind the line, as in the rise, where the real one is still too flat.
  float far=near+9.+uLine.y*(1.+.7*sin(x*.013-uWave.x*.6)+.3*sin(x*.034+uWave.x*1.3));
  c=mix(c,vec4(vec3(.40,.62,.82)+.10*sin(x*.03+uWave.x*2.3),1.),smoothstep(-1.,1.,far)*uLine.z*(.62+.2*sin(x*.017-uWave.x)));
  c=mix(c,vec4(.30,.55,.78,1.),uLine.z*.55*gauss(far*.55));
  pixel=c+vec4(vec3(.72,.88,1.)*.62*gauss(near*.55),0.);
}
