// El perfil del horizonte: lomas, árboles y casas bajas, en silueta. Es de adorno y no corresponde a ningún lugar: siempre el mismo, para
// que al girar la vista cada cosa quede en su sitio. Sin DOM. Dos capas (lejos y cerca), en grados de altura cada 0,1° de acimut.
export const STEP = 0.1;
const N = 3600, D = Math.PI / 180;
let seed = 20;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + (b - a) * rnd();
// formas: altura según x, de -1 a 1 a lo ancho
const tree = (x) => Math.sqrt(1 - x * x);
const poplar = (x) => (1 - x * x) ** 0.7;
const house = (x) => 0.58 + 0.42 * (1 - Math.abs(x));
const block = () => 1;
const BIG = 2.8;                                        // a cuánto se agranda todo, para que se distinga en el inicio
function layer(base, things) {
  const h = Float32Array.from({ length: N }, (_, i) => base(i * STEP * D)), ground = h.slice();
  for (let a = 0; a < 359;) {
    let r = rnd(), kind = things.find((k) => (r -= k.p) < 0) || things[0];
    const w = BIG * between(...kind.w), top = BIG * between(...kind.h), n = Math.round(w / STEP / 2), c = Math.round((a + w / 2) / STEP);
    for (let i = -n; i <= n; i++) { const j = (c + i + N) % N, v = ground[(c + N) % N] + top * kind.f(n ? i / n : 0); if (v > h[j]) h[j] = v; }
    a += w * kind.pack + (rnd() < 0.24 ? between(4, 13) : between(0, 1));
  }
  return h;
}
let made = null;
/** [lejos, cerca] */
export function skyline() {
  return made ||= [
    layer((a) => 1.25 + 0.45 * Math.sin(3 * a + 1) + 0.3 * Math.sin(7 * a + 4), [
      { p: 0.62, f: tree, w: [1.6, 3.4], h: [0.35, 0.9], pack: 0.7 }, { p: 0.2, f: block, w: [0.8, 1.6], h: [0.8, 1.7], pack: 1.1 }, { p: 0.18, f: house, w: [1.4, 2.4], h: [0.6, 1], pack: 1 }]),
    layer((a) => 0.4 + 0.16 * Math.sin(5 * a) + 0.1 * Math.sin(11 * a + 2), [
      { p: 0.5, f: tree, w: [1, 2.3], h: [0.7, 1.6], pack: 0.72 }, { p: 0.32, f: house, w: [1.6, 2.8], h: [0.75, 1.2], pack: 1.05 }, { p: 0.18, f: poplar, w: [0.45, 0.8], h: [1.2, 2.1], pack: 1.1 }]),
  ];
}
