// The chart's water. Dark channels that can be followed from the Bay into the rivers, slow uneven
// light, one bright waterline, and at most two quiet lines behind it, the way engravers lined a shore.
// Where the falling tide has left the beach it shows stippled sand. Everything is worked out from the
// distances in field.ts; the current's strokes (strokes.ts) are drawn over it in the same picture.
// The land on top is the page's own SVG, so the coastline is the Census one at every size.
import type { Field } from "./field";
import { strokes, corners, MOST, POINTS, type View } from "./strokes";

export interface Look {
  /** The waterline's place between high and low water (0 to 1), and its highest place in the last hours. */
  line: number; wet: number;
  /** How the tide runs, -1 (falling hard) to 1 (rising hard), and how far it has carried the strokes, in points of their paths. */
  flow: number; drift: number;
  /** How far the two quiet lines have come in, and a slow clock in seconds. */
  ride: number; clock: number;
  /** The middle lines of the names on the water, to leave clear: x, y, x, y, half height, in CSS px. */
  names: number[][];
}
export interface Water { draw(view: View, look: Look): void; live(): boolean }

const NAMES = 6;

// Shared by both drawings: the shape of the shore at a point of the chart.
const SHORE = `#version 300 es
precision highp float;precision highp sampler2D;
uniform vec4 V;uniform vec4 R;uniform vec4 T;
uniform sampler2D F,S,K,N;
// Cubic B-spline from four bilinear reads: round, crisp shapes however far the chart is zoomed.
vec4 cubic(sampler2D t,vec2 p,vec2 n){
  p-=.5;vec2 f=fract(p);p-=f;vec2 f2=f*f,f3=f2*f,g=1.-f;
  vec2 a=g*g*g/6.,b=(4.-6.*f2+3.*f3)/6.,d=f3/6.,c=1.-a-b-d;
  vec2 u=a+b,v=c+d;vec4 q=vec4(p-.5+b/u,p+1.5+d/v)/n.xyxy;
  return mix(mix(textureLod(t,q.zw,0.),textureLod(t,q.xw,0.),u.x),mix(textureLod(t,q.zy,0.),textureLod(t,q.xy,0.),u.x),u.y);
}
vec4 cloud(vec2 p){vec2 i=floor(p),f=p-i;return textureLod(N,(i+f*f*(3.-2.*f)+.5)/256.,0.);}
vec4 g,n0;float d,room,flat_,home,tide,reach;
void shore(vec2 p){
  g=cubic(S,p*.5,vec2(500.,414.));                              // far distance, depth, tide, own shore
  float fine=cubic(F,p*2.+.5,vec2(2001.,1655.)).r;
  d=mix(fine,g.r,smoothstep(8.,11.,fine));
  vec2 k=cubic(K,p,vec2(1000.,827.)).rg;room=k.r*k.r*64.;flat_=k.g;
  home=smoothstep(.2,.8,g.a);tide=smoothstep(.35,.65,g.b)*home;
  // How far the lowest water draws back: wide flats, narrow beaches, hardly at the quays, and never
  // more than half of the way to the middle, so no river closes.
  n0=cloud(p*.021);
  float flats=V.w*(.62+.76*n0.r)*flat_,most=room*.5;
  reach=tide*smoothstep(.9,1.7,room)*flats*most/pow(flats*flats*flats+most*most*most+1e-4,.33333);
}`;

const VERT = `#version 300 es
void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}`;

