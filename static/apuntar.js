// «Apuntar»: hacia dónde mira la parte de atrás del celular o del iPad, con sus sensores. No se manda ni se guarda nada.
// El giroscopio da los movimientos (rápido y sin saltos) y la brújula, dónde está el norte (lento, y con errores): se suman los dos.
const D = Math.PI / 180, { sin, cos, atan2, asin } = Math;
const norm = (a) => ((a % 360) + 360) % 360, diff = (a, b) => norm(a - b + 180) - 180;

// -- el norte magnético: cuánto se aparta del norte real en cada lugar (modelo WMM 2025 de la NOAA, dominio público, hasta el grado 8)
const N = 8;
const G = [-29352,-1411,-2557,2951,1649,1361,-2404,1244,454,895,800,56,-281,12,-233,369,187,-139,-142,21,64,64,77,-116,-41,15,-61,80,-77,-9,59,16,2,-11,14,23,11,-18,2,-22,17,15,-17,1], H = [0,4545,0,-3134,-815,0,-57,238,-550,0,279,-134,212,-376,0,45,220,-123,43,106,0,-18,17,49,-60,11,73,0,-49,-14,-1,23,-7,-25,-2,0,7,-13,11,-10,13,1,-5,4];
const GT = [12,9.7,-11.6,-5.2,-8,-1.3,-4.2,0.4,-15.6,-1.6,-2.4,-6,5.6,-7,0.6,1.4,0,0.6,2.2,0.9,-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9,-0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8,-0.1,0.2,0,0.5,-0.1,0.3,0.2,-0,0.2], HT = [0,-21.5,0,-27.7,-12.1,0,4,-0.3,-4.1,0,-1.1,4.1,1.6,-4.4,0,-0.5,2.2,0.4,1.7,1.9,0,0.3,-1.6,-0.4,0.9,0.7,0.9,0,0.6,0.5,-0.8,0,-1,0.6,-0.2,0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2];          // cuánto cambian por año
/** Declinación magnética en grados (al este, positiva). `year`: con decimales. */
export function declination(lat, lon, year = 2025) {
  const dt = Math.max(-5, Math.min(10, year - 2025)), f = Math.max(-89.9, Math.min(89.9, lat)) * D, e2 = 0.00669438, nu = 6378.137 / Math.sqrt(1 - e2 * sin(f) ** 2);
  const x = nu * cos(f), z = nu * (1 - e2) * sin(f), r = Math.hypot(x, z), c = z / r, s = x / r, ph = lon * D;        // de geodésicas a geocéntricas
  let X = 0, Y = 0, Z = 0, k = 0;
  const P = [[1]], dP = [[0]];                            // Legendre asociadas, semi-normalizadas de Schmidt; dP respecto de la colatitud
  for (let n = 1; n <= N; n++) {
    P[n] = []; dP[n] = [];
    for (let m = 0; m <= n; m++) {
      if (m === n) { const q = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n)); P[n][n] = q * s * P[n - 1][n - 1]; dP[n][n] = q * (s * dP[n - 1][n - 1] + c * P[n - 1][n - 1]); }
      else {
        const a = (2 * n - 1) / Math.sqrt(n * n - m * m), b = n - 2 >= m ? Math.sqrt((n - 1) ** 2 - m * m) / Math.sqrt(n * n - m * m) : 0;
        P[n][m] = a * c * P[n - 1][m] - (b ? b * P[n - 2][m] : 0); dP[n][m] = a * (c * dP[n - 1][m] - s * P[n - 1][m]) - (b ? b * dP[n - 2][m] : 0);
      }
      const g = G[k] + GT[k] * dt, h = H[k] + HT[k] * dt, u = (6371.2 / r) ** (n + 2), v = g * cos(m * ph) + h * sin(m * ph); k++;
      X += u * v * dP[n][m]; Y += u * m * (g * sin(m * ph) - h * cos(m * ph)) * P[n][m] / s; Z -= (n + 1) * u * v * P[n][m];
    }
  }
  const psi = Math.asin(c) - f;                           // (la vertical del elipsoide no es la del centro de la Tierra)
  return atan2(Y, X * cos(psi) - Z * sin(psi)) / D;
}

// -- hacia dónde mira
/** De los ángulos del aparato (W3C) a acimut y altura de la mirada (la parte de atrás) y del borde de arriba de la pantalla. */
export function aimOf(alpha, beta, gamma) {
  const a = alpha * D, b = beta * D, c = gamma * D;
  const look = [-(cos(a) * sin(c) + sin(a) * sin(b) * cos(c)), -(sin(a) * sin(c) - cos(a) * sin(b) * cos(c)), -cos(b) * cos(c)];
  const top = [-sin(a) * cos(b), cos(a) * cos(b), sin(b)];
  const az = (v) => norm(atan2(v[0], v[1]) / D), alt = (v) => asin(Math.max(-1, Math.min(1, v[2]))) / D;
  return { az: az(look), alt: alt(look), topAz: az(top), topAlt: alt(top) };
}
/** Junta giroscopio y brújula. `push(evento)` devuelve {az, alt, compass, bad} (acimut desde el norte magnético) o null. */
export function fuser() {
  let off = null, n = 0, abs = false;
  return (e) => {
    if (e.alpha === null || e.alpha === undefined || e.beta === null || e.gamma === null) return null;
    const p = aimOf(e.alpha, e.beta, e.gamma), h = e.webkitCompassHeading, ok = Number.isFinite(h) && !(e.webkitCompassAccuracy < 0);
    if (e.absolute === true && !Number.isFinite(h)) { abs = true; return { az: p.az, alt: p.alt, compass: true, bad: false }; }      // Android: ya viene desde el norte
    if (abs) return null;                                 // (llegan los dos eventos: vale el que tiene norte)
    if (ok && (off === null || p.alt < 25)) {             // iPhone y iPad: la brújula dice hacia dónde va el borde de arriba o, si está parado, la mirada
      const now = diff(h, Math.abs(p.topAlt) < 50 ? p.topAz : p.az);
      off = off === null ? now : norm(off + diff(now, off) * (n < 25 ? 0.2 : 0.02)); n++;
    }
    return { az: norm(p.az + (off ?? 0)), alt: p.alt, compass: off !== null, bad: Number.isFinite(h) && !ok };
  };
}

/** ¿Tiene sentido ofrecerlo? Un aparato que se toca y que tiene los sensores (solo existen en páginas seguras). */
export const canAim = () => typeof DeviceOrientationEvent !== "undefined" && isSecureContext &&
  (matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 1 && /Mac|iPad/.test(navigator.platform)));      // (el iPad con teclado dice que tiene mouse)
/** Prende los sensores: pide permiso si hace falta (tiene que venir de un toque). Devuelve cómo apagarlos, o tira "denied" | "none". */
export async function startAim(onAim) {
  let granted = true;
  if (typeof DeviceOrientationEvent.requestPermission === "function") try { granted = (await DeviceOrientationEvent.requestPermission()) === "granted"; } catch { granted = false; }
  const push = fuser(), KINDS = ["deviceorientationabsolute", "deviceorientation"];
  return new Promise((ok, no) => {
    let on = false;
    const hear = (e) => { const p = push(e); if (!p) return; if (!on) { on = true; clearTimeout(wait); ok(stop); } onAim(p); };
    const stop = () => { clearTimeout(wait); KINDS.forEach((k) => removeEventListener(k, hear)); };
    const wait = setTimeout(() => { stop(); no(new Error(granted ? "none" : "denied")); }, granted ? 2500 : 600);      // (sin permiso no llega nada)
    KINDS.forEach((k) => addEventListener(k, hear));
  });
}
