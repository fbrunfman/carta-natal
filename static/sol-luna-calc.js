// Cuentas de «Sol y Luna», sin DOM (se prueban con node). Las posiciones salen del motor de la app (/api/sun-moon, cada
// medio día); acá se interpolan, se buscan aspectos exactos y se calcula qué hay sobre el horizonte.
import { norm, obliquity, toLocal, ascOf, mcOf, houseCusps, angDiff } from "./cielo3d-geo.js";

export const jdOf = (ms) => ms / 864e5 + 2440587.5;
export const msOf = (jd) => (jd - 2440587.5) * 864e5;

// Los ocho momentos del ciclo: elongación, nombre, cómo se pinta y orbe (el de la tabla de la app para Sol y Luna)
export const CYCLE = [
  { e: 0, name: "Conjunción", phase: "Luna nueva", cls: "conj", orb: 10, type: "conjunction" },
  { e: 60, name: "Sextil creciente", phase: "", cls: "soft", orb: 6, type: "sextile" },
  { e: 90, name: "Cuadratura creciente", phase: "Cuarto creciente", cls: "hard", orb: 10, type: "square" },
  { e: 120, name: "Trígono creciente", phase: "", cls: "soft", orb: 8, type: "trine" },
  { e: 180, name: "Oposición", phase: "Luna llena", cls: "hard", orb: 10, type: "opposition" },
  { e: 240, name: "Trígono menguante", phase: "", cls: "soft", orb: 8, type: "trine" },
  { e: 270, name: "Cuadratura menguante", phase: "Cuarto menguante", cls: "hard", orb: 10, type: "square" },
  { e: 300, name: "Sextil menguante", phase: "", cls: "soft", orb: 6, type: "sextile" },
];
export const SYNODIC = 29.530589, TROPICAL = 27.321582;

/** El aspecto activo para una elongación, o null. Si entran dos, gana el de menor orbe. */
export function aspectOf(e) {
  let best = null;
  for (const a of CYCLE) { const o = Math.abs(angDiff(e, a.e)); if (o <= a.orb && (!best || o < best.orb)) best = { ...a, orb: o }; }
  return best;
}
const SECTORS = ["Luna nueva", "Luna creciente", "Cuarto creciente", "Gibosa creciente", "Luna llena", "Gibosa menguante", "Cuarto menguante", "Luna menguante"];
export const phaseName = (e) => SECTORS[Math.floor(norm(e + 22.5) / 45)];
export const illum = (e) => (1 - Math.cos((e * Math.PI) / 180)) / 2;

/** Tabla de posiciones: junta los tramos que fueron llegando del servidor. */
export class Sky {
  constructor() { this.parts = []; }
  add(t) { this.parts.push({ ...t, end: t.jd0 + (t.sun.length - 1) * t.step }); }
  part(jd) { return this.parts.find((p) => jd >= p.jd0 + p.step * 1.5 && jd <= p.end - p.step * 1.5); }
  has(jd) { return !!this.part(jd); }
  hasYear(y) { return this.parts.some((p) => y >= p.from && y < p.from + p.years); }
  /** { sun, moon, lat } en grados, interpolando con los cuatro valores más cercanos. */
  at(jd) {
    const p = this.part(jd);
    if (!p) return null;
    const x = (jd - p.jd0) / p.step, i = Math.floor(x), u = x - i;
    const w = [-u * (u - 1) * (u - 2) / 6, (u + 1) * (u - 1) * (u - 2) / 2, -(u + 1) * u * (u - 2) / 2, (u + 1) * u * (u - 1) / 6];
    const ang = (a) => { const b = a[i] / 1e4; let s = 0; for (let k = 0; k < 4; k++) s += w[k] * angDiff(a[i - 1 + k] / 1e4, b); return norm(b + s); };
    let lat = 0;
    for (let k = 0; k < 4; k++) lat += w[k] * p.lat[i - 1 + k] / 1e4;
    return { sun: ang(p.sun), moon: ang(p.moon), lat };
  }
  elong(jd) { const q = this.at(jd); return q && norm(q.moon - q.sun); }
}

/** Instantes en que `f` (ángulo que siempre avanza) vale cada uno de `goals`, entre dos días julianos. */
export function crossings(f, goals, from, to, step = 0.5) {
  const out = [];
  let a = from, fa = f(a);
  while (a < to) {
    const b = Math.min(to, a + step), fb = f(b);
    if (fa == null || fb == null) return out;
    const d = norm(fb - fa);
    for (const g of goals) {
      const k = norm(g - fa);
      if (!(k > 0 && k <= d)) continue;
      let lo = a, hi = b;
      for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (angDiff(f(m), g) < 0) lo = m; else hi = m; }
      out.push({ jd: (lo + hi) / 2, goal: g });
    }
    a = b; fa = fb;
  }
  return out.sort((x, y) => x.jd - y.jd);
}

/** El próximo (dir = 1) o el anterior (dir = −1) momento en que `f` vuelve a valer `goal`; `period`, lo que tarda más o menos. */
export function nextReturn(f, goal, jd, dir, period) {
  const r = dir > 0 ? crossings(f, [goal], jd + period * 0.5, jd + period * 1.5) : crossings(f, [goal], jd - period * 1.5, jd - period * 0.5);
  return r.length ? (dir > 0 ? r[0] : r[r.length - 1]).jd : null;
}

