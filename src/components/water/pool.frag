// The surface of the water seen from above, for wet.frag and sheen.frag: where a sight line meets
// it, how near its edge is, which way it leans.
vec3 o,rd,P,F;
vec2 e,rip;
float x,near,L,t,r,depth,edge,over,shore,wet,px,br,swirl,slope;
void pool(vec2 f){
  x=f.x/uSize.z;near=uLine.x+wobble(x)-f.y/uSize.z;L=uSea.x;
  o=uEye;rd=normalize(sight(f));
  float down=min(rd.y,-.002);
  t=(L-o.y)/down;
  // Where the water ends. The floor falls a little toward the back, so it leaves the near side first.
  P=o+t*rd;F=o-o.y/down*rd;
  r=length(P.xz);
  float slant=max(P.z,0.);
  float uneven=(.13*sin(P.x*.9+1.4*sin(P.z*.8+.5))+.10*sin(P.z*1.1-P.x*.4+2.)-.05)*(.095+.006*r)+.011*sin(P.x*2.1+1.2*sin(P.z*1.7))*sin(P.z*2.3+1.);
  depth=L-BOWL*r*r-.017*slant*slant+uneven*smoothstep(.55,1.5,r);
  edge=depth/max(fwidth(depth),1e-5)/uSize.z;over=step(rd.y,-.002)*step(L,o.y)*step(r,15.);
  shore=over*smoothstep(-.6,.6,edge*uSize.z*.5);
  // Down in the cup it stands a little longer.
  wet=max(shore,over*smoothstep(CUP+.012,CUP-.012,length(F.xz))*smoothstep(PLATE,PLATE+.05,L));
  vec4 S=texture(uWater,f/uSize.xy);
  t+=S.x;P=o+t*rd;
  r=length(P.xz);
  e=P.xz/max(r,.03);
  px=t*2.*uAim.x/uSize.y/max(-rd.y,.06);br=S.w;swirl=uFlow.z*smoothstep(4.6,1.,r);
  float m=max(r-uSea.w,0.),g=m*m+uSea.z;
  slope=min(2.*m*uSea.y/(g*g),6.);
  rip=S.yz*uFlow.w*mix(1.,smoothstep(0.,.14,depth),.85);
}
