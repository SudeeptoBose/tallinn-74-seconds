// Loads the scan and draws it: points into a texture, then an edge-darkening pass that gives them depth.
export const CLOCK = 74.54, ORIGIN = [-760, -760, -10], STEP = 1 / 40, CHUNK = 400000;

// Each file is 400,000 points in random order of importance, so any number of files is a complete, coarser town.
// `got` is told how much of the file has arrived, from 0 to 1.
export async function loadChunk(name, got) {
  const r = await fetch(`data/${name}.bin`); if (!r.ok) throw new Error(name);
  let raw;
  if (got && r.body) {
    // content-length can't be trusted: hosts may pack the file once more or unpack it on the way. Its first byte tells which size is coming
    const parts = [], from = r.body.getReader(); let n = 0, size = 0;
    for (;;) { const { done, value } = await from.read(); if (done) break; size ||= value[0] === 0x1f ? 2927000 : CHUNK * 14; parts.push(value); n += value.length; got(Math.min(1, n / size)); }
    raw = new Uint8Array(n); n = 0; for (const p of parts) { raw.set(p, n); n += p.length; }
  } else raw = new Uint8Array(await r.arrayBuffer());
  // some hosts unpack gzip on the way, some don't
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = raw.length / 14, col = i => raw.subarray(i * n, (i + 1) * n);
  const buf = new ArrayBuffer(n * 16), u16 = new Uint16Array(buf), u8 = new Uint8Array(buf);
  const delta = (hi, lo, at) => { let v = 0; for (let i = 0; i < n; i++) { const z = hi[i] << 8 | lo[i]; v = (v + ((z >>> 1) ^ -(z & 1))) & 65535; u16[i * 8 + at] = v; } };
  delta(col(0), col(1), 0); delta(col(2), col(3), 1); delta(col(4), col(5), 2); delta(col(12), col(13), 3);
  const g = col(6), r_ = col(7), b = col(8), I = col(9), K = col(10), H = col(11);
  for (let i = 0; i < n; i++) { const o = i * 16 + 8; u8[o] = (r_[i] + g[i]) & 255; u8[o + 1] = g[i]; u8[o + 2] = (b[i] + g[i]) & 255; u8[o + 3] = I[i]; u8[o + 4] = K[i]; u8[o + 5] = H[i]; }
  // the file is sorted by place to pack well; shuffle so that drawing fewer points thins evenly
  const u32 = new Uint32Array(buf); let s = 12345;
  for (let i = n - 1; i > 0; i--) { s = Math.imul(s ^ s >>> 15, 2246822519) + 1 | 0; const k = (s >>> 0) % (i + 1), a = i * 4, c = k * 4; for (let q = 0; q < 4; q++) { const t = u32[a + q]; u32[a + q] = u32[c + q]; u32[c + q] = t; } }
  return { buf, n };
}

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec2 aK;
uniform mat4 uM; uniform vec3 uEye; uniform float uClock,uInk,uSplit,uGone,uTime,uPx,uFar,uSize; uniform vec3 uSky;
uniform vec4 uStir[16]; // where the pointer passed (x, y), how long ago, and how wide it stirs
out vec3 vC;
float hash(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){
  vec3 p=aP.xyz*${STEP}+vec3(${ORIGIN.join('.,')}.);
  float r=hash(float(gl_VertexID)+aP.x*.37), r2=hash(aP.y*.71+aP.z), t=(aP.w+r-.5)*${CLOCK}/4095., age=uClock-t;
  if(age<0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vC=vec3(0.);return;}
  float size=uSize;
  // a pulse drops in, flares, settles
  float hit=exp(-age*.55); p.z+=70.*exp(-age*1.1)*r2; 
  // layers: ground sinks, trees and the small stuff rise
  float lift=aK.x<.5?-175.:aK.x<1.5?0.:aK.x<2.5?170.:325.;
  p.z+=lift*uSplit;
  // stirring: points near the pointer's path loosen a little, each by its own fixed amount, and slowly sink back
  float a=0., wide=0.;
  for(int i=0;i<16;i++){ vec4 s=uStir[i]; if(s.z>=4.5)continue; vec2 v=p.xy-s.xy; float k=exp(-dot(v,v)/(s.w*s.w))*smoothstep(0.,.9,s.z)*(1.-smoothstep(.9,4.5,s.z)); a+=k; wide=max(wide,s.w*step(.001,k)); }
  if(a>0.){ a=1.-exp(-a); p.z+=a*wide*.4*(.25+.75*r2); p.xy+=a*wide*.08*vec2(cos(r*6.283),sin(r*6.283)); }
  // the wind takes it, from the sea side first
  float g=clamp(uGone*2.1-(700.-p.y)/1400.*.7-r*.4,0.,1.); 
  if(g>0.){ float w=g*g; p+=w*vec3(230.+180.*r,-420.*(.4+r2),150.*r2+60.)+g*vec3(sin(p.y*.021+uTime*.4),cos(p.x*.017+uTime*.3),sin(p.x*.013+p.y*.011))*46.*g; size*=1.-g*.55; }
  gl_Position=uM*vec4(p,1.); float z=gl_Position.w;
  gl_PointSize=clamp(uPx*size/z,1.,26.)*(g>.5&&r2<.6*smoothstep(.5,.9,g)?0.:1.);
  vec3 col=pow(aC.rgb/63.,vec3(1.)); float I=aC.a/63.;
  vec3 laser=mix(vec3(.10,.17,.17),vec3(.93,.90,.80),I*I*.9+.06);
  // colour arrives as a ring spreading from the square
  float ring=length(p.xy-vec2(45.,150.))/950.+(r-.5)*.09, k=smoothstep(ring-.02,ring+.05,uInk*1.25);
  float edge=exp(-pow((uInk*1.25-ring)*22.,2.))*step(.001,uInk)*step(uInk,.999);
  vec3 c=mix(laser,col,k); c=mix(c,vec3(1.,.44,.22),clamp(hit*.95+edge*.5,0.,1.));
  float f=1.-exp(-pow(z/uFar,2.6)); c=mix(c,uSky,f); vC=mix(c,mix(vec3(.55,.5,.42),vec3(1.,.44,.22),step(.72,r2))*(.35+.65*r),smoothstep(.2,.8,g));
}`;
const FS = `#version 300 es
precision mediump float; in vec3 vC; out vec4 o; void main(){vec2 d=gl_PointCoord-.5; if(dot(d,d)>.25)discard; o=vec4(vC,1.);}`;
const QVS = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`;
const QFS = `#version 300 es
precision highp float; uniform sampler2D uC; uniform highp sampler2D uD; uniform vec3 uSky,uGlow; uniform vec2 uNF; uniform float uEdl,uR; out vec4 o;
float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}
void main(){ ivec2 q=ivec2(gl_FragCoord.xy), sz=textureSize(uC,0); float d=texelFetch(uD,q,0).r; vec2 uv=gl_FragCoord.xy/vec2(sz);
  vec3 sky=mix(uGlow,uSky,smoothstep(0.,.75,abs(uv.y-.62)));
  if(d>=1.){o=vec4(sky,1.);return;}
  float z=log2(lin(d)),s=0.; int R=int(uR);
  for(int i=0;i<8;i++){ float a=float(i)*.7854; ivec2 k=clamp(q+ivec2(round(vec2(cos(a),sin(a))*uR)),ivec2(0),sz-1); float n=texelFetch(uD,k,0).r; if(n<1.) s+=min(max(0.,z-log2(lin(n))),.06); }
  vec3 c=texelFetch(uC,q,0).rgb*exp(-s*uEdl);
  // a veil behind the words: bottom left on a wide screen, along the bottom on a tall one
  float wide=step(1.1,float(sz.x)/float(sz.y)), veil=mix(1.-smoothstep(.12,.52,uv.y),(1.-smoothstep(.16,.46,uv.x))*(1.-smoothstep(.3,.75,uv.y)),wide);
  o=vec4(mix(c,sky,veil*.82),1.); }`;

