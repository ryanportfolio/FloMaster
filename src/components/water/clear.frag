// The surface is in the picture: it comes down and settles while the water under it clears, until
// its foot is the pale floor Contact stands on.
float gauss(float x){return exp(-x*x);}
float wobble(float x){return uLine.y*(.62*sin(x*.021+uWave.x)+.38*sin(x*.047-uWave.x*1.7));}
// Two copies of the light net, turned and sized differently, where they agree: it never repeats.
float caustic(vec2 p){
  float a=texture(uLight,p*.27+.5).r,b=texture(uLight,mat2(.79,.61,-.61,.79)*p*.203+.23).r;
  float c=a*b*3.2;
  return c/(.34+c);
}
void main(){
  vec2 f=gl_FragCoord.xy,p=f/uSize.z,w=vec2(p.x,p.y+uJoin.z);
  float mid=p.x-.5*uSize.x/uSize.z,H=uSize.w,wob=wobble(p.x),near=uLine.x+wob-p.y,cl=uWave.z,ph=uWave.x;
  vec3 deep=under(w,max(uWave.w-w.y+wob,uRest.z)),shaft=max(deep-NAVY,0.);
  // Clear water: light blue under the surface, paler toward the floor, with the light net on it.
  float down=clamp(near/max(uLine.x,1.),0.,1.),back=max(.62*uLine.x-p.y,0.)/H;
  vec3 col=mix(vec3(.25,.55,.80),vec3(.56,.79,.93),smoothstep(0.,.75,down));
  col=mix(col,SKY,uRest.x*smoothstep(.42,1.,down));
  float z=1./(.10+back*1.5);
  col+=(caustic(vec2(mid/H*z*2.6,z*2.1))-.18)*.26*smoothstep(0.,.10,back)*(1.-smoothstep(.62,1.,down))*vec3(.85,.95,1.);
  // Light on light goes to white, never to a colour of its own.
  col=1.-(1.-col)*(1.-min(shaft*vec3(1.,.62,.45)*(1.-.8*down),1.));
  // Clearing water lets red through last, so the change from navy passes through blue.
  col=mix(deep,col,cl>=1.?vec3(1.):exp(-(1.-cl)*vec3(5.,3.,2.))*smoothstep(0.,.15,cl));
  // The surface itself, seen from just above: it runs back from the line and is lost in the pale
  // room. Its ripples get closer and finer the farther back they are.
  float back_=clamp(-near/uLine.z,0.,1.),far=1./(1.06-back_);
  vec2 q=vec2(mid*.0016*mix(1.,far,.18),far*.13);
  float rip=textureLod(uNoise,q+vec2(ph*.006,-ph*.004),1.).r+textureLod(uNoise,q*vec2(2.3,2.9)-vec2(ph*.009,ph*.003),1.).r-1.;
  vec3 top=mix(vec3(.50,.76,.94),SKY,smoothstep(0.,.95,back_));
  // Hollows turn a deeper blue instead of darker, which looks grey here; crests turn to light.
  top=mix(top,vec3(.27,.60,.88),clamp(-rip*2.2,0.,.75)*(1.-back_));
  top=mix(top,vec3(.97,.99,1.),clamp(rip*1.5,0.,.8)*(1.-back_));
  col=mix(min(top,vec3(1.)),col,smoothstep(-1.,1.,near));
  col+=vec3(.60,.72,.80)*.62*gauss(near*.6)+vec3(.10,.13,.15)*exp(-max(near,0.)*.09)*step(0.,near)*cl;
  pixel=vec4(mix(SKY,col,smoothstep(-uLine.z,-uLine.z*.8,near))+(hash(f)-.5)*.010,1.);
}