const FRAG = SHORE + `
uniform vec4 C[${NAMES}];uniform vec4 O;uniform float H[${NAMES}];
out vec4 o;
const vec3 DEEP=vec3(.047,.108,.196),MID=vec3(.086,.192,.322),SHELF=vec3(.122,.262,.418),SHOAL=vec3(.176,.357,.533);
void main(){
  vec2 s=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R.z;           // CSS px from the top left
  vec2 p=V.xy+(s-.5*R.xy/R.z)*V.z;                              // chart units
  float u=1./V.z,e=.6/R.z;                                      // CSS px per unit; half a device px
  shore(p);
  // Fine unevenness that keeps its size on screen: two scales, faded one into the other.
  vec2 w1=vec2(T.w*.03,-T.w*.022);
  vec4 n1=cloud(p*O.x+w1)*O.y+cloud(p*O.z+w1)*O.w;

  // The water breathes on the shore, each stretch in its own time, around the true level.
  float back=T.x*reach,sand=back*u,left=max(room-back,0.)*u,slim=clamp(left/7.,0.,1.);
  float breath=(.6*sin(T.w*.95+n0.g*8.+n0.a*3.)+.4*sin(T.w*.61+n0.b*9.))*mix(1.2,3.2,smoothstep(0.,6.,sand));
  breath=(breath-1.1*(1.-smoothstep(0.,2.5,sand)))*tide*slim;    // at high water it can only draw off
  float D0=(d-back)*u+(n1.r-.5)*1.5*tide*slim,D=D0+breath;       // CSS px from the water's edge

  // Depth: shoals light, channels and the sea dark, in wide soft shapes. Neighbouring shores stay plain.
  float ft=g.g+(n0.g-.5)*2.;
  ft=mix(1.5,ft,smoothstep(0.,5.,d-back));ft=mix(max(ft,13.),ft,home);
  vec3 col=mix(mix(mix(SHOAL,SHELF,smoothstep(3.,11.,ft)),MID,smoothstep(10.,22.,ft)),DEEP,smoothstep(22.,40.,ft));
  vec2 q=p*.013+n0.ba*.7;
  float light=cloud(q+vec2(T.w*.016,-T.w*.011)).g+.6*cloud(q.yx*2.3+vec2(-T.w*.021,T.w*.015)).b-.8;
  col*=1.+.24*light;

  // Names stay clear: an engraver stops his lines at the lettering.
  float calm=1.,hush=1.;
  for(int i=0;i<${NAMES};i++)if(H[i]>0.){
    vec2 a=s-C[i].xy,b=C[i].zw-C[i].xy;float c=length(a-b*clamp(dot(a,b)/max(dot(b,b),1e-3),0.,1.))-H[i];
    calm=min(calm,smoothstep(1.,9.,c));hush=min(hush,smoothstep(-1.,5.,c));
  }
  col=mix(min(col,vec3(.125,.262,.41)),col,hush);

  // Two quiet lines behind the waterline. They come in with the rise and draw off with the fall, and
  // thin out and break along their way.
  float off=max(D+(n1.g-.5)*5.,0.),ph=1.75*log(1.+off/6.)+T.y+n0.r*2.6+n0.b*1.4,gap=(6.+off)/1.75;
  float ink=smoothstep(.3,.72,n1.b*.55+n0.a*.5),wt=mix(.25,.6,ink);
  float quiet=smoothstep(wt+e,wt-e,abs(fract(ph)-.5)*gap)*ink*smoothstep(3.,6.,D)*(1.-smoothstep(11.,21.,D));
  quiet*=tide*calm*(1.-smoothstep(.55,.85,d/max(room,.1)))*smoothstep(3.,9.,left)*smoothstep(.8,.99,flat_);
  col=mix(col,vec3(.50,.72,.87),quiet*.55);

  // The waterline: bright, thin, uneven in width, with a soft second strip behind it.
  float lip=mix(.4,1.15,n1.a)*mix(.3,1.,slim);
  col=mix(col,vec3(.36,.58,.77),.36*slim*hush*tide*exp(-max(D,0.)/3.));
  col=mix(col,mix(vec3(.62,.80,.91),vec3(.93,.975,1.),n1.a),smoothstep(lip+e,lip-e,abs(D-lip*.6))*mix(.12,1.,tide)*home*mix(.08,1.,hush));

  // Sand the water left: damp where it stood in the last hours, dry and paler above, stippled.
  if(sand>.05&&D<e+1.){
    float up=d/max(reach,.01);
    float damp=max(smoothstep(T.z-.05,T.z+.03,up+(n1.b-.5)*.12),smoothstep(-5.6,-4.6,D0+(n1.r-.5)*2.));
    vec3 c=mix(vec3(.835,.805,.710),vec3(.655,.640,.565),damp*.85);
    c=mix(c,vec3(.50,.535,.53),smoothstep(-2.6,-.4,D)*.7);       // the shine right behind the water
    float sl=log2(5.2*V.z)+8.,s0=floor(sl),sf=sl-s0,dots=0.;
    for(int i=0;i<2;i++){
      float cell=exp2(s0-8.+float(i));vec2 a=p/cell,b=floor(a);
      vec4 r=textureLod(N,(b+.5)/256.,0.);
      float rad=mix(.45,.95,r.b)*(i==0?1.-sf*.6:.4+.6*sf);
      dots=max(dots,smoothstep(rad+e,rad-e,length((a-b-.25-.5*r.rg)*cell*u))*step(r.a,.8)*(i==0?1.-sf:sf));
    }
    c=mix(c,vec3(.33,.36,.37),dots*.5);
    c=mix(vec3(.145,.255,.375),c,hush);
    col=mix(col,c,smoothstep(e,-e,D)*smoothstep(.3,1.6,sand));
  }
  o=vec4(col,1.);
}`;

