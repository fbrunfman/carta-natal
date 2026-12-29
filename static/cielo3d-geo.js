// Geometría de Cielo 3D, sin DOM (se prueba con node): eclíptica ↔ horizonte, ángulos, casas, cámaras y proyecciones.
export const D = Math.PI / 180;
export const norm = (x) => ((x % 360) + 360) % 360;
export const sin = (d) => Math.sin(d * D), cos = (d) => Math.cos(d * D);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const angDiff = (a, b) => ((a - b + 540) % 360) - 180;

// ---------- geometría (sin DOM: se prueba con node) --------------------------------------------
export const SIDEREAL = 360.98564736629 / 1440;          // grados de hora sidérea por minuto de reloj
/** Oblicuidad de la eclíptica en un día juliano. */
export const obliquity = (jd) => 23.4392911 - 0.0130042 * ((jd - 2451545) / 36525);
/** Hora sidérea local (ascensión recta del Medio Cielo) a partir de la longitud del MC. */
export const armcOf = (mc, eps) => norm(Math.atan2(sin(mc) * cos(eps), cos(mc)) / D);
export const mcOf = (armc, eps) => norm(Math.atan2(sin(armc), cos(armc) * cos(eps)) / D);
/** Eclíptica (longitud, latitud) → horizonte [Este, Norte, Arriba]. */
export function toLocal(lon, blat, armc, lat, eps) {
  const x = cos(blat) * cos(lon), y0 = cos(blat) * sin(lon), z0 = sin(blat);
  return eqToLocal(x, y0 * cos(eps) - z0 * sin(eps), y0 * sin(eps) + z0 * cos(eps), armc, lat);
}
/** Ecuatorial (vector) → horizonte. */
export function eqToLocal(x, y, z, armc, lat) {
  const c = x * cos(armc) + y * sin(armc), s = x * sin(armc) - y * cos(armc);
  return [-s, z * cos(lat) - c * sin(lat), z * sin(lat) + c * cos(lat)];
}
/** Ascendente: de los dos cruces de la eclíptica con el horizonte, el del lado Este. */
export function ascOf(armc, lat, eps) {
  const f = clamp(lat, -89.99, 89.99);
  const a = norm(Math.atan2(cos(armc), -(sin(armc) * cos(eps) + Math.tan(f * D) * sin(eps))) / D);
  return toLocal(a, 0, armc, f, eps)[0] >= 0 ? a : norm(a + 180);
}

export const decOf = (lon, eps) => Math.asin(clamp(sin(eps) * sin(lon), -1, 1)) / D;
/** Semiarco diurno (grados de giro entre el horizonte y el meridiano, por arriba) de una declinación. */
export const semiArc = (dec, lat) => Math.acos(clamp(-Math.tan(lat * D) * Math.tan(dec * D), -1, 1)) / D;
/** Placidus no existe cerca de los polos: ahí el motor usa Porfirio (el mismo límite que astro.py). */
export const houseSystem = (sys, lat) => ((sys === "P" || sys === "K") && Math.abs(lat) > 66 ? "O" : sys);
/** Las 12 cúspides, como las da el motor (se compara con Swiss Ephemeris en las pruebas). Sirve para animar entre un cálculo y otro. */
export function houseCusps(system, armc, lat, eps) {
  const sys = houseSystem(system, lat), asc = ascOf(armc, lat, eps), mc = mcOf(armc, eps), six = (c10, c11, c12, c1, c2, c3) => [c1, c2, c3, c10 + 180, c11 + 180, c12 + 180, c1 + 180, c2 + 180, c3 + 180, c10, c11, c12].map(norm);
  if (sys === "E") return Array.from({ length: 12 }, (_, i) => norm(asc + i * 30));
  if (sys === "W") return Array.from({ length: 12 }, (_, i) => norm(Math.floor(asc / 30) * 30 + i * 30));
  if (sys === "O") { const a = norm(asc - mc) / 3, b = norm(mc + 180 - asc) / 3; return six(mc, mc + a, mc + 2 * a, asc, asc + b, asc + 2 * b); }
  if (sys === "K") { const sa = semiArc(decOf(mc, eps), lat) / 3, at = (x) => ascOf(norm(armc + x), lat, eps); return six(mc, at(-2 * sa), at(-sa), asc, at(sa), at(2 * sa)); }
  if (sys === "P") {
    const cusp = (f, day) => {                          // el grado que ya recorrió esa parte de su semiarco
      let ra = armc + (day ? 90 * f : 180 - 90 * f), lon = 0;
      for (let i = 0; i < 60; i++) { lon = mcOf(norm(ra), eps); const sa = semiArc(decOf(lon, eps), lat), r2 = armc + (day ? sa * f : 180 - (180 - sa) * f), d = r2 - ra; ra += d * 0.85; if (Math.abs(d) < 1e-7) break; }
      return lon;
    };
    return six(mc, cusp(1 / 3, true), cusp(2 / 3, true), asc, cusp(2 / 3, false), cusp(1 / 3, false));
  }
  // Regiomontano y Campanus: planos que pasan por el Norte y el Sur del horizonte
  const plane = (E, U) => { const a = toLocal(0, 0, armc, lat, eps), b = toLocal(90, 0, armc, lat, eps), n = (v) => v[2] * E - v[0] * U; const l = norm(Math.atan2(-n(a), n(b)) / D), v = toLocal(l, 0, armc, lat, eps); return v[0] * E + v[2] * U >= 0 ? l : norm(l + 180); };
  const at = (i) => { if (sys === "C") return plane(cos(i * 30), sin(i * 30)); const r = armc + 90 - i * 30, v = eqToLocal(cos(r), sin(r), 0, armc, lat); return plane(v[0], v[2]); };
  return six(mc, at(2), at(1), asc, at(-1), at(-2));
}
/** Los límites entre casas como líneas del cielo del lugar (sin el horizonte ni el meridiano): [[Este, Norte, Arriba], …] por línea. */
export function houseLines(system, cusps, armc, lat, eps, reach = 86) {       // reach: hasta qué distancia del ecuador (o del aro) llegan
  const sys = houseSystem(system, lat), N = 40, out = [];
  if (sys === "K") return out;                            // Koch no divide el cielo con líneas: solo da los puntos del aro
  if (sys === "P") {                                      // cada punto está a 1/3 o 2/3 del camino entre el meridiano y el horizonte
    const lim = Math.min(reach, (90 - Math.abs(lat)) * 0.985);
    for (const day of [true, false]) for (const f of [-2 / 3, -1 / 3, 1 / 3, 2 / 3]) out.push(Array.from({ length: N + 1 }, (_, i) => { const dec = lim * Math.sin((i / N - 0.5) * Math.PI), sa = semiArc(dec, lat), ra = day ? sa * f : 180 + (180 - sa) * f; return eqToLocal(cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec), 0, lat); }));
    return out;
  }
  cusps.forEach((c, i) => {
    if (i % 3 === 0 && !["E", "W"].includes(sys)) return;
    if (sys === "R" || sys === "C") { const v = toLocal(c, 0, armc, lat, eps), n = Math.hypot(v[0], v[2]) || 1; out.push(Array.from({ length: N + 1 }, (_, j) => { const a = (j / N) * 180; return [sin(a) * v[0] / n, cos(a), sin(a) * v[2] / n]; })); }
    else out.push(Array.from({ length: N + 1 }, (_, j) => toLocal(c, -reach + (j / N) * 2 * reach, armc, lat, eps)));
  });
  return out;
}

