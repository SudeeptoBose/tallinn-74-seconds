import { makeCloud, loadChunk, CLOCK } from './cloud.js';

const $ = i => document.getElementById(i), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = matchMedia('(max-width: 700px), (pointer: coarse)').matches;
const canvas = $('view'), cloud = makeCloud(canvas), test = new URLSearchParams(location.search).has('test');

// Points measured by the end of each second, in thousands, counted from the full scan.
const COUNT = [0,11,43,94,160,253,349,472,637,820,1034,1274,1490,1721,1919,2103,2259,2378,2470,2543,2601,2646,2666,2772,3065,3560,4555,5779,7071,8483,9891,11386,12920,14422,15919,17370,18762,20093,21423,22743,24022,25322,26601,27764,28827,29788,30499,30864,31088,31128,31228,31391,31638,31878,32279,32870,33524,34139,34745,35372,36028,36695,37409,38110,38788,39448,40121,40808,41404,41931,42267,42480,42669,42801,42875,42888];
// Where the camera looks (metres east, north, up), from how far, turned and tilted how much (degrees)
const VIEWS = [
  { at: [-60, 170, 25], r: 1010, yaw: -28, tilt: 33 },
  { at: [158, 612, 72], r: 310, yaw: 28, tilt: 13, dot: .85 },
  { at: [-350, 20, 52], r: 350, yaw: 40, tilt: 21, dot: .85 },
  { at: [-20, 160, 85], r: 1560, yaw: 0, tilt: 9, split: 1, dot: .9 },
  { at: [45, 165, 18], r: 300, yaw: -20, tilt: 36, dot: .85 },
  { at: [-20, 140, 60], r: 900, yaw: -50, tilt: 22, gone: 1 },
];
const PINS = [
  [1, [158.3, 615.5, 136.5], "St Olaf's Church", '120.8 m above the street'],
  [2, [-431, -79.6, 92], 'Tall Hermann', 'the tower with the flag'],
  [2, [-294.4, -12.7, 99.4], 'Alexander Nevsky', '55.7 m, five domes'],
  [2, [-328.3, 134.7, 116.7], "St Mary's Cathedral", '69.7 m'],
  [3, [360, 60, -155], 'Ground', '18.1 million points', 1],
  [3, [360, 60, 25], 'Buildings', '10.3 million', 1],
  [3, [360, 60, 200], 'Trees', '8.2 million', 1],
  [3, [360, 60, 350], 'Everything else', '6.3 million left unsorted', 1],
  [4, [59.2, 125.5, 71.7], 'Town Hall', 'since 1404'],
].map(([v, p, name, note, flat]) => { const el = document.createElement('div'); el.className = 'pin' + (flat ? ' flat' : ''); const i = document.createElement('i'), s = document.createElement('span'), b = document.createElement('b'); b.textContent = name; s.append(b, note); el.append(i, s); $('pins').append(el); return { v, p, el }; });

const wait = window.loader || { step() {}, wake() {} }; // the plane that circles while the scan downloads (loader.js)
const sections = [...document.querySelectorAll('section')], says = sections.map(s => s.firstElementChild);
const S = { clock: still ? CLOCK : 0, ink: still ? 1 : 0, scroll: 0, spin: 0, spinV: 0, tip: 0, time: 0, share: 1, m: new Float32Array(16), stir: new Float32Array(64).fill(9), sky: [0, 0, 0], glow: [0, 0, 0] };

// Scroll position as a chapter number: 2.5 is halfway from the third view to the fourth.
// Each chapter holds still for a while before the camera leaves.
function chapter() {
  const y = scrollY, H = innerHeight; let v = 0;
  for (let i = 1; i < sections.length; i++) { const top = sections[i].offsetTop; v += clamp((y - (top - H * .95)) / (H * .95)); }
  return v;
}
let W = 1, H = 1, pr = 1, dirty = true;
function resize() { W = canvas.clientWidth; H = canvas.clientHeight; pr = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75); cloud.size(Math.round(W * pr), Math.round(H * pr)); dirty = true; }

