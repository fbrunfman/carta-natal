// «Eventos de hoy» (Inicio): los aspectos que se hacen exactos en el cielo, los cambios de signo, y a qué hora salen y se ponen el Sol, la
// Luna y los planetas que se ven. Sin DOM: recibe el cielo de unos pocos momentos (calculado por el motor, en Greenwich) y lo interpola;
// el lugar se aplica acá, así que no se manda al servidor.
import { BODY, SIGNS } from "./astro-data.js";
import { armcOf, obliquity, toLocal, altOf, SIDEREAL } from "./cielo3d-geo.js";

const D = Math.PI / 180, MIN = 60000;
const n180 = (x) => ((x + 540) % 360 + 360) % 360 - 180;
const RISE = { sun: -0.833, moon: 0.125 };              // altura del centro al asomar (refracción, borde y paralaje)
const ORDER = ["moon", "mercury", "venus", "sun", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const ANGLES = [["conjunction", 0], ["sextile", 60], ["square", 90], ["trine", 120], ["opposition", 180]];
const PHASE = { 0: "Luna nueva", 90: "Cuarto creciente", 180: "Luna llena", 270: "Cuarto menguante" };
const EYE = ["venus", "mars", "jupiter", "saturn"];

/** Posición de cada cuerpo en cualquier momento entre el primero y el último: cúbica con las posiciones y las velocidades. */
function track(skies) {
  const by = {};
  for (const id of ORDER) {
    let last = null;
    by[id] = skies.map((s) => { const b = s.bodies.find((x) => x.id === id), lon = last === null ? b.lon : last + n180(b.lon - last); last = lon; return { t: s.ms, lon, v: b.speed / 1440 / MIN, lat: b.blat || 0 }; });
  }
  return (id, ms) => {
    const P = by[id]; let i = 0; while (i < P.length - 2 && ms > P[i + 1].t) i++;
    const a = P[i], b = P[i + 1], h = b.t - a.t, u = (ms - a.t) / h, u2 = u * u, u3 = u2 * u;
    return { lon: (2 * u3 - 3 * u2 + 1) * a.lon + (u3 - 2 * u2 + u) * h * a.v + (3 * u2 - 2 * u3) * b.lon + (u3 - u2) * h * b.v,
      v: a.v + (b.v - a.v) * u, lat: a.lat + (b.lat - a.lat) * u };
  };
}
/** Los momentos en que f cambia de signo, entre a y b: [ms, 1 si sube | -1 si baja]. `jump`: más que eso es un salto, no un cruce. */
function crossings(f, a, b, step, jump = Infinity) {
  const out = [];
  for (let t = a, ft = f(a); t < b; t += step) {
    const e = Math.min(b, t + step), fe = f(e);
    if ((ft < 0) !== (fe < 0) && Math.abs(fe - ft) < jump) {
      let lo = t, hi = e; const up = fe > ft;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if ((f(m) < 0) === up) lo = m; else hi = m; }
      out.push([hi, up ? 1 : -1]);
    }
    ft = fe;
  }
  return out;
}

/**
 * @param skies [{ms, jd, mc, bodies}] en orden, que cubran de `from` a `to` · @param place {lat, lon}
 * @returns [{ms, kind: "aspect"|"phase"|"sign"|"turn"|"rise"|"set", id, other?, type?, text}] en orden
 */
export function eventsOf(skies, place, from, to) {
  const at = track(skies), out = [], add = (ms, e) => out.push({ ms: Math.round(ms), ...e });
  // aspectos exactos
  for (let i = 0; i < ORDER.length; i++) for (let j = i + 1; j < ORDER.length; j++) {
    const a = ORDER[i], b = ORDER[j], gap = (t) => at(a, t).lon - at(b, t).lon;
    for (const [type, ang] of ANGLES) for (const s of ang % 180 ? [1, -1] : [1]) {
      for (const [ms] of crossings((t) => n180(gap(t) - s * ang), from, to, 30 * MIN, 90)) {
        if (a === "moon" && b === "sun" && ang % 90 === 0) add(ms, { kind: "phase", id: "moon", other: b, type, text: PHASE[s < 0 ? 270 : ang] });
        else add(ms, { kind: "aspect", id: a, other: b, type, text: `${BODY[a].name} en ${{ conjunction: "conjunción", sextile: "sextil", square: "cuadratura", trine: "trígono", opposition: "oposición" }[type]} con ${BODY[b].name}` });
      }
    }
  }
  // cambios de signo, y los que empiezan a retroceder o vuelven a avanzar
  const the = (id) => (id === "moon" ? "La Luna" : id === "sun" ? "El Sol" : BODY[id].name);
  for (const id of ORDER) {
    for (const [ms, dir] of crossings((t) => n180(((at(id, t).lon % 30) + 30) % 30 - 15 < 0 ? ((at(id, t).lon % 30) + 30) % 30 : ((at(id, t).lon % 30) + 30) % 30 - 30), from, to, 30 * MIN, 5)) {
      const k = Math.floor((((at(id, ms + dir * 0).lon + dir * 0.01) % 360 + 360) % 360) / 30);
      add(ms, { kind: "sign", id, sign: k, text: `${the(id)} entra en ${SIGNS[k]}` });
    }
    if (id !== "moon" && id !== "sun") for (const [ms, dir] of crossings((t) => at(id, t).v, from, to, 60 * MIN)) add(ms, { kind: "turn", id, text: dir > 0 ? `${the(id)} vuelve a avanzar (directo)` : `${the(id)} empieza a retroceder` });
  }
  // salidas y puestas, desde el lugar
  const s0 = skies[0], eps = obliquity(s0.jd), armc0 = armcOf(s0.mc, eps) + place.lon;
  const alt = (id, t) => { const p = at(id, t); return altOf(toLocal(p.lon, p.lat, armc0 + (t - s0.ms) / MIN * SIDEREAL, place.lat, eps)) - (RISE[id] ?? -0.567); };
  for (const id of ["sun", "moon"]) for (const [ms, dir] of crossings((t) => alt(id, t), from, to, 10 * MIN)) add(ms, { kind: dir > 0 ? "rise" : "set", id, text: `${dir > 0 ? "Salida" : "Puesta"} ${id === "sun" ? "del Sol" : "de la Luna"}` });
  // de los planetas, solo las salidas de noche: es cuando se los puede empezar a ver
  for (const id of EYE) for (const [ms, dir] of crossings((t) => alt(id, t), from, to, 10 * MIN)) if (dir > 0 && alt("sun", ms) < -5) add(ms, { kind: "rise", id, text: `Salida de ${BODY[id].name}` });
  return out.sort((x, y) => x.ms - y.ms);
}
