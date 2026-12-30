// Cielo 3D: la esfera del cielo de la carta abierta, vista desde afuera, y su paso a la rueda de siempre.
//
// Coordenadas: el mundo es el horizonte del lugar, [Este, Norte, Arriba], con la esfera de radio 1. La cámara son tres vectores
// (derecha, arriba, hacia quien mira); pasar de la esfera a la carta es girarla hasta mirar de frente la eclíptica, desde su polo
// norte y con el Ascendente a la izquierda, mientras el anillo de signos se corre al lugar exacto de la rueda (#wheel).
// La vista «Horizonte» es el mismo cielo desde adentro: quien mira está en el centro (proyección estereográfica centrada en el
// horizonte, así el horizonte queda recto).
// El cálculo es del motor (astro.py). Acá solo se anima entre un cálculo y el siguiente: del Medio Cielo sale la hora sidérea, que
// avanza con el reloj, y de ella y la latitud salen los ángulos. Al soltar la hora se piden las posiciones exactas.
import { skyline, STEP as SKYLINE } from "./silueta.js";
import { SIGNS, ELEMENT, BODY, split, fmtPos, signHTML, esc } from "./astro-data.js";
import { BODY_SVG, SIGN_SVG } from "./glyphs.js";
import { spreadRing } from "./layout.js";
import { loadLand, landAt } from "./globe.js";
import { D, norm, sin, cos, clamp, lerp, ease, dot, mul, angDiff, decOf, SIDEREAL, obliquity, armcOf, mcOf, toLocal, eqToLocal, ascOf, semiArc, houseSystem, houseCusps, houseLines, blendCam, orbitCam, chartCam, followCam, lookProject, azOf, altOf, addMin } from "./cielo3d-geo.js";
import { STARS, GROUPS } from "./stars.js";
import { whatsUp, pointOf } from "./cielo-ahora.js";
import { canAim, startAim, declination } from "./apuntar.js";

// ---------- textos -----------------------------------------------------------------------------
const INFO = {
  ecliptic: ["Eclíptica", "El camino que el Sol recorre en un año. Los doce signos son doce tramos iguales de este aro. Está inclinado respecto del giro de la Tierra: por eso se bambolea al pasar el día."],
  horizon: ["Horizonte", "El plano donde estás parado. Separa lo que se ve (arriba) de lo que queda oculto bajo tus pies. Donde corta la eclíptica están el Ascendente y el Descendente."],
  meridian: ["Meridiano", "La línea que va de Norte a Sur pasando justo sobre tu cabeza. No se mueve mientras no te muevas. Donde corta la eclíptica están el Medio Cielo y el Fondo del Cielo."],
  planets: ["Planetas", "Dónde se ve cada uno. Van cerca de la eclíptica pero no justo sobre ella: la carta natal muestra su lugar a lo largo del aro y deja afuera esa distancia. El Sol se ve siempre."],
  houses: ["Casas", ""],
  equator: ["Ecuador celeste", "El ecuador de la Tierra, agrandado hasta el cielo. La eclíptica lo cruza en 0° de Aries y 0° de Libra: los equinoccios."],
  axis: ["Eje de la Tierra", "Alrededor de esta línea parece girar todo el cielo en un día. El polo que asoma está tan alto sobre el horizonte como tu latitud."],
  sunpath: ["Camino del Sol de hoy", "Lo que recorre el Sol en este día. La parte de arriba del horizonte es el día; la de abajo, la noche."],
  asc: ["Ascendente", "El punto de la eclíptica que está saliendo por el lado Este. Avanza un grado cada pocos minutos, por eso importa tanto la hora."],
  mc: ["Medio Cielo", "Donde la eclíptica cruza el meridiano por arriba. No es el cenit, el punto justo sobre tu cabeza: solo pueden coincidir entre los trópicos."],
  dsc: ["Descendente", "El punto de la eclíptica que se está poniendo por el lado Oeste. Está siempre opuesto al Ascendente."],
  ic: ["Fondo del Cielo", "Donde la eclíptica cruza el meridiano por abajo, bajo tus pies. Está siempre opuesto al Medio Cielo."],
};
const LAYERS = ["ecliptic", "horizon", "meridian", "planets", "houses", "equator", "axis", "sunpath"];
const HOUSES_INFO = {
  P: "Cada una es un tercio de lo que tarda un grado del cielo en ir del horizonte al meridiano, o del meridiano al horizonte. Las líneas marcan esos tercios.",
  K: "Se reparten según el tiempo que tarda en subir el grado del Medio Cielo. Este sistema da los puntos del aro, pero no líneas en el cielo.",
  O: "Cada cuarto de eclíptica, entre un ángulo y el siguiente, se parte en tres tramos iguales.",
  R: "El ecuador celeste se parte en doce tramos iguales, y desde ahí se trazan líneas hacia el Norte y el Sur del horizonte.",
  C: "El círculo que pasa por el Este, el cenit y el Oeste se parte en doce tramos iguales, y desde ahí se trazan líneas hacia el Norte y el Sur del horizonte.",
  E: "Doce tramos iguales de 30° contados desde el Ascendente.",
  W: "Cada casa es un signo entero, empezando por el del Ascendente.",
};
const SYS_NAME = { P: "Placidus", K: "Koch", O: "Porfirio", R: "Regiomontano", C: "Campanus", E: "Casas iguales", W: "Signos enteros" };
const ANGLES = ["asc", "mc", "dsc", "ic"];
const LABEL = { asc: "Asc", mc: "MC", dsc: "Dsc", ic: "IC" };
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const STORE = "carta:sky3d", HERE = "carta:here";
const DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIRS = [["N", 0, "Norte"], ["E", 90, "Este"], ["S", 180, "Sur"], ["O", 270, "Oeste"]];
const ROSE = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SO", 270: "O", 315: "NO" };
// color del cielo según la altura del Sol: [altura, arriba, junto al horizonte]
const SKY = [[-18, [5, 11, 22], [11, 24, 41]], [-12, [8, 20, 42], [30, 45, 78]], [-6, [19, 38, 74], [96, 88, 124]], [-0.8, [47, 84, 136], [205, 150, 128]], [6, [63, 125, 190], [186, 208, 220]], [20, [59, 130, 200], [178, 215, 240]]];
const LIGHT = "#EDF5FC", HOUSE = "#FFB08A", GOLD = "#F1D48A", CYAN = "#5FE0E4";
const FIELD_MAX = 250, FIELD_MAX_PHONE = 205;                                   // lo más abierto de «Horizonte»: entra toda la bóveda, del horizonte al cenit y más
const R1 = 270 / 310, RP = 251 / 310;                    // el anillo de signos y los planetas, con los radios de wheel.js
const EARTH = 0.2, DIST = 4.6;
const latText = (v) => (Math.abs(v) < 0.05 ? "0° (Ecuador)" : `${Math.abs(v).toFixed(1).replace(".", ",")}° ${v < 0 ? "S" : "N"}`);
const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

/**
 * hooks: get() → { chart, at: {date, time}, birth: {date, time}, place, wheel (el <svg>) }
 *        fetchAt(at) → carta calculada por el motor a esa hora (sin tocar la que está abierta)
 *        commit(at) → deja la carta abierta en esa hora («Mover la hora») y espera a que se redibuje
 *        fetchUTC(Date) → carta de ese instante en Greenwich (para «Ahora»: el lugar de quien mira no se manda)
 *        nearest(lat, lon) → nombre de una ciudad cercana, o ""
 *        onToggle(abierto)
 */
/* `home`: la misma vista «Horizonte» en el cuadro «Cielo de hoy» de Inicio: siempre «Ahora», sin esfera, capas ni guías, y sin
   necesitar una carta abierta (get() da el lugar de reserva en chart.input). Se maneja con startNow() y stopNow().
   `solo`: la página «Cielo 3D»: todas las herramientas, arranca en «Ahora» y puede cargar cualquier carta (hooks.pick(botón) abre la lista;
   al elegir una, loadChart(); hooks.openChart() la abre como carta). get() trae además `loaded` y `name`. */
