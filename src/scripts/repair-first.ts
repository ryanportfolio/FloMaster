// Real-time WebGL2 raymarched PBR copper elbow, brass tee, and pressure gauge centerpiece.
// Transparent alpha canvas over --paper (#f6f8fb): zero white boxes, zero SVG clip-art.
// Scroll drives:
//   0.00 - 0.28  unsealed pinhole leak with refracting water drop, wavering ~18 PSI needle
//   0.28 - 0.62  blackbody torch heat ramp + capillary liquid-silver solder wicking around seam
//   0.62 - 1.00  cooled brushed copper + temper halo + mirror solder fillet, gauge locks 60 PSI
// Toggle "Replace" glides the camera back to show a continuous full-run replacement assembly
// passing through an opened drywall notch with extra brass compression couplings and second elbow.
// Caps updates at 60 fps and stops rAF once settled/offscreen.

const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_progress;    // 0..1 scroll progress
uniform float u_replace;     // 0..1 Repair (0) -> Replace full run (1)
uniform vec2 u_mouse;        // -1..1 gentle parallax
uniform sampler2D u_dial;    // HiDPI dial face texture (0..100 PSI + live needle)

// Material IDs
const float MAT_NONE    = 0.0;
const float MAT_COPPER  = 1.0;
const float MAT_BRASS   = 2.0;
const float MAT_SOLDER  = 3.0;
const float MAT_DIAL    = 4.0;
const float MAT_GLASS   = 5.0;
const float MAT_WATER   = 6.0;
const float MAT_WALL    = 7.0;
const float MAT_BORE    = 8.0;
const float MAT_STUD    = 9.0;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
        mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
        mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

