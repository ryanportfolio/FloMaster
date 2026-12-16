#version 300 es
precision highp float;
// All distances are in CSS pixels on one sheet, including the centre of the repair.
uniform vec4 view;  // slice size, document origin, pixel ratio
uniform vec4 bend;  // elbow tangent, radius, inlet level, bore
uniform vec4 joint;  // left & right riser, repair level, turn radius
uniform vec4 loom;  // fan inlet/outlet, shaft radius, repair radius
uniform vec4 page;  // end of mouth, work-order foot, sheet height, settled sleeve (0..1)
uniform vec4 hand;  // opening stroke, scroll pressure, pointer x & y
uniform float reveal; // 0..1 directional ink emergence on load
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
  float sy = p.y;
  float c = 0.0, a = 0.0, bore = loom.z, inlet = 0.0, sil = 1.0;
  float release = page.w*(1.0-smoothstep(mid-jr*2.0, mid+jr*2.0, p.x))*step(level-T-jr, p.y);
  float open = 1.0-page.w, pressure = 0.0,
  barrel = joint.y-joint.x-2.0*T, corner = level-T,
  unrolled = corner+PI*T+barrel, fan = 0.0;
  if (p.y<page.x) {
    float edge = page.x, radius = R, axis = bend.x, station = bend.z;
    float fade = 1.0-smoothstep(cy, max(cy+2.0, edge), sy);
    float col = mix(joint.y, axis+radius, fade);
    bore = mix(loom.z, r, fade);
    vec2 d = vec2(p.x-axis, sy-cy);
    c = col-p.x;
    a = axis+PI*0.5*radius+sy-cy;
    if (d.y<0.0 && d.x>0.0) {
      c = radius-length(d);
      a = axis+radius*(atan(d.y, d.x)+PI*0.5);
    }
    else if (d.y<0.0) {
      inlet = 1.0-smoothstep(-W*0.28, 0.0, d.x);
      float phase = p.x/W*PI*mix(5.6, 3.4, mob)-hand.x*1.25-hand.y*0.003-hand.z*0.12;
      c = sy-station-(sin(phase)+0.36*sin(phase*1.6+0.5))*inlet*r*0.28;
      a = p.x;
      bore = r*(1.0+inlet*(0.12+0.12*cos(phase)));
    }
    // Continue the ruler onto both shafts with the same station and tangent.
    float offset = axis+PI*0.5*radius-cy;
    a-=offset;
  } else if (p.y<loom.x) {
    // A forged offset: two quarter-turns joined by a straight barrel. At the
    // repair the barrel is horizontal, so a sleeve can slide on its true axis.
    if (p.y<level-T) {
      c = joint.y-p.x;
      a = p.y;
    }
    else if (p.y>level+T) {
      c = joint.x-p.x;
      a = unrolled+p.y-level-T;
    }
    else if (p.x>joint.y-T) {
      vec2 d = p-vec2(joint.y-T, level-T);
      c = T-length(d);
      a = corner+atan(d.y, d.x)*T;
    }
    else if (p.x<joint.x+T) {
      vec2 d = p-vec2(joint.x+T, level+T);
      c = length(d)-T;
      a = corner+PI*0.5*T+barrel+atan(-d.x, -d.y)*T;
    }
    else {
      c = level-p.y;
      a = corner+PI*0.5*T+joint.y-T-p.x;
    }
    float upstream = corner+0.5*PI*T+joint.y-T-mid-a;
    // The feed neck swells over the two upstream accounts; flutes crowd into
    // its waist. Only the advancing page spring can set and unload the strain.
    float entry = smoothstep(page.x, page.x+4.0*jr, a);
    float load = smoothstep(page.x, level, hand.y+view.y*0.62), feed = entry*(0.28+0.72*smoothstep(page.x, corner, a)),
    rise = open*feed*smoothstep(jr*0.18, jr*2.0, upstream)*(0.78+0.48*load),
    squeeze = exp(-abs(upstream/jr-2.5)*0.8);
    pressure = rise*(0.56+0.65*squeeze)+open*smoothstep(-0.05, 0.70, upstream/jr)*(1.0-smoothstep(0.72, 5.6, upstream/jr));
    // Sweep the section along the neutral axis, not across horizontal strips.
    // Reserve an inner bend radius even at peak load; flutes cannot fold over.
    float halfBarrel = 0.5*barrel, intoTurn = smoothstep(halfBarrel, halfBarrel+PI*0.5*T+2.0*jr, abs(upstream));
    float rest = mix(jr, loom.z, intoTurn);
    float strain = 0.60*rise+0.24*pressure-0.26*squeeze*rise;
    bore = rest + min(0.84*T-rest, rest*1.24)*(1.0-exp(-strain*1.68));
    release = page.w*smoothstep(-2.0*jr, 2.0*jr, mid-p.x);
  } else if (p.y<loom.y) {
    sil = 0.0;
    c = W;
  }
  else {
    c = joint.y-p.x;
    a = unrolled+p.y-level-T;
    release = page.w;
  }
  // Unlay the pipe into eight silk-fine carriers well ahead of the fan.
  fan = 1.0-smoothstep(0.0, min(165.0, W*0.20), max(loom.x-p.y, p.y-loom.y));
  float n = c/bore, ax = a/max(bend.w, 1.0);
  vec3 bg = mix(vec3(0.045, 0.089, 0.144), vec3(0.077, 0.145, 0.217), sat(0.82-0.4*p.x/W+0.14*cos(p.y/460.0)));
  float stock = fract(52.9829189*fract(dot(floor(p), vec2(0.06711056, 0.00583715))));
  bg+=vec3((stock-0.5)*0.009);
  bg = mix(bg, vec3(27.0, 53.0, 86.0)/255.0, smoothstep(page.y-52.0, page.y, p.y));
  vec3 col = bg;
  if (p.y>=page.y) {
    ink = vec4(bg, 1.0);
    return;
  }
  fan = max(fan, smoothstep(page.y-84.0, page.y-4.0, p.y));
  float ghost = cut((abs(c)-bore)/mix(14.0, 8.0, mob), 0.035)*exp(-abs(abs(c)-bore)/(0.63*bore));
  col+=vec3(0.065, 0.13, 0.16)*ghost*sil*(1.0-fan)*smoothstep(0.0, bore, abs(p.y-loom.x))*smoothstep(0.0, bore, abs(p.y-loom.y));
  if (abs(n)<1.06 && sil>0.5) {
    float nn = clamp(n, -0.9999, 0.9999), theta = asin(nn), z = sqrt(1.0-nn*nn);
    float bank = inlet*(0.092*sin(ax*2.0-theta*2.7-hand.x*0.8)+0.037*sin(ax*3.2+theta*4.0));
    float tool = theta+0.26*(1.0-exp(-pressure))*sin(3.0*theta)+bank+0.008*sin(ax*2.5+theta*5.0)+0.003*sin(ax*11.0+theta*9.0);
    float highlight = gauss((nn-0.30-0.065*sin(ax*0.7+hand.z*1.1)+0.18*pressure)/(0.21-0.045*min(pressure, 1.0))), rim = gauss((nn+0.74)/0.19);
    float value = 0.30+0.65*highlight+0.42*rim+0.55*gauss((nn-0.9)/0.08)+0.09*cos(theta*7.0+ax*0.36);
    vec3 pigment = mix(blue, mix(copper, cream, 0.56*highlight), (1.0-inlet*0.94)*(1.0-release*0.89));
    float grain = cut(tool*mix(16.5, 9.2, mob)*(1.0-0.18*inlet), 0.13+0.09*highlight);
    float skive = cut((a+bore*z*0.29)/(3.4+1.1*mob)+theta*1.4, 0.074);
    float cross = cut(a/7.1+theta*5.1, 0.06);
    vec3 skin = bg*0.5+pigment*(0.037+0.08*value+grain*value+(skive+0.45*cross)*(0.11+0.2*rim+0.19*highlight)*(1.0-inlet*0.86));
    skin+=pigment*(line(abs(c)-bore+1.2, 0.7)*0.72+line(abs(c)-bore+3.8, 0.48)*0.27);
    // The rule cutter lifts on this longitudinal score. Its station stays
    // fixed in CSS pixels while the neighboring flutes compress under load.
    float score = line(c-0.30*loom.z, 0.59)*(1.0-smoothstep(loom.z, loom.z*2.8, bore));
    skin = mix(skin, mix(copper, blue, release), 0.63*score);
    if (fan>0.0) {
      float k = clamp(floor(((c/bore+0.93)/1.86)*7.0+0.5), 0.0, 7.0);
      float d = c-bore*(k*1.86/7.0-0.93);
      vec3 carrier = mix(vec3(0.69, 0.76, 0.75), vec3(0.65, 0.80, 0.82), mod(k, 2.0));
      vec3 bundle = mix(bg, vec3(0.27, 0.40, 0.45), line(d, mix(1.25, 0.9, mob)));
      skin = mix(skin, mix(bundle, carrier, line(d, 0.475)), fan);
    }
    col = mix(col, skin, 1.0-smoothstep(bore-0.75, bore+0.75, abs(c)));
  }
  // The pressure flank is a turned socket, not two cut lengths of tubing.
  // Its single helical groove tightens into a dark V at the upper lip.
  vec2 j = (p-vec2(mid, level))/jr;
  float v = j.y;
  if (abs(v)<1.28 && j.x>-0.65 && j.x<1.95) {
    float swell = 1.14+0.04*open, vv = v/swell, z = sqrt(max(0.0, 1.0-vv*vv));
    float u = j.x-0.27*z, start = 0.24, stop = 1.7, t = sat((u-start)/(stop-start));
    float edge = swell-0.15*smoothstep(0.65, 1.0, t);
    if (u>start-0.14 && u<start && abs(v)<1.0) col = mix(bg, copper, 0.06);
    if (u>=start && u<=stop && abs(v)<edge) {
      float q = asin(clamp(v/edge, -0.999, 0.999)), lit = gauss((v+0.39)/0.25), belly = gauss((v-0.77)/0.14);
      float roll = sin(t*PI), screw = cut((u*jr)/(4.2+mob*0.8)+q*0.42, 0.14);
      float heel = gauss(t/0.055)+gauss((t-0.17)/0.045), thread = screw*smoothstep(0.13, 0.30, t)*(1.0-smoothstep(0.76, 1.0, t));
      vec3 metal = mix(copper, cream, 0.25+0.45*lit);
      vec3 socket = bg*0.54+metal*(0.13+0.28*lit+0.13*belly+0.44*heel+0.33*thread+0.17*roll*cut(q*8.0, 0.105));
      // Hard turned shoulder: the end land and its undercut interrupt the shaft.
      float lip = line((u-stop)*jr+1.3, 0.8), undercut = line((u-stop)*jr+3.3, 0.75);
      col = socket+metal*(0.32*cut(q*11.0+t*0.32, 0.11)+0.65*lip-0.13*undercut);
    }
  }
  // A short burin nick interrupts the rim. Its bright wall continues without
  // a break into a long taper, then is swallowed by the lip of the sleeve.
  float rootX = 0.36, rootY = -0.84, nick = j.x-rootX-(-v+rootY)*0.43;
  if (v<rootY+0.07 && v>-1.19 && abs(nick)<0.14 && open>0.001)
  col = mix(col, bg*0.36, (1.0-smoothstep(0.025, 0.14, abs(nick)))*open);
  float reach = min(jr*8.2, W*0.435)*open, t = (p.x-mid-rootX*jr)/max(0.01, reach);
  if (t>=0.0 && t<1.0 && page.w<0.88) {
    float lift = (2.12+0.16*sin(hand.y*0.002+hand.w*0.45))*open;
    float rise = 1.0-exp(-t*7.7), yy = rootY-lift*rise+0.47*open*sin(t*PI*2.0)-0.21*t;
    float slope = jr/reach*(-lift*7.7*(1.0-rise)+0.47*open*2.0*PI*cos(t*PI*2.0)-0.21);
    float d = (p.y-level-yy*jr)/sqrt(1.0+slope*slope), fade = (1.0-smoothstep(0.82, 1.0, t))*open;
    col = mix(col, copper*0.64, gauss((d-0.85)/1.75)*fade);
    col = mix(col, mix(cream, copper, t*0.80), line(d, mix(1.40, 0.33, t))*fade);
  }
  // Rounded end lands, six plane breaks and a reeded turning rather than mesh.
  float nutX = mix(-1.16, 0.13, page.w), ny = v/1.35, nz = sqrt(max(0.0, 1.0-ny*ny));
  float nx = j.x-nutX-nz*0.25, bevel = abs(nx);
  if (abs(ny)<1.0 && bevel<0.82) {
    float q = asin(clamp(ny, -0.999, 0.999)), axial = nx*jr;
    float land = smoothstep(0.49, 0.64, bevel), polish = gauss((ny+0.37)/0.24), ridge = gauss((bevel-0.69)/0.05);
    float bands = cut((axial+4.0*nz)/3.9, 0.16), facet = floor((q+0.20)*2.25);
    float face = 0.38+0.09*(2.0-abs(facet+1.0))+0.29*polish;
    float flank = cut(q*mix(14.0, 8.0, mob)+nx*0.31, 0.17+0.13*polish);
    float hatch = cut((axial+q*jr*0.55)/5.3, 0.12);
    float plane = gauss(sin((q+0.20)*2.25*PI)*jr*0.21);
    vec3 alloy = mix(copper, blue, 0.78*page.w), tint = mix(alloy, cream, 0.19+0.48*polish);
    col = bg*0.32+tint*(0.055+face*flank+0.17*hatch+0.37*ridge+land*bands*(0.29+0.33*polish)+0.42*plane*(1.0-land));
    col+=tint*0.69*line((bevel-0.80)*jr, 0.85);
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
