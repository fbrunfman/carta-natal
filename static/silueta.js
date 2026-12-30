// Los paisajes del «Horizonte»: ilustrados, en capas, de lejos a cerca. Son de adorno y no corresponden a ningún lugar: siempre los mismos, para
// que al girar la vista cada cosa quede en su sitio. Sin DOM. Cada capa: `h`, la altura en grados cada 0,1° de acimut; `tint`, su color de día;
// `air`, cuánto la aclara la distancia (0 cerca, 1 del color del cielo); `snow`, desde qué altura hay nieve. `lights`: ventanas [acimut, altura].
export const STEP = 0.1;
export const SCENES = [["city", "Ciudad"], ["mountains", "Montañas"], ["forest", "Bosque"], ["sea", "Mar"], ["plain", "Llanura"]];
const N = 3600, D = Math.PI / 180;
let seed = 20;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + (b - a) * rnd();
// formas: altura según x, de -1 a 1 a lo ancho
const tree = (x) => Math.sqrt(1 - x * x) * (0.93 + 0.07 * Math.sin(x * 23));
const poplar = (x) => (1 - x * x) ** 0.7;
const fir = (x) => { const u = 1 - Math.abs(x); return 0.12 + 0.88 * u * (0.84 + 0.16 * Math.abs(Math.sin(u * 13))); };
const house = (x) => 0.58 + 0.42 * (1 - Math.abs(x));
const block = () => 1;
const tower = (x) => (Math.abs(x) < 0.12 ? 1.14 : Math.abs(x) < 0.6 ? 1 : 0.86);
const dome = (x) => (Math.abs(x) < 0.05 ? 1.2 : 0.45 + 0.55 * Math.sqrt(1 - x * x));
const crown = (x) => (1 - Math.abs(x) ** 2.3) ** 0.62 * (0.95 + 0.05 * Math.sin(x * 19));           // un ombú: copa ancha y chata

/** Un perfil: lomas (`base`) con cosas encima. `gap`: [probabilidad de un claro, su ancho]. `win`: junta ventanas de los edificios. */
function layer(base, things = [], { gap = [0.24, 4, 13], win = null } = {}) {
  const h = Float32Array.from({ length: N }, (_, i) => base(i * STEP * D)), ground = h.slice();
  if (things.length) for (let a = 0; a < 359;) {
    let r = rnd(); const kind = things.find((k) => (r -= k.p) < 0) || things[0];
    const w = between(...kind.w), top = between(...kind.h), n = Math.max(1, Math.round(w / STEP / 2)), c = Math.round((a + w / 2) / STEP), g0 = ground[(c + N) % N];
    for (let i = -n; i <= n; i++) { const j = (c + i + N) % N, v = g0 + top * kind.f(i / n); if (v > h[j]) h[j] = v; }
    if (win && kind.win) for (let y = 0.45; y < top * 0.84; y += 0.42) for (let x = -w * 0.36; x <= w * 0.37; x += 0.42) if (rnd() < 0.3) win.push([(a + w / 2 + x + 360) % 360, g0 + y]);
    a += w * kind.pack + (rnd() < gap[0] ? between(gap[1], gap[2]) : between(0, 0.8));
  }
  return h;
}
const waves = (mean, ...w) => (a) => mean + w.reduce((s, [k, amp, ph]) => s + amp * Math.sin(k * a + ph), 0);
/** Una sierra: picos sueltos, con aristas; se cierra sola al dar la vuelta. */
function range(low, high, every, rough) {
  const h = new Float32Array(N).fill(low), n = Math.round(360 / every);
  for (let i = 0; i < n; i++) {
    const c = (i + between(-0.35, 0.35)) * every / STEP, top = between(0.45, 1) * (high - low), l = between(0.8, 1.5) * every / STEP, r = between(0.8, 1.5) * every / STEP;
    for (let j = -Math.round(l); j <= r; j++) { const u = Math.max(0, 1 - Math.abs(j) / (j < 0 ? l : r)), k = ((Math.round(c) + j) % N + N) % N; h[k] = Math.max(h[k], low + top * u ** 1.15); }
  }
  for (let i = 0; i < N; i++) { const a = i * STEP * D; h[i] += (h[i] - low * 0.6) * rough * (0.5 * Math.abs(Math.sin(47 * a + 1)) + 0.3 * Math.abs(Math.sin(103 * a + 2)) + 0.2 * Math.sin(229 * a)); }
  return h;
}
const snowOn = (h, from) => Float32Array.from(h, (v, i) => { const a = i * STEP * D; return from + 0.55 * Math.sin(61 * a) + 0.4 * Math.sin(143 * a + 1) + 0.25 * Math.sin(317 * a); });

