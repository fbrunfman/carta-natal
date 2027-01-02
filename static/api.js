// Cliente de la API: cartas guardadas (en el servidor local, o en el navegador si es la versión pública) y cálculos.
import { localCharts } from "./local-charts.js";

const JSON_HEADERS = { "Content-Type": "application/json" };

// cuántos pedidos hay en camino: la app muestra una barrita de «cargando» arriba mientras haya alguno (evento carta:net)
let inflight = 0;
const net = (d) => { inflight += d; dispatchEvent(new CustomEvent("carta:net", { detail: inflight })); };

async function call(url, options) {
  net(1);
  try { return await callNow(url, options); } finally { net(-1); }
}
async function callNow(url, options) {
  const res = await fetch(url, options);
  let data = {};
  try { data = await res.json(); } catch { /* respuesta sin cuerpo */ }
  if (!res.ok) {
    throw Object.assign(new Error(data.error || "No se pudo completar la operación."),
      { status: res.status, retryAfter: Number(res.headers.get("Retry-After")) || 0 });
  }
  return data;
}

// ¿Es la versión alojada en internet? Lo dice el servidor. Allá las cartas guardadas viven en el navegador.
let cfg = null;
export async function config() {
  if (cfg) return cfg;
  try {
    const j = await (await fetch("/api/ping")).json();
    cfg = { public: !!j.public, sync: !!j.sync, images: !!j.images };
  } catch {
    return { public: false };       // sin servidor: no se recuerda, se vuelve a preguntar
  }
  return cfg;
}
export const isPublic = () => !!cfg?.public;
/** ¿Hay imágenes propias? Solo en la versión local (y con un servidor que ya las conozca). */
export const imagesOn = () => !!cfg?.images && !cfg?.public;

const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

const remote = {
  list: () => call("/api/charts"),
  create: (body) => call("/api/charts", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) }),
  update: (id, body) => call(`/api/charts/${id}`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(body) }),
  remove: (id) => call(`/api/charts/${id}`, { method: "DELETE" }),
  /** Cartas que llegan de otro dispositivo: con su id, notas y grupos (reemplaza o agrega). */
  put: (items) => call("/api/charts/put", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ items }) }).then((r) => r.charts),
  // un servidor de una versión anterior (abierto desde antes de las notas) no conoce esta ruta: se dice qué hacer
  setNotes: (id, notes) => call(`/api/charts/${id}/notes`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ notes }) })
    .catch((err) => {
      if (err.status !== 404 || /carta/i.test(err.message)) throw err;
      throw Object.assign(new Error("el servidor de la app es de una versión anterior. La nota queda guardada en esta ventana: cerrá todas las ventanas de Carta natal, esperá unos segundos y volvé a abrirla"), { status: 404, stale: true });
    }),

  /** Copia de seguridad: el mismo archivo que exporta la versión pública, así las cartas pasan de una a la otra. */
  async exportData() {
    const { charts } = await call("/api/charts");
    return { app: "carta-natal", version: 1, exported: stamp(), charts };
  },

  /** Suma las cartas de un archivo exportado; el servidor valida y se salta las que ya están. De a 50 por pedido. */
  async importData(obj) {
    const incoming = Array.isArray(obj) ? obj : obj?.charts;
    if (!Array.isArray(incoming)) throw new Error("Ese archivo no parece una exportación de cartas.");
    const total = { added: 0, skipped: 0, failed: 0 };
    for (let i = 0; i < incoming.length; i += 50) {
      const items = incoming.slice(i, i + 50);
      try {
        const r = await call("/api/charts/import", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ items }) });
        for (const k of Object.keys(total)) total[k] += r[k] || 0;
      } catch (err) {
        if (!i && err.status === 404) throw new Error("El servidor de la app es de una versión anterior. Cerrá la ventana de Carta natal, esperá unos segundos y volvé a abrirla.");
        if (!i) throw err;
        total.failed += incoming.length - i;      // ya se sumaron las anteriores: se cuenta lo que quedó afuera
        break;
      }
    }
    return total;
  },
};

const store = async () => ((await config()).public ? localCharts : remote);
// Cada cambio en las cartas avisa (`carta:changed`): la sincronización lo sube. Lo que escribe la propia sincronización
// (`put`, y `remove` con quiet) no avisa, para no volver a subir lo que acaba de bajar.
const changed = (r) => { dispatchEvent(new CustomEvent("carta:changed", { detail: "charts" })); return r; };
export const charts = {
  list: async () => (await store()).list(),
  create: async (body) => changed(await (await store()).create(body)),
  update: async (id, body) => changed(await (await store()).update(id, body)),
  remove: async (id, quiet = false) => { const r = await (await store()).remove(id); return quiet ? r : changed(r); },
  setNotes: async (id, notes) => changed(await (await store()).setNotes(id, notes)),
  put: async (items) => (await store()).put(items),
  exportData: async () => (await store()).exportData(),
  importData: async (obj) => changed(await (await store()).importData(obj)),
};

// Cálculos que viajan como JSON (los datos de nacimiento no van en la URL).
const post = (url, body) => call(url, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) });

// Un servidor local de una versión anterior (que seguía abierto al actualizar los archivos) no conoce la Luna:
// en vez de «No encontrado», se dice qué hacer. En la versión pública el servidor y la página se actualizan juntos.
const staleServer = (err) => {
  if (err.status !== 404 || isPublic()) throw err;
  throw Object.assign(new Error("El servidor de la app es de una versión anterior. Cerrá la ventana de Carta natal, esperá unos segundos y volvé a abrirla."), { status: 404 });
};

export const compute = {
  chart: async (natal) => {
    try {
      return await post("/api/chart", natal);
    } catch (err) {
      // Un servidor local de una versión anterior (que seguía abierto al actualizar los archivos) no conoce el
      // pedido POST: se pide como antes, por la URL. En la versión pública esa ruta no existe y no se usa.
      if (err.status !== 404 || isPublic()) throw err;
      const qs = new URLSearchParams({ name: natal.name, place: natal.place, date: natal.date, time: natal.time,
        lat: natal.lat, lon: natal.lon, tz: natal.tz, hsys: natal.hsys, node: natal.node });
      if (natal.offset !== undefined) qs.set("offset", natal.offset);
      return call(`/api/chart?${qs}`);
    }
  },
  transits: (natal, at) => post("/api/transits", { natal, at }),
  featured: (natal, at) => post("/api/featured", { natal, at }),
  upcoming: (natal, at, days) => post("/api/upcoming", { natal, at, days }),
  synastry: (a, b) => post("/api/synastry", { a, b }),
  moon: (tz) => post("/api/moon", { tz }).catch(staleServer),
  moonMonth: (year, month, tz) => post("/api/moon-calendar", { year, month, tz }).catch(staleServer),
  sunMoon: (from, years) => post("/api/sun-moon", { from, years }).catch(staleServer),
  calendar: (natal, start, months, scope) => post("/api/transit-calendar", { natal, start, months, scope }),
};

// Imágenes propias de cada carta: solo en la versión local; viven en la carpeta de datos de la Mac (no se sincronizan).
export const images = {
  list: () => call("/api/images").then((r) => r.images || []),
  create: (body) => call("/api/images", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) }),
  update: (id, body) => call(`/api/images/${id}`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(body) }),
  remove: (id) => call(`/api/images/${id}`, { method: "DELETE" }),
  removeChart: (chartId) => call(`/api/images/chart/${chartId}`, { method: "DELETE" }),
  url: (id, thumb = false) => `/api/images/${id}/${thumb ? "thumb" : "full"}`,
};
