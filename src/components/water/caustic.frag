#version 300 es
precision highp float;
in vec2 vFrom;
uniform vec2 uT;
out vec4 c;
vec3 bend=vec3(0.);
void wave(vec2 k,float amount,float phase){bend-=vec3(k.x*k.x,k.y*k.y,k.x*k.y)*amount*sin(dot(vFrom,k)+phase);}
void main(){
  wave(vec2(2,1),1.,uT.x*.9);
  wave(vec2(-1,2),1.05,uT.x*.8+1.3);
  wave(vec2(3,-2),.46,-uT.x*1.1+4.);
  wave(vec2(-3,-3),.33,uT.x*1.25+2.2);
  wave(vec2(4,3),.20,uT.x*1.4+5.1);
  wave(vec2(-5,2),.15,uT.x*1.5+.7);
  // How much the sheet is squeezed here: the light gets brighter by as much.
  vec3 j=bend*.0552920+vec3(1.,1.,0.);
  float area=j.x*j.y-j.z*j.z;
  c=vec4(.25/sqrt(area*area+.014));
}
