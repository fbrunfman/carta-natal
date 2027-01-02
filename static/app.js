import { SIGNS, signHTML, BODY, ASPECT, split, fmtPos, fmtOrb, orbCode, mark, glyphHTML, badge, esc, setClassic, setCuspRing } from "./astro-data.js";
import { renderWheel } from "./wheel.js";
import { stairHTML, ORB_LEGEND } from "./stair.js";
import { elementsHTML } from "./elements.js";
import { createSaved } from "./saved.js";
import { charts, compute, config, isPublic, imagesOn, images } from "./api.js";
import { prepImage, imageMatches } from "./images.js";
import { setupPrint } from "./print.js";
import { initSettings, load as loadSettings, ORB_DEFAULTS, ORBS_VERSION, sameOrbs, FONTS, FONT_FAMILY, FONT_NOTE, NOTE_FONT_FAMILY, syncedCfg, setSyncedCfg, setGroupsOff } from "./settings.js";
import { initSync, syncNow, connect as syncConnect, join as syncJoin, disconnect as syncOff, newCode, state as syncState, normCode, codeProblem, codeOk } from "./sync.js";
import { fontPicker } from "./fontpick.js";
import { initPlanetDialog } from "./planet-dialog.js";
import { initZoom } from "./zoom.js";
import { initAspectDialog } from "./aspect-dialog.js";
import { featuredHTML, upcomingHTML, SOON_PERIODS } from "./summary.js";
import { moonLinesHTML, moonIcon, moonShade, setMoonArt, phasesHTML, calendarHTML, monthTitle, todayIn } from "./moon.js";
import { layoutSky, planetHTML, skyInfoHTML, skyShellHTML, natalRingHTML, natalInfoHTML } from "./sky.js";
import { eventsOf } from "./hoy.js";
import { miniWheel } from "./mini.js";
import { pickPoem, poemHTML } from "./poems.js";
import { showCombine, refreshCombine } from "./combinar.js";
import { keyPl, keyAsp, keyHouse, parseKey, snapOf, changeOf, aspectBetween, noteCount, cleanNotes, touches, refExists, detectRefs, newId, REF_MAX, toSymbols } from "./notes.js";
import { drawGlobe } from "./globe.js";
import { createSky3d } from "./cielo3d.js";
import { createSolLuna } from "./sol-luna.js";
import { computeTrips, groupTrips, groupWords, tripNotation, tripWords, tripPlain, TRIP_TYPES, TRIP_TITLES, TRIP_PLANETS, roman } from "./trips.js";

const $ = (s) => document.querySelector(s);
const form = $("#form");
const STORE = "carta:last";
const VIEW = "carta:view";

// Datos iniciales: en tu computadora, tu carta (están en defaults-local.js, que la versión pública no sirve).
// Se recuerda lo último que calculaste.
let LOCAL_DEFAULTS = null;
let PUBLIC_URL = "";          // la dirección de la versión web (para el link de conectar desde la compu): defaults-local.js
// Punto de partida de «Nueva carta»: vacío, salvo el lugar más común.
const BLANK = {
  name: "", date: "", time: "", place: "Buenos Aires, Argentina", lat: "-34.6", lon: "-58.4167",
  tz: "America/Argentina/Buenos_Aires", manual: false, offset: "", notime: false,
};

let PLACES = [];
let mode = "natal";        // natal | transit | syn
let birth = null;          // lo que había en el formulario al calcular (los tránsitos y la sinastría parten de acá)
let aspOff = new Set(loadSettings().aspOff);     // tipos de aspecto apagados en Configuración
// Los planetas cerca de cúspide los calcula el servidor. Un servidor de una versión anterior (que seguía abierto al actualizar los
// archivos) no entiende los orbes elegidos y trae otro cálculo de las casas: no se usa su respuesta y se avisa.
const reachData = () => (chart?.orbs_v === ORBS_VERSION ? chart.house_reach || [] : []);
const staleOrbs = () => !!chart && chart.orbs_v !== ORBS_VERSION && (spillOn || !sameOrbs(orbs, ORB_DEFAULTS));
const vis = (list) => (aspOff.size ? list.filter((a) => !aspOff.has(a.type)) : list);
let orbs = loadSettings().orbs;           // orbes elegidos en Configuración: viajan con cada pedido de cálculo
let spillOn = loadSettings().spill;       // carta natal: marcar los planetas que pasan a la casa que sigue o están en las dos
let tripCfg = loadSettings().trips;        // qué cuenta para los viajes de los planetas por las casas (Configuración)
let tripsOn = loadSettings().tripsOn;      // carta natal: dibujar esos viajes en la rueda
const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1);
// Los viajes se eligen por planeta o por casa (la de llegada), nunca las dos a la vez: de fábrica, por planeta, con todos marcados.
// Al prender «Viajes», o al cambiar de «Planeta» a «Casa» (o al revés), vuelve a estar todo marcado.
let tripBy = "planet";
let tripSel = new Set(TRIP_PLANETS);       // por planeta: cuáles se dibujan
let tripHSel = new Set(HOUSES);            // por casa: a cuáles llegan
const tripReset = (by = "planet") => { tripBy = by; tripSel = new Set(TRIP_PLANETS); tripHSel = new Set(HOUSES); };
let interpOn = loadSettings().interp;      // false = «solo datos»: ninguna lectura ni descripción (Configuración)
let chart = null;          // carta natal mostrada (en sinastría, la carta A)
let curCfg = null;         // la configuración de ahora (settings.js), para los resúmenes del panel
let transit = null;        // respuesta de /api/transits
let syn = null;            // respuesta de /api/synastry
let partnerId = null;      // carta guardada con la que se compara
let wheel = null;
let orbMax = 99;
let mview = "carta";       // celular, carta natal: la rueda sola («carta») o las tablas («tablas»)

// ---------- formulario ----------------------------------------------------
function readForm() {
  const v = Object.fromEntries(new FormData(form).entries());
  v.manual = $("#manual").checked;
  v.notime = $("#noTime").checked;
  if (v.notime) v.time = "12:00";              // (el campo está deshabilitado: FormData no lo trae)
  v.groups = [...formGroups];
  return v;
}

function fillForm(v) {
  formGroups = Array.isArray(v.groups) ? v.groups.filter((g) => typeof g === "string") : [];
  paintFormGroups();
  for (const [k, val] of Object.entries(v)) {
    if (k === "manual" || k === "active" || k === "groups" || k === "notime") continue;
    const el = form.elements[k];
    if (el) el.value = val ?? "";
  }
  $("#manual").checked = !!v.manual;
  $("#offsetField").hidden = !v.manual;
  setNoTime(!!v.notime, false);
  paintWhere();
}

/** Solo los datos de nacimiento; sistema de casas y nodo son preferencias de vista. */
function birthFromForm() {
  const v = readForm();
  return {
    name: v.name.trim(), date: v.date, time: v.time, place: v.place.trim(),
    lat: v.lat, lon: v.lon, tz: v.tz.trim(), manual: v.manual, offset: v.manual ? v.offset : null,
    groups: [...formGroups], ...(v.notime ? { notime: true } : {}),
  };
}

// «No sé la hora»: el campo de la hora se deshabilita y la carta se calcula a las 12:00 (el medio del día: el error en la
// Luna y los planetas es el menor posible), sin Ascendente ni casas. Al destildarla vuelve la hora que había.
let timeBefore = "";
function setNoTime(on, keep = true) {
  const t = form.elements.time, chk = $("#noTime");
  if (on && !t.disabled && keep) timeBefore = t.value;
  chk.checked = on;
  t.disabled = on;
  t.required = !on;
  if (on) t.value = "12:00";
  else if (keep && timeBefore) { t.value = timeBefore; timeBefore = ""; }
  t.closest(".field").classList.toggle("off", on);
}
$("#noTime").addEventListener("change", (e) => {
  setNoTime(e.target.checked);
  form.dispatchEvent(new Event("input", { bubbles: true }));
  if (!e.target.checked) form.elements.time.focus();
});

// ---------- grupos ----------------------------------------------------------
// Una carta puede estar en varios grupos: Amigos, Familia, Consultantes y Famosos vienen de fábrica; «+ Grupo» crea otro
// (queda mientras alguna carta lo tenga). En el formulario se marcan; en Mis cartas se filtra por grupo, y con «Editar» se
// quita un grupo de todas sus cartas (si es de fábrica, deja de aparecer: queda en la configuración, `groupsOff`).
const GROUP_DEFAULTS = ["Amigos", "Familia", "Consultantes", "Famosos"];
const gkey = (g) => String(g).toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const hasGroup = (list, g) => (list || []).some((x) => gkey(x) === gkey(g));
// el color de cada grupo (el tono; la CSS pone la luz según el tema): los de fábrica fijos, los demás según su nombre
const GROUP_HUES = { amigos: 212, familia: 152, consultantes: 32, famosos: 280 };
const HUE_SET = [350, 190, 52, 320, 236, 95, 12, 168, 300, 70, 258, 128];
// los propios van tomando, en orden alfabético, los colores de la lista (así no se repiten mientras haya menos de 12)
let hueCache = { sig: "", map: new Map() };
function groupHue(g) {
  const k = gkey(g);
  if (GROUP_HUES[k] != null) return GROUP_HUES[k];
  const own = allGroups().map(gkey).filter((x) => GROUP_HUES[x] == null);
  if (!own.includes(k)) own.push(k);
  const sig = own.join("|");
  if (sig !== hueCache.sig) hueCache = { sig, map: new Map(own.sort().map((x, i) => [x, HUE_SET[i % HUE_SET.length]])) };
  return hueCache.map.get(k);
}
let formGroups = [];          // los de la carta del formulario
let extraGroups = [];         // creados con «+ Grupo» y todavía sin carta guardada
function allGroups() {
  const out = [], seen = new Set();
  const add = (g) => { const k = gkey(g); if (k && !seen.has(k)) { seen.add(k); out.push(g); } };
  const off = curCfg?.groupsOff || [];
  GROUP_DEFAULTS.filter((g) => !hasGroup(off, g)).forEach(add);
  (saved?.items || []).flatMap((it) => it.groups || []).sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" })).forEach(add);
  extraGroups.forEach(add);
  formGroups.forEach(add);
  return out;
}
function paintFormGroups() {
  const box = $("#formGroups");
  if (!box) return;
  const chips = allGroups().map((g) => {
    const on = hasGroup(formGroups, g);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gchip";
    b.textContent = g;
    b.dataset.g = gkey(g);
    b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", () => {
      formGroups = on ? formGroups.filter((x) => gkey(x) !== gkey(g)) : [...formGroups, g];
      paintFormGroups();
      [...box.querySelectorAll(".gchip")].find((x) => x.dataset.g === gkey(g))?.focus({ preventScroll: true });
    });
    return b;
  });
  const add = document.createElement("button");
  add.type = "button";
  add.className = "gchip gadd";
  add.textContent = "+ Grupo";
  add.title = "Crear un grupo";
  add.addEventListener("click", newGroup);
  box.replaceChildren(...chips, add);
}
/** «+ Grupo»: un campo en su lugar; Enter (o salir del campo) lo crea ya marcado, Esc lo deja. */
function newGroup() {
  const box = $("#formGroups");
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "gnew";
  inp.maxLength = 30;
  inp.placeholder = "Nombre del grupo";
  inp.setAttribute("aria-label", "Nombre del grupo nuevo");
  inp.enterKeyHint = "done";
  let over = false;
  const done = (keep, refocus) => {
    if (over) return;
    over = true;
    const g = inp.value.replace(/\s+/g, " ").trim();
    if (keep && g) {
      const name = allGroups().find((x) => gkey(x) === gkey(g)) || g;
      if (!hasGroup(allGroups(), name)) extraGroups.push(name);
      if (!hasGroup(formGroups, name)) formGroups = [...formGroups, name];
    }
    paintFormGroups();
    if (refocus) box.querySelector(".gadd")?.focus({ preventScroll: true });
  };
  inp.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); done(true, true); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false, true); }
  });
  inp.addEventListener("blur", () => done(true, false));
  box.querySelector(".gadd").replaceWith(inp);
  inp.focus();
}

/** Quita un grupo de todas las cartas que lo tienen; si es de fábrica, además deja de aparecer. */
async function removeGroup(g) {
  const k = gkey(g);
  const has = saved.items.filter((it) => (it.groups || []).some((x) => gkey(x) === k));
  for (const it of has) {
    const { id, created, updated, notes, ...data } = it;
    await saved.update(id, { ...data, groups: (it.groups || []).filter((x) => gkey(x) !== k) });
  }
  extraGroups = extraGroups.filter((x) => gkey(x) !== k);
  formGroups = formGroups.filter((x) => gkey(x) !== k);
  if (mc.group === k) mc.group = "";
  const def = GROUP_DEFAULTS.find((x) => gkey(x) === k);
  if (def) setGroupsOff([...(curCfg?.groupsOff || []), def]);       // vuelve a dibujar todo (la configuración cambió)
  paintFormGroups();
  if (page === "charts") renderMyCharts();
  else if (page === "home") paintHomeCards();
  return has.length;
}

function remember() {
  try { localStorage.setItem(STORE, JSON.stringify({ ...readForm(), active: saved.activeId })); } catch {}
}
// Sin defaults-local.js (la versión alojada) el formulario arranca vacío: nadie ve «tu» carta.
const OPEN_DEFAULTS = { ...BLANK, hsys: "P", node: "true", active: null };
function recall() {
  const base = LOCAL_DEFAULTS || OPEN_DEFAULTS;
  try { return { ...base, ...JSON.parse(localStorage.getItem(STORE) || "{}") }; } catch { return { ...base }; }
}
function rememberView() {
  try { localStorage.setItem(VIEW, JSON.stringify({ mode, partner: partnerId })); } catch {}
}
function recallView() {
  try { return JSON.parse(localStorage.getItem(VIEW) || "{}") || {}; } catch { return {}; }
}

/** Cuerpo de la solicitud para una carta: datos de nacimiento + preferencias de vista. */
function natalBody(v) {
  const o = {
    name: v.name, place: v.place, date: v.date, time: v.time,
    lat: v.lat, lon: v.lon, tz: v.tz, hsys: v.hsys, node: v.node,
  };
  if (v.manual) o.offset = v.offset;
  o.orbs = orbs;
  return o;
}
function partnerBody(item, v) {
  const o = {
    name: item.name, place: item.place, date: item.date, time: item.time,
    lat: item.lat, lon: item.lon, tz: item.tz, hsys: v.hsys, node: v.node,
  };
  if (item.manual) o.offset = item.offset;
  o.orbs = orbs;
  return o;
}

const placeLabel = (p) => `${p.name}, ${p.country}`;

// -- «Lugar»: autocompletado. Lo busca el servidor en ~235.000 localidades (places.py); sin servidor nuevo, la lista corta
// de places.json. Al elegir una, se llenan latitud, longitud y zona horaria (y se ve debajo, por si hay que revisarlas).
const placeIn = form.elements.place, placeList = $("#placeList");
let placeItems = [], placeSel = -1, placeSeq = 0, placeTimer = 0, placeRemote = true, placeShort = "";
function setPlace(p) {
  placeIn.value = p.label || placeLabel(p);
  form.elements.lat.value = p.lat;
  form.elements.lon.value = p.lon;
  form.elements.tz.value = p.tz;
  if ($("#manual").checked) { $("#manual").checked = false; $("#offsetField").hidden = true; }
  closePlaces();
  paintWhere();
  form.dispatchEvent(new Event("input", { bubbles: true }));
}
// Debajo de «Lugar»: el globito girado hacia el lugar, con el nombre, las coordenadas y la zona horaria (y su
// diferencia con UTC en la fecha de la carta). Se actualiza al elegir un lugar o al cambiar latitud, longitud o zona.
let whereSeq = 0;
function gmtOffset(tz, date, time) {
  try {
    const at = new Date(`${/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10)}T${/^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : "12:00"}:00Z`);
    const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(at).find((x) => x.type === "timeZoneName");
    return part ? part.value.replace("-", "−") : "";
  } catch { return null; }                                    // zona que no existe
}
function paintWhere() {
  const pick = $("#placePick");
  const f = form.elements;
  const lat = parseFloat(f.lat.value), lon = parseFloat(f.lon.value);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || f.lat.value === "" || f.lon.value === "") { pick.hidden = true; return; }
  pick.querySelector(".pp-coord").textContent = `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(2)}° ${lon < 0 ? "O" : "E"}`;
  const tz = f.tz.value.trim();
  let tzTxt = "";
  if ($("#manual").checked) {
    const o = parseFloat(f.offset.value);
    tzTxt = Number.isFinite(o) ? `UTC${o < 0 ? "−" : "+"}${Math.abs(o)} (a mano)` : "UTC a mano";
  } else if (tz) {
    const off = gmtOffset(tz, f.date.value, f.time.value);
    tzTxt = off === null ? `${tz} · zona desconocida` : off ? `${tz} · ${off}` : tz;
  }
  pick.querySelector(".pp-tz").textContent = tzTxt;
  pick.hidden = false;
  const my = ++whereSeq;
  const cv = pick.querySelector(".pp-globe");
  if (!formDlg.open) { cv.classList.remove("on"); delete cv.dataset.at; return; }   // se dibuja al abrir el formulario
  cv.dataset.at = `${lat},${lon}`;
  drawGlobe(cv, lat, lon, 72).then(() => { if (my === whereSeq) cv.classList.add("on"); }).catch(() => cv.classList.remove("on"));
}
let whereTimer = 0;
for (const k of ["lat", "lon", "tz", "offset", "date", "time"]) {
  form.elements[k].addEventListener("input", () => { clearTimeout(whereTimer); whereTimer = setTimeout(paintWhere, 120); });
}
$("#manual").addEventListener("change", () => setTimeout(paintWhere, 0));
new MutationObserver(() => { if (!$("#placePick").hidden) paintWhere(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style", "class"] });
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (!$("#placePick").hidden) paintWhere(); });

function closePlaces() {
  placeItems = []; placeSel = -1; placeShort = "";
  placeList.hidden = true;
  placeList.replaceChildren();
  placeIn.setAttribute("aria-expanded", "false");
  placeIn.removeAttribute("aria-activedescendant");
}
function paintPlaces() {
  if (!placeItems.length && !placeShort) { closePlaces(); return; }
  placeList.replaceChildren(...placeItems.map((p, i) => {
    const li = document.createElement("li");
    li.id = `place-${i}`;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", String(i === placeSel));
    const where = [p.admin, p.country].filter(Boolean).join(", ");
    li.append(Object.assign(document.createElement("b"), { textContent: p.name }));
    if (p.original) li.append(Object.assign(document.createElement("span"), { className: "pl-orig", textContent: ` (${p.original})` }));
    if (where) li.append(Object.assign(document.createElement("small"), { textContent: where }));
    // pointerdown (no click): se elige antes de que el campo pierda el foco
    li.addEventListener("pointerdown", (e) => { e.preventDefault(); setPlace(p); });
    return li;
  }));
  if (placeShort) {                     // sin el buscador completo: se dice, y por qué (en la compu)
    const note = document.createElement("li");
    note.className = "pl-note";
    note.setAttribute("aria-disabled", "true");
    note.textContent = placeShort;
    note.addEventListener("pointerdown", (e) => e.preventDefault());
    placeList.append(note);
  }
  placeList.hidden = false;
  placeIn.setAttribute("aria-expanded", "true");
  if (placeSel >= 0) {
    placeIn.setAttribute("aria-activedescendant", `place-${placeSel}`);
    $(`#place-${placeSel}`)?.scrollIntoView({ block: "nearest" });
  } else placeIn.removeAttribute("aria-activedescendant");
}
const placeFold = (t) => t.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();
function localPlaces(q) {
  const f = placeFold(q);
  return PLACES.filter((p) => placeFold(placeLabel(p)).split(" ").some((_, i, w) => w.slice(i).join(" ").startsWith(f)))
    .slice(0, 12).map((p) => ({ ...p, label: placeLabel(p), admin: "" }));
}
async function findPlaces(q) {
  const my = ++placeSeq;
  let items = null, why = "";
  if (placeRemote) {
    try {
      const r = await fetch("/api/places", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }) });
      if (r.status === 404) { placeRemote = false; why = "el servidor es de una versión anterior"; }   // la lista corta
      else if (r.ok) { const d = await r.json(); if (d.ready !== false) items = d.items; else why = d.error || "no responde"; }
      else why = `error ${r.status}`;
    } catch { why = "sin conexión"; }
  } else why = "el servidor es de una versión anterior";
  if (my !== placeSeq || document.activeElement !== placeIn) return;
  placeShort = items ? "" : `Solo la lista corta: el buscador de lugares (Open-Meteo) ${why.startsWith("el ") || why === "no responde" || why === "sin conexión" ? why : `falló (${why})`}.`;
  placeItems = items || localPlaces(q);
  placeSel = -1;
  paintPlaces();
}
placeIn.addEventListener("input", () => {
  $("#placePick").hidden = true;
  const hit = PLACES.find((p) => placeLabel(p) === placeIn.value);      // lo que se escribió entero igual a uno de la lista corta
  if (hit) { form.elements.lat.value = hit.lat; form.elements.lon.value = hit.lon; form.elements.tz.value = hit.tz; paintWhere(); }
  clearTimeout(placeTimer);
  const q = placeIn.value.trim();
  if (q.length < 2) { placeSeq++; closePlaces(); return; }
  placeTimer = setTimeout(() => findPlaces(q), 160);
});
placeIn.addEventListener("keydown", (e) => {
  if (placeList.hidden) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const n = placeItems.length;
    placeSel = e.key === "ArrowDown" ? (placeSel + 1) % n : (placeSel <= 0 ? n - 1 : placeSel - 1);
    paintPlaces();
  } else if (e.key === "Enter") {
    e.preventDefault();                                     // elegir, no enviar el formulario
    setPlace(placeItems[Math.max(placeSel, 0)]);
  } else if (e.key === "Escape") {
    e.preventDefault(); e.stopPropagation();                // cierra la lista, no el formulario
    closePlaces();
  } else if (e.key === "Tab" && placeSel >= 0) {
    setPlace(placeItems[placeSel]);
  }
});
placeIn.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== placeIn) { placeSeq++; closePlaces(); paintWhere(); } }, 120));

$("#manual").addEventListener("change", (e) => {
  $("#offsetField").hidden = !e.target.checked;
  if (e.target.checked && !form.elements.offset.value && chart) {
    form.elements.offset.value = chart.time.offset;
  }
});

// Casas y nodo lunar viven en Configuración (fuera del formulario, pero asociados a él): valen para todas las
// cartas y se aplican al instante sobre la carta que se está viendo.
for (const name of ["hsys", "node"]) {
  form.elements[name].addEventListener("change", () => {
    remember();
    dispatchEvent(new CustomEvent("carta:changed", { detail: "cfg" }));
    if (!birth) return;
    const v = readForm();
    birth = { ...birth, hsys: v.hsys, node: v.node };
    run(load);
  });
}

// Un solo botón: calcula la carta y la guarda (con Enter en cualquier campo también). Ver persist() más abajo.
form.addEventListener("submit", (e) => {
  e.preventDefault();
  persist(false);
});

// ---------- cartas guardadas ---------------------------------------------
const saved = createSaved({
  where: $("#savedWhere"),
  onOpen: openSaved,
  onChange: (items) => { syncPartners(); syncActions(); paintTitlePick(); paintNavChart(); $("#navChartsN").textContent = items?.length ? String(items.length) : ""; if (page === "home") renderHomeCharts(); else if (page === "charts") renderMyCharts(); },
});

let noteTimer = 0;
let noteIsError = false;
/** El aviso de debajo del formulario. Lo bueno se va solo a los 4 s; un error queda hasta que se corrige algo o se vuelve a intentar. */
function note(text, isError = false) {
  const el = $("#saveNote");
  el.textContent = text;
  el.classList.toggle("err", isError);
  noteIsError = !!text && isError;
  clearTimeout(noteTimer);
  if (text && !isError) noteTimer = setTimeout(() => { el.textContent = ""; }, 4000);
}
form.addEventListener("input", () => { if (noteIsError) note(""); });

let saving = false;                     // mientras guarda, el botón no se puede apretar de nuevo (sería una carta repetida)

/** El texto del botón único según el momento: una carta nueva, una guardada que se edita, o guardando. */
function syncSaveButtons() {
  const active = saved.activeId;
  $("#go").textContent = saving ? "Guardando…" : active ? "Calcular y guardar cambios" : "Calcular y guardar";
  $("#go").disabled = saving;
  $("#saveAs").hidden = !active;
  $("#saveAs").disabled = saving;
  remember();
}

async function openSaved(item) {
  flushNotes();
  closeNote(false);
  lightNote(null);
  showChart();
  closeForm(false);
  saved.setActive(item.id);
  touchRecent(item.id);
  fillForm(item);
  note("");
  syncSaveButtons();
  await calculate();
}

// -- cambiar de carta: la lupa al lado del nombre (o el buscador de la barra de arriba) abre la lista de las guardadas, con buscador
let skyItem = null, skyChart = null;      // la carta cargada en la página «Cielo 3D» (y su cálculo)
const cpick = $("#cpick"), cpickQ = $("#cpickQ"), cpickList = $("#cpickList");
let cpickBtn = $("#titlePick");
const dmy = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d.split("-").reverse().join("/") : "");
function paintTitlePick() {                                  // (se llama también desde onChange de las guardadas: sin las constantes de acá)
  const b = $("#titlePick");
  b.hidden = false;                                           // aunque no haya guardadas: ahí está «Nueva carta»
  paintPin();
  paintFind();
}
const foldTxt = (t) => String(t || "").toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function fillCpick() {
  // por nombre o por etiqueta (grupo): «music» encuentra a los del grupo Músico; cada palabra tiene que estar en alguno
  const words = foldTxt(cpickQ.value).trim().split(/\s+/).filter(Boolean);
  const hay = (it) => [foldTxt(it.name), ...(it.groups || []).map(foldTxt)];
  const items = saved.items.filter((it) => { const h = hay(it); return words.every((w) => h.some((x) => x.includes(w))); });
  cpickList.replaceChildren(...items.map((it) => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.className = "cpick-it"; b.dataset.id = it.id;
    if (it.id === (page === "sky" ? skyItem?.id : saved.activeId)) b.setAttribute("aria-current", "true");
    const nm = Object.assign(document.createElement("span"), { className: "cpick-nm", textContent: it.name });
    // la etiqueta que coincide con lo buscado (si no es por el nombre), al lado del nombre
    const tag = words.length ? (it.groups || []).find((g) => words.some((w) => foldTxt(g).includes(w))) : null;
    if (tag) { const t = Object.assign(document.createElement("span"), { className: "cpick-tag", textContent: tag }); t.style.setProperty("--gh", groupHue(tag)); nm.append(t); }
    b.append(nm, Object.assign(document.createElement("span"), { className: "cpick-d", textContent: dmy(it.date) }));
    li.append(b);
    return li;
  }));
  if (!items.length) cpickList.append(Object.assign(document.createElement("li"), { className: "cpick-none", textContent: saved.items.length ? "Ninguna carta con ese nombre o etiqueta." : "Todavía no guardaste ninguna carta." }));
  cpickQ.hidden = !saved.items.length;
}
function openCpick(btn = $("#titlePick")) {
  if (!cpick.hidden) closeCpick(false);
  cpickBtn = btn;
  cpickQ.value = "";
  fillCpick();
  cpick.hidden = false;
  const r = btn.getBoundingClientRect(), w = cpick.offsetWidth;                // debajo del botón, sin salirse de la pantalla
  cpick.style.left = `${Math.round(Math.max(8, Math.min(r.left - 6, innerWidth - w - 8)))}px`;
  cpick.style.top = `${Math.round(r.bottom + 6)}px`;
  cpickBtn.setAttribute("aria-expanded", "true");
  (matchMedia("(pointer: coarse)").matches ? cpickList.querySelector("[aria-current]") || cpickList.querySelector("button") : cpickQ)?.focus({ preventScroll: true });
}
function closeCpick(focusBtn = true) {
  if (cpick.hidden) return;
  cpick.hidden = true;
  cpickBtn.setAttribute("aria-expanded", "false");
  if (focusBtn) cpickBtn.focus({ preventScroll: true });
}
for (const b of [$("#titlePick"), $("#tbFind")]) b.addEventListener("click", () => (cpick.hidden || cpickBtn !== b ? openCpick(b) : closeCpick()));
addEventListener("resize", () => closeCpick(false));
cpickQ.addEventListener("input", fillCpick);
cpickList.addEventListener("click", (e) => {
  const b = e.target.closest(".cpick-it");
  if (!b) return;
  const it = saved.find(b.dataset.id);
  closeCpick(false);
  if (it && page === "sky") loadSkyChart(it);                    // en «Cielo 3D», la carta se carga ahí mismo
  else if (it && it.id !== saved.activeId) openSaved(it);
});
$("#cpickNew").addEventListener("click", () => { closeCpick(false); openForm("new"); });
cpick.addEventListener("keydown", (e) => {
  const opts = [...cpickList.querySelectorAll(".cpick-it")];
  const i = opts.indexOf(document.activeElement);
  if (e.key === "Escape") { e.preventDefault(); closeCpick(); }
  else if (e.key === "ArrowDown") { e.preventDefault(); (opts[i + 1] || opts[0])?.focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); (i > 0 ? opts[i - 1] : cpickQ).focus(); }
  else if (e.key === "Enter" && e.target === cpickQ && opts[0]) { e.preventDefault(); opts[0].click(); }
});
document.addEventListener("pointerdown", (e) => { if (!cpick.hidden && !cpick.contains(e.target) && !cpickBtn.contains(e.target)) closeCpick(false); }, true);
/** El buscador de la barra de arriba: con cartas guardadas, fuera de la carta (en la carta está la lupa al lado del nombre). */
function paintFind() {
  $("#tbFind").hidden = !saved.items.length || page === "chart" || page === "charts";      // en Mis cartas está su propio buscador
}

// ⌘K (Ctrl K): el buscador. En Mis cartas, el de la página; en las demás, la lista para cambiar de carta.
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
document.querySelectorAll(".kbd").forEach((k) => { k.textContent = IS_MAC ? "⌘K" : "Ctrl K"; });
document.addEventListener("keydown", (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k" || document.querySelector("dialog:modal") || !saved.items.length) return;
  e.preventDefault();
  if (page === "charts") { $("#mcQ").focus(); $("#mcQ").select(); return; }
  const b = [$("#tbFind"), $("#titlePick")].find((x) => x.offsetParent !== null);
  if (b && cpick.hidden) openCpick(b);
});

// -- celular: el nombre en su renglón. Si no entra, primero se achica un poco y después se corta con «…»; la lupa y el
// ícono de info van al lado o, si el nombre ocupa todo el ancho, arriba (style.css). Los datos de nacimiento, detrás de la info.
// el celular, y el iPad parado (se ve como el celular: la barra de abajo y el botón flotante); igual que en style.css
const PHONE_MQ = "(max-width: 640px), (hover: none) and (pointer: coarse) and (orientation: portrait) and (max-width: 1100px)";
const phoneBar = () => document.documentElement.hasAttribute("data-mbar") && matchMedia(PHONE_MQ).matches;
function fitTitle() {
  const t = $("#title");
  t.style.fontSize = "";
  if (!phoneBar()) return;
  const avail = t.parentElement.clientWidth;
  for (const px of [26, 23, 20]) { if (t.scrollWidth <= avail) break; t.style.fontSize = `${px}px`; }
}
addEventListener("resize", () => { fitTitle(); if (!$("#cinfo").hidden) closeCinfo(false); });
function openCinfo() {
  const box = $("#cinfo"), btn = $("#titleInfo");
  const parts = [["cinfo-sub", $("#sub").textContent], ["cinfo-utc", $("#timeNote").hidden ? "" : $("#timeNote").textContent]];
  $("#cinfoText").replaceChildren(...parts.filter(([, t]) => t).map(([cls, t]) => Object.assign(document.createElement("p"), { className: cls, textContent: t })));
  $("#edit").hidden = !hasChart();
  box.hidden = false;
  box.style.top = `${btn.closest("h2").offsetTop + btn.closest("h2").offsetHeight + 8}px`;
  btn.setAttribute("aria-expanded", "true");
}
function closeCinfo(focusBtn = true) {
  const box = $("#cinfo");
  if (box.hidden) return;
  box.hidden = true;
  $("#titleInfo").setAttribute("aria-expanded", "false");
  if (focusBtn) $("#titleInfo").focus({ preventScroll: true });
}
$("#titleInfo").addEventListener("click", () => ($("#cinfo").hidden ? openCinfo() : closeCinfo()));
document.addEventListener("pointerdown", (e) => { if (!$("#cinfo").hidden && !$("#cinfo").contains(e.target) && !$("#titleInfo").contains(e.target)) closeCinfo(false); }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#cinfo").hidden) { e.preventDefault(); closeCinfo(); } });

/** Lo que hace el botón: guarda la carta (la valida el servidor: fecha, hora, lugar…), la calcula y la muestra.
 *  asNew: con una carta guardada abierta, la guarda como otra en vez de pisarla. */
async function persist(asNew) {
  if (saving) return;
  const birthData = birthFromForm();
  note("");
  if (!birthData.name) {
    note("Poné un nombre para guardar la carta.", true);
    form.elements.name.focus();
    return;
  }
  saving = true;
  syncSaveButtons();
  try {
    const updating = saved.activeId && !asNew;
    const rec = updating ? await saved.update(saved.activeId, birthData) : await saved.create(birthData);
    const back = editing?.list ? editing : null;        // editada desde Mis cartas: se queda ahí
    saved.setActive(rec.id);
    if (!back) touchRecent(rec.id);
    saving = false;
    syncSaveButtons();
    closeForm(false);
    note(updating ? "Cambios guardados." : "Carta guardada.");
    if (back) {
      if (back.active && back.active !== rec.id && saved.find(back.active)) {   // la carta abierta era otra: sigue esa
        saved.setActive(back.active);
        fillForm(back.values);
      } else chartStarted = false;                         // era la abierta: al volver a Carta se calcula de nuevo
      syncSaveButtons();
      renderMyCharts();
      return;
    }
    showChart();
    await calculate();                  // lo que se ve es lo que se guardó
  } catch (err) {
    note(err.message, true);
  } finally {
    saving = false;
    syncSaveButtons();
  }
}

$("#saveAs").addEventListener("click", () => persist(true));

// ---------- el formulario: una ventana en el centro, con «Nueva carta» o «Editar los datos» ----------------
// Al cerrarla con la ✕ (o Esc) todo vuelve a como estaba; al calcular, lo que se ve pasa a ser el nuevo punto de partida.
const formDlg = $("#formDlg");
let editing = null;                     // { values, active } de antes de abrir; null con el formulario cerrado
let formBack = null;                    // a dónde vuelve el foco al cerrar
const formOpen = () => formDlg.open;
const hasChart = () => !!birth;

/** Lo que depende de si hay cartas guardadas. */
function syncActions() {
  const none = saved.items.length === 0;
  if (none) root.dataset.nocharts = ""; else delete root.dataset.nocharts;
  $("#edit").hidden = !hasChart();
}

/** kind: "new" (en blanco) o "edit" (los datos de la carta que se está viendo). */
/** item: editar esa carta guardada sin abrirla (desde Mis cartas); al guardar o cancelar, todo vuelve a la carta de antes. */
function openForm(kind, item = null) {
  if (!formOpen()) { editing = { values: readForm(), active: saved.activeId, list: !!item }; formBack = document.activeElement; }
  if (item) { saved.setActive(item.id); fillForm(item); }
  closeCpick(false);
  closeCinfo(false);
  closeCfg(false);
  if (kind === "new") {
    saved.setActive(null);
    fillForm(BLANK);
  }
  note("");
  syncSaveButtons();
  paintFormGroups();
  $("#formTitle").textContent = kind === "new" ? "Nueva carta" : saved.activeId ? "Editar carta" : "Carta sin guardar";
  delArmChart(false);
  $("#formDel").hidden = !saved.activeId;
  if (!formDlg.open) formDlg.showModal();
  paintWhere();
  syncActions();
  form.elements.name.focus({ preventScroll: true });
}

/** cancel: vuelve a los datos de antes de abrir (la ✕). Guardar o elegir otra carta la cierran sin volver atrás. */
function closeForm(cancel) {
  if (!formOpen()) return;
  if (cancel && editing) {
    fillForm(editing.values);
    saved.setActive(editing.active);
    syncSaveButtons();
  }
  editing = null;
  extraGroups = [];                     // los creados con «+ Grupo» y sin usar no quedan
  if (formDlg.open) formDlg.close();
  syncActions();
  if (formBack?.isConnected && formBack.offsetParent !== null) formBack.focus({ preventScroll: true });
  formBack = null;
}

/** El primer paso: con una carta ya a la vista (sin guardar) se guarda esa; si no, una en blanco. */
const createFirst = () => openForm(hasChart() ? "edit" : "new");

$("#edit").addEventListener("click", () => openForm("edit"));
$("#introNew").addEventListener("click", createFirst);
$("#formClose").addEventListener("click", () => closeForm(true));
formDlg.addEventListener("cancel", (e) => { e.preventDefault(); closeForm(true); });          // Esc: como la ✕
// eliminar la carta abierta: dos toques (el primero pide confirmar); después se vuelve al inicio
let delChartTimer = 0;
function delArmChart(on) {
  const b = $("#formDel");
  clearTimeout(delChartTimer);
  b.dataset.arm = on ? "1" : "";
  b.textContent = on ? "¿Eliminar? Tocá de nuevo" : "Eliminar esta carta";
  if (on) delChartTimer = setTimeout(() => delArmChart(false), 6000);      // con el dedo hace falta tiempo para el segundo toque
}
$("#formDel").addEventListener("click", async () => {
  const id = saved.activeId;
  if (!id) return;
  if ($("#formDel").dataset.arm !== "1") { delArmChart(true); return; }
  delArmChart(false);
  const back = editing?.list ? editing : null;
  try {
    await deleteChart(id, back);
  } catch (err) { note(err.message, true); return; }
  editing = null;
  if (formDlg.open) formDlg.close();
  if (!back) go("#inicio");
});
/** Borra una carta guardada. Si era la abierta, la carta se vacía; si no (desde Mis cartas), sigue la que estaba. */
async function deleteChart(id, back = null) {
  const shown = back ? back.active : saved.activeId;
  await saved.remove(id);
  if (imgsReady && imgs.some((i) => i.chart === id)) {          // sus imágenes propias también (las borró la persona)
    images.removeChart(id).then(() => { imgs = imgs.filter((i) => i.chart !== id); paintGalleryN(); }).catch(() => {});
  }
  if (isPinned(id)) setPinned(id, false);
  recentIds = recentIds.filter((x) => x !== id);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds)); } catch {}
  if (shown && shown !== id && saved.find(shown)) {
    if (back) { saved.setActive(shown); fillForm(back.values); }
  } else {
    if (saved.activeId === id) saved.setActive(null);
    fillForm(BLANK);
    chart = null; birth = null;
    chartStarted = false;
    $("#stage").hidden = true;
  }
  syncSaveButtons();
  syncActions();
  if (page === "charts") renderMyCharts();
}

// ---------- sinastría: elegir la otra carta -------------------------------
const partnerSel = $("#partner");
let partnerSig = "";

const shortDate = (iso) => iso.split("-").reverse().join("/");
const partnerItem = () => (partnerId ? saved.find(partnerId) : null);

/** Mantiene la lista de «Comparar con» al día con las cartas guardadas (sin la que está abierta). */
function syncPartners() {
  const candidates = saved.items.filter((it) => it.id !== saved.activeId);
  const sig = JSON.stringify([saved.activeId, partnerId, candidates.map((c) => [c.id, c.name, c.date])]);
  if (sig === partnerSig) return;
  partnerSig = sig;

  const wasPartner = partnerId;
  if (partnerId && !candidates.some((c) => c.id === partnerId)) partnerId = null;

  partnerSel.replaceChildren(
    Object.assign(document.createElement("option"), { value: "", textContent: candidates.length ? "Elegí una carta guardada…" : "No hay otras cartas guardadas" }),
    ...candidates.map((c) => Object.assign(document.createElement("option"), { value: c.id, textContent: `${c.name} · ${shortDate(c.date)}` })),
  );
  partnerSel.value = partnerId || "";
  partnerSel.disabled = !candidates.length;
  $("#partnerHint").textContent = candidates.length ? "" : "Guardá otra carta desde el panel de la izquierda para poder compararlas.";

  if (wasPartner !== partnerId) {
    rememberView();
    if (mode === "syn" && birth) run(load);       // la carta comparada se borró o pasó a ser la abierta
  }
}

partnerSel.addEventListener("change", () => {
  partnerId = partnerSel.value || null;
  partnerSig = "";
  rememberView();
  run(load);
});

// ---------- tránsitos: fecha y hora ---------------------------------------
const tDate = $("#tDate"), tTime = $("#tTime"), tTz = $("#tTz");

function browserTz() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}

/** Fecha y hora de pared "ahora" en una zona. */
function nowIn(tz) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

function setNow() {
  let tz = tTz.value.trim() || browserTz() || (birth && birth.tz) || "UTC";
  let n;
  try { n = nowIn(tz); } catch { tz = "UTC"; n = nowIn(tz); }
  tTz.value = tz;
  tDate.value = n.date;
  tTime.value = n.time;
  if (!$("#calFrom").value) $("#calFrom").value = n.date;
}

/** Instante elegido, o null si falta algún dato (no se calcula a medias). */
function atFromControls() {
  const date = tDate.value, time = tTime.value, tz = tTz.value.trim();
  return date && time && tz ? { date, time, tz } : null;
}

const pad2 = (n) => String(n).padStart(2, "0");

/** Fecha y hora de pared movidas un paso: i1 / i5 (minutos), q (15 min), h, d, w; m y y sobre el calendario. */
function stepWall(date, time, unit, dir) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  let t = Date.UTC(y, m - 1, d, hh, mm);
  const min = { i1: 1, i5: 5, q: 15, h: 60, d: 1440, w: 10080 }[unit];
  if (min) t += dir * min * 60e3;
  else {
    // meses y años sobre el calendario, sin desbordar fin de mes (31 ene + 1 mes = 28/29 feb)
    const total = y * 12 + (m - 1) + dir * (unit === "m" ? 1 : 12);
    const ny = Math.floor(total / 12), nm = total % 12;
    const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    t = Date.UTC(ny, nm, Math.min(d, last), hh, mm);
  }
  const dt = new Date(t);
  return { date: `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`, time: `${pad2(dt.getUTCHours())}:${pad2(dt.getUTCMinutes())}` };
}

function stepTransit(dir) {
  if (!tDate.value || !tTime.value) return;
  const n = stepWall(tDate.value, tTime.value, $("#tStep").value, dir);
  tDate.value = n.date;
  tTime.value = n.time;
  loadSoon();
}

let soonTimer = 0;
function loadSoon() {
  clearTimeout(soonTimer);
  soonTimer = setTimeout(() => { if (mode === "transit" && birth && atFromControls()) run(load); }, 140);
}

$("#tPrev").addEventListener("click", () => stepTransit(-1));
$("#tNext").addEventListener("click", () => stepTransit(1));
$("#tNow").addEventListener("click", () => { setNow(); loadSoon(); paintPill(); });
for (const el of [tDate, tTime, tTz]) el.addEventListener("change", () => { loadSoon(); paintPill(); });
$("#tStep").addEventListener("change", paintPill);

// -- celular, en Tránsitos: los controles de la fecha no ocupan lugar arriba de la rueda. Una pastilla flotante muestra
// la fecha y la hora, con ‹ › para mover el paso elegido; al tocar la fecha sube una hoja con todos los controles.
const PILL_MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function paintPill() {
  const d = tDate.value, t = tTime.value;
  const [y, m, dd] = (d || "").split("-").map(Number);
  $("#tpWhen").textContent = d && m ? `${dd} ${PILL_MES[m - 1]} ${y} · ${t || "--:--"}` : "Elegir fecha";
  const st = $("#tStep");
  $("#tpBy").textContent = `de a ${st.options[st.selectedIndex]?.text || ""}`;
  $("#tpPrev").setAttribute("aria-label", `Retroceder ${st.options[st.selectedIndex]?.text || ""}`);
  $("#tpNext").setAttribute("aria-label", `Avanzar ${st.options[st.selectedIndex]?.text || ""}`);
}
// (la misma hoja sirve para «Mover la hora» en la carta natal: su pastilla y sus controles)
const sheetNatal = () => mode === "natal";
function setTsheet(open, focusBtn = false) {
  document.documentElement.toggleAttribute("data-tsheet", open);
  $("#tpOpen").setAttribute("aria-expanded", String(open && !sheetNatal()));
  $("#npOpen").setAttribute("aria-expanded", String(open && sheetNatal()));
  if (open) { setFab(false); hideFicha(); $(sheetNatal() ? "#nsheetX" : "#tsheetX").focus({ preventScroll: true }); }      // (no al campo de la fecha: en el celular abriría el teclado)
  else if (focusBtn) $(sheetNatal() ? "#npOpen" : "#tpOpen").focus({ preventScroll: true });
}
$("#tpOpen").addEventListener("click", () => setTsheet(!document.documentElement.hasAttribute("data-tsheet")));
$("#tsheetX").addEventListener("click", () => setTsheet(false, true));
$("#tpPrev").addEventListener("click", () => { stepTransit(-1); paintPill(); });
$("#tpNext").addEventListener("click", () => { stepTransit(1); paintPill(); });
document.addEventListener("pointerdown", (e) => {
  const tools = $(sheetNatal() ? "#toolsNatal" : "#toolsTransit"), pill = $(sheetNatal() ? "#npill" : "#tpill");
  if (document.documentElement.hasAttribute("data-tsheet") && !tools.contains(e.target) && !pill.contains(e.target)) setTsheet(false);
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.documentElement.hasAttribute("data-tsheet")) { e.preventDefault(); setTsheet(false, true); }
});

// ---------- carta natal: mover la hora ------------------------------------
// «Mover la hora» corre la fecha y la hora de la carta de a un paso (1 minuto … 1 año) para ver cómo cambia, o para
// buscar la hora justa. No toca la carta guardada: «Volver a la de nacimiento» la deja como estaba y «Guardar esta hora…»
// abre los datos de la carta con la hora nueva. Con la hora movida no se muestran las notas (son de la hora de nacimiento).
let shiftOn = false;           // los controles a la vista
let shiftAt = null;            // { date, time } de pared, en la zona de la carta; null = la hora de nacimiento
let shiftTimer = 0;
const birthAt = () => (birth?.date && birth?.time ? { date: birth.date, time: String(birth.time).slice(0, 5) } : null);
const whenShort = (w) => { const [y, m, d] = w.date.split("-").map(Number); return `${d} ${PILL_MES[m - 1]} ${y}, ${w.time}`; };
/** Cuánto se movió: «+1 h 15 min», «−2 días 3 h», «+1 año 2 meses» (sobre el calendario). */
function shiftText() {
  const a = birthAt(), b = shiftAt;
  if (!a || !b) return "";
  const parts = (w) => [...w.date.split("-").map(Number), ...w.time.split(":").map(Number)];
  const ms = (p) => Date.UTC(p[0], p[1] - 1, p[2], p[3], p[4]);
  let lo = parts(a), hi = parts(b), sign = "+";
  if (ms(hi) < ms(lo)) { [lo, hi] = [hi, lo]; sign = "−"; }
  let [Y, M, D, H, I] = hi.map((v, i) => v - lo[i]);
  if (I < 0) { I += 60; H--; }
  if (H < 0) { H += 24; D--; }
  if (D < 0) { M--; D += new Date(Date.UTC(hi[0], hi[1] - 1, 0)).getUTCDate(); }
  if (M < 0) { M += 12; Y--; }
  const out = [];
  if (Y) out.push(`${Y} ${Y === 1 ? "año" : "años"}`);
  if (M) out.push(`${M} ${M === 1 ? "mes" : "meses"}`);
  if (D) out.push(`${D} ${D === 1 ? "día" : "días"}`);
  if (H) out.push(`${H} h`);
  if (I) out.push(`${I} min`);
  return sign + out.join(" ");
}
function paintShift() {
  const show = shiftOn && mode === "natal";
  document.documentElement.toggleAttribute("data-nshift", show);
  $("#toolsNatal").hidden = !show;
  $("#shiftBtn").setAttribute("aria-pressed", String(shiftOn));
  const b = birthAt(), st = $("#nStep"), step = st.options[st.selectedIndex]?.text || "";
  if (!b) return;
  const w = shiftAt || b;
  $("#nShift").innerHTML = shiftAt
    ? `<strong>${esc(whenShort(w))}</strong><span class="nshift-by">${esc(shiftText())}</span>`
    : `<strong>${esc(whenShort(w))}</strong> · ${birth?.notime ? "hora de prueba" : "la hora de nacimiento"}`;
  $("#nBack").disabled = !shiftAt;
  $("#nBack").textContent = birth?.notime ? "Volver a las 12:00" : "Volver a la de nacimiento";
  $("#nSave").disabled = !shiftAt && !birth?.notime;
  $("#npWhen").textContent = whenShort(w);
  $("#npBy").textContent = shiftAt ? `${shiftText()} · de a ${step}` : `de a ${step}`;
  for (const [id, dir] of [["#nPrev", "Retroceder"], ["#nNext", "Avanzar"], ["#npPrev", "Retroceder"], ["#npNext", "Avanzar"]]) $(id).setAttribute("aria-label", `${dir} ${step}`);
}
function stepNatal(dir) {
  const b = birthAt();
  if (!b) return;
  const cur = shiftAt || b;
  const n = stepWall(cur.date, cur.time, $("#nStep").value, dir);
  shiftAt = n.date === b.date && n.time === b.time ? null : n;
  paintShift();
  clearTimeout(shiftTimer);
  shiftTimer = setTimeout(() => { if (mode === "natal" && birth) run(load); }, 140);
}
function clearShift(reload = true) {
  const had = !!shiftAt;
  shiftAt = null;
  paintShift();
  if (had && reload && mode === "natal" && birth) run(load);
}
$("#shiftBtn").addEventListener("click", () => {
  setFab(false);
  if (birth?.notime) { if (shiftOn) endProbe(); else startProbe(); return; }     // sin hora: es «Probar horas»
  shiftOn = !shiftOn;
  if (!shiftOn) { if (document.documentElement.hasAttribute("data-tsheet")) setTsheet(false); clearShift(); }
  else paintShift();
});
$("#nPrev").addEventListener("click", () => stepNatal(-1));
$("#nNext").addEventListener("click", () => stepNatal(1));
$("#npPrev").addEventListener("click", () => stepNatal(-1));
$("#npNext").addEventListener("click", () => stepNatal(1));
$("#nStep").addEventListener("change", paintShift);
$("#nBack").addEventListener("click", () => clearShift());
$("#nSave").addEventListener("click", () => {
  if (!shiftAt && !birth?.notime) return;
  const at = shiftAt || birthAt();
  setTsheet(false);
  openForm("edit");
  setNoTime(false, false);                       // guardar una hora: ya se sabe (o se elige) la hora
  form.elements.date.value = at.date;
  form.elements.time.value = at.time;
  form.elements.time.dispatchEvent(new Event("input", { bubbles: true }));
});
$("#npOpen").addEventListener("click", () => setTsheet(!document.documentElement.hasAttribute("data-tsheet")));
$("#nsheetX").addEventListener("click", () => setTsheet(false, true));

/** El aviso de «sin hora» arriba de la carta (en todas las pantallas), con «Probar horas» o «Volver a sin hora». */
function paintNoTimeBar(c) {
  const bar = $("#noTimeBar");
  bar.hidden = !birth?.notime;
  if (bar.hidden) return;
  bar.innerHTML = c.notime
    ? `<span><strong>Hora desconocida:</strong> sin Ascendente ni casas. ${esc(moonRange(c))}</span>` +
      (mode === "natal" ? `<button type="button" class="sub-btn" id="probeBtn">Probar horas</button>` : "")
    : `<span><strong>Probando horas:</strong> ${esc(String(c.input.time).slice(0, 5))}. La de nacimiento no se sabe; el Ascendente y las casas cambian con la hora.</span>` +
      `<button type="button" class="sub-btn" id="probeEnd">Volver a sin hora</button>`;
}
$("#noTimeBar").addEventListener("click", (e) => {
  if (e.target.closest("#probeBtn")) startProbe();
  else if (e.target.closest("#probeEnd")) endProbe();
});

// ---------- cálculo -------------------------------------------------------
let seq = 0;

// Por POST: los datos de nacimiento no tienen que viajar en la URL (quedarían en los registros del hosting).
const fetchNatal = (v) => compute.chart(natalBody(v));

/** Pide al servidor lo que necesita la vista actual y la dibuja. */
// «Calculando»: si el cálculo de la carta tarda más de un instante, la rueda y las tablas se atenúan con un círculo que gira
// (la primera vez, sin carta todavía, un cartel «Calculando la carta…»). Así no parece que la app no hizo nada.
let calcTimer = 0;
function chartBusy(on) {
  clearTimeout(calcTimer);
  if (on) {
    calcTimer = setTimeout(() => {
      root.toggleAttribute("data-calc", true);
      $("#chartWait").hidden = !$("#stage").hidden || !$("#error").hidden;
    }, 150);
  } else {
    root.toggleAttribute("data-calc", false);
    $("#chartWait").hidden = true;
  }
}
async function load() {
  const my = ++seq;
  chartBusy(true);
  try { await loadNow(my); } finally { if (my === seq) chartBusy(false); }
}
// Sin hora de nacimiento: la carta se calcula a las 12:00 y se muestra sin Ascendente, Medio Cielo ni casas. La rueda se
// orienta con 0° de Aries a la izquierda (la «rueda natural»): cada planeta queda en el sector de su signo. «Probar horas»
// (o «Mover la hora») muestra la carta entera con la hora que se va eligiendo.
const signHouse = (lon) => Math.floor((((lon % 360) + 360) % 360) / 30) + 1;
const hideHouses = () => !!birth?.notime && !(mode === "natal" && shiftOn);
function maskChart(c) {
  return {
    ...c, notime: true, angles: { asc: 0, mc: 270 },
    houses: { ...c.houses, cusps: Array.from({ length: 12 }, (_, i) => i * 30) },
    bodies: c.bodies.map((b) => ({ ...b, house: signHouse(b.lon) })), house_reach: [],
  };
}
/** Dónde puede estar la Luna en un día sin hora (se mueve unos 13° por día): en un signo o entre dos. */
function moonRange(c) {
  const m = c.bodies.find((b) => b.id === "moon");
  if (!m) return "";
  const v = Math.abs(m.speed || 13.2) / 2;
  const a = signHouse(m.lon - v) - 1, b = signHouse(m.lon + v) - 1;
  return a === b ? `La Luna está en ${SIGNS[a]} todo el día.` : `La Luna cambia de signo ese día: puede estar en ${SIGNS[a]} o en ${SIGNS[b]}.`;
}
function startProbe() {
  shiftOn = true;
  if ([...$("#nStep").options].some((o) => o.value === "h")) $("#nStep").value = "h";
  paintShift();
  run(load);
}
function endProbe() {
  shiftOn = false; shiftAt = null;
  if (document.documentElement.hasAttribute("data-tsheet")) setTsheet(false);
  paintShift();
  run(load);
}

async function loadNow(my) {
  const v = birth;
  let next;
  if (mode === "transit" && atFromControls()) {
    const r = await compute.transits(natalBody(v), atFromControls());
    next = { chart: r.natal, transit: r, syn: null };
  } else if (mode === "syn" && partnerItem()) {
    const r = await compute.synastry(natalBody(v), partnerBody(partnerItem(), v));
    next = { chart: r.a, transit: null, syn: r };
  } else {
    next = { chart: await fetchNatal(shiftAt && mode === "natal" ? { ...v, ...shiftAt } : v), transit: null, syn: null };
  }
  if (my !== seq) return;                 // mientras tanto se pidió otra cosa
  ({ chart, transit, syn } = next);
  if (!next.transit && !next.syn) rememberPos(chart);
  if (hideHouses()) {
    chart = maskChart(chart);
    if (transit) transit = { ...transit, bodies: transit.bodies.map((b) => ({ ...b, house: signHouse(b.lon) })) };
  }
  render();
}

async function run(fn) {
  try { await fn(); } catch (err) { showError(err); }
}

async function calculate() {
  primeChart();
  birth = readForm();
  shiftAt = null; shiftOn = false;           // otra carta (o la misma con datos nuevos): vuelve a la hora de nacimiento
  remember();
  try { await run(load); } finally {
    if (formOpen()) editing = { values: readForm(), active: saved.activeId };   // la ✕ ya no vuelve más atrás de esto
    syncActions();
  }
}

function showError(err) {
  const offline = err instanceof TypeError;
  const pub = isPublic();
  $("#error").hidden = false;
  $("#intro").hidden = true;
  $("#error").innerHTML = `<strong>${offline ? (pub ? "No se pudo conectar con el servidor" : "No encuentro el servidor local") : "No se pudo calcular"}</strong>` +
    (offline
      ? (pub
        ? "Si hace un rato que nadie la usa, la página puede tardar hasta un minuto en despertar. Esperá un momento y recargá."
        : "La ventana de Terminal que inició la app tiene que seguir abierta. Volvé a abrir <em>iniciar.command</em> y recargá esta página.")
      : "");
  if (!offline) $("#error").append(document.createTextNode(err.message));
  $("#stage").hidden = true;
  $("#printBtn").hidden = true;
  $("#spillBtn").hidden = true;
  $("#notesBtn").hidden = true;
  $("#shiftBtn").hidden = true;
  $("#warnings").hidden = true;
  $("#timeNote").hidden = true;
  paintBar();
}

// ---------- presentación --------------------------------------------------
const longDate = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric" });
const dateOf = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };

function header(c) {
  const name = c.input.name;
  const where = c.input.place || `${c.input.lat}°, ${c.input.lon}°`;
  if (mode === "transit" && transit) {
    const at = transit.at;
    $("#title").textContent = `Tránsitos sobre ${name || "la carta natal"}`;
    $("#sub").textContent =
      `${longDate.format(dateOf(at.date))}, ${at.time} (${at.tz || at.offset_label}). ` +
      `Adentro, la carta natal; afuera, los planetas en tránsito.`;
    document.title = `Tránsitos · ${name || "Carta natal"}`;
  } else if (mode === "syn" && syn) {
    const A = syn.a.input.name || "Carta A", B = syn.b.input.name || "Carta B";
    $("#title").textContent = `${A} y ${B}`;
    $("#sub").textContent =
      `Adentro, ${A} con sus casas; afuera, ${B}. Los aspectos cruzados usan los mismos orbes que la carta natal.`;
    document.title = `${A} y ${B} · Sinastría`;
  } else {
    const [y, m, d] = c.input.date.split("-").map(Number);
    $("#title").textContent = name || "Carta natal";
    const moved = shiftAt && c.input.date === shiftAt.date && String(c.input.time).slice(0, 5) === shiftAt.time;
    const b = birthAt();
    if (birth?.notime) {
      const day = longDate.format(new Date(y, m - 1, d));
      $("#sub").textContent = c.notime ? `${day}, hora desconocida, en ${where}.` : `${day}, ${String(c.input.time).slice(0, 5)} (hora de prueba), en ${where}.`;
      document.title = name ? `${name} · Carta natal` : "Carta natal";
      return;
    }
    $("#sub").innerHTML = esc(`${longDate.format(new Date(y, m - 1, d))}, ${c.input.time} en ${where}. `) +
      (moved ? `<span class="sub-shift">Hora movida ${esc(shiftText())}</span> ${esc(`(la de nacimiento: ${b.date === shiftAt.date ? b.time : whenShort(b)}). `)}` : "") +
      esc(`Casas ${c.houses.system_name}${c.bodies.some((b) => b.id === "node") ? `, nodo ${c.node_kind === "mean" ? "medio" : "verdadero"}` : ""}.`);
    document.title = name ? `${name} · Carta natal` : "Carta natal";
  }
}

/** Datos del anillo exterior según la vista, o null en la rueda natal simple. */
function outerRing() {
  if (mode === "transit" && transit) {
    return {
      bodies: transit.bodies,
      aspects: vis(transit.aspects).filter((a) => a.orb <= orbMax),
      short: "tránsito", houseWord: "casa natal", label: "los planetas en tránsito",
    };
  }
  if (mode === "syn" && syn) {
    const houseIn = Object.fromEntries(syn.overlay.b_in_a.map((o) => [o.id, o.house]));
    const A = syn.a.input.name || "Carta A", B = syn.b.input.name || "Carta B";
    return {
      bodies: syn.b.bodies.map((b) => ({ ...b, house: chart?.notime ? signHouse(b.lon) : houseIn[b.id] })),
      angles: partnerItem()?.notime ? undefined : syn.b.angles,
      aspects: vis(syn.aspects).filter((a) => a.orb <= orbMax),
      short: B, houseWord: `casa de ${A}`, label: B,
    };
  }
  return null;
}

// El selector de «Viajes»: una ficha por planeta (con cuántas casas visita) y una por casa (con cuántos viajeros llegan), marcadas o no.
$("#tripHouses").innerHTML = HOUSES.map((h) =>
  `<button type="button" class="trip-chip hs" data-h="${h}" aria-pressed="true"><span class="hn">${roman(h)}</span><span class="tp-n"></span></button>`).join("");
$("#tripChips").innerHTML = TRIP_PLANETS.map((id) =>
  `<button type="button" class="trip-chip" data-id="${id}" aria-pressed="true"><span class="g" aria-hidden="true">${glyphHTML(id)}</span><span class="tp-n"></span></button>`).join("");
let tripPop = false;          // el filtro abierto (se abre con la flechita de «Viajes»)
function syncTripPick(all) {
  $("#tripMore").hidden = !all;
  if (!all) tripPop = false;
  $("#tripPick").hidden = !all || !tripPop;
  $("#tripMore").setAttribute("aria-expanded", String(!!all && tripPop));
  // en el botón, cuántos se dibujan si no son todos («Viajes 7/10»)
  const on = tripBy === "planet" ? TRIP_PLANETS.filter((id) => tripSel.has(id)).length : tripHSel.size;
  const tot = tripBy === "planet" ? TRIP_PLANETS.length : HOUSES.length;
  $("#tripCount").hidden = !all || on === tot;
  $("#tripCount").textContent = `${on}/${tot}`;
  $("#tripMore").setAttribute("aria-label", all && on !== tot ? `Filtrar los viajes (se dibujan ${on} de ${tot} ${tripBy === "planet" ? "planetas" : "casas"})` : "Filtrar los viajes");
  if (!all) return;
  for (const b of $("#tripBy").children) b.setAttribute("aria-pressed", b.dataset.by === tripBy);
  $("#tripPlanetRow").hidden = tripBy !== "planet";
  $("#tripHouseRow").hidden = tripBy !== "house";
  for (const b of $("#tripChips").children) {
    const id = b.dataset.id, n = all.filter((g) => g.id === id).length;
    b.setAttribute("aria-pressed", tripSel.has(id));
    b.classList.toggle("none", n === 0);
    b.querySelector(".tp-n").textContent = n || "";
    const txt = `${BODY[id].name}: ${n === 0 ? "sin viajes" : n === 1 ? "viaja a 1 casa" : `viaja a ${n} casas`}`;
    b.title = txt; b.setAttribute("aria-label", txt);
  }
  for (const b of $("#tripHouses").children) {
    const h = +b.dataset.h, n = all.filter((g) => g.to === h).length;
    b.setAttribute("aria-pressed", tripHSel.has(h));
    b.classList.toggle("none", n === 0);
    b.querySelector(".tp-n").textContent = n || "";
    const txt = `Casa ${roman(h)}: ${n === 0 ? "no llega ningún planeta" : n === 1 ? "llega 1 planeta" : `llegan ${n} planetas`}`;
    b.title = txt; b.setAttribute("aria-label", txt);
  }
  $("#tripAll").disabled = TRIP_PLANETS.every((id) => tripSel.has(id));
  $("#tripNone").disabled = tripSel.size === 0;
  $("#tripHAll").disabled = HOUSES.every((h) => tripHSel.has(h));
  $("#tripHNone").disabled = tripHSel.size === 0;
}
/** Abre o cierra el filtro: en escritorio, flotando debajo de la flechita; en el celular, una hoja desde abajo (style.css). */
function setTripPop(on, focusBtn = false) {
  tripPop = on && !$("#tripMore").hidden;
  const pop = $("#tripPick"), btn = $("#tripMore");
  pop.hidden = !tripPop;
  btn.setAttribute("aria-expanded", String(tripPop));
  if (tripPop) {
    hideFicha();
    placeTripPop();
    (pop.querySelector("#tripBy [aria-pressed=true]") || pop.querySelector("button"))?.focus({ preventScroll: true });
  } else if (focusBtn) btn.focus({ preventScroll: true });
}
function placeTripPop() {
  const pop = $("#tripPick"), btn = $("#tripMore");
  pop.style.left = pop.style.top = "";
  if (matchMedia(PHONE_MQ).matches) return;           // en el celular, la hoja de abajo la ubica la CSS
  const par = pop.offsetParent?.getBoundingClientRect() || { left: 0 };     // que no se salga de la ventana (con la barra de arriba, puede pasar a la izquierda de los botones)
  const min = 8 - par.left, max = document.documentElement.clientWidth - 8 - par.left - pop.offsetWidth;
  pop.style.left = `${Math.round(Math.max(min, Math.min(btn.offsetLeft + btn.offsetWidth - pop.offsetWidth, max)))}px`;
  pop.style.top = `${btn.offsetTop + btn.offsetHeight + 6}px`;
}
$("#tripMore").addEventListener("click", () => setTripPop(!tripPop));
$("#tripPopX").addEventListener("click", () => setTripPop(false, true));
document.addEventListener("pointerdown", (e) => {
  if (tripPop && !$("#tripPick").contains(e.target) && !$("#tripMore").contains(e.target)) setTripPop(false);
}, true);
document.addEventListener("keydown", (e) => { if (tripPop && e.key === "Escape") { e.preventDefault(); setTripPop(false, true); } });
addEventListener("resize", () => { if (tripPop) placeTripPop(); });

const flip = (set, x) => { const s = new Set(set); s.has(x) ? s.delete(x) : s.add(x); return s; };
$("#tripPick").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t || !chart) return;
  if (t.dataset.by) { if (t.dataset.by === tripBy) return; tripReset(t.dataset.by); }
  else if (t.id === "tripAll") tripSel = new Set(TRIP_PLANETS);
  else if (t.id === "tripNone") tripSel = new Set();
  else if (t.dataset.id) tripSel = flip(tripSel, t.dataset.id);
  else if (t.id === "tripHAll") tripHSel = new Set(HOUSES);
  else if (t.id === "tripHNone") tripHSel = new Set();
  else if (t.dataset.h) tripHSel = flip(tripHSel, +t.dataset.h);
  else return;
  drawWheel();
});

function drawWheel() {
  const outer = outerRing();
  const allTrips = tripsOn && !outer && mode === "natal" ? groupTrips(computeTrips(chart, tripCfg, reachData())) : null;
  const trips = allTrips ? allTrips.filter((g) => (tripBy === "planet" ? tripSel.has(g.id) : tripHSel.has(g.to))).map((g) => ({ ...g, words: groupWords(g) })) : null;
  syncTripPick(allTrips);
  hideFicha();
  wheel = renderWheel($("#wheel"), { ...chart, aspects: vis(chart.aspects) }, { outer, reach: spillOn && mode === "natal" ? reachData() : null, trips, onFocus: highlightRows, onClear: () => highlightRows(null), onPick: interpOn ? openReading : null });
  const clear0 = wheel.clear;
  wheel.clear = () => { clear0(); hideFicha(); };       // soltar lo resaltado (cerrar una lectura, cambiar de pestaña) también cierra la ficha
  $("#outKey").hidden = !outer;
  $("#reachKey").hidden = !(spillOn && !outer && reachData().length);
  $("#tripKey").hidden = !(trips && trips.length);
  if (outer) $("#outKeyText").textContent = mode === "transit" ? "Tránsitos" : outer.short;
  if (typeof paintNoteMarks === "function") { paintNoteMarks(); paintLit(); }
  fitWheel();
  wheelZoom.apply(`${chart.input.name || ""}|${chart.input.place || ""}|${chart.input.lat},${chart.input.lon}`);
}
// zoom y pantalla completa de la rueda (zoom.js)
const wheelZoom = initZoom($("#wheel"), { info: () => ({ title: $("#title").textContent, sub: $("#sub").textContent }) });

// La rueda y su leyenda entran en la pantalla: el lugar que queda debajo de lo que hay arriba de la rueda (encabezado,
// modos, fecha de los tránsitos, el selector de viajes), sin bajar de 440 px. Se recalcula si algo de eso cambia de alto.
// En escritorio ancho, para que la rueda sea más grande: el encabezado va en una fila (los modos y botones a la derecha
// del nombre) y, si al costado de la rueda sobra lugar, la leyenda pasa a una columna en su rincón de abajo a la izquierda.
const deskWide = matchMedia("screen and (min-width: 821px)");
function fitWheel() {
  const svg = $("#wheel"), root = document.documentElement;
  if ($("#stage").hidden || !svg.isConnected) return;
  const fig = svg.parentElement, legend = fig.querySelector(".legend");
  root.toggleAttribute("data-headrow", deskWide.matches && $("#chartPage").clientWidth >= 1080);
  paintMerge();
  const top = svg.getBoundingClientRect().top + scrollY;
  const free = innerHeight - top - 16;
  // la leyenda va siempre en una banda justo debajo de la rueda (antes, si entraba, iba al rincón de abajo a la izquierda)
  root.removeAttribute("data-legend-side");
  const room = Math.max(440, Math.floor(!legend ? free : free - legend.offsetHeight - 8));
  if (room !== fitWheel.room) { fitWheel.room = room; root.style.setProperty("--wheel-room", `${room}px`); }
}
/**
 * Escritorio ancho, en la carta: el nombre (con la lupa y la info), los modos y los botones de la carta van en la barra de
 * arriba (style.css, data-tbmerge). El nombre empieza después del botón de las secciones y termina antes de los modos.
 */
function paintMerge() {
  const on = page === "chart" && deskWide.matches && innerWidth >= 900 && !$("#stage").hidden;
  root.toggleAttribute("data-tbmerge", on);
  if (!on) return;
  const l = $("#appMenuBtn").getBoundingClientRect().right + 14;
  const right = [$("#theme"), $("#cfgBtn")].find((e) => e.offsetParent);       // (en pergamino no está el botón del tema)
  const r = innerWidth - right.getBoundingClientRect().left + 12;
  root.style.setProperty("--tb-l", `${Math.round(l)}px`);
  root.style.setProperty("--tb-r", `${Math.round(r)}px`);
  root.style.setProperty("--tb-mb", `${Math.round($("#chartPage > .modebar").offsetWidth)}px`);
}
{
  let raf = 0;
  const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fitWheel); };
  addEventListener("resize", soon);
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(soon);
    for (const sel of ["#chartPage > .head", "#timeNote", "#warnings", ".modebar", "#toolsTransit", "#toolsNatal", "#toolsSyn", "#error", "#tripPick", ".wheel-fig .legend", ".wheel-fig"]) {
      const el = document.querySelector(sel);
      if (el) ro.observe(el);
    }
  }
}

function render() {
  const c = chart;
  $("#error").hidden = true;
  $("#intro").hidden = true;
  $("#stage").hidden = false;
  $("#printBtn").hidden = false;
  root.toggleAttribute("data-notime", !!c.notime);
  $("#spillBtn").hidden = mode !== "natal" || !!c.notime;
  $("#notesBtn").hidden = mode !== "natal";
  $("#shiftBtn").hidden = mode !== "natal";
  $("#tripBtn").hidden = mode !== "natal" || !!c.notime;
  paintShift();
  header(c);
  paintNoTimeBar(c);
  $("#sky3dTab").hidden = $("#sky3dBtn").hidden = !!c.notime;      // sin hora no hay horizonte que mostrar
  if (c.notime) sky3d.hide();
  paintBar();
  paintTitlePick();
  closeCinfo(false);

  const t = c.time;
  const timeNote = $("#timeNote");
  timeNote.textContent = c.notime ? `Sin hora de nacimiento: calculada a las 12:00 (${t.offset_label}).` :
    `${c.input.time} locales equivalen a ${t.utc.slice(11, 16)} UTC (${t.offset_label}).` +
    (t.manual ? " Offset fijado a mano." : t.dst ? " Horario de verano vigente." : "");
  timeNote.hidden = false;

  const warnings = [...(mode === "syn" && syn ? syn.warnings
    : mode === "transit" && transit ? [...c.warnings, ...transit.warnings.map((w) => `Fecha del tránsito: ${w}`)]
    : c.warnings)];
  if (staleOrbs()) warnings.push("El servidor de la app es de una versión anterior: no aplica los orbes de Configuración ni calcula los planetas cerca de cúspide. Cerrá la ventana de Carta natal, esperá unos segundos y volvé a abrirla.");
  const w = $("#warnings");
  w.hidden = !warnings.length;
  w.replaceChildren(...warnings.map((text) => {
    const p = document.createElement("p");
    p.style.margin = "0";
    p.textContent = text;
    return p;
  }));

  if (!notesOn()) closeNote(false);
  else restoreNotes();
  drawWheel();
  renderPositions(c);
  renderHouses(c);
  renderTrips(c);
  renderTransitList();
  renderAspects();
  renderStair();
  renderGrid();
  renderElements();
  renderOverlay();
  renderNotes();
  if ($("#notesDlg").open) $("#notesDlgTitle").textContent = c.input?.name || "Carta natal";
  applyTabs();
  paintNoteMarks();
  sky3d.refresh();                       // con Cielo 3D abierto y otra carta elegida, el cielo pasa a ser el de esa
}

function renderPositions(c) {
  const reach = spillOn && mode === "natal" ? new Map(reachData().map((r) => [r.id, r])) : new Map();
  const notes = notesOn();
  const row = (id, lon, house, retro) => {
    const s = split(lon);
    return `<tr data-id="${id}">
      <td>${mark(id)}${BODY[id].name}</td>
      <td><span class="g">${signHTML(s.sign)}</span>${SIGNS[s.sign]}</td>
      <td class="num">${fmtPos(lon)}${retro ? '<span class="rx-t" title="Retrógrado">R</span>' : ""}</td>
      <td class="num hcol">${house}${reachChip(reach.get(id))}</td>${notes ? `<td class="ncell">${noteBtn(id === "asc" || id === "mc" ? id : keyPl(id), BODY[id].name)}</td>` : ""}</tr>`;
  };
  let html = `<table><thead><tr><th>Cuerpo</th><th>Signo</th><th class="num">Posición</th><th class="num hcol">Casa</th>${notes ? '<th class="ncell"><span class="sr">Nota</span></th>' : ""}</tr></thead><tbody>`;
  if (!c.notime) html += row("asc", c.angles.asc, "—") + row("mc", c.angles.mc, "—");
  c.bodies.forEach((b, i) => {
    html += row(b.id, b.lon, b.house, b.retro).replace("<tr ", i === 0 && !c.notime ? '<tr class="sep" ' : "<tr ");
  });
  $("#panel-pos").innerHTML = html + "</tbody></table>" + (reach.size ? reachNote() : "");
}

/** Qué dice «Cerca de cúspide» de un planeta: «→ 11» si cuenta en la casa que sigue y no en la suya, «+ 11» si cuenta en las dos. */
const reachTip = (r) => `${BODY[r.id].name}: a ${fmtOrb(r.dist)} de la cúspide de la casa ${r.also}; ` +
  (r.kind === "pass" ? `cuenta en la ${r.also} y no en la ${r.house}` : `cuenta en las dos, la ${r.house} y la ${r.also}`);
function reachChip(r) {
  if (!r) return "";
  return `<span class="reach-chip ${r.kind}" title="${reachTip(r)}">${r.kind === "pass" ? "→" : "+"} ${r.also}</span>`;
}
/** Explicación de las marcas, con los orbes que se están usando. */
function reachNote() {
  const [ca, co] = orbs.cusp, [sa, so] = orbs.span;
  return `<p class="fine tight reach-note"><span class="reach-chip pass">→ N</span> le faltan hasta ${fmtGrad(ca)} (cúspide angular) o ${fmtGrad(co)} (otras) para la cúspide de la casa N: cuenta en la N y no en la suya. ` +
    `<span class="reach-chip both">+ N</span> le faltan hasta ${fmtGrad(sa)} (angular) o ${fmtGrad(so)} (otras): cuenta en las dos. Los orbes se cambian en Configuración.</p>`;
}
const fmtGrad = (n) => `${String(n).replace(".", ",")}°`;

function renderHouses(c) {
  const reach = spillOn && mode === "natal" ? reachData() : [];
  const passed = new Set(reach.filter((r) => r.kind === "pass").map((r) => r.id));       // cuentan en la casa que sigue, no en la suya
  const notes = mode === "natal" && notesOn();
  let html = `<table><thead><tr><th>Casa</th><th>Cúspide</th><th class="num">Posición</th><th>Contiene</th>${notes ? '<th class="ncell"><span class="sr">Nota</span></th>' : ""}</tr></thead><tbody>`;
  c.houses.cusps.forEach((lon, i) => {
    const s = split(lon);
    const inside = c.bodies.filter((b) => b.house === i + 1 && !passed.has(b.id))
      .map((b) => `<span class="g" title="${BODY[b.id].name}">${glyphHTML(b.id)}</span>`).join("") +
      // los que vienen de la casa anterior («Cerca de cúspide»): con borde macizo si cuentan solo acá, punteado si cuentan en las dos
      reach.filter((r) => r.also === i + 1)
        .map((r) => `<span class="g also ${r.kind}" title="${reachTip(r)}">${glyphHTML(r.id)}</span>`).join("");
    html += `<tr><td class="num" style="text-align:left">${i + 1}</td>
      <td><span class="g">${signHTML(s.sign)}</span>${SIGNS[s.sign]}</td>
      <td class="num">${fmtPos(lon)}</td><td class="contains">${inside}</td>${notes ? `<td class="ncell">${noteBtn(keyHouse(i + 1), `casa ${i + 1}`)}</td>` : ""}</tr>`;
  });
  $("#panel-casas").innerHTML = html + "</tbody></table>" +
    (reach.length ? `<p class="fine tight reach-note">Con borde: planetas de la casa anterior que cuentan acá, macizo si cuentan solo en esta y punteado si cuentan en las dos (ver los orbes en Configuración).</p>` : "");
}

// -- viajes de los planetas por las casas: la notación del pizarrón, y al tocar una fila, la explicación en palabras
function renderTrips(c) {
  const el = $("#panel-viajes");
  if (mode !== "natal") { el.innerHTML = ""; return; }
  const trips = computeTrips(c, tripCfg, c === chart ? reachData() : (c.orbs_v === ORBS_VERSION ? c.house_reach || [] : []));
  let html = "";
  for (const type of TRIP_TYPES) {
    const rows = trips.map((t, i) => [t, i]).filter(([t]) => t.type === type);
    html += `<h4 class="trip-h">${TRIP_TITLES[type]}<span class="trip-n">${rows.length}</span></h4>`;
    html += rows.length
      ? `<ul class="trips">${rows.map(([t, i]) => `<li data-id="${t.id}"><button type="button" class="trip-row" data-trip="${i}" aria-expanded="false" aria-label="${esc(tripPlain(t))}">${tripNotation(t)}</button>` +
        `<p class="trip-words" hidden>${esc(tripWords(t))}</p></li>`).join("")}</ul>`
      : `<p class="fine tight trip-none">Ninguno.</p>`;
  }
  const hard = tripCfg.asp.map((t) => ASPECT[t].name.toLowerCase());
  const list = hard.length > 1 ? `${hard.slice(0, -1).join(", ")} y ${hard.at(-1)}` : hard[0];
  html += `<p class="fine tight trip-note">${hard.length ? `Aspectos duros: ${list}.` : "No hay aspectos duros elegidos: solo cuentan los viajes por eje."} ` +
    `Pegado a la cúspide: hasta ${fmtGrad(tripCfg.cusp[0])} (angular) o ${fmtGrad(tripCfg.cusp[1])} (otras). Regentes modernos. ` +
    `Tocá un viaje para leerlo; todo se cambia en Configuración, «Viajes de planetas».</p>`;
  el.innerHTML = html;
}
$("#panel-viajes").addEventListener("click", (e) => {
  const row = e.target.closest(".trip-row");
  if (!row) return;
  const words = row.parentElement.querySelector(".trip-words");
  words.hidden = !words.hidden;
  row.setAttribute("aria-expanded", !words.hidden);
});

const needPartner = `<p class="muted pad">Elegí arriba una carta guardada para compararla con la que tenés abierta.</p>`;
const retroTag = (on) => (on ? '<span class="rx-t" title="Retrógrado">R</span>' : "");

// -- tránsitos: dónde está cada planeta y en qué casa natal cae
function renderTransitList() {
  const el = $("#panel-tpos");
  if (!transit) { el.innerHTML = ""; return; }
  let html = `<table><thead><tr><th>Cuerpo</th><th>Signo</th><th class="num">Posición</th><th class="num hcol">Casa</th></tr></thead><tbody>`;
  for (const b of transit.bodies) {
    const s = split(b.lon);
    html += `<tr data-id="o:${b.id}">
      <td>${mark(b.id)}${BODY[b.id].name}</td>
      <td><span class="g">${signHTML(s.sign)}</span>${SIGNS[s.sign]}</td>
      <td class="num">${fmtPos(b.lon)}${retroTag(b.retro)}</td>
      <td class="num hcol">${b.house}</td></tr>`;
  }
  el.innerHTML = html + `</tbody></table>` + (chart?.notime ? "" : `<p class="fine tight">Casa: la de la carta natal que cada planeta recorre en este momento.</p>`);
}

// -- aspectos: natal, tránsito→natal o carta A↔B
function renderAspects() {
  if (!chart) return;
  const cross = mode === "transit" ? transit : mode === "syn" ? syn : null;
  if (mode === "syn" && !syn) {
    $("#aspCount").textContent = "";
    $("#aspTable").innerHTML = needPartner;
    return;
  }
  const all = vis(cross ? cross.aspects : chart.aspects);
  const list = all.filter((a) => a.orb <= orbMax);
  $("#aspCount").textContent = list.length === 1 ? "1 aspecto" : `${list.length} aspectos`;
  if (!list.length) {
    $("#aspTable").innerHTML = `<p class="muted">No hay aspectos con ese orbe. Probá con un orbe mayor.</p>`;
    return;
  }

  const trBody = (id) => transit.bodies.find((b) => b.id === id);
  const isTransit = mode === "transit";
  const heads = isTransit ? "Tránsito · Natal" : mode === "syn" ? `${esc(syn.a.input.name || "A")} · ${esc(syn.b.input.name || "B")}` : "Aspecto";
  const phaseCol = mode !== "syn";
  const notes = !cross && notesOn();
  let html = `<table><thead><tr><th>${heads}</th><th></th><th class="num">Orbe</th>${phaseCol ? "<th>Fase</th>" : ""}${notes ? '<th class="ncell"><span class="sr">Nota</span></th>' : ""}</tr></thead><tbody>`;
  for (const a of list) {
    const A = ASPECT[a.type];
    const phase = a.applying === null ? "" : a.applying ? "aplicativo" : "separativo";
    const b = cross ? "o:" + a.b : a.b;
    const pair = isTransit
      ? `${mark(a.b)}${retroTag(trBody(a.b).retro)}<span class="a-ic ${A.cls}">${A.icon}</span>${mark(a.a)}`
      : `${mark(a.a)}<span class="a-ic ${A.cls}">${A.icon}</span>${mark(a.b)}`;
    html += `<tr data-a="${a.a}" data-b="${b}">
      <td class="pair">${pair}</td>
      <td class="small">${A.name}</td>
      <td class="num">${fmtOrb(a.orb)}</td>
      ${phaseCol ? `<td class="small muted">${phase}</td>` : ""}${notes ? `<td class="ncell">${noteBtn(keyAsp(a.a, a.b), `${bodyName(a.a)} ${A.name.toLowerCase()} ${bodyName(a.b)}`)}</td>` : ""}</tr>`;
  }
  $("#aspTable").innerHTML = html + "</tbody></table>";
  armAspects();
}

// -- natal: cuadro de aspectos en escalera
function renderStair() {
  $("#stairTable").innerHTML = chart ? stairHTML({ ...chart, aspects: vis(chart.aspects) }, orbMax) : "";
  armAspects();
}

// -- natal: balance de elementos
function renderElements() {
  $("#panel-elem").innerHTML = chart ? elementsHTML(chart) : "";
}

// -- sinastría y tránsitos: cuadrícula de aspectos. Filas: la carta de adentro (A o la natal).
//    Columnas: la de afuera (B o los planetas en tránsito).
function renderGrid() {
  const el = $("#gridTable");
  const cross = mode === "syn" ? syn : mode === "transit" ? transit : null;
  if (!cross) { el.innerHTML = mode === "syn" ? needPartner : ""; return; }
  const inner = chart.bodies.map((b) => b.id);
  const outer = (mode === "syn" ? syn.b.bodies : transit.bodies).map((b) => b.id);
  const found = new Map(vis(cross.aspects).filter((a) => a.orb <= orbMax).map((a) => [`${a.a}|${a.b}`, a]));
  const A = mode === "syn" ? syn.a.input.name || "A" : chart.input.name || "la carta natal";
  const B = mode === "syn" ? syn.b.input.name || "B" : "los tránsitos";
  const owner = mode === "syn" ? (who) => ` de ${esc(who)}` : () => "";

  let html = `<p class="count">Filas: <strong>${esc(A)}</strong>. Columnas: <strong>${esc(B)}</strong>.</p>` +
    `<table class="grid"><thead><tr><th></th>${outer.map((id) => `<th scope="col">${badge(id, "s")}</th>`).join("")}</tr></thead><tbody>`;
  for (const r of inner) {
    html += `<tr><th scope="row">${badge(r, "s")}</th>`;
    for (const c of outer) {
      const a = found.get(`${r}|${c}`);
      if (!a) { html += "<td></td>"; continue; }
      const T = ASPECT[a.type];
      const phase = a.applying === null || a.applying === undefined ? "" : a.applying ? " · aplicativo" : " · separativo";
      html += `<td class="hit" data-a="${r}" data-b="o:${c}" data-t="${a.type}" title="${BODY[r].name}${owner(A)} ${T.name.toLowerCase()} ${BODY[c].name}${owner(B)} · orbe ${fmtOrb(a.orb)}${phase}">` +
        `<span class="a-ic ${T.cls}">${T.icon}</span><span class="a-or">${orbCode(a.orb, a.applying)}</span></td>`;
    }
    html += "</tr>";
  }
  el.innerHTML = html + "</tbody></table>";
  armAspects();
}

// -- sinastría: en qué casa de uno cae cada planeta del otro
function renderOverlay() {
  const el = $("#panel-over");
  if (!(mode === "syn" && syn)) { el.innerHTML = needPartner; return; }
  const A = syn.a.input.name || "Carta A", B = syn.b.input.name || "Carta B";
  const table = (title, rows, prefix) => {
    let html = `<h3 class="sub">${title}</h3><table><thead><tr><th>Cuerpo</th><th>Signo</th><th class="num">Posición</th><th class="num">Casa</th></tr></thead><tbody>`;
    rows.forEach((o) => {
      const s = split(o.lon);
      html += `<tr data-id="${prefix}${o.id}">
        <td>${mark(o.id)}${BODY[o.id].name}</td>
        <td><span class="g">${signHTML(s.sign)}</span>${SIGNS[s.sign]}</td>
        <td class="num">${fmtPos(o.lon)}</td><td class="num">${o.house}</td></tr>`;
    });
    return html + "</tbody></table>";
  };
  el.innerHTML =
    table(`${esc(B)} en las casas de ${esc(A)}`, syn.overlay.b_in_a, "o:") +
    table(`${esc(A)} en las casas de ${esc(B)}`, syn.overlay.a_in_b, "");
}

// ---------- calendario de aspectos exactos --------------------------------
const cal = { months: 12, scope: "slow", key: "", data: null, shown: null, tz: "", seq: 0, current: null };
const monthName = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("es-AR", { month: "short", timeZone: "UTC" });
const ordinal = (n) => `${n}ª`;

async function ensureCalendar() {
  if (mode !== "transit" || !birth) return;
  const from = $("#calFrom").value, tz = tTz.value.trim();
  if (!from || !tz) {
    $("#calCount").textContent = "";
    $("#calTable").innerHTML = `<p class="muted pad">Elegí la fecha de inicio.</p>`;
    return;
  }
  const req = { natal: natalBody(birth), start: { date: from, time: "00:00", tz }, months: cal.months, scope: cal.scope };
  const key = JSON.stringify(req);
  if (cal.key === key && cal.data) { if (cal.shown !== cal.data) renderCalendar(); return; }
  cal.key = key;
  const my = ++cal.seq;
  $("#calCount").textContent = "";
  $("#calTable").innerHTML = `<p class="muted pad">Calculando…</p>`;
  try {
    const data = await compute.calendar(req.natal, req.start, req.months, req.scope);
    if (my !== cal.seq) return;
    cal.data = data;
    cal.tz = tz;
    cal.current = null;
    renderCalendar();
  } catch (err) {
    if (my !== cal.seq) return;
    cal.data = null;
    cal.key = "";
    const p = Object.assign(document.createElement("p"), { className: "muted pad", textContent: err.message });
    $("#calTable").replaceChildren(p);
  }
}

function renderCalendar() {
  const d = cal.data;
  if (!d) return;
  cal.shown = d;
  const shown = d.events.map((e, i) => [e, i]).filter(([e]) => !aspOff.has(e.type));     // sin los aspectos apagados (i sigue siendo el de d.events)
  const n = shown.length;
  $("#calCount").textContent = (n === 1 ? "1 aspecto exacto" : `${n} aspectos exactos`) +
    (d.truncated ? ". Hay más: acortá el período o elegí menos planetas." : "");
  if (!n) { $("#calTable").innerHTML = `<p class="muted pad">No hay aspectos exactos en este período.</p>`; return; }

  let html = `<table class="cal"><tbody>`;
  let month = "";
  shown.forEach(([e, i]) => {
    const [dayIso, hm] = e.local.split(" ");
    const [y, m, day] = dayIso.split("-").map(Number);
    const stamp = new Date(Date.UTC(y, m - 1, 1));
    const raw = monthName.format(stamp);
    const label = raw.charAt(0).toUpperCase() + raw.slice(1);
    if (label !== month) {
      month = label;
      html += `<tr class="mon"><th colspan="3">${label}</th></tr>`;
    }
    const A = ASPECT[e.type];
    const sub = [e.passes ? `${ordinal(e.pass)} de ${e.passes}` : "", e.retro ? "retrógrado" : ""].filter(Boolean).join(" · ");
    html += `<tr class="ev${cal.current === i ? " cur" : ""}" tabindex="0" data-i="${i}" data-a="${e.n}" data-b="o:${e.t}" data-type="${e.type}"
        title="${BODY[e.t].name} ${A.name.toLowerCase()} ${BODY[e.n].name} natal · tocá para ver la rueda en ese momento">
      <td class="when"><span class="dd">${day}</span> ${monthShort.format(stamp).replace(".", "")}<span class="tm">${hm}</span></td>
      <td class="pair">${mark(e.t)}${retroTag(e.retro)}<span class="a-ic ${A.cls}">${A.icon}</span>${mark(e.n)}</td>
      <td class="small">${A.name}${sub ? `<span class="sub2">${sub}</span>` : ""}</td></tr>`;
  });
  $("#calTable").innerHTML = html + "</tbody></table>" +
    `<p class="fine tight">Horas en ${esc(cal.tz)}. Tocá una fila para llevar la rueda a ese momento.</p>`;
}

function jumpTo(i) {
  const e = cal.data?.events[i];
  if (!e) return;
  const [date, time] = e.local.split(" ");
  tTz.value = cal.tz;
  tDate.value = date;
  tTime.value = time;
  cal.current = i;
  document.querySelectorAll("#calTable tr.cur").forEach((r) => r.classList.remove("cur"));
  document.querySelector(`#calTable tr[data-i="${i}"]`)?.classList.add("cur");
  loadSoon();
}

$("#calTable").addEventListener("click", (e) => {
  const tr = e.target.closest("tr.ev");
  if (tr) jumpTo(Number(tr.dataset.i));
});
$("#calTable").addEventListener("keydown", (e) => {
  const tr = e.target.closest("tr.ev");
  if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); jumpTo(Number(tr.dataset.i)); }
});
$("#calFrom").addEventListener("change", ensureCalendar);
for (const [sel, key, attr] of [["#calMonths", "months", "m"], ["#calScope", "scope", "s"]]) {
  document.querySelectorAll(`${sel} button`).forEach((b) => b.addEventListener("click", () => {
    cal[key] = key === "months" ? Number(b.dataset[attr]) : b.dataset[attr];
    document.querySelectorAll(`${sel} button`).forEach((x) => x.setAttribute("aria-pressed", x === b));
    ensureCalendar();
  }));
}

// ---------- resumen: destacados y próximamente ---------------------
// Los destacados y los próximos eventos los calcula el servidor
// para el momento elegido en la barra de tránsitos y se piden recién al abrir cada vista.
const sum = { view: "feat", days: 30, feat: null, featKey: "", featSeq: 0, soon: null, soonKey: "", soonSeq: 0, err: null };

function sumError(err) {
  // un servidor local de antes de esta versión no conoce los pedidos nuevos
  if (err && err.status === 404 && !isPublic()) {
    return "Este servidor local es de una versión anterior y no tiene esta función. Cerrá la app (Cmd+Q) y volvé a abrirla.";
  }
  return err?.message || "No se pudo calcular.";
}

function renderSummary() {
  const body = $("#sumBody");
  document.querySelectorAll("#sumView button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === sum.view));
  if (!(mode === "transit" && transit)) { body.replaceChildren(); return; }
  let html;
  if (sum.view === "feat") {
    const list = sum.err ? `<p class="muted pad">${esc(sumError(sum.err))}</p>`
      : sum.feat ? featuredHTML(sum.feat, interpOn)
      : `<p class="muted pad">Calculando…</p>`;
    html = `<h3 class="sum-h sum-h2">Tránsitos destacados</h3>` + list;
  } else {
    html = sum.err ? `<p class="muted pad">${esc(sumError(sum.err))}</p>`
      : sum.soon ? upcomingHTML(chart?.notime ? { ...sum.soon, events: sum.soon.events.filter((e) => e.kind !== "house").map((e) => ({ ...e, house: null })) } : sum.soon, sum.days, interpOn)
      : `<p class="muted pad">Calculando…</p>`;
    if (sum.err || !sum.soon) {          // el selector de período se ve igual mientras carga
      html = `<div class="seg soonseg" role="group" aria-label="Período">${SOON_PERIODS.map(([d, label]) =>
        `<button type="button" data-days="${d}" aria-pressed="${d === sum.days}">${label}</button>`).join("")}</div>` + html;
    }
  }
  body.innerHTML = html;
}

async function ensureSummary() {
  if (mode !== "transit" || !birth || !transit) return;
  const at = atFromControls();
  if (!at) { renderSummary(); return; }
  const natal = natalBody(birth);
  const feat = sum.view === "feat";
  const key = JSON.stringify(feat ? [natal, at] : [natal, at, sum.days]);
  if (key === (feat ? sum.featKey : sum.soonKey) && (feat ? sum.feat : sum.soon)) { renderSummary(); return; }
  if (feat) { sum.featKey = key; sum.feat = null; } else { sum.soonKey = key; sum.soon = null; }
  const my = feat ? ++sum.featSeq : ++sum.soonSeq;
  sum.err = null;
  renderSummary();
  try {
    const data = feat ? await compute.featured(natal, at) : await compute.upcoming(natal, at, sum.days);
    if (my !== (feat ? sum.featSeq : sum.soonSeq)) return;
    if (feat) sum.feat = data; else sum.soon = data;
  } catch (err) {
    if (my !== (feat ? sum.featSeq : sum.soonSeq)) return;
    if (feat) sum.featKey = ""; else sum.soonKey = "";
    sum.err = err;
  }
  if (feat === (sum.view === "feat")) renderSummary();
}

document.querySelectorAll("#sumView button").forEach((b) => b.addEventListener("click", () => {
  if (sum.view === b.dataset.v) return;
  sum.view = b.dataset.v;
  sum.err = null;
  ensureSummary();
}));
$("#sumBody").addEventListener("click", (e) => {
  const days = e.target.closest("[data-days]");
  if (days) { sum.days = Number(days.dataset.days); sum.err = null; ensureSummary(); return; }
  const go = e.target.closest("[data-go]");
  if (go) { jumpToLocal(go.dataset.go); return; }
  const el = e.target.closest("[data-id]");
  if (el) openReading(el.dataset.id);
});
$("#sumBody").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const el = e.target.closest(".soon-ev[data-go], .fcard[data-id]");
  if (!el) return;
  e.preventDefault();
  if (el.dataset.go) jumpToLocal(el.dataset.go); else openReading(el.dataset.id);
});

/** Lleva la barra de tránsitos a un instante «AAAA-MM-DD HH:MM» (en la zona elegida) y vuelve a calcular. */
function jumpToLocal(local) {
  const [date, time] = local.split(" ");
  tDate.value = date;
  tTime.value = time;
  loadSoon();
}

// ---------- interacción rueda ↔ tablas -----------------------------------
function highlightRows(id) {
  document.querySelectorAll("tr.hl").forEach((r) => r.classList.remove("hl"));
  if (!id) return;
  document.querySelectorAll(`#panel-pos tr[data-id="${id}"], #panel-tpos tr[data-id="${id}"], #panel-over tr[data-id="${id}"]`)
    .forEach((r) => r.classList.add("hl"));
}

const hoverFocus = (panel, skipAngles) => {
  $(panel).addEventListener("mouseover", (e) => {
    const tr = e.target.closest("[data-id]");
    if (!tr || !wheel) return;
    if (skipAngles && (tr.dataset.id === "asc" || tr.dataset.id === "mc")) return;
    wheel.focus(tr.dataset.id);
  });
  $(panel).addEventListener("mouseleave", () => wheel?.leave());
};
hoverFocus("#panel-pos", true);
hoverFocus("#panel-elem", true);
hoverFocus("#panel-viajes", false);
hoverFocus("#panel-tpos", false);
hoverFocus("#panel-over", false);


// ---------- notas de la carta natal ------------------------------------------
// Cada carta guardada tiene una lista de notas. Una nota es un texto libre con sus vínculos: planetas (en su casa y su
// signo), casas, el Ascendente, el Medio Cielo y aspectos que tiene la carta. Mientras se escribe, la app lee el texto y
// propone vínculos («Sol en I en Aries» → el Sol; «cuadratura con la Luna» → Sol □ Luna); también se vinculan a mano.
// Al abrir una nota, la rueda ilumina lo que vincula; lo que tiene notas lleva un puntito. La pestaña «Notas» las junta
// (con un filtro por planeta, casa, ángulo o aspecto) y el botón de nota de las tablas y la ficha del planeta muestran las
// que nombran a ese elemento o empiezan una nueva ya vinculada. Viven con la carta guardada y se guardan solas.
const NOTE_IC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h10l4 4V19.5H5Z"/><path d="M15 4.5v4h4"/><path d="M8.5 12.5h7M8.5 16h5"/></svg>`;
const X_IC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
const notesOn = () => mode === "natal" && !!chart && !shiftAt && !!saved.activeId && !!saved.find(saved.activeId);
let notesPending = null, notesTimer = 0;
let imgs = [], imgsReady = false;        // las imágenes propias (solo local): ver «imágenes propias de cada carta»
const normCache = new WeakMap();
/** Las notas de la carta abierta, como lista (con lo que se está escribiendo y todavía no se guardó). */
function notesNow() {
  const id = saved.activeId;
  if (!id) return [];
  if (notesPending?.id === id) return notesPending.notes;
  const raw = saved.find(id)?.notes;
  if (!raw || typeof raw !== "object") return [];
  if (!normCache.has(raw)) normCache.set(raw, cleanNotes(raw));      // (las de antes, una por cosa, pasan a la lista)
  return normCache.get(raw);
}
const noteById = (nid) => notesNow().find((n) => n.id === nid) || null;
const touching = (key) => notesNow().filter((n) => touches(n, key, chart));
const isoNow = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
const visAsp = () => vis(chart.aspects);
/** Guarda (en un rato) la lista de notas con esta nota como está ahora: sin texto, no queda. */
function putNote(note) {
  const id = saved.activeId;
  if (!id || !chart) return;
  const list = notesNow().filter((n) => n.id !== note.id);
  if (note.text.trim()) {
    const i = notesNow().findIndex((n) => n.id === note.id);
    const copy = { ...note, refs: [...note.refs], snap: { ...note.snap } };
    if (i < 0) list.push(copy); else list.splice(i, 0, copy);
  }
  notesPending = { id, notes: list };
  paintNoteMarks();
}
// Si no se pudo guardar (por ejemplo, el servidor de la Mac es de una versión anterior), las notas quedan de respaldo en
// este navegador y se vuelven a guardar al abrir la carta: cerrar la ventana no las pierde.
const NOTES_BAK = "carta:notes-pending";
const bakGet = () => { try { return JSON.parse(localStorage.getItem(NOTES_BAK) || "null"); } catch { return null; } };
const bakSet = (v) => { try { if (v) localStorage.setItem(NOTES_BAK, JSON.stringify(v)); else localStorage.removeItem(NOTES_BAK); } catch { /* sin almacenamiento */ } };
/** Al abrir una carta: si quedaron notas sin guardar de esa carta, se retoman y se guardan. */
function restoreNotes() {
  const b = bakGet(), id = saved.activeId;
  if (!b || !id || b.id !== id || notesPending || !saved.find(id)) return;
  notesPending = { id, notes: cleanNotes(b.notes) };
  flushNotes();
}
async function flushNotes() {
  clearTimeout(notesTimer);
  const p = notesPending;
  if (!p) return;
  try {
    await saved.setNotes(p.id, p.notes);
    if (notesPending === p) notesPending = null;
    if (bakGet()?.id === p.id) bakSet(null);
    noteStatus(`Guardado · ${new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })}`);
  } catch (err) {
    bakSet({ id: p.id, notes: p.notes });
    noteStatus(`No se pudo guardar: ${err.message}${/[.!?]$/.test(err.message) ? "" : "."}`, true);
  }
  if (page === "chart" && mode === "natal" && (!$("#panel-notas").hidden || $("#notesDlg").open)) renderNotes();
}
addEventListener("pagehide", flushNotes);
document.addEventListener("visibilitychange", () => { if (document.hidden) flushNotes(); });
function noteStatus(text, err = false) {
  const el = $("#noteEdStatus");
  el.textContent = text;
  el.classList.toggle("err", err);
}

const bodyName = (id) => BODY[id]?.name || id;
const gl = (id) => `<span class="g" aria-hidden="true">${glyphHTML(id) || BODY[id]?.tag || ""}</span>`;
const sgl = (i) => `<span class="g" aria-hidden="true">${signHTML(i)}</span>`;
const signOfLon = (lon) => split(lon).sign;
const ASP_WORD = Object.fromEntries(Object.entries(ASPECT).map(([k, v]) => [k, v.name.toLowerCase()]));
/** Un vínculo en palabras (para las listas, el filtro y los lectores de pantalla). */
function refText(key) {
  const k = parseKey(key);
  if (!k || !chart) return key;
  if (k.kind === "angle") return `${bodyName(key)} en ${SIGNS[signOfLon(chart.angles[key])]}`;
  if (k.kind === "house") return `Casa ${roman(k.n)} (cúspide en ${SIGNS[signOfLon(chart.houses.cusps[k.n - 1])]})`;
  if (k.kind === "pl") {
    const b = chart.bodies.find((x) => x.id === k.ids[0]);
    return b ? `${bodyName(b.id)} en ${houseWords(b)}, ${SIGNS[signOfLon(b.lon)]}` : bodyName(k.ids[0]);
  }
  const x = aspectBetween(visAsp(), ...k.ids);
  return x ? `${bodyName(x.a)} ${ASP_WORD[x.type]} ${bodyName(x.b)}` : `${bodyName(k.ids[0])} y ${bodyName(k.ids[1])}`;
}
/** La casa de un planeta con la lógica de «Cerca de cúspide»: «casa III», «casas III y IV» o «casa III, en cúspide de la IV». */
function houseWords(b) {
  const r = reachData().find((x) => x.id === b.id);
  if (!r) return `casa ${roman(b.house)}`;
  return r.kind === "pass" ? `casa ${roman(b.house)}, en cúspide de la ${roman(r.also)}` : `casas ${roman(b.house)} y ${roman(r.also)}`;
}
/** De qué es una nota nueva: «el Sol», «la casa IV», «el Ascendente», «Sol cuadratura Luna». */
function refAbout(key) {
  const k = parseKey(key);
  if (!k) return key;
  if (k.kind === "angle") return key === "asc" ? "el Ascendente" : "el Medio Cielo";
  if (k.kind === "house") return `la casa ${roman(k.n)}`;
  if (k.kind === "pl") return bodyName(k.ids[0]);
  return refText(key);
}
/** Un vínculo, corto, en HTML (con los símbolos): lo que va en cada chip. */
function refHTML(key) {
  const k = parseKey(key);
  if (!k || !chart) return esc(key);
  if (k.kind === "angle") return `${BODY[key].tag} ${sgl(signOfLon(chart.angles[key]))}`;
  if (k.kind === "house") return `Casa ${roman(k.n)}`;
  if (k.kind === "pl") {
    const b = chart.bodies.find((x) => x.id === k.ids[0]);
    const r = b && reachData().find((x) => x.id === b.id);
    return b ? `${gl(b.id)} en ${roman(b.house)}${r ? `/${roman(r.also)}` : ""} · ${sgl(signOfLon(b.lon))}` : gl(k.ids[0]);
  }
  const x = aspectBetween(visAsp(), ...k.ids);
  if (!x) return `${gl(k.ids[0])} ${gl(k.ids[1])}`;
  const A = ASPECT[x.type];
  return `${gl(x.a)}<span class="a-ic ${A.cls}" aria-hidden="true">${A.icon}</span>${gl(x.b)}`;
}
/** Qué tiene de distinto la carta desde que se vinculó (o "" si nada). */
function refChange(key, snap) {
  const c = changeOf(key, snap, chart, visAsp());
  if (!c) return "";
  const k = parseKey(key), w = c.was;
  if (k.kind === "asp") return c.now.type ? `Se vinculó cuando era ${ASP_WORD[w.type] || "otro aspecto"}.` : "Se vinculó cuando formaban aspecto; con los datos de ahora, no.";
  const parts = [];
  if ("sign" in w && w.sign !== c.now.sign) parts.push(`en ${SIGNS[w.sign]}`);
  if ("house" in w && w.house !== c.now.house) parts.push(`en la casa ${roman(w.house)}`);
  return `Se vinculó cuando estaba ${parts.join(" y ")} (después cambiaron los datos de la carta).`;
}
const noteWhen = (at) => {
  const d = new Date(at);
  if (Number.isNaN(+d)) return "";
  const today = new Date();
  return d.toDateString() === today.toDateString() ? "hoy" : d.toLocaleDateString("es-AR", { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" }).replace(".", "");
};
const REF_ORDER = ["asc", "mc", "sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "node"];
function refSort(a, b) {
  const rank = (key) => {
    const k = parseKey(key);
    if (!k) return [9, 0, 0];
    if (k.kind === "angle") return [0, REF_ORDER.indexOf(key), 0];
    if (k.kind === "pl") return [1, REF_ORDER.indexOf(k.ids[0]), 0];
    if (k.kind === "house") return [2, k.n, 0];
    return [3, Math.min(...k.ids.map((i) => REF_ORDER.indexOf(i))), Math.max(...k.ids.map((i) => REF_ORDER.indexOf(i)))];
  };
  const x = rank(a), y = rank(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
const DETECT_NAMES = { signs: SIGNS, aspects: ASP_WORD };

// -- iluminar en la rueda lo que vincula una nota
let litId = null;          // la nota iluminada (abierta en el editor, o «Ver en la carta» en el celular)
function litSel(note) {
  const sel = { bodies: [], pairs: [], houses: [], angles: [] };
  for (const r of note?.refs || []) {
    const k = parseKey(r);
    if (!k || !refExists(r, chart, visAsp())) continue;
    if (k.kind === "pl") sel.bodies.push(k.ids[0]);
    else if (k.kind === "asp") sel.pairs.push(k.ids);
    else if (k.kind === "house") sel.houses.push(k.n);
    else sel.angles.push(r);
  }
  return sel;
}
function paintLit() {
  if (!wheel?.note) return;
  const n = litId && notesOn() ? (edNote?.id === litId ? edNote : noteById(litId)) : null;
  wheel.note(n && n.refs.length ? litSel(n) : null);
  for (const c of document.querySelectorAll("#noteList .ncard")) c.classList.toggle("lit", c.dataset.nid === n?.id);
  const bar = $("#noteLit");
  const show = !!n && !!litBar;
  bar.hidden = !show;
  if (show) $("#noteLitText").textContent = n.text.trim().replace(/\s+/g, " ");
}
let litBar = false;        // celular: el cartelito de arriba de la barra (la nota iluminada, con «Editar» y la ×)
function lightNote(nid, bar = false) {
  litId = nid; litBar = !!nid && bar;
  paintLit();
}

// -- el editor: una ventana en el centro (en el celular también), con «Guardar». No se guarda solo: si se cierra con
// cambios, pregunta si guardarlos o descartarlos.
let edNote = null, edOrig = "", edAnchor = null, edSugTimer = 0;
const edState = (n) => JSON.stringify([n.text, n.refs]);
const edDirty = () => !!edNote && edState(edNote) !== edOrig;
function openNote(nid, anchor, preRefs = []) {
  if (!notesOn()) return;
  if ($("#noteEd").open && edDirty() && edNote.text.trim() && edNote.id !== nid) { askClose(true); return; }      // otra nota abierta, con cambios
  if (!notesCompact() && !notesDlg.open) { openNotesModal(); dockAuto = true; }     // compu: se escribe en el drawer de las notas
  closePop();
  closeLinkMenu();
  setFab?.(false);
  hideFicha();
  closeView?.();
  wheel?.clear();                                    // (suelta lo tocado con el dedo: la rueda pasa a mostrar la nota)
  const n = nid ? noteById(nid) : null;
  edNote = n ? { ...n, refs: [...n.refs], snap: { ...n.snap } } : { id: newId(), text: "", at: isoNow(), refs: [], snap: {} };
  edOrig = edState(edNote);
  for (const r of preRefs) addRef(r);
  edAnchor = anchor || null;
  $("#noteEdTitle").textContent = n ? `Nota · ${noteWhen(n.at)}` : "Nota nueva";
  $("#noteEdText").value = edNote.text;
  symUndo = null; paintSym();
  setPal(false);
  askClose(false);
  delArm(false);
  $("#noteEdDel").hidden = !n;
  noteStatus("");
  paintEditor();
  const ed = $("#noteEd");
  if (!ed.open) { if (root.hasAttribute("data-ndock")) ed.show(); else ed.showModal(); }
  placeNoteEd();
  lightNote(edNote.id, litBar && litId === edNote.id);
  $("#noteEdText").focus({ preventScroll: true });
}
/** En el centro de lo que se ve (en el celular, con el teclado abierto, en el centro de lo que queda arriba del teclado). */
function placeNoteEd() {
  const ed = $("#noteEd");
  if (!ed.open) return;
  if (root.hasAttribute("data-ndock")) { ed.style.top = ed.style.maxHeight = ""; return; }      // en el drawer: lo ubica style.css
  const vv = window.visualViewport;
  const H = vv ? vv.height : innerHeight, top0 = vv ? vv.offsetTop : 0;
  ed.style.maxHeight = `${Math.floor(H - 16)}px`;
  const h = ed.offsetHeight;
  ed.style.top = `${Math.round(top0 + Math.max(8, (H - h) / 2))}px`;
}
window.visualViewport?.addEventListener("resize", placeNoteEd);
window.visualViewport?.addEventListener("scroll", placeNoteEd);
function paintSave() {
  const dirty = edDirty(), empty = !edNote?.text.trim();
  $("#noteEdSave").disabled = !dirty || empty;
  if (!$("#noteEdStatus").classList.contains("err")) {
    $("#noteEdStatus").textContent = dirty ? (empty ? "Escribí algo para poder guardar." : "Sin guardar") : "";
  }
}
/** Guarda la nota abierta; si se pudo, cierra el editor. */
async function saveNote() {
  if (!edNote || !edNote.text.trim()) return false;
  edNote.at = isoNow();
  putNote(edNote);
  noteStatus("Guardando…");
  await flushNotes();
  if (notesPending) return false;                    // no se pudo: el error queda a la vista (y las notas, de respaldo)
  edOrig = edState(edNote);
  closeNote(true, true);
  return true;
}
/** Cerrar: si hay cambios sin guardar, primero pregunta. */
function closeNote(focusBack = true, force = false) {
  const ed = $("#noteEd");
  if (!ed.open) return;
  if (!force && edDirty() && edNote.text.trim()) { askClose(true); return; }
  askClose(false);
  ed.close();
  closeLinkMenu();
  clearTimeout(edSugTimer);
  const a = edAnchor, wasLit = litBar;
  edNote = edAnchor = null;
  if (!wasLit) lightNote(null); else paintLit();
  dockDone();
  if (focusBack && a?.isConnected) a.focus({ preventScroll: true });
}
function askClose(on) {
  $("#noteEdAsk").hidden = !on;
  if (on) $("#noteAskSave").focus({ preventScroll: true });
  placeNoteEd();
}
let delTimer = 0;
function delArm(on) {
  const b = $("#noteEdDel");
  clearTimeout(delTimer);
  b.dataset.arm = on ? "1" : "";
  b.textContent = on ? "¿Borrar? Tocá de nuevo" : "Borrar nota";
  if (on) delTimer = setTimeout(() => delArm(false), 4000);
}
function addRef(key, paint = true) {
  if (!edNote || edNote.refs.includes(key) || edNote.refs.length >= REF_MAX || !refExists(key, chart, visAsp())) return;
  edNote.refs.push(key);
  const s = snapOf(key, chart, visAsp());
  if (Object.keys(s).length) edNote.snap[key] = s;
  if (paint && $("#noteEd").open) { paintEditor(); paintLit(); }
}
function dropRef(key) {
  if (!edNote) return;
  edNote.refs = edNote.refs.filter((r) => r !== key);
  delete edNote.snap[key];
  paintEditor(); paintLit();
}
const chipHTML = (key, cls, extra = "") => `<span class="nchip ${cls}" data-ref="${esc(key)}"${extra}>${refHTML(key)}</span>`;
/** Los vínculos de la nota abierta, los sugeridos por el texto y el aviso si algo cambió. */
function paintEditor() {
  if (!edNote) return;
  const refs = [...edNote.refs];
  $("#noteRefs").innerHTML = refs.length
    ? refs.map((r) => {
      const w = refChange(r, edNote.snap[r]);
      return `<span class="nchip on${w ? " warn" : ""}" data-ref="${esc(r)}"${w ? ` title="${esc(w)}"` : ""}>${refHTML(r)}` +
        `<button type="button" class="nchip-x" data-drop="${esc(r)}" aria-label="Quitar el vínculo: ${esc(refText(r))}">${X_IC}</button></span>`;
    }).join("")
    : `<span class="nrefs-none">Sin vínculos: es sobre la carta en general.</span>`;
  const warns = refs.map((r) => refChange(r, edNote.snap[r])).filter(Boolean);
  $("#noteEdWarn").hidden = !warns.length;
  $("#noteEdWarn").textContent = warns.length ? `Algo cambió desde que se vinculó: ${warns.join(" ")}` : "";
  const sugs = detectRefs(edNote.text, chart, visAsp(), DETECT_NAMES).filter((s) => !refs.includes(s.key));
  $("#noteSugRow").hidden = !sugs.length;
  $("#noteSugAll").hidden = sugs.length < 2;
  $("#noteSugs").innerHTML = sugs.map((s) => `<button type="button" class="nchip sug${s.warn ? " warn" : ""}" data-add="${esc(s.key)}" ` +
    `aria-label="Vincular: ${esc(refText(s.key))}${s.warn ? `. Ojo: ${esc(s.warn)}` : ""}"${s.warn ? ` title="Ojo: ${esc(s.warn)}"` : ""}>` +
    `<span class="nchip-plus" aria-hidden="true">+</span>${refHTML(s.key)}</button>`).join("");
  $("#noteLink").disabled = refs.length >= REF_MAX;
  paintSave();
  placeNoteEd();
}
// «Pasar a símbolos»: los nombres por sus símbolos y las casas en romanos (se puede deshacer, también con Cmd/Ctrl+Z)
let symUndo = null, symBusy = false;
function setNoteText(text) {
  const ta = $("#noteEdText");
  symBusy = true;
  ta.focus({ preventScroll: true });
  ta.select();
  // como si se escribiera: así el deshacer del navegador lo deshace
  if (!document.execCommand?.("insertText", false, text) || ta.value !== text) {
    ta.value = text;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  ta.setSelectionRange(text.length, text.length);
  symBusy = false;
}
function paintSym() {
  const b = $("#noteSym");
  b.innerHTML = symUndo !== null ? "Deshacer los símbolos" : 'Pasar a símbolos <span aria-hidden="true">☉︎ ♈︎ □</span>';
}
// «Insertar símbolo»: una paleta de planetas, signos, aspectos y ángulos que escribe el símbolo donde está el cursor
// (por si «Pasar a símbolos» no reconoce una palabra, o para escribir directamente con símbolos)
const PAL_PLANETS = [["sun", "☉"], ["moon", "☽"], ["mercury", "☿"], ["venus", "♀"], ["mars", "♂"], ["jupiter", "♃"], ["saturn", "♄"], ["uranus", "♅"], ["neptune", "♆"], ["pluto", "⯓"], ["node", "☊"]];
const PAL_SIGNS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];
const PAL_ASPECTS = [["conjunction", "☌"], ["opposition", "☍"], ["square", "□"], ["trine", "△"], ["sextile", "⚹"], ["quincunx", "⚻"], ["semisquare", "∠"], ["sesquiquadrate", "⚼"]];
const VS15 = "\uFE0E";
let palSel = null;          // dónde estaba el cursor al abrir la paleta (en el celular, tocarla saca el foco del texto)
function palHTML() {
  const b = (ch, label, inner) => `<button type="button" data-ins="${ch}" title="${esc(label)}" aria-label="${esc(label)}">${inner}</button>`;
  return `<div class="npal-row"><span>Planetas</span>${PAL_PLANETS.map(([id, ch]) => b(ch + VS15, bodyName(id), gl(id))).join("")}</div>` +
    `<div class="npal-row"><span>Signos</span>${PAL_SIGNS.map((ch, i) => b(ch + VS15, SIGNS[i], sgl(i))).join("")}</div>` +
    `<div class="npal-row"><span>Aspectos</span>${PAL_ASPECTS.map(([t, ch]) => b(ch, ASPECT[t].name, `<span class="a-ic ${ASPECT[t].cls}" aria-hidden="true">${ASPECT[t].icon}</span>`)).join("")}</div>` +
    `<div class="npal-row"><span>Ángulos</span>${b("Asc", "Ascendente", "Asc")}${b("MC", "Medio Cielo", "MC")}</div>`;
}
function setPal(open) {
  const p = $("#notePal");
  if (open && !p.innerHTML) p.innerHTML = palHTML();
  p.hidden = !open;
  $("#notePalBtn").setAttribute("aria-expanded", String(open));
  $("#notePalBtn").textContent = open ? "Cerrar símbolos" : "Insertar símbolo";
  if (open) { const ta = $("#noteEdText"); palSel = [ta.selectionStart, ta.selectionEnd]; }
  placeNoteEd();
}
$("#notePalBtn").addEventListener("click", () => setPal($("#notePal").hidden));
$("#notePal").addEventListener("pointerdown", (e) => { if (e.target.closest("[data-ins]")) e.preventDefault(); });     // con el mouse, el texto no pierde el foco
$("#notePal").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ins]");
  if (!b || !edNote) return;
  const ta = $("#noteEdText");
  if (document.activeElement !== ta) { ta.focus({ preventScroll: true }); if (palSel) ta.setSelectionRange(...palSel); }
  const ins = b.dataset.ins;
  // como si se escribiera: así el deshacer del navegador lo deshace
  if (!document.execCommand?.("insertText", false, ins)) {
    ta.setRangeText(ins, ta.selectionStart, ta.selectionEnd, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  palSel = [ta.selectionStart, ta.selectionEnd];
});
$("#noteEdText").addEventListener("blur", (e) => { palSel = [e.target.selectionStart, e.target.selectionEnd]; });
$("#noteSym").addEventListener("click", () => {
  if (!edNote) return;
  if (symUndo !== null) { const t = symUndo; symUndo = null; setNoteText(t); paintSym(); return; }
  const before = $("#noteEdText").value, after = toSymbols(before);
  if (after === before) { noteStatus("No hay nombres de planetas, signos, aspectos ni casas para pasar."); return; }
  setNoteText(after);
  symUndo = before;
  paintSym();
});
$("#noteEdText").addEventListener("input", (e) => {
  if (!edNote) return;
  if (e.target.value.includes("♇")) {                // Plutón: siempre con su símbolo astrológico (⯓), no el «PL»
    const a = e.target.selectionStart, b = e.target.selectionEnd;
    e.target.value = e.target.value.replace(/♇/g, "⯓");
    e.target.setSelectionRange(a, b);
  }
  if (symUndo !== null && !symBusy) { symUndo = null; paintSym(); }
  edNote.text = e.target.value;
  $("#noteEdStatus").classList.remove("err");
  askClose(false);
  paintSave();
  clearTimeout(edSugTimer);
  edSugTimer = setTimeout(paintEditor, 250);         // las sugerencias, cuando se para de escribir un momento
  if (litBar) paintLit();
});
$("#noteEd").addEventListener("click", (e) => {
  const drop = e.target.closest("[data-drop]"), add = e.target.closest("[data-add]");
  if (drop) { dropRef(drop.dataset.drop); $("#noteEdText").focus({ preventScroll: true }); }
  else if (add) addRef(add.dataset.add);
  else if (e.target.closest("#noteSugAll")) {
    for (const b of [...$("#noteSugs").querySelectorAll("[data-add]")]) addRef(b.dataset.add, false);
    paintEditor(); paintLit();
  }
});
$("#noteEdX").addEventListener("click", () => closeNote());
$("#noteEdSave").addEventListener("click", saveNote);
$("#noteAskSave").addEventListener("click", saveNote);
$("#noteAskDrop").addEventListener("click", () => closeNote(true, true));
$("#noteAskBack").addEventListener("click", () => { askClose(false); $("#noteEdText").focus({ preventScroll: true }); });
function edEscape() {                                   // Esc: primero cierra un menú abierto; si hay cambios, pregunta
  if (!$("#noteLinkMenu").hidden) closeLinkMenu(true);
  else if (!$("#noteEdAsk").hidden) askClose(false);
  else closeNote();
}
$("#noteEd").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveNote(); }
  else if (e.key === "Escape" && !e.currentTarget.matches(":modal")) { e.preventDefault(); edEscape(); }     // en el drawer (sin ventana)
});
$("#noteEd").addEventListener("cancel", (e) => { e.preventDefault(); edEscape(); });
$("#noteEdBack").addEventListener("click", () => { dockAuto = false; closeNote(); });
$("#noteEd").addEventListener("click", (e) => { if (e.target === e.currentTarget && e.currentTarget.matches(":modal")) closeNote(); });      // el fondo
$("#noteEdDel").addEventListener("click", async () => {
  if (!edNote) return;
  if ($("#noteEdDel").dataset.arm !== "1") { delArm(true); return; }
  delArm(false);
  const id = edNote.id;
  putNote({ ...edNote, text: "" });
  await flushNotes();
  if (notesPending) return;
  if (litId === id) litBar = false;
  closeNote(true, true);
});
addEventListener("beforeunload", (e) => { if (edDirty() && edNote.text.trim()) e.preventDefault(); });

// «+ Vincular»: un planeta, una casa, el Ascendente, el Medio Cielo o un aspecto de los que tiene la carta
function linkMenuHTML(view, has = (key) => !!edNote?.refs.includes(key)) {
  const on = has;
  const item = (key, html, sub = "") => `<button type="button" role="menuitemcheckbox" aria-checked="${on(key)}" class="nmi${on(key) ? " has" : ""}" data-pick="${esc(key)}">${html}${sub ? `<small>${sub}</small>` : ""}</button>`;
  const back = `<button type="button" role="menuitem" class="nmi nback" data-view="main">‹ Volver</button>`;
  const asp = visAsp();
  if (view === "pl") return back + chart.bodies.filter((b) => BODY[b.id]).sort((a, b) => REF_ORDER.indexOf(a.id) - REF_ORDER.indexOf(b.id))
    .map((b) => item(keyPl(b.id), `${gl(b.id)} ${bodyName(b.id)}`, `${SIGNS[signOfLon(b.lon)]} · ${houseWords(b)}`)).join("");
  if (view === "house") return back + chart.houses.cusps.map((lon, i) => {
    const R = reachData();
    const inside = [...chart.bodies.filter((b) => b.house === i + 1).map((b) => bodyName(b.id)),
      ...R.filter((r) => r.also === i + 1 && chart.bodies.some((b) => b.id === r.id)).map((r) => `${bodyName(r.id)} (cerca de cúspide)`)].join(", ");
    return item(keyHouse(i + 1), `Casa ${roman(i + 1)}`, `Cúspide en ${SIGNS[signOfLon(lon)]}${inside ? ` · ${inside}` : ""}`);
  }).join("");
  if (view === "asp") return back + [...asp].sort((a, b) => a.orb - b.orb).map((x) => item(keyAsp(x.a, x.b),
    `${gl(x.a)} <span class="a-ic ${ASPECT[x.type].cls}" aria-hidden="true">${ASPECT[x.type].icon}</span> ${gl(x.b)} ${bodyName(x.a)} ${ASP_WORD[x.type]} ${bodyName(x.b)}`, `orbe ${fmtOrb(x.orb)}`)).join("");
  return `<button type="button" role="menuitem" class="nmi" data-view="pl">Un planeta ›<small>En su casa y su signo</small></button>` +
    `<button type="button" role="menuitem" class="nmi" data-view="house">Una casa ›</button>` +
    item("asc", "Ascendente", SIGNS[signOfLon(chart.angles.asc)]) + item("mc", "Medio Cielo", SIGNS[signOfLon(chart.angles.mc)]) +
    `<button type="button" role="menuitem" class="nmi" data-view="asp"${asp.length ? "" : " disabled"}>Un aspecto ›<small>De los ${asp.length} que tiene la carta</small></button>`;
}
function openLinkMenu(view = "main") {
  const m = $("#noteLinkMenu");
  m.innerHTML = linkMenuHTML(view);
  m.hidden = false;
  $("#noteLink").setAttribute("aria-expanded", "true");
  m.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
}
function closeLinkMenu(focusBtn = false) {
  const m = $("#noteLinkMenu");
  if (m.hidden) return;
  m.hidden = true;
  $("#noteLink").setAttribute("aria-expanded", "false");
  if (focusBtn) $("#noteLink").focus({ preventScroll: true });
}
$("#noteLink").addEventListener("click", () => ($("#noteLinkMenu").hidden ? openLinkMenu() : closeLinkMenu()));
$("#noteLinkMenu").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  if (b.dataset.view) { openLinkMenu(b.dataset.view); return; }
  if (!b.dataset.pick) return;
  if (edNote?.refs.includes(b.dataset.pick)) dropRef(b.dataset.pick); else addRef(b.dataset.pick);
  closeLinkMenu(true);
});
$("#noteLinkMenu").addEventListener("keydown", (e) => {
  const items = [...$("#noteLinkMenu").querySelectorAll("button:not([disabled])")];
  const i = items.indexOf(document.activeElement);
  if (e.key === "ArrowDown") { e.preventDefault(); (items[i + 1] || items[0])?.focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); (items[i - 1] || items[items.length - 1])?.focus(); }
});

// -- el atajo: el botón de nota de una fila (o de la ficha) muestra las notas que nombran a ese elemento y deja empezar
// una nueva ya vinculada; si no hay ninguna, abre directamente la nueva
let popKey = null, popAnchor = null;
function openShortcut(key, anchor) {
  if (!notesOn()) return;
  const list = touching(key), ims = imgTouching(key);
  if (!list.length && !ims.length) { openNote(null, anchor, [key]); return; }
  closeNote(false);
  popKey = key; popAnchor = anchor;
  const p = $("#notePop");
  p.innerHTML = `<p class="npop-h">${refHTML(key)} <span>${countWords(list.length, ims.length)}</span></p>` +
    (ims.length ? `<div class="npop-imgs">${ims.slice().reverse().map(thumbBtn).join("")}</div>` : "") +
    list.slice().reverse().map((n) => `<button type="button" class="npop-i" data-open="${n.id}"><span class="npop-t"></span><small>${noteWhen(n.at)}</small></button>`).join("") +
    `<button type="button" class="npop-new" data-new="${esc(key)}">+ Nota nueva sobre ${esc(refAbout(key))}</button>` +
    (imgsOn() ? `<button type="button" class="npop-new" data-newimg="${esc(key)}">+ Imagen sobre ${esc(refAbout(key))}</button>` : "");
  const ts = p.querySelectorAll(".npop-t");
  list.slice().reverse().forEach((n, i) => { ts[i].textContent = n.text.trim().replace(/\s+/g, " "); });
  p.hidden = false;
  const r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
  let top = r.bottom + 6;
  if (top + h > innerHeight - 8 && r.top - h - 6 > 8) top = r.top - h - 6;
  p.style.left = `${Math.round(Math.max(8, Math.min(r.right - w, innerWidth - w - 16)) + scrollX)}px`;
  p.style.top = `${Math.round(top + scrollY)}px`;
  p.querySelector("button")?.focus({ preventScroll: true });
}
function closePop(focusBack = false) {
  const p = $("#notePop");
  if (p.hidden) return;
  p.hidden = true;
  const a = popAnchor;
  popKey = popAnchor = null;
  if (focusBack && a?.isConnected) a.focus({ preventScroll: true });
}
$("#notePop").addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]"), nw = e.target.closest("[data-new]");
  const im = e.target.closest("[data-img]"), ni = e.target.closest("[data-newimg]");
  const a = popAnchor;
  if (im) { closePop(); openImgView(im.dataset.img); }
  else if (ni) { closePop(); pickImage([ni.dataset.newimg]); }
  else if (o) { closePop(); openView(o.dataset.open); }
  else if (nw) { closePop(); openNote(null, a?.closest?.("#wheel") ? null : a, [nw.dataset.new]); }
});

document.addEventListener("pointerdown", (e) => {
  const t = e.target;
  if (!$("#noteLinkMenu").hidden && !$("#noteLinkMenu").contains(t) && !$("#noteLink").contains(t)) closeLinkMenu();
  if (!$("#notePop").hidden && !$("#notePop").contains(t) && !t.closest?.("[data-note]")) closePop();
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("#noteLinkMenu").hidden) { e.preventDefault(); closeLinkMenu(true); }
  else if (!$("#notePop").hidden) { e.preventDefault(); closePop(true); }
});
addEventListener("resize", () => { placeNoteEd(); closePop(); });
// los botones de nota de las tablas: antes que los otros clics de la fila (abrir la lectura, resaltar)
for (const sel of ["#panel-pos", "#panel-asp", "#panel-casas"]) {
  $(sel).addEventListener("click", (e) => {
    const b = e.target.closest("[data-note]");
    if (!b) return;
    e.stopPropagation();
    if (popKey === b.dataset.note && !$("#notePop").hidden) closePop();
    else openShortcut(b.dataset.note, b);
  }, true);
}
const noteBtn = (key, label) => {
  const n = notesOn() ? touching(key).length : 0, m = notesOn() ? imgTouching(key).length : 0;
  return `<button type="button" class="nbtn${n || m ? " has" : ""}" data-note="${esc(key)}" aria-label="${n || m ? countWords(n, m) : "Escribir una nota"}: ${esc(label)}" title="${n || m ? countWords(n, m) : "Nota"}">${NOTE_IC}</button>`;
};

/** Marca lo que tiene notas: los botones de las tablas y un puntito en la rueda (planetas, casas, ángulos, aspectos). */
function paintNoteMarks() {
  const on = notesOn();
  for (const b of document.querySelectorAll(".nbtn[data-note]")) {
    const n = on ? touching(b.dataset.note).length : 0, m = on ? imgTouching(b.dataset.note).length : 0;
    b.classList.toggle("has", n + m > 0);
    b.title = n || m ? countWords(n, m) : "Nota";
  }
  const svg = $("#wheel");
  svg.querySelectorAll(".wnote").forEach((e) => e.remove());
  svg.querySelectorAll(".amark.noted-a").forEach((e) => e.classList.remove("noted-a"));
  if (on) {
    const notes = [...notesNow(), ...chartImgs()];          // (las imágenes también llevan su puntito)
    const refs = new Set(notes.flatMap((n) => n.refs));
    const dot = (parent, x, y, r = 4.4) => {
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("class", "wnote");
      c.setAttribute("cx", (+x).toFixed(1)); c.setAttribute("cy", (+y).toFixed(1)); c.setAttribute("r", r);
      c.setAttribute("aria-hidden", "true");
      parent.append(c);
    };
    for (const b of chart.bodies) {
      if (!notes.some((n) => touches(n, keyPl(b.id), chart))) continue;
      const g = svg.querySelector(`.pl[data-id="${b.id}"]:not(.trip):not(.out):not(.ghost) .pdw`);
      const m = g && /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute("transform") || "");
      if (m) dot(g.closest(".pl"), +m[1] + 11, +m[2] - 11);
    }
    for (const t of svg.querySelectorAll(".hnum[data-h]")) {
      if (refs.has(keyHouse(+t.dataset.h))) dot(t.parentNode, +t.getAttribute("x") + 9, +t.getAttribute("y") - 8, 3.6);
    }
    for (const ax of ["asc", "mc"]) {
      const t = refs.has(ax) && svg.querySelector(`.axis-label[data-ax="${ax}"]`);
      if (!t) continue;
      const bb = t.getBBox();
      dot(t.parentNode, bb.x + bb.width + 4, bb.y + 2, 3.6);
    }
    for (const m of svg.querySelectorAll(".amark[data-a]")) if (refs.has(keyAsp(m.dataset.a, m.dataset.b))) m.classList.add("noted-a");
    // las casas y los ángulos que se pueden tocar para ver sus notas
    for (const e of svg.querySelectorAll(".hwedge[data-h], .hnum[data-h]")) e.classList.toggle("nt", touching(keyHouse(+e.dataset.h)).length + imgTouching(keyHouse(+e.dataset.h)).length > 0);
    for (const e of svg.querySelectorAll(".axis-label[data-ax]")) e.classList.toggle("nt", (e.dataset.ax === "asc" || e.dataset.ax === "mc") && refs.has(e.dataset.ax));
  } else {
    svg.querySelectorAll(".nt").forEach((e) => e.classList.remove("nt"));
  }
  if (!$("#panel-notas").hidden) $("#noteCount").textContent = countText();
  paintNotesCount();
}
/** El número de notas en el botón «Notas». */
function paintNotesCount() {
  const n = notesOn() ? noteCount(notesNow()) : 0;
  $("#notesCount").hidden = !n;
  $("#notesCount").textContent = n;
  $("#notesBtn").title = n ? `Las notas de la carta (${n})` : "Las notas de la carta";
}
const countText = () => { const n = noteCount(notesNow()), m = chartImgs().length; return n || m ? countWords(n, m) : "Sin notas"; };

// -- las marcas doradas en la rueda (lo que tiene notas): apagadas salvo que se pidan; se recuerda en este navegador
let noteMarksOn = false;
try { noteMarksOn = localStorage.getItem("carta:notemarks") === "1"; } catch { /* sin almacenamiento */ }
const paintMarksPref = () => {
  document.documentElement.toggleAttribute("data-nmarks", noteMarksOn);
  $("#noteMarks").checked = $("#cfgMarks").checked = noteMarksOn;
  if (typeof paintCfgSums === "function") paintCfgSums();
};
paintMarksPref();
for (const id of ["#noteMarks", "#cfgMarks"]) $(id).addEventListener("change", (e) => {
  noteMarksOn = e.target.checked;
  try { localStorage.setItem("carta:notemarks", noteMarksOn ? "1" : "0"); } catch { /* sin almacenamiento */ }
  paintMarksPref();
});

// -- la pestaña «Notas»: todas, la más nueva arriba, con un filtro por elemento
let noteFilter = "";
function renderNotes() {
  const list = $("#noteList");
  if (!chart || mode !== "natal") { list.replaceChildren(); return; }
  if (!notesOn()) {
    $("#noteCount").textContent = "";
    $("#noteAdd").hidden = true;
    $("#imgAdd").hidden = true;
    $("#imgStrip").hidden = true;
    $("#noteFilter").hidden = true;
    $("#noteMarksRow").hidden = true;
    list.innerHTML = shiftAt
      ? `<p class="muted nempty">Con la hora movida no se muestran las notas: son de la carta con la hora de nacimiento. Tocá «Volver a la de nacimiento» para verlas.</p>`
      : `<p class="muted nempty">Guardá la carta para poder escribirle notas.</p>`;
    return;
  }
  $("#noteAdd").hidden = false;
  $("#imgAdd").hidden = !imgsOn();
  $("#noteCount").textContent = countText();
  const notes = notesNow(), cimgs = chartImgs();
  $("#noteMarksRow").hidden = !notes.length && !cimgs.length;
  // el filtro: lo que vinculan las notas y las imágenes (y los planetas de sus aspectos)
  const keys = new Set();
  for (const n of [...notes, ...cimgs]) for (const r of n.refs) {
    if (!refExists(r, chart, visAsp()) && !r.startsWith("asp:")) continue;
    keys.add(r);
    if (r.startsWith("asp:")) r.slice(4).split("|").forEach((id) => keys.add(keyPl(id)));
  }
  if (noteFilter && !keys.has(noteFilter)) noteFilter = "";
  const f = $("#noteFilter");
  f.hidden = !keys.size;
  f.innerHTML = `<option value="">Todas</option>` + [...keys].sort(refSort)
    .map((k) => `<option value="${esc(k)}"${k === noteFilter ? " selected" : ""}>${esc(refText(k))} (${[...notes, ...cimgs].filter((n) => touches(n, k, chart)).length})</option>`).join("");
  renderImgStrip(noteFilter);
  if (!notes.length) {
    list.innerHTML = `<p class="muted nempty">Todavía no hay notas. Tocá «+ Nota» y escribí: la app te propone qué vincular (planetas en su casa, casas, el Ascendente, el Medio Cielo, aspectos). También desde ${NOTE_IC.replace("<svg", '<svg class="nic-inline"')} en Posiciones, Casas o Aspectos.</p>`;
    return;
  }
  const shown = notes.filter((n) => !noteFilter || touches(n, noteFilter, chart)).reverse();
  const phone = notesCompact();          // en la ventana de las notas (iPad, celular): «Ver en la carta»
  list.innerHTML = shown.map((n) => {
    const warn = n.refs.some((r) => refChange(r, n.snap[r]));
    const chips = [...n.refs].sort(refSort).map((r) => {
      const w = refChange(r, n.snap[r]);
      return `<button type="button" class="nchip${r === noteFilter ? " cur" : ""}${w ? " warn" : ""}" data-filter="${esc(r)}" aria-label="Filtrar: ${esc(refText(r))}"${w ? ` title="${esc(w)}"` : ""}>${refHTML(r)}</button>`;
    }).join("");
    return `<article class="ncard${n.id === litId ? " lit" : ""}" data-nid="${n.id}">` +
      `<p class="ntext"></p>` +
      `<div class="nchips">${chips || `<span class="nchip gen">General</span>`}</div>` +
      `<div class="nfoot"><span class="nd">${noteWhen(n.at)}${warn ? ` · <span class="nwarn">algo cambió en la carta</span>` : ""}</span>` +
      `${phone && n.refs.length ? `<button type="button" class="nlink-btn" data-see="${n.id}">Ver en la carta</button>` : ""}` +
      `<button type="button" class="nlink-btn" data-edit="${n.id}">Editar</button></div></article>`;
  }).join("") || `<p class="muted nempty">Ninguna nota nombra eso.</p>`;
  const ps = list.querySelectorAll(".ntext");
  shown.forEach((n, i) => { ps[i].textContent = n.text; });      // el texto va como texto (puede tener cualquier cosa)
}
$("#noteFilter").addEventListener("change", (e) => { noteFilter = e.target.value; renderNotes(); });
$("#noteAdd").addEventListener("click", () => openNote(null, $("#noteAdd")));
$("#noteList").addEventListener("click", (e) => {
  const fb = e.target.closest("[data-filter]"), ed = e.target.closest("[data-edit]"), see = e.target.closest("[data-see]");
  if (fb) { noteFilter = noteFilter === fb.dataset.filter ? "" : fb.dataset.filter; renderNotes(); return; }
  if (see) {                                   // iPad y celular: a la rueda, con la nota iluminada y un cartelito para volver
    closeNote(false);
    if (notesDlg.open) notesDlg.close();
    mview = "carta"; paintBar(); scrollTo(0, 0);
    lightNote(see.dataset.see, true);
    return;
  }
  const card = e.target.closest(".ncard");
  if (ed) { if (edNote?.id === ed.dataset.edit) closeNote(); else openNote(ed.dataset.edit, card); }
  else if (card && !e.target.closest("button, a")) openView(card.dataset.nid);
});

// -- leer una nota: en el centro, grande y sin editar, con sus vínculos (iluminados en la rueda) y «Editar»
let viewId = null;
function openView(nid) {
  const n = noteById(nid);
  if (!n || !notesOn()) return;
  closeNote(false);
  if ($("#noteEd").open) return;                      // quedó preguntando si guardar los cambios
  closePop();
  hideFicha();
  if (!notesCompact() && !notesDlg.open) { openNotesModal(); dockAuto = true; }
  viewId = nid;
  $("#noteViewCtx").textContent = `Nota · ${noteWhen(n.at)}`;
  $("#noteViewTitle").textContent = chart.input.name || "Carta natal";
  $("#noteViewText").textContent = n.text.trim();
  const warns = n.refs.map((r) => refChange(r, n.snap[r])).filter(Boolean);
  $("#noteViewWarn").hidden = !warns.length;
  $("#noteViewWarn").textContent = warns.join(" ");
  $("#noteViewRefs").innerHTML = n.refs.length
    ? [...n.refs].sort(refSort).map((r) => { const w = refChange(r, n.snap[r]); return `<span class="nchip${w ? " warn" : ""}" title="${esc(w || refText(r))}">${refHTML(r)}</span>`; }).join("")
    : `<span class="nchip gen">General</span>`;
  const d = $("#noteView");
  if (!d.open) { if (root.hasAttribute("data-ndock")) d.show(); else d.showModal(); }
  d.querySelector(".nview-body").scrollTop = 0;
  lightNote(nid, litBar && litId === nid);
}
function closeView() {
  const d = $("#noteView");
  if (d.open) d.close();
}
$("#noteView").addEventListener("close", () => {
  if (viewId && !edNote && !litBar) lightNote(null);
  viewId = null;
  dockDone();
});
$("#noteView").addEventListener("click", (e) => { if (e.target === e.currentTarget && e.currentTarget.matches(":modal")) closeView(); });     // el fondo
$("#noteViewX").addEventListener("click", closeView);
$("#noteViewBack").addEventListener("click", () => { dockAuto = false; closeView(); });
$("#noteView").addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !e.currentTarget.matches(":modal")) { e.preventDefault(); closeView(); }
});
$("#noteViewEdit").addEventListener("click", () => {
  const nid = viewId;
  closeView();
  if (nid) openNote(nid, null);
});
// con el mouse, pasar por una tarjeta ilumina en la rueda lo que vincula (si no hay otra nota abierta)
$("#noteList").addEventListener("mouseover", (e) => {
  const card = e.target.closest(".ncard");
  if (!card || edNote || !wheel?.note) return;
  const n = noteById(card.dataset.nid);
  wheel.note(n && n.refs.length ? litSel(n) : null);
});
$("#noteList").addEventListener("mouseleave", () => { if (!edNote) paintLit(); });
// -- tocar en la rueda algo que tiene notas (un planeta, una casa, el Asc o el MC, un aspecto) las ofrece. Con el dedo, el
// planeta abre su ficha (que ya trae sus notas); con lecturas, el planeta y los ángulos abren su ventana como siempre.
let wheelPointer = "mouse";
$("#wheel").addEventListener("pointerdown", (e) => { wheelPointer = e.pointerType || "mouse"; }, true);
$("#wheel").addEventListener("click", (e) => {
  if (!notesOn() || !e.target.closest) return;
  const t = e.target;
  let key = null, anchor = null;
  const pl = t.closest(".pl"), ax = t.closest(".axis-label[data-ax]"), am = t.closest(".amark[data-a], .asp[data-a]"), h = t.closest(".hnum[data-h], .hwedge[data-h]");
  if (pl) {
    if (pl.classList.contains("out") || pl.classList.contains("trip") || pl.dataset.tip || interpOn || wheelPointer !== "mouse") return;
    key = keyPl(pl.dataset.id); anchor = pl.querySelector(".pdw") || pl;
  } else if (ax) {
    if (interpOn || (ax.dataset.ax !== "asc" && ax.dataset.ax !== "mc")) return;
    key = ax.dataset.ax; anchor = ax;
  } else if (am) {
    if (am.dataset.a.startsWith("o:") || am.dataset.b.startsWith("o:")) return;
    key = keyAsp(am.dataset.a, am.dataset.b); anchor = am;
  } else if (h) {
    key = keyHouse(+h.dataset.h); anchor = svg_hnum(h);
  }
  if (!key || (!touching(key).length && !imgTouching(key).length)) return;
  e.stopPropagation();
  openShortcut(key, anchor);
});
const svg_hnum = (el) => $("#wheel").querySelector(`.hnum[data-h="${el.dataset.h}"]`) || el;
$("#noteLitEdit").addEventListener("click", () => { if (litId) openNote(litId, null); });
$("#noteLitX").addEventListener("click", () => { closeNote(false); lightNote(null); });

// -- la ficha del planeta tocado en la rueda (con el dedo y sin lecturas): signo, grados, casa y sus aspectos, en una
// tarjeta abajo de la pantalla. Se va al soltar el planeta (tocar afuera, de nuevo el mismo o la ×).
/** En la ficha: las notas que nombran a ese planeta (tocarlas las abre) y empezar una nueva ya vinculada. */
function pfiNotesHTML(bid) {
  const list = touching(keyPl(bid)).slice().reverse(), ims = imgTouching(keyPl(bid)).slice().reverse();
  return `<div class="pfi-nsec"><p class="pfi-nlab">${NOTE_IC} Notas${list.length ? ` <span class="pfi-ncount">${list.length}</span>` : ""}</p>` +
    (ims.length ? `<div class="npop-imgs pfi-imgs">${ims.map(thumbBtn).join("")}</div>` : "") +
    list.map((n) => `<button type="button" class="pfi-ni" data-open="${n.id}">${esc(n.text.trim().replace(/\s+/g, " "))}</button>`).join("") +
    `<button type="button" class="pfi-nnew" data-new="${keyPl(bid)}">+ Nota sobre ${esc(bodyName(bid))}</button>` +
    (imgsOn() ? `<button type="button" class="pfi-nnew" data-newimg="${keyPl(bid)}">+ Imagen sobre ${esc(bodyName(bid))}</button>` : "") + `</div>`;
}
$("#pfi").addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]"), nw = e.target.closest("[data-new]");
  const im = e.target.closest("[data-img]"), ni = e.target.closest("[data-newimg]");
  if (im) openImgView(im.dataset.img);
  else if (ni) pickImage([ni.dataset.newimg]);
  else if (o) openView(o.dataset.open);
  else if (nw) openNote(null, null, [nw.dataset.new]);
});
function hideFicha() {
  const el = $("#pfi");
  if (!el.hidden) { el.hidden = true; el.replaceChildren(); }
}
function showFicha(id, note = "", trip = false) {
  const ring = outerRing(), out = id.startsWith("o:"), bid = out ? id.slice(2) : id;
  const body = (out ? ring?.bodies : chart?.bodies)?.find((b) => b.id === bid);
  if (!body || !wheel) { hideFicha(); return; }
  const nm = (oid) => {
    const o = oid.startsWith("o:"), b = o ? oid.slice(2) : oid;
    return { b, html: esc(BODY[b]?.name || b) + (ring ? ` <span class="pfi-tag">${esc(o ? ring.short : "natal")}</span>` : "") };
  };
  const s = split(body.lon), me = nm(id);
  const house = body.house && !chart?.notime ? `${out ? cap(ring.houseWord) : "Casa"} ${body.house}` : "";
  const asps = wheel.aspectsOf(id).map((a) => ({ ...a, other: a.a === id ? a.b : a.a })).sort((x, y) => x.orb - y.orb);
  const rows = asps.map((a) => {
    const A = ASPECT[a.type], o = nm(a.other);
    const ph = a.applying === true ? "aplicativo" : a.applying === false ? "separativo" : "";
    return `<li><span class="a-ic ${A.cls}" title="${A.name}">${A.icon}</span><span class="pfi-g" aria-hidden="true">${glyphHTML(o.b) || ""}</span>` +
      `<span class="pfi-an"><span class="pfi-at">${A.name}</span> ${o.html}</span><span class="pfi-orb" title="${ph}">${fmtOrb(a.orb)}${ph ? ` ${ph[0].toUpperCase()}` : ""}</span></li>`;
  }).join("");
  const el = $("#pfi");
  el.innerHTML = `<div class="pfi-head"><span class="pfi-b" aria-hidden="true">${badge(bid)}</span><div class="pfi-t">` +
    `<h3 id="pfiTitle">${me.html}</h3><p class="pfi-pos"><span class="g" aria-hidden="true">${signHTML(s.sign)}</span> ${SIGNS[s.sign]} ` +
    `${s.deg}°${String(s.min).padStart(2, "0")}′${body.retro ? ' <span class="rx">R</span>' : ""}${house ? ` · ${house}` : ""}</p></div>` +
    `<button type="button" class="iconbtn pfi-x" aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>` +
    (note ? `<div class="pfi-note${trip ? " trip" : ""}">${String(note).split("\n").map((l) => `<p>${esc(l)}</p>`).join("")}</div>` : "") +
    (!out && notesOn() ? pfiNotesHTML(bid) : "") +
    (rows ? `<ul class="pfi-list" aria-label="Aspectos">${rows}</ul>` : `<p class="pfi-none">Sin aspectos en la rueda.</p>`);
  el.hidden = false;
}

// ---------- imágenes propias de cada carta (solo en la versión local, la de la Mac) -----------------------------------
// Cada imagen es de una carta guardada y se vincula como las notas (planeta en su casa y signo, casa, Asc, MC, aspecto).
// Se ven en la pestaña «Notas» (arriba de las notas, con el mismo filtro), en la ficha del planeta y al tocar en la rueda
// lo que las tiene. La «Galería» junta las de todas las cartas, con un buscador por posición. Viven en la carpeta de datos
// de la Mac (images.py): no se sincronizan ni van en «Exportar copia». En la versión pública no aparecen.
const IMG_IC = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m4.5 17.5 5-5 3.5 3.5 2.5-2.5 4 4"/></svg>`;
const imgsOn = () => imgsReady && notesOn();
const chartImgs = () => (imgsOn() ? imgs.filter((i) => i.chart === saved.activeId) : []);
const imgTouching = (key) => chartImgs().filter((i) => touches(i, key, chart));
const imgById = (id) => imgs.find((i) => i.id === id) || null;
const imgName = (i) => i.title || "Sin título";
const thumbBtn = (i) => `<button type="button" class="ithumb" data-img="${i.id}" title="${esc(imgName(i))}"><img src="${images.url(i.id, true)}" alt="${esc(i.title || "Imagen")}" loading="lazy" decoding="async"></button>`;
const countWords = (n, m) => [n ? (n === 1 ? "1 nota" : `${n} notas`) : "", m ? (m === 1 ? "1 imagen" : `${m} imágenes`) : ""].filter(Boolean).join(" · ");

async function loadImages() {
  try {
    imgs = await images.list();
    imgsReady = true;
  } catch {
    imgs = []; imgsReady = false;           // un servidor de una versión anterior: sin imágenes, sin aviso
  }
  $("#navGallery").hidden = !imgsReady;
  paintGalleryN();
  afterImgs();
}
function paintGalleryN() { $("#navGalleryN").textContent = imgs.length ? String(imgs.length) : ""; }
function afterImgs() {
  paintGalleryN();
  if (page === "chart" && chart && mode === "natal") { renderNotes(); paintNoteMarks(); }
  if (page === "gallery") renderGallery();
}

/** En la pestaña «Notas»: las imágenes de la carta (las más nuevas primero), con el mismo filtro que las notas. */
function renderImgStrip(filter) {
  const box = $("#imgStrip");
  const all = chartImgs();
  const list = all.filter((i) => !filter || touches(i, filter, chart)).reverse();
  box.hidden = !all.length;
  box.innerHTML = all.length
    ? `<p class="istrip-h">${IMG_IC}<span>Imágenes</span> <span class="istrip-n">${list.length}${list.length !== all.length ? ` de ${all.length}` : ""}</span></p>` +
      (list.length ? `<div class="istrip-row">${list.map(thumbBtn).join("")}</div>` : `<p class="muted istrip-none">Ninguna imagen nombra eso.</p>`)
    : "";
}
$("#imgStrip").addEventListener("click", (e) => {
  const b = e.target.closest("[data-img]");
  if (b) openImgView(b.dataset.img);
});
$("#imgStrip").addEventListener("mouseover", (e) => {          // con el mouse: ilumina en la rueda lo que vincula
  const b = e.target.closest("[data-img]"), it = b && imgById(b.dataset.img);
  if (it && !edNote && wheel?.note) wheel.note(it.refs.length ? litSel(it) : null);
});
$("#imgStrip").addEventListener("mouseleave", () => { if (!edNote) paintLit(); });

// -- elegir una imagen: el selector de archivos; después, el editor (con lo que ya venía vinculado)
let pickRefs = [];
function pickImage(preRefs = []) {
  if (!imgsOn()) return;
  pickRefs = preRefs;
  const f = $("#imgFile");
  f.value = "";
  f.click();
}
$("#imgAdd").addEventListener("click", () => pickImage([]));
$("#imgFile").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file || !imgsOn()) return;
  openImgEd(null, pickRefs);
  imgBusy = true; paintImgSave();
  imgStatus("Preparando la imagen…");
  try {
    const p = await prepImage(file);
    if (!edImg || edImg.id) { URL.revokeObjectURL(p.preview); return; }        // se cerró mientras tanto
    edImg.payload = { data: p.data, thumb: p.thumb, w: p.w, h: p.h };
    edImg.preview = p.preview;
    $("#imgEdImg").src = p.preview;
    if (!$("#imgEdName").value) $("#imgEdName").value = file.name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ").slice(0, 120);
    imgStatus("");
  } catch (err) {
    imgStatus(err.message || "No se pudo abrir esa imagen.", true);
  } finally {
    imgBusy = false; paintImgSave();
  }
});

// -- el editor: la imagen, su título, un comentario y los vínculos (sugeridos por el texto, o a mano con «+ Vincular»)
let edImg = null, imgBusy = false;
function openImgEd(id, preRefs = []) {
  if (!imgsOn()) return;
  const it = id ? imgById(id) : null;
  if (id && !it) return;
  closeImgView(); closePop(); hideFicha(); closeImgLink();
  if (edImg?.preview) URL.revokeObjectURL(edImg.preview);
  edImg = it ? { id, refs: [...it.refs], snap: { ...(it.snap || {}) } } : { id: null, refs: [], snap: {}, payload: null, preview: "" };
  for (const r of preRefs) imgAddRef(r, false);
  $("#imgEdCtx").textContent = it ? "Editar imagen" : "Imagen nueva";
  $("#imgEdTitle").textContent = chart.input.name || "Carta natal";
  $("#imgEdImg").src = it ? images.url(id) : "";
  $("#imgEdImg").alt = it ? (it.title || "Imagen") : "";
  $("#imgEdName").value = it?.title || "";
  $("#imgEdText").value = it?.text || "";
  $("#imgEdDel").hidden = !it;
  imgDelArm(false);
  imgStatus("");
  paintImgEd();
  const d = $("#imgEd");
  if (!d.open) d.showModal();
  d.querySelector(".ied-body").scrollTop = 0;
}
function closeImgEd() {
  const d = $("#imgEd");
  if (d.open) d.close();
}
$("#imgEd").addEventListener("close", () => {
  closeImgLink();
  if (edImg?.preview) URL.revokeObjectURL(edImg.preview);
  edImg = null;
  $("#imgEdImg").removeAttribute("src");
});
$("#imgEdX").addEventListener("click", closeImgEd);
$("#imgEd").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeImgEd(); });
function imgStatus(text, err = false) {
  const el = $("#imgEdStatus");
  el.textContent = text;
  el.classList.toggle("err", err);
}
function paintImgSave() { $("#imgEdSave").disabled = imgBusy || !edImg || (!edImg.id && !edImg.payload); }
function imgAddRef(key, paint = true) {
  if (!edImg || edImg.refs.includes(key) || edImg.refs.length >= REF_MAX || !refExists(key, chart, visAsp())) return;
  edImg.refs.push(key);
  const s = snapOf(key, chart, visAsp());
  if (Object.keys(s).length) edImg.snap[key] = s;
  if (paint) paintImgEd();
}
function imgDropRef(key) {
  if (!edImg) return;
  edImg.refs = edImg.refs.filter((r) => r !== key);
  delete edImg.snap[key];
  paintImgEd();
}
function paintImgEd() {
  if (!edImg) return;
  const refs = edImg.refs;
  $("#imgRefs").innerHTML = refs.length
    ? [...refs].sort(refSort).map((r) => {
      const w = refChange(r, edImg.snap[r]);
      return `<span class="nchip on${w ? " warn" : ""}" data-ref="${esc(r)}"${w ? ` title="${esc(w)}"` : ""}>${refHTML(r)}` +
        `<button type="button" class="nchip-x" data-drop="${esc(r)}" aria-label="Quitar el vínculo: ${esc(refText(r))}">${X_IC}</button></span>`;
    }).join("")
    : `<span class="nrefs-none">Sin vínculos: es sobre la carta en general.</span>`;
  const txt = `${$("#imgEdName").value}\n${$("#imgEdText").value}`;
  const sugs = detectRefs(txt, chart, visAsp(), DETECT_NAMES).filter((s) => !refs.includes(s.key));
  $("#imgSugRow").hidden = !sugs.length;
  $("#imgSugs").innerHTML = sugs.map((s) => `<button type="button" class="nchip sug${s.warn ? " warn" : ""}" data-add="${esc(s.key)}" ` +
    `aria-label="Vincular: ${esc(refText(s.key))}"${s.warn ? ` title="Ojo: ${esc(s.warn)}"` : ""}><span class="nchip-plus" aria-hidden="true">+</span>${refHTML(s.key)}</button>`).join("");
  $("#imgLink").disabled = refs.length >= REF_MAX;
  paintImgSave();
}
let imgSugTimer = 0;
for (const id of ["#imgEdName", "#imgEdText"]) $(id).addEventListener("input", () => { clearTimeout(imgSugTimer); imgSugTimer = setTimeout(paintImgEd, 250); });
$("#imgEd").addEventListener("click", (e) => {
  const d = e.target.closest("[data-drop]"), a = e.target.closest("[data-add]");
  if (d) imgDropRef(d.dataset.drop);
  else if (a) imgAddRef(a.dataset.add);
});
function openImgLink(view = "main") {
  const m = $("#imgLinkMenu");
  m.innerHTML = linkMenuHTML(view, (k) => !!edImg?.refs.includes(k));
  m.hidden = false;
  $("#imgLink").setAttribute("aria-expanded", "true");
  m.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
}
function closeImgLink(focusBtn = false) {
  const m = $("#imgLinkMenu");
  if (m.hidden) return;
  m.hidden = true;
  $("#imgLink").setAttribute("aria-expanded", "false");
  if (focusBtn) $("#imgLink").focus({ preventScroll: true });
}
$("#imgLink").addEventListener("click", () => ($("#imgLinkMenu").hidden ? openImgLink() : closeImgLink()));
$("#imgLinkMenu").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  e.stopPropagation();
  if (b.dataset.view) { openImgLink(b.dataset.view); return; }
  if (!b.dataset.pick) return;
  if (edImg?.refs.includes(b.dataset.pick)) imgDropRef(b.dataset.pick); else imgAddRef(b.dataset.pick);
  closeImgLink(true);
});
$("#imgLinkMenu").addEventListener("keydown", (e) => {
  const items = [...$("#imgLinkMenu").querySelectorAll("button:not([disabled])")];
  const i = items.indexOf(document.activeElement);
  if (e.key === "ArrowDown") { e.preventDefault(); (items[i + 1] || items[0])?.focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); (items[i - 1] || items[items.length - 1])?.focus(); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeImgLink(true); }
});
document.addEventListener("pointerdown", (e) => {
  if (!$("#imgLinkMenu").hidden && !$("#imgLinkMenu").contains(e.target) && !$("#imgLink").contains(e.target)) closeImgLink();
}, true);
$("#imgEdSave").addEventListener("click", async () => {
  if (!edImg || imgBusy || !imgsOn()) return;
  const body = { title: $("#imgEdName").value.trim(), text: $("#imgEdText").value.trim(), refs: [...edImg.refs], snap: { ...edImg.snap } };
  imgBusy = true; paintImgSave();
  imgStatus("Guardando…");
  try {
    const rec = edImg.id ? await images.update(edImg.id, body) : await images.create({ chart: saved.activeId, ...edImg.payload, ...body });
    const i = imgs.findIndex((x) => x.id === rec.id);
    if (i >= 0) imgs[i] = rec; else imgs.push(rec);
    imgBusy = false;
    closeImgEd();
    afterImgs();
  } catch (err) {
    imgStatus(`No se pudo guardar: ${err.message}`, true);
  } finally {
    imgBusy = false; paintImgSave();
  }
});
let imgDelTimer = 0;
function imgDelArm(on) {
  const b = $("#imgEdDel");
  clearTimeout(imgDelTimer);
  b.dataset.arm = on ? "1" : "";
  b.textContent = on ? "¿Borrar? Tocá de nuevo" : "Borrar imagen";
  if (on) imgDelTimer = setTimeout(() => imgDelArm(false), 4000);
}
async function deleteImg(id, from) {
  try {
    await images.remove(id);
  } catch (err) {
    if (err.status !== 404) throw err;           // (si ya no estaba, da igual)
  }
  imgs = imgs.filter((x) => x.id !== id);
  if (from) from.close();
  afterImgs();
}
$("#imgEdDel").addEventListener("click", async () => {
  if (!edImg?.id) return;
  if ($("#imgEdDel").dataset.arm !== "1") { imgDelArm(true); return; }
  imgDelArm(false);
  try { await deleteImg(edImg.id, $("#imgEd")); } catch (err) { imgStatus(`No se pudo borrar: ${err.message}`, true); }
});

// -- ver una imagen: grande, con su título, comentario y vínculos. En la carta abierta, «Editar»; desde la galería,
// «Abrir la carta» (y si la carta se borró, «Borrar»)
let viewImg = null;
/** Un vínculo según la foto que se guardó (para la galería: ahí no está calculada cada carta). */
function refSnapHTML(key, s = {}) {
  const k = parseKey(key);
  if (!k) return esc(key);
  if (k.kind === "angle") return `${BODY[key].tag}${s.sign != null ? ` ${sgl(s.sign)}` : ""}`;
  if (k.kind === "house") return `Casa ${roman(k.n)}`;
  if (k.kind === "pl") return `${gl(k.ids[0])}${s.house ? ` en ${roman(s.house)}` : ""}${s.sign != null ? ` · ${sgl(s.sign)}` : ""}`;
  const A = ASPECT[s.type], [x, y] = aspOrder(k.ids);
  return A ? `${gl(x)}<span class="a-ic ${A.cls}" aria-hidden="true">${A.icon}</span>${gl(y)}` : `${gl(x)} ${gl(y)}`;
}
/** Los dos planetas de un aspecto en el orden de siempre (Sol, Luna, Mercurio…), no el alfabético del vínculo. */
const aspOrder = (ids) => [...ids].sort((a, b) => REF_ORDER.indexOf(a) - REF_ORDER.indexOf(b));
function refSnapText(key, s = {}) {
  const k = parseKey(key);
  if (!k) return key;
  if (k.kind === "angle") return `${bodyName(key)}${s.sign != null ? ` en ${SIGNS[s.sign]}` : ""}`;
  if (k.kind === "house") return `Casa ${roman(k.n)}${s.sign != null ? ` (cúspide en ${SIGNS[s.sign]})` : ""}`;
  if (k.kind === "pl") return `${bodyName(k.ids[0])}${s.house ? ` en casa ${roman(s.house)}` : ""}${s.sign != null ? `, ${SIGNS[s.sign]}` : ""}`;
  const [x, y] = aspOrder(k.ids);
  return `${bodyName(x)} ${ASP_WORD[s.type] || "y"} ${bodyName(y)}`;
}
const snapChips = (it) => (it.refs.length
  ? [...it.refs].sort(refSort).map((r) => `<span class="nchip" title="${esc(refSnapText(r, it.snap?.[r]))}">${refSnapHTML(r, it.snap?.[r])}</span>`).join("")
  : `<span class="nchip gen">General</span>`);
function openImgView(id, fromGallery = false) {
  const it = imgById(id);
  if (!it) return;
  closePop(); hideFicha();
  viewImg = id;
  const here = !fromGallery && imgsOn() && it.chart === saved.activeId;
  const owner = saved.find(it.chart);
  $("#imgViewCtx").textContent = `${owner ? owner.name : "Carta borrada"} · ${noteWhen(it.at)}`;
  $("#imgViewTitle").textContent = imgName(it);
  const im = $("#imgViewImg");
  im.src = images.url(id);
  im.alt = it.title || "Imagen";
  if (it.w && it.h) { im.width = it.w; im.height = it.h; } else { im.removeAttribute("width"); im.removeAttribute("height"); }
  $("#imgViewText").textContent = it.text || "";
  $("#imgViewText").hidden = !it.text;
  const warns = here ? it.refs.map((r) => refChange(r, it.snap?.[r])).filter(Boolean) : [];
  $("#imgViewWarn").hidden = !warns.length;
  $("#imgViewWarn").textContent = warns.join(" ");
  $("#imgViewRefs").innerHTML = here
    ? (it.refs.length ? [...it.refs].sort(refSort).map((r) => { const w = refChange(r, it.snap?.[r]); return `<span class="nchip${w ? " warn" : ""}" title="${esc(w || refText(r))}">${refHTML(r)}</span>`; }).join("") : `<span class="nchip gen">General</span>`)
    : snapChips(it);
  $("#imgViewEdit").hidden = !here;
  $("#imgViewOpen").hidden = here || !owner;
  $("#imgViewDel").hidden = !!owner;
  imgViewDelArm(false);
  const d = $("#imgView");
  if (!d.open) d.showModal();
  d.querySelector(".iview-body").scrollTop = 0;
}
function closeImgView() {
  const d = $("#imgView");
  if (d.open) d.close();
}
$("#imgView").addEventListener("close", () => { viewImg = null; });
$("#imgViewX").addEventListener("click", closeImgView);
$("#imgView").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeImgView(); });
$("#imgViewEdit").addEventListener("click", () => { const id = viewImg; closeImgView(); if (id) openImgEd(id); });
$("#imgViewOpen").addEventListener("click", async () => {
  const it = imgById(viewImg), owner = it && saved.find(it.chart);
  closeImgView();
  if (!owner) return;
  if (mode !== "natal") { mode = "natal"; rememberView(); paintMode(); }      // las imágenes son de la carta natal
  await openSaved(owner);
  if (imgsOn() && saved.activeId === it.chart) openImgView(it.id);
});
let imgViewDelTimer = 0;
function imgViewDelArm(on) {
  const b = $("#imgViewDel");
  clearTimeout(imgViewDelTimer);
  b.dataset.arm = on ? "1" : "";
  b.textContent = on ? "¿Borrar? Tocá de nuevo" : "Borrar imagen";
  if (on) imgViewDelTimer = setTimeout(() => imgViewDelArm(false), 4000);
}
$("#imgViewDel").addEventListener("click", async () => {
  if (!viewImg) return;
  if ($("#imgViewDel").dataset.arm !== "1") { imgViewDelArm(true); return; }
  imgViewDelArm(false);
  try { await deleteImg(viewImg, $("#imgView")); } catch (err) { $("#imgViewWarn").hidden = false; $("#imgViewWarn").textContent = `No se pudo borrar: ${err.message}`; }
});

// -- la Galería: todas las imágenes de todas las cartas, con un buscador por posición (por la foto de cada vínculo)
const gal = { q: "", chart: "", pl: "", sign: "", house: "", a: "", asp: "", b: "" };
let galInit = false, galOpen = false;
function initGallery() {
  if (galInit) return;
  galInit = true;
  $("#galChart").addEventListener("change", (e) => { gal.chart = e.target.value; renderGallery(); });
  galOpen = matchMedia("(min-width: 700px)").matches;         // en la compu, la búsqueda por posición arranca abierta
  $("#galQ").addEventListener("input", (e) => { gal.q = e.target.value; renderGallery(); });
  $("#galClear").addEventListener("click", () => {
    for (const k of Object.keys(gal)) gal[k] = "";
    $("#galQ").value = "";
    renderGallery();
  });
  $("#galPosBtn").addEventListener("click", () => { galOpen = !galOpen; renderGallery(); });
  $("#galFClose").addEventListener("click", () => { galOpen = false; renderGallery(); $("#galPosBtn").focus({ preventScroll: true }); });
  $("#galPosClear").addEventListener("click", () => { Object.assign(gal, { pl: "", sign: "", house: "", a: "", asp: "", b: "" }); renderGallery(); });
  $("#galActiveChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-clear]");
    if (!b) return;
    Object.assign(gal, b.dataset.clear === "pos" ? { pl: "", sign: "", house: "" } : { a: "", asp: "", b: "" });
    renderGallery();
  });
  $("#galGrid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-img]");
    if (b) openImgView(b.dataset.img, true);
  });
}
function renderGallery() {
  initGallery();
  const opt = (v, t) => Object.assign(document.createElement("option"), { value: v, textContent: t });
  // el filtro de carta: solo las que tienen imágenes (y «Cartas borradas» si quedó alguna suelta)
  const per = new Map();
  for (const i of imgs) per.set(i.chart, (per.get(i.chart) || 0) + 1);
  const owners = [...per.keys()].map((id) => saved.find(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const gone = imgs.filter((i) => !saved.find(i.chart)).length;
  if (gal.chart && gal.chart !== "gone" && !per.has(gal.chart)) gal.chart = "";
  if (gal.chart === "gone" && !gone) gal.chart = "";
  $("#galChart").replaceChildren(opt("", `todas (${owners.length})`), ...owners.map((c) => opt(c.id, `${c.name} (${per.get(c.id)})`)),
    ...(gone ? [opt("gone", `cartas borradas (${gone})`)] : []));
  $("#galChart").value = gal.chart;
  // la búsqueda por posición: las mismas filas de símbolos que en Mis cartas
  const angle = gal.pl === "asc" || gal.pl === "mc";
  if (angle && gal.house) gal.house = "";
  if (gal.a && gal.b === gal.a) gal.b = "";
  const set = (k) => (v) => { gal[k] = v; renderGallery(); };
  pkRow($("#galPl"), pkPlanets(["asc", "mc"]), gal.pl, "", set("pl"));
  pkRow($("#galSign"), pkSigns(), gal.sign, "", set("sign"));
  pkRow($("#galHouse"), pkHouses(angle), gal.house, "", set("house"));
  pkRow($("#galA"), pkPlanets(), gal.a, "", set("a"));
  pkRow($("#galAsp"), pkAsps(), gal.asp, "", set("asp"));
  pkRow($("#galB"), pkPlanets().map((x) => [...x, x[0] === gal.a]), gal.b, "", set("b"));
  const chips = pkChipsHTML(gal, "aspecto", true);
  $("#galActiveChips").innerHTML = chips;
  $("#galActive").hidden = !chips;
  $("#galFilters").hidden = !galOpen;
  $("#galPosBtn").setAttribute("aria-expanded", String(galOpen));
  const posOn = !!(gal.pl || gal.sign || gal.house || gal.a || gal.asp || gal.b);
  $("#galPosBtn").classList.toggle("on", posOn);
  $("#galFilters").classList.toggle("on", posOn);
  const on = Object.values(gal).some(Boolean);
  const list = imgs.filter((i) => (gal.chart === "gone" ? !saved.find(i.chart) : true) &&
    imageMatches(i, { ...gal, chart: gal.chart === "gone" ? "" : gal.chart })).reverse();
  $("#galClear").hidden = !on;
  $("#galPosDot").hidden = !posOn;
  $("#galCount").textContent = !imgs.length ? "" : on ? `${list.length} de ${imgs.length === 1 ? "1 imagen" : `${imgs.length} imágenes`}` : (imgs.length === 1 ? "1 imagen" : `${imgs.length} imágenes`);
  const grid = $("#galGrid");
  if (!imgs.length) {
    grid.innerHTML = `<p class="muted gal-empty">Todavía no hay imágenes. Abrí una carta guardada, andá a <strong>Notas</strong> y tocá <strong>+ Imagen</strong>: la podés vincular a un planeta, una casa o un aspecto, como las notas.</p>`;
    return;
  }
  if (!list.length) { grid.innerHTML = `<p class="muted gal-empty">Ninguna imagen coincide con la búsqueda.</p>`; return; }
  grid.innerHTML = list.map((i) => {
    const owner = saved.find(i.chart);
    return `<button type="button" class="gal-card" data-img="${i.id}" aria-label="${esc(`${imgName(i)}, de ${owner ? owner.name : "una carta borrada"}`)}">` +
      `<span class="gal-im"><img src="${images.url(i.id, true)}" alt="" loading="lazy" decoding="async"></span>` +
      `<span class="gal-cap"><strong class="gal-t">${esc(imgName(i))}</strong><small class="gal-who${owner ? "" : " gone"}">${esc(owner ? owner.name : "Carta borrada")}</small>` +
      `<span class="nchips gal-refs">${snapChips(i)}</span></span></button>`;
  }).join("");
}
config().then(() => { if (imagesOn()) loadImages(); });

// -- celular: la barra de abajo. «Carta» es la rueda natal sola, «Tablas» las tablas de la carta natal; «Tránsitos» y
// «Sinastría» son sus vistas (rueda y tablas). Reemplaza al selector Natal / Tránsitos / Sinastría de arriba.
function paintBar() {
  const root = document.documentElement;
  root.toggleAttribute("data-mbar", page === "chart" && !$("#stage").hidden);
  if (!root.hasAttribute("data-mbar")) setFab(false);
  if (root.hasAttribute("data-tsheet") && (!root.hasAttribute("data-mbar") || !(mode === "transit" || (mode === "natal" && shiftOn)))) setTsheet(false);
  paintPill();
  fitTitle();
  root.dataset.mview = mview;
  const cur = mode === "natal" ? mview : mode;
  $("#mbar").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === cur)));
}
// -- celular: el botón flotante despliega Cerca de cúspide, Viajes e Imprimir (la CSS los ubica arriba de él). Prender o apagar
// no lo cierra (se ve cómo quedó); Imprimir y el filtro de viajes sí. Un puntito avisa si hay algo prendido.
function setFab(open) {
  const root = document.documentElement;
  root.toggleAttribute("data-fab", open);
  $("#fab").setAttribute("aria-expanded", String(open));
}
$("#fab").addEventListener("click", () => {
  const open = !document.documentElement.hasAttribute("data-fab");
  setFab(open);
  if (open) $(".modeacts > button:not([hidden])")?.focus({ preventScroll: true });
});
function paintFab() {
  const spill = $("#spillBtn").getAttribute("aria-pressed") === "true" && !$("#spillBtn").hidden;
  const trip = $("#tripBtn").getAttribute("aria-pressed") === "true" && !$("#tripBtn").hidden;
  $("#fab").classList.toggle("on", spill || trip);
  $("#fab").classList.toggle("reach", spill && !trip);
}
new MutationObserver(paintFab).observe($(".modeacts"), { subtree: true, attributes: true, attributeFilter: ["aria-pressed", "hidden"] });
$("#printBtn").addEventListener("click", () => setFab(false));
// «Notas»: abre las notas en la columna de las tablas (de nuevo, vuelve a la pestaña de antes); en el celular, desde el
// botón flotante, va a «Tablas» con las notas
let tabBeforeNotes = "tab-stair";
// En el iPad y el celular (pantalla de una columna, o con el dedo) las notas se abren en una ventana: el panel de las notas
// se mueve adentro mientras está abierta y vuelve a su lugar al cerrarla.
const notesCompact = () => matchMedia("(max-width: 1180px), (hover: none)").matches;
const notesDlg = $("#notesDlg");
let notesHome = null;
function openNotesModal() {
  const p = $("#panel-notas");
  if (!notesHome) notesHome = { parent: p.parentElement, next: p.nextSibling };
  hideFicha();
  wheel?.clear();
  $("#notesDlgTitle").textContent = chart?.input?.name || "Carta natal";
  $("#notesDlgBody").append(p);
  p.hidden = false;
  renderNotes();
  if (!notesDlg.open) {
    if (notesCompact()) notesDlg.showModal();
    else { root.toggleAttribute("data-ndock", true); notesDlg.show(); }      // compu: al costado, sin tapar la carta
  }
  notesDlg.querySelector(".pdl-body").scrollTop = 0;
  $("#notesBtn").setAttribute("aria-pressed", "true");
}
notesDlg.addEventListener("close", () => {
  closeView();
  if ($("#noteEd").open && root.hasAttribute("data-ndock")) closeNote(false, true);
  root.toggleAttribute("data-ndock", false);
  dockAuto = false;
  const p = $("#panel-notas");
  if (notesHome) notesHome.parent.insertBefore(p, notesHome.next);
  const onTab = $("#tab-notas").getAttribute("aria-selected") === "true";
  p.hidden = !onTab;
  $("#notesBtn").setAttribute("aria-pressed", String(onTab));
});
// compu: si el drawer se abrió solo para una nota (desde una tabla o la rueda), al cerrarla se cierra también y se vuelve
// a donde se estaba; «‹ Notas» en cambio va a la lista
let dockAuto = false;
function dockDone() {
  if (dockAuto && notesDlg.open && !$("#noteEd").open && !$("#noteView").open) notesDlg.close();
}
/** Cierra las notas; si hay una nota abierta con cambios, primero pregunta (salvo force: cambiar de página o de modo). */
function closeNotes(force = false) {
  if ($("#noteEd").open) { closeNote(false, force); if ($("#noteEd").open) return false; }
  closeView();
  if (notesDlg.open) notesDlg.close();
  return true;
}
notesDlg.addEventListener("click", (e) => { if (e.target === e.currentTarget && !root.hasAttribute("data-ndock")) closeNotes(); });     // el fondo
$("#notesDlgX").addEventListener("click", () => closeNotes());
$("#notesBtn").addEventListener("click", () => {
  setFab(false);
  if (notesDlg.open) closeNotes(); else { openNotesModal(); dockAuto = false; }
});
document.addEventListener("keydown", (e) => {          // compu: Esc cierra el drawer (la nota abierta se cierra antes, con su propio Esc)
  if (e.key !== "Escape" || e.defaultPrevented || !notesDlg.open || !root.hasAttribute("data-ndock")) return;
  if ($("#noteEd").open || $("#noteView").open || document.querySelector("dialog:modal")) return;
  e.preventDefault(); closeNotes();
});
// la ventana cambia de tamaño y pasa de compu a iPad (o al revés) con las notas abiertas: se cierran
matchMedia("(max-width: 1180px), (hover: none)").addEventListener("change", () => { if (notesDlg.open) closeNotes(true); });
$("#tripMore").addEventListener("click", () => setFab(false));
document.addEventListener("pointerdown", (e) => {
  if (document.documentElement.hasAttribute("data-fab") && !$(".modeacts").contains(e.target) && !$("#fab").contains(e.target)) setFab(false);
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.documentElement.hasAttribute("data-fab")) { e.preventDefault(); setFab(false); $("#fab").focus({ preventScroll: true }); }
});

$("#mbar").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-v]");
  if (!b) return;
  const v = b.dataset.v, cur = mode === "natal" ? mview : mode;
  setFab(false);
  if (v === "inicio") { go("#inicio"); return; }
  if (v === cur) { scrollTo({ top: 0, behavior: "smooth" }); return; }
  wheel?.clear(); highlightRows(null);
  if (v === "carta" || v === "tablas") mview = v;
  paintBar();
  scrollTo(0, 0);
  await setMode(v === "carta" || v === "tablas" ? "natal" : v);
  paintBar();
});

// Con el dedo no hay «sacar el mouse»: lo que se toca queda resaltado en la rueda y no hay cómo soltarlo. Tocar afuera, o de nuevo
// lo mismo, vuelve a mostrar todos los aspectos (con el mouse y el teclado todo sigue como antes).
{
  const PANELS = ["#panel-pos", "#panel-elem", "#panel-viajes", "#panel-tpos", "#panel-over"];
  const noAngles = new Set(["#panel-pos", "#panel-elem"]);
  const ASPECTS = ["#aspTable", "#stairTable", "#gridTable"].map((s) => `${s} [data-a][data-b]`).join(",");
  // qué resalta tocar esto: { key, on } o null si no resalta nada
  const target = (el) => {
    if (!el.closest) return null;
    const asp = el.closest(ASPECTS);
    if (asp) return { key: `${asp.dataset.a}|${asp.dataset.b}`, on: () => wheel.pair(asp.dataset.a, asp.dataset.b) };
    const pl = el.closest("[data-id]");
    if (!pl) return null;
    const id = pl.dataset.id;
    // (los viajeros y los que pasan a otra casa llevan su explicación: con el dedo va dentro de la ficha)
    if (pl.closest("#wheel")) return pl.classList.contains("pl") ? { key: id, inWheel: true, tip: pl.dataset.tip || "", trip: pl.classList.contains("trip"), on: () => { wheel.focus(id); highlightRows(id); } } : null;
    for (const p of PANELS) if (pl.closest(p)) return noAngles.has(p) && (id === "asc" || id === "mc") ? null : { key: id, on: () => wheel.focus(id) };
    return null;
  };
  const release = () => { wheel?.clear(); highlightRows(null); hideFicha(); };
  $("#pfi").addEventListener("click", (e) => { if (e.target.closest(".pfi-x")) release(); });
  let tap = null;       // el apoyo en curso: con qué dedo y qué estaba resaltado
  document.addEventListener("pointerdown", (e) => { tap = { type: e.pointerType, held: wheel?.current() ?? null }; }, true);
  // se resuelve en el click (no al apoyar) para que arrastrar para desplazarse no suelte el resaltado
  document.addEventListener("click", (e) => {
    const t = tap; tap = null;
    if (!wheel || !t || !t.type || t.type === "mouse" || e.target.closest?.("#pfi, #noteEd, [data-note], #notePop, #noteLit, #panel-notas, #noteView")) return;      // (dentro de la ficha se lee, no se suelta)
    const hit = target(e.target);
    // sin lecturas, la explicación de «Cerca de cúspide» o del viaje va en la ficha, junto con los aspectos: no se abre además el cartelito
    if (hit?.inWheel && hit.tip && !interpOn) e.stopPropagation();
    if (hit && t.held === hit.key) release();             // el mismo otra vez
    else if (hit) {                                       // otro, o el primero: queda resaltado hasta soltarlo (no hay un «mouseover» nuevo si el dedo ya estaba ahí)
      hit.on(); wheel.hold();
      if (hit.inWheel && !interpOn) showFicha(hit.key, hit.tip, hit.trip); else hideFicha();      // con lecturas se abre la ventana del planeta
    }
    else if (wheel.current()) release();                  // afuera
  }, true);
}

// Tocar un planeta (en la rueda, en una tabla o en la cruz de elementos) abre su lectura.
// lo que ven las ventanas de lectura: los datos de la vista sin los aspectos apagados en Configuración
const readCtx = () => ({
  mode, orbMax,
  chart: chart && { ...chart, aspects: vis(chart.aspects) },
  transit: transit && { ...transit, aspects: vis(transit.aspects) },
  syn: syn && { ...syn, aspects: vis(syn.aspects) },
});
const reading = initPlanetDialog(readCtx, () => { wheel?.clear(); highlightRows(null); });
function openReading(id) { if (chart && interpOn) reading.open(id); }
// Tocar un aspecto (en la lista, el cuadro o la cuadrícula) abre la ventana que lo explica; desde ahí se salta a cada planeta.
const aspectDlg = initAspectDialog(readCtx, (key) => openReading(key), () => { wheel?.clear(); });
const aspectCell = (e) => e.target.closest("[data-a][data-b]");
function openAspect(el) { if (chart && interpOn && el) aspectDlg.open(el.dataset.a, el.dataset.b); }
// Con lecturas, cada aspecto se puede tocar y alcanzar con el teclado; en «solo datos», no.
function armAspects() {
  for (const sel of ["#aspTable", "#stairTable", "#gridTable"]) {
    for (const el of document.querySelectorAll(`${sel} [data-a][data-b]`)) {
      el.classList.toggle("asp-open", interpOn);
      if (interpOn) { el.tabIndex = 0; el.setAttribute("aria-haspopup", "dialog"); }
      else { el.removeAttribute("tabindex"); el.removeAttribute("aria-haspopup"); }
    }
  }
}
for (const sel of ["#aspTable", "#stairTable", "#gridTable"]) {
  $(sel).addEventListener("click", (e) => openAspect(aspectCell(e)));
  $(sel).addEventListener("keydown", (e) => {
    if ((e.key !== "Enter" && e.key !== " ") || e.target !== aspectCell(e)) return;
    e.preventDefault();
    openAspect(e.target);
  });
  // con el teclado, el aspecto enfocado también resalta su línea en la rueda
  $(sel).addEventListener("focusin", (e) => { const el = aspectCell(e); if (el && wheel) wheel.pair(el.dataset.a, el.dataset.b); });
  $(sel).addEventListener("focusout", () => wheel?.leave());
}
for (const sel of ["#panel-pos", "#panel-tpos", "#panel-over", "#panel-elem"]) {
  $(sel).addEventListener("click", (e) => {
    const el = e.target.closest("tr[data-id], li.chip[data-id]");
    if (el) openReading(el.dataset.id);
  });
}

for (const sel of ["#aspTable", "#gridTable", "#stairTable"]) {
  $(sel).addEventListener("mouseover", (e) => {
    const el = e.target.closest("[data-a][data-b]");
    if (!el) return;
    if (wheel) wheel.pair(el.dataset.a, el.dataset.b);
    const info = $("#stairInfo");
    // con el dedo no hay «pasar por encima»: cambiar el texto de acá mueve la página justo cuando se toca y el toque cae en otro lado
    if (sel === "#stairTable" && info && !matchMedia("(hover: none)").matches) { info.textContent = el.dataset.info || ""; }
  });
  $(sel).addEventListener("mouseleave", () => {
    wheel?.leave();
    const info = $("#stairInfo");
    if (info) info.textContent = "";
  });
}

// el cuadro de aspectos: al pasar por una celda se resaltan su fila y su columna, y los dos planetas de la diagonal
function stairCross(cell) {
  const t = $("#stairTable");
  t.querySelectorAll(".sx, .s-on, .sd-on").forEach((x) => x.classList.remove("sx", "s-on", "sd-on"));
  if (!cell) return;
  const rows = [...t.querySelectorAll(".srow")];
  const r = rows.indexOf(cell.parentElement), c = [...cell.parentElement.children].indexOf(cell);
  if (r < 0 || c < 0) return;
  [...rows[r].children].forEach((x, i) => { if (i <= r) x.classList.add(i === r ? "sd-on" : "sx"); });
  rows.forEach((row, i) => { if (i >= c) row.children[c]?.classList.add(i === c ? "sd-on" : "sx"); });
  cell.classList.remove("sx");
  cell.classList.add("s-on");
}
$("#stairTable").addEventListener("mouseover", (e) => stairCross(e.target.closest(".sc.hit")));
$("#stairTable").addEventListener("mouseleave", () => stairCross(null));

// el botón de información de la matriz: cómo se leen los orbes
function orbTip(btn, on) {
  const tip = btn.nextElementSibling;
  if (on && !tip.innerHTML) tip.innerHTML = ORB_LEGEND;
  tip.hidden = !on;
  btn.setAttribute("aria-expanded", String(on));
}
const orbBtns = [...document.querySelectorAll(".orb-i")];
orbBtns.forEach((b) => b.addEventListener("click", () => orbTip(b, b.getAttribute("aria-expanded") !== "true")));
document.addEventListener("pointerdown", (e) => { for (const b of orbBtns) if (!b.parentNode.contains(e.target)) orbTip(b, false); });
document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; for (const b of orbBtns) if (b.getAttribute("aria-expanded") === "true") { e.preventDefault(); orbTip(b, false); b.focus(); } });

// ---------- pestañas, modos y filtro -------------------------------------
const tabs = [...document.querySelectorAll("[role=tab][data-modes]")];
const lastTab = { natal: "tab-stair", transit: "tab-sum", syn: "tab-asp" };    // en la carta natal se abre en la Matriz
// (la de Notas no va en la fila: se abre con el botón «Notas» de arriba, o desde el botón flotante en el celular)
const NOTIME_TABS = new Set(["tab-casas", "tab-viajes", "tab-over"]);
const visibleTabs = () => tabs.filter((t) => t.id !== "tab-notas" && t.dataset.modes.split(" ").includes(mode) &&
  !(NOTIME_TABS.has(t.id) && (chart?.notime || (t.id === "tab-over" && partnerItem()?.notime))));

function selectTab(tab) {
  if (tab.id === "tab-notas" && lastTab[mode] !== "tab-notas") tabBeforeNotes = lastTab[mode];
  lastTab[mode] = tab.id;
  $("#notesBtn").setAttribute("aria-pressed", String(tab.id === "tab-notas"));
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  }
  wheel?.clear();
  if (tab.id === "tab-cal") ensureCalendar();
  if (tab.id === "tab-sum") ensureSummary();
  if (tab.id === "tab-notas") renderNotes();
  showTab(tab);
}

// las pestañas van en una fila; si no entran se deslizan: la elegida queda a la vista y el borde que corta se esfuma
const tabRow = $(".tabs");
function tabEdges() {
  const max = tabRow.scrollWidth - tabRow.clientWidth;
  tabRow.classList.toggle("fade-l", max > 1 && tabRow.scrollLeft > 1);
  tabRow.classList.toggle("fade-r", max > 1 && tabRow.scrollLeft < max - 1);
}
function showTab(tab) {
  if (!tabRow.clientWidth) return;
  const r = tabRow.getBoundingClientRect(), b = tab.getBoundingClientRect(), pad = 28;
  if (b.left < r.left + pad) tabRow.scrollLeft -= r.left + pad - b.left;
  else if (b.right > r.right - pad) tabRow.scrollLeft += b.right - (r.right - pad);
  tabEdges();
}
tabRow.addEventListener("scroll", tabEdges, { passive: true });
// en el celular la fila queda pegada arriba al bajar (style.css); pegada, deja lugar al botón del menú
if (typeof IntersectionObserver !== "undefined") {
  new IntersectionObserver(([e]) => tabRow.classList.toggle("stuck", e.intersectionRatio < 1 && e.boundingClientRect.top < 1 && getComputedStyle(tabRow).position === "sticky"),
    { threshold: [1] }).observe(tabRow);
}
if (typeof ResizeObserver !== "undefined") new ResizeObserver(tabEdges).observe(tabRow);

function applyTabs() {
  const vis = visibleTabs();
  for (const t of tabs) t.hidden = !vis.includes(t);
  selectTab((mode === "natal" && lastTab.natal === "tab-notas" ? $("#tab-notas") : null) || vis.find((t) => t.id === lastTab[mode]) || vis[0]);
}

tabs.forEach((t) => {
  t.addEventListener("click", () => selectTab(t));
  t.addEventListener("keydown", (e) => {
    const next = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!next) return;
    const vis = visibleTabs();
    const n = vis[(vis.indexOf(t) + next + vis.length) % vis.length];
    n.focus();
    selectTab(n);
  });
});

function paintMode() {
  document.documentElement.dataset.mode = mode;       // la hoja de impresión lo usa: en natal salen todas las tablas
  document.querySelectorAll("#modes button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === (sky3d.isOpen() ? "sky" : mode)));
  $("#toolsTransit").hidden = mode !== "transit";
  $("#toolsSyn").hidden = mode !== "syn";
  if (!$("#stage").hidden) { for (const id of ["#spillBtn", "#tripBtn", "#notesBtn", "#shiftBtn"]) $(id).hidden = mode !== "natal"; }
  if (mode !== "natal" && $("#notesDlg").open) closeNotes(true);
  paintShift();
  paintBar();
}

// Cielo 3D (cielo3d.js): no es un modo más, va por encima de la carta natal, que sigue dibujada debajo. La hora es la misma de
// «Mover la hora»: si se mueve allá, al volver la carta queda en esa hora (y la guardada no cambia).
const skyUTC = (d) => compute.chart({ name: "", place: "", date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16), lat: 0, lon: 0, tz: "UTC", hsys: birth?.hsys || "P", node: birth?.node, orbs });
function nearPlace(lat, lon) {
  let best = "", bd = 45;                          // km
  for (const p of PLACES) { const d = Math.hypot((p.lat - lat) * 111, (p.lon - lon) * 111 * Math.cos(lat * Math.PI / 180)); if (d < bd) { bd = d; best = p.name; } }
  return best;
}
const sky3d = createSky3d($("#sky3d"), {
  get: () => ({ chart: { ...chart, bodies: chart.bodies }, at: shiftAt || birthAt(), birth: birthAt(), place: birth?.place || "", wheel: $("#wheel") }),
  fetchAt: (at) => fetchNatal({ ...birth, ...at }),
  // «Ahora»: el cielo de un instante, pedido en Greenwich (el lugar de quien mira se aplica en el navegador y no se manda)
  fetchUTC: skyUTC,
  nearest: nearPlace,
  commit: async (at) => {
    const b = birthAt();
    shiftAt = at.date === b.date && at.time === b.time ? null : at;
    if (shiftAt) shiftOn = true;
    paintShift();
    await run(load);
  },
  onToggle: (open) => {
    root.toggleAttribute("data-s3d", open);
    $("#stage").inert = open;
    if (open) { setFab(false); setTripPop(false); hideFicha(); wheel?.clear(); highlightRows(null); if ($("#notesDlg").open) closeNotes(true); }
    else if (page === "chart") ($("#sky3dTab").offsetParent ? $("#sky3dTab") : $("#fab")).focus({ preventScroll: true });
    paintMode();
  },
});
async function openSky3d() {
  if (!chart || !birth || sky3d.isOpen()) return;
  if (mode !== "natal") await setMode("natal");
  if (mview !== "carta") { mview = "carta"; paintBar(); }
  if (chart.notime || $("#stage").hidden) return;
  scrollTo(0, 0);
  sky3d.show();
}
$("#sky3dBtn").addEventListener("click", openSky3d);

async function setMode(next) {
  if (next === "sky") { await openSky3d(); return; }
  if (sky3d.isOpen()) { if (next === "natal") { await sky3d.toChart(); return; } sky3d.hide(); }
  if (next === mode) return;
  if (document.documentElement.hasAttribute("data-tsheet")) setTsheet(false);
  mode = next;
  rememberView();
  paintMode();
  if (mode === "transit" && !tDate.value) setNow();
  if (birth) { await run(load); } else { applyTabs(); }
}
document.querySelectorAll("#modes button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

document.querySelectorAll(".seg.orb button").forEach((b) => b.addEventListener("click", () => {
  orbMax = Number(b.dataset.orb);
  document.querySelectorAll(".seg.orb button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.orb === b.dataset.orb));
  if (!chart) return;
  renderAspects();
  renderStair();
  renderGrid();
  if (mode !== "natal") drawWheel();      // en la rueda doble las líneas siguen el orbe elegido
}));

// ---------- la barra de arriba: las secciones (un menú), el tema y la configuración --------------------------
// Las secciones van en un menú que se abre con el botón de la izquierda (dice en cuál estás). En la carta, en pantallas
// anchas, el nombre, los modos y los botones de la carta pasan a esta misma fila (style.css, data-tbmerge): así la rueda
// tiene todo el alto. En el celular la barra es solo el botón del menú y el de la configuración.
const root = document.documentElement;
const appBtn = $("#appMenuBtn"), appMenu = $("#appMenu");
const PAGE_NAME = { home: "Inicio", lunar: "Luna", solluna: "Sol y Luna", sky: "Cielo 3D", chart: "Carta", charts: "Mis cartas", gallery: "Galería", combine: "Combinar" };
function setAppMenu(open, focus = false) {
  appMenu.hidden = !open;
  appBtn.setAttribute("aria-expanded", String(open));
  if (open && focus) (appMenu.querySelector('[aria-current="page"]') || appMenu.querySelector("a"))?.focus();
}
appBtn.addEventListener("click", () => setAppMenu(appMenu.hidden, true));
appBtn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAppMenu(true, true); } });
appMenu.addEventListener("keydown", (e) => {
  const links = [...appMenu.querySelectorAll("a")], i = links.indexOf(document.activeElement);
  if (e.key === "ArrowDown") { e.preventDefault(); (links[i + 1] || links[0]).focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); (links[i - 1] || links[links.length - 1]).focus(); }
  else if (e.key === "Escape") { e.preventDefault(); setAppMenu(false); appBtn.focus(); }
});
document.addEventListener("pointerdown", (e) => { if (!appMenu.hidden && !e.target.closest(".tb-nav")) setAppMenu(false); }, true);
/** El nombre de la carta abierta, al lado de «Carta» en el menú. */
function paintNavChart() {
  const it = saved.activeId ? saved.find(saved.activeId) : null;
  $("#navChartName").textContent = it ? it.name : "";
}

// -- configuración: un panel que entra por la derecha (en el celular, a pantalla completa), con los grupos plegados
const cfgPanel = $("#cfgPanel"), cfgBtn = $("#cfgBtn");
let cfgBack = null;
function openCfg(group = null) {
  closeCpick(false);
  setAppMenu(false);
  cfgBack = document.activeElement;
  cfgPanel.hidden = false;
  $("#cfgScrim").hidden = false;
  cfgBtn.setAttribute("aria-expanded", "true");
  root.toggleAttribute("data-cfg", true);
  if (group) { const g = $("#" + group); g.open = true; requestAnimationFrame(() => g.scrollIntoView({ block: "start" })); }
  paintCfgSums();
  cfgPanel.focus({ preventScroll: true });
}
function closeCfg(focusBack = true) {
  if (cfgPanel.hidden) return;
  cfgPanel.hidden = true;
  $("#cfgScrim").hidden = true;
  cfgBtn.setAttribute("aria-expanded", "false");
  root.toggleAttribute("data-cfg", false);
  if (focusBack && cfgBack?.isConnected) cfgBack.focus({ preventScroll: true });
  cfgBack = null;
}
cfgBtn.addEventListener("click", () => (cfgPanel.hidden ? openCfg() : closeCfg()));
$("#cfgClose").addEventListener("click", () => closeCfg());
$("#cfgScrim").addEventListener("click", () => closeCfg());
cfgPanel.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !e.target.closest(".fpick-list")) { e.preventDefault(); closeCfg(); return; }
  if (e.key !== "Tab") return;                       // el foco no sale del panel (como en una ventana)
  const f = [...cfgPanel.querySelectorAll("button, summary, input, select, a[href]")].filter((x) => x.offsetParent !== null && !x.disabled);
  if (!f.length) return;
  if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === cfgPanel)) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
});

// ---------- tema: claro, oscuro o el del sistema (automático) ----------------------------------------------------------
const themeBtn = $("#theme");
const themePref = () => { try { return localStorage.getItem("carta:theme") || "auto"; } catch { return "auto"; } };
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
function setTheme(t) {
  if (t === "auto") { delete root.dataset.theme; try { localStorage.removeItem("carta:theme"); } catch {} }
  else { root.dataset.theme = t; try { localStorage.setItem("carta:theme", t); } catch {} }
  paintTheme();
}
function paintTheme() {
  const label = isDark() ? "Modo claro" : "Modo oscuro";
  themeBtn.setAttribute("aria-label", label); themeBtn.title = label;
  themeBtn.classList.toggle("dark", isDark());
  const pref = themePref();
  document.querySelectorAll("#cfgTheme button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === pref)));
  paintCfgSums();
}
themeBtn.addEventListener("click", () => setTheme(isDark() ? "light" : "dark"));
document.querySelectorAll("#cfgTheme button").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.themeSet)));
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", paintTheme);

// ---------- imprimir ------------------------------------------------------
// «Imprimir» abre la vista previa de las hojas; todo está en print.js y en el @media print de style.css.
setupPrint({ root, getMode: () => mode });

// ---------- configuración: estilo, letra, mandala --------------------------
// Solo cambiar el estilo de los gráficos obliga a volver a dibujar; lo demás lo resuelve la CSS.
const cfg0 = initSettings((cfg, what) => {
  curCfg = cfg;
  paintCfgSums();
  if (what === "groups") paintFormGroups();
  if (what === "sky" && page === "home" && moon.now) paintSky();
  if (what === "look") {
    paintTheme(); setMoonArt(cfg.look === "parch");
    if (chart) render();
    if (page === "lunar" && lunarData) paintMonth(lunarData);
    if (page === "home" && moon.now) paintSky();
  }
  if (page === "charts") queueMicrotask(renderMyCharts);      // otros orbes o aspectos duros: la búsqueda cambia
  setCuspRing(cfg.cuspRing);
  const interpChanged = cfg.interp !== interpOn;
  interpOn = cfg.interp;
  if (interpChanged) {                  // «solo datos»: se cierra la ventana de lectura y se redibuja lo que la ofrecía
    reading.close();
    aspectDlg.close();
    armAspects();
    if (chart) { drawWheel(); renderSummary(); }
  }
  aspOff = new Set(cfg.aspOff);
  orbs = cfg.orbs;
  spillOn = cfg.spill;
  tripCfg = cfg.trips;
  if (cfg.tripsOn && !tripsOn) tripReset();
  tripsOn = cfg.tripsOn;
  if (what === "orbs") { if (birth) run(load); }       // los aspectos y los planetas cerca de cúspide los calcula el servidor
  if (what === "spill" && chart) render();
  if ((what === "trips" || what === "tripsOn") && chart) render();
  if (what === "asp" && chart) {         // un tipo de aspecto prendido o apagado: se rehace todo lo que muestra aspectos
    renderAspects();
    renderStair();
    renderGrid();
    drawWheel();
    if (cal.data) renderCalendar();
  }
  if ((what === "cusp" || (what === "fs" && cfg.cuspRing)) && chart) drawWheel();     // el tamaño de la letra cambia el lugar de los rótulos del anillo
  if (what === "gfx") {
    setClassic(cfg.gfx === "classic");
    refreshCombine();
    if (page === "home" && moon.now) paintSky();
    if (chart) render();
  }
});
setClassic(cfg0.gfx === "classic");
setCuspRing(cfg0.cuspRing);
curCfg = cfg0;
setMoonArt(cfg0.look === "parch");
// las letras, con vista previa (cada una escrita con la suya)
fontPicker($("#cfgFont"), (v) => FONT_FAMILY[v], (v) => FONT_NOTE[v] || "");
fontPicker($("#cfgNoteFont"), (v) => NOTE_FONT_FAMILY[v]);
// el resumen de cada grupo de Configuración (lo que se ve con el grupo plegado)
const pctTxt = (v) => `${Math.round(v * 100)} %`;
function paintCfgSums() {
  const c = curCfg;
  if (!c || !$("#cfgLookSum")) return;
  const pref = themePref();
  const own = c.colors && ["light", "dark"].some((m) => Object.values(c.colors[m]).some(Boolean));
  $("#cfgLookSum").textContent = `Tema ${pref === "light" ? "claro" : pref === "dark" ? "oscuro" : "automático"}${own ? " · colores propios" : ""} · ${FONTS[c.font]} · letra ${pctTxt(c.fs)}`;
  $("#cfgWheelGSum").textContent = `Tamaño ${pctTxt(c.wheel)} · ${c.cuspRing ? "con" : "sin"} anillo de cúspides${noteMarksOn ? " · marcas de notas" : ""}`;
  const hs = form.elements.hsys, nAsp = Object.keys(ASPECT).length - c.aspOff.length;
  $("#cfgAspGSum").textContent = `${hs.selectedOptions[0]?.textContent || ""} · ${nAsp === Object.keys(ASPECT).length ? "todos los aspectos" : `${nAsp} de ${Object.keys(ASPECT).length} aspectos`} a la vista`;
  $("#cfgAdvGSum").textContent = `Planetas cerca de cúspide · Viajes de planetas${$("#cfgResetAdv").disabled ? "" : " · con cambios"}`;
  $("#cfgDataGSum").textContent = syncState().on ? "Sincronizado entre dispositivos · exportar · importar"
    : isPublic() ? "Exportar · importar · tus cartas quedan en este navegador" : "Exportar · importar · dónde se guardan tus cartas";
}
form.elements.hsys.addEventListener("change", () => { paintCfgSums(); if (page === "charts") renderMyCharts(); });
paintTheme();

// ---------- copia de seguridad: exportar e importar las cartas guardadas --------------------------------
// Sirve igual en la versión de escritorio (las cartas están en un archivo de tu compu) y en la alojada (están en el
// navegador). El archivo es el mismo en las dos, así que se puede pasar cartas de una a la otra.
// ---------- sincronizar entre dispositivos (ver sync.js) ------------------------------------------------------
let remapActive = null;            // la carta abierta se unió con su copia de otro dispositivo: este es su id nuevo
const syncHost = {
  // `site`: la dirección de la versión web, para que la compu pueda armar el link de conectar
  getCfg: () => ({ settings: syncedCfg(), hsys: form.elements.hsys.value, node: form.elements.node.value, ...(siteBase() ? { site: siteBase() } : {}) }),
  setCfg(d) {
    if (!d || typeof d !== "object") return;
    if (typeof d.site === "string" && /^https?:\/\/[^\s#]+$/.test(d.site)) { try { localStorage.setItem(SITE_KEY, d.site); } catch {} }
    setSyncedCfg(d.settings);
    for (const n of ["hsys", "node"]) {
      const el = form.elements[n], v = d[n];
      if (typeof v === "string" && v !== el.value && [...(el.options || [])].some((o) => o.value === v)) {
        el.value = v;
        el.dispatchEvent(new Event("change"));
      }
    }
  },
  getPins: () => [...pinIds],
  setPins(a) {
    if (!Array.isArray(a)) return;
    pinIds = a.filter((x) => typeof x === "string");
    try { localStorage.setItem(PIN_KEY, JSON.stringify(pinIds)); } catch {}
  },
  remap(pairs) {
    for (const [from, to] of pairs) {
      pinIds = [...new Set(pinIds.map((x) => (x === from ? to : x)))];
      recentIds = [...new Set(recentIds.map((x) => (x === from ? to : x)))];
      if (find.pos.has(from) && !find.pos.has(to)) find.pos.set(to, find.pos.get(from));
      find.pos.delete(from);
      if (saved.activeId === from) remapActive = to;
    }
    try { localStorage.setItem(PIN_KEY, JSON.stringify(pinIds)); localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds)); } catch {}
    findSave();
  },
  onRemote: (what) => syncArrived(what),
  onState: (st) => paintSync(st),
};
const birthKey = (v) => JSON.stringify([v.name, v.date, String(v.time).slice(0, 5), v.place, +v.lat, +v.lon, v.tz, !!v.manual, v.manual ? +v.offset : null, !!v.notime]);
/** Llegaron cambios de otro dispositivo: se redibuja lo que se ve (la carta abierta se recalcula si cambiaron sus datos). */
async function syncArrived(what) {
  if (what.charts) {
    const act = remapActive || saved.activeId;
    remapActive = null;
    await saved.refresh();
    const item = act ? saved.find(act) : null;
    saved.setActive(item ? item.id : null);
    if (item && !formOpen() && (birthKey(item) !== birthKey(readForm()) || JSON.stringify(item.groups || []) !== JSON.stringify(readForm().groups))) {
      const dataChanged = birthKey(item) !== birthKey(readForm());
      fillForm(item);
      if (dataChanged && !shiftAt) {
        if (page === "chart" && chart) await calculate(); else chartStarted = false;
      }
    }
    remember();
    syncSaveButtons();
    syncPartners();
    if (page === "chart" && mode === "natal" && !$("#noteEd").open) { renderNotes(); paintNoteMarks(); }
  }
  if (what.charts || what.pins) {
    paintPin();
    if (page === "home") paintHomeCards();
    if (page === "charts") renderMyCharts();
  }
  paintCfgSums();
}
const whenTxt = (iso) => {
  const d = new Date(iso), today = new Date().toDateString() === d.toDateString();
  const hm = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  return today ? `hoy ${hm}` : `${d.toLocaleDateString("es-AR", { day: "numeric", month: "short" })} ${hm}`;
};
let privacy0 = null;
function paintSync(st = syncState()) {
  $("#syncBox").hidden = !st.available;
  // con la sincronización prendida, lo de «no se envía nada» deja de ser cierto: se dice qué viaja y cómo
  privacy0 ??= $("#privacyNote").textContent;
  $("#privacyNote").textContent = privacy0 + (st.on ? " Con la sincronización entre dispositivos, tus cartas viajan cifradas a la base de sincronización: solo tus dispositivos pueden leerlas." : "");
  if (page === "home" && !saved.items.length && !document.querySelector("#hwJoin:not([hidden])")) paintHomeCards();
  if (!st.available) return;
  $("#syncOff").hidden = st.on;
  $("#syncOn").hidden = !st.on;
  if (st.on) {
    const el = $("#syncSt");
    el.classList.toggle("err", !!st.err && !st.busy);
    el.innerHTML = st.busy ? "Sincronizando…"
      : st.err ? `No se pudo sincronizar: ${esc(st.err)}`
      : st.last ? `Sincronizado · <b>${esc(whenTxt(st.last))}</b>` : "Todavía no se sincronizó.";
    $("#syncCodeTxt").textContent = st.code;
  } else {
    $("#syncCodeBox").hidden = true;
    $("#syncShow").setAttribute("aria-expanded", "false");
  }
  paintCfgSums();
}
// -- el link para conectar otro dispositivo: …/#sync=CÓDIGO (lo que va después de # no viaja al servidor)
const SITE_KEY = "carta:site";
/** La dirección de la versión web: esta misma si es la web; en la compu, la que trajo la sincronización o defaults-local.js. */
function siteBase() {
  if (isPublic()) return location.origin + location.pathname.replace(/\/index\.html$/, "").replace(/\/$/, "");
  let s = "";
  try { s = localStorage.getItem(SITE_KEY) || ""; } catch {}
  return (s || PUBLIC_URL || "").replace(/\/$/, "");
}
const syncLink = (code) => (siteBase() && code ? `${siteBase()}/#sync=${code}` : "");
let qrLib = null;
async function paintQr() {
  const link = syncLink(syncState().code);
  $("#syncQr").hidden = !link;
  if (!link) return;
  try {
    qrLib ||= (await import("./vendor/qrcode.js")).default;
    const qr = qrLib(0, "M");
    qr.addData(link);
    qr.make();
    $("#syncQrImg").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch { $("#syncQr").hidden = true; }
}

/** Un campo para escribir o pegar el código (o el link): cuántos van de 20, qué está mal y «Conectar».
 *  Se usa en Configuración y en el inicio sin cartas. */
function joinUI({ input, count, note, go, paste }, onDone) {
  const say = (text, isError = false) => { note.textContent = text; note.classList.toggle("err", isError); };
  const check = () => {
    const n = normCode(input.value).length, p = codeProblem(input.value);
    count.textContent = n ? `${n} de 20` : "";
    count.classList.toggle("ok", !p);
    say(p && n >= 20 ? p : "", true);         // recién con 20 o más, para no retar a mitad de camino
  };
  const run = async () => {
    say("Buscando…");
    go.disabled = true;
    try {
      await syncJoin(input.value);
      input.value = "";
      count.textContent = "";
      const st = syncState();
      if (st.err) say(`No se pudo sincronizar: ${st.err}`, true);
      else { say("Conectado: tus cartas ya están sincronizadas."); onDone?.(); }
    } catch (err) { say(err.message, true); }
    finally { go.disabled = false; }
  };
  input.addEventListener("input", check);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } });
  go.addEventListener("click", run);
  if (paste) {
    paste.hidden = !navigator.clipboard?.readText;
    paste.addEventListener("click", async () => {
      try { input.value = (await navigator.clipboard.readText()).trim(); check(); if (codeOk(input.value)) run(); }
      catch { say("No se pudo pegar: mantené apretado el campo y elegí «Pegar».", true); }
    });
  }
  return { say };
}

function setupSync() {
  const say = (text, isError = false) => { const el = $("#syncNote"); el.textContent = text; el.classList.toggle("err", isError); };
  const showCode = (on) => {
    $("#syncCodeBox").hidden = !on;
    $("#syncShow").setAttribute("aria-expanded", String(on));
    if (on) paintQr();
  };
  $("#syncCreate").addEventListener("click", async () => {
    say("");
    $("#syncCreate").disabled = true;
    try {
      await syncConnect(newCode());
      const st = syncState();
      if (st.err) {                     // no se pudo subir nada: el código no sirve todavía (otro dispositivo no lo encontraría)
        syncOff();
        say(`No se pudo crear el código: ${st.err}`, true);
        return;
      }
      showCode(true);
      say(syncLink(st.code) ? "Listo. Para sumar otro dispositivo: «Compartir link para conectar» o escaneá el QR."
        : "Listo. Este es tu código: escribilo en tus otros dispositivos.");
    } catch (err) { say(err.message, true); }
    finally { $("#syncCreate").disabled = false; }
  });
  $("#syncHave").addEventListener("click", () => {
    const open = $("#syncJoin").hidden;
    $("#syncJoin").hidden = !open;
    $("#syncHave").setAttribute("aria-expanded", String(open));
    if (open) $("#syncCode").focus();
  });
  joinUI({ input: $("#syncCode"), count: $("#syncCount"), note: $("#syncNote"), go: $("#syncGo") }, () => { $("#syncJoin").hidden = true; });
  $("#syncNowBtn").addEventListener("click", () => { say(""); syncNow(); });
  $("#syncShow").addEventListener("click", () => showCode($("#syncCodeBox").hidden));
  $("#syncCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(syncState().code); say("Código copiado."); }
    catch { say("No se pudo copiar: seleccionalo y copialo a mano."); }
  });
  $("#syncShare").addEventListener("click", async () => {
    const url = syncLink(syncState().code);
    if (!url) return;
    if (navigator.share) {
      try { await navigator.share({ title: "Carta natal", text: "Abrí este link en tu otro dispositivo para conectarlo con tus cartas:", url }); return; }
      catch (err) { if (err?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); say("Link copiado: mandátelo (por WhatsApp, mail…) y abrilo en el otro dispositivo."); }
    catch { showCode(true); say("No se pudo copiar: escaneá el QR o usá el código."); }
  });
  let armT = 0;
  $("#syncOffBtn").addEventListener("click", () => {
    const b = $("#syncOffBtn");
    if (b.dataset.arm !== "1") {
      b.dataset.arm = "1";
      b.textContent = "¿Seguro? Tocá de nuevo para dejar de sincronizar";
      clearTimeout(armT);
      armT = setTimeout(() => { b.dataset.arm = ""; b.textContent = "Dejar de sincronizar este dispositivo"; }, 5000);
      return;
    }
    clearTimeout(armT);
    b.dataset.arm = "";
    b.textContent = "Dejar de sincronizar este dispositivo";
    syncOff();
    say("Este dispositivo ya no se sincroniza. Tus cartas quedan acá; los otros dispositivos siguen igual.");
  });
  // el link para conectar: la ventana que pregunta
  const dlg = $("#syncDlg");
  $("#syncDlgX").addEventListener("click", () => dlg.close());
  $("#syncDlgNo").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  $("#syncDlgGo").addEventListener("click", async () => {
    const code = dlg.dataset.code, note = $("#syncDlgNote"), btn = $("#syncDlgGo");
    note.classList.remove("err");
    note.textContent = "Conectando…";
    btn.disabled = true;
    try {
      if (syncState().on) syncOff();          // pasaba con otro código
      await syncJoin(code);
      const st = syncState();
      if (st.err) throw new Error(st.err);
      note.textContent = "Listo: tus cartas ya están en este dispositivo.";
      btn.hidden = true;
      $("#syncDlgNo").textContent = "Cerrar";
      setTimeout(() => { if (dlg.open) dlg.close(); }, 1800);
    } catch (err) {
      note.classList.add("err");
      note.textContent = err.message;
    } finally { btn.disabled = false; }
  });
}
/** Se abrió un link …/#sync=CÓDIGO: se saca de la dirección (que no quede en el historial) y se devuelve el código. */
function takeSyncLink() {
  const m = /^#\/?sync=([^&]+)/i.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, "", location.pathname + location.search + "#inicio");
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}
/** Pregunta antes de conectar (según cómo está este dispositivo). */
function offerSyncLink(code) {
  const st = syncState(), dlg = $("#syncDlg");
  const set = (title, txt, goTxt, noTxt) => {
    $("#syncDlgTitle").textContent = title;
    $("#syncDlgTxt").textContent = txt;
    $("#syncDlgGo").hidden = !goTxt;
    $("#syncDlgGo").textContent = goTxt || "";
    $("#syncDlgNo").textContent = noTxt;
    $("#syncDlgNote").textContent = "";
    $("#syncDlgNote").classList.remove("err");
  };
  dlg.dataset.code = code;
  if (!st.available) set("Sincronizar", "Este link es para conectar dispositivos, pero esta versión de la app no tiene la sincronización configurada.", "", "Cerrar");
  else if (codeProblem(code)) set("Link incompleto", `El link para conectar no está entero: ${codeProblem(code)} Copialo de nuevo desde tu otro dispositivo.`, "", "Cerrar");
  else if (st.on && normCode(st.code) === normCode(code)) set("Ya está conectado", "Este dispositivo ya está sincronizado con ese código.", "", "Listo");
  else if (st.on) set("Cambiar de código", "Este dispositivo ya se sincroniza con otro código. ¿Pasarlo a este? Las cartas que hay acá quedan y se suman.", "Cambiar", "Cancelar");
  else set("Conectar este dispositivo", "Vas a tener acá las mismas cartas, notas, grupos y configuración que en tus otros dispositivos, y se mantienen iguales." +
    (saved.items.length ? " Las cartas que ya hay acá se suman (las que son la misma persona se unen)." : ""), "Conectar", "Ahora no");
  if (!dlg.open) dlg.showModal();
  ($("#syncDlgGo").hidden ? $("#syncDlgNo") : $("#syncDlgGo")).focus();
}

function setupBackup() {
  $("#backup").hidden = false;

  let timer = 0;
  const say = (text, isError = false) => {
    const el = $("#backupNote");
    el.textContent = text;
    el.classList.toggle("err", isError);
    clearTimeout(timer);
    if (text) timer = setTimeout(() => { el.textContent = ""; el.classList.remove("err"); }, 6000);
  };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  $("#exportCharts").addEventListener("click", async () => {
    try {
      const data = await charts.exportData();
      if (!data.charts.length) { say("Todavía no hay cartas guardadas para exportar.", true); return; }
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `cartas-natales-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say(`Se exportó ${plural(data.charts.length, "carta", "cartas")}.`);
    } catch (err) {
      say(err.message, true);
    }
  });

  $("#importCharts").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 1_000_000) { say("Ese archivo es demasiado grande.", true); return; }
    try {
      const r = await charts.importData(JSON.parse(await file.text()));
      await saved.refresh();
      syncSaveButtons();
      if (page === "chart" && chart && mode === "natal") { renderNotes(); paintNoteMarks(); renderPositions(chart); renderHouses(chart); renderAspects(); }
      // (una carta con la misma fecha, hora y ciudad ya está, aunque tenga otro nombre: no se duplica, se le suman sus notas)
      const parts = r.added || (!r.updated && !r.skipped) ? [`Se ${r.added === 1 ? "importó" : "importaron"} ${plural(r.added, "carta nueva", "cartas nuevas")}`] : [];
      if (r.updated) parts.push(`${plural(r.updated, "ya estaba", "ya estaban")}: se ${r.notes === 1 ? "sumó" : "sumaron"} ${plural(r.notes, "nota", "notas")}`);
      if (r.skipped) parts.push(`${plural(r.skipped, "ya estaba", "ya estaban")} sin nada nuevo`);
      if (r.failed) parts.push(`${plural(r.failed, "no se pudo leer", "no se pudieron leer")}`);
      say(parts.join(" · ") + ".", !r.added && !r.skipped && !r.updated);
    } catch (err) {
      say(err instanceof SyntaxError ? "Ese archivo no es un JSON válido." : err.message, true);
    }
  });
}

// ---------- versión alojada en internet ------------------------------------
// Las cartas guardadas viven en el navegador de cada persona; el aviso de privacidad lo dice.
function setupPublic() {
  $("#privacyNote").textContent = "Zodíaco tropical, calculado con Swiss Ephemeris (Moshier). Los datos de nacimiento se envían al servidor solo para calcular la carta y no se guardan ahí.";
  privacy0 = null;
}

const formReady = (v) => !!(v.date && v.time && String(v.lat) !== "" && String(v.lon) !== "" &&
  (v.manual ? String(v.offset ?? "") !== "" : v.tz));

// ---------- páginas: inicio (la Luna), calendario lunar y carta ----------------------------------------------
// Se navega con el # de la dirección (#inicio, #luna, #luna/2026-10, #cielo, #carta): el botón «atrás» del celular vuelve del
// calendario al inicio y al recargar queda la misma página. Sin # se abre el inicio.
const moon = { now: null, nowAt: 0, nowSeq: 0, err: null, months: new Map(), cal: null, calSeq: 0, timer: 0, south: true,
  poem: null, poemSign: -1 };                  // el poema de la Luna: se elige al entrar al inicio y se lee al tocarla
try { moon.south = localStorage.getItem("carta:hemi") !== "n"; } catch {}
let page = "";                       // "home" | "lunar" | "sky" | "combine" | "chart"
let chartStarted = false;            // ya se pidió la carta (al entrar a «Carta» o al elegir una)
const moonTz = () => browserTz() || "UTC";
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Prepara la primera carta de la visita (en tránsitos, la fecha de «ahora»). */
function primeChart() {
  if (chartStarted) return;
  chartStarted = true;
  if (mode === "transit") setNow();
}
/** Va a la página de la carta antes de calcular, para que se dibuje con el contenedor a la vista. */
function showChart() {
  primeChart();
  go("#carta");
}
function startChart() {
  primeChart();
  if (!formReady(readForm())) {                       // formulario vacío: nada que calcular todavía
    if (saved.items.length) { openSaved(saved.items[0]); return; }      // hay cartas guardadas: abre la primera
    $("#intro").hidden = false;
    $(".intro-note").hidden = !isPublic();
    return;
  }
  calculate();
}

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, "");
  if (h === "carta") return { page: "chart" };
  if (h === "cielo") return { page: "sky" };
  if (h === "sol-luna") return { page: "solluna" };
  if (h === "combinar") return { page: "combine" };
  if (h === "cartas") return { page: "charts" };
  if (h === "galeria") return { page: "gallery" };
  const m = /^luna(?:\/(.*))?$/.exec(h);
  if (m) {                                            // #luna/AAAA-M; con cualquier otra cosa, el mes actual
    const ym = /^(\d{4})-(\d{1,2})$/.exec(m[1] || "");
    return { page: "lunar", y: ym ? +ym[1] : null, m: ym ? +ym[2] : null };
  }
  return { page: "home" };
}

function setPage(r) {
  const prev = page;
  page = r.page;
  $("#home").hidden = page !== "home";
  $("#lunar").hidden = page !== "lunar";
  $("#solLuna").hidden = page !== "solluna";
  $("#combine").hidden = page !== "combine";
  $("#charts").hidden = page !== "charts";
  $("#gallery").hidden = page !== "gallery";
  $("#chartPage").hidden = page !== "chart";
  $("#skyPage").hidden = page !== "sky";
  paintBar();
  if (page !== "chart") { sky3d.hide(); hideFicha(); if ($("#notesDlg").open) closeNotes(true); }
  for (const [id, p] of [["navHome", "home"], ["navMoon", "lunar"], ["navSolLuna", "solluna"], ["navSky", "sky"], ["navChart", "chart"], ["navCharts", "charts"], ["navGallery", "gallery"], ["navCombine", "combine"]]) {
    if (page === p) $("#" + id).setAttribute("aria-current", "page"); else $("#" + id).removeAttribute("aria-current");
  }
  $("#appMenuLabel").textContent = PAGE_NAME[page];
  appBtn.setAttribute("aria-label", `Secciones: ${PAGE_NAME[page]}`);
  root.dataset.page = page;
  if (page !== "chart") root.removeAttribute("data-tbmerge");
  setAppMenu(false);
  closeCpick(false);
  paintFind();
  if (prev !== page) {
    if (prev === "home") stopHome();
    if (prev === "sky") bigSky.stopNow();
    if (prev === "solluna") solLuna.stop();
    if (prev) scrollTo(0, 0);
  }
  if (page === "home") startHome();
  else if (page === "sky") bigSky.startNow();
  else if (page === "solluna") solLuna.show();
  else if (page === "lunar") showLunar(r.y, r.m);
  else if (page === "combine") showCombine();
  else if (page === "charts") renderMyCharts();
  else if (page === "gallery") renderGallery();
  else if (!chartStarted) startChart();
}

const solLuna = createSolLuna($("#solLuna"), { load: compute.sunMoon, place: homePlace, tz: moonTz, hsys: () => birth?.hsys || "P", south: () => moon.south });

let syncReady = null;
function route() {
  const link = takeSyncLink();                    // …/#sync=CÓDIGO: pregunta si conectar (y sigue al inicio)
  if (link) (syncReady || Promise.resolve()).then(() => offerSyncLink(link));
  const r = parseRoute();
  if (page === r.page && !(r.page === "lunar" && r.y && (moon.cal?.y !== r.y || moon.cal?.m !== r.m))) return;
  setPage(r);
}
function go(hash) {
  if (location.hash !== hash) location.hash = hash;
  route();
}
addEventListener("hashchange", route);
appMenu.querySelectorAll("a").forEach((a) => a.addEventListener("click", (e) => {
  setAppMenu(false);
  if (a.id === "navMoon" && page === "lunar") { e.preventDefault(); lunarTo(0, 0, true); }     // ya estás en el calendario: vuelve a este mes
}));

// -- inicio: el cielo de ahora, con la Luna abajo a la izquierda
const skyState = { sel: null, w: 0, layout: [] };      // sel: el planeta que se tocó

// «Cielo de hoy» se ve de dos formas: el horizonte (el cielo real desde donde estás) o el mapa de los signos. Se recuerda acá.
const HSKY = "carta:homesky";
let hsky = "horizon";
try { if (localStorage.getItem(HSKY) === "map") hsky = "map"; } catch { /* sin almacenamiento: el horizonte */ }
// los colores de los signos salen de la rueda; como acá puede no haber ninguna carta abierta, se usa una de muestra, sin dibujar
const homeWheel = Object.assign(document.createElement("div"), { hidden: true, innerHTML: `<svg class="wheel">${["fire", "earth", "air", "water"].map((e) => `<path class="sg sg-${e}"/>`).join("")}</svg>` });
$("#homeSky3d").after(homeWheel);
/** El lugar mientras no haya ubicación: el de la última carta o, si no hay, una ciudad con la hora de este dispositivo. */
function skyFallback() {
  const tz = moonTz(), c = birth && Number.isFinite(+birth.lat) ? birth : PLACES.find((p) => p.tz === tz);
  return { chart: { input: { lat: +(c?.lat ?? -34.6), lon: +(c?.lon ?? -58.4167) } }, place: c ? c.place || c.name : "Buenos Aires", wheel: homeWheel };
}
const homeSky = createSky3d($("#homeSky3d"), {
  get: skyFallback,
  fetchUTC: skyUTC, nearest: nearPlace, onToggle: () => {},
  onError: () => { if (page === "home" && hsky === "horizon" && !moon.err) { setTimeout(() => { if (page === "home") paintHsky(); }, 8000); } },
}, { home: true });

// La página «Cielo 3D» (#cielo): el cielo de ahora con todas las herramientas y, si se quiere, el de cualquier carta guardada.
// La carta se carga solo ahí: la que está abierta en «Carta» no cambia.
const skyBody = (it) => ({ ...it, hsys: form.elements.hsys.value, node: form.elements.node.value });
const bigSky = createSky3d($("#skyPage"), {
  get: () => {
    if (!skyChart) return skyFallback();
    const at = { date: skyItem.date, time: String(skyItem.time).slice(0, 5) };
    return { chart: skyChart, at, birth: at, place: skyItem.place || "", name: skyItem.name, loaded: true, wheel: homeWheel };
  },
  fetchAt: (at) => fetchNatal({ ...skyBody(skyItem), ...at }),
  fetchUTC: skyUTC, nearest: nearPlace, onToggle: () => {},
  pick: (btn) => (cpick.hidden || cpickBtn !== btn ? openCpick(btn) : closeCpick()),
  openChart: () => { if (skyItem) { if (skyItem.id === saved.activeId && chart) { clearShift(); go("#carta"); } else openSaved(skyItem); } },
  onError: () => setTimeout(() => { if (page === "sky") bigSky.startNow(); }, 8000),
}, { solo: true });
let skyLoad = 0;
async function loadSkyChart(it) {
  if (it.notime) { bigSky.say(`${it.name} no tiene hora de nacimiento: sin la hora no se puede saber cómo estaba el cielo.`); return; }
  const my = ++skyLoad;
  try {
    const c = await fetchNatal(skyBody(it));
    if (my !== skyLoad || page !== "sky") return;
    skyItem = it; skyChart = c;
    bigSky.loadChart();
  } catch (e) { if (my === skyLoad) bigSky.say(`No se pudo calcular la carta de ${it.name}. ${e.message || ""}`); }
}
/** Muestra el horizonte o el mapa, y prende o apaga el horizonte (que se mueve solo). */
function paintHsky() {
  const hz = hsky === "horizon" && !moon.err;
  document.querySelectorAll("#hskyPick button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.hsky === hsky)));
  $("#homeSky3d").hidden = !hz;
  if (hz) $("#skyWrap").hidden = true;
  $("#skyOver").hidden = hz || !!moon.err || !saved.items.length;
  if (hz && page === "home") homeSky.startNow(); else homeSky.stopNow();
}
$("#hskyPick").addEventListener("click", (e) => {
  const b = e.target.closest("[data-hsky]");
  if (!b || b.dataset.hsky === hsky) return;
  hsky = b.dataset.hsky;
  try { localStorage.setItem(HSKY, hsky); } catch { /* idem */ }
  renderHome();
});

function renderHome() {
  paintHomeHead();
  const wrap = $("#skyWrap"), err = $("#homeErr");
  if (moon.now || !moon.err) {
    wrap.hidden = false;
    err.hidden = true;
    paintSky();
  } else {
    wrap.hidden = true;
    const offline = moon.err instanceof TypeError;
    err.hidden = false;
    err.replaceChildren(
      Object.assign(document.createElement("strong"), { textContent: offline ? "No se pudo conectar con el servidor" : "No se pudo calcular el cielo" }),
      document.createTextNode(offline ? (isPublic() ? "Si hace un rato que nadie la usa, la página puede tardar hasta un minuto en despertar." : "Volvé a abrir la app.") : moon.err.message),
    );
    const retry = Object.assign(document.createElement("button"), { type: "button", className: "secondary compact", textContent: "Reintentar" });
    retry.style.marginTop = "10px";
    retry.addEventListener("click", () => { moon.err = null; renderHome(); loadMoon(); });
    err.append(document.createElement("br"), retry);
  }
  paintHsky();
  renderHomeCharts();
  paintDay();
}

// -- el encabezado (la fecha, el lugar, la hora y la estación) y los eventos del día
/** Desde dónde se mira: tu ubicación, si la diste (queda en este navegador), o el mismo lugar que usa el horizonte. */
function homePlace() {
  try { const h = JSON.parse(localStorage.getItem("carta:here")); if (Number.isFinite(h?.lat) && Number.isFinite(h?.lon)) return { lat: h.lat, lon: h.lon, name: nearPlace(h.lat, h.lon) || "Tu ubicación" }; } catch { /* sin lugar guardado */ }
  const f = skyFallback(), i = f.chart.input;
  return { lat: i.lat, lon: i.lon, name: String(f.place || "").split(",")[0] };
}
function paintHomeHead() {
  const now = new Date(), p = homePlace(), sun = moon.now?.planets?.find((x) => x.id === "sun");
  $("#homeTitle").textContent = cap(new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(now));
  // la estación va de equinoccio a solsticio, y al revés en cada hemisferio (en el trópico no se dice)
  const season = sun && Math.abs(p.lat) > 23.5 ? ["Primavera", "Verano", "Otoño", "Invierno"][(Math.floor(sun.lon / 90) + (p.lat < 0 ? 2 : 0)) % 4] : "";
  $("#homeSub").textContent = [p.name, new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now), season].filter(Boolean).join(" · ");
}
const day = { key: "", skies: null, busy: false, list: null, at: "" };
const DAY_KEY = "carta:day";
/** El cielo de hoy a las 0, a las 12 y a las 24: con eso alcanza para saber a qué hora pasa cada cosa (hoy.js). */
async function paintDay() {
  const t = new Date(), from = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime(), to = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime();
  const key = String(from);
  if (day.key !== key) {
    Object.assign(day, { key, skies: null, list: null });
    try { const r = JSON.parse(sessionStorage.getItem(DAY_KEY)); if (r?.key === key && r.skies?.length === 3) day.skies = r.skies; } catch { /* se calcula */ }
  }
  if (!day.skies) {
    if (day.busy || moon.err) return;
    day.busy = true;
    try {
      const skies = [];
      for (const ms of [from, (from + to) / 2, to]) {
        const c = await retryBusy(() => skyUTC(new Date(ms)), () => page === "home");
        skies.push({ ms, jd: c.time.jd, mc: c.angles.mc, bodies: c.bodies.map(({ id, lon, blat, speed }) => ({ id, lon, blat, speed })) });
      }
      if (day.key !== key) return;
      day.skies = skies;
      try { sessionStorage.setItem(DAY_KEY, JSON.stringify({ key, skies })); } catch { /* sin almacenamiento */ }
    } catch { return; } finally { day.busy = false; }       // sin conexión no se muestra; se vuelve a probar con la próxima lectura del cielo
  }
  const p = homePlace(), at = `${p.lat},${p.lon}`;
  if (!day.list || day.at !== at) { day.at = at; day.list = eventsOf(day.skies, p, from, to); }
  const now = Date.now(), next = day.list.find((e) => e.ms > now), hm = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  $("#homeDay").hidden = !day.list.length;
  $("#homeDayList").innerHTML = day.list.map((e) => {
    const x = ASPECT[e.type], ic = e.kind === "aspect" ? `${badge(e.id)}<span class="a-ic ${x.cls}">${x.icon}</span>${badge(e.other)}`
      : e.kind === "phase" ? moonIcon({ conjunction: 0, opposition: 180 }[e.type] ?? (e.text.endsWith("creciente") ? 90 : 270), moon.south)
      : e.kind === "sign" ? `${badge(e.id)}<span class="g">${signHTML(e.sign)}</span>` : e.kind === "turn" ? badge(e.id) : `${badge(e.id)}<svg class="hd-ar" viewBox="0 0 24 24"><path d="${e.kind === "rise" ? "M12 15V4M7.5 8.5 12 4l4.5 4.5" : "M12 4v11M7.5 10.5 12 15l4.5-4.5"}M4 20h16"/></svg>`;
    return `<li class="${e.ms <= now ? "past" : e === next ? "next" : ""}"><time>${hm.format(e.ms)}</time><span class="hd-ic" aria-hidden="true">${ic}</span><span>${esc(e.text)}</span></li>`;
  }).join("");
}
addEventListener("carta:here", () => { if (page === "home") { paintHomeHead(); paintDay(); } });

// -- superponer una carta en el mapa: sus planetas natales en el borde, afuera de los de hoy. La que se eligió se recuerda acá.
const OVER_KEY = "carta:homeover";
let overId = "";
try { overId = localStorage.getItem(OVER_KEY) || ""; } catch { /* ninguna */ }
function paintOver() {
  const sel = $("#skyOverSel"), it = overId && saved.find(overId), items = [...saved.items].sort((a, b) => a.name.localeCompare(b.name, "es"));
  sel.replaceChildren(new Option("Superponer una carta…", ""), ...items.map((x) => new Option(x.name, x.id)));
  if (it) { sel.options[0].textContent = "Sin superponer"; sel.selectedOptions[0].selected = false; sel.value = it.id; }
  const on = !!it && posReady(it);
  $("#skyOverLeg").hidden = !on;
  if (on) $("#skyOverLeg .so-natal").textContent = `Carta de ${it.name}`;
  return on ? { name: it.name, lon: find.pos.get(it.id).lon } : null;
}
$("#skyOverSel").addEventListener("change", async (e) => {
  overId = e.target.value; skyState.sel = null;
  try { localStorage.setItem(OVER_KEY, overId); } catch { /* idem */ }
  const it = overId && saved.find(overId);
  if (it && !posReady(it)) {                               // la eligió a mano: se calcula esa sola
    $("#skyInfo").textContent = "Calculando la carta…";
    try { const c = await compute.chart(partnerBody(it, readForm())), x = posEntry(c); if (x) { find.pos.set(it.id, { sig: trSig(it), csig: cfgSig(), ...x }); findSave(); } }
    catch (err) { $("#skyInfo").textContent = `No se pudo calcular la carta de ${it.name}. ${err.message || ""}`; return; }
  }
  if (page === "home") paintSky();
});

/** La Luna pintada (cielo ilustrado) con la sombra de la fase de ahora. */
const moonArtHTML = (now) => `<span class="pb-art moon-art"><img src="cielo/planetas/moon.webp" alt="" draggable="false">${moonShade(now.elong, moon.south)}</span>`;
/** Dibuja el mapa (los signos, la Tierra y los planetas en su lugar) y la Luna en su cuadro. */
function paintSky() {
  const sky = $("#sky"), box = $("#skyMoon"), now = moon.now, over = skyState.over = paintOver();
  const W = Math.round(sky.clientWidth) || 640;
  skyState.w = W;
  sky.innerHTML = skyShellHTML(W, curCfg?.sky === "art");
  if (now) {
    box.innerHTML = `<button type="button" class="hm" id="moonBtn" aria-haspopup="dialog" title="Leer un poema para esta Luna"><span class="hm-ic">${curCfg?.sky === "art" ? moonArtHTML(now) : moonIcon(now.elong, moon.south)}</span>` +
      `<span class="hm-t"><b>${esc(now.name)}</b><small>en ${SIGNS[now.sign]} · ${Math.round(now.illum * 100)} %</small></span></button>`;
  } else {
    box.innerHTML = "";
  }
  // la Luna es un cuerpo más del cielo: se dibuja con su fase en su longitud (el servidor la manda aparte de los planetas)
  const bodies = now?.planets ? [{ id: "moon", lon: now.lon, sign: now.sign, deg: now.deg, min: now.min, retro: false }, ...now.planets] : [];
  const moonArt = now ? moonIcon(now.elong, moon.south) : "";
  skyState.layout = layoutSky(bodies, W);
  const art = curCfg?.sky === "art";
  const shade = art && now ? moonShade(now.elong, moon.south) || " " : "";
  sky.insertAdjacentHTML("beforeend", skyState.layout.map((p) => planetHTML(p, p.id === skyState.sel, art ? shade : moonArt, art)).join("") + (over ? natalRingHTML(over.lon, TRIP_PLANETS, W, skyState.sel, art) : ""));
  paintSkyInfo();
}


function paintSkyInfo() {
  const el = $("#skyInfo"), now = moon.now;
  if (now && !now.planets) el.textContent = "Para ver los planetas, cerrá la ventana de Carta natal y volvé a abrirla.";
  else if (skyState.over && (!skyState.sel || skyState.sel.startsWith("n-"))) el.innerHTML = natalInfoHTML(skyState.sel, skyState.over, skyState.layout);
  else el.innerHTML = skyInfoHTML(skyState.sel, skyState.layout, now ? now.local.slice(11) : "");
}

$("#sky").addEventListener("click", (e) => {
  const b = e.target.closest(".sky-pl");
  if (!b) return;
  if (b.dataset.id === "moon") { openPoem(); return; }          // la Luna del mapa es la misma de la esquina: abre el poema
  skyState.sel = skyState.sel === b.dataset.id ? null : b.dataset.id;
  document.querySelectorAll("#sky .sky-pl").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.id === skyState.sel)));
  paintSkyInfo();
});

// el mapa se vuelve a acomodar si cambia de ancho (girar el celular, achicar la ventana)
let skyWatch = null, skyFrame = 0;
function watchSky() {
  if (skyWatch || typeof ResizeObserver === "undefined") return;
  skyWatch = new ResizeObserver(() => {
    const w = Math.round($("#sky").clientWidth);
    if (page !== "home" || !moon.now || !w || Math.abs(w - skyState.w) < 6) return;
    cancelAnimationFrame(skyFrame);
    skyFrame = requestAnimationFrame(paintSky);
  });
  skyWatch.observe($("#skyWrap"));
  skyWatch.observe($("#home"));
  document.fonts?.ready.then(() => { if (page === "home" && moon.now) paintSky(); });     // con la letra ya cargada cambia el tamaño del rincón de la Luna
}

/**
 * Un poema para la Luna en su signo, al azar entre los de ese signo. Se elige al entrar al inicio (o si la Luna cambia de
 * signo mientras se mira) y no cambia hasta entonces: se lee al tocar la Luna.
 */
function ensurePoem(sign) {
  if (moon.poemSign === sign) return;
  moon.poem = pickPoem(sign, moon.poem);
  moon.poemSign = sign;
}
function openPoem() {
  const now = moon.now;
  if (!now) return;
  ensurePoem(now.sign);
  const box = $("#poemBody");
  $("#poemIc").innerHTML = curCfg?.sky === "art" ? moonArtHTML(now) : moonIcon(now.elong, moon.south);
  $("#poemTitle").textContent = `La Luna en ${SIGNS[now.sign]}`;
  $("#poemSub").replaceChildren(`${now.name} · `, Object.assign(document.createElement("span"), { className: "nowrap", textContent: `${Math.round(now.illum * 100)} % iluminada` }));
  if (moon.poem) {
    box.innerHTML = poemHTML(moon.poem);
    box.querySelector(".mp-more")?.remove();                       // acá se lee entero
    box.dataset.el = ["fire", "earth", "air", "water"][now.sign % 4];
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", `Poema para la Luna en ${SIGNS[now.sign]}`);
    box.hidden = false;
  } else {
    box.hidden = true;
  }
  $("#poemNow").innerHTML = (moon.poem ? "" : `<p class="pdl-empty interp">Todavía no hay poemas para este signo.</p>`) + moonLinesHTML(now, todayIn(moonTz()));
  $("#poemDlg").showModal();
  $("#poemDlg .pdl-body").scrollTop = 0;
}
$("#skyMoon").addEventListener("click", (e) => { if (e.target.closest(".hm")) openPoem(); });
$("#poemClose").addEventListener("click", () => $("#poemDlg").close());
$("#poemCal").addEventListener("click", () => $("#poemDlg").close());          // el enlace sigue su camino al calendario
$("#poemDlg").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });   // un toque en la cortina

async function loadMoon() {
  const my = ++moon.nowSeq;
  try {
    const d = await compute.moon(moonTz());
    if (my !== moon.nowSeq) return;
    moon.now = d; moon.nowAt = Date.now(); moon.err = null;
  } catch (e) {
    if (my !== moon.nowSeq) return;
    if (!moon.now) moon.err = e;                       // si ya había una lectura, se sigue mostrando esa
  }
  if (page === "home") renderHome();
}

function startHome() {
  moon.poemSign = -1;                                  // cada vez que se entra al inicio sale otro poema (si hay más de uno)
  renderHome();
  watchSky();
  if (!moon.now || Date.now() - moon.nowAt > 120000) loadMoon();
  clearInterval(moon.timer);
  moon.timer = setInterval(() => { if (!document.hidden) loadMoon(); }, 300000);
  clearInterval(moon.clock);
  moon.clock = setInterval(() => { if (!document.hidden) paintHomeHead(); }, 10000);
}
function stopHome() { clearInterval(moon.timer); clearInterval(moon.clock); homeSky.stopNow(); }
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && page === "home" && Date.now() - moon.nowAt > 120000) loadMoon();
});

// ---------- las cartas guardadas: las últimas abiertas (inicio) y todas (Mis cartas) ----------------------------------
// Qué cartas abriste último: una lista de ids en este navegador (las que nunca abriste van después, las más nuevas primero).
const RECENT_KEY = "carta:recent";
let recentIds = [];
try { const r = JSON.parse(localStorage.getItem(RECENT_KEY)); if (Array.isArray(r)) recentIds = r.filter((x) => typeof x === "string"); } catch {}
function touchRecent(id) {
  if (!id) return;
  recentIds = [id, ...recentIds.filter((x) => x !== id)].slice(0, 60);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds)); } catch {}
}
function byRecent(items) {
  const at = new Map(recentIds.map((id, i) => [id, i]));
  const when = (it) => it.updated || it.created || "";
  return [...items].sort((a, b) => (at.has(a.id) ? at.get(a.id) : 1e6) - (at.has(b.id) ? at.get(b.id) : 1e6)
    || when(b).localeCompare(when(a)) || a.name.localeCompare(b.name, "es"));
}
const HOME_CARDS = 6;
// Las cartas favoritas (la estrella): tienen su solapa en el inicio, en el orden en que se marcaron.
const PIN_KEY = "carta:pins";
let pinIds = [];
try { const r = JSON.parse(localStorage.getItem(PIN_KEY)); if (Array.isArray(r)) pinIds = r.filter((x) => typeof x === "string"); } catch {}
const isPinned = (id) => pinIds.includes(id);
function setPinned(id, on) {
  pinIds = on ? [...pinIds.filter((x) => x !== id), id] : pinIds.filter((x) => x !== id);
  try { localStorage.setItem(PIN_KEY, JSON.stringify(pinIds)); } catch {}
  dispatchEvent(new CustomEvent("carta:changed", { detail: "pins" }));
  paintPin();
  if (page === "home") paintHomeCards(); else if (page === "charts") renderMyCharts();
}
function paintPin() {
  const b = $("#titlePin"), id = saved.activeId;
  b.hidden = !id || !saved.find(id);
  if (b.hidden) return;
  const on = isPinned(id);
  b.setAttribute("aria-pressed", String(on));
  const t = on ? "Quitar de favoritas" : "Agregar a favoritas";
  b.setAttribute("aria-label", t); b.title = t;
}
$("#titlePin").addEventListener("click", () => { const id = saved.activeId; if (id) setPinned(id, !isPinned(id)); });
const elx = (tag, props = {}, fn) => {
  const e = Object.assign(document.createElement(tag), props);
  if (fn) e.addEventListener("click", fn);
  return e;
};
const dmyOf = (d) => (d ? d.split("-").reverse().join("/") : "");

/** Una tarjeta de carta: nombre, fecha · hora · ciudad, sus grupos y el Sol, la Luna y el Ascendente si ya se conocen
 *  sus posiciones. Lleva a la izquierda una rayita del color de su (primer) grupo. `hits`: lo que encontró la búsqueda por
 *  posición (va resaltado en vez del Sol, la Luna y el Ascendente). Los nombres los escribe quien usa la app: todo con DOM. */
function chartCard(it, { cur = false, hits = [] } = {}) {
  const card = elx("button", { type: "button", className: "hc-card", title: `Abrir la carta de ${it.name}` }, () => openSaved(it));
  if (cur) card.classList.add("cur");
  if (it.groups?.length) card.style.setProperty("--gh", groupHue(it.groups[0]));
  card.append(elx("b", { className: "hc-nm", textContent: it.name }));
  const sub = elx("small", { className: "hc-sub", textContent: [dmyOf(it.date), it.notime ? "sin hora" : it.time || "", (it.place || "").split(",")[0]].filter(Boolean).join(" · ") });
  card.append(sub);
  if (it.groups?.length) {
    const gs = elx("span", { className: "hc-groups" });
    for (const g of it.groups) {
      const t = elx("span", { className: "hc-g", textContent: g });
      t.style.setProperty("--gh", groupHue(g));
      gs.append(t);
    }
    card.append(gs);
  }
  const pos = posReady(it) ? find.pos.get(it.id).lon : null;
  if (pos && !hits.length) {
    const trio = elx("span", { className: "hc-trio" });
    trio.append(...trioPills(it, pos));
    card.append(trio);
  }
  if (hits.length) {
    card.append(hitsBox(hits));
  }
  return card;
}

const ELS = ["fire", "earth", "air", "water"];          // el elemento del signo: su color en las tarjetas y en la lista
/** El Sol, la Luna y el Ascendente de una tarjeta; sin hora, el Ascendente va como «Asc ?». */
function trioPills(it, pos) {
  return [["sun", null], ["moon", null], ["asc", "Asc"]].map(([id, lab]) => {
    if (id === "asc" && it.notime) {
      const t = elx("span", { className: "hc-pos hc-pos-na", title: "Sin hora de nacimiento: no se conoce el Ascendente" });
      t.innerHTML = `<em>Asc</em>?`;
      return t;
    }
    const k = split(pos[id]).sign;
    const t = elx("span", { className: "hc-pos", title: `${BODY[id].name} en ${SIGNS[k]}` });
    t.innerHTML = `<em>${lab || mark(id)}</em><span class="g el-${ELS[k % 4]}" aria-hidden="true">${signHTML(k)}</span>`;
    t.append(SIGNS[k]);
    return t;
  });
}
function renderHomeCharts() {
  paintHomeCards();
  $("#homePrivTxt").textContent = isPublic() ? "Tus cartas se guardan solo en este navegador." : "Tus cartas se guardan en esta computadora.";
}
/** Inicio sin cartas, con la sincronización disponible y este dispositivo sin conectar: dos caminos. */
function homeWelcome() {
  const box = elx("div", { className: "hw" });
  box.innerHTML = `<p class="hw-lead">Todavía no hay cartas en este dispositivo.</p>
    <div class="hw-paths">
      <button type="button" class="hw-opt" id="hwNew"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><b>Empezar de cero</b><small>Cargá tu primera carta.</small></button>
      <button type="button" class="hw-opt" id="hwSync" aria-expanded="false" aria-controls="hwJoin"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4.5v4h-4M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 19.5v-4h4"/></svg><b>Ya uso Carta natal en otro dispositivo</b><small>Traé tus cartas, notas y configuración.</small></button>
    </div>
    <div class="hw-join" id="hwJoin" hidden>
      <p class="fine">Lo más fácil: en tu otro dispositivo, Configuración → Datos → <b>«Compartir link para conectar»</b> y abrí ese link acá (o escaneá su QR). O pegá el código:</p>
      <div class="sync-join">
        <input id="hwCode" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ABCD-EFGH-JKLM-NPQR-STUV" aria-label="Código de sincronización" aria-describedby="hwCount">
        <span class="sync-count" id="hwCount" aria-live="polite"></span>
        <button type="button" class="ghost" id="hwPaste">Pegar</button>
        <button type="button" class="primary compact" id="hwGo">Conectar</button>
      </div>
      <p class="status" id="hwNote" role="status"></p>
    </div>`;
  const $b = (s) => box.querySelector(s);
  $b("#hwNew").addEventListener("click", () => createFirst());
  $b("#hwSync").addEventListener("click", () => {
    const open = $b("#hwJoin").hidden;
    $b("#hwJoin").hidden = !open;
    $b("#hwSync").setAttribute("aria-expanded", String(open));
    if (open) $b("#hwCode").focus({ preventScroll: true });
  });
  joinUI({ input: $b("#hwCode"), count: $b("#hwCount"), note: $b("#hwNote"), go: $b("#hwGo"), paste: $b("#hwPaste") });
  return box;
}
/** Inicio: la última carta abierta, grande, y «Mis cartas»: las recientes, las favoritas o las de un grupo, en renglones. */
const TAB_KEY = "carta:hometab";
let homeTab = "recent";                                  // "recent" | "fav" | "g:" + la clave del grupo
try { homeTab = localStorage.getItem(TAB_KEY) || "recent"; } catch { /* las recientes */ }
function paintHomeTabs(items) {
  const box = $("#homeTabs"), groups = allGroups().filter((g) => items.some((it) => hasGroup(it.groups || [], g)));
  const tabs = [["recent", "Recientes"], ["fav", "Favoritas"], ...groups.map((g) => ["g:" + gkey(g), g])];
  if (!tabs.some(([k]) => k === homeTab)) homeTab = "recent";
  const x = box.scrollLeft;
  box.replaceChildren(...tabs.map(([k, t]) => {
    const b = elx("button", { type: "button", textContent: t }, () => {
      homeTab = k;
      try { localStorage.setItem(TAB_KEY, k); } catch { /* idem */ }
      paintHomeCards();
      const on = box.querySelector("[aria-pressed=true]");
      on?.focus({ preventScroll: true });
      if (on) box.scrollTo({ left: on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2, behavior: "smooth" });
    });
    b.setAttribute("aria-pressed", String(k === homeTab));
    return b;
  }));
  box.scrollLeft = x;
  return groups.find((g) => "g:" + gkey(g) === homeTab) || "";
}
/** Un renglón de «Mis cartas»: el grupo, el nombre, los datos y el Sol, la Luna y el Ascendente; a la derecha la estrella y «⋮». */
function homeRow(it) {
  const row = elx("div", { className: "hr" });
  row.dataset.id = it.id;
  const open = elx("button", { type: "button", className: "hr-open", title: `Abrir la carta de ${it.name}` }, () => openSaved(it));
  if (it.groups?.length) {
    const g = elx("span", { className: "hr-g", textContent: it.groups.join(" · ") });
    g.style.setProperty("--gh", groupHue(it.groups[0]));
    open.append(g);
  }
  open.append(elx("b", { className: "hr-nm", textContent: it.name }),
    elx("small", { className: "hr-sub", textContent: [dmyOf(it.date), it.notime ? "sin hora" : it.time || "", (it.place || "").split(",")[0]].filter(Boolean).join(" · ") }));
  if (posReady(it)) { const t = elx("span", { className: "hr-trio" }); t.append(...trioPills(it, find.pos.get(it.id).lon)); open.append(t); }
  row.append(open, starBtn(it), moreBtn(it));
  return row;
}
function hitsBox(hits) {
  const box = elx("span", { className: "hc-trio hc-hits" });
  for (const h of hits) { const t = elx("span", { className: "hc-pos hc-hit" }); t.innerHTML = h; box.append(t); }
  return box;
}
/** La estrella de favorita y el botón «···» de una carta (en el inicio y en Mis cartas). */
function starBtn(it) {
  const on = isPinned(it.id);
  const star = elx("button", { type: "button", className: "hr-b hr-star", title: on ? "Quitar de favoritas" : "Agregar a favoritas" }, () => {
    setPinned(it.id, !isPinned(it.id));
    document.querySelector(`#${page === "home" ? "homeChartBody" : "mcList"} [data-id="${CSS.escape(it.id)}"] .hr-star`)?.focus({ preventScroll: true });
  });
  star.innerHTML = MARK; star.setAttribute("aria-pressed", String(on)); star.setAttribute("aria-label", `${it.name}: favorita`);
  return star;
}
function moreBtn(it) {
  const more = elx("button", { type: "button", className: "hr-b hr-more", title: "Más" });
  more.innerHTML = DOTS;
  more.setAttribute("aria-label", `Más opciones para ${it.name}`); more.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-expanded", "false");
  more.addEventListener("click", (e) => { e.stopPropagation(); cardMenu.open === more ? closeCardMenu(true) : openCardMenu(it, more, page === "home" ? "home" : "mc"); });
  return more;
}
function paintHomeCards() {
  const body = $("#homeChartBody"), lastBox = $("#homeLast");
  const items = saved.items;
  const v = readForm();
  $("#homeTabs").hidden = !items.length;
  $("#homeAll").hidden = items.length <= 1;
  $("#homeAllN").textContent = `(${items.length})`;
  if (!items.length) {
    lastBox.hidden = true;
    $("#homeCharts").classList.add("empty");
    const nodes = [];
    if (formReady(v)) {
      nodes.push(elx("button", { type: "button", className: "home-continue", textContent: `Continuar con ${v.name || "la carta sin guardar"}` }, () => go("#carta")));
      nodes.push(elx("button", { type: "button", className: "home-tr-all hc-add", textContent: "Nueva carta" }, () => openForm("new")));
    } else if (syncState().available && !syncState().on) {
      nodes.push(homeWelcome());                      // con sincronización: empezar de cero o traer las cartas de otro dispositivo
    } else {
      nodes.push(elx("p", { className: "home-empty", textContent: "Todavía no guardaste ninguna carta." }));
      nodes.push(elx("button", { type: "button", className: "home-continue", textContent: "Crear mi primera carta" }, () => createFirst()));
    }
    body.replaceChildren(...nodes);
    return;
  }
  $("#homeCharts").classList.remove("empty");
  // la última abierta: la que está abierta ahora o, si no, la última que se abrió
  const recent = byRecent(items);
  const last = (saved.activeId && saved.find(saved.activeId)) || recent[0];
  paintHomeLast(last);
  const grp = paintHomeTabs(items);
  const list = homeTab === "fav" ? pinIds.map((id) => saved.find(id)).filter(Boolean)          // las favoritas van todas
    : grp ? recent.filter((it) => hasGroup(it.groups || [], grp)) : recent.filter((it) => it !== last);
  if (homeTab !== "fav") list.length = Math.min(list.length, HOME_CARDS);
  const total = grp ? items.filter((it) => hasGroup(it.groups || [], grp)).length : items.length;
  $("#homeAll").firstChild.textContent = grp ? `Ver «${grp}» ` : "Ver todas ";
  $("#homeAllN").textContent = `(${total})`;
  $("#homeAll").onclick = () => { if (grp) { mc.group = gkey(grp); mc.page = 1; } else mc.group = ""; };      // Mis cartas abre con ese grupo
  if (list.length) {
    const grid = elx("div", { className: "home-rows" });
    grid.append(...list.map(homeRow));
    body.replaceChildren(grid);
  } else {
    body.replaceChildren(elx("p", { className: "home-empty", textContent: homeTab === "fav" ? "Todavía no hay favoritas. Tocá la estrella de una carta y queda acá." : "Acá van a aparecer las otras cartas que abras." }));
  }
  // en la versión local las posiciones (para el Sol, la Luna y el Ascendente) se calculan solas
  if (!isPublic() && !find.running && [last, ...list].some((it) => !posReady(it))) runFind(false);
  else if (!isPublic() && last && posReady(last) && !find.pos.get(last.id).all) miniAll(last);
}
/** Las posiciones guardadas antes de que existiera la rueda chica no tienen todos los aspectos: se pide esa carta una vez. */
let miniAsk = "";
async function miniAll(it) {
  if (miniAsk === it.id) return;
  miniAsk = it.id;
  try {
    const x = posEntry(await compute.chart(partnerBody(it, readForm())));
    if (!x) return;
    find.pos.set(it.id, { sig: trSig(it), csig: cfgSig(), ...x }); findSave();
    if (page === "home") paintHomeCards();
  } catch { /* queda con los que tiene */ }
}
/** El cuadro de la última carta abierta. */
function paintHomeLast(it) {
  const box = $("#homeLast");
  box.hidden = !it;
  if (!it) return;
  if (it.groups?.length) box.style.setProperty("--gh", groupHue(it.groups[0])); else box.style.removeProperty("--gh");
  const k = elx("p", { className: "hbox-k", id: "homeLastK", textContent: "Última carta abierta" });
  const nm = elx("h3", { className: "hl-nm", textContent: it.name });
  const sub = elx("p", { className: "hl-sub", textContent: [dmyOf(it.date), it.notime ? "sin hora" : it.time || "", (it.place || "").split(",")[0]].filter(Boolean).join(" · ") });
  const parts = [k, nm, sub];
  if (it.groups?.length) {
    const gs = elx("span", { className: "hc-groups" });
    for (const g of it.groups) { const t = elx("span", { className: "hc-g", textContent: g }); t.style.setProperty("--gh", groupHue(g)); gs.append(t); }
    parts.push(gs);
  }
  const pos = posReady(it) ? find.pos.get(it.id).lon : null;
  if (pos) {
    const trio = elx("span", { className: "hc-trio" });
    trio.append(...trioPills(it, pos));
    parts.push(trio);
  }
  const go_ = elx("button", { type: "button", className: "primary-pill hl-go", id: "homeContinue" }, () => openSaved(it));
  go_.innerHTML = `Abrir carta <span aria-hidden="true">→</span>`;
  // atajos: la abren ya en tránsitos, en el cielo 3D o con las notas a la vista
  const acts = elx("div", { className: "hl-acts" });
  const cut = (label, path, then) => {
    const b = elx("button", { type: "button", className: "hl-cut" }, async () => { await openSaved(it); if (page === "chart" && chart && saved.activeId === it.id) await then(); });
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg><span>${label}</span>`;
    return b;
  };
  acts.append(go_, cut("Tránsitos", `<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>`, () => setMode("transit")));
  if (!it.notime) acts.append(cut("Cielo 3D", `<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="8.5" ry="3.2"/><path d="M12 3.5v17"/>`, () => openSky3d()));
  acts.append(cut("Notas", `<path d="M6 3.5h9l3.5 3.5v13.5H6ZM9 11h6.5M9 15h5"/>`, async () => { await setMode("natal"); openNotesModal(); dockAuto = false; }));
  const txt = elx("div", { className: "hl-txt" });
  txt.append(...parts);
  box.replaceChildren(txt);
  if (pos) {
    const w = elx("div", { className: "hl-wheel" });
    w.innerHTML = miniWheel({ ...find.pos.get(it.id), cusps: it.notime ? null : find.pos.get(it.id).cusps }, TRIP_PLANETS, aspOff);
    box.append(w);
  }
  box.append(acts);
  box.onclick = (e) => { if (!e.target.closest("button, a") && !getSelection()?.toString()) openSaved(it); };   // todo el cuadro abre la carta
}
$("#homePriv").addEventListener("click", () => openCfg("cfgDataG"));

// -- las posiciones de cada carta guardada: para las tarjetas (Sol, Luna, Ascendente) y para buscar en Mis cartas.
// Se calcula una vez por carta con /api/chart (de a dos a la vez; en la versión pública, esperando si el servidor lo pide)
// y queda en este navegador (`carta:pos`, sin el nombre): las 12 longitudes, la casa de cada planeta y sus aspectos duros.
// `sig` dice con qué datos de nacimiento se calculó (si se edita la carta, se recalcula); `csig`, con qué sistema de casas y
// orbes (las casas y los aspectos dependen de eso; los signos no). En la versión pública los datos de nacimiento viajan al
// servidor: no se manda nada hasta apretar el botón.
const FIND_KEY = "carta:pos";
const FIND_BODIES = [...TRIP_PLANETS, "asc", "mc"];
const HARD = ["conjunction", "opposition", "square", "semisquare", "sesquiquadrate"];
const find = { pos: new Map(), running: false, seq: 0, done: 0, total: 0, errs: new Map() };
/** Lo que identifica los datos de una carta: si se edita, lo que se calculó antes deja de valer. */
const trSig = (it) => [it.date, it.time, it.lat, it.lon, it.tz, it.manual, it.offset].join("|");
const cfgSig = () => `${readForm().hsys}|${JSON.stringify(orbs)}`;
try {
  const raw = JSON.parse(localStorage.getItem(FIND_KEY));
  if ((raw?.v === 1 || raw?.v === 2) && raw.items && typeof raw.items === "object") {
    for (const [id, r] of Object.entries(raw.items)) {
      if (!r || typeof r.sig !== "string" || !r.lon || !FIND_BODIES.every((b) => Number.isFinite(r.lon[b]))) continue;
      const e = { sig: r.sig, lon: Object.fromEntries(FIND_BODIES.map((b) => [b, r.lon[b]])) };
      if (typeof r.csig === "string" && r.house && TRIP_PLANETS.every((b) => r.house[b] >= 1 && r.house[b] <= 12) && Array.isArray(r.asp)) {
        e.csig = r.csig;
        e.house = Object.fromEntries(TRIP_PLANETS.map((b) => [b, r.house[b]]));
        e.asp = r.asp.filter((x) => Array.isArray(x) && TRIP_PLANETS.includes(x[0]) && TRIP_PLANETS.includes(x[1]) && HARD.includes(x[2]));
        if (Array.isArray(r.all)) e.all = r.all.filter((x) => Array.isArray(x) && TRIP_PLANETS.includes(x[0]) && TRIP_PLANETS.includes(x[1]) && ASPECT[x[2]]);
        if (r.av === 2 && e.all) e.av = 2;                    // (antes, `all` venía con el orbe redondeado)
        if (Array.isArray(r.cusps) && r.cusps.length === 12 && r.cusps.every(Number.isFinite)) e.cusps = r.cusps;   // (para buscar la cúspide)
        if (r.reach && typeof r.reach === "object") {         // «Cerca de cúspide»: [la casa que sigue, "pass" | "both"]
          e.reach = Object.fromEntries(Object.entries(r.reach).filter(([id, x]) => TRIP_PLANETS.includes(id) && Array.isArray(x) && x[0] >= 1 && x[0] <= 12 && (x[1] === "pass" || x[1] === "both")));
        }
      }
      find.pos.set(id, e);
    }
  }
} catch {}
function findSave() {
  try {
    const items = {};
    for (const it of saved.items) { const r = find.pos.get(it.id); if (r && r.sig === trSig(it)) items[it.id] = r; }
    localStorage.setItem(FIND_KEY, JSON.stringify({ v: 2, items }));
  } catch {}
}
const posReady = (it) => find.pos.get(it.id)?.sig === trSig(it);                       // los signos
const fullReady = (it) => posReady(it) && find.pos.get(it.id).csig === cfgSig() && !!find.pos.get(it.id).reach   // también las casas, los aspectos y «Cerca de cúspide»
  && (!!find.pos.get(it.id).cusps || !!it.notime);                                                                // y las cúspides (las sin hora no tienen)
const aspReady = (it) => fullReady(it) && find.pos.get(it.id).av === 2;                                             // y todos los aspectos, no solo los duros

async function retryBusy(call, alive) {
  for (let i = 0; ; i++) {
    try {
      return await call();
    } catch (err) {
      const busy = err.status === 429 || err.status === 503;
      if (!busy || i >= 4 || !alive()) throw err;
      await new Promise((ok) => setTimeout(ok, Math.min(15, Math.max(1, err.retryAfter || 2)) * 1000));
    }
  }
}
/** Lo que se guarda de una carta calculada: las longitudes, la casa de cada planeta, sus aspectos duros y «Cerca de cúspide». */
function posEntry(c) {
  const pl = c.bodies.filter((b) => TRIP_PLANETS.includes(b.id));
  const lon = Object.fromEntries([...pl.map((b) => [b.id, b.lon]), ["asc", c.angles.asc], ["mc", c.angles.mc]]);
  if (!FIND_BODIES.every((b) => Number.isFinite(lon[b]))) return null;
  const house = Object.fromEntries(pl.map((b) => [b.id, b.house]));
  const asp = (c.aspects || []).filter((x) => TRIP_PLANETS.includes(x.a) && TRIP_PLANETS.includes(x.b) && HARD.includes(x.type))
    .map((x) => [x.a, x.b, x.type, Math.round(x.orb * 100) / 100]);
  const reach = Object.fromEntries((c.orbs_v === ORBS_VERSION ? c.house_reach || [] : [])
    .filter((r) => TRIP_PLANETS.includes(r.id)).map((r) => [r.id, [r.also, r.kind]]));
  const cusps = Array.isArray(c.houses?.cusps) && c.houses.cusps.length === 12 ? c.houses.cusps.map((x) => Math.round(x * 1e4) / 1e4) : null;
  const all = (c.aspects || []).filter((x) => TRIP_PLANETS.includes(x.a) && TRIP_PLANETS.includes(x.b)).map((x) => [x.a, x.b, x.type, Math.round(x.orb * 100) / 100]);   // todos: para la rueda chica del inicio y para buscar por aspecto
  return { lon, house, asp, all, av: 2, reach, ...(cusps ? { cusps } : {}) };
}
/** Al abrir (o crear) una carta guardada ya está calculada: sus posiciones quedan para la tarjeta y para buscar, sin
 *  otro pedido al servidor. (En la versión pública, antes solo se calculaban con el botón de Mis cartas.) */
function rememberPos(c) {
  try {
    const it = saved.activeId && saved.find(saved.activeId);
    if (!it || !birth || shiftAt || trSig(birth) !== trSig(it)) return;
    const e = posEntry(c);
    if (!e) return;
    find.pos.set(it.id, { sig: trSig(it), csig: cfgSig(), ...e });
    findSave();
  } catch {}
}
/** Calcula las posiciones que faltan (full: "asp", con todos los aspectos; true: también las de las cartas a las que solo les faltan las casas y aspectos). */
async function runFind(full = true) {
  if (find.running) return;
  const todo = saved.items.filter((it) => !(full === "asp" ? aspReady(it) : full ? fullReady(it) : posReady(it)));
  if (!todo.length) return;
  const view = readForm(), csig = cfgSig(), queue = todo.slice(), my = ++find.seq;
  Object.assign(find, { running: true, done: 0, total: todo.length, errs: new Map() });
  paintFindState();
  const worker = async () => {
    while (queue.length && my === find.seq) {
      const it = queue.shift(), sig = trSig(it);
      try {
        const c = await retryBusy(() => compute.chart(partnerBody(it, view)), () => my === find.seq);
        const e = posEntry(c);
        if (!e) throw new Error("Respuesta incompleta.");
        find.pos.set(it.id, { sig, csig, ...e });
      } catch (err) {
        find.errs.set(it.id, err);
      }
      if (my !== find.seq) return;
      find.done++;
      paintFindState();
    }
  };
  await Promise.all([worker(), worker()]);
  if (my !== find.seq) return;
  find.running = false;
  findSave();
  if (page === "home") paintHomeCards();
  paintFindState();
}
function paintFindState() {
  if (page === "charts") renderMyCharts();
}

// -- Mis cartas: todas las cartas, en lista (una tabla que se ordena tocando los títulos) o en grilla. Se buscan por nombre, por
// grupo, por favoritas y por posición: un planeta en un signo, en una casa o en los dos, y un planeta en aspecto duro con otro
// (con los orbes de Configuración).
const MC_PAGE = 100;
const mc = { gEdit: false, posOpen: false, q: "", fav: false, group: "", spill: false, page: 1, order: "az", dir: 1, view: "list",
  // los filtros por posición y por aspecto: `conds`, las condiciones ya puestas; `pos` y `asp`, lo que se está eligiendo en cada
  // solapa (también filtra); `any`: que se cumpla alguna (O) en vez de todas (Y)
  tab: "pos", conds: [], pos: { k: "pos", pl: "", sign: "", house: "" }, asp: { k: "asp", a: "", asp: "", b: "", orb: "" }, any: false };
const newPos = () => ({ k: "pos", pl: "", sign: "", house: "" }), newAsp = () => ({ k: "asp", a: "", asp: "", b: "", orb: "" });
const condOk = (c) => (c.k === "pos" ? c.sign !== "" || c.house !== "" : !!(c.a || c.b || c.asp));
const condKey = (c) => (c.k === "pos" ? [c.pl, c.sign, c.house] : [...(c.a && c.b ? [c.a, c.b].sort() : [c.a || c.b, ""]), c.asp, c.orb]).join("|") + c.k;
/** Las condiciones que valen ahora, sin repetir, con lo que hay que tocar para sacar cada una. */
function mcConds() {
  const seen = new Set();
  return [...mc.conds.map((c, i) => [c, "c" + i]), [mc.pos, "pos"], [mc.asp, "asp"]].filter(([c]) => condOk(c) && !seen.has(condKey(c)) && seen.add(condKey(c)));
}
const clearConds = () => { Object.assign(mc, { conds: [], pos: newPos(), asp: newAsp(), any: false, spill: false, page: 1 }); $("#mcSpill").checked = false; };
// el orden (y para qué lado) y la vista se recuerdan en este navegador. Por signo, van de Aries a Piscis y por grado.
const MC_ORDER_KEY = "carta:mcorder", MC_VIEW_KEY = "carta:mcview";
const MC_ORDERS = ["az", "birth", "recent", "sun", "moon", "asc", "group", "place"];
try {
  const [o, d] = (localStorage.getItem(MC_ORDER_KEY) || "").split(":");
  if (MC_ORDERS.includes(o)) { mc.order = o; mc.dir = d === "-1" ? -1 : 1; }
  if (localStorage.getItem(MC_VIEW_KEY) === "grid") mc.view = "grid";
} catch { /* sin almacenamiento */ }
function setMcOrder(o, dir = 1) {
  Object.assign(mc, { order: o, dir, page: 1 });
  try { localStorage.setItem(MC_ORDER_KEY, `${o}:${dir}`); } catch { /* idem */ }
  renderMyCharts();
}
const bySign = (o) => o === "sun" || o === "moon" || o === "asc";
const NO_GROUP = "\u0000sin";
const fold = (t) => t.toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "");
(() => {
  $("#mcQ").addEventListener("input", (e) => { mc.q = e.target.value; mc.page = 1; renderMyCharts(); });
  $("#mcOrder").addEventListener("change", (e) => setMcOrder(e.target.value));
  $("#mcView").addEventListener("click", (e) => {
    const b = e.target.closest("[data-view]");
    if (!b || b.dataset.view === mc.view) return;
    mc.view = b.dataset.view; mc.page = 1;
    try { localStorage.setItem(MC_VIEW_KEY, mc.view); } catch { /* idem */ }
    renderMyCharts();
  });
  // la lista lleva las columnas que entran: al cruzar uno de esos anchos se vuelve a dibujar
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (page === "charts" && mc.wide !== undefined && mc.wide !== mcWide()) renderMyCharts(); }).observe($("#charts"));
  $("#mcAll").addEventListener("click", () => { Object.assign(mc, { fav: false, group: "", page: 1 }); renderMyCharts(); });
  $("#mcFav").addEventListener("click", () => { mc.fav = !mc.fav; mc.page = 1; renderMyCharts(); });
  $("#mcSpill").addEventListener("change", (e) => { mc.spill = e.target.checked; mc.page = 1; renderMyCharts(); });
  $("#mcNew").addEventListener("click", () => openForm("new"));
  $("#homeNew").addEventListener("click", () => openForm("new"));
  $("#mcGBtn").addEventListener("click", () => setGPop($("#mcGPop").hidden));
  $("#mcGPop").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); setGPop(false, true); } });
  document.addEventListener("pointerdown", (e) => { if (!$("#mcGPop").hidden && !$("#mcGBox").contains(e.target)) setGPop(false); }, true);
  $("#mcPosBtn").addEventListener("click", () => { mc.posOpen = !mc.posOpen; renderMyCharts(); if (mc.posOpen) $(`#mcFilters [data-tab=${mc.tab}]`).focus({ preventScroll: true }); });
  for (const id of ["#mcActiveChips", "#mfChips"]) $(id).addEventListener("click", (e) => {
    const k = e.target.closest("[data-clear]")?.dataset.clear;
    if (!k) return;
    if (k === "fav") mc.fav = false;
    else if (k === "group") mc.group = "";
    else if (k === "q") { mc.q = ""; $("#mcQ").value = ""; }
    else if (k === "pos") mc.pos = newPos();
    else if (k === "asp") mc.asp = newAsp();
    else mc.conds.splice(+k.slice(1), 1);
    mc.page = 1; renderMyCharts();
  });
  const setTab = (t) => { mc.tab = t; renderMyCharts(); $(`#mcFilters [data-tab=${t}]`).focus({ preventScroll: true }); };
  $("#mcFilters .mf-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) setTab(b.dataset.tab); });
  $("#mcFilters .mf-tabs").addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setTab(mc.tab === "pos" ? "asp" : "pos"); } });
  $("#mfYO").addEventListener("click", (e) => { const b = e.target.closest("[data-any]"); if (b) { mc.any = b.dataset.any === "1"; mc.page = 1; renderMyCharts(); } });
  $("#mfHelp").addEventListener("click", () => { const n = $("#mcNote"); n.hidden = !n.hidden; $("#mfHelp").setAttribute("aria-expanded", String(!n.hidden)); });
  $("#mfOrb").addEventListener("change", (e) => { mc.asp.orb = e.target.value; mc.page = 1; renderMyCharts(); });
  $("#mfNowX").addEventListener("click", () => { if (mc.tab === "pos") mc.pos = newPos(); else mc.asp = newAsp(); mc.page = 1; renderMyCharts(); });
  $("#mfClear").addEventListener("click", () => { clearConds(); renderMyCharts(); });
  // «+ Condición»: lo elegido queda puesto y los botones, libres para la que sigue
  $("#mfAdd").addEventListener("click", () => {
    const c = mc[mc.tab];
    if (!condOk(c)) return;
    if (!mc.conds.some((x) => condKey(x) === condKey(c))) mc.conds.push(c);
    if (mc.tab === "pos") mc.pos = newPos(); else mc.asp = newAsp();
    renderMyCharts();
    $(`#mcFilters [data-tab=${mc.tab}]`).focus({ preventScroll: true });
  });
  $("#mfSee").addEventListener("click", () => { mc.posOpen = false; renderMyCharts(); $("#mcPosBtn").focus({ preventScroll: true }); $("#mcPanel").scrollIntoView({ block: "start", behavior: "smooth" }); });
  $("#mcFClose").addEventListener("click", () => { mc.posOpen = false; renderMyCharts(); $("#mcPosBtn").focus({ preventScroll: true }); });
  $("#mcGEdit").addEventListener("click", () => { mc.gEdit = !mc.gEdit; gArm = null; renderMyCharts(); });
  $("#mcCalc").addEventListener("click", () => runFind(mc.needFull ?? true));
  $("#mcClear").addEventListener("click", () => {
    Object.assign(mc, { q: "", fav: false, group: "" });
    clearConds();
    $("#mcQ").value = "";
    renderMyCharts();
  });
})();
const plTxt = (id) => `${mark(id)} ${esc(BODY[id].name)}`;
const signTxt = (lon) => { const s = split(lon); return `<span class="g" aria-hidden="true">${signHTML(s.sign)}</span>${SIGNS[s.sign]} ${s.deg}°${String(s.min).padStart(2, "0")}′`; };
/** ¿La carta cumple las condiciones? Devuelve lo encontrado (para mostrarlo en la tarjeta) o null. */
function posHits(it, conds) {
  const all = conds.map(([c]) => (c.k === "pos" ? placeHits(it, c) : aspHits(it, c)));
  if (mc.any ? !all.some(Boolean) : !all.every(Boolean)) return null;
  return [...new Set(all.filter(Boolean).flat())];
}
/** Un planeta en un signo, en una casa o en los dos. */
function placeHits(it, c) {
  // sin planeta elegido, con signo o casa: cualquier planeta
  // sin planeta, con signo y casa: la cúspide de esa casa en ese signo («Casa II en Piscis»)
  const cusp = !c.pl && c.sign !== "" && c.house !== "";
  const PL = c.pl || (!cusp && (c.sign !== "" || c.house !== "") ? "any" : "");
  // sin hora: no hay Ascendente, Medio Cielo ni casas (sí signos y aspectos entre planetas)
  if (it.notime && (cusp || PL && (PL === "asc" || PL === "mc" || c.house !== ""))) return null;
  const hits = [];
  const P = find.pos.get(it.id);
  if (cusp) {
    const lon = P.cusps?.[+c.house - 1];
    if (!Number.isFinite(lon) || split(lon).sign !== +c.sign) return null;
    hits.push(`Cúspide de la casa ${roman(+c.house)} · ${signTxt(lon)}`);
  }
  // las casas de un planeta: la suya o, con «Cerca de cúspide», también (o solo) la que sigue si está cerca de su cúspide
  const housesOf = (id) => {
    const r = mc.spill ? P.reach?.[id] : null;
    return !r ? [P.house[id]] : r[1] === "pass" ? [r[0]] : [P.house[id], r[0]];
  };
  const houseTxt = (id) => {
    const r = mc.spill ? P.reach?.[id] : null;
    if (!r) return `casa ${roman(P.house[id])}`;
    return r[1] === "pass" ? `casa ${roman(r[0])} (en cúspide, desde la ${roman(P.house[id])})` : `casas ${roman(P.house[id])} y ${roman(r[0])}`;
  };
  if (PL && (c.sign !== "" || c.house !== "")) {
    const angle = PL === "asc" || PL === "mc";
    const bodies = PL === "any" ? TRIP_PLANETS : [PL];
    const ok = bodies.filter((id) => (c.sign === "" || split(P.lon[id]).sign === +c.sign)
      && (c.house === "" || angle || housesOf(id).includes(+c.house)));
    if (!ok.length) return null;
    if (c.sign !== "" || c.house !== "") {
      for (const id of ok) hits.push(`${plTxt(id)} · ${signTxt(P.lon[id])}${P.house?.[id] && !angle ? ` · ${houseTxt(id)}` : ""}`);
    }
  }
  return hits;
}
const HARD_NOW = () => (curCfg?.trips?.asp?.length ? curCfg.trips.asp : ["conjunction", "opposition", "square"]);
/** Un planeta en aspecto con otro, o con cualquiera. Los aspectos salen con los orbes de Configuración; `orb` los achica. */
function aspHits(it, c) {
  const A = c.a || c.b, B = c.a ? c.b : "", types = c.asp ? [c.asp] : HARD_NOW();
  const ok = (find.pos.get(it.id).all || []).filter(([a, b, t, o]) => types.includes(t) && (!A || a === A || b === A) && (!B || a === B || b === B) && (!c.orb || o <= +c.orb));
  if (!ok.length) return null;
  return ok.map(([a, b, t, orb]) => {
    const p = A || a, o = a === p ? b : a, X = ASPECT[t];
    return `${mark(p)}<span class="a-ic ${X.cls}" aria-hidden="true">${X.icon}</span>${mark(o)} ${esc(X.name.toLowerCase())}${A ? "" : ` de ${esc(BODY[p].name)}`} con ${esc(BODY[o].name)} <span class="hc-orb">${fmtOrb(orb)}</span>`;
  });
}
/** Una condición en palabras, con sus símbolos. */
function condHTML(c) {
  if (c.k === "pos") {
    const who = c.pl ? `${mark(c.pl)} ${esc(BODY[c.pl].name)}` : "Cualquier planeta";
    const sg = c.sign !== "" ? `<span class="g el-${ELS[+c.sign % 4]}" aria-hidden="true">${signHTML(+c.sign)}</span> ${SIGNS[+c.sign]}` : "";
    if (!c.pl && sg && c.house) return `Cúspide de la casa ${roman(+c.house)} en ${sg}`;
    return `${who} en ${sg}${c.house ? `${sg ? " · casa" : "casa"} ${roman(+c.house)}` : ""}`;
  }
  const A = c.a || c.b, B = c.a ? c.b : "", X = ASPECT[c.asp];
  return `${A ? `${mark(A)} ${esc(BODY[A].name)}` : "Un planeta"} en ${X ? `<span class="a-ic ${X.cls}" aria-hidden="true">${X.icon}</span> ${X.name.toLowerCase()}` : "aspecto duro"} con ${B ? `${mark(B)} ${esc(BODY[B].name)}` : A ? "cualquiera" : "otro"}${c.orb ? ` · hasta ${c.orb}°` : ""}`;
}
const XSVG = `<svg class="pk-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>`;
const condChips = (list) => list.map(([c, k]) => `<button type="button" class="pk-chip" data-clear="${k}" title="Sacar esta condición"><span class="cond">${condHTML(c)}</span>${XSVG}</button>`).join(`<span class="cond-yo">${mc.any ? "o" : "y"}</span>`);

// La estrella (favorita) y «···», con «Editar» y «Eliminar» (este, con dos toques: el primero pide confirmar).
const PENCIL = `<svg viewBox="0 0 24 24" aria-hidden="true"><g class="ic-pencil"><path d="M4.5 19.5 5.4 15 15.8 4.6a1.8 1.8 0 0 1 2.6 0l1 1a1.8 1.8 0 0 1 0 2.6L9 18.6l-4.5.9Z"/><path d="m14 6.4 3.6 3.6"/></g><g class="ic-quill"><path d="M19.6 4.4a5.6 5.6 0 0 0-7.9 0L6.4 9.7a1.6 1.6 0 0 0-.5 1.2v7.2h7.2a1.6 1.6 0 0 0 1.2-.5l5.3-5.3a5.6 5.6 0 0 0 0-7.9Z"/><path d="M16 8 3 21"/><path d="M17.2 14.3H10"/></g></svg>`;
const TRASH = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6"/></svg>`;
const DOTS = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>`;
const MARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z"/></svg>`;
function listItem(it, { hits = [] } = {}) {
  const wrap = elx("div", { className: "hc-item" }), acts = elx("div", { className: "hc-acts" });
  wrap.dataset.id = it.id;
  acts.append(starBtn(it), moreBtn(it));
  wrap.append(chartCard(it, { hits }), acts);
  return wrap;
}

// el menú «⋮» de las tarjetas: uno solo, que se pone al lado del botón que lo abrió
const cardMenu = { el: null, open: null, it: null, where: "mc", arm: false, timer: 0 };
function openCardMenu(it, btn, where) {
  closeCardMenu(false);
  if (!cardMenu.el) {
    cardMenu.el = elx("div", { className: "cmenu", id: "cardMenu" });
    cardMenu.el.setAttribute("role", "menu");
    cardMenu.el.addEventListener("keydown", (e) => {
      const its = [...cardMenu.el.querySelectorAll("[role=menuitem]")];
      const i = its.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); its[(i + (e.key === "ArrowDown" ? 1 : its.length - 1)) % its.length]?.focus(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeCardMenu(true); }
      else if (e.key === "Tab") closeCardMenu(false);
    });
    document.body.append(cardMenu.el);
  }
  Object.assign(cardMenu, { open: btn, it, where, arm: false });
  btn.setAttribute("aria-expanded", "true");
  paintCardMenu();
  cardMenu.el.hidden = false;
  placeCardMenu();
  cardMenu.el.querySelector("[role=menuitem]")?.focus({ preventScroll: true });
}
function paintCardMenu() {
  const { it, arm } = cardMenu;
  const ed = elx("button", { type: "button", className: "cmenu-i" }, () => { closeCardMenu(false); openForm("edit", it); });
  ed.setAttribute("role", "menuitem");
  ed.innerHTML = `${PENCIL}<span>Editar</span>`;
  const on = isPinned(it.id), fav = elx("button", { type: "button", className: "cmenu-i" }, () => { closeCardMenu(false); setPinned(it.id, !on); });
  fav.setAttribute("role", "menuitem");
  fav.innerHTML = `${MARK}<span>${on ? "Quitar de favoritas" : "Agregar a favoritas"}</span>`;
  const del = elx("button", { type: "button", className: "cmenu-i cmenu-del" });
  del.setAttribute("role", "menuitem");
  del.innerHTML = `${TRASH}<span>${arm ? "¿Eliminar? Tocá de nuevo" : "Eliminar"}</span>`;
  if (arm) del.dataset.arm = "1";
  del.addEventListener("click", async () => {
    clearTimeout(cardMenu.timer);
    if (!cardMenu.arm) {                                   // primer toque: pide confirmar (se desarma a los 6 s)
      cardMenu.arm = true;
      cardMenu.timer = setTimeout(() => { if (cardMenu.open) { cardMenu.arm = false; paintCardMenu(); } }, 6000);
      paintCardMenu();
      cardMenu.el.querySelector(".cmenu-del")?.focus({ preventScroll: true });
      return;
    }
    const where = cardMenu.where;
    closeCardMenu(false);
    try {
      await deleteChart(it.id, { active: saved.activeId, values: readForm() });
      if (where === "home" || page === "home") renderHomeCharts();
    } catch (err) {
      if (page === "charts") $("#mcCount").textContent = `No se pudo eliminar: ${err.message}`;
    }
  });
  cardMenu.el.replaceChildren(ed, ...(page === "charts" && mc.view === "list" && mc.wide === "mini" ? [fav] : []), del);
}
function placeCardMenu() {
  const m = cardMenu.el, b = cardMenu.open;
  if (!m || !b) return;
  const r = b.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w));
  const below = r.bottom + 6 + h < innerHeight - 8;
  m.style.left = `${left + scrollX}px`;
  m.style.top = `${(below ? r.bottom + 6 : r.top - 6 - h) + scrollY}px`;
}
function closeCardMenu(refocus) {
  clearTimeout(cardMenu.timer);
  const b = cardMenu.open;
  if (cardMenu.el) cardMenu.el.hidden = true;
  cardMenu.open = null; cardMenu.arm = false;
  if (b) { b.setAttribute("aria-expanded", "false"); if (refocus && b.isConnected) b.focus({ preventScroll: true }); }
}
document.addEventListener("click", (e) => { if (cardMenu.open && !e.composedPath().includes(cardMenu.el)) closeCardMenu(false); });
addEventListener("resize", () => closeCardMenu(false));
addEventListener("hashchange", () => closeCardMenu(false));
// «Editar» grupos: cada uno con una ✕; el primer toque pide confirmar (dice de cuántas cartas sale), el segundo lo quita.
let gArm = null;              // el grupo armado para quitar (gkey)
let gArmTimer = 0;
const XMARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>`;
function paintGroupEdit(gBox, gCount) {
  const chips = allGroups().map((g) => {
    const k = gkey(g), n = gCount.get(k) || 0, armed = gArm === k;
    const b = elx("button", { type: "button", className: "gchip gdel" });
    b.dataset.g = k;
    if (armed) {
      b.dataset.arm = "1";
      b.append(n ? `¿Quitar «${g}» de ${n} ${n === 1 ? "carta" : "cartas"}?` : `¿Quitar «${g}»?`);
      b.setAttribute("aria-label", `${b.textContent} Tocá de nuevo para confirmar`);
    } else {
      b.append(elx("span", { className: "gdot", ariaHidden: "true" }), g);
      b.style.setProperty("--gh", groupHue(g));
      if (n) b.append(elx("span", { className: "gn", textContent: String(n) }));
      b.insertAdjacentHTML("beforeend", XMARK);
      b.setAttribute("aria-label", `Quitar el grupo ${g}`);
    }
    b.addEventListener("click", async () => {
      clearTimeout(gArmTimer);
      if (gArm !== k) {
        gArm = k;
        gArmTimer = setTimeout(() => { gArm = null; if (page === "charts") renderMyCharts(); }, 6000);
        renderMyCharts();
        const armed = $(`#mcGroups .gdel[data-arm="1"]`);
        armed?.focus({ preventScroll: true });
        armed?.scrollIntoView({ block: "nearest", inline: "nearest" });
        return;
      }
      gArm = null;
      b.disabled = true;
      try { await removeGroup(g); }
      catch (err) { $("#mcCount").textContent = `No se pudo quitar el grupo: ${err.message}`; renderMyCharts(); }
      $("#mcGEdit")?.focus({ preventScroll: true });
    });
    return b;
  });
  const off = curCfg?.groupsOff || [];
  const back = off.length ? [elx("button", { type: "button", className: "gchip gback", textContent: `Volver a poner ${off.join(", ")}`, title: "Los grupos de fábrica que quitaste" }, () => { setGroupsOff([]); })] : [];
  gBox.replaceChildren(...chips, ...back);
  if (!chips.length && !back.length) gBox.append(elx("span", { className: "gnone", textContent: "No hay grupos." }));
}
// -- los filtros por posición (Mis cartas y la Galería): filas de botones con símbolos. Tocar uno lo elige; tocar el
// elegido lo suelta. Sin planeta y con signo o casa, vale cualquier planeta.
function pkRow(box, items, cur, none, pick) {
  box.style.setProperty("--n", items.length);
  box.innerHTML = items.map(([v, html, label, off]) => `<button type="button" class="pk" data-v="${esc(v)}" aria-pressed="${v === cur}" aria-label="${esc(label)}" title="${esc(label)}"${off ? " disabled" : ""}>${html}</button>`).join("");
  box.onclick = (e) => {
    const b = e.target.closest("button[data-v]");
    if (!b || b.disabled) return;
    const v = b.dataset.v, id = box.id;
    pick(v === cur ? none : v);
    document.querySelector(`#${id} [data-v="${v}"]`)?.focus({ preventScroll: true });       // (la fila se vuelve a dibujar)
  };
}
const pkPlanets = (extra = []) => [...TRIP_PLANETS, ...extra].map((id) => [id,
  id === "asc" || id === "mc" ? `<span class="pk-t">${BODY[id].tag}</span>` : badge(id, "s"), BODY[id].name]);
const pkSigns = () => SIGNS.map((n, i) => [String(i), `<span class="g el-${ELS[i % 4]}" aria-hidden="true">${signHTML(i)}</span>`, n]);
const pkHouses = (off = false) => Array.from({ length: 12 }, (_, i) => [String(i + 1), roman(i + 1), `Casa ${roman(i + 1)}`, off]);
const PK_ASP = ["square", "opposition", "conjunction"];
const pkAsps = (types = PK_ASP) => types.map((t) => [t, `<span class="a-ic ${ASPECT[t].cls}" aria-hidden="true">${ASPECT[t].icon}</span><span class="pk-al">${ASPECT[t].name}</span>`, ASPECT[t].name]);
/** «Filtros activos»: un chip por búsqueda (posición y aspecto); f con "" para «cualquiera». Tocar uno lo saca. */
function pkChipsHTML(f, hardWord, aspAlone = false, cuspOk = false) {
  const out = [];
  const g = (id) => id === "asc" || id === "mc" ? `<span class="pk-t">${BODY[id].tag}</span>` : `<span class="g" aria-hidden="true">${glyphHTML(id)}</span>`;
  const sg = (i) => `<span class="g" aria-hidden="true">${signHTML(+i)}</span>`;
  const x = `<svg class="pk-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>`;
  if (cuspOk && !f.pl && f.sign !== "" && f.house) {        // (Mis cartas) sin planeta: la cúspide de la casa en ese signo
    const txt = `Casa ${roman(+f.house)} en ${SIGNS[+f.sign]} (cúspide)`;
    out.push(`<button type="button" class="pk-chip" data-clear="pos" aria-label="Quitar: ${esc(txt)}">Casa ${roman(+f.house)} en ${sg(f.sign)} <span class="pk-w">(cúspide)</span>${x}</button>`);
  } else if (f.sign !== "" || f.house) {
    const who = f.pl ? g(f.pl) : "Cualquier planeta";
    const txt = `${f.pl ? BODY[f.pl].name : "Cualquier planeta"}${f.sign !== "" ? ` en ${SIGNS[+f.sign]}` : ""}${f.house ? `${f.sign !== "" ? "," : " en"} casa ${roman(+f.house)}` : ""}`;
    out.push(`<button type="button" class="pk-chip" data-clear="pos" aria-label="Quitar: ${esc(txt)}">${who}${f.sign !== "" ? ` en ${sg(f.sign)}` : ""}${f.house ? `${f.sign !== "" ? " ·" : " en"} Casa ${roman(+f.house)}` : ""}${x}</button>`);
  } else if (f.pl) {
    out.push(`<button type="button" class="pk-chip pk-chip-wait" data-clear="pos" aria-label="Quitar: ${esc(BODY[f.pl].name)}">${g(f.pl)} <span>elegí un signo o una casa</span>${x}</button>`);
  }
  const A = f.a || f.b, B = f.a ? f.b : "";
  if (A || f.asp) {
    const ic = f.asp ? `<span class="a-ic ${ASPECT[f.asp].cls}" aria-hidden="true">${ASPECT[f.asp].icon}</span>` : `<span class="pk-w">${hardWord}</span>`;
    const txt = `${A ? BODY[A].name : "Un planeta"} ${f.asp ? ASPECT[f.asp].name.toLowerCase() : hardWord} ${B ? `con ${BODY[B].name}` : "con cualquiera"}`;
    out.push(A
      ? `<button type="button" class="pk-chip" data-clear="asp" aria-label="Quitar: ${esc(txt)}">${g(A)}${ic}${B ? g(B) : `<span class="pk-w">cualquiera</span>`}${x}</button>`
      : aspAlone      // (la galería busca también solo por el tipo de aspecto, entre cualquier par de planetas)
        ? `<button type="button" class="pk-chip" data-clear="asp" aria-label="Quitar: ${esc(ASPECT[f.asp].name)}">${ic} <span class="pk-w">${esc(ASPECT[f.asp].name.toLowerCase())}, cualquier par</span>${x}</button>`
        : `<button type="button" class="pk-chip pk-chip-wait" data-clear="asp" aria-label="Quitar: ${esc(ASPECT[f.asp].name)}">${ic} <span>elegí un planeta</span>${x}</button>`);
  }
  return out.join("");
}
const MC_ASP = ["conjunction", "square", "opposition", "trine", "sextile", "quincunx"];
/** El panel de filtros: la solapa, los botones, lo elegido en palabras y las condiciones ya puestas. */
function paintMcFilters(conds) {
  const { pos, asp, tab } = mc, set = (c, k) => (v) => { c[k] = v; mc.page = 1; renderMyCharts(); };
  const angle = pos.pl === "asc" || pos.pl === "mc";       // el Ascendente y el Medio Cielo siempre están en la I y la X: sin casa
  if (angle) pos.house = "";
  if (asp.a && asp.b === asp.a) asp.b = "";
  $("#mcSpill").disabled = angle || !conds.some(([c]) => c.k === "pos" && c.house && !(!c.pl && c.sign !== ""));
  document.querySelectorAll("#mcFilters [data-tab]").forEach((b) => { const on = b.dataset.tab === tab; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
  $("#mfPos").hidden = tab !== "pos"; $("#mfAsp").hidden = tab !== "asp";
  pkRow($("#mcPl"), pkPlanets(["asc", "mc"]), pos.pl, "", set(pos, "pl"));
  pkRow($("#mcSign"), pkSigns(), pos.sign, "", set(pos, "sign"));
  pkRow($("#mcHouse"), pkHouses(angle), pos.house, "", set(pos, "house"));
  pkRow($("#mcA"), pkPlanets(), asp.a, "", set(asp, "a"));
  pkRow($("#mcAsp"), pkAsps(MC_ASP), asp.asp, "", set(asp, "asp"));
  pkRow($("#mcB"), pkPlanets().map((x) => [...x, x[0] === asp.a]), asp.b, "", set(asp, "b"));
  const c = mc[tab], ok = condOk(c), rest = conds.filter(([, k]) => k !== tab);
  $("#mfNow").classList.toggle("on", ok);
  $("#mfNowTxt").innerHTML = ok ? condHTML(c) : c.pl ? `${mark(c.pl)} ${esc(BODY[c.pl].name)}: elegí un signo${angle ? "" : " o una casa"}` : tab === "pos" ? "Elegí un planeta, un signo o una casa" : "Elegí un planeta o un aspecto";
  $("#mfNowX").hidden = !ok && !c.pl;
  $("#mfOrbBox").hidden = tab !== "asp" || !ok; $("#mfOrb").value = asp.orb;
  $("#mfAdd").disabled = !ok;
  $("#mfClear").disabled = !conds.length && !pos.pl;
  $("#mfConds").hidden = !rest.length;
  $("#mfChips").innerHTML = condChips(rest);
  $("#mfYO").hidden = conds.length < 2;
  document.querySelectorAll("#mfYO button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.any === "1") === mc.any)));
  $("#mcPosN").hidden = !conds.length; $("#mcPosN").textContent = conds.length;
}
function setGPop(open, focusBtn = false) {
  const p = $("#mcGPop");
  if (p.hidden === !open) return;
  p.hidden = !open;
  $("#mcGBtn").setAttribute("aria-expanded", String(open));
  if (!open && mc.gEdit) { mc.gEdit = false; gArm = null; renderMyCharts(); }
  if (open) (p.querySelector("[aria-pressed=true]") || p.querySelector("button"))?.focus({ preventScroll: true });
  else if (focusBtn) $("#mcGBtn").focus({ preventScroll: true });
}
// cuántas columnas entran: todas; sin grupo ni lugar (iPad parado); o el nombre y los tres símbolos (celular)
const mcWide = () => { const w = $("#charts").clientWidth; return w >= 940 ? "full" : w >= 600 ? "mid" : "mini"; };
/** Las cartas ordenadas y, si el orden es por signo o por grupo, el rótulo de cada una (para los separadores). */
function sortMyCharts(all) {
  const az = (a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }), d = mc.dir, o = mc.order;
  if (o === "recent") { const r = byRecent(all); return { items: d > 0 ? r : r.reverse(), headOf: null }; }
  if (bySign(o)) {
    const lon = (it) => (posReady(it) && !(o === "asc" && it.notime) ? find.pos.get(it.id).lon[o] : null);      // lo que falta, siempre al final
    const items = [...all].sort((a, b) => { const x = lon(a), y = lon(b); return x === null || y === null ? (x === null) - (y === null) || az(a, b) : (x - y) * d || az(a, b); });
    return { items, headOf: (it) => { const x = lon(it); return x === null ? (o === "asc" && it.notime ? "Sin hora" : "Sin calcular") : Math.floor(x / 30) % 12; } };
  }
  const first = (it) => it.groups?.[0] || "", town = (it) => (it.place || "").split(",")[0];
  const text = (f) => (a, b) => { const x = f(a), y = f(b); return !x || !y ? !x - !y || az(a, b) : x.localeCompare(y, "es", { sensitivity: "base" }) * d || az(a, b); };
  const items = [...all].sort(o === "birth" ? (a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`) * d || az(a, b)
    : o === "group" ? text(first) : o === "place" ? text(town) : (a, b) => az(a, b) * d);
  return { items, headOf: o === "group" ? (it) => first(it) || "Sin grupo" : null };
}
const headHTML = (h, n) => (typeof h === "number" ? `<span class="g el-${ELS[h % 4]}" aria-hidden="true">${signHTML(h)}</span>${SIGNS[h]}` : esc(h)) + ` <span class="mt-n">· ${n}</span>`;
/** La lista: una tabla con los títulos fijos arriba. `size`: qué columnas lleva (mcWide). */
function chartTable(shown, hitsOf, headOf, count, size) {
  const full = size === "full", mini = size === "mini";
  const t = elx("table", { className: `mt mt-${size}` }), head = elx("thead"), body = elx("tbody"), hr = elx("tr");
  const COLS = [["", ""], ["az", "Nombre"], ["group", "Grupo"], ["birth", "Nacimiento"], ["place", "Lugar"], ["sun", "Sol"], ["moon", "Luna"], ["asc", full ? "Ascendente" : "Asc"], ["", ""]]
    .filter(([o], i) => full || (o !== "group" && o !== "place" && !(mini && (o === "birth" || i === 0))));
  for (const [o, label] of COLS) {
    const th = elx("th", { scope: "col" });
    if (o) {
      const on = mc.order === o;
      const b = elx("button", { type: "button", className: "mt-sort", ariaLabel: `Ordenar por ${o === "asc" ? "Ascendente" : label}`, title: on ? "Dar vuelta el orden" : `Ordenar por ${label}` }, () => { setMcOrder(o, on ? -mc.dir : 1); document.querySelector(`.mt-sort[data-o="${o}"]`)?.focus({ preventScroll: true }); });
      b.dataset.o = o;
      b.innerHTML = `${o === "sun" || o === "moon" ? mark(o) : ""}<span${mini && (o === "sun" || o === "moon") ? ` class="sr"` : ""}>${label}</span><svg class="mt-ar" viewBox="0 0 24 24" aria-hidden="true"><path d="${on && mc.dir < 0 ? "M12 5v14M6.5 13.5 12 19l5.5-5.5" : "M12 19V5M6.5 10.5 12 5l5.5 5.5"}"/></svg>`;
      th.append(b);
      th.setAttribute("aria-sort", on ? (mc.dir > 0 ? "ascending" : "descending") : "none");
    } else th.innerHTML = `<span class="sr">${!mini && !hr.childElementCount ? "Favorita" : "Acciones"}</span>`;
    hr.append(th);
  }
  head.append(hr);
  let prev;
  for (const it of shown) {
    if (headOf) {
      const h = headOf(it);
      if (h !== prev) { const tr = elx("tr", { className: "mt-sep" }), th = elx("th", { colSpan: COLS.length, scope: "colgroup" }); th.innerHTML = headHTML(h, count.get(h)); tr.append(th); body.append(tr); prev = h; }
    }
    const tr = elx("tr", { className: "mt-row" }, (e) => { if (!e.target.closest("button") && !getSelection()?.toString()) openSaved(it); });
    tr.dataset.id = it.id;
    const td = (cls, ...kids) => { const c = elx("td", { className: cls }); c.append(...kids); tr.append(c); return c; };
    if (!mini) td("mt-star", starBtn(it));
    const nm = td("mt-nm", elx("button", { type: "button", className: "mt-open", textContent: it.name, title: `Abrir la carta de ${it.name}` }, () => openSaved(it)));
    if (full && hitsOf.has(it.id)) nm.append(hitsBox(hitsOf.get(it.id)));
    if (!full && it.groups?.length) {                    // sin la columna Grupo: un punto con su color adelante del nombre
      const dot = elx("span", { className: "gdot", title: it.groups.join(" · ") });
      dot.style.setProperty("--gh", groupHue(it.groups[0]));
      dot.append(elx("span", { className: "sr", textContent: it.groups.join(", ") }));
      nm.prepend(dot);
    }
    if (mini && isPinned(it.id)) nm.append(elx("span", { className: "mt-fav", innerHTML: MARK, title: "Favorita" }));
    if (full) td("mt-g", ...(it.groups || []).map((g) => { const x = elx("span", { className: "mt-gr", textContent: g }); x.style.setProperty("--gh", groupHue(g)); return x; }));
    if (!mini) td("mt-num", [dmyOf(it.date), it.notime ? "sin hora" : String(it.time || "").slice(0, 5)].filter(Boolean).join(" · "));
    if (full) td("mt-pl", (it.place || "").split(",")[0]);
    const pos = posReady(it) ? find.pos.get(it.id).lon : null;
    for (const id of ["sun", "moon", "asc"]) {
      const c = td("mt-sg");
      if (!pos || (id === "asc" && it.notime)) { c.innerHTML = `<span class="mt-na" title="${pos ? "Sin hora de nacimiento: no se conoce el Ascendente" : "Todavía no se calculó"}">—</span>`; continue; }
      const x = split(pos[id]);
      c.title = `${x.deg}°${String(x.min).padStart(2, "0")}′ de ${SIGNS[x.sign]}`;
      c.innerHTML = `<span class="g el-${ELS[x.sign % 4]}" aria-hidden="true">${signHTML(x.sign)}</span>${mini ? `<span class="sr">${SIGNS[x.sign]}</span>` : SIGNS[x.sign]}`;
    }
    const ed = elx("button", { type: "button", className: "hr-b mt-ed", title: "Editar los datos" }, () => openForm("edit", it));
    ed.innerHTML = PENCIL; ed.setAttribute("aria-label", `Editar ${it.name}`);
    const box = elx("div", { className: "mt-acts" });
    box.append(...(full ? [ed] : []), moreBtn(it));
    td("mt-act", box);
    body.append(tr);
    if (!full && hitsOf.has(it.id)) {                    // lo que encontró la búsqueda, en su propio renglón
      const th = elx("tr", { className: "mt-hit" }), c = elx("td", { colSpan: COLS.length });
      c.append(hitsBox(hitsOf.get(it.id))); th.append(c); body.append(th);
    }
  }
  t.append(head, body);
  return t;
}
function renderMyCharts() {
  const { items, headOf } = sortMyCharts(saved.items);
  $("#chartsSub").textContent = items.length ? `${items.length} ${items.length === 1 ? "carta guardada" : "cartas guardadas"}` : "";
  $("#navChartsN").textContent = items.length ? String(items.length) : "";
  if (cardMenu.open && !cardMenu.open.isConnected) closeCardMenu(false);
  // por grupo: aparece cuando alguna carta tiene grupo
  const gCount = new Map();
  let noGroup = 0;
  for (const it of items) {
    if (!it.groups?.length) noGroup++;
    for (const g of it.groups || []) gCount.set(gkey(g), (gCount.get(gkey(g)) || 0) + 1);
  }
  if (mc.group && (mc.group === NO_GROUP ? !noGroup : !gCount.has(mc.group))) mc.group = "";
  const gBox = $("#mcGroups");
  $("#mcGBox").hidden = !gCount.size && !mc.gEdit;
  const gName = mc.group === NO_GROUP ? "Sin grupo" : mc.group ? allGroups().find((g) => gkey(g) === mc.group) || "" : "";
  $("#mcGCur").textContent = gName || "Grupos";
  const press = (id, on) => $(id).setAttribute("aria-pressed", String(on));
  press("#mcAll", !mc.fav && !mc.group); press("#mcFav", mc.fav);
  $("#mcGBtn").classList.toggle("on", !!mc.group);
  $("#mcGEdit").textContent = mc.gEdit ? "Listo" : "Editar grupos";
  document.querySelectorAll("#mcView button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === mc.view)));
  $("#mcOrder").value = mc.order;
  if (mc.gEdit) { paintGroupEdit(gBox, gCount); }
  else {
  const gBtn = (key, label, n) => {
    const b = elx("button", { type: "button", className: "gchip", disabled: key !== "" && !n }, () => { mc.group = mc.group === key ? "" : key; mc.page = 1; setGPop(false, true); renderMyCharts(); });
    if (key && key !== NO_GROUP) { b.style.setProperty("--gh", groupHue(label)); b.append(elx("span", { className: "gdot", ariaHidden: "true" })); }
    b.append(label);
    if (n) b.append(elx("span", { className: "gn", textContent: String(n) }));
    b.setAttribute("aria-pressed", String(mc.group === key));
    return b;
  };
  gBox.replaceChildren(gBtn("", "Todos los grupos", 0),
    ...allGroups().map((g) => gBtn(gkey(g), g, gCount.get(gkey(g)) || 0)),
    ...(noGroup && noGroup < items.length ? [gBtn(NO_GROUP, "Sin grupo", noGroup)] : []));
  }
  $("#mcPanel").hidden = !items.length;
  $("#mcFilters").hidden = !items.length || !mc.posOpen;
  $("#mcPosBtn").setAttribute("aria-expanded", String(!!mc.posOpen && !!items.length));
  const conds = mcConds(), posOn = conds.length > 0;
  paintMcFilters(conds);
  const needFull = mc.needFull = conds.some(([c]) => c.k === "asp") ? "asp" : conds.some(([c]) => c.house !== "");
  const ready = needFull === "asp" ? aspReady : needFull ? fullReady : posReady;
  const missing = posOn || bySign(mc.order) ? items.filter((it) => !ready(it)) : [];
  const failed = missing.filter((it) => find.errs.has(it.id));
  if (missing.length && !find.running && !failed.length && !isPublic()) runFind(needFull);
  const calc = $("#mcCalc");
  calc.hidden = find.running || !missing.length;
  calc.textContent = failed.length ? "Reintentar" : `Calcular posiciones (${missing.length} ${missing.length === 1 ? "carta" : "cartas"})`;
  $("#mcProg").textContent = find.running ? `Calculando posiciones: ${find.done} de ${find.total}` : "";
  $("#mcNote").textContent = "Tocá un botón para elegirlo y de nuevo para soltarlo; la lista se filtra sola. Con «+ Condición» lo elegido queda puesto y podés buscar otra cosa a la vez: con Y se tienen que cumplir todas; con O, alguna. " +
    "Sin planeta, el signo o la casa valen para cualquiera; signo y casa juntos buscan la cúspide («Casa II en Piscis»). Los aspectos usan los orbes de Configuración, y acá se pueden achicar; sin elegir cuál, valen los duros de los viajes de planetas." +
    (isPublic() ? " Cada carta se calcula una vez: los datos de nacimiento se envían al servidor solo para eso; las posiciones quedan en este navegador." : "");
  const anyFilter = !!(mc.q.trim() || mc.fav || mc.group || posOn);
  $("#mcPosBtn").classList.toggle("on", posOn);
  // con el panel abierto, las condiciones se ven ahí
  $("#mcActive").hidden = !anyFilter || !items.length || (mc.posOpen && !(mc.q.trim() || mc.fav || mc.group));
  const chip = (k, label, hue) => `<button type="button" class="pk-chip" data-clear="${k}" aria-label="Quitar: ${esc(label)}">${hue === undefined ? "" : `<span class="gdot" style="--gh:${hue}" aria-hidden="true"></span>`}${esc(label)}<svg class="pk-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button>`;
  $("#mcActiveChips").innerHTML = (mc.q.trim() ? chip("q", `«${mc.q.trim()}»`) : "") + (mc.fav ? chip("fav", "Favoritas") : "") + (mc.group ? chip("group", gName, mc.group === NO_GROUP ? undefined : groupHue(gName)) : "") + (mc.posOpen ? "" : condChips(conds));

  // filtrar
  const q = fold(mc.q.trim());
  let list = items.filter((it) => (!q || fold(it.name).includes(q)) && (!mc.fav || isPinned(it.id)) &&
    (!mc.group || (mc.group === NO_GROUP ? !it.groups?.length : (it.groups || []).some((g) => gkey(g) === mc.group))));
  const hitsOf = new Map();
  if (posOn) {
    list = list.filter((it) => {
      if (!ready(it)) return false;
      const h = posHits(it, conds);
      if (h) hitsOf.set(it.id, h);
      return !!h;
    });
  }
  const pages = Math.max(1, Math.ceil(list.length / MC_PAGE));
  mc.page = Math.min(Math.max(1, mc.page), pages);
  const shown = list.slice((mc.page - 1) * MC_PAGE, mc.page * MC_PAGE);
  // con filtros, cuántas cumplen; la fila de la cuenta queda solo para los avisos (ninguna cumple, faltan calcular, no se pudo)
  $("#mfSee").innerHTML = `${posOn && missing.length === items.length ? "Ver las cartas" : `Ver ${list.length} ${list.length === 1 ? "carta" : "cartas"}`} <span aria-hidden="true">→</span>`;
  $("#mcStat").innerHTML = `<b>${list.length}</b> de ${items.length}`;
  const count = $("#mcCount");
  const msgs = [];
  if (!items.length) msgs.push("Todavía no guardaste ninguna carta.");
  else if (!list.length) msgs.push(posOn && missing.length === items.length ? "Para buscar por posición hace falta calcular las posiciones." : mc.fav && !pinIds.length ? "Todavía no hay favoritas. Tocá la estrella de una carta y queda acá." : "Ninguna carta cumple la búsqueda.");
  if (items.length && missing.length && !find.running) msgs.push(`Faltan calcular ${missing.length} ${missing.length === 1 ? "carta" : "cartas"}.${isPublic() ? " Los datos de nacimiento se envían al servidor solo para eso." : ""}`);
  count.textContent = msgs.join(" ");
  const from = (mc.page - 1) * MC_PAGE + 1, to = Math.min(list.length, mc.page * MC_PAGE);
  $("#mcPageBar").hidden = pages < 2;
  $("#mcPageInfo").innerHTML = pages > 1 ? `Página <b>${mc.page}</b> de <b>${pages}</b> · mostrando ${from}–${to} de ${list.length} ${list.length === 1 ? "carta" : "cartas"}` : "";
  const cnt = new Map();
  if (headOf) for (const it of list) cnt.set(headOf(it), (cnt.get(headOf(it)) || 0) + 1);
  const wide = mc.wide = mcWide(), box = $("#mcList");
  if (!shown.length) box.replaceChildren();
  else if (mc.view === "list") box.replaceChildren(chartTable(shown, hitsOf, headOf, cnt, wide));
  else {
    const parts = [];
    let prev, cur = null;
    for (const it of shown) {
      const h = headOf ? headOf(it) : "";
      if (!cur || h !== prev) {
        if (headOf) { const t = elx("h3", { className: "mc-sep" }); t.innerHTML = headHTML(h, cnt.get(h)); parts.push(t); }
        parts.push(cur = elx("div", { className: "hc-cards mc-list" })); prev = h;
      }
      cur.append(listItem(it, { hits: hitsOf.get(it.id) || [] }));
    }
    box.replaceChildren(...parts);
  }
  // en la versión local las posiciones (Sol, Luna y Ascendente de las tarjetas) se calculan solas
  if (!isPublic() && !find.running && shown.some((it) => !posReady(it) && !find.errs.has(it.id))) runFind(false);
  if (failed.length && !find.running) {
    count.textContent += `${count.textContent ? " " : ""}No se pudo calcular ${failed.map((it) => it.name).join(", ")}${[...find.errs.values()].some((e) => e instanceof TypeError) ? " (sin conexión con el servidor)" : ""}.`;
  }
  // páginas: ‹ 1 2 … 9 ›
  const nav = $("#mcPages");
  if (pages >= 2) {
    const nums = [...new Set([1, mc.page - 1, mc.page, mc.page + 1, pages].filter((n) => n >= 1 && n <= pages))].sort((a, b) => a - b);
    const btn = (label, n, cur = false, aria = "") => {
      const b = elx("button", { type: "button", textContent: label, disabled: n < 1 || n > pages || cur }, () => { mc.page = n; renderMyCharts(); $("#charts").scrollIntoView({ block: "start" }); });
      if (cur) b.setAttribute("aria-current", "page");
      if (aria) b.setAttribute("aria-label", aria);
      return b;
    };
    const parts = [btn("‹", mc.page - 1, false, "Página anterior")];
    nums.forEach((n, i) => {
      if (i && n - nums[i - 1] > 1) parts.push(elx("span", { className: "mc-gap", textContent: "…" }));
      parts.push(btn(String(n), n, n === mc.page, `Página ${n}`));
    });
    parts.push(btn("›", mc.page + 1, false, "Página siguiente"));
    nav.replaceChildren(...parts);
  } else nav.replaceChildren();
}

// -- calendario lunar
function paintHemi() {
  document.querySelectorAll("#hemi button").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.h === "s") === moon.south));
}
let lunarData = null;
function paintMonth(data) {
  lunarData = data;
  $("#mPhases").innerHTML = phasesHTML(data, moon.south);
  $("#mGrid").innerHTML = calendarHTML(data, moon.south, todayIn(moonTz()));
}

async function showLunar(y, m) {
  const tz = moonTz();
  if (!y || !m || m < 1 || m > 12 || y < 1800 || y > 2400) [y, m] = todayIn(tz).slice(0, 7).split("-").map(Number);
  moon.cal = { y, m };
  paintHemi();
  $("#mTitle").textContent = cap(monthTitle(y, m));
  $("#lunarSub").textContent = `Fase y signo de la Luna día por día · horas de ${tz}`;
  $("#mPrev").disabled = y === 1800 && m === 1;
  $("#mNext").disabled = y === 2400 && m === 12;
  $("#mErr").hidden = true;
  const key = `${tz}|${y}-${m}`;
  const grid = $("#mGrid");
  const my = ++moon.calSeq;
  let data = moon.months.get(key);
  if (!data) {
    grid.setAttribute("aria-busy", "true");
    $("#mPhases").replaceChildren();
    grid.innerHTML = `<p class="muted pad">Calculando…</p>`;
    try {
      data = await compute.moonMonth(y, m, tz);
    } catch (e) {
      if (my !== moon.calSeq) return;
      grid.setAttribute("aria-busy", "false");
      grid.replaceChildren();
      const err = $("#mErr");
      err.hidden = false;
      err.replaceChildren(
        Object.assign(document.createElement("strong"), { textContent: e instanceof TypeError ? "No se pudo conectar con el servidor" : "No se pudo calcular el mes" }),
        document.createTextNode(e instanceof TypeError ? "Probá de nuevo en unos segundos." : e.message),
      );
      return;
    }
    if (my !== moon.calSeq) return;
    if (moon.months.size > 36) moon.months.clear();
    moon.months.set(key, data);
  }
  grid.setAttribute("aria-busy", "false");
  paintMonth(data);
}

/** Cambiar de mes no suma pasos al historial: «atrás» sigue volviendo al inicio. */
function lunarTo(y, m, isToday = false) {
  history.replaceState(null, "", isToday ? "#luna" : `#luna/${y}-${m}`);
  showLunar(y, m);
}
function stepMonth(d) {
  const { y, m } = moon.cal;
  const t = y * 12 + (m - 1) + d;
  lunarTo(Math.floor(t / 12), (t % 12) + 1);
}
$("#mPrev").addEventListener("click", () => stepMonth(-1));
$("#mNext").addEventListener("click", () => stepMonth(1));
$("#mToday").addEventListener("click", () => lunarTo(0, 0, true));
document.querySelectorAll("#hemi button").forEach((b) => b.addEventListener("click", () => {
  const south = b.dataset.h === "s";
  if (south === moon.south) return;
  moon.south = south;
  try { localStorage.setItem("carta:hemi", south ? "s" : "n"); } catch {}
  paintHemi();
  if (page === "lunar") { const d = moon.months.get(`${moonTz()}|${moon.cal.y}-${moon.cal.m}`); if (d) paintMonth(d); }
  if (page === "home" && moon.now) renderHome();
}));

// ---------- arranque ------------------------------------------------------
async function init() {
  await config();
  setupBackup();
  if (isPublic()) setupPublic();
  else {
    try { const m = await import("./defaults-local.js"); LOCAL_DEFAULTS = m.DEFAULTS; PUBLIC_URL = m.PUBLIC_URL || ""; }
    catch { /* sin archivo: formulario vacío */ }
  }
  const last = recall();
  fillForm(last);
  const view = recallView();
  if (["natal", "transit", "syn"].includes(view.mode)) mode = view.mode;
  partnerId = view.partner || null;
  try {
    const [places, tzs] = await Promise.all([
      fetch("places.json").then((r) => r.json()),
      fetch("/api/timezones").then((r) => r.json()),
      saved.refresh(),
    ]);
    PLACES = places;
    $("#tzs").replaceChildren(...tzs.map((z) => Object.assign(document.createElement("option"), { value: z })));
  } catch (err) {
    chartStarted = true;
    setPage({ page: "chart" });
    showError(err instanceof TypeError ? err : new TypeError("offline"));
    return;
  }
  if (last.active && saved.find(last.active)) saved.setActive(last.active);
  syncSaveButtons();
  syncPartners();
  paintMode();
  setupSync();
  syncReady = initSync(syncHost);                 // de fondo: nada de lo de abajo la espera
  route();                                        // sin # abre el inicio; #carta, la carta de antes
}
init();
// la barrita de arriba: aparece si algún pedido al servidor tarda más de un instante
{
  let t = 0;
  addEventListener("carta:net", (e) => {
    clearTimeout(t);
    if (e.detail > 0) t = setTimeout(() => { $("#busyBar").hidden = false; }, 200);
    else $("#busyBar").hidden = true;
  });
}
// el símbolo de Plutón (⯓) viene en una letra propia (fonts/pluto.woff2): se carga apenas abre la app y, cuando llega, el
// editor de notas se vuelve a dibujar (Safari en el iPad no repinta solo un <textarea> que ya mostraba el ⯓ sin su letra)
document.fonts?.load('16px "Pluton"', "\u2BD3").then(() => {
  const t = $("#noteEdText");
  if (!t) return;
  t.style.fontFamily = "serif"; void t.offsetWidth; t.style.fontFamily = "";
}).catch(() => {});