// cámaras: matriz [derecha, arriba, hacia quien mira] ↔ cuaternión, para girar de una a otra por el camino más corto
function toQuat([r, u, t]) {
  const m = [r[0], r[1], r[2], u[0], u[1], u[2], t[0], t[1], t[2]], tr = m[0] + m[4] + m[8];
  let q;
  if (tr > 0) { const s = 2 * Math.sqrt(tr + 1); q = [s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]); q = [(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s]; }
  else if (m[4] > m[8]) { const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]); q = [(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s]; }
  else { const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]); q = [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]; }
  return q;
}
function fromQuat([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}
export function blendCam(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const p = toQuat(a); let q = toQuat(b), c = p.reduce((s, v, i) => s + v * q[i], 0);
  if (c < 0) { q = q.map((v) => -v); c = -c; }
  let k1 = 1 - t, k2 = t;
  if (c < 0.9995) { const o = Math.acos(c), s = Math.sin(o); k1 = Math.sin((1 - t) * o) / s; k2 = Math.sin(t * o) / s; }
  const r = p.map((v, i) => v * k1 + q[i] * k2), n = Math.hypot(...r);
  return fromQuat(r.map((v) => v / n));
}
/** Cámara desde afuera: `az` = desde qué lado se mira (0 = desde el Norte), `el` = altura. */
export function orbitCam(az, el) {
  const t = [sin(az) * cos(el), cos(az) * cos(el), sin(el)], r = [-cos(az), sin(az), 0];
  return [r, cross(t, r), t];
}
/** Cámara de la carta: de frente a la eclíptica, Ascendente a la izquierda, casas en sentido antihorario. */
export function chartCam(asc, armc, lat, eps) {
  const a = toLocal(asc, 0, armc, lat, eps), n = toLocal(0, 90, armc, lat, eps);
  return [mul(a, -1), mul(cross(n, a), -1), n];
}
/**
 * Cámara que sigue a la eclíptica: parte de la de la carta y se inclina para verla en tres dimensiones, desde un poco arriba del
 * horizonte, pero sin pasar de 55° (el aro queda siempre abierto). `dx`, `dy`: lo que se giró a mano.
 */
export function followCam([r, u, t], dx = 0, dy = 0) {
  const p = clamp(clamp(20 - Math.asin(clamp(t[2], -1, 1)) / D, -48, 55) + dy, -80, 80);
  const u1 = u.map((v, i) => v * cos(p) - t[i] * sin(p)), t1 = t.map((v, i) => v * cos(p) + u[i] * sin(p));
  return [r.map((v, i) => v * cos(dx) - t1[i] * sin(dx)), u1, t1.map((v, i) => v * cos(dx) + r[i] * sin(dx))];
}
/** Mirar desde el lugar hacia el acimut `az`: [x, y] en la pantalla (el horizonte es y = 0) y z = cuánto queda de frente (-1 = atrás). */
export function lookProject(v, az) {
  const z = v[0] * sin(az) + v[1] * cos(az), k = 2 / (1 + Math.max(z, -0.999));
  return [k * (v[0] * cos(az) - v[1] * sin(az)), k * v[2], z];
}
export const azOf = (v) => norm(Math.atan2(v[0], v[1]) / D);
export const altOf = (v) => Math.asin(clamp(v[2], -1, 1)) / D;
/** Reloj de pared + minutos, sobre el calendario. */
export function addMin(at, min) {
  const [y, m, d] = at.date.split("-").map(Number), [h, i] = at.time.split(":").map(Number);
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d); t.setUTCHours(h, i + Math.round(min), 0, 0);
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return { date: `${p(t.getUTCFullYear(), 4)}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`, time: `${p(t.getUTCHours())}:${p(t.getUTCMinutes())}` };
}

