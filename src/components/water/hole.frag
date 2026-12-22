// Laid over wet.frag, round the drain only: the dark mouth of the swirl a little below the surface,
// always a clean round, and the tube of air that goes on down from it into the drain.
void main(){
  vec3 o=uEye,rd=normalize(sight(gl_FragCoord.xy));
  float L=uSea.x,down=min(rd.y,-.002),open=smoothstep(.006,.024,uSea.y);
  float ref=min(.34,max(L-PLATE,.001)*.45),wide=uSea.w+sqrt(max(uSea.y/ref-uSea.z,0.));
  vec3 M=o+(L-ref-o.y)/down*rd;
  float r=length(M.xz),hollow=smoothstep(wide*1.06,wide*.66,r)*open*.93;
  float br=max(texture(uWater,gl_FragCoord.xy/uSize.xy).w,0.);
  vec3 dark=vec3(.012,.028,.050)+vec3(.09,.16,.24)*smoothstep(-.3,1.,-M.z/max(r,.03))*(.3+.9*br);
  // Where the sight line passes closest to the tube's middle.
  float low=clamp(o.y-dot(o.xz,rd.xz)/dot(rd.xz,rd.xz)*down,PLATE,L-ref);
  M=o+(low-o.y)/down*rd;
  float girth=mix(uSea.w*1.1+.02,wide,pow((low-PLATE)/max(L-ref-PLATE,.01),2.)),tube=smoothstep(1.,.88,length(M.xz)/girth)*open*smoothstep(.015,.08,uSea.w)*smoothstep(-.12,.25,low);
  float x=clamp(M.x/girth,-1.,1.),rib=max(sin(x*2.2+low*9.-uMore.z*3.),0.);
  vec4 glass=mix(vec4(.12,.14,.15,.14),vec4(.08,.19,.33,.8),smoothstep(.5,.95,abs(x)));
  glass.rgb+=vec3(.45,.51,.54)*(gauss((x+.55)*6.)+.35*rib*rib*rib*(1.-x*x));
  pixel=mix(glass*tube,vec4(dark,1.),hollow);
}