export function createSky3d(box, hooks, { home: mini = false, solo = false } = {}) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
  const on = Object.fromEntries(LAYERS.map((k) => [k, (mini ? k === "meridian" ? false : undefined : saved.layers?.[k]) ?? ["ecliptic", "horizon", "meridian", "planets"].includes(k)]));
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let painted = 0, drag = null;
  // «Ahora»: el cielo de este momento donde está quien mira. `live`: la hora corre sola (hasta que se la mueve a mano)
  let epoch = "birth", live = false, here = null, starsNow = [];
  const readHere = () => { try { const h = JSON.parse(localStorage.getItem(HERE)); if (Number.isFinite(h?.lat) && Number.isFinite(h?.lon)) here = h; } catch { /* sin lugar guardado */ } };
  readHere();
  let open = false, busy = false, raf = 0, dirty = false, last = 0;
  let base = null, t = 0, lat = 0, latTo = null, home = 0, geoLon = 0, eps = 23.44;     // t = minutos desde el último cálculo
  let play = 0, settle = 0, seq = 0, sel = null, m = 0, veil = 1, target = null;          // m: 0 = esfera … 1 = carta
  const HOME_CAM = { az: 24, el: 20 };
  let cam = { ...HOME_CAM }, zoom = 1;                    // zoom de la esfera (el de «Horizonte» es look.zoom)
  // «Seguir la eclíptica»: la cámara va con el aro de signos (Ascendente a la izquierda) y lo que se mueve es el horizonte
  let followOn = saved.follow === true, follow = followOn ? 1 : 0, tilt = { x: 0, y: 0 };
  let hits = [], pal = null, earthImg = null, land = false;

  const html = `
    <canvas class="s3-cv" role="img" aria-label="Esfera del cielo"></canvas>
    <div class="s3-main">
      <div class="s3-view"><div class="s3-top"><div class="s3-seg" role="group" aria-label="Vista"><button type="button" data-view="sphere">Esfera</button><button type="button" data-view="horizon">Horizonte</button></div>
        <div class="s3-seg s3-rose" role="group" aria-label="Hacia dónde mirar" hidden>${DIRS.map(([c, a, n]) => `<button type="button" data-az="${a}" aria-label="Mirar al ${n}" title="Mirar al ${n}">${c}</button>`).join("")}</div>
        <button type="button" class="s3-follow" aria-pressed="false" title="La cámara acompaña al aro de signos: se ve siempre abierto, con el Ascendente a la izquierda">${ic('<ellipse cx="12" cy="12" rx="9" ry="5"/><circle cx="12" cy="12" r="1.8"/><path d="M3 5V3h2M21 5V3h-2M3 19v2h2M21 19v2h-2"/>')}<span>Seguir la eclíptica</span></button><button type="button" class="s3-tgo s3-spin" title="El aro de signos da una vuelta entera y deja su rastro" hidden></button></div><div class="s3-zoom" role="group" aria-label="Zoom"><button type="button" class="s3-ib" data-zoom="1" aria-label="Acercar" title="Acercar">${ic('<path d="M12 5v14M5 12h14"/>')}</button><button type="button" class="s3-ib" data-zoom="-1" aria-label="Alejar" title="Alejar">${ic('<path d="M5 12h14"/>')}</button></div><p class="s3-step" aria-live="polite"></p>
        <p class="s3-tcap" aria-live="polite"></p><button type="button" class="s3-tgo s3-aim" aria-pressed="false" title="Levantá el aparato: se ve el cielo que tenés detrás de la pantalla" hidden>${ic('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>')}<b>Apuntar</b></button></div>
      <div class="s3-bar">
        <button type="button" class="s3-ib" data-play="-1" aria-label="Retroceder el tiempo" title="Retroceder el tiempo" aria-pressed="false"></button>
        <button type="button" class="s3-ib s3-go" data-play="1" aria-label="Avanzar el tiempo" title="Avanzar el tiempo" aria-pressed="false"></button>
        <output class="s3-clock"></output>
        <input type="range" class="s3-time" min="0" max="1439" step="1" aria-label="Hora del día">
        <select class="s3-speed" aria-label="Velocidad"><option value="4">Lento</option><option value="20" selected>Normal</option><option value="60">Rápido</option></select>
      </div>
    </div>
    <aside class="s3-panel" aria-label="Cielo 3D">
      <header><div><h3 class="s3-place"></h3><p class="s3-when"></p></div>
        <button type="button" class="s3-ib s3-x" aria-label="Cerrar Cielo 3D" title="Volver a la carta">${ic('<path d="M6 6l12 12M18 6 6 18"/>')}</button></header>
      <div class="s3-seg s3-epoch" role="group" aria-label="Qué cielo"><button type="button" data-epoch="birth">Nacimiento</button><button type="button" data-epoch="now">Ahora</button></div>
      <p class="s3-loc" role="status" hidden></p>
      <button type="button" class="s3-reset" hidden></button>
      <div class="s3-tabs" role="tablist"><button type="button" role="tab" id="s3tab-ver" aria-controls="s3-ver" aria-selected="false" tabindex="-1" hidden>Qué se ve</button><button type="button" role="tab" id="s3tab-capas" aria-controls="s3-capas" aria-selected="true">Capas</button><button type="button" role="tab" id="s3tab-ang" aria-controls="s3-ang" aria-selected="false" tabindex="-1">Ángulos</button><button type="button" role="tab" id="s3tab-guia" aria-controls="s3-guia" aria-selected="false" tabindex="-1">Guía</button></div>
      <div class="s3-scroll">
        <div id="s3-ver" role="tabpanel" aria-labelledby="s3tab-ver" hidden></div>
        <div id="s3-capas" role="tabpanel" aria-labelledby="s3tab-capas">${LAYERS.map((k) => `<div class="s3-row"><button type="button" class="s3-name" data-sel="${k}" aria-pressed="false"><i class="s3-k s3-k-${k}"></i>${INFO[k][0]}</button><button type="button" class="s3-sw" role="switch" data-layer="${k}" aria-label="Mostrar: ${INFO[k][0]}"></button></div>`).join("")}</div>
        <div id="s3-ang" role="tabpanel" aria-labelledby="s3tab-ang" hidden>${ANGLES.map((k) => `<div class="s3-row"><button type="button" class="s3-name" data-sel="${k}" aria-pressed="false">${INFO[k][0]}</button><span class="s3-val" data-val="${k}"></span></div>`).join("")}</div>
        <div id="s3-guia" role="tabpanel" aria-labelledby="s3tab-guia" hidden><div class="s3-guides" role="group" aria-label="Elegir la guía"><button type="button" data-guide="asc">El Ascendente</button><button type="button" data-guide="houses">Las casas</button></div><p class="s3-count"></p><h4></h4><p class="s3-gtext" aria-live="polite"></p><p class="s3-gfact" aria-live="polite"></p>
          <div class="s3-gnav"><button type="button" data-g="-1">Anterior</button><button type="button" data-g="1">Siguiente</button></div></div>
        <p class="s3-info" aria-live="polite"></p>
        <div class="s3-lat"><label for="s3lat">Latitud</label><output class="s3-latv"></output>
          <input type="range" id="s3lat" min="-90" max="90" step="0.1"><div class="s3-quick"></div>
          <p class="s3-explore" hidden>Estás explorando otra latitud: este cielo no es el de la carta.</p></div>
        <div class="s3-asc"><span class="s3-ascg"></span><div><small>Ascendente</small><strong></strong></div></div>
      </div>
      <button type="button" class="s3-chart">Ver carta natal <span aria-hidden="true">→</span></button>
    </aside>`;
  const PX = mini ? "h3" : solo ? "p3" : "s3";           // (cada una con sus id)
  box.innerHTML = html.replace(/ (id|for|aria-controls|aria-labelledby)="s3/g, ` $1="${PX}`);
  // vista: 0 = la esfera desde afuera … 1 = desde el lugar; `look`: hacia dónde se mira, cuánto se levanta la vista y el zoom
  let view = "sphere", dive = 0, look = { az: 90, up: 0, zoom: 1 }, lookTo = null, guide = -1, guideT = 0, guideRun = 0, guideId = "asc", track = null, hadHouses = false;
  const q = (s) => box.querySelector(s.replaceAll("#s3", `#${PX}`)), qa = (s) => [...box.querySelectorAll(s)];
  const cv = q(".s3-cv"), g = cv.getContext("2d"), timeIn = q(".s3-time"), latIn = q("#s3lat");
  const IC_PLAY = ic('<path d="M8 5.5v13l10.5-6.5Z" fill="currentColor"/>'), IC_BACK = ic('<path d="M16 5.5v13L5.5 12Z" fill="currentColor"/>'), IC_PAUSE = ic('<path d="M8.5 6v12M15.5 6v12" stroke-width="3"/>');

  // ---------- estado del cielo ----------
  const at = () => addMin(base.at, t);
  const armcNow = () => norm(base.armc + t * SIDEREAL);
  function setBase(chart, when) {
    eps = obliquity(chart.time.jd);
    base = { chart, at: { ...when }, armc: armcOf(chart.angles.mc, eps) };
    const sp = spreadRing(chart.bodies.map((b) => ({ id: b.id, lon: b.lon })), 7);
    if (epoch === "now") base.armc = norm(base.armc + geoLon);        // el motor dio el cielo de Greenwich: se gira hasta acá
    const shift = (chart.time.jd - 2451545) / 365.25 * 0.0139697;      // precesión desde J2000
    starsNow = [...STARS, ...GROUPS].map((st) => {
      const x = cos(st.dec) * cos(st.ra), y = cos(st.dec) * sin(st.ra), z = sin(st.dec), y1 = y * cos(23.4393) + z * sin(23.4393), z1 = z * cos(23.4393) - y * sin(23.4393);
      const X = x * cos(shift) - y1 * sin(shift), Y = x * sin(shift) + y1 * cos(shift);
      return { v: [X, Y * cos(eps) - z1 * sin(eps), Y * sin(eps) + z1 * cos(eps)], mag: st.mag ?? 9, name: st.name, group: st.mag === undefined };
    });
    base.off = Object.fromEntries(chart.bodies.map((b) => [b.id, angDiff(sp[b.id], b.lon)]));
  }
  function sky() {
    const armc = armcNow(), exact = epoch === "birth" && Math.abs(t) < 0.5 && Math.abs(lat - home) < 0.01;
    const asc = exact ? base.chart.angles.asc : ascOf(armc, lat, eps), mc = exact ? base.chart.angles.mc : mcOf(armc, eps);
    const own = base.chart.houses.system, sys = houseSystem(guideId === "houses" && guide >= 0 ? "P" : own, lat);
    const cusps = exact && sys === own ? base.chart.houses.cusps : houseCusps(sys, armc, lat, eps);
    return { armc, asc, mc, sys, cusps, dsc: norm(asc + 180), ic: norm(mc + 180), bodies: base.chart.bodies.map((b) => ({ ...b, lon: norm(b.lon + (b.speed || 0) * t / 1440) })) };
  }
  /** Líneas entre casas. Las de Placidus dependen solo de la latitud: quedan quietas en el cielo mientras los signos las cruzan. */
  let linesKey = "", linesNow = [];
  function linesOf(k, reach) {
    const key = k.sys === "P" ? `P${reach}|${lat.toFixed(3)}` : `${k.sys}${reach}|${lat.toFixed(3)}|${k.armc.toFixed(4)}`;
    if (key !== linesKey) { linesKey = key; linesNow = houseLines(k.sys, k.cusps, k.armc, lat, eps, reach); }
    return linesNow;
  }
  const houseMid = (k, i) => k.cusps[i] + (norm(k.cusps[(i + 1) % 12] - k.cusps[i]) || 360) / 2;
  const dateOf = (w) => { const [y, mo, d] = w.date.split("-").map(Number), [h, i] = w.time.split(":").map(Number); return new Date(y, mo - 1, d, h, i); };
  const wallOf = (d) => { const p = (n) => String(n).padStart(2, "0"); return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` }; };
  /** Al soltar la hora: las posiciones exactas del motor (mientras se mueve, los planetas avanzan con su velocidad). */
  function settleSoon() {
    clearTimeout(settle);
    const my = ++seq;
    settle = setTimeout(async () => {
      if (!open || play || turn || guide === 1 || Math.round(t) === 0) return;
      const when = at();
      try {
        const c = await (epoch === "now" ? hooks.fetchUTC(dateOf(when)) : hooks.fetchAt(when));
        if (my !== seq || !open || play) return;
        const now = Math.round(t), was = base.at;
        setBase(c, when);
        t = now - minutesBetween(was, when);
        need();
      } catch { /* sin servidor: queda la cuenta de acá, que alcanza para mirar */ }
    }, 450);
  }
  const ms = (w) => { const [y, mo, d] = w.date.split("-").map(Number), [h, i] = w.time.split(":").map(Number); const x = new Date(0); x.setUTCFullYear(y, mo - 1, d); x.setUTCHours(h, i); return x.getTime(); };
  // ---------- «Apuntar»: el horizonte sigue al celular o al iPad (apuntar.js) ----------
  // aim2: { stop, dec: declinación, fix: lo corregido arrastrando, raw: lo último que dijeron los sensores, rel: sin brújula, desde dónde se mira }
  let aim2 = null, aimRun = 0, aimMsg = 0;
  function aimSay(msg) { clearTimeout(aimMsg); setText(q(".s3-tcap"), msg); aimMsg = setTimeout(() => { if (!aim2) paintTurn(); }, 6000); }
  async function aimStart() {
    if (busy || aim2) return;
    const my = ++aimRun;
    let first = null; const got = (a) => { if (aim2) { aim2.raw = a; if (!raf) need(); } else first = a; };
    let stop;
    try { stop = await startAim(got); }
    catch (e) { if (my === aimRun && open) aimSay(e.message === "denied" ? "No hay permiso para usar los sensores. Cerrá esta pestaña, volvé a abrir la app y tocá «Permitir»." : "Este aparato no tiene los sensores para apuntar."); return; }
    if (my !== aimRun || !open || view !== "horizon") { stop(); return; }
    const y = new Date(); clearTimeout(aimMsg); lookTo = null;
    aim2 = { stop, dec: declination(spotNow().lat, spotNow().lon, y.getFullYear() + y.getMonth() / 12), fix: 0, raw: first, rel: null, since: performance.now() };
    q(".s3-aim").setAttribute("aria-pressed", "true"); need();
  }
  function aimStop() {
    aimRun++;
    if (!aim2) return;
    aim2.stop(); aim2 = null; clearTimeout(aimMsg);
    q(".s3-aim").setAttribute("aria-pressed", "false"); paintTurn(); need();
  }
  /** El acimut (desde el norte real) y la altura a los que se apunta. */
  function aimed() {
    const a = aim2.raw;
    if (a.compass) return { az: norm(a.az + aim2.dec + aim2.fix), alt: a.alt };
    aim2.rel ??= look.az - a.az;                          // sin brújula: arranca hacia donde se estaba mirando
    return { az: norm(a.az + aim2.rel + aim2.fix), alt: a.alt };
  }
  /** Lleva la vista hacia ahí, sin temblores: el centro del cuadro es el punto al que se apunta. */
  function aimStep(dt) {
    if (!aim2?.raw) return;
    const p = aimed(), P = place(), up = clamp((P.y - P.horizon) / lens(P).s + 2 * Math.tan(clamp(p.alt, -50, 88) * D / 2), -1.6, 3), u = 1 - Math.exp(-dt * 11);
    const da = Math.abs(p.alt) > 84 ? 0 : angDiff(p.az, look.az), du = up - look.up;       // (mirando casi derecho arriba, la dirección no dice nada)
    if (Math.abs(da) > 0.03 || Math.abs(du) > 0.0005) { look.az = norm(look.az + da * u); look.up += du * u; dirty = true; }
  }
  /** Qué hay en el centro: lo más cercano, a menos de 7°; si no, el signo por el que pasa la eclíptica ahí. */
  function aimText() {
    if (!aim2?.raw) return "";
    if (aim2.raw.bad) return "La brújula no está segura: mové el aparato haciendo un ocho.";
    const p = aimed(), k = sky(), v = [cos(p.alt) * sin(p.az), cos(p.alt) * cos(p.az), sin(p.alt)];
    let best = null, bd = cos(7), sg = null, sd = cos(9);
    for (const b of k.bodies) { const c = dot(v, toLocal(b.lon, b.blat || 0, k.armc, lat, eps)); if (BODY[b.id] && b.id !== "node" && c > bd) { bd = c; best = BODY[b.id].name; } }
    for (let l = 0; l < 360; l += 2) { const c = dot(v, toLocal(l, 0, k.armc, lat, eps)); if (c > sd) { sd = c; sg = SIGNS[Math.floor(l / 30)]; } }
    const what = [best, sg && (best ? `en ${sg}` : sg)].filter(Boolean).join(" ");
    const where = `${pointOf(p.az)}, ${p.alt < -1 ? "abajo del horizonte" : `a ${Math.max(0, Math.round(p.alt))}°`}`;
    if (!what && performance.now() - aim2.since < 9000) return aim2.raw.compass ? "Si no coincide con el cielo real, arrastrá para alinearlo." : "Sin brújula: arrastrá hasta que coincida con el cielo real.";
    return what ? `${what} · ${where}` : where;
  }

  // ---------- «Ver el giro de un día»: la cámara quieta, y el aro de signos deja su rastro, una línea por hora ----------
  const TURN = 360 / SIDEREAL, TURN_RATE = 60;             // una vuelta del cielo, en minutos de reloj; y cuántos pasan por segundo
  let turn = null;                                        // { t0, armc: dónde arrancó, keep: lo que había antes, follow, live }
  const swept = () => clamp(t - turn.t0, 0, TURN);
  const TURN_TXT = [[0, "El aro de signos gira con todo el cielo: una vuelta por día."],
    [0.3, "Va inclinado 23° respecto del ecuador: por eso se bambolea."],
    [0.62, "0° de Cáncer dibuja el borde norte de la franja; 0° de Capricornio, el sur."],
    [1, "Esta es la franja que barre en un día. Arrastrala para girarla."]];
  function paintTurn() {
    if (mini) return;
    const b = q(".s3-spin"); b.hidden = view !== "sphere" || guide >= 0; b.setAttribute("aria-pressed", String(!!turn));
    const w = turn ? `Salir<span> del giro</span>` : `Ver <span>el </span>giro<span> de un día</span>`; if (b.dataset.w !== w) { b.dataset.w = w; b.innerHTML = w; }
    let c = ""; if (turn) { const u = swept() / TURN + 1e-6; for (const [a, x] of TURN_TXT) if (u >= a) c = x; }
    if (!aim2) setText(q(".s3-tcap"), c);
    box.classList.toggle("s3-hz", view === "horizon");
    const a = q(".s3-aim"); a.hidden = view !== "horizon" || guide >= 0 || !canAim();
  }
  function startTurn() {
    if (busy || turn || !base) return;
    if (guide >= 0) selectTab(q("#s3tab-capas"));
    if (play) { play = 0; }
    clearTimeout(settle); seq++; latTo = null; sel = null; paintSel();
    turn = { t0: t, armc: armcNow(), keep: { ...on }, follow: followOn, live };
    live = false; followOn = false; tilt = { x: 0, y: 0 };
    Object.assign(on, { ecliptic: true, horizon: true, equator: true, axis: true, meridian: false, planets: false, houses: false, sunpath: false });
    paintLayers(); paintFollow(); spot = null;             // (la esfera se achica un poco: abajo va el texto)
    if (still()) t = turn.t0 + TURN; else play = 1;
    paintPlay(); paintTurn(); paint(); need();
  }
  /** Sale del giro: vuelven las capas, la cámara y la hora que había. */
  function endTurn() {
    if (!turn) return;
    const was = turn; turn = null; play = 0;
    Object.assign(on, was.keep); followOn = was.follow; live = was.live;
    t = live && epoch === "now" ? sinceBase() : was.t0;
    spot = null; paintLayers(); paintFollow(); paintPlay(); paintTurn(); paint(); need();
  }
  const minutesBetween = (a, b) => (ms(b) - ms(a)) / 60000;

  // ---------- colores: los de la app y los de la rueda ----------
  const probe = document.createElement("canvas"); probe.width = probe.height = 1;
  const pg = probe.getContext("2d", { willReadFrequently: true });
  const rgb = (css, under) => {
    pg.globalAlpha = 1; pg.fillStyle = under ? css3(under) : "#000"; pg.fillRect(0, 0, 1, 1); pg.fillStyle = css; pg.fillRect(0, 0, 1, 1);
    return [...pg.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const css3 = (c) => `rgb(${c.map(Math.round).join(",")})`;
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  function colors() {
    const cs = getComputedStyle(box), v = (n) => cs.getPropertyValue(n).trim();
    const w = hooks.get().wheel, bg = rgb(v("--bg"));
    const el = (cls) => { const e = w.querySelector(cls), c = e && getComputedStyle(e).fill; return rgb(c && c !== "none" ? c : v("--ring-bg"), bg); };
    const signs = ELEMENT.map((e) => el(`.sg-${e}`));
    const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    pal = {
      bg, ink: rgb(v("--ink")), ink2: rgb(v("--ink-2")), dark: lum(bg) < 110, signs, glyph: signs.map((c) => (lum(c) < 140 ? rgb(v("--ring-ink")) : rgb(v("--ink")))),
      horizon: rgb(v("--s3-horizon")), meridian: rgb(v("--s3-meridian")), eq: rgb(v("--s3-equator")), house: rgb(v("--s3-houses")), sun: rgb(v("--s3-sun")), font: cs.fontFamily, body: {},
    };
    const s = document.createElement("i"); box.append(s);
    for (const id of Object.keys(BODY_SVG)) { s.className = `pb-${id}`; const c = getComputedStyle(s); pal.body[id] = [c.getPropertyValue("--pb-bg").trim() || "#D5DBE0", c.getPropertyValue("--pb-fg").trim() || "#222"]; }
    s.remove();
  }

  // ---------- dibujo ----------
  // símbolos: los mismos vectores de la rueda (glyphs.js), como Path2D
  const paths = new Map();
  function glyphPath(svg) {
    if (paths.has(svg)) return paths.get(svg);
    const line = new Path2D(), fill = new Path2D();
    for (const [, tag, attrs] of svg.matchAll(/<(path|circle)\b([^>]*)\/>/g)) {
      const a = (n) => (new RegExp(`\\b${n}="([^"]*)"`).exec(attrs) || [])[1];
      const to = a("fill") === "currentColor" ? fill : line;
      if (tag === "path") to.addPath(new Path2D(a("d")));
      else { const c = new Path2D(); c.arc(+a("cx"), +a("cy"), +a("r"), 0, 7); to.addPath(c); }
    }
    paths.set(svg, { line, fill });
    return paths.get(svg);
  }
  function glyph(svg, x, y, size, color, w = 1.9) {
    const k = size / 24, p = glyphPath(svg);
    g.save(); g.translate(x - size / 2, y - size / 2); g.scale(k, k);
    g.strokeStyle = g.fillStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = "round";
    g.stroke(p.line); g.fill(p.fill); g.restore();
  }

  /**
   * La Tierra, punto por punto, con el lugar arriba (quien mira está parado sobre ella) y la luz del Sol. El mapa y las normales
   * se arman solo cuando cambia la cámara o la latitud; con el tiempo en marcha, en cada cuadro solo cambia la luz.
   */
  let globe = null;
  function drawEarth(M, S, sun) {
    const n = dive > 0 ? 300 : Math.max(24, Math.min(moving() ? 84 : 150, Math.round(2 * EARTH * S)));
    const key = [n, lat.toFixed(2), land, ...M[0], ...M[2]].map((v) => (typeof v === "number" ? v.toFixed(3) : v)).join();
    if (!globe || globe.n !== n) {
      const c = document.createElement("canvas"); c.width = c.height = n;
      const cx = c.getContext("2d");
      globe = { n, c, cx, im: cx.createImageData(n, n), nor: new Float32Array(n * n * 3), col: new Float32Array(n * n * 3), key: "" };
      earthImg = c;
    }
    const { im, nor, col } = globe, d = im.data, h = n / 2;
    if (globe.key !== key) {
      globe.key = key;
      const sl = sin(lat), cl = cos(lat), [r, u, w] = M;
      for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
        const x = (i + 0.5 - h) / (h - 0.6), y = (h - j - 0.5) / (h - 0.6), rr = x * x + y * y;
        if (rr > 1.04) { d[k * 4 + 3] = 0; continue; }
        const z = Math.sqrt(Math.max(0, 1 - rr)), k3 = k * 3;
        const E = x * r[0] + y * u[0] + z * w[0], N = x * r[1] + y * u[1] + z * w[1], U = x * r[2] + y * u[2] + z * w[2];
        const la = Math.asin(Math.min(1, Math.max(-1, N * cl + U * sl))) / D, lo = geoLon + Math.atan2(E, U * cl - N * sl) / D, al = Math.abs(la);
        const l = land ? landAt(lo, la) : 0, ice = al > 74 ? 0.5 : 0, q2 = al < 90 / h ? 0.35 : 0, edge = 0.72 + 0.28 * z;
        const c1 = 38 + 70 * l, c2 = 96 + 54 * l, c3 = 158 - 62 * l;
        const i1 = c1 + (235 - c1) * ice, i2 = c2 + (235 - c2) * ice, i3 = c3 + (235 - c3) * ice;
        col[k3] = (i1 + (245 - i1) * q2) * edge; col[k3 + 1] = (i2 + (240 - i2) * q2) * edge; col[k3 + 2] = (i3 + (215 - i3) * q2) * edge;
        nor[k3] = E * 3; nor[k3 + 1] = N * 3; nor[k3 + 2] = U * 3;
        d[k * 4 + 3] = 255 * Math.min(1, Math.max(0, (1.04 - rr) * 14));
      }
    }
    const [a, b, c] = sun;
    for (let k = 0, k3 = 0, k4 = 0; k < n * n; k++, k3 += 3, k4 += 4) {
      if (!d[k4 + 3]) continue;
      let q3 = nor[k3] * a + nor[k3 + 1] * b + nor[k3 + 2] * c + 0.45;
      q3 = q3 < 0 ? 0.3 : q3 > 1 ? 1 : 0.3 + 0.7 * q3;
      d[k4] = col[k3] * q3; d[k4 + 1] = col[k3 + 1] * q3; d[k4 + 2] = col[k3 + 2] * q3;
    }
    globe.cx.putImageData(im, 0, 0);
  }
  /** ¿La cámara está cambiando en cada cuadro? (ahí la Tierra se dibuja con menos puntos) */
  const moving = () => !!drag || busy || latTo !== null || (follow > 0 && (play !== 0 || follow < 1)) || (followOn ? follow < 1 : follow > 0);

  let spot = null;                                       // (medir obliga al navegador a recalcular la página: se hace una vez por tamaño)
  function place() {                                     // dónde va la esfera: el centro de .s3-view
    if (spot) return spot;
    const b = box.getBoundingClientRect(), v = q(".s3-view").getBoundingClientRect();
    const mn = q(".s3-main").getBoundingClientRect();
    const cap = turn ? 42 : 0;
    return spot = { VW: mn.width, VH: mn.height, horizon: v.top - b.top + v.height * (mini ? 0.88 : 0.76), W: box.clientWidth, H: mini ? mn.height : box.clientHeight, x: v.left - b.left + v.width / 2, y: v.top - b.top + (v.height - cap) / 2 + 2, S: Math.max(70, Math.min(v.width - 84, v.height - 70 - cap) / 2) };
  }
  /** Dónde está la rueda en la pantalla (con el zoom y el tamaño que tenga): centro y radio del zodíaco. */
  function wheelAt() {
    const b = box.getBoundingClientRect(), c = hooks.get().wheel.getScreenCTM();
    return { x: c.e - b.left, y: c.f - b.top, S: 310 * c.a };
  }

  function draw() {
    if (!base) return;
    const P0 = place(), { W, H } = P0, dpr = Math.min(2, devicePixelRatio || 1);
    if (!W) { spot = null; return; }
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); if (mini) cv.style.height = `${H}px`; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
    g.fillStyle = css3(pal.bg); g.fillRect(0, 0, W, H);
    if (dive >= 0.5) { drawHorizon(P0, W, H); return; }
    const zoomIn = 1 + 7 * (dive * 2) ** 3;                // al entrar en Horizonte, la cámara se acerca a la Tierra
    const k = sky(), P1 = target || P0;
    const e = ease(m), S = lerp(P0.S * zoom, P1.S, e) * zoomIn, cx = lerp(P0.x, P1.x, e), cy = lerp(P0.y, P1.y, e) + (zoomIn - 1) * P0.S * zoom * EARTH, persp = 1 - e;
    const flat = chartCam(k.asc, k.armc, lat, eps), f = ease(follow);
    const free = f > 0 ? blendCam(orbitCam(cam.az, cam.el), followCam(flat, tilt.x, tilt.y), f) : orbitCam(cam.az, cam.el);
    const M = blendCam(free, flat, e);
    const local = clamp(1 - m * 1.7, 0, 1);              // lo que es del lugar (horizonte, meridiano, Tierra) se va yendo
    const pr = (v) => { const z = dot(v, M[2]), f = DIST / (DIST - z * persp); return [cx + S * f * dot(v, M[0]), cy - S * f * dot(v, M[1]), z]; };
    const ecl = (lon, r = 1, b = 0) => mul(toLocal(lon, b, k.armc, lat, eps), r);
    const eqv = (ra, dec, r = 1) => mul(eqToLocal(cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec), k.armc, lat), r);
    const near = M[2][2] >= 0 ? 1 : -1;                  // qué mitad queda del lado de quien mira: la de arriba o la de abajo del horizonte
    const dim = (...keys) => (!sel || sel === "houses" || keys.includes(sel) || m > 0 ? 1 : 0.22);
    const items = [];                                     // { n: mitad cercana, z, f }
    const add = (v, f, dz = 0) => items.push({ n: v[2] * near >= 0, z: dot(v, M[2]) + dz, f });

    // las estrellas más brillantes, en su lugar real
    if (pal.dark && local > 0) for (const st of starsNow) {
      if (st.mag > 3.4) continue;
      const p = pr(mul(eqToLocal(...st.v, k.armc, lat), 2.6)), r = clamp(2.5 - st.mag * 0.42, 0.9, 3);
      if (p[2] < 0.2) { g.globalAlpha = local * clamp(0.85 - st.mag * 0.13, 0.3, 0.9); g.fillStyle = "#CFE2F5"; g.fillRect(p[0] - r / 2, p[1] - r / 2, r, r); }
    }
    g.globalAlpha = 1;
    // un círculo del cielo, en cuatro trazos (adelante o atrás, arriba o abajo del horizonte); lo de abajo, punteado
    const ring = (fn, color, w, al, { N = 120, dash = true } = {}) => {
      const parts = [null, null, null, null];
      let a = fn(0), p = pr(a), was = -1;
      for (let i = 1; i <= N; i++) {
        const b = fn(i / N), r = pr(b), id = (a[2] + b[2] < 0 ? 2 : 0) + (p[2] + r[2] < 0 ? 1 : 0), path = parts[id] ||= new Path2D();
        if (id !== was) path.moveTo(p[0], p[1]);
        path.lineTo(r[0], r[1]);
        a = b; p = r; was = id;
      }
      parts.forEach((path, id) => {
        if (!path) return;
        const hidden = id >= 2, back = id % 2 === 1;
        items.push({ n: (hidden ? -1 : 1) === near, z: back ? -0.99 : 0.99, f: () => {
          g.globalAlpha = al * (hidden ? 0.6 : 1) * (back ? 0.5 : 1); g.strokeStyle = color; g.lineWidth = w * (back ? 0.8 : 1); g.lineCap = "butt"; g.lineJoin = "round";
          if (hidden && dash) g.setLineDash([S * 0.028, S * 0.024]);
          g.stroke(path); g.setLineDash([]);
        } });
      });
    };
    const seg = (a, b, color, w, al, dash) => { g.globalAlpha = al; g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]); };
    const text = (s, p, size, color, al = 1, w = 600) => {
      g.font = `${w} ${size}px ${pal.font}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
      const half = g.measureText(s).width / 2 + 5, x = clamp(p[0], half, W - half);
      g.globalAlpha = al; g.lineWidth = 4; g.strokeStyle = css3(pal.bg); g.strokeText(s, x, p[1]); g.fillStyle = color; g.fillText(s, x, p[1]);
    };

    if (local > 0) {
      const R = S * lerp(1, DIST / Math.sqrt(DIST * DIST - 1), persp);
      g.globalAlpha = local * 0.5; g.strokeStyle = css3(mix(pal.bg, pal.meridian, 0.6)); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      const faint = css3(mix(pal.bg, pal.meridian, 0.45));
      for (const a of [45, 90, 135]) ring((u) => { const w = u * 360; return [cos(w) * sin(a), cos(w) * cos(a), sin(w)]; }, faint, 0.8, 0.45 * local, { N: 72, dash: false });
      for (const h of [-45, 45]) ring((u) => [cos(h) * sin(u * 360), cos(h) * cos(u * 360), sin(h)], faint, 0.8, 0.45 * local, { N: 72, dash: false });
      if (on.meridian) ring((u) => [0, cos(u * 360), sin(u * 360)], css3(pal.meridian), sel === "meridian" ? 3.6 : 2.2, local * dim("meridian", "mc", "ic"));
      if (on.houses) for (const l of linesOf(k, 32)) ring((u) => l[Math.round(u * (l.length - 1))], css3(pal.house), sel === "houses" ? 2.2 : 1.4, local * dim("houses") * 0.85, { N: l.length - 1 });
      if (on.equator) ring((u) => eqv(u * 360, 0), css3(pal.eq), sel === "equator" ? 3 : 1.6, local * dim("equator"));
      if (on.sunpath) {
        const s = k.bodies.find((b) => b.id === "sun"), dec = Math.asin(sin(eps) * sin(s.lon)) / D;
        ring((u) => eqv(u * 360, dec), css3(pal.sun), sel === "sunpath" ? 3 : 1.8, local * dim("sunpath"));
      }
      if (on.axis) for (const z of [1, -1]) {
        const v = eqv(0, 90 * z), a = pr(mul(v, EARTH)), b = pr(mul(v, 1.04));
        add(mul(v, 0.6), () => { seg(a, b, css3(pal.ink), sel === "axis" ? 2.6 : 1.4, local * dim("axis") * (v[2] < 0 ? 0.5 : 0.9), v[2] < 0 ? [3, 4] : null); text(z > 0 ? "Polo Norte celeste" : "Polo Sur celeste", pr(mul(v, 1.13)), 11.5, css3(pal.ink2), local * dim("axis")); });
      }
    }

    if (turn && local > 0) {                              // el rastro del aro: dónde estuvo a cada hora, y los bordes de la franja
      const sw = swept(), at0 = (lon, min) => toLocal(lon, 0, turn.armc + min * SIDEREAL, lat, eps), gold = css3(mix(pal.sun, pal.bg, 0.12));
      for (let h = 0; h * 60 <= sw; h++) ring((u) => at0(u * 360, h * 60), gold, 1, local * 0.5, { N: 72, dash: false });
      const N = Math.max(2, Math.ceil(sw / 12));
      if (sw > 1) for (const lon of [90, 270]) ring((u) => at0(lon, u * sw), css3(pal.sun), 2.6, local, { N, dash: false });
      for (const lon of [90, 270]) {
        const v = ecl(lon, 1.0), p = pr(v), q2 = pr(ecl(lon, 1.12));
        add(v, () => { g.globalAlpha = local; g.fillStyle = css3(pal.sun); g.strokeStyle = css3(pal.bg); g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], 6.5, 0, 7); g.fill(); g.stroke(); text(lon === 90 ? "0° Cáncer" : "0° Capricornio", q2, 12, css3(pal.sun), local * (p[2] < 0 ? 0.65 : 1)); }, 0.25);
      }
    }

    // el anillo de signos: cuñas opacas (lo que está bajo el horizonte, apagado hacia el fondo), cortadas justo en Asc y Dsc
    if (on.ecliptic || m > 0) {
      const al = (on.ecliptic ? 1 : clamp(m * 3, 0, 1)) * dim("ecliptic", "horizon", "meridian", "planets", "sunpath", ...ANGLES);
      const cuts = [...Array.from({ length: 72 }, (_, i) => i * 5), k.asc, k.dsc].sort((a, b) => a - b);
      cuts.forEach((a, i) => {
        const b = i + 1 < cuts.length ? cuts[i + 1] : 360;
        if (b - a < 1e-6) return;
        const mid = ecl((a + b) / 2, 0.94), hid = mid[2] < 0 ? local : 0, sg = Math.floor((a + b) / 60) % 12;
        const c = css3(mix(pal.bg, pal.signs[sg % 4], lerp(1, 0.48, hid) * lerp(0.35, 1, al)));
        const p = [ecl(a, 1), ecl(b, 1), ecl(b, R1), ecl(a, R1)].map(pr);
        add(mid, () => { g.globalAlpha = 1; g.fillStyle = g.strokeStyle = c; g.lineWidth = 0.7; g.beginPath(); p.forEach((o, j) => (j ? g.lineTo(o[0], o[1]) : g.moveTo(o[0], o[1]))); g.closePath(); g.fill(); g.stroke(); });
      });
      for (let i = 0; i < 12; i++) {
        const v = ecl(i * 30 + 15, 0.935), p = pr(v), a = pr(ecl(i * 30, 1)), b = pr(ecl(i * 30, R1)), hid = v[2] < 0 ? local : 0;
        add(ecl(i * 30, 0.93), () => seg(a, b, css3(mix(pal.signs[i % 4], pal.glyph[i % 4], 0.35)), 0.9, al * lerp(1, 0.5, hid)), 0.01);
        add(v, () => { g.globalAlpha = al * lerp(1, 0.6, hid); glyph(SIGN_SVG[i], p[0], p[1], S * 0.11 * lerp(1, 1 + p[2] * 0.12, persp), css3(pal.glyph[i % 4])); }, 0.05);
      }
      const marks = [null, null, null, null];                // graduación de 1°, 5° y 10°, como en la rueda
      for (let d = 0; d < 360; d++) {
        const len = (d % 10 === 0 ? 9 : d % 5 === 0 ? 6 : 3.5) / 310, v = ecl(d, R1), p = pr(v), r = pr(mul(v, (R1 - len) / R1));
        const path = marks[(v[2] * near >= 0 ? 0 : 2) + (p[2] < 0 ? 1 : 0)] ||= new Path2D();
        path.moveTo(p[0], p[1]); path.lineTo(r[0], r[1]);
      }
      marks.forEach((path, id) => path && items.push({ n: id < 2, z: id % 2 ? -0.98 : 0.0001, f: () => { g.globalAlpha = al * 0.75; g.strokeStyle = css3(pal.ink2); g.lineWidth = 0.8; g.stroke(path); } }));
    }

    // las casas en el plano del aro: los rayos y los números, donde los dibuja la rueda (al pasar a la carta aparecen siempre)
    const hv = Math.max(on.houses ? local * dim("houses") : 0, clamp((m - 0.6) * 3.2, 0, 1));
    if (hv > 0) {
      const col = css3(mix(pal.house, pal.ink2, clamp(m * 1.6, 0, 1)));
      k.cusps.forEach((c, i) => {
        const a = ecl(c, 150 / 310), b = ecl(c, R1), pa = pr(a), pb = pr(b);
        if (i % 3 || k.sys === "W" || k.sys === "E") add(mul(b, 0.99), () => seg(pa, pb, col, 1.2, hv * (b[2] < 0 ? lerp(1, 0.55, local) : 1) * 0.8));
        const v = ecl(houseMid(k, i), lerp(0.6, 161 / 310, e)), p = pr(v);
        add(v, () => text(String(i + 1), p, lerp(15, 13 * P1.S / 310, e), col, hv * (v[2] < 0 ? lerp(1, 0.65, local) : 1), 600), 0.06);
      });
    }

    // planetas, en su lugar real (también con su distancia a la eclíptica); si están muy juntos se separan un poco, como en la rueda
    const wheelDisp = target?.disp;
    const pick = [];
    for (const b of k.bodies) {
      if (!on.planets && b.id !== "sun" && m === 0) continue;
      const vis = on.planets || b.id === "sun" ? 1 : clamp(m * 3, 0, 1);
      let lon = b.lon + base.off[b.id];
      if (wheelDisp && b.id in wheelDisp) lon += angDiff(k.asc + wheelDisp[b.id], lon) * e;
      const bl = (b.blat || 0) * (1 - e), v = ecl(lon, RP, bl), p = pr(v), foot = pr(ecl(b.lon, R1 - 0.012)), hid = v[2] < 0 ? local : 0;
      const r = S * (27.5 / 620) * lerp(1.18, 1, e) * lerp(1, 1 + p[2] * 0.12, persp);
      const al = vis * dim("planets", b.id, ...(b.id === "sun" ? ["sunpath"] : [])) * lerp(1, 0.62, hid);
      add(v, () => {
        if (b.id === "sun" && pal.dark && local > 0) { const gr = g.createRadialGradient(p[0], p[1], r, p[0], p[1], r * 2.6); gr.addColorStop(0, "rgba(243,210,123,.45)"); gr.addColorStop(1, "rgba(243,210,123,0)"); g.globalAlpha = al * local; g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], r * 2.6, 0, 7); g.fill(); }
        seg(p, foot, css3(pal.ink2), 0.9, al * 0.7);
        g.globalAlpha = 1; g.fillStyle = css3(pal.bg); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
        g.globalAlpha = al; g.fillStyle = pal.body[b.id][0]; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
        if (BODY_SVG[b.id]) glyph(BODY_SVG[b.id], p[0], p[1], r * 1.32, pal.body[b.id][1], 2);
      }, 0.03);
      if (m === 0) pick.push({ id: b.id, x: p[0], y: p[1], r: Math.max(16, r) });
    }
    if (track !== null && local > 0) {                     // el grado que sigue la guía
      const p = pr(ecl(track, 1.0));
      add(ecl(track), () => { g.globalAlpha = 1; g.fillStyle = css3(pal.house); g.strokeStyle = css3(pal.bg); g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], 8, 0, 7); g.fill(); g.stroke(); }, 0.2);
    }

    // de atrás para adelante: la mitad de atrás del horizonte, la Tierra, el plano del horizonte y la mitad de adelante
    items.sort((a, b) => a.z - b.z);
    const run = (n, front) => { for (const i of items) if (i.n === n && i.z >= 0 === front) i.f(); };
    const er = EARTH * S;
    const earth = () => { if (local > 0) { g.globalAlpha = local * (sel && !["horizon", "axis"].includes(sel) ? 0.5 : 1); g.drawImage(earthImg, cx - er, cy - er, 2 * er, 2 * er); } };
    if (local > 0) drawEarth(M, S, ecl(k.bodies.find((b) => b.id === "sun").lon));
    run(false, false); earth(); run(false, true);
    if (local > 0 && on.horizon) {
      const hi = dim("horizon", "asc", "dsc");
      g.beginPath(); for (let i = 0; i <= 90; i++) { const p = pr([sin(i * 4), cos(i * 4), 0]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
      g.globalAlpha = local * hi * (pal.dark ? 0.2 : 0.17); g.fillStyle = css3(pal.horizon); g.fill();
      g.globalAlpha = local * hi; g.strokeStyle = css3(pal.horizon); g.lineWidth = sel === "horizon" ? 3 : 1.8; g.stroke();
    }
    run(true, false);
    if (local > 0) {
      const fl = Math.abs(M[2][2]);
      g.save(); g.beginPath();
      if (near > 0) { g.arc(cx, cy, er + 1, Math.PI, 2 * Math.PI); g.ellipse(cx, cy, er + 1, er * fl, 0, 0, Math.PI); }
      else { g.arc(cx, cy, er + 1, 0, Math.PI); g.ellipse(cx, cy, er + 1, er * fl, 0, Math.PI, 2 * Math.PI); }
      g.closePath(); g.clip(); earth(); g.restore();
    }
    if (local > 0) {
      const a = pr([0, 0, EARTH]), b = pr([0, 0, EARTH + 0.07]);
      if (a[2] > -0.12) { seg(a, b, css3(pal.ink), 2.4, local); g.fillStyle = css3(pal.ink); g.beginPath(); g.arc(b[0], b[1], 3.4, 0, 7); g.fill(); text("Vos", [b[0], b[1] - 12], 12, css3(pal.ink), local, 500); }
      if (on.horizon) for (const [s, v] of [["N", [0, 1, 0]], ["S", [0, -1, 0]], ["E", [1, 0, 0]], ["O", [-1, 0, 0]]]) text(s, pr(mul(v, 0.56)), 12.5, css3(pal.horizon), local * dim("horizon", "asc", "dsc") * 0.95);
    }
    run(true, true);

    // cenit y los cuatro ángulos
    const mcp = pr(ecl(k.mc));
    if (local > 0 && on.meridian) {
      const z = pr([0, 0, 1]);
      g.globalAlpha = local * dim("meridian", "mc"); g.fillStyle = css3(pal.meridian); g.beginPath(); g.arc(z[0], z[1], 3, 0, 7); g.fill();
      text("Cenit", [z[0] + (mcp[0] > z[0] ? -30 : 30), z[1] - 9], 11.5, css3(pal.ink2), local * dim("meridian", "mc"), 500);
    }
    if (m > 0.45) {                                       // los ejes de la carta
      const al = clamp((m - 0.45) * 3, 0, 1);
      for (const [a, b] of [[k.asc, k.dsc], [k.mc, k.ic]]) seg(pr(ecl(a, R1)), pr(ecl(b, R1)), css3(pal.ink), 1.3, al * 0.8);
    }
    for (const id of turn ? ["asc"] : ANGLES) {
      const v = ecl(k[id]), p = pr(v), al = dim(id, id === "asc" || id === "dsc" ? "horizon" : "meridian", "ecliptic"), main = id === "asc";
      const dx = p[0] - cx, dy = p[1] - cy, n = Math.hypot(dx, dy) || 1, off = sel === id ? 27 : 23;
      g.globalAlpha = al; g.fillStyle = css3(pal.bg); g.strokeStyle = css3(main ? pal.horizon : pal.ink); g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], sel === id ? 7 : 5, 0, 7); g.fill(); g.stroke();
      const lp = n < 0.35 * S ? [p[0], p[1] - off] : [p[0] + dx / n * (off + Math.abs(dx / n) * 8), p[1] + dy / n * off];
      text(LABEL[id], lp, sel === id ? 17 : 15, css3(main ? pal.horizon : pal.ink), al, 600);
      if (m === 0) pick.push({ id, x: p[0], y: p[1], r: 18 }, { id, x: lp[0], y: lp[1], r: 18 });
    }
    if (dive > 0) { g.globalAlpha = clamp((dive * 2) ** 2, 0, 1); g.fillStyle = css3(skyColor(altOf(ecl(k.bodies.find((b) => b.id === "sun").lon)))[0]); g.fillRect(0, 0, W, H); }
    g.globalAlpha = 1;
    hits = pick;
    if (veil < 1) box.style.setProperty("--s3-veil", veil); else box.style.removeProperty("--s3-veil");
  }

  // ---------- la vista «Horizonte» ----------
  function skyColor(h) {
    if (h <= SKY[0][0]) return SKY[0].slice(1);
    for (let i = 1; i < SKY.length; i++) if (h <= SKY[i][0]) { const a = SKY[i - 1], b = SKY[i], u = (h - a[0]) / (b[0] - a[0]); return [mix(a[1], b[1], u), mix(a[2], b[2], u)]; }
    return SKY.at(-1).slice(1);
  }
  /** Escala (píxeles por unidad) y altura del horizonte en la pantalla. */
  const fieldOf = (P) => (P.VW > P.VH * 1.15 ? 108 : 84);  // cuántos grados entran de costado a costado, sin zoom
  const maxOf = (P) => (P.VW < 600 ? FIELD_MAX_PHONE : FIELD_MAX);
  function lens(P) { const f = Math.min(maxOf(P), fieldOf(P) / look.zoom); return { s: P.VW / 2 / (2 * Math.tan(f * D / 4)), x: P.VW / 2 }; }
  function drawHorizon(P, W, H) {
    const k = sky(), L = lens(P), { VW, VH } = P, cx = L.x;
    const grow = lerp(2.2, 1, ease(clamp((dive - 0.5) * 2, 0, 1))), s = L.s * grow, y0 = P.horizon + look.up * s;
    const ecl = (lon, b = 0) => toLocal(lon, b, k.armc, lat, eps);
    const eqv = (ra, dec) => eqToLocal(cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec), k.armc, lat);
    const pr = (v) => { const p = lookProject(v, look.az); return [cx + s * p[0], y0 - s * p[1], p[2]]; };
    const aa = (az, alt) => [cos(alt) * sin(az), cos(alt) * cos(az), sin(alt)];
    const deg = s * D, dim = (...keys) => (!sel || sel === "houses" || keys.includes(sel) ? 1 : guide >= 0 ? 0.8 : 0.4), seen = (p) => p[2] > -0.86;
    const inView = (p, m2 = 30) => seen(p) && p[0] > -m2 && p[0] < VW + m2 && p[1] > -m2 && p[1] < VH + m2;
    g.save(); g.beginPath(); g.rect(0, 0, VW, VH); g.clip();

    // cielo: el color sale de la altura real del Sol, y el resplandor está donde está él
    const sunB = k.bodies.find((b) => b.id === "sun"), sv = ecl(sunB.lon), h = altOf(sv), [top, low] = skyColor(h);
    const bgr = g.createLinearGradient(0, y0 - 1.25 * s, 0, y0); bgr.addColorStop(0, css3(top)); bgr.addColorStop(1, css3(low));
    g.globalAlpha = 1; g.fillStyle = bgr; g.fillRect(0, 0, VW, VH);
    const glow = clamp((h + 18) / 14, 0, 1) * (h > 0 ? clamp(1 - h / 40, 0.35, 1) : 1), sp = pr(sv);
    if (glow > 0 && seen(sp)) {
      const r = s * lerp(0.5, 0.95, glow), c = pr(aa(azOf(sv), Math.max(h, 0))), gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], r);
      gr.addColorStop(0, `rgba(255,196,128,${0.62 * glow})`); gr.addColorStop(0.45, `rgba(240,140,110,${0.26 * glow})`); gr.addColorStop(1, "rgba(240,140,110,0)");
      g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
    }
    const night = clamp((-h - 4) / 9, 0, 1), starNames = [];      // las estrellas reales: van apareciendo a medida que oscurece
    if (night > 0) {
      g.fillStyle = "#E6F0FB";
      for (const st of starsNow) {
        const v = eqToLocal(...st.v, k.armc, lat); if (v[2] < 0.015) continue;
        const p = pr(v); if (!inView(p, 0)) continue;
        if (!st.group) { const r = clamp(2.5 - st.mag * 0.45, 0.65, 3); g.globalAlpha = night * clamp(1.05 - st.mag * 0.15, 0.35, 1); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); }
        if (st.name && night > 0.5) starNames.push([st.name, p[0], p[1] + (st.group ? 26 : 13), "#B9CEE6", 0.65 * night * (sel ? 0.6 : 1)]);
      }
    }
    // suelo
    const ground = mix(low, [9, 15, 22], 0.84), gg = g.createLinearGradient(0, y0, 0, y0 + 0.6 * s);
    gg.addColorStop(0, css3(ground)); gg.addColorStop(1, css3(mix(ground, [4, 8, 13], 0.7)));
    // en dos capas (silueta.js): lejos, casi del color del cielo; cerca, el suelo. Van por acimut: giran con la vista
    const [far, near] = skyline(), dx = Math.max(1, VW / 900);
    g.globalAlpha = 1;
    for (const [h, fill] of [[far, css3(mix(low, [9, 15, 22], 0.6))], [near, gg]]) {
      g.fillStyle = fill; g.beginPath(); g.moveTo(-10, VH + 10);
      for (let x = -10; x <= VW + 10; x += dx) { const a = norm(look.az + 2 * Math.atan((x - cx) / s / 2) / D) / SKYLINE, i = Math.floor(a), u = a - i, n = h.length; g.lineTo(x, y0 - (h[i % n] * (1 - u) + h[(i + 1) % n] * u) * deg); }
      g.lineTo(VW + 10, VH + 10); g.closePath(); g.fill();
    }

    const curve = (fn, N, color, w, al, dash) => {        // una línea del cielo: lo de abajo del horizonte, punteado
      const up = new Path2D(), dn = new Path2D(); let was = 0, prev = null;
      for (let i = 0; i <= N; i++) {
        const v = fn(i / N), p = pr(v), ok = seen(p), id = !ok ? 0 : v[2] >= 0 ? 1 : 2, path = id === 1 ? up : dn;
        if (id) { if (id !== was) { if (prev && was) { (was === 1 ? up : dn).lineTo(p[0], p[1]); path.moveTo(prev[0], prev[1]); path.lineTo(p[0], p[1]); } else path.moveTo(p[0], p[1]); } else path.lineTo(p[0], p[1]); }
        was = id; prev = p;
      }
      g.strokeStyle = color; g.lineWidth = w; g.lineCap = "butt"; g.globalAlpha = al; g.stroke(up);
      g.globalAlpha = al * 0.65; if (dash !== false) g.setLineDash([5, 5]); g.stroke(dn); g.setLineDash([]);
    };
    const text = (t2, x, y, size, color = LIGHT, al = 1, w = 500, align = "center") => {
      g.font = `${w} ${size}px ${pal.font}`; g.textAlign = align; g.textBaseline = "middle"; g.lineJoin = "round";
      g.globalAlpha = al; g.lineWidth = 3.5; g.strokeStyle = "rgba(6,14,26,.55)"; if (al > 0.66) g.strokeText(t2, x, y); g.fillStyle = color; g.fillText(t2, x, y);
    };
    // grilla de alturas y acimutes
    const face = Math.round(look.az / 90) * 90;
    for (let a = 15; a < 90; a += 15) curve((u) => aa(look.az - 150 + u * 300, a), 72, LIGHT, 0.8, 0.16, false);
    for (let a = 0; a < 360; a += 15) if (Math.abs(angDiff(a, look.az)) < 150) curve((u) => aa(a, u * 90), 14, LIGHT, 0.8, a % 90 ? 0.12 : 0.26, false);
    for (let a = 15; a < 90; a += 15) { const p = pr(aa(face, a)); if (inView(p, 0)) text(`${a}°`, p[0] + 8, p[1] - 8, 11, LIGHT, 0.6, 400, "left"); }

    if (on.meridian) { curve((u) => [0, cos(u * 360 - 90), sin(u * 360 - 90)], 160, "#8FC4FF", sel === "meridian" ? 3.6 : 2.2, dim("meridian", "mc", "ic")); const z = pr([0, 0, 1]); if (inView(z, 0)) { g.globalAlpha = 1; g.fillStyle = "#8FC4FF"; g.beginPath(); g.arc(z[0], z[1], 3.5, 0, 7); g.fill(); text("Cenit", z[0] + 12, z[1], 12, LIGHT, 0.85, 500, "left"); } }
    if (on.houses) for (const l of linesOf(k, 86)) curve((u) => l[Math.round(u * (l.length - 1))], l.length - 1, HOUSE, sel === "houses" ? 2.6 : 1.7, dim("houses") * 0.9);
    if (on.equator) curve((u) => eqv(u * 360, 0), 180, "#CDB0F7", sel === "equator" ? 3 : 1.7, dim("equator"));
    if (on.sunpath) { const dec = Math.asin(sin(eps) * sin(sunB.lon)) / D; curve((u) => eqv(u * 360, dec), 180, "#FFD27A", sel === "sunpath" ? 3.2 : 1.9, dim("sunpath")); }
    if (on.axis) for (const z of [1, -1]) { const v = eqv(0, 90 * z), p = pr(v); if (inView(p)) { const al = dim("axis") * (v[2] < 0 ? 0.55 : 1); g.globalAlpha = al; g.strokeStyle = LIGHT; g.lineWidth = 1.6; g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.moveTo(p[0] - 11, p[1]); g.lineTo(p[0] + 11, p[1]); g.moveTo(p[0], p[1] - 11); g.lineTo(p[0], p[1] + 11); g.stroke(); text(z > 0 ? "Polo Norte celeste" : "Polo Sur celeste", p[0], p[1] + 20, 12, LIGHT, al); } }

    const used = [], tags = {}, signNames = [];
    const free = (x, y, w, h2) => { const r = [x - w / 2, y - h2 / 2, x + w / 2, y + h2 / 2]; if (used.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1])) return false; used.push(r); return true; };
    const name = (t2, x, y, color, al) => { g.font = `500 12.5px ${pal.font}`; if (free(x, y, g.measureText(t2).width + 4, 14)) text(t2, x, y, 12.5, color, al); };
    for (const id of ANGLES) {
      if (epoch === "now" && sel !== id) continue;            // (en «Ahora», el cartel de un ángulo sale solo si se lo elige)
      const v = ecl(k[id]), p = pr(v); if (!inView(p)) continue;
      const t2 = `${LABEL[id]} · ${SIGNS[split(k[id]).sign]} ${fmtPos(k[id])}`; g.font = `600 13.5px ${pal.font}`;
      const w = g.measureText(t2).width + 22, bx = clamp(p[0] - w / 2, 6, VW - w - 6), down = p[1] < 96, by = down ? p[1] + 22 : p[1] - 58;
      tags[id] = { p, t2, w, bx, down, by }; used.push([bx, by, bx + w, by + 30], [p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9]);
    }
    if (track !== null) { const p = pr(ecl(track)); used.push([p[0] - 14, p[1] - 14, p[0] + 14, p[1] + 14]); }
    if (on.houses) for (let i = 0; i < 12; i++) {         // el número de cada casa, al costado del aro
      const lon = houseMid(k, i), v = ecl(lon), c = [ecl(lon, 6.5), ecl(lon, -6.5)].map(pr).sort((a, b) => a[1] - b[1]).find((p) => inView(p, -14) && free(p[0], p[1], 64, 24));
      if (c) text(`Casa ${i + 1}`, c[0], c[1], 14.5, HOUSE, dim("houses") * (v[2] < 0 ? 0.7 : 1), 700);
    }
    for (const b of k.bodies) if (on.planets || b.id === "sun") { const p = pr(ecl(b.lon, b.blat || 0)); if (inView(p)) used.push([p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9]); }

    // la eclíptica: la banda de los signos, con los colores de la rueda, y la línea por donde va el Sol
    const planetsOn = k.bodies.filter((b) => on.planets || b.id === "sun");
    if (on.ecliptic) {
      const al = dim("ecliptic", "horizon", "meridian", "planets", "sunpath", ...ANGLES), HB = 2.1;
      const cuts = [...Array.from({ length: 72 }, (_, i) => i * 5), k.asc, k.dsc].sort((a, b) => a - b);
      cuts.forEach((a, i) => {
        const b = i + 1 < cuts.length ? cuts[i + 1] : 360; if (b - a < 1e-6) return;
        const mid = ecl((a + b) / 2), q4 = [ecl(a, HB), ecl(b, HB), ecl(b, -HB), ecl(a, -HB)].map(pr);
        if (!q4.every(seen)) return;
        g.globalAlpha = al * (mid[2] < 0 ? 0.42 : 0.92); g.fillStyle = css3(pal.signs[Math.floor((a + b) / 60) % 12 % 4]);
        g.beginPath(); q4.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
      });
      const marks = new Path2D();
      for (let d = 0; d < 360; d += 5) { const v = ecl(d, HB), w = d % 30 === 0 ? ecl(d, -HB) : ecl(d, HB - (d % 10 ? 0.45 : 0.8)), a = pr(v), b = pr(w); if (seen(a)) { marks.moveTo(a[0], a[1]); marks.lineTo(b[0], b[1]); } }
      g.globalAlpha = al * 0.7; g.strokeStyle = LIGHT; g.lineWidth = 1; g.stroke(marks);
      curve((u) => ecl(u * 360), 240, GOLD, sel === "ecliptic" ? 2.8 : 1.5, al * 0.9);
      for (let i = 0; i < 12; i++) {                       // el símbolo, en la parte del signo donde no haya un planeta
        let best = 15, far = -1;
        for (const o of [15, 10, 20, 6, 24]) { const near = Math.min(12, ...planetsOn.map((b) => Math.abs(angDiff(b.lon + base.off[b.id], i * 30 + o))), Math.abs(angDiff(k.asc, i * 30 + o)), Math.abs(angDiff(k.mc, i * 30 + o))); if (near > far + 1) { far = near; best = o; } }
        const v = ecl(i * 30 + best), p = pr(v), size = clamp(deg * 2.9, 13, 34); if (!inView(p)) continue;
        g.globalAlpha = al * (v[2] < 0 ? 0.6 : 1); glyph(SIGN_SVG[i], p[0], p[1], size, css3(pal.glyph[i % 4]));
        const n1 = pr(ecl(i * 30 + best, -HB - 2.4)), n2 = pr(ecl(i * 30 + best, HB + 2.4)), nm = n1[1] > n2[1] ? n1 : n2;
        signNames.push([SIGNS[i], nm[0], nm[1], GOLD, al * (v[2] < 0 ? 0.55 : 0.95)]);
      }
    }
    const pick = [];
    if (on.horizon) {
      const hi = dim("horizon", "asc", "dsc");
      g.globalAlpha = hi; g.strokeStyle = CYAN; g.lineWidth = sel === "horizon" ? 3.6 : 2; g.beginPath(); g.moveTo(0, y0); g.lineTo(VW, y0); g.stroke();
      for (let a = 0; a < 360; a += 15) { const p = pr(aa(a, 0)); if (!inView(p, 0)) continue; const c = ROSE[a]; g.globalAlpha = hi; g.lineWidth = 1.6; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1] + 7); g.stroke(); if (c || deg > 5) text(c || `${a}°`, p[0], p[1] + 20, c ? 15 : 11.5, c ? CYAN : LIGHT, hi * (c ? 1 : 0.65), c ? 700 : 400); }
    }
    for (const b of planetsOn) {
      const v = ecl(b.lon + (Math.abs(base.off[b.id]) > 0.01 ? base.off[b.id] * clamp(26 / deg / 7, 0, 1) : 0), b.blat || 0), p = pr(v); if (!inView(p)) continue;
      const r = (b.id === "sun" ? 16 : 13) * clamp(deg / 7, 0.72, 1), al = dim("planets", b.id, ...(b.id === "sun" ? ["sunpath"] : [])) * (v[2] < 0 ? 0.62 : 1);
      if (b.id === "sun") { const gr = g.createRadialGradient(p[0], p[1], r, p[0], p[1], r * 3); gr.addColorStop(0, "rgba(255,214,130,.55)"); gr.addColorStop(1, "rgba(255,214,130,0)"); g.globalAlpha = al; g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], r * 3, 0, 7); g.fill(); }
      if (b.id === "moon" && epoch === "now") { const w = [0, 1, 2].map((i) => v[i] + sv[i] * 0.04); moonDisc(p, pr(mul(w, 1 / Math.hypot(...w))), dot(v, sv), r * 1.15, al); }
      else {
        g.globalAlpha = al; g.fillStyle = pal.body[b.id][0]; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
        if (BODY_SVG[b.id]) glyph(BODY_SVG[b.id], p[0], p[1], r * 1.32, pal.body[b.id][1], 2);
      }
      name(BODY[b.id].name, p[0], p[1] - r - 10, LIGHT, al);
      pick.push({ id: b.id, x: p[0], y: p[1], r: 18 });
    }
    for (const n of [...signNames, ...starNames]) name(...n);
    if (track !== null) {
      const p = pr(ecl(track));
      if (inView(p)) { g.globalAlpha = 1; g.fillStyle = HOUSE; g.strokeStyle = "#0A1626"; g.lineWidth = 2.5; g.beginPath(); g.arc(p[0], p[1], 10, 0, 7); g.fill(); g.stroke(); }
    }
    for (const id of ANGLES) {
      if (!tags[id]) continue;
      const { p, t2, w, bx, down, by } = tags[id], main = id === "asc", al = dim(id, id === "asc" || id === "dsc" ? "horizon" : "meridian", "ecliptic");
      g.globalAlpha = al; if (main) { const gr = g.createRadialGradient(p[0], p[1], 3, p[0], p[1], 34); gr.addColorStop(0, "rgba(95,224,228,.6)"); gr.addColorStop(1, "rgba(95,224,228,0)"); g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], 34, 0, 7); g.fill(); }
      g.fillStyle = main ? CYAN : LIGHT; g.strokeStyle = "#0A1626"; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], sel === id ? 8.5 : 6.5, 0, 7); g.fill(); g.stroke();
      // cartel: arriba del punto (o abajo si no entra)
      g.font = `600 13.5px ${pal.font}`; g.globalAlpha = al; g.fillStyle = "rgba(12,24,40,.9)"; g.strokeStyle = main ? CYAN : "rgba(237,245,252,.55)"; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(p[0], down ? p[1] + 9 : p[1] - 9); g.lineTo(p[0], down ? by : by + 30); g.stroke();
      g.beginPath(); g.roundRect(bx, by, w, 30, 9); g.fill(); g.stroke();
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = LIGHT; g.fillText(t2, bx + w / 2, by + 15.5);
      pick.push({ id, x: p[0], y: p[1], r: 18 }, { id, x: bx + w / 2, y: by + 15, r: 20 });
    }
    if (dive < 1) { g.globalAlpha = clamp((1 - dive) * 2, 0, 1); g.fillStyle = css3(top); g.fillRect(0, 0, VW, VH); }
    if (aim2 && dive === 1) {                             // la mira, en el centro
      g.globalAlpha = 0.9; g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 4; g.beginPath(); g.arc(cx, P.y, 21, 0, 7);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(cx + a * 16, P.y + b * 16); g.lineTo(cx + a * 27, P.y + b * 27); }
      g.stroke(); g.shadowBlur = 0;
    }
    g.restore(); g.globalAlpha = 1;
    hits = dive === 1 ? pick : [];
  }
  /** La Luna con su fase: la parte iluminada mira hacia el Sol (`to`: un punto un poco más cerca de él; `c`: coseno de la distancia). */
  function moonDisc(p, to, c, r, al) {
    g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(to[1] - p[1], to[0] - p[0])); g.globalAlpha = al;
    g.fillStyle = "#3B4757"; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = "#F4EFD9"; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, r * Math.abs(c), r, 0, Math.PI / 2, -Math.PI / 2, c > 0); g.closePath(); g.fill();
    g.strokeStyle = "rgba(244,239,217,.6)"; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.restore();
  }
  /** Mira hacia un punto del cielo (longitud eclíptica) o un acimut, girando por el lado más corto y levantando la vista si hace falta. */
  function lookAt(az, alt = 0) {
    if (aim2) return;                                    // apuntando, manda el aparato
    const P = place(), L = lens(P), y = 2 * Math.tan(alt * D / 2), room = P.horizon / L.s - 0.28;
    lookTo = { az: look.az + angDiff(az, look.az), up: clamp(y > room ? y - room : y < -0.2 ? y + 0.2 : 0, -0.9, 2.2) };
    if (still()) { look = { ...look, ...lookTo }; lookTo = null; }
    need();
  }
  function lookAtPoint(id) {
    const k = sky(), b = k.bodies.find((x) => x.id === id), v = b ? toLocal(b.lon, b.blat || 0, k.armc, lat, eps) : k[id] !== undefined ? toLocal(k[id], 0, k.armc, lat, eps) : null;
    if (v) lookAt(azOf(v), altOf(v));
  }
  async function setView(to, keep = false) {
    if (view === to || busy) return;
    endTurn(); aimStop(); view = to; paintView();
    if (to === "horizon") { const k = sky(); look = { az: Math.round(azOf(toLocal(k.asc, 0, k.armc, lat, eps)) / 90) * 90, up: 0, zoom: 1 }; lookTo = null; }
    else if (guide >= 0 && !keep) endGuide();
    busy = true;
    try { await tween(dive, to === "horizon" ? 1 : 0, 1100, (v) => { dive = v; }); } finally { dive = to === "horizon" ? 1 : 0; busy = false; need(); }
  }
  function paintView() {
    qa("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
    q(".s3-rose").hidden = view !== "horizon"; q(".s3-follow").hidden = view === "horizon";
    cv.setAttribute("aria-label", view === "horizon" ? "El cielo visto desde el lugar" : "Esfera del cielo");
    paintTurn();
  }

  // ---------- «Ahora» ----------
  const clockIn = (min) => { const w = addMin(at(), min); return `${w.time}${w.date !== at().date && +w.time.slice(0, 2) >= 4 ? " (mañana)" : ""}`; };
  function paintSee() {
    const k = sky(), w = whatsUp(k.bodies, { armc: k.armc, lat, eps });
    const row = (p, txt) => `<div class="s3-row"><button type="button" class="s3-name" data-see="${p.id}" aria-pressed="${sel === p.id}"><i class="s3-dot" style="background:${pal.body[p.id][0]}"></i>${BODY[p.id].name}</button><span class="s3-val s3-dim">${txt}</span></div>`;
    const where = (p) => (p.alt > 80 ? "casi sobre tu cabeza" : `${pointOf(p.az)}, a ${Math.max(1, Math.round(p.alt))}°${p.alt < 8 ? " (muy bajo)" : ""}`);
    const part = (h, list, fn) => (list.length ? `${mini ? "<div>" : ""}<h4>${h}</h4>${list.map((p) => row(p, fn(p))).join("")}${mini ? "</div>" : ""}` : "");
    let html = mini ? "" : (w.seen.length ? part(w.day ? "Ahora, de día" : "A simple vista", w.seen, where) : `<h4>A simple vista</h4><p class="s3-none">${w.sunAlt > -10 ? "Todavía hay luz para ver los planetas." : "Ahora no hay ningún planeta arriba que se vea sin ayuda."}</p>`) +
      part(w.day ? "Arriba, pero la luz del Sol los tapa" : "Arriba, pero difíciles de ver", w.lost, (p) => (p.near ? "muy cerca del Sol" : where(p))) + part("Con telescopio", w.scope, where) + part("Salen más tarde", w.later, (p) => clockIn(p.rise));
    if (mini) html = part(w.day ? "Ahora, de día" : "A simple vista", w.seen, where) + (w.seen.length ? "" : `<div><h4>A simple vista</h4><p class="s3-none">${w.sunAlt > -10 ? "Todavía hay luz para ver los planetas." : "Ahora no hay ningún planeta arriba que se vea sin ayuda."}</p></div>`) + part("Salen más tarde", w.later, (p) => clockIn(p.rise));
    const el = q("#s3-ver");
    if (seeHTML !== html) { const f = document.activeElement?.dataset?.see; seeHTML = html; el.innerHTML = html; if (f) el.querySelector(`[data-see="${f}"]`)?.focus({ preventScroll: true }); }
  }
  let seeHTML = "";
  function placeText(msg, btn) { const el = q(".s3-loc"); el.hidden = false; el.textContent = msg + " "; if (btn) { const b = document.createElement("button"); b.type = "button"; b.textContent = btn; b.addEventListener("click", askPlace); el.append(b); } }
  const spotNow = () => here || { lat: hooks.get().chart.input.lat, lon: hooks.get().chart.input.lon };
  /** Pide la ubicación al navegador. Se guarda solo acá (localStorage), redondeada a ~1 km, y no se manda al servidor. */
  function askPlace() {
    const city = (hooks.get().place || "el lugar de la carta").split(",")[0], other = here ? "Se usa tu última ubicación." : `Mientras tanto, el cielo de ${city}.`;
    if (!navigator.geolocation || !isSecureContext) { placeText(`Este navegador no puede dar la ubicación en esta dirección. ${here ? other : `Se muestra el cielo de ${city}.`}`); return; }
    placeText(`Pidiendo tu ubicación… ${other}`);
    navigator.geolocation.getCurrentPosition((p) => {
      const c = { lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 };
      const from = spotNow(), moved = Math.abs(c.lat - from.lat) > 0.05 || Math.abs(c.lon - from.lon) > 0.05;
      here = c; try { localStorage.setItem(HERE, JSON.stringify(c)); } catch { /* sin lugar: se vuelve a pedir */ } dispatchEvent(new CustomEvent("carta:here"));
      if (!open || epoch !== "now") return;
      placeText("Tu ubicación queda en este navegador.", "Actualizar");
      base.armc = norm(base.armc - geoLon + c.lon); geoLon = c.lon; home = lat = c.lat;
      if (solo) quick("Tu lugar");
      if (moved) aimNow();
      paint(); need();
    }, (e) => { if (open && epoch === "now") placeText(e.code === 1 ? `Sin permiso para usar la ubicación. ${here ? "Se usa la última que diste." : `Se muestra el cielo de ${city}.`} Podés darlo en los permisos del sitio.` : `No se pudo obtener la ubicación. ${here ? other : `Se muestra el cielo de ${city}.`}`, "Volver a intentar"); },
    { maximumAge: 600000, timeout: 12000 });
  }
  /** Mira hacia lo más interesante: de día, el Sol; de noche, la Luna o el planeta más brillante a la vista; si no hay, hacia donde pasa el zodíaco. */
  async function askQuietly() {
    if (here) {
      let st = ""; try { st = (await navigator.permissions.query({ name: "geolocation" })).state; } catch { /* el navegador no lo dice */ }
      if (!open) return;
      if (st !== "granted") { placeText("Con tu última ubicación.", "Actualizar"); return; }
    }
    askPlace();
  }
  /** Inicio: prende el cielo de ahora en su cuadro (o lo retoma donde estaba). */
  async function startNow() {
    if (open) return;
    open = true; spot = null; m = 0; veil = 1; play = 0;
    if (solo) { fingers.clear(); if (!land) loadLand().then(() => { land = true; need(); }).catch(() => {}); }
    if (solo && base && epoch === "birth") { colors(); paintPlay(); paint(); need(); return; }        // quedó una carta cargada
    if (mini || !base) { view = "horizon"; dive = 1; }
    live = true; epoch = "now"; const was = here; readHere();
    paintView(); paintPlay(); colors();
    if (solo) { paintLayers(); paintFollow(); paintEpoch(); }
    const my = ++nowRun, when = wallOf(new Date());
    if (!base || Math.abs(sinceBase()) > 30) {
      let c;
      try { c = await hooks.fetchUTC(dateOf(when)); } catch { if (my === nowRun) { open = false; box.classList.add("s3-failed"); hooks.onError?.(); } return; }
      if (my !== nowRun || !open) return;
      base = null; geoLon = spotNow().lon; setBase(c, when);
    } else base.armc = norm(base.armc - geoLon + spotNow().lon);
    const first = !box.classList.contains("s3-on"), s2 = spotNow();
    geoLon = s2.lon; home = lat = s2.lat; latTo = null; t = sinceBase();
    box.classList.add("s3-on"); box.classList.remove("s3-failed"); if (solo) { quick(here ? "Tu lugar" : (hooks.get().place || "Tu lugar").split(",")[0]); if (first) selectTab(q("#s3tab-ver")); } else q("#s3-ver").hidden = false;
    paintSel(); paint();
    if (first || was !== here) { aimNow(); if (lookTo) { look = { ...look, ...lookTo }; lookTo = null; } }
    need(); askQuietly();
  }
  function stopNow() { if (!open) return; endTurn(); aimStop(); if (guide >= 0) { endGuide(); selectTab(q("#s3tab-capas")); } open = false; if (dive > 0 && dive < 1) dive = view === "horizon" ? 1 : 0; nowRun++; play = 0; lookTo = null; sel = null; clearTimeout(settle); seq++; cancelAnimationFrame(raf); raf = 0; }
  function aimNow() {
    if (view !== "horizon" || aim2) return;
    const k = sky(), w = whatsUp(k.bodies, { armc: k.armc, lat, eps });
    const id = w.day ? "sun" : ["moon", "venus", "jupiter", "saturn", "mars", "mercury"].find((x) => w.seen.some((p) => p.id === x));
    const p = w.seen.find((x) => x.id === id);
    look.zoom = p && p.alt > 42 ? Math.max(0.5, fieldOf(place()) / maxOf(place())) : 1;      // si está muy alto, se aleja para no perder el horizonte
    if (id) lookAtPoint(id); else lookAt(lat < 0 ? 0 : 180);
  }
  const sinceBase = () => (Date.now() - dateOf(base.at).getTime()) / 60000;
  let nowRun = 0;
  async function goNow() {
    if (busy || epoch === "now") return;
    endTurn();
    if (guide >= 0) endGuide();
    if (play) setPlay(0);
    readHere();
    const my = ++nowRun, when = wallOf(new Date());
    let c;
    try { c = await hooks.fetchUTC(dateOf(when)); } catch { placeText("No se pudo calcular el cielo de ahora. Fijate si la app sigue conectada."); return; }
    if (my !== nowRun || !open || busy) return;
    clearTimeout(settle); seq++;
    const s2 = spotNow(); epoch = "now"; live = true; sel = null; home = lat = s2.lat; geoLon = s2.lon; latTo = null; if (solo) quick(here ? "Tu lugar" : (hooks.get().place || "Tu lugar").split(",")[0]);
    setBase(c, when); t = sinceBase();
    paintSel(); paintEpoch(); selectTab(q("#s3tab-ver")); paint(); need(); askPlace();
    if (view !== "horizon") await setView("horizon");
    if (open && epoch === "now") aimNow();
  }
  /** Vuelve al cielo de la carta. */
  function goBirth() { if (play) setPlay(0); sel = null; reload(); selectTab(q("#s3tab-capas")); paintSel(); paint(); need(); }
  function paintEpoch() {
    const now = epoch === "now";
    qa("[data-epoch]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.epoch === epoch)));
    q("#s3tab-ver").hidden = !now; q("#s3tab-guia").hidden = now && !solo; q(".s3-lat").classList.toggle("s3-off", now && !solo);
    if (solo) { const h = hooks.get(); q("[data-epoch=birth]").textContent = `${h.loaded ? h.name || "Carta" : "Cargar una carta"} ▾`; q(".s3-chart").hidden = now; setText(q(".s3-explore"), "Estás explorando otra latitud: este cielo no es el de ese lugar."); }
    if (!now) q(".s3-loc").hidden = true;
  }
  setInterval(() => { if (open && base && epoch === "now" && live && !play && !busy && guide < 0 && !document.hidden) { t = sinceBase(); need(); if (Math.abs(t) > 30) settleSoon(); } }, 10000);

  // ---------- guía: ¿qué es el Ascendente? ----------
  const GUIDES = {
    asc: [
      ["¿Qué es el Ascendente?", "Estás parado en el lugar de nacimiento, mirando hacia donde sale el Sol. El aro de los signos corta el horizonte en un punto: ese grado, que justo está asomando, es el Ascendente."],
      ["¿Por qué importa la hora?", "La Tierra gira, y todo el aro va subiendo. En cada momento asoma otro grado. Mirá lo que pasa en una hora."],
      ["Del cielo a la carta", "La carta es este mismo aro visto de frente. El Ascendente va siempre a la izquierda, y desde ahí se cuentan las casas. Lo que está sobre el horizonte queda en la mitad de arriba."],
    ],
    houses: [
      ["¿Qué son las casas?", "Los signos dividen el aro. Las casas dividen el cielo de tu lugar: el horizonte y el meridiano lo cortan en cuatro, y cada cuarto se parte en tres. Los signos pasan; las casas se quedan quietas."],
      ["Cada casa es un tramo de tiempo", "Seguí al punto naranja: es el grado que asoma ahora. Sube, cruza la casa 12, la 11 y la 10, y llega al meridiano. En Placidus, las tres le llevan el mismo tiempo."],
      ["¿Por qué unas son más grandes?", "Para cada grado, las tres casas duran lo mismo. Pero el aro sube torcido, así que en unas entra más zodíaco que en otras. En la carta, que dibuja el aro parejo, eso se ve como casas de distinto tamaño."],
    ],
  };
  // qué se resalta y desde dónde se mira en cada paso
  const GUIDE_VIEW = { asc: ["horizon", "horizon", "horizon"], houses: ["sphere", "horizon", "sphere"] };
  const posText = (lon) => `${SIGNS[split(lon).sign]} ${fmtPos(lon)}`;
  async function startGuide(id, n) {
    if (busy) return;
    endTurn(); aimStop();
    if (guide >= 0 && id !== guideId) endGuide();
    const my = ++guideRun, steps = GUIDES[id]; if (guide === 1) t = guideT;
    if (play) setPlay(0);
    if (guide < 0) hadHouses = on.houses;
    guideId = id; guide = n; guideT = t; paintTurn(); sel = id; track = null; latTo = null;
    if (id === "houses") { on.houses = true; paintLayers(); if (Math.abs(lat) > 60 && Math.abs(home) <= 60) lat = home; }
    paintSel();
    qa("[data-guide]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.guide === id)));
    setText(q(".s3-count"), `Paso ${n + 1} de ${steps.length}`); setText(q("#s3-guia h4"), steps[n][0]); setText(q(".s3-gtext"), epoch === "now" ? steps[n][1].replace("en el lugar de nacimiento", "en tu lugar") : steps[n][1]); setText(q(".s3-gfact"), "");
    const [prev, next] = qa("[data-g]"); prev.hidden = n === 0; setText(next, n === steps.length - 1 ? solo ? "Listo" : "Ver carta natal" : "Siguiente");
    if (view !== GUIDE_VIEW[id][n]) await setView(GUIDE_VIEW[id][n], true);
    if (my !== guideRun || !open) return;
    fact(); need();
    if (id === "asc") lookAtPoint("asc");
    if (n === 1) { clearTimeout(settle); seq++; if (id === "asc") await anHour(my); else await oneDegree(my); }
  }
  /** Ascendente, paso 2: corre una hora. */
  async function anHour(my) {
    const from = sky().asc, t0 = guideT;
    await new Promise((ok) => setTimeout(ok, still() ? 0 : 700));
    await tween(0, 60, 6000, (v) => { if (my === guideRun) { t = t0 + v; if (v === 60 || performance.now() - painted > 95) { painted = performance.now(); paint(); } } });
    if (my !== guideRun || !open) return;
    const to = sky().asc;
    setText(q(".s3-gfact"), `En esta hora pasó de ${posText(from)} a ${posText(to)}: ${Math.round(norm(to - from))}°. No todos los signos tardan lo mismo: depende del signo y de la latitud.`);
    need();
  }
  const hours = (min) => { const v = Math.round(min); return `${Math.floor(v / 60)} h ${String(v % 60).padStart(2, "0")} min`; };
  /** Casas, paso 2: sigue al grado que asoma hasta que llega al meridiano. */
  async function oneDegree(my) {
    const k = sky(), lon = k.asc, t0 = guideT, total = semiArc(decOf(lon, eps), lat) / SIDEREAL, el = q(".s3-gfact");
    track = lon;
    look = { az: lat < 0 ? 48 : 132, up: 0, zoom: 1 }; look.zoom = clamp(0.56, fieldOf(place()) / maxOf(place()), 1); lookTo = null; need();
    const say = (v) => { const part = Math.min(2, Math.floor(v / total * 3 - 1e-9)); setText(el, `${hours(Math.max(0, v))} · ${posText(lon)} va por la casa ${12 - Math.max(0, part)}`); };
    say(0);
    await new Promise((ok) => setTimeout(ok, still() ? 0 : 1100));
    await tween(0, total, 11000, (v) => { if (my !== guideRun) return; t = t0 + v; if (v === total || performance.now() - painted > 95) { painted = performance.now(); paint(); say(v); } });
    if (my !== guideRun || !open) return;
    setText(el, `${posText(lon)} tardó ${hours(total)} en llegar del horizonte al Medio Cielo: ${hours(total / 3)} en cada casa.` + (base.chart.houses.system !== "P" ? ` (Tu carta está en ${SYS_NAME[base.chart.houses.system]}; esta guía muestra Placidus.)` : ""));
    need();
  }
  function fact() {
    const el = q(".s3-gfact"); if (guide < 0 || guide === 1) return;
    const k = sky();
    if (guideId === "houses") {
      if (guide === 0) setText(el, "Los límites son las líneas naranjas, más el horizonte y el meridiano. Quedan doce casas: de la 7 a la 12 arriba del horizonte, y de la 1 a la 6 abajo.");
      else {
        const w = [0, 1, 2, 3, 4, 5].map((i) => [i + 1, norm(k.cusps[(i + 1) % 12] - k.cusps[i])]).sort((a, b) => b[1] - a[1]), big = w[0], small = w[5];
        setText(el, `En este cielo, las casas ${big[0]} y ${big[0] + 6} abarcan ${Math.round(big[1])}° de zodíaco, y las casas ${small[0]} y ${small[0] + 6}, ${Math.round(small[1])}°. Las opuestas siempre miden lo mismo.`);
      }
      return;
    }
    if (guide === 0) { const v = toLocal(k.asc, 0, k.armc, lat, eps), off = azOf(v) - 90, a = Math.abs(off); setText(el, `En este cielo es ${posText(k.asc)}. ` + (a < 0.6 ? "Cae casi justo en el Este." : `No cae justo en el Este, sino ${a.toFixed(0)}° hacia el ${off > 0 ? "Sur" : "Norte"}: el lugar exacto cambia según el signo que asoma.`)); }
    else { const up = k.bodies.filter((b) => b.id !== "node" && norm(b.lon - k.asc) > 180).map((b) => BODY[b.id].name); setText(el, up.length ? `Ahora sobre el horizonte: ${up.join(", ")}. En la carta los vas a encontrar arriba, en las casas 7 a 12.` : "Ahora no hay planetas sobre el horizonte: en la carta van a quedar todos en la mitad de abajo."); }
  }
  /** Sale de la guía: si estaba mostrando cómo avanza la hora, la hora vuelve a donde estaba. */
  function endGuide() { if (guide < 0) return; guideRun++; if (guide === 1) t = guideT; if (guideId === "houses") { on.houses = hadHouses; paintLayers(); }
    guide = -1; track = null; paintTurn(); if (sel === "asc" || sel === "houses") sel = null; paintSel(); need(); }

  // ---------- panel ----------
  function setText(el, s) { if (el.textContent !== s) el.textContent = s; }
  function paint() {
    const k = sky(), w = at(), h = hooks.get(), [y, mo, d] = w.date.split("-").map(Number);
    const now = epoch === "now";
    if (now) { const n = here && hooks.nearest(here.lat, here.lon); setText(q(".s3-place"), here ? (n ? `Cerca de ${n}` : "Tu ubicación") : (h.place || "Lugar de la carta").split(",")[0]); if (mini) q(".s3-info").hidden = !sel; if (!q("#s3-ver").hidden) paintSee(); }
    else setText(q(".s3-place"), (h.place || "Lugar de nacimiento").split(",")[0]);
    setText(q(".s3-when"), now ? `${DIA[dateOf(w).getDay()]} ${d} ${MES[mo - 1]} · ${w.time}` : `${d} ${MES[mo - 1]} ${y} · ${w.time}`);
    setText(q(".s3-clock"), w.time);
    const [hh, mi] = w.time.split(":").map(Number);
    if (+timeIn.value !== hh * 60 + mi) timeIn.value = hh * 60 + mi;
    timeIn.setAttribute("aria-valuetext", w.time);
    const moved = now ? !live : w.date !== h.birth.date || w.time !== h.birth.time, r = q(".s3-reset");
    r.hidden = !moved; if (moved) setText(r, now ? "Volver a ahora" : `Volver a las ${h.birth.time}`);
    setText(q(".s3-latv"), latText(lat)); if (Math.abs(+latIn.value - lat) > 0.049) latIn.value = lat;
    latIn.setAttribute("aria-valuetext", latText(lat));
    q(".s3-explore").hidden = Math.abs(lat - home) < 0.06;
    qa(".s3-quick button").forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(+b.dataset.lat - lat) < 0.06)));
    for (const id of ANGLES) setText(q(`[data-val="${id}"]`), `${SIGNS[split(k[id]).sign]} ${fmtPos(k[id])}`);
    const sg = split(k.asc).sign, gl = q(".s3-ascg");
    if (gl.dataset.s !== String(sg)) { gl.dataset.s = sg; gl.innerHTML = signHTML(sg); }
    setText(q(".s3-asc strong"), `${SIGNS[sg]} ${fmtPos(k.asc)}`);
  }
  function paintSel() {
    qa("[data-sel]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sel === sel)));
    const el = q(".s3-info");
    if (sel === "houses") { const k = sky(), own = base.chart.houses.system; el.innerHTML = `<strong>Casas (${SYS_NAME[k.sys]}).</strong> ${HOUSES_INFO[k.sys]}${k.sys !== own ? " A esta latitud " + SYS_NAME[own] + " no está definido: se usa Porfirio, como en la carta." : ""}`; }
    else if (sel && INFO[sel]) el.innerHTML = `<strong>${INFO[sel][0]}.</strong> ${INFO[sel][1]}`;
    else if (sel && BODY[sel]) { const b = sky().bodies.find((x) => x.id === sel); el.innerHTML = b ? `<strong>${esc(BODY[sel].name)}</strong> en ${SIGNS[split(b.lon).sign]} ${fmtPos(b.lon)}.` : ""; }
    else el.textContent = "Tocá un nombre, o un punto de la esfera, para resaltarlo y ver qué es.";
  }
  function paintLayers() { qa("[data-layer]").forEach((b) => b.setAttribute("aria-checked", String(on[b.dataset.layer]))); }
  function paintPlay() {
    for (const b of qa("[data-play]")) { const p = +b.dataset.play, act = play === p; b.setAttribute("aria-pressed", String(act)); b.innerHTML = act ? IC_PAUSE : p > 0 ? IC_PLAY : IC_BACK; b.setAttribute("aria-label", act ? "Pausar" : p > 0 ? "Avanzar el tiempo" : "Retroceder el tiempo"); }
  }
  const paintFollow = () => q(".s3-follow").setAttribute("aria-pressed", String(followOn));
  const remember = () => { try { localStorage.setItem(STORE, JSON.stringify({ layers: turn ? turn.keep : on, follow: turn ? turn.follow : followOn })); } catch { /* sin lugar: no se recuerda */ } };
  const select = (id) => { sel = sel === id ? null : id; if (sel && view === "horizon") lookAtPoint(sel); if (sel in on && !on[sel]) { on[sel] = true; if (turn) turn.keep[sel] = true; paintLayers(); } paintSel(); need(); };
  function selectTab(b) {
    for (const x of qa("[role=tab]")) { const a = x === b; x.setAttribute("aria-selected", String(a)); x.tabIndex = a ? 0 : -1; q(`#${x.getAttribute("aria-controls")}`).hidden = !a; }
    const g2 = b === q("#s3tab-guia"), ver = b === q("#s3tab-ver"); q(".s3-info").hidden = q(".s3-lat").hidden = q(".s3-asc").hidden = g2 || ver; if (ver) paintSee();
    if (g2) { if (guide < 0) startGuide("asc", 0); } else endGuide();
  }

  // ---------- el tiempo ----------
  function need() { dirty = true; if (!raf && open && base) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    if (!open || !base) return;                          // (en Inicio y en la página, hasta que llega el primer cálculo)
    const dt = last ? Math.min(100, now - last) / 1000 : 0; last = now;
    if (play && turn) {                                   // el giro va a su propio ritmo y se detiene al completar la vuelta (o al volver al principio)
      t = turn.t0 + clamp(t - turn.t0 + play * dt * TURN_RATE, 0, TURN); dirty = true;
      if (swept() === (play > 0 ? TURN : 0)) { play = 0; paintPlay(); paintTurn(); painted = 0; }
    } else if (play) { t += play * dt * +q(".s3-speed").value; dirty = true; }
    if (latTo !== null) {
      const step = Math.max(24, Math.abs(latTo - lat) * 3) * dt;
      lat = Math.abs(latTo - lat) <= step ? latTo : lat + Math.sign(latTo - lat) * step;
      if (lat === latTo) latTo = null;
      dirty = true;
    }
    if (lookTo) {
      const u = 1 - Math.exp(-dt * 5), da = lookTo.az - look.az, du = lookTo.up - look.up;
      look.az += da * u; look.up += du * u; dirty = true;
      if (Math.abs(da) < 0.05 && Math.abs(du) < 0.002) { look.az = norm(lookTo.az); look.up = lookTo.up; lookTo = null; }
    }
    aimStep(dt || 0.016);
    const goal = followOn ? 1 : 0;
    if (follow !== goal) { follow = still() ? goal : clamp(follow + Math.sign(goal - follow) * dt / 0.9, 0, 1); dirty = true; }
    if (dirty) {
      dirty = false; draw();
      // los textos del panel, unas diez veces por segundo: escribirlos en cada cuadro traba la animación
      if ((!play && !aim2) || now - painted > 95) { painted = now; paint(); if (turn) paintTurn(); if (aim2) setText(q(".s3-tcap"), aimText()); if (play && sel && !INFO[sel]) paintSel(); }
    }
    else if (aim2 && now - painted > 200) { painted = now; setText(q(".s3-tcap"), aimText()); }      // (quieto no se redibuja, pero el texto puede cambiar)
    if (play || aim2 || lookTo || latTo !== null || follow !== goal) raf = requestAnimationFrame(frame);
  }
  function setPlay(p) { live = false; if (turn && p > 0 && play !== p && swept() >= TURN) t = turn.t0; if (guide === 1) guideT = t; play = play === p ? 0 : p; paintPlay(); if (play) { clearTimeout(settle); seq++; need(); } else { need(); settleSoon(); } }
  function goLat(v) { if (still()) { lat = v; latTo = null; } else latTo = v; need(); }
  /** Anima de `a` a `b` durante `dur` ms (o salta, si se pidió menos movimiento). */
  const tween = (a, b, dur, fn) => new Promise((ok) => {
    if (still() || document.hidden) { fn(b); draw(); ok(); return; }
    let t0 = 0;
    const f = (now) => { if (!open) { ok(); return; } if (!t0) t0 = now; const u = clamp((now - t0) / dur, 0, 1); fn(lerp(a, b, u)); draw(); if (u < 1) requestAnimationFrame(f); else ok(); };
    requestAnimationFrame(f);
  });
  const STEPS = [[0, "Miramos la eclíptica de frente"], [0.42, "El Ascendente queda a la izquierda"], [0.8, "Aparecen las casas y los aspectos"]];
  function step(v) { let s = ""; for (const [a, txt] of STEPS) if (v >= a) s = txt; setText(q(".s3-step"), s); }
  function aim() {
    const w = hooks.get().wheel, disp = {};
    for (const p of w.querySelectorAll(".pl[data-id]:not(.out):not(.trip):not(.ghost)")) disp[p.dataset.id] = +p.dataset.disp;
    target = { ...wheelAt(), disp };
  }

  // ---------- abrir y cerrar ----------
  function reload() {
    endTurn();
    const h = hooks.get();
    seq++; clearTimeout(settle); nowRun++; epoch = "birth"; live = false; paintEpoch();
    home = lat = h.chart.input.lat; geoLon = h.chart.input.lon; latTo = null; t = 0;
    setBase(h.chart, h.at); colors();
    quick((h.place || "").split(",")[0] || "Nacimiento");
  }
  function quick(city) {
    q(".s3-quick").innerHTML = [[city, home], ["Ecuador", 0], ["Londres", 51.5], ["Círculo polar", 66.6]].filter(([, v], i) => !i || Math.abs(v - home) > 0.6)
      .map(([n, v]) => `<button type="button" data-lat="${v}">${esc(n)}</button>`).join("");
  }
  async function show() {
    if (open || busy) return;
    open = busy = true; sel = null; play = 0; cam = { ...HOME_CAM }; zoom = 1; fingers.clear(); tilt = { x: 0, y: 0 }; follow = followOn ? 1 : 0; spot = null; dive = 0; view = "sphere"; paintView(); selectTab(q("#s3tab-capas"));
    box.hidden = false; hooks.onToggle(true);
    reload(); paintPlay(); paintFollow(); paintLayers(); paintSel(); paint();
    if (!land) loadLand().then(() => { land = true; need(); }).catch(() => {});
    try {
      aim(); m = 1; veil = 0; draw(); box.classList.add("s3-moving");
      await tween(0, 1, 260, (v) => { veil = v; });
      await tween(1, 0, 1500, (v) => { m = v; });
    } finally { m = 0; veil = 1; target = null; busy = false; box.classList.remove("s3-moving"); need(); }
    if (open) q(".s3-chart").focus({ preventScroll: true });
  }
  /** «Ver carta natal»: vuelve a la latitud de la carta, deja la hora elegida y la esfera se convierte en la rueda. */
  async function toChart() {
    if (!open || busy) return;
    if (solo) { hooks.openChart(); return; }
    endTurn(); aimStop();
    if (guide >= 0) { endGuide(); selectTab(q("#s3tab-capas")); }
    busy = true; play = 0; paintPlay(); clearTimeout(settle); seq++; sel = null; latTo = lookTo = null; paintSel();
    try {
      if (dive > 0) { view = "sphere"; paintView(); await tween(dive, 0, 1000, (v) => { dive = v; }); dive = 0; }
      if (epoch === "now") { reload(); selectTab(q("#s3tab-capas")); paint(); draw(); }
      if (Math.abs(lat - home) > 0.01) await tween(lat, home, 700, (v) => { lat = v; paint(); });
      lat = home;
      const now = at(), h = hooks.get();
      if (now.date !== h.at.date || now.time !== h.at.time) { await hooks.commit(now); if (!open) return; }
      const c = hooks.get();
      t = 0; setBase(c.chart, c.at); colors(); paint();
      scrollTo(0, 0);
      box.classList.add("s3-moving");
      await tween(0, 1, 3200, (v) => { if (m === 0) aim(); m = v; step(v); });
      await tween(1, 0, 650, (v) => { veil = v; });
    } finally { busy = false; hide(); }
  }
  function hide() {
    if (!open) return;
    endTurn(); aimStop();
    open = false; play = 0; m = 0; dive = 0; view = "sphere"; lookTo = null; guideRun++; if (guide >= 0 && guideId === "houses") on.houses = hadHouses; guide = -1; track = null; veil = 1; target = null; clearTimeout(settle); seq++;
    cancelAnimationFrame(raf); raf = 0;
    box.hidden = true; box.classList.remove("s3-moving"); box.style.removeProperty("--s3-veil"); setText(q(".s3-step"), "");
    hooks.onToggle(false);
  }

  // ---------- eventos ----------
  qa("[data-play]").forEach((b) => b.addEventListener("click", () => setPlay(+b.dataset.play)));
  timeIn.addEventListener("input", () => { const [h, i] = at().time.split(":").map(Number); play = 0; live = false; paintPlay(); t = Math.round(t) + (+timeIn.value - (h * 60 + i)); need(); settleSoon(); });
  latIn.addEventListener("input", () => { latTo = null; lat = +latIn.value; if (sel === "houses") paintSel(); need(); });
  q(".s3-quick").addEventListener("click", (e) => { const b = e.target.closest("[data-lat]"); if (b) goLat(+b.dataset.lat); });
  q(".s3-spin").addEventListener("click", () => (turn ? endTurn() : startTurn()));
  q(".s3-reset").addEventListener("click", () => { if (turn) { endTurn(); return; } play = 0; paintPlay(); if (epoch === "now") { live = true; t = sinceBase(); aimNow(); need(); settleSoon(); return; } t = minutesBetween(base.at, hooks.get().birth); need(); settleSoon(); q(".s3-chart").focus(); });
  q(".s3-chart").addEventListener("click", toChart);
  q(".s3-x").addEventListener("click", toChart);
  qa("[data-layer]").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.layer; on[k] = !on[k]; if (turn) turn.keep[k] = on[k]; if (!on[k] && sel === k) { sel = null; paintSel(); } paintLayers(); need(); remember(); }));
  q(".s3-follow").addEventListener("click", () => { endTurn(); followOn = !followOn; tilt = { x: 0, y: 0 }; paintFollow(); remember(); need(); });
  qa("[data-sel]").forEach((b) => b.addEventListener("click", () => select(b.dataset.sel)));
  qa("[role=tab]").forEach((b, i, l) => { b.addEventListener("click", () => selectTab(b)); b.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { l = qa("[role=tab]:not([hidden])"); i = l.indexOf(b); const n = l[(i + (e.key === "ArrowRight" ? 1 : l.length - 1)) % l.length]; selectTab(n); n.focus(); } }); });
  document.addEventListener("keydown", (e) => { if (!mini && !solo && e.key === "Escape" && open && !busy && !e.defaultPrevented && !document.querySelector("dialog[open]") && document.querySelector("#cfgPanel")?.hidden !== false) { e.preventDefault(); toChart(); } });
  // girar: arrastrar; un toque sin arrastrar elige lo que haya debajo
  const fingers = new Map(); let pinch = 0;               // dos dedos: zoom
  const spread = () => { const [a, b] = [...fingers.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
  const lift = (e) => { fingers.delete(e.pointerId); pinch = spread(); const [r] = fingers.values(); return r || null; };
  cv.addEventListener("pointerdown", (e) => {
    if (busy) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, far: fingers.size > 1 ? 99 : 0 }; pinch = spread();
  });
  cv.addEventListener("pointermove", (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) { const n = spread(); if (pinch > 0 && n > 0) zoomBy(n / pinch); pinch = n; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.far > 5) {
      if (aim2) { aim2.fix = norm(aim2.fix - dx / lens(place()).s / D); aim2.since = 0; }      // alinear: se corrige la brújula
      else if (view === "horizon") { lookTo = null; const L = lens(place()); look.az = norm(look.az - dx / L.s / D); look.up = clamp(look.up + dy / L.s, -0.9, 2.2); }
      else if (followOn) { tilt.x = clamp(tilt.x - dx * 0.35, -70, 70); tilt.y = clamp(tilt.y + dy * 0.35, -90, 90); }
      else { cam.az = norm(cam.az + dx * 0.4); cam.el = clamp(cam.el + dy * 0.4, -85, 85); }
      need();
    }
  });
  cv.addEventListener("pointerup", (e) => {
    const left = lift(e), d = drag; drag = left ? { x: left[0], y: left[1], far: 99 } : null; need();
    if (left) return;
    if (!d || d.far > 5) return;
    const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best = null, bd = Infinity;
    for (const h of hits) { const dd = Math.hypot(h.x - x, h.y - y); if (dd < h.r + 6 && dd < bd) { bd = dd; best = h.id; } }
    if (best) select(best); else if (sel) { sel = null; paintSel(); need(); }
  });
  cv.addEventListener("pointercancel", (e) => { lift(e); drag = null; });
  /** Acerca (k > 1) o aleja la vista que esté abierta. */
  function zoomBy(k) {
    if (busy) return;
    if (view === "horizon") look.zoom = clamp(look.zoom * k, fieldOf(place()) / maxOf(place()), 3); else zoom = clamp(zoom * k, 0.45, 3);
    need();
  }
  let zoomTo = 0;
  function zoomStep(k) {                                  // con los botones: en unos cuadros, no de golpe
    cancelAnimationFrame(zoomTo);
    if (still()) { zoomBy(k); return; }
    let left = 10; const f = () => { zoomBy(k ** 0.1); if (--left && open) zoomTo = requestAnimationFrame(f); }; f();
  }
  cv.addEventListener("wheel", (e) => { if (mini && !e.ctrlKey) return; e.preventDefault(); zoomBy(Math.exp(-clamp(e.deltaY, -80, 80) * (e.ctrlKey ? 0.01 : 0.0022))); }, { passive: false });
  qa("[data-zoom]").forEach((b) => b.addEventListener("click", () => zoomStep(b.dataset.zoom === "1" ? 1.4 : 1 / 1.4)));
  qa("[data-view]").forEach((b) => b.addEventListener("click", () => { if (guide >= 0 && b.dataset.view !== view) selectTab(q("#s3tab-capas")); setView(b.dataset.view); }));
  qa("[data-az]").forEach((b) => b.addEventListener("click", () => { aimStop(); lookAt(+b.dataset.az); }));
  q(".s3-aim").addEventListener("click", () => (aim2 ? aimStop() : aimStart()));
  document.addEventListener("visibilitychange", () => { if (document.hidden) aimStop(); });
  qa("[data-g]").forEach((b) => b.addEventListener("click", () => { const n = guide + +b.dataset.g; if (n >= GUIDES[guideId].length) { if (solo) selectTab(q("#s3tab-capas")); else toChart(); } else startGuide(guideId, Math.max(0, n)); }));
  qa("[data-epoch]").forEach((b) => b.addEventListener("click", () => { if (busy) return; if (b.dataset.epoch === "now") goNow(); else if (solo && (epoch === "birth" || !hooks.get().loaded)) hooks.pick(b); else if (epoch === "now") goBirth(); }));
  q("#s3-ver").addEventListener("click", (e) => { const b = e.target.closest("[data-see]"); if (b) { select(b.dataset.see); paintSee(); } });
  qa("[data-guide]").forEach((b) => b.addEventListener("click", () => startGuide(b.dataset.guide, 0)));
  cv.addEventListener("dblclick", () => { if (mini) { aimNow(); need(); return; } if (view === "horizon") { look.zoom = 1; lookAt(90); return; } cam = { ...HOME_CAM }; zoom = 1; tilt = { x: 0, y: 0 }; need(); });
  new ResizeObserver(() => { spot = null; if (open && !busy) need(); }).observe(box);
  new MutationObserver(() => { if (open) requestAnimationFrame(() => { if (open) { colors(); spot = null; need(); } }); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-look", "data-tint", "data-font", "style"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (open) { colors(); need(); } });

  return {
    /** Página «Cielo 3D»: pasa al cielo de la carta que da get(), en la vista que esté abierta. */
    loadChart: () => { if (guide >= 0) endGuide(); goBirth(); if (view === "horizon") lookAtPoint("asc"); },
    say: (msg) => placeText(msg),
    show, toChart, hide, startNow, stopNow, isOpen: () => open,
    /** Se abrió otra carta (o cambió la configuración) con el cielo a la vista. */
    refresh: () => { if (open && !busy) { sel = null; play = 0; if (guide >= 0) endGuide(); selectTab(q("#s3tab-capas")); reload(); paintPlay(); paintSel(); need(); } },
    debug: () => ({ ...sky(), lat, t, m, at: at(), target }),
  };
}
