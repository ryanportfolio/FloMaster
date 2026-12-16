#version 300 es
precision highp float;
// Fast-compiling Stage 1 shader for the top viewport (hero mouth, elbow, and upper riser).
// Pixel-identical to burin.frag above min(joint.z - joint.w, joint.z - 4.5 * loom.w),
// which stays clear of the repair offset and copper spray; returns plain stock bg below
// that cutoff until the full burin.frag program finishes compiling in the background.
uniform vec4 view;
uniform vec4 bend;
uniform vec4 joint;
uniform vec4 loom;
uniform vec4 page;
uniform vec4 hand;
uniform float reveal;
out vec4 ink;
const float PI = 3.14159265;
const vec3 blue = vec3(0.52, 0.72, 0.83), copper = vec3(0.92, 0.55, 0.33), cream = vec3(1.0, 0.88, 0.71);
float sat(float a) {
  return clamp(a, 0.0, 1.0);
}
float cut(float p, float w) {
  float aa = max(fwidth(p), 0.009);
  return (1.0-smoothstep(w-aa*0.5, w+aa*0.5, abs(fract(p+0.5)-0.5)))*(1.0-smoothstep(0.47, 1.15, aa));
}
float line(float d, float w) {
  float aa = max(fwidth(d), 0.72);
  return 1.0-smoothstep(w-aa*0.5, w+aa*0.5, abs(d));
}
float gauss(float d) {
  return exp(-d*d);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x/view.w, view.z+view.y-gl_FragCoord.y/view.w);
  float W = view.x, mob = 1.0-smoothstep(600.0, 850.0, W), r = bend.w, R = bend.y, cy = bend.z+R;
  float mid = (joint.x+joint.y)*0.5, level = joint.z, T = joint.w, jr = loom.w;
  vec3 bg = mix(vec3(0.045, 0.089, 0.144), vec3(0.077, 0.145, 0.217), sat(0.82-0.4*p.x/W+0.14*cos(p.y/460.0)));
  float stock = fract(52.9829189*fract(dot(floor(p), vec2(0.06711056, 0.00583715))));
  bg += vec3((stock-0.5)*0.009);
  if (p.y>=min(level-T, level-4.5*jr)) {
    ink = vec4(bg, 1.0);
    return;
  }
  float sy = p.y;
  float c = 0.0, a = 0.0, bore = loom.z, inlet = 0.0, pressure = 0.0;
  float open = 1.0-page.w, barrel = joint.y-joint.x-2.0*T, corner = level-T;
  if (p.y<page.x) {
    float edge = page.x, radius = R, axis = bend.x, station = bend.z;
    float fade = 1.0-smoothstep(cy, max(cy+2.0, edge), sy);
    float colX = mix(joint.y, axis+radius, fade);
    bore = mix(loom.z, r, fade);
    vec2 d = vec2(p.x-axis, sy-cy);
    c = colX-p.x;
    a = axis+PI*0.5*radius+sy-cy;
    if (d.y<0.0 && d.x>0.0) {
      c = radius-length(d);
      a = axis+radius*(atan(d.y, d.x)+PI*0.5);
    } else if (d.y<0.0) {
      inlet = 1.0-smoothstep(-W*0.28, 0.0, d.x);
      float phase = p.x/W*PI*mix(5.6, 3.4, mob)-hand.x*1.25-hand.y*0.003-hand.z*0.12;
      c = sy-station-(sin(phase)+0.36*sin(phase*1.6+0.5))*inlet*r*0.28;
      a = p.x;
      bore = r*(1.0+inlet*(0.12+0.12*cos(phase)));
    }
    a -= axis+PI*0.5*radius-cy;
  } else {
    c = joint.y-p.x;
    a = p.y;
    float upstream = corner+0.5*PI*T+joint.y-T-mid-a;
    float entry = smoothstep(page.x, page.x+4.0*jr, a);
    float load = smoothstep(page.x, level, hand.y+view.y*0.62), feed = entry*(0.28+0.72*smoothstep(page.x, corner, a));
    float rise = open*feed*smoothstep(jr*0.18, jr*2.0, upstream)*(0.78+0.48*load);
    float squeeze = exp(-abs(upstream/jr-2.5)*0.8);
    pressure = rise*(0.56+0.65*squeeze)+open*smoothstep(-0.05, 0.70, upstream/jr)*(1.0-smoothstep(0.72, 5.6, upstream/jr));
    float halfBarrel = 0.5*barrel, intoTurn = smoothstep(halfBarrel, halfBarrel+PI*0.5*T+2.0*jr, abs(upstream));
    float rest = mix(jr, loom.z, intoTurn);
    float strain = 0.60*rise+0.24*pressure-0.26*squeeze*rise;
    bore = rest + min(0.84*T-rest, rest*1.24)*(1.0-exp(-strain*1.68));
  }
  float n = c/bore, ax = a/max(bend.w, 1.0);
  vec3 col = bg;
  float ghost = cut((abs(c)-bore)/mix(14.0, 8.0, mob), 0.035)*exp(-abs(abs(c)-bore)/(0.63*bore));
  col += vec3(0.065, 0.13, 0.16)*ghost;
  if (abs(n)<1.06) {
    float nn = clamp(n, -0.9999, 0.9999), theta = asin(nn), z = sqrt(1.0-nn*nn);
    float bank = inlet*(0.092*sin(ax*2.0-theta*2.7-hand.x*0.8)+0.037*sin(ax*3.2+theta*4.0));
    float tool = theta+0.26*(1.0-exp(-pressure))*sin(3.0*theta)+bank+0.008*sin(ax*2.5+theta*5.0)+0.003*sin(ax*11.0+theta*9.0);
    float highlight = gauss((nn-0.30-0.065*sin(ax*0.7+hand.z*1.1)+0.18*pressure)/(0.21-0.045*min(pressure, 1.0))), rim = gauss((nn+0.74)/0.19);
    float value = 0.30+0.65*highlight+0.42*rim+0.55*gauss((nn-0.9)/0.08)+0.09*cos(theta*7.0+ax*0.36);
    vec3 pigment = mix(blue, mix(copper, cream, 0.56*highlight), 1.0-inlet*0.94);
    float grain = cut(tool*mix(16.5, 9.2, mob)*(1.0-0.18*inlet), 0.13+0.09*highlight);
    float skive = cut((a+bore*z*0.29)/(3.4+1.1*mob)+theta*1.4, 0.074);
    float cross = cut(a/7.1+theta*5.1, 0.06);
    vec3 skin = bg*0.5+pigment*(0.037+0.08*value+grain*value+(skive+0.45*cross)*(0.11+0.2*rim+0.19*highlight)*(1.0-inlet*0.86));
    skin += pigment*(line(abs(c)-bore+1.2, 0.7)*0.72+line(abs(c)-bore+3.8, 0.48)*0.27);
    float score = line(c-0.30*loom.z, 0.59)*(1.0-smoothstep(loom.z, loom.z*2.8, bore));
    skin = mix(skin, copper, 0.63*score);
    col = mix(col, skin, 1.0-smoothstep(bore-0.75, bore+0.75, abs(c)));
  }
  if (reveal<0.999) {
    float flow = clamp((p.x/W)*0.68+max(0.0, (p.y-bend.z)/max(view.y, 1.0))*0.42, 0.0, 1.0);
    float front = mix(-0.32, 1.38, reveal);
    float mask = smoothstep(flow-0.52, flow+0.08, front);
    float veil = smoothstep(0.0, 0.25, reveal)*0.14;
    col = mix(bg, col, clamp(mask+veil*(1.0-flow*0.5), 0.0, 1.0)*smoothstep(0.0, 0.18, reveal));
  }
  ink = vec4(col, 1.0);
}
