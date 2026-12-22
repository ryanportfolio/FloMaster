// The pale floor and the drain with no water over them, and what the water leaves behind: a thin
// film that dries inward, and a few drops.
void main(){
  vec2 f=gl_FragCoord.xy;
  vec3 col=ground(uEye,normalize(sight(f)));
  vec2 q=floorAt.xz;
  float fr=length(q);
  if(uEnd.x+uEnd.y>0.&&fr<3.6){
    float fw=uEye.y*uAim.x/uSize.y*6.+.006,in_=uEnd.x*2.9-fr+(textureLod(uNoise,q*.035+.4,1.).r-.5)*2.2-.4,on=smoothstep(.6,.64,fr);
    col*=1.-on*smoothstep(0.,.1,uEnd.x)*(smoothstep(-fw,fw,in_)*vec3(.040,.024,.014)+.03*gauss(in_/fw));
    vec2 g=q*2.3,id=floor(g);
    float h1=hash(id+17.),h2=hash(id+41.),h3=hash(id+5.);
    vec2 c=(fract(g)-.5-.55*(vec2(h2,h3)-.5))/2.3;
    float size=(.020+.052*h2*h2)*uEnd.y*step(.62,h1)*smoothstep(2.9,1.8,fr+h3)*on,dr=length(c*vec2(1.,1.+.12*h3));
    if(dr<size*1.9){
      float u=dr/size,along=dot(c,vec2(-.57,-.82))/size;
      vec3 bead=col*(1.-.30*along*u-.16*u*u)+.10*smoothstep(.1,-.9,along)*u+.9*gauss(length(c/size-vec2(-.26,-.37))*5.);
      col*=1.-.16*smoothstep(size*1.9,size*.8,length(c+vec2(-.57,-.82)*size*.35));
      col=mix(col,bead,smoothstep(size+fw*.4,size-fw*.4,dr));
    }
  }
  // Down to exactly the page's own floor at the foot of the picture, where Contact begins.
  col=mix(SKY,col+(hash(f)-.5)*.010,smoothstep(0.,110.*uSize.z,f.y));
  pixel=vec4(col,1.);
}