const NEAR = 8, BACK = 4000, FOCAL = 1 / Math.tan(17 * Math.PI / 180); let eye = [0, 0, 0], ax = [];
function camera(at, r, yaw, tilt) {
  const a = yaw * Math.PI / 180, t = tilt * Math.PI / 180, asp = W / H; r *= asp < 1 ? mix(1.75, 1, clamp((asp - .45) / .55)) : 1;
  const f = [Math.sin(a) * Math.cos(t), Math.cos(a) * Math.cos(t), -Math.sin(t)]; eye = at.map((v, i) => v - f[i] * r);
  const x = [Math.cos(a), -Math.sin(a), 0], u = [x[1] * f[2] - x[2] * f[1], x[2] * f[0] - x[0] * f[2], x[0] * f[1] - x[1] * f[0]];
  const fx = FOCAL / asp, A = (BACK + NEAR) / (BACK - NEAR), B = -2 * BACK * NEAR / (BACK - NEAR), sx = asp > 1.1 ? .2 : 0, sy = asp > 1.1 ? 0 : .22, m = S.m, d = v => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
  // the town sits to the right of the words on a wide screen, above them on a tall one
  for (let i = 0; i < 3; i++) { m[i * 4] = x[i] * fx + f[i] * sx; m[i * 4 + 1] = u[i] * FOCAL + f[i] * sy; m[i * 4 + 2] = f[i] * A; m[i * 4 + 3] = f[i]; }
  m[12] = -d(x) * fx - d(f) * sx; m[13] = -d(u) * FOCAL - d(f) * sy; m[14] = -d(f) * A + B; m[15] = -d(f);
  ax = [x, u, f]; S.off = [sx, sy, fx]; return r;
}
const project = p => { const m = S.m, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5, .5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5]; };

// where a spot on the screen meets the town, at height z
function ground(cx, cy, z) { const [x, u, f] = ax, a = (cx / W * 2 - 1 - S.off[0]) / S.off[2], b = (1 - cy / H * 2 - S.off[1]) / FOCAL, d = f.map((v, i) => v + x[i] * a + u[i] * b); if (d[2] > -.02) return null; const t = (z - eye[2]) / d[2]; return [eye[0] + d[0] * t, eye[1] + d[1] * t]; }

// Moving over the town stirs it, gently. A soft follower trails the pointer, so quick or shaky hands still draw a smooth path.
let ptr = null, drag = null, soft = null, last = null, slot = 0, since = 9;
addEventListener('pointermove', e => {
  ptr = [e.clientX, e.clientY]; if (drag === null) return; const dx = e.clientX - drag[0];
  S.spinV = dx * .22; S.spin += dx * .22; if (e.pointerType === 'mouse') S.tip = clamp(S.tip + (e.clientY - drag[1]) * .12, -14, 26); drag = [...ptr];
});
canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; });
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { drag = null; if (e.pointerType !== 'mouse') ptr = null; });
document.documentElement.addEventListener('pointerleave', () => ptr = null);
function stir(dt, r, z) {
  for (let i = 0; i < 16; i++) S.stir[i * 4 + 2] += dt; since += dt;
  if (!ptr || drag || still || S.clock < CLOCK || S.gone > .2) { soft = last = null; return; }
  if (!soft) soft = [...ptr]; const k = 1 - Math.exp(-dt * 5); soft = soft.map((v, i) => mix(v, ptr[i], k));
  const g = ground(...soft, z), size = r * .055; if (!g || Math.hypot(g[0], g[1]) > 1100) return;
  if (!last) { last = g; return; }
  // 16 marks at 4.5 s each: one every 0.29 s at most, so none is cut short
  if (since < .29 || Math.hypot(g[0] - last[0], g[1] - last[1]) < size * .4) return;
  S.stir.set([g[0], g[1], 0, size], slot * 4); slot = (slot + 1) % 16; since = 0; last = g;
}