const STROKE = SHORE + `
in vec2 a;in vec3 b;out vec3 c;
void main(){
  vec2 p=V.xy+(a-.5*R.xy/R.z)*V.z;shore(p);
  // Never over sand or land, however low the water.
  c=vec3(b.xy,b.z*smoothstep(1.5,6.,(d-T.x*reach)/V.z));
  gl_Position=vec4(a*R.z/R.xy*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
const INK = `#version 300 es
precision highp float;uniform vec4 R;in vec3 c;out vec4 o;
void main(){float e=.6/R.z;o=vec4(.66,.82,.92,1.)*(c.z*.8*smoothstep(c.y+e,max(c.y-e,0.),abs(c.x)));}`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Resolves once the first frame can be drawn without a wait, or to null when this browser can't. */
export async function makeWater(canvas: HTMLCanvasElement, f: Field): Promise<Water | null> {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;
  // Each step below takes its own turn, so none of them holds the page for long.
  await pause(0);
  const build = (vert: string, frag: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, "a"); gl.bindAttribLocation(p, 1, "b");
    gl.linkProgram(p);
    return p;
  };
  const progs = [build(VERT, FRAG), build(STROKE, INK)];
  // Any question about a shader before it is built stops the page until it is. Firefox has built it
  // once a fence behind the link is through. Chrome builds beside the page and can be asked whether it
  // is done, but an early answer can wait too: 0.4 s first.
  const drained = async () => {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; fence && i < 400 && !gl.isContextLost(); i++) { await pause(25); if (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED) break; }
    gl.deleteSync(fence);
  };
  const ask = gl.getExtension("KHR_parallel_shader_compile");
  await drained();
  if (ask) await pause(400);
  for (const p of progs) {
    if (ask) for (let i = 0; i < 400 && !gl.isContextLost() && !gl.getProgramParameter(p, ask.COMPLETION_STATUS_KHR); i++) await pause(25);
    if (gl.isContextLost()) return null;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn("Chart water:", gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s))); return null; }
  }
  const at = progs.map((p) => { gl.useProgram(p); const o: Record<string, WebGLUniformLocation | null> = {}; for (const n of ["V", "R", "T", "C", "H", "O"]) o[n] = gl.getUniformLocation(p, n); ["F", "S", "K", "N"].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(p, n), i)); return o; });

  const tex = (unit: number, ifmt: number, w: number, h: number, fmt: number, type: number, wrap: number, data: ArrayBufferView | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, ifmt, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt, type, data);
  };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  tex(1, gl.RGBA16F, f.cw, f.ch, gl.RGBA, gl.HALF_FLOAT, gl.CLAMP_TO_EDGE, f.slow);
  tex(2, gl.RG8, f.rw, f.rh, gl.RG, gl.UNSIGNED_BYTE, gl.CLAMP_TO_EDGE, f.room);
  await pause(0);
  // The same random table on every visit.
  const noise = new Uint8Array(256 * 256 * 4);
  for (let i = 0, r = 8638610; i < noise.length; i++) { r = (Math.imul(r, 1664525) + 1013904223) | 0; noise[i] = r >>> 23; }
  tex(3, gl.RGBA8, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, gl.REPEAT, noise);
  // The large grid goes up in strips, a few milliseconds each.
  tex(0, gl.R16F, f.fw, f.fh, gl.RED, gl.HALF_FLOAT, gl.CLAMP_TO_EDGE, null);
  for (let y = 0; y < f.fh; y += 420) {
    await pause(0);
    if (gl.isContextLost()) return null;
    gl.activeTexture(gl.TEXTURE0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, f.fw, Math.min(420, f.fh - y), gl.RED, gl.HALF_FLOAT, f.fine, y * f.fw);
  }

  // Strokes: ribbons of corner pairs, joined by one fixed list of triangles.
  const plain = gl.createVertexArray(), ribbons = gl.createVertexArray(), tri = new Uint16Array(MOST * (POINTS - 1) * 6);
  for (let s = 0, i = 0; s < MOST; s++) for (let q = 0; q < POINTS - 1; q++) { const v = (s * POINTS + q) * 2; for (const n of [v, v + 1, v + 2, v + 2, v + 1, v + 3]) tri[i++] = n; }
  gl.bindVertexArray(ribbons);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, corners.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const seg = new Float32Array(NAMES * 4), high = new Float32Array(NAMES);
  const w: Water = {
    live: () => !gl.isContextLost(),
    draw(v, k) {
      if (!w.live() || !v.W) return;
      const dpr = Math.min(2, devicePixelRatio || 1), x = Math.round(v.W * dpr), y = Math.round(v.H * dpr), k1 = v.W / v.cam[2];
      if (canvas.width !== x || canvas.height !== y) { canvas.width = x; canvas.height = y; }
      gl.viewport(0, 0, x, y);
      const n = strokes(v, k.flow, k.drift);
      progs.slice(0, n ? 2 : 1).forEach((p, i) => {
        gl.useProgram(p);
        // Drawn back about 15 units at the lowest water on the whole chart, 10 when zoomed to one ZIP;
        // a little more on a small screen, where a unit is less than half a pixel.
        gl.uniform4f(at[i].V, v.cam[0], v.cam[1], 1 / k1, 15 * (v.cam[2] / 860) ** 0.3 * Math.max(1, 620 / v.W) ** 0.4);
        gl.uniform4f(at[i].R, x, y, dpr, 0);
        gl.uniform4f(at[i].T, k.line, k.ride % 4096, k.wet, k.clock);
      });
      gl.useProgram(progs[0]);
      seg.fill(0); high.fill(0);
      k.names.slice(0, NAMES).forEach((c, i) => { seg.set(c.slice(0, 4), i * 4); high[i] = c[4]; });
      gl.uniform4fv(at[0].C, seg); gl.uniform1fv(at[0].H, high);
      const z = Math.log2(k1 * 1.3), z0 = Math.floor(z), t = z - z0;
      gl.uniform4f(at[0].O, 0.045 * 2 ** z0, 1 - t, 0.045 * 2 ** (z0 + 1), t);
      gl.bindVertexArray(plain); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!n) return;
      gl.useProgram(progs[1]); gl.bindVertexArray(ribbons);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, corners, 0, n * POINTS * 10);
      gl.enable(gl.BLEND); gl.drawElements(gl.TRIANGLES, n * (POINTS - 1) * 6, gl.UNSIGNED_SHORT, 0); gl.disable(gl.BLEND);
    },
  };
  // One small frame first, so the first shown one does not wait for the driver.
  w.draw({ cam: [500, 413, 860], W: 40, H: 33, boxes: [] }, { line: 0.5, wet: 0.5, flow: 1, drift: 0, ride: 0, clock: 0, names: [] });
  await drained();
  return w.live() ? w : null;
}
