// «Ahora» de Cielo 3D: qué se ve en este momento desde un lugar, y cuándo sale lo que falta. Sin DOM: se prueba con node.
import { toLocal, azOf, altOf, SIDEREAL } from "./cielo3d-geo.js";

const D = Math.PI / 180;
const norm = (x) => ((x % 360) + 360) % 360;
/** Altura del centro a la que un cuerpo aparece por el horizonte (refracción; el borde de arriba en el Sol y la Luna; paralaje de la Luna). */
const RISE_ALT = { sun: -0.833, moon: 0.125 };
// a simple vista: cuánto tiene que haber bajado el Sol para que se vea, y a qué distancia de él (en grados)
const NAKED = { moon: [90, 12], venus: [-2, 8], jupiter: [-5, 12], mercury: [-7, 14], mars: [-8, 15], saturn: [-8, 14] };
const SCOPE = ["uranus", "neptune"];
const POINTS = ["Norte", "Noreste", "Este", "Sudeste", "Sur", "Sudoeste", "Oeste", "Noroeste"];
export const pointOf = (az) => POINTS[Math.round(norm(az) / 45) % 8];

/** Altura (vista desde la superficie) y acimut de un cuerpo, `min` minutos después. */
export function placeOf(b, { armc, lat, eps }, min = 0) {
  const v = toLocal(b.lon + (b.speed || 0) * min / 1440, b.blat || 0, armc + min * SIDEREAL, lat, eps), h = altOf(v);
  return { alt: b.id === "moon" ? h - 0.95 * Math.cos(h * D) : h, geo: h, az: azOf(v) };
}
/** Minutos hasta que sale, o null si no sale en las próximas 25 horas. */
export function nextRise(b, sky) {
  const lim = RISE_ALT[b.id] ?? -0.567, f = (m) => placeOf(b, sky, m).geo - lim;
  for (let a = 0, fa = f(0); a < 1500; a += 10) {
    const fb = f(a + 10);
    if (fa < 0 && fb >= 0) { let lo = a, hi = a + 10; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } return hi; }
    fa = fb;
  }
  return null;
}
/** Reparte el Sol, la Luna y los planetas: lo que se ve, lo que está arriba pero tapado por la luz, lo de telescopio y lo que sale después. */
export function whatsUp(bodies, sky) {
  const by = (id) => bodies.find((b) => b.id === id), at = (b) => ({ id: b.id, ...placeOf(b, sky) });
  const sun = by("sun"), sunAlt = placeOf(sun, sky).alt, day = sunAlt > -0.833, out = { sunAlt, day, seen: [], lost: [], scope: [], later: [] };
  if (day) out.seen.push(at(sun));
  for (const id of Object.keys(NAKED)) {
    const b = by(id); if (!b) continue;
    const p = at(b), [need, gap] = NAKED[id];
    if (p.alt > 0) {
      const el = Math.acos(Math.cos((b.lon - sun.lon) * D) * Math.cos((b.blat || 0) * D)) / D;
      (sunAlt < need && el > gap ? out.seen : out.lost).push({ ...p, near: el <= gap });
    } else { const r = nextRise(b, sky); if (r !== null) out.later.push({ ...p, rise: r }); }
  }
  if (sunAlt < -10) for (const id of SCOPE) { const b = by(id); if (b) { const p = at(b); if (p.alt > 5) out.scope.push(p); } }
  if (!day) { const r = nextRise(sun, sky); if (r !== null) out.later.push({ ...at(sun), rise: r }); }
  out.later.sort((a, b) => a.rise - b.rise);
  return out;
}