/** El instante más cercano a `t0` en que la elongación vale `goal` (la Luna gana unos 12,19° por día), o null si falta la tabla. */
export function exactNear(sky, goal, t0) {
  let t = t0;
  for (let i = 0; i < 12; i++) { const e = sky.elong(t); if (e == null) return null; const d = angDiff(e, goal); t -= d / 12.19; if (Math.abs(d) < 1e-6) break; }
  return t;
}
/** Los aspectos del ciclo que rodean a una elongación: el último que pasó y el que viene. */
export function around(e) { let i = CYCLE.length - 1; while (CYCLE[i].e > e) i--; return [CYCLE[i], CYCLE[(i + 1) % CYCLE.length]]; }

// ---------- el lugar: horizonte, ángulos y casas ----------
/** Hora sidérea local en grados (longitud al este positiva). */
export const armc = (jd, lon) => norm(280.46061837 + 360.98564736629 * (jd - 2451545) + lon);
export function angles(jd, lat, lon) { const eps = obliquity(jd), a = armc(jd, lon); return { asc: ascOf(a, lat, eps), mc: mcOf(a, eps), armc: a, eps }; }
export const cuspsAt = (jd, lat, lon, sys = "P") => houseCusps(sys, armc(jd, lon), lat, obliquity(jd));
export const houseOf = (l, cusps) => { for (let i = 0; i < 12; i++) if (norm(l - cusps[i]) < norm(cusps[(i + 1) % 12] - cusps[i])) return i + 1; return 1; };

/** Altura en grados sobre el horizonte visible (con refracción y borde del disco; para la Luna, también su paralaje). */
export function altitude(sky, who, jd, lat, lon) {
  const q = sky.at(jd);
  if (!q) return null;
  const v = toLocal(who === "sun" ? q.sun : q.moon, who === "sun" ? 0 : q.lat, armc(jd, lon), lat, obliquity(jd));
  return Math.asin(Math.max(-1, Math.min(1, v[2]))) * 180 / Math.PI + (who === "sun" ? 0.833 : -0.125);
}
/** Tramos del día en que está arriba, en horas desde `jd0`, y la hora de salida y de puesta (null si ese día no hay). */
export function dayArc(sky, who, jd0, lat, lon, hours = 24) {
  const n = 144, spans = [];
  let p = altitude(sky, who, jd0, lat, lon), open = p >= 0 ? 0 : null, rise = null, set = null;
  for (let i = 1; i <= n; i++) {
    const q = altitude(sky, who, jd0 + (i / n) * hours / 24, lat, lon), t = ((i - 1 + p / (p - q)) / n) * hours;
    if (p < 0 && q >= 0) { rise = t; open = t; }
    if (p >= 0 && q < 0) { set = t; spans.push([open ?? 0, t]); open = null; }
    p = q;
  }
  if (open != null) spans.push([open, hours]);
  return { spans, rise, set };
}

/**
 * Busca momentos exactos del ciclo. `goals`: elongaciones; los demás filtros, null = cualquiera.
 * up: true = con la Luna sobre el horizonte, false = debajo.
 */
export function search(sky, { goals, from, to, moonSign = null, sunSign = null, house = null, up = null, lat, lon, sys }) {
  return crossings((j) => sky.elong(j), goals, from, to).map(({ jd, goal }) => {
    const q = sky.at(jd);
    return { jd, goal, sun: q.sun, moon: q.moon, house: houseOf(q.moon, cuspsAt(jd, lat, lon, sys)), up: altitude(sky, "moon", jd, lat, lon) >= 0 };
  }).filter((r) => (moonSign == null || Math.floor(r.moon / 30) === moonSign) && (sunSign == null || Math.floor(r.sun / 30) === sunSign) &&
    (house == null || r.house === house) && (up == null || r.up === up));
}

/**
 * El mes (hora local) como lo espera calendarHTML de moon.js: por día, la fase al mediodía, el signo en que termina y a qué
 * hora entra la Luna en otro; más las cuatro fases principales. `null` si falta la tabla de ese mes.
 */
export function monthOf(sky, y, m, tz = "") {
  const p2 = (n) => String(n).padStart(2, "0"), at = (d, h = 0) => jdOf(new Date(y, m - 1, d, h).getTime());
  const stamp = (jd) => { const d = new Date(Math.round(msOf(jd) / 6e4) * 6e4); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const n = new Date(y, m, 0).getDate(), a = at(1), b = at(n + 1);
  if (!sky.has(a) || !sky.has(b)) return null;
  const moonLon = (j) => sky.at(j)?.moon ?? null;
  const ing = crossings(moonLon, Array.from({ length: 12 }, (_, i) => i * 30), a, b).map((c) => ({ sign: c.goal / 30, s: stamp(c.jd) }));
  const KIND = { 0: ["new", "Luna nueva"], 90: ["first", "Cuarto creciente"], 180: ["full", "Luna llena"], 270: ["last", "Cuarto menguante"] };
  const days = Array.from({ length: n }, (_, i) => {
    const d = i + 1, e = sky.elong(at(d, 12)), x = ing.find((c) => +c.s.slice(8, 10) === d);
    return { day: d, sign: Math.floor(moonLon(at(d + 1) - 1 / 1440) / 30), ingress: x ? { sign: x.sign, time: x.s.slice(11) } : null, elong: e, illum: illum(e), name: phaseName(e) };
  });
  const phases = crossings((j) => sky.elong(j), [0, 90, 180, 270], a, b).map((c) => {
    const l = moonLon(c.jd), s = stamp(c.jd);
    return { kind: KIND[c.goal][0], name: KIND[c.goal][1], day: +s.slice(8, 10), local: s, sign: Math.floor(l / 30), deg: Math.floor(l % 30), min: Math.floor((l % 1) * 60), jd: c.jd };
  });
  return { year: y, month: m, tz, days, phases, first_weekday: (new Date(y, m - 1, 1).getDay() + 6) % 7 };
}
