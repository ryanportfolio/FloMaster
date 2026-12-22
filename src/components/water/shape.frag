// The shape of the water seen from above, at a lower resolution, for wet.frag to colour: how far
// the sight line goes on past the level surface into the dip, the slope of the ripples, and how
// bright the streaks are. A program of its own, so that neither takes a browser long to build.

// The noise blown up large. The sampler's own blending has 256 steps, and they show on a mirror.
vec4 soft(vec2 uv){
  vec2 q=uv*256.-.5,i=floor(q),u=q-i;
  ivec2 a=ivec2(i);
  return mix(mix(texelFetch(uNoise,a&255,0),texelFetch(uNoise,(a+ivec2(1,0))&255,0),u.x),
    mix(texelFetch(uNoise,(a+ivec2(0,1))&255,0),texelFetch(uNoise,(a+1)&255,0),u.x),u.y);
}
float sea(float r){float m=max(r-uSea.w,0.);return uSea.x-uSea.y/(m*m+uSea.z);}

void main(){
  vec3 o=uEye,rd=normalize(sight(gl_FragCoord.xy*uShape));
  pixel=vec4(0.);
  if(rd.y>-.002||o.y<uSea.x)return;
  float from=(uSea.x-o.y)/rd.y,t=from,level=length(rd.xz);
  vec3 P=o+t*rd;
  // Walk down the sight line into the dip. Never past the surface: the step allows for the slope.
  if(uSea.y>0.&&length(P.xz)<5.)for(int i=uZero;i<14;i++){
    float q=length(P.xz),m=max(q-uSea.w,0.),g=m*m+uSea.z;
    t+=clamp((P.y-sea(q))/(-rd.y+2.*m*uSea.y/(g*g)*level),-.2,.2);
    P=o+t*rd;
  }
  // Ripples as a slope. Near the drain they ride the flow: q is constant along each spiral path and
  // u is how far along it the water has come, so the pattern winds in without ever winding up.
  vec2 p=P.xz;
  float r=length(p),fine=1./(1.+t*2.*uAim.x/uSize.y/max(-rd.y,.06)*60.),br=0.;
  vec4 a=soft(p*.047+vec2(.013,-.021)*uFlow.y),b=soft(p.yx*.17+vec2(-.031,.017)*uFlow.y+.37);
  vec2 rip=((a.gb-.5)*.95+(b.gb-.5).yx*.85*fine)*fine,e=p/max(r,.03),th=vec2(-e.y,e.x);
  float w=uFlow.z*smoothstep(4.6,1.,r),q=(atan(p.y,p.x)+1.9*log(max(r,.03)))*.1591549,u=r*r+uFlow.x;
  vec4 k=soft(vec2(q,u*.045)),l=soft(vec2(q+.31,u*.08+.5));
  float gq=(k.g-.5)*.62+(l.g-.5)*.55,gs=(k.b-.5)*.22+(l.b-.5)*.24;
  rip=mix(rip,(th+1.9*e)*gq*min(1./max(r,.30),2.1)*.9*smoothstep(.10,.55,r)+e*gs*2.*r,w);
  pixel=vec4(t-from,rip,((k.r-.5)*1.7+(l.r-.5)*1.4)*w);
}