const NIGHT = [.047, .078, .074], NGLOW = [.075, .125, .118], DAY = [.043, .072, .098], DGLOW = [.085, .135, .165]; let inkWas = -1;
// Until there is a scan the camera stays on the opening view, where the plane is, however far down the words have been scrolled.
export function step(dt) {
  S.time += dt; S.read = chapter(); const goal = cloud.chunks.length ? S.read : 0; S.scroll = still ? goal : mix(S.scroll, goal, 1 - Math.exp(-dt * 5)); if (Math.abs(S.scroll - goal) < 1e-4) S.scroll = goal;
  if (cloud.chunks.length && S.clock < CLOCK + 9) S.clock += dt * (S.scroll > .25 ? 40 : 6);
  if (S.clock > CLOCK + 2) S.ink = Math.min(1, S.ink + dt / 3.2);
  if (drag === null) { S.spin += S.spinV * dt * 12; S.spinV *= Math.exp(-dt * 3); S.tip *= Math.exp(-dt * .4); }
  const i = Math.min(VIEWS.length - 2, Math.floor(S.scroll)), t = ease(S.scroll - i), a = VIEWS[i], b = VIEWS[i + 1], L = k => mix(a[k] || 0, b[k] || 0, t), arc = Math.sin(t * Math.PI);
  S.dot = mix(a.dot || .8, b.dot || .8, t); S.split = ease(clamp(L('split') * 1.3 - .15)); S.gone = clamp((S.scroll - 4.3) / .7) * .74; S.edl = 5 * (1 - S.gone / .74);
  // turning by hand fades out as the camera moves on, so every view is still framed
  S.spin *= 1 - .9 * arc * Math.min(1, dt * 4); const drift = still ? 0 : Math.sin(S.time * .11) * 7;
  const far = Math.max(a.r, b.r) > 800 ? 1 : .35, r = camera(a.at.map((v, k) => mix(v, b.at[k], t) + (k === 2 ? arc * 25 : 0)), mix(a.r, b.r, t) * (1 + arc * .12 * far), L('yaw') + S.spin + drift, clamp(L('tilt') + S.tip, 4, 80));
  S.far = r + 1500; stir(dt, r, mix(a.at[2], b.at[2], t) - 4);
  const day = ease(S.ink) * (1 - S.gone * .0); for (let k = 0; k < 3; k++) { S.sky[k] = mix(NIGHT[k], DAY[k], day); S.glow[k] = mix(NGLOW[k], DGLOW[k], day); }
  if (day !== inkWas) { inkWas = day; const hex = c => `rgb(${c.map(v => Math.round(v * 255))})`, st = document.documentElement.style; st.setProperty('--bg', hex(S.sky)); st.setProperty('--ink', '#f3eee2'); }
  Object.assign(S, { focal: FOCAL, near: NEAR, back: BACK, pr });
  words();
  wait.m = S.m; if (cloud.chunks.length) wait.clock = S.clock; wait.step(dt);
}
function words() {
  const s = Math.min(CLOCK, S.clock), c = Math.floor(s); $('secs').textContent = s.toFixed(1);
  if (cloud.chunks.length) $('pts').textContent = (mix(COUNT[c], COUNT[Math.min(c + 1, COUNT.length - 1)], s - c) / 1000).toFixed(1) + ' million points';
  says.forEach((e, i) => e.classList.toggle('off', Math.abs((cloud.chunks.length ? S.scroll : S.read) - i) > .42));
  for (const p of PINS) { const o = clamp(1 - Math.abs(S.scroll - p.v) * 5) * (S.ink > .3 ? 1 : 0); p.el.style.opacity = o; if (o) { const [x, y] = project(p.p); const flat = p.el.classList.contains('flat'), wide = (p.w ||= p.el.offsetWidth) + 12;
      // on a narrow screen the label moves inwards, or to the other side of its line
      const X = flat ? Math.min(x * W, W - wide) : x * W; p.el.classList.toggle('left', !flat && X > W - wide); p.el.style.transform = `translate(${X.toFixed(1)}px,${(y * H).toFixed(1)}px)`; } }
}

if (!cloud) { $('none').hidden = false; canvas.remove(); $('wait').hidden = true; }
else {
  new ResizeObserver(resize).observe(canvas); resize();
  $('again').addEventListener('click', () => { scrollTo({ top: 0, behavior: 'instant' }); S.scroll = 0; S.spin = 0; if (!still) { S.clock = 0; S.ink = 0; wait.wake(); } });
  let then = 0, slow = 0, fast = 0;
  const frame = now => { const dt = Math.min(.05, (now - then) / 1000 || .016), real = now - then; then = now; step(dt); cloud.draw(S);
    // draw fewer points on a machine that can't keep up
    if (cloud.chunks.length && real < 300) { if (real > 24) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - .5); } if (slow > 20) { S.share = Math.max(.3, S.share * .85); slow = 0; } if (fast > 600 && S.share < 1) { S.share = Math.min(1, S.share * 1.1); fast = 0; } }
    requestAnimationFrame(frame); };
  if (test) window.lab = { S, step, cloud, draw: () => cloud.draw(S), chapter }; else requestAnimationFrame(frame);
  const all = small ? 3 : 6;
  (async () => { for (let j = 0; j < all; j++) cloud.add(await loadChunk('town-' + j, j ? null : v => wait.got = v)); document.documentElement.dataset.ready = '1'; })().catch(e => { console.error(e); if (!cloud.chunks.length) wait.failed = true, $('pts').textContent = 'The town did not load. Reload to try again.'; });
}