export function makeCloud(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p);
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const dots = prog(VS, FS), quad = prog(QVS, QFS), none = gl.createVertexArray(), chunks = [];
  const ct = gl.createTexture(), dt = gl.createTexture(), fb = gl.createFramebuffer(); let w = 0, h = 0;
  const size = (W, H) => { if (W === w && H === h) return; w = canvas.width = W; h = canvas.height = H;
    for (const [t, i, f, y] of [[ct, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], [dt, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, y, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ct, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0); };
  return { gl, chunks, size,
    add({ buf, n }) { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
      for (const [i, c, t, o] of [[0, 4, gl.UNSIGNED_SHORT, 0], [1, 4, gl.UNSIGNED_BYTE, 8], [2, 2, gl.UNSIGNED_BYTE, 12]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, t, false, 16, o); }
      gl.bindVertexArray(null); chunks.push({ vao, n }); },
    draw(s) { // s: everything the page knows this frame
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.clearColor(...s.sky, 1); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(dots.p); const u = dots.u; gl.uniformMatrix4fv(u.uM, false, s.m); gl.uniform3fv(u.uSky, s.sky); gl.uniform4fv(u.uStir, s.stir);
      for (const [k, v] of [['uClock', s.clock], ['uInk', s.ink], ['uSplit', s.split], ['uGone', s.gone], ['uTime', s.time], ['uPx', s.focal * h / 2], ['uFar', s.far], ['uSize', s.dot]]) gl.uniform1f(u[k], v);
      for (const c of chunks) { gl.bindVertexArray(c.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(c.n * s.share)); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); gl.useProgram(quad.p); gl.bindVertexArray(none); const v = quad.u;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ct); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dt); gl.uniform1i(v.uC, 0); gl.uniform1i(v.uD, 1);
      gl.uniform3fv(v.uSky, s.sky); gl.uniform3fv(v.uGlow, s.glow); gl.uniform2f(v.uNF, s.near, s.back); gl.uniform1f(v.uEdl, s.edl); gl.uniform1f(v.uR, s.pr > 1.4 ? 2 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0); } };
}
