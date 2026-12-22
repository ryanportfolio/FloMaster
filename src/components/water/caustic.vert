#version 300 es
precision highp float;
// Light through ripples: a flat sheet of light, each point pushed along by the slope of the water
// above it. Where the sheet folds over, the light piles up into thin bright lines.
uniform vec2 uT; // time, how many squares the sheet has each way
out vec2 vFrom;
void main(){
  int N=max(int(uT.y),1),c=gl_VertexID/6,k=gl_VertexID%6;
  vec2 q=vec2(c%N,c/N)+vec2(k==1||k==3||k==4,k==2||k==4||k==5);
  vec2 p=q/uT.y*1.2-.1,a=p*6.2831853,m=vec2(0.);
  // Whole numbers of waves, so the picture repeats without a seam. caustic.frag has the same list.
  m+=vec2(2,1)*cos(dot(a,vec2(2,1))+uT.x*.9);
  m+=vec2(-1,2)*1.05*cos(dot(a,vec2(-1,2))+uT.x*.8+1.3);
  m+=vec2(3,-2)*.46*cos(dot(a,vec2(3,-2))-uT.x*1.1+4.);
  m+=vec2(-3,-3)*.33*cos(dot(a,vec2(-3,-3))+uT.x*1.25+2.2);
  m+=vec2(4,3)*.20*cos(dot(a,vec2(4,3))+uT.x*1.4+5.1);
  m+=vec2(-5,2)*.15*cos(dot(a,vec2(-5,2))+uT.x*1.5+.7);
  vFrom=a;
  gl_Position=vec4((p+m*.0088)*2.-1.,0.,1.);
}