mat2 rot(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

float sdCappedCylX(vec3 p, float h, float r) {
  vec2 d = abs(vec2(length(p.yz), p.x)) - vec2(r, h);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sdCappedCylZ(vec3 p, float h, float r) {
  vec2 d = abs(vec2(length(p.xy), p.z)) - vec2(r, h);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sdCappedCylY(vec3 p, float h, float r) {
  vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdHexPrismX(vec3 p, vec2 h) {
  vec3 q = abs(p.yzx);
  const vec3 k = vec3(-0.8660254, 0.5, 0.57735);
  q.xy -= 2.0 * min(dot(k.xy, q.xy), 0.0) * k.xy;
  vec2 d = vec2(
    length(q.xy - vec2(clamp(q.x, -k.z * h.x, k.z * h.x), h.x)) * sign(q.y - h.x),
    q.z - h.y
  );
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

// World-space constants
const vec3 GAUGE_CENTER = vec3(0.56, 1.04, 0.04);
const float GAUGE_R = 0.44;
const float GAUGE_DEPTH = 0.145;
const float SEAM_X = 0.15;

// Global scene SDF returning vec2(dist, matId)
vec2 mapScene(vec3 p) {
  float ex = smoothstep(0.0, 1.0, u_replace);
  vec2 res = vec2(1e6, MAT_NONE);

  float pipeR = 0.225;
  float hubR  = 0.272;

  vec3 pElbow = p - vec3(-0.42, 0.0, 0.0);
  vec3 pTee   = p - vec3(0.56, 0.0, 0.0);

  // Left straight copper pipe with genuine deep dark hollow bore
  float leftHalf = 0.36 + ex * 0.62;
  float leftCenterZ = 0.54 + leftHalf;
  float dLeftPipe = sdCappedCylZ(pElbow - vec3(0.0, 0.0, leftCenterZ), leftHalf, pipeR);
  float leftEndZ = leftCenterZ + leftHalf;
  float dLeftBore = sdCappedCylZ(pElbow - vec3(0.0, 0.0, leftEndZ - 0.14), 0.20, pipeR * 0.77);
  float dLeftPipeFinal = max(dLeftPipe, -dLeftBore);
  if (dLeftPipeFinal < res.x) {
    bool inBore = dLeftBore < 0.008 && pElbow.z < leftEndZ - 0.006;
    res = vec2(dLeftPipeFinal, inBore ? MAT_BORE : MAT_COPPER);
  }

  // Smooth chamfered 90° copper sweat elbow centered at (-0.42, 0, 0)
  float bendR = 0.34;
  vec3 qE = pElbow - vec3(bendR, 0.0, bendR);
  float dElbowBend = 1e5;
  if (qE.x <= 0.0 && qE.z <= 0.0) {
    vec2 tq = vec2(length(qE.xz) - bendR, qE.y);
    dElbowBend = length(tq) - hubR;
  } else {
    float dA = length(pElbow - vec3(0.0, 0.0, bendR)) - hubR;
    float dB = length(pElbow - vec3(bendR, 0.0, 0.0)) - hubR;
    dElbowBend = min(dA, dB);
  }
  float dHubZ = sdCappedCylZ(pElbow - vec3(0.0, 0.0, 0.42), 0.14, hubR);
  float dHubX = sdCappedCylX(pElbow - vec3(0.42, 0.0, 0.0), 0.16, hubR);
  float dLipZ = length(vec2(length(pElbow.xy) - (hubR + 0.011), pElbow.z - 0.56)) - 0.016;
  float dLipX = length(vec2(length(pElbow.yz) - (hubR + 0.011), pElbow.x - 0.56)) - 0.016;
  float dElbow = smin(dElbowBend, min(dHubZ, dHubX), 0.024);
  dElbow = smin(dElbow, min(dLipZ, dLipX), 0.008);
  if (dElbow < res.x) res = vec2(dElbow, MAT_COPPER);

  // Machined brass tee fitting (always smoothly connected — never floating!)
  float teeR = 0.285;
  float dTeeBody = sdCappedCylX(pTee, 0.40, teeR);
  float dTeeColL = sdCappedCylX(pTee - vec3(-0.37, 0.0, 0.0), 0.044, teeR + 0.018);
  float dTeeColR = sdCappedCylX(pTee - vec3( 0.37, 0.0, 0.0), 0.044, teeR + 0.018);
  float dTeeBoss = sdCappedCylY(pTee - vec3(0.0, 0.29, 0.0), 0.16, 0.155);
  float dTee = smin(dTeeBody, dTeeBoss, 0.068);
  dTee = smin(dTee, min(dTeeColL, dTeeColR), 0.014);
  if (dTee < res.x) res = vec2(dTee, MAT_BRASS);

  // Threaded brass gauge stem + hex wrench nut
  vec3 pStem = p - vec3(0.56, 0.54, 0.0);
  float threadWave = 0.009 * sin(pStem.y * 145.0) * smoothstep(0.11, 0.075, abs(pStem.y));
  float dStem = sdCappedCylY(pStem, 0.125, 0.088 + threadWave);
  float dHexStem = sdHexPrismX(pStem.yxz - vec3(-0.08, 0.0, 0.0), vec2(0.122, 0.042));
  float dStemAll = min(dStem, dHexStem);
  if (dStemAll < res.x) res = vec2(dStemAll, MAT_BRASS);

  // Right copper pipe exiting brass tee (extends smoothly into second elbow in Replace mode!)
  float rightHalf = 0.52 + ex * 0.48;
  float rightCenterX = 0.94 + rightHalf;
  float dRightPipe = sdCappedCylX(p - vec3(rightCenterX, 0.0, 0.0), rightHalf, pipeR);
  float rEndX = rightCenterX + rightHalf;
  float dRightBore = sdCappedCylX(p - vec3(rEndX + 0.005, 0.0, 0.0), 0.06, pipeR * 0.78);
  float dRightFinal = ex > 0.45 ? dRightPipe : max(dRightPipe, -dRightBore);
  if (dRightFinal < res.x) {
    res = vec2(dRightFinal, (ex <= 0.45 && dRightBore < 0.005 && dRightPipe > -0.025) ? MAT_BORE : MAT_COPPER);
  }

  // --- Replace mode: CONTINUOUS full-run assembly + extra brass couplings + opened drywall ---
  if (ex > 0.02) {
    float wallIn = smoothstep(0.05, 0.85, ex);

    // Second elbow turning back (-Z) at the far right end so the full run reads physically connected!
    vec3 pE2 = p - vec3(rEndX - 0.04, 0.0, 0.0);
    float bendR2 = 0.30;
    vec3 qE2 = pE2 - vec3(0.0, 0.0, -bendR2);
    float dE2Bend = length(vec2(length(qE2.xz) - bendR2, qE2.y)) - hubR;
    // Keep strictly in x >= 0, z <= 0 quadrant
    dE2Bend = max(dE2Bend, max(-qE2.x - 0.08, qE2.z - 0.08));
    float dE2HubX = sdCappedCylX(pE2 - vec3(-0.08, 0.0, 0.0), 0.14, hubR);
    float dE2HubZ = sdCappedCylZ(pE2 - vec3(bendR2, 0.0, -bendR2 - 0.14), 0.14, hubR);
    float dE2Stub = sdCappedCylZ(pE2 - vec3(bendR2, 0.0, -bendR2 - 0.56), 0.42, pipeR);
    float dE2 = smin(dE2HubX, min(dE2Bend, dE2HubZ), 0.02);
    dE2 = min(dE2, dE2Stub);
    dE2 = mix(dE2 + 0.5, dE2, wallIn);
    if (dE2 < res.x && wallIn > 0.12) res = vec2(dE2, MAT_COPPER);

    // Brass compression coupling on left straight pipe
    vec3 pCplL = pElbow - vec3(0.0, 0.0, 1.06);
    float dCplL = sdCappedCylZ(pCplL, 0.16, 0.278);
    float dNutL1 = sdHexPrismX(pCplL.zyx - vec3(-0.11, 0.0, 0.0), vec2(0.298, 0.052));
    float dNutL2 = sdHexPrismX(pCplL.zyx - vec3( 0.11, 0.0, 0.0), vec2(0.298, 0.052));
    float dCplLAll = mix(min(dCplL, min(dNutL1, dNutL2)) + 0.4, min(dCplL, min(dNutL1, dNutL2)), wallIn);
    if (dCplLAll < res.x && wallIn > 0.12) res = vec2(dCplLAll, MAT_BRASS);

    // Brass compression coupling on right straight pipe
    vec3 pCplR = p - vec3(1.58, 0.0, 0.0);
    float dCplR = sdCappedCylX(pCplR, 0.16, 0.278);
    float dNutR1 = sdHexPrismX(pCplR - vec3(-0.11, 0.0, 0.0), vec2(0.298, 0.052));
    float dNutR2 = sdHexPrismX(pCplR - vec3( 0.11, 0.0, 0.0), vec2(0.298, 0.052));
    float dCplRAll = mix(min(dCplR, min(dNutR1, dNutR2)) + 0.4, min(dCplR, min(dNutR1, dNutR2)), wallIn);
    if (dCplRAll < res.x && wallIn > 0.12) res = vec2(dCplRAll, MAT_BRASS);

    // Architectural drywall cutaway wall framing the left pipe cleanly (width 0.72 keeps brass tee unobstructed!)
    vec3 pWall = p - vec3(-0.42, 0.14, 1.66);
    float dWallSlab = sdBox(pWall, vec3(0.72, 0.54, 0.052));
    float dNotch = sdBox(pWall - vec3(0.0, 0.18, 0.0), vec3(0.28, 0.50, 0.14));
    float dWall = max(dWallSlab, -dNotch);
    dWall -= 0.012;
    dWall = mix(dWall + 0.55, dWall, wallIn);
    if (dWall < res.x && wallIn > 0.18) res = vec2(dWall, MAT_WALL);

    // Timber framing studs on BOTH sides of the drywall opening
    vec3 pStudL = p - vec3(-0.76, 0.14, 1.54);
    vec3 pStudR = p - vec3(-0.08, 0.14, 1.54);
    float dStudL = sdBox(pStudL, vec3(0.055, 0.54, 0.055));
    float dStudR = sdBox(pStudR, vec3(0.055, 0.54, 0.055));
    float dStud = mix(min(dStudL, dStudR) + 0.55, min(dStudL, dStudR), wallIn);
    if (dStud < res.x && wallIn > 0.25) res = vec2(dStud, MAT_STUD);
  }

  // --- Capillary solder fillets ---
  float wick = smoothstep(0.18, 0.62, u_progress);
  // Subtle copper/tin chamfer ring (muted warm-silver — never a bright white O-ring!)
  float dLeftSolder = length(vec2(length(pElbow.xy) - (pipeR + 0.013), pElbow.z - 0.562)) - 0.015;
  if (dLeftSolder < res.x) res = vec2(dLeftSolder, MAT_SOLDER);
  float dRightSolder = length(vec2(length(pTee.yz) - (pipeR + 0.013), pTee.x - 0.415)) - 0.015;
  if (dRightSolder < res.x) res = vec2(dRightSolder, MAT_SOLDER);

  // Active HERO molten silver-tin solder fillet growing circumferentially between elbow and brass tee
  vec3 pSeam = p - vec3(SEAM_X, 0.0, 0.0);
  float sAng = abs(atan(pSeam.z, pSeam.y));
  float fillMask = smoothstep(wick * 3.25 + 0.06, wick * 3.25 - 0.22, sAng);
  float filletR = mix(0.0, 0.036, fillMask);
  if (filletR > 0.002) {
    float dHeroSolder = length(vec2(length(pSeam.yz) - (pipeR + 0.028), pSeam.x)) - filletR;
    if (dHeroSolder < res.x) res = vec2(dHeroSolder, MAT_SOLDER);
  }

  // --- Real refracting pinhole water bead & falling drip when unsealed ---
  float leakAmt = 1.0 - smoothstep(0.24, 0.44, u_progress);
  if (leakAmt > 0.02 && ex < 0.25) {
    float cycle = fract(u_time * 0.62);
    float beadR = (0.044 + 0.020 * sin(cycle * 3.14159)) * leakAmt;
    vec3 beadPos = vec3(SEAM_X + 0.01, -pipeR - 0.028 - beadR * 0.35, 0.06);
    float dBead = length(p - beadPos) - beadR;
    float dropT = clamp((cycle - 0.50) / 0.48, 0.0, 1.0);
    if (dropT > 0.01 && dropT < 0.99) {
      float dy = dropT * dropT * 0.48;
      vec3 dp = p - (beadPos - vec3(0.0, dy + 0.02, 0.0));
      dp.y *= 0.72;
      float dDrop = length(dp) - 0.034 * leakAmt * (1.0 - dropT * 0.3);
      dBead = smin(dBead, dDrop, 0.028 * (1.0 - dropT));
    }
    if (dBead < res.x) res = vec2(dBead, MAT_WATER);
  }

  // --- Upright Cylindrical Brass Pressure Gauge (smooth chamfered bezel, ZERO 1px black seam!) ---
  vec3 pG = p - GAUGE_CENTER;
  pG.yz = rot(0.08) * pG.yz;
  float rXY = length(pG.xy);
  // Outer brass housing + smooth rounded torus bezel lip
  float dGaugeShell = sdCappedCylZ(pG, GAUGE_DEPTH, GAUGE_R);
  float dBezel = length(vec2(rXY - (GAUGE_R - 0.018), pG.z - (GAUGE_DEPTH - 0.008))) - 0.040;
  float dGaugeOuter = smin(dGaugeShell, dBezel, 0.014);
  // Carve a soft beveled inner recess for the dial
  float dGaugeRecess = sdCappedCylZ(pG - vec3(0.0, 0.0, GAUGE_DEPTH + 0.004), 0.036, GAUGE_R - 0.054);
  float dGaugeBody = max(dGaugeOuter, -dGaugeRecess);
  if (dGaugeBody < res.x) res = vec2(dGaugeBody, MAT_BRASS);

  // Recessed cream enamel dial face seated flush INSIDE the inner brass rim (extends past rim edge to eliminate seam gaps!)
  float dDial = sdCappedCylZ(pG - vec3(0.0, 0.0, GAUGE_DEPTH - 0.030), 0.008, GAUGE_R - 0.042);
  if (dDial < res.x) res = vec2(dDial, MAT_DIAL);

  // Crystal lens plane slightly in front of dial face (subtle glass gleam without masking dial rim!)
  float dGlassDisc = sdCappedCylZ(pG - vec3(0.0, 0.0, GAUGE_DEPTH - 0.012), 0.004, GAUGE_R - 0.052);
  if (dGlassDisc < res.x) res = vec2(dGlassDisc, MAT_GLASS);

  return res;
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(0.0014, -0.0014);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}

float calcAO(vec3 p, vec3 n) {
  float occ = 0.0, sca = 1.0;
  for (int i = 0; i < 5; i++) {
    float h = 0.018 + 0.058 * float(i);
    float d = mapScene(p + h * n).x;
    occ += (h - d) * sca;
    sca *= 0.72;
  }
  return clamp(1.0 - 1.85 * occ, 0.14, 1.0);
}

float calcShadow(vec3 ro, vec3 rd, float mint, float maxt, float k) {
  float res = 1.0, t = mint;
  for (int i = 0; i < 28; i++) {
    float h = mapScene(ro + rd * t).x;
    if (h < 0.001) return 0.0;
    res = min(res, k * h / t);
    t += clamp(h, 0.018, 0.16);
    if (t > maxt) break;
  }
  return clamp(res, 0.0, 1.0);
}

// High-contrast studio softbox HDR environment built for rich linear-space copper & brass
vec3 sampleStudioEnv(vec3 r) {
  // Darker rich mid-tones so reflections read as REAL metal, never washed-out plastic!
  vec3 col = mix(vec3(0.09, 0.12, 0.17), vec3(0.42, 0.50, 0.62), smoothstep(-0.25, 0.78, r.y));
  // Overhead crisp softbox strip (classic bright linear reflection band along copper tube!)
  float topBox = smoothstep(0.42, 0.88, r.y) * smoothstep(0.70, 0.08, abs(r.z - 0.18));
  col += vec3(2.35, 2.28, 2.15) * topBox;
  // Front-left warm key softbox
  float keyBox = pow(max(0.0, dot(r, normalize(vec3(-0.62, 0.56, 0.54)))), 18.0);
  col += vec3(2.15, 1.98, 1.78) * keyBox;
  // Right-rear cool daylight rim kicker
  float rim = pow(max(0.0, dot(r, normalize(vec3(0.84, 0.36, -0.42)))), 14.0);
  col += vec3(0.95, 1.25, 1.75) * rim;
  // Deep dark studio bounce flag along the horizon (huge metallic depth!)
  float horizonBand = exp(-pow((r.y + 0.06) * 4.2, 2.0));
  col *= mix(1.0, 0.18, horizonBand);
  // Subtle warm tabletop bounce underneath pipes
  float bounce = smoothstep(-0.15, -0.78, r.y);
  col += vec3(0.28, 0.14, 0.08) * bounce;
  return col;
}

// Physical blackbody torch incandescence (deep cherry -> intense molten amber-orange)
vec3 heatColor(float t) {
  vec3 c0 = vec3(0.45, 0.03, 0.002);
  vec3 c1 = vec3(1.25, 0.20, 0.010);
  vec3 c2 = vec3(1.75, 0.48, 0.045);
  return t < 0.5 ? mix(c0, c1, t * 2.0) : mix(c1, c2, (t - 0.5) * 2.0);
}

vec3 fresnelSchlick(float cosT, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosT, 0.0, 1.0), 5.0);
}

void main() {
  // Generous studio framing — zero clipping in BOTH Repair & Replace full-run cutaway!
  float scale = min(u_res.x * 0.72, u_res.y * 1.05);
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / scale;

  float ex = smoothstep(0.0, 1.0, u_replace);
  float yaw   = mix(-0.32, -0.44, ex) + u_mouse.x * 0.10;
  float pitch = mix( 0.36,  0.46, ex) + u_mouse.y * 0.06;
  float dist  = mix( 6.20,  8.35, ex);

  vec3 target = mix(vec3(0.24, 0.42, 0.16), vec3(0.56, 0.24, 0.38), ex);
  vec3 ro = target + vec3(
    sin(yaw) * cos(pitch) * dist,
    sin(pitch) * dist,
    cos(yaw) * cos(pitch) * dist
  );
  vec3 fwd = normalize(target - ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd * 2.25 + uv.x * right + uv.y * up);

  float floorY = -0.305;
  float floorT = (floorY - ro.y) / rd.y;

  float t = 0.0;
  float mat = MAT_NONE;
  vec3 p = ro;
  bool hit = false;
  for (int i = 0; i < 96; i++) {
    p = ro + rd * t;
    vec2 h = mapScene(p);
    if (h.x < 0.0014) { hit = true; mat = h.y; break; }
    t += h.x;
    if (t > 14.0) break;
  }

  // Transparent background with grounded soft contact shadow on --paper
  if (!hit) {
    if (floorT > 0.0 && rd.y < -0.01) {
      vec3 fp = ro + rd * floorT;
      float occ = clamp(1.0 - smoothstep(0.0, 0.56, mapScene(fp + vec3(0.0, 0.06, 0.0)).x), 0.0, 1.0);
      vec3 keyDir = normalize(vec3(-0.48, 0.84, 0.42));
      float sh = 1.0 - calcShadow(fp + vec3(0.0, 0.02, 0.0), keyDir, 0.04, 3.6, 3.6);
      float fade = smoothstep(3.8, 0.6, length(fp.xz - target.xz));
      float alpha = clamp((occ * 0.28 + sh * 0.14) * fade, 0.0, 0.36);
      vec3 shCol = vec3(0.06, 0.12, 0.22);
      fragColor = vec4(shCol * alpha, alpha);
      return;
    }
    fragColor = vec4(0.0);
    return;
  }

  vec3 n = calcNormal(p);
  vec3 v = -rd;
  vec3 r = reflect(-v, n);
  float ndv = max(dot(n, v), 0.0);
  float ao = calcAO(p, n);

  vec3 col = vec3(0.0);
  float outAlpha = 1.0;

  if (mat == MAT_COPPER || mat == MAT_BRASS || mat == MAT_SOLDER) {
    float grainX = fbm(vec3(p.x * 3.0, p.y * 46.0, p.z * 46.0));
    float grainZ = fbm(vec3(p.x * 46.0, p.y * 46.0, p.z * 3.0));
    float micro = mix(grainX, grainZ, 0.45);
    float fine = fbm(p * 20.0);

    vec3 baseF0;
    float rough;
    if (mat == MAT_COPPER) {
      // Rich authentic brushed copper (linear-space reflectance — NOT pale peach!)
      baseF0 = mix(vec3(0.76, 0.28, 0.15), vec3(0.95, 0.46, 0.29), micro * 0.72 + fine * 0.28);
      rough = 0.20 + (1.0 - micro) * 0.18;
      // Subtle real blue-violet & bronze heat-temper oxidation halo after cooling (Repair mode only)
      float distSeam = abs(p.x - SEAM_X);
      float temperMask = exp(-pow((distSeam - 0.075) * 14.0, 2.0)) * smoothstep(0.32, 0.68, u_progress) * (1.0 - smoothstep(0.08, 0.55, u_replace));
      vec3 temperTint = mix(vec3(0.24, 0.16, 0.44), vec3(0.58, 0.34, 0.11), smoothstep(0.03, 0.14, distSeam));
      baseF0 = mix(baseF0, temperTint, temperMask * 0.62);
    } else if (mat == MAT_BRASS) {
      // Rich machined C360 plumbing brass (linear-space reflectance)
      baseF0 = mix(vec3(0.66, 0.46, 0.14), vec3(0.90, 0.68, 0.24), micro * 0.55 + fine * 0.45);
      rough = 0.22 + (1.0 - fine) * 0.18;
    } else {
      // Satin brushed tin-silver solder fillet (darker/more metallic than pure white!)
      baseF0 = mix(vec3(0.46, 0.48, 0.52), vec3(0.76, 0.79, 0.84), fine);
      rough = 0.14 + (1.0 - fine) * 0.09;
    }

    vec3 nB = normalize(n + (micro - 0.5) * 0.055 * vec3(0.2, 1.0, 1.0));
    vec3 rB = reflect(-v, nB);
    vec3 env = mix(sampleStudioEnv(rB), sampleStudioEnv(normalize(rB + n * 0.30)), rough);
    vec3 F = fresnelSchlick(ndv, baseF0);

    vec3 keyDir = normalize(vec3(-0.52, 0.72, 0.48));
    vec3 rimDir = normalize(vec3(0.80, 0.38, -0.46));
    float specKey = pow(max(0.0, dot(reflect(-keyDir, nB), v)), mix(88.0, 16.0, rough));
    float specRim = pow(max(0.0, dot(reflect(-rimDir, nB), v)), 28.0);
    float diffKey = max(0.0, dot(nB, keyDir));
    float sh = calcShadow(p + n * 0.012, keyDir, 0.02, 2.5, 6.0);

    col = env * F * (0.72 + 0.52 * ao);
    col += baseF0 * diffKey * 0.16 * (0.5 + 0.5 * sh) * ao;
    col += baseF0 * specKey * 0.95 * (0.35 + 0.65 * sh);
    col += vec3(0.60, 0.80, 1.0) * specRim * 0.36 * ao;

    // Live fiery blackbody torch heat bloom strictly on the pipe collar (never spills onto gauge housing!)
    float onPipe = smoothstep(0.42, 0.27, p.y);
    float heatIn = smoothstep(0.14, 0.34, u_progress);
    float heatOut = 1.0 - smoothstep(0.48, 0.76, u_progress);
    float distSeam = abs(p.x - SEAM_X);
    float heatBand = exp(-pow(distSeam * 11.0, 2.0)) * heatIn * heatOut * onPipe;
    if (heatBand > 0.005) {
      float pulse = 0.88 + 0.12 * sin(u_time * 9.5 + p.y * 8.0);
      col += heatColor(clamp(heatBand * 1.15, 0.0, 1.0)) * heatBand * 1.85 * pulse;
    }

    // Subtle dark wet sheen right beneath seam before solder seals
    float wetAmt = (1.0 - smoothstep(0.24, 0.44, u_progress)) * exp(-pow(distSeam * 9.0, 2.0)) * smoothstep(0.0, -0.18, n.y);
    if (wetAmt > 0.02) {
      col *= mix(1.0, 0.52, wetAmt);
      col += vec3(0.45, 0.75, 0.98) * pow(1.0 - ndv, 3.0) * wetAmt * 0.48;
    }
  } else if (mat == MAT_DIAL) {
    vec3 pG = p - GAUGE_CENTER;
    pG.yz = rot(0.08) * pG.yz;
    vec2 dUv = pG.xy / (GAUGE_R - 0.048) * 0.5 + 0.5;
    vec3 dialLin = pow(texture(u_dial, clamp(dUv, 0.0, 1.0)).rgb, vec3(2.2));
    vec3 keyDir = normalize(vec3(-0.4, 0.72, 0.65));
    float lit = 0.86 + 0.20 * max(0.0, dot(n, keyDir));
    // Soft velvety anti-aliased inner-bezel brass transition (kills any hard 1px black staircase!)
    float dEdge = length(dUv - 0.5);
    float rimShade = smoothstep(0.52, 0.36, dEdge);
    vec3 brassRimCol = vec3(0.36, 0.27, 0.10);
    float rimBlend = smoothstep(0.455, 0.515, dEdge);
    col = mix(dialLin * lit * mix(0.76, 1.0, rimShade), brassRimCol, rimBlend * 0.65);
  } else if (mat == MAT_GLASS) {
    vec3 pG = p - GAUGE_CENTER;
    pG.yz = rot(0.08) * pG.yz;
    vec2 dUv = pG.xy / (GAUGE_R - 0.048) * 0.5 + 0.5;
    vec3 dialLin = pow(texture(u_dial, clamp(dUv, 0.0, 1.0)).rgb, vec3(2.2));
    vec3 keyDir = normalize(vec3(-0.4, 0.72, 0.65));
    float lit = 0.86 + 0.20 * max(0.0, dot(n, keyDir));
    float dEdge = length(dUv - 0.5);
    float rimShade = smoothstep(0.52, 0.36, dEdge);
    vec3 brassRimCol = vec3(0.36, 0.27, 0.10);
    float rimBlend = smoothstep(0.455, 0.515, dEdge);
    vec3 env = sampleStudioEnv(r);
    float diag = smoothstep(0.16, 0.0, abs((dUv.x + dUv.y) - 1.24)) * 0.12;
    float fres = pow(1.0 - ndv, 3.4) * 0.18;
    vec3 face = mix(dialLin * lit * mix(0.76, 1.0, rimShade), brassRimCol, rimBlend * 0.65);
    col = face + env * (diag + fres) * (1.0 - rimBlend);
  } else if (mat == MAT_WATER) {
    float fres = pow(1.0 - ndv, 3.0);
    vec3 env = sampleStudioEnv(r);
    vec3 innerTint = mix(vec3(0.18, 0.42, 0.62), vec3(0.75, 0.88, 0.96), 0.35);
    col = mix(innerTint * (0.4 + 0.6 * n.y), env, 0.32 + fres * 0.68);
    vec3 keyDir = normalize(vec3(-0.45, 0.8, 0.5));
    col += vec3(2.0) * pow(max(0.0, dot(r, keyDir)), 64.0);
    outAlpha = clamp(0.76 + fres * 0.24, 0.0, 0.98);
  } else if (mat == MAT_WALL) {
    float paperGrain = fbm(p * 18.0);
    // Cool slate-tinted gypsum board so it reads clearly as opened drywall against pale paper!
    vec3 faceCol = mix(vec3(0.42, 0.49, 0.57), vec3(0.64, 0.70, 0.77), n.y * 0.5 + 0.5);
    vec3 cutCore = vec3(0.28, 0.33, 0.40);
    float isSide = smoothstep(0.4, 0.8, max(abs(n.x), abs(n.y)));
    col = mix(faceCol, cutCore, isSide * 0.65) * (0.94 + paperGrain * 0.06) * mix(0.70, 1.0, ao);
    outAlpha = 0.96 * smoothstep(0.15, 0.85, ex);
  } else if (mat == MAT_STUD) {
    float wood = fbm(vec3(p.x * 24.0, p.y * 3.0, p.z * 24.0));
    col = mix(vec3(0.32, 0.22, 0.13), vec3(0.52, 0.38, 0.23), wood) * mix(0.65, 1.0, ao);
    outAlpha = 0.98 * smoothstep(0.20, 0.85, ex);
  } else if (mat == MAT_BORE) {
    // Rich dark interior pipe wall fading cleanly toward deep shadow inside the tube
    col = mix(vec3(0.02, 0.008, 0.006), vec3(0.16, 0.06, 0.03), max(0.0, n.y * 0.5 + 0.5) * 0.35) * ao;
  }

  // ACES filmic tone mapping (preserves crisp copper highlights + deep dark contrast!)
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  fragColor = vec4(col * outAlpha, outAlpha);
}`;

function drawDialTexture(ctx: CanvasRenderingContext2D, size: number, psi: number, sealed: boolean) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx * 0.92, cy * 0.82, size * 0.05, cx, cy, r);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.78, "#f3f5f8");
  grad.addColorStop(1, "#dce2ea");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  const psiToAngle = (v: number) => ((-132 + (v / 100) * 264) - 90) * (Math.PI / 180);
  // Subtle green residential-pressure arc around 55..65 PSI
  ctx.strokeStyle = sealed ? "rgba(22, 101, 52, 0.55)" : "rgba(91, 127, 174, 0.28)";
  ctx.lineWidth = size * 0.024;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.83, psiToAngle(50), psiToAngle(70));
  ctx.stroke();

  // Crisp major & minor ticks
  for (let v = 0; v <= 100; v += 2) {
    const isMajor = v % 20 === 0;
    const isMid = v % 10 === 0;
    const a = psiToAngle(v);
    const outer = r * 0.91;
    const inner = r * (isMajor ? 0.72 : isMid ? 0.78 : 0.84);
    ctx.strokeStyle = "#0e1c30";
    ctx.lineWidth = size * (isMajor ? 0.015 : isMid ? 0.009 : 0.0045);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }

  // Crisp numerals pulled slightly inward so the needle tip reads clearly beside 60
  ctx.fillStyle = "#0e1c30";
  ctx.font = `700 ${Math.round(size * 0.112)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let v = 0; v <= 100; v += 20) {
    const a = psiToAngle(v);
    const nr = r * 0.49;
    ctx.fillText(String(v), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
  }

  ctx.fillStyle = "#33435a";
  ctx.font = `700 ${Math.round(size * 0.082)}px system-ui, -apple-system, sans-serif`;
  ctx.fillText("PSI", cx, cy + r * 0.44);

  // Clean status label directly inside the white dial face — zero collision with numerals or bezel!
  if (sealed) {
    ctx.fillStyle = "#166534";
    ctx.font = `800 ${Math.round(size * 0.080)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText("DRY", cx, cy + r * 0.66);
  }

  // Subtle shadow beneath blued-steel needle
  const na = psiToAngle(Math.max(0, Math.min(100, psi)));
  ctx.save();
  ctx.translate(cx + size * 0.012, cy + size * 0.016);
  ctx.rotate(na + Math.PI / 2);
  ctx.fillStyle = "rgba(12, 27, 48, 0.25)";
  ctx.beginPath();
  ctx.moveTo(-size * 0.020, size * 0.11);
  ctx.lineTo(-size * 0.006, -r * 0.78);
  ctx.lineTo(size * 0.006, -r * 0.78);
  ctx.lineTo(size * 0.020, size * 0.11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Sharp blued-steel needle
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(na + Math.PI / 2);
  ctx.fillStyle = "#0b1729";
  ctx.beginPath();
  ctx.moveTo(-size * 0.020, size * 0.11);
  ctx.lineTo(-size * 0.006, -r * 0.78);
  ctx.lineTo(size * 0.006, -r * 0.78);
  ctx.lineTo(size * 0.020, size * 0.11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Navy + brass center pivot cap
  ctx.fillStyle = "#12253f";
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.060, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c9ab63";
  ctx.lineWidth = size * 0.016;
  ctx.stroke();
  ctx.fillStyle = "#a9c1de";
  ctx.beginPath();
  ctx.arc(cx - size * 0.016, cy - size * 0.016, size * 0.014, 0, Math.PI * 2);
  ctx.fill();
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function compileShader(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || "shader compile error");
  }
  return s;
}

function initRepairFirst(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>("[data-rf-canvas]");
  const fallback = root.querySelector<HTMLElement>("[data-rf-fallback]");
  const toggleGroup = root.querySelector<HTMLElement>("[data-rf-toggle]");
  const stateLabel = root.querySelector<HTMLElement>("[data-rf-state]");
  const psiLabel = root.querySelector<HTMLElement>("[data-rf-psi]");
  const caption = root.querySelector<HTMLElement>("[data-rf-caption]");
  const live = root.querySelector<HTMLElement>("[data-rf-live]");
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-rf-btn]")];
  const proofBand = root.closest<HTMLElement>("[data-proof-band]") ?? document.querySelector<HTMLElement>("[data-proof-band]");
  const arrowDot = proofBand?.querySelector<SVGCircleElement>("[data-rf-dot]");
  const arrowPath = proofBand?.querySelector<SVGPathElement>("[data-rf-arrow]");
  const arrowHead = proofBand?.querySelector<SVGPathElement>("[data-rf-arrowhead]");

  if (!canvas) return;

  const arrowLen = arrowPath ? arrowPath.getTotalLength() : 0;
  if (arrowPath) arrowPath.style.strokeDasharray = `${arrowLen}`;

  const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = reducedMq.matches;
  const MIN_FRAME_MS = 1000 / 60 - 0.5;
  const isCoarse = window.matchMedia("(pointer: coarse)").matches;

  function showFallback() {
    canvas!.hidden = true;
    if (fallback) fallback.hidden = false;
    if (toggleGroup) toggleGroup.hidden = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  let mode: "repair" | "replace" = "repair";
  let targetReplace = 0;
  let currentReplace = 0;
  let targetP = reduced ? 1 : 0;
  let currentP = reduced ? 1 : 0;
  let targetMouse = { x: 0, y: 0 };
  let currentMouse = { x: 0, y: 0 };
  let inView = false;
  let rafId = 0;
  let lastDraw = 0;
  let lastPsiRendered = -999;
  let lastSealedRendered: boolean | null = null;
  let simTime = 0;

  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: "default",
  });

  if (!gl) {
    showFallback();
    return;
  }

  let prog: WebGLProgram;
  try {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
    prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(prog) || "link failed";
      gl.deleteProgram(prog);
      throw new Error(msg);
    }
  } catch (err) {
    console.warn("[repair-first] WebGL2 fallback:", err);
    showFallback();
    return;
  }

  let contextLost = false;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    contextLost = true;
    showFallback();
  });

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "u_res");
  const uTime = gl.getUniformLocation(prog, "u_time");
  const uProgress = gl.getUniformLocation(prog, "u_progress");
  const uReplace = gl.getUniformLocation(prog, "u_replace");
  const uMouse = gl.getUniformLocation(prog, "u_mouse");
  const uDial = gl.getUniformLocation(prog, "u_dial");

  const dialCanvas = document.createElement("canvas");
  dialCanvas.width = 512;
  dialCanvas.height = 512;
  const dialCtx = dialCanvas.getContext("2d")!;
  const dialTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, dialTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  function resize() {
    const rect = canvas!.getBoundingClientRect();
    const maxDpr = isCoarse ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas!.width !== w || canvas!.height !== h) {
      canvas!.width = w;
      canvas!.height = h;
      gl!.viewport(0, 0, w, h);
    }
  }

  function computeScrollProgress(): number {
    if (reduced) return 1;
    const rect = root.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    const start = vh * 0.90;
    const end = vh * 0.25;
    return clamp01((start - rect.top) / (start - end));
  }

  function updateUI(p: number, psi: number, sealed: boolean) {
    root.dataset.sealed = sealed ? "true" : "false";
    if (proofBand) proofBand.dataset.sealed = sealed && mode === "repair" ? "true" : "false";

    if (psiLabel) {
      if (mode === "replace") psiLabel.textContent = "Full run";
      else psiLabel.textContent = `${Math.round(psi)} PSI`;
    }
    if (stateLabel) {
      if (mode === "replace") stateLabel.textContent = "Replace · Extra couplings & wall access";
      else if (sealed) stateLabel.textContent = "Repair · Dry under pressure";
      else if (p >= 0.22) stateLabel.textContent = "Repair · Sweating seam";
      else stateLabel.textContent = "Repair · Pinhole leak";
    }

    const arrowP = mode === "repair" ? smooth(0.66, 0.92, p) : 0;
    if (arrowDot) arrowDot.style.opacity = `${arrowP > 0.02 ? 1 : 0}`;
    if (arrowPath) {
      arrowPath.style.strokeDashoffset = `${(arrowLen * (1 - arrowP)).toFixed(1)}`;
      arrowPath.style.opacity = `${arrowP > 0.01 ? 1 : 0}`;
    }
    if (arrowHead) {
      arrowHead.style.opacity = `${smooth(0.84, 0.98, p) * (mode === "repair" ? 1 : 0)}`;
    }
  }

  let checkedGlError = false;
  function draw(p: number, rep: number, time: number) {
    if (contextLost) return;
    resize();
    const sealed = p >= 0.72;
    // Monotonic pressure rise from ~18 PSI (unsealed) -> ~36 PSI (sealing) -> locked 60 PSI (dry)
    const wobble = !reduced && p < 0.72 ? Math.abs(Math.sin(time * 4.5)) * 1.4 * (1 - smooth(0.48, 0.72, p)) : 0;
    const psi = 18 + smooth(0.22, 0.76, p) * 42 + wobble;

    if (Math.abs(psi - lastPsiRendered) > 0.15 || sealed !== lastSealedRendered) {
      drawDialTexture(dialCtx, dialCanvas.width, psi, sealed);
      gl!.bindTexture(gl!.TEXTURE_2D, dialTex);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, dialCanvas);
      gl!.generateMipmap(gl!.TEXTURE_2D);
      lastPsiRendered = psi;
      lastSealedRendered = sealed;
    }

    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.useProgram(prog);
    gl!.uniform2f(uRes, canvas!.width, canvas!.height);
    gl!.uniform1f(uTime, time);
    gl!.uniform1f(uProgress, p);
    gl!.uniform1f(uReplace, rep);
    gl!.uniform2f(uMouse, currentMouse.x, currentMouse.y);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, dialTex);
    gl!.uniform1i(uDial, 0);
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);

    if (!checkedGlError) {
      checkedGlError = true;
      if (gl!.getError() !== gl!.NO_ERROR) {
        showFallback();
        return;
      }
    }

    updateUI(p, psi, sealed);
  }

  function tick(now: number) {
    rafId = 0;
    if (contextLost || document.hidden) return;
    if (now - lastDraw < MIN_FRAME_MS) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(0.05, lastDraw ? (now - lastDraw) / 1000 : 1 / 60);
    lastDraw = now;
    simTime += dt;

    targetP = computeScrollProgress();
    const kP = 1 - Math.exp(-10.5 * dt);
    const kR = 1 - Math.exp(-8.5 * dt);
    const kM = 1 - Math.exp(-7.5 * dt);

    const dp = targetP - currentP;
    currentP = Math.abs(dp) < 0.002 ? targetP : currentP + dp * kP;

    const dr = targetReplace - currentReplace;
    currentReplace = Math.abs(dr) < 0.002 ? targetReplace : currentReplace + dr * kR;

    const dx = targetMouse.x - currentMouse.x;
    const dy = targetMouse.y - currentMouse.y;
    currentMouse.x = Math.abs(dx) < 0.002 ? targetMouse.x : currentMouse.x + dx * kM;
    currentMouse.y = Math.abs(dy) < 0.002 ? targetMouse.y : currentMouse.y + dy * kM;

    draw(currentP, currentReplace, simTime);

    const moving =
      Math.abs(dp) >= 0.002 ||
      Math.abs(dr) >= 0.002 ||
      Math.abs(dx) >= 0.002 ||
      Math.abs(dy) >= 0.002;
    const activeLeak = !reduced && currentP < 0.44 && currentReplace < 0.3;
    const activeHeat = !reduced && currentP > 0.16 && currentP < 0.78;
    if (inView && (moving || activeLeak || activeHeat)) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function schedule() {
    if (!rafId && !contextLost && !document.hidden) rafId = requestAnimationFrame(tick);
  }

  function setMode(next: "repair" | "replace", announce = false) {
    mode = next;
    root.dataset.mode = next;
    targetReplace = next === "replace" ? 1 : 0;
    if (proofBand) proofBand.dataset.mode = next;
    for (const btn of buttons) {
      btn.setAttribute("aria-pressed", btn.dataset.rfBtn === next ? "true" : "false");
    }
    canvas!.setAttribute(
      "aria-label",
      next === "repair"
        ? "Interactive 3D copper elbow, brass tee, and pressure gauge showing a single repaired joint holding 60 PSI dry"
        : "Interactive 3D full copper pipe run replacement with extra brass compression couplings and opened drywall framing"
    );
    if (caption) {
      caption.textContent =
        next === "repair"
          ? "Same visit. You see the written price for both."
          : "Full replacement needs extra couplings, pipe, and opening the wall.";
    }
    if (announce && live) {
      live.textContent =
        next === "repair"
          ? "Showing single joint repair holding 60 PSI dry."
          : "Showing full pipe run replacement with drywall access.";
    }
    if (reduced) {
      currentReplace = targetReplace;
      draw(1, currentReplace, 0);
    } else {
      schedule();
    }
  }

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const m = btn.dataset.rfBtn === "replace" ? "replace" : "repair";
      if (m !== mode) setMode(m, true);
    });
  }

  root.addEventListener("pointermove", (e) => {
    if (reduced || !inView) return;
    const r = canvas!.getBoundingClientRect();
    targetMouse.x = clamp01((e.clientX - r.left) / r.width) * 2 - 1;
    targetMouse.y = (clamp01((e.clientY - r.top) / r.height) * 2 - 1) * -1;
    schedule();
  });
  root.addEventListener("pointerleave", () => {
    if (reduced) return;
    targetMouse.x = 0;
    targetMouse.y = 0;
    schedule();
  });

  currentP = computeScrollProgress();
  targetP = currentP;
  draw(currentP, currentReplace, simTime);

  const io = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      if (inView && !reduced) schedule();
    },
    { rootMargin: "120px 0px" }
  );
  io.observe(root);

  window.addEventListener("scroll", () => { if (inView && !reduced) schedule(); }, { passive: true });
  window.addEventListener("resize", () => { resize(); if (inView) draw(currentP, currentReplace, simTime); }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    else if (!document.hidden && inView && !reduced) schedule();
  });
  reducedMq.addEventListener("change", (e) => {
    reduced = e.matches;
    if (reduced) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      currentP = 1; targetP = 1; currentMouse = { x: 0, y: 0 }; targetMouse = { x: 0, y: 0 };
      draw(1, mode === "replace" ? 1 : 0, 0);
    } else {
      schedule();
    }
  });
}

document.querySelectorAll<HTMLElement>("[data-repair-first]").forEach(initRepairFirst);