const make = {
  city() {
    const lights = [];
    return { lights, layers: [
      { h: layer(waves(2.1, [3, 0.8, 1], [7, 0.45, 4], [13, 0.18, 2])), tint: [96, 126, 150], air: 0.62 },
      { h: layer(waves(1, [2, 0.3, 0]), [{ p: 0.55, f: block, w: [1.2, 3], h: [1.2, 3.4], pack: 1 }, { p: 0.25, f: tower, w: [1, 1.9], h: [2.8, 5.2], pack: 1.3 }, { p: 0.12, f: tree, w: [3, 6], h: [1, 1.8], pack: 0.8 }, { p: 0.08, f: dome, w: [2, 3.2], h: [2, 3], pack: 1.4 }], { gap: [0.1, 2, 9] }), tint: [122, 132, 146], air: 0.42 },
      { h: layer(waves(0.8, [5, 0.25, 2]), [{ p: 0.4, f: block, w: [2, 4.4], h: [1.2, 3.1], pack: 1.05, win: true }, { p: 0.3, f: house, w: [3, 5.4], h: [1.3, 2.3], pack: 1, win: true }, { p: 0.3, f: tree, w: [3, 6.4], h: [1.2, 2.5], pack: 0.7 }], { gap: [0.2, 2, 7], win: lights }), tint: [112, 92, 84], air: 0.2 },
      { h: layer(waves(0.35, [5, 0.16, 0], [11, 0.1, 2]), [{ p: 0.74, f: tree, w: [2.6, 6.2], h: [1, 2.6], pack: 0.66 }, { p: 0.26, f: poplar, w: [1, 1.9], h: [2.6, 4.6], pack: 1.1 }], { gap: [0.42, 5, 20] }), tint: [50, 76, 54], air: 0 }] };
  },
  mountains() {
    const back = range(3, 11, 15, 0.12), mid = range(2, 6.4, 11, 0.1);
    return { lights: [], layers: [
      { h: back, tint: [94, 118, 152], air: 0.5, snow: snowOn(back, 7) }, { h: mid, tint: [76, 100, 122], air: 0.28 },
      { h: layer(waves(1.5, [3, 0.6, 2], [8, 0.3, 1])), tint: [70, 98, 82], air: 0.14 },
      { h: layer(waves(0.4, [4, 0.2, 0]), [{ p: 1, f: fir, w: [0.9, 1.9], h: [1.4, 3.6], pack: 0.7 }], { gap: [0.12, 4, 16] }), tint: [38, 64, 54], air: 0 }] };
  },
  forest() {
    return { lights: [], layers: [
      { h: layer(waves(3, [2, 0.7, 1], [5, 0.5, 3], [11, 0.2, 0])), tint: [98, 132, 140], air: 0.55 },
      { h: layer(waves(2.2, [3, 0.5, 0], [8, 0.3, 2]), [{ p: 1, f: fir, w: [0.7, 1.3], h: [0.9, 2], pack: 0.55 }], { gap: [0, 0, 0] }), tint: [76, 112, 104], air: 0.34 },
      { h: layer(waves(1.2, [4, 0.4, 1]), [{ p: 0.6, f: fir, w: [1.1, 2.3], h: [2, 4.8], pack: 0.55 }, { p: 0.4, f: tree, w: [3, 5.6], h: [1.8, 3.6], pack: 0.6 }], { gap: [0.05, 1, 4] }), tint: [58, 94, 74], air: 0.15 },
      { h: layer(waves(0.4, [5, 0.2, 1]), [{ p: 0.55, f: fir, w: [1.8, 3.4], h: [3.4, 7.4], pack: 0.75 }, { p: 0.45, f: tree, w: [4, 8], h: [1.6, 3.4], pack: 0.6 }], { gap: [0.3, 4, 18] }), tint: [36, 64, 46], air: 0 }] };
  },
  sea() {
    const isle = (c, w, top) => (a) => { let x = Math.abs(((a / D - c + 540) % 360) - 180) / w; return x < 1 ? top * (1 - x * x) ** 1.3 * (1 + 0.12 * Math.sin(a * 60) + 0.08 * Math.sin(a * 133)) : 0; };
    const sum = (...f) => (a) => Math.max(...f.map((k) => k(a)));
    return { lights: [], sea: true, layers: [
      { h: layer(sum(isle(38, 26, 2.2), isle(70, 14, 1.2), isle(196, 22, 1.8), isle(262, 9, 0.8), isle(318, 30, 2.6))), tint: [104, 132, 156], air: 0.5 },
      { h: layer(sum(isle(18, 15, 2.6), isle(214, 11, 1.7), isle(340, 13, 2))), tint: [78, 104, 104], air: 0.22 }] };
  },
  plain() {
    return { lights: [], layers: [
      { h: layer(waves(0.8, [2, 0.35, 1], [5, 0.2, 0])), tint: [128, 148, 150], air: 0.55 },
      { h: layer(waves(0.55, [3, 0.15, 2]), [{ p: 1, f: tree, w: [1, 2.6], h: [0.4, 0.9], pack: 0.7 }], { gap: [0.3, 5, 26] }), tint: [104, 126, 100], air: 0.3 },
      { h: layer(waves(0.35, [4, 0.12, 1], [9, 0.06, 0]), [{ p: 0.55, f: crown, w: [4.5, 8.5], h: [1.9, 3.7], pack: 1.6 }, { p: 0.45, f: poplar, w: [1, 1.6], h: [2.4, 4], pack: 1.15 }], { gap: [0.7, 16, 46] }), tint: [92, 100, 58], air: 0 }] };
  },
};
const made = {};
export function scenery(id) {
  if (!make[id]) id = "city";
  if (!made[id]) { seed = 20; made[id] = make[id](); }
  return made[id];
}
