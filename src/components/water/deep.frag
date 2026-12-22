// The visitor is under water: nothing but the light coming down through it.
void main(){
  vec2 f=gl_FragCoord.xy;
  vec2 w=vec2(f.x/uSize.z,f.y/uSize.z+uMore.x);
  pixel=vec4(under(w,max(uWave.w-w.y,uDim))+(hash(f)-.5)*.010,1.);
}
