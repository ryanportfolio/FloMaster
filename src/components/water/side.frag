// Through the glass front, below the line where the surface meets it: the shafts, the pale floor
// with the drain in it. Laid over the pictures of the surface above the line.
void main(){
  vec2 f=gl_FragCoord.xy,w=vec2(f.x/uSize.z,f.y/uSize.z+uMore.x);
  float L=uSea.x,wob=wobble(w.x);
  vec3 d=sight(f);
  float tg=(uAim.w-uEye.z)/d.z,unit=uSize.w/(2.*uAim.x*tg);
  vec3 ro=uEye+d*tg;
  float near=uLine.x+wob-f.y/uSize.z-unit*uSea.y/(dot(ro.xz,ro.xz)+uSea.z);
  float body=smoothstep(-1.,1.,near);
  if(body<=0.){pixel=vec4(0.);return;}
  vec3 deep=under(w,max(uWave.w-w.y+wob,uDim));
  vec3 rd=refract(normalize(d),vec3(0.,0.,1.),.80);
  // In front of the glass the floor goes on under the water until the water clears.
  float foot=BOWL*dot(ro.xz,ro.xz)-ro.y,out_=foot*unit;
  ro.y+=max(foot+.001,0.);
  vec3 col=ground(ro,rd),P=floorAt;
  float path=length(P-ro)+max(foot,0.),fr=length(P.xz),cover=L-BOWL*fr*fr,ink=uMore.y;
  // Light through the ripples gathers into a soft moving net on the floor. The dip bends it away
  // from the floor under it: a dark disc with a thin bright edge.
  float lit=smoothstep(0.,.5,cover)*smoothstep(9.,3.,fr);
  col*=mix(vec3(1.),vec3(.80,.90,.96),lit)*(1.+lit*(.62*caustic(P.xz)-.08));
  float disc=uSea.w*3.+.10,open=smoothstep(0.,.01,uSea.y);
  col*=1.-.30*open*smoothstep(disc*1.3,disc*.6,fr);
  // Water takes red first, then green; what it gives back is the rise's own blue.
  vec3 sigma=ink*vec3(.95,.60,.42),pass=exp(-sigma*path);
  vec3 blue=mix(vec3(.17,.37,.56),vec3(.085,.215,.375),smoothstep(0.,1.,near/uSize.w*1.6+path*.05))+max(deep-NAVY,0.)*.75;
  col=col*pass+blue*(1.-dot(pass,vec3(.2,.4,.4)));
  // Then it is dry, with some blue light spilled on it.
  float cl=uWave.z;
  col=mix(col,SKY*(1.-vec3(.26,.11,.04)*exp(-max(out_,0.)*.022)*min(L*.7,1.)),smoothstep(-.7,.7,out_)*smoothstep(.02,.12,L)*smoothstep(.6,1.,cl));
  // Clearing water lets red through last, so the change from navy passes through blue.
  col=mix(deep,col,cl>=1.?vec3(1.):exp(-(1.-cl)*vec3(5.,3.,2.))*smoothstep(0.,.15,cl));
  col+=vec3(.72,.88,1.)*.62*gauss(near*.55)*smoothstep(2.,-6.,out_);
  pixel=vec4(col+(hash(f)-.5)*.010,1.)*body;
}
