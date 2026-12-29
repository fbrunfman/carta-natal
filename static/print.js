// Imprimir: «Imprimir» abre la vista previa, con las hojas como van a salir y, al costado, qué va, en qué orden, el tamaño
// del mandala, el color y los detalles. Lo elegido se recuerda por vista (natal, tránsitos, sinastría) y Ctrl/Cmd + P
// imprime eso mismo.
//
// Cómo está hecho: las hojas (.psheet, de 210 × 297 mm) se arman copiando la rueda y las tablas de la carta, y se reparten
// acá, midiendo. Se arman en un iframe con las mismas hojas de estilo, donde las reglas de impresión valen en pantalla
// (freeze): por eso lo que se ve es lo que sale. Al imprimir, esas mismas hojas se copian a la página y lo demás se oculta.
// Si el iframe todavía no estuviera listo, imprime la página como puede con el @media print de siempre (data-print).
const KEY = "carta:print";

// Las partes de cada vista: [id del panel sin «panel-», nombre]. «wheel» es el mandala.
const PARTS = {
  natal: [["wheel", "Mandala"], ["pos", "Posiciones"], ["casas", "Casas"], ["stair", "Matriz de aspectos"], ["elem", "Elementos"], ["asp", "Aspectos"]],
  transit: [["wheel", "Mandala"], ["tpos", "Tránsitos"], ["grid", "Matriz de aspectos"], ["asp", "Aspectos"]],
  syn: [["wheel", "Mandala"], ["over", "Superposición"], ["grid", "Matriz de aspectos"], ["asp", "Aspectos"]],
};
const ids = (m) => PARTS[m].map(([k]) => k);
const FIRST = { natal: ids("natal"), transit: ["wheel", "tpos"], syn: ["wheel", "over"] };     // lo que sale la primera vez
const TABLE = { natal: "stair", transit: "grid", syn: "grid" };                                // el cuadro de cada vista
const PAGE_W = 794, PAGE_H = 1123, GAP = 28;                                                   // A4 a 96 puntos por pulgada, y el aire entre hojas en la vista previa
const SIZE = { min: 7, max: 18.6 };                                                            // cm: el máximo es el ancho de la hoja sin los márgenes

const factory = (m) => ({ order: ids(m), on: [...FIRST[m]], size: null, same: null, color: "color", sub: true, utc: false, legend: true });

/** Lo guardado, revisado. Antes se guardaba solo la lista de lo elegido: también se entiende. */
function clean(m, raw) {
  const f = factory(m), all = ids(m);
  if (Array.isArray(raw)) raw = { on: raw };
  if (!raw || typeof raw !== "object") return f;
  if (Array.isArray(raw.order) && raw.order.join() === "wheel,pos,casas,stair,asp,elem") raw = { ...raw, order: [] };      // el orden de fábrica de antes
  const order = [...new Set((Array.isArray(raw.order) ? raw.order : []).filter((k) => all.includes(k)))];
  const on = Array.isArray(raw.on) ? all.filter((k) => raw.on.includes(k)) : f.on;
  return {
    order: [...order, ...all.filter((k) => !order.includes(k))], on: on.length ? on : f.on,
    size: +raw.size >= SIZE.min && +raw.size <= SIZE.max ? +raw.size : null,
    same: typeof raw.same === "boolean" ? raw.same : null, color: raw.color === "bn" ? "bn" : "color",
    sub: raw.sub !== false, utc: raw.utc === true, legend: raw.legend !== false,
  };
}

/** El tamaño del mandala si no se eligió uno: solo (o solo con el cuadro), grande. Si el cuadro va en la misma hoja, build() lo achica lo justo. */
function autoSize(m, on) {
  const rest = on.filter((k) => k !== "wheel");
  return !rest.length || (rest.length === 1 && rest[0] === TABLE[m]) ? 17 : 12.8;
}
/** ¿El cuadro va en la hoja del mandala? Si no se eligió, sí cuando van solos los dos. */
const together = (m, o) => o.on.includes("wheel") && o.on.includes(TABLE[m]) && (o.same ?? o.on.length === 2);

// ---------- el iframe donde se arman las hojas ----------------------------
const LAYOUT = new Set(["data-theme", "data-print", "data-mbar", "data-headrow", "data-tbmerge", "data-mview", "data-big", "data-legend-side", "data-ndock",
  "data-wfull", "data-calc", "data-page", "data-psheets", "data-pcolor"]);      // lo que depende de la pantalla: en la hoja no va

/** Los atributos de <html> con los que se dibuja la hoja: los del estilo elegido, en claro. */
function rootAttrs(root, opt) {
  const a = {};
  for (const { name, value } of root.attributes) if (name.startsWith("data-") && !LAYOUT.has(name)) a[name] = value;
  return { ...a, "data-theme": "light", "data-psheets": "", "data-pcolor": opt.color };
}
function setAttrs(el, attrs) {
  for (const { name } of [...el.attributes]) if (name.startsWith("data-") && !(name in attrs)) el.removeAttribute(name);
  for (const [k, v] of Object.entries(attrs)) if (el.getAttribute(k) !== v) el.setAttribute(k, v);
}

/** Deja fija cada regla @media como valdría en una hoja A4: las de impresión, puestas; las de pantalla, no; las de ancho, según
    los 794 px que tiene el iframe en este momento. Después el iframe puede ser más ancho sin que cambie nada. */
function freeze(win) {
  const walk = (rules) => {
    for (const r of rules) {
      if (r.type === 4) {                                 // CSSMediaRule
        const t = r.media.mediaText.replace(/\bprint\b/g, "all").replace(/\bscreen\b/g, "not all").replace(/\bnot not all\b/g, "all");
        r.media.mediaText = win.matchMedia(t).matches ? "all" : "not all";
      }
      if (r.cssRules) walk(r.cssRules);
    }
  };
  for (const s of win.document.styleSheets) { try { walk(s.cssRules); } catch { /* una hoja que no se deja leer: queda como está */ } }
}

async function mount(host, extra = "") {
  const f = document.createElement("iframe");
  f.title = "Hojas para imprimir"; f.tabIndex = -1; f.className = "prs-frame";
  f.style.width = `${PAGE_W}px`; f.style.height = `${PAGE_H}px`;
  const css = [...document.querySelectorAll('head link[rel="stylesheet"], head style')].map((e) =>
    e.tagName === "LINK" ? `<link rel="stylesheet" href="${e.href}">` : e.outerHTML).join("");
  const ready = new Promise((ok) => f.addEventListener("load", ok, { once: true }));
  f.srcdoc = `<!doctype html><html lang="es"><head><meta charset="utf-8">${css}<style>${extra}</style></head><body></body></html>`;
  host.append(f);
  await ready;
  freeze(f.contentWindow);
  return f;
}

// ---------- armar las hojas -----------------------------------------------
const el = (doc, tag, cls) => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };

/** Copia de un pedazo de la carta, lista para la hoja. */
function copy(doc, sel) {
  const src = document.querySelector(sel);
  if (!src) return null;
  const c = doc.importNode(src, true);
  c.hidden = false; c.removeAttribute("style");
  c.querySelectorAll("button, .orb-row, .seg.orb, .wz, .wf-head").forEach((b) => b.remove());
  return c;
}

/** Pasa a grises los colores ya calculados de cada elemento. No usa filter: grayscale(), que saca la hoja como una foto. */
function toGray(doc, win) {
  const props = ["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "fill", "stroke", "stop-color"];
  const jobs = [];
  for (const e of doc.body.querySelectorAll(".psheet, .psheet *")) {
    const cs = win.getComputedStyle(e);
    for (const p of props) {
      const m = /^(rgba?|color\(srgb)[\s(]*([\d.e-]+)[,\s]+([\d.e-]+)[,\s]+([\d.e-]+)(?:\s*[,/]\s*([\d.]+))?/.exec(cs.getPropertyValue(p));
      if (!m) continue;
      const k = m[1].startsWith("color") ? 255 : 1, [r, g, b] = [m[2] * k, m[3] * k, m[4] * k];
      if (Math.abs(r - g) < 1 && Math.abs(g - b) < 1) continue;
      const y = Math.round(.2126 * r + .7152 * g + .0722 * b);
      jobs.push([e, p, `rgba(${y}, ${y}, ${y}, ${m[5] ?? 1})`]);
    }
  }
  for (const [e, p, v] of jobs) e.style.setProperty(p, v, "important");
}

/** Las filas de un bloque que se puede cortar (una sola tabla), y cómo volver a ponerlas. */
function rowsOf(b) {
  const t = b.querySelectorAll("table");
  return t.length === 1 ? [...t[0].tBodies[0].rows] : b.rowsAll ?? [];
}
function setRows(b, rows) {
  b.rowsAll = rows;
  const asp = b.querySelector("#aspTable");
  if (!asp) { b.querySelector("tbody").replaceChildren(...rows); return; }
  // los aspectos van en dos columnas: dos tablas, cada una con su encabezado
  const half = Math.ceil(rows.length / 2), base = asp.querySelector("table").cloneNode(true);
  base.tBodies[0].replaceChildren();
  asp.replaceChildren(...[rows.slice(0, half), rows.slice(half)].map((part) => { const t = base.cloneNode(true); t.tBodies[0].append(...part); return t; }));
}

/** Arma las hojas dentro del iframe. Devuelve cuántas son y con qué tamaño quedó el mandala. */
function build(frame, root, mode, opt, title) {
  const doc = frame.contentDocument, win = frame.contentWindow;
  setAttrs(doc.documentElement, rootAttrs(root, opt));
  const on = opt.order.filter((k) => opt.on.includes(k));
  const same = together(mode, opt);
  if (same) { on.splice(on.indexOf(TABLE[mode]), 1); on.splice(on.indexOf("wheel") + 1, 0, TABLE[mode]); }      // el cuadro, justo después del mandala
  let size = opt.size ?? (same ? 17 : autoSize(mode, on));

  const setSize = (svg) => { svg.style.cssText = `width:${size}cm;height:${size}cm;max-width:none;max-height:none`; };

  // los bloques, en orden: el encabezado y después cada parte
  const blocks = [];
  const head = el(doc, "div", "ps-head"), h = el(doc, "header", "head"), h2 = el(doc, "h2");
  h2.textContent = title;
  if (title) h.append(h2);
  if (opt.sub && document.querySelector("#sub").textContent.trim()) { const p = el(doc, "p"); p.innerHTML = document.querySelector("#sub").innerHTML; h.append(p); }
  if (h.childNodes.length) head.append(h);
  for (const [sel, show] of [["#timeNote", opt.utc], ["#warnings", true], ["#noTimeBar", true]]) {
    if (!show || document.querySelector(sel).hidden) continue;
    const c = copy(doc, sel);
    if (!c.textContent.trim()) continue;
    c.className = "note"; head.append(c);
  }
  if (head.childNodes.length) blocks.push(head);

  for (let i = 0; i < on.length; i++) {
    const k = on[i];
    if (k === "wheel") {
      const fig = copy(doc, ".wheel-fig"), svg = fig.querySelector("#wheel");
      if (svg.dataset.base) svg.setAttribute("viewBox", svg.dataset.base);                     // entera, aunque en pantalla esté con zoom
      setSize(svg);
      if (!opt.legend) fig.querySelector(".legend")?.remove();
      blocks.push(fig);
      continue;
    }
    const row = el(doc, "section", "data"), next = on[i + 1];
    row.append(copy(doc, `#panel-${k}`));
    // al lado, si están seguidas: Posiciones con Casas y la Matriz con los Elementos
    const pair = (a, b) => (k === a && next === b) || (k === b && next === a);
    if (pair("pos", "casas") || pair("stair", "elem")) { if (k !== "pos" && k !== "casas") row.classList.add("ps-half"); row.classList.add("ps-two"); row.append(copy(doc, `#panel-${next}`)); i++; }
    if (k === "asp" && rowsOf(row).length > 1) setRows(row, rowsOf(row));
    blocks.push(row);
  }

  // repartir: cada bloque entero va donde entra; el que es más alto que una hoja (una tabla muy larga) se corta por filas
  doc.body.replaceChildren();
  let sheet;
  const newSheet = () => { sheet = el(doc, "section", "psheet"); sheet.append(el(doc, "div", "ps-in")); doc.body.append(sheet); };
  const box = () => sheet.firstChild;
  const fits = () => box().scrollHeight <= box().clientHeight + 1;
  newSheet();
  for (let i = 0; i < blocks.length; i++) {
    let b = blocks[i];
    if (same && b.matches(".wheel-fig")) {                 // mandala y cuadro juntos: el mandala se achica hasta que entren los dos
      const row = blocks[++i], svg = b.querySelector("#wheel"), used = [...box().children].some((c) => c !== head);
      if (used) newSheet();
      box().append(b, row);
      const over = box().scrollHeight - box().clientHeight;
      if (over > 0) { size = Math.max(SIZE.min, Math.floor((size - over / 96 * 2.54) * 10 - 0.2) / 10); setSize(svg); }
      if (fits()) continue;
      row.remove(); i--; continue;                         // ni así: el cuadro sigue el camino de los demás
    }
    box().append(b);
    if (fits()) continue;
    const onlyHead = box().childElementCount === 2 && box().firstChild === head;
    if (box().childElementCount > 1 && !onlyHead) { b.remove(); newSheet(); box().append(b); }
    while (!fits()) {
      const rows = rowsOf(b);
      if (rows.length < 2) {                              // no hay por dónde cortar: si está con el encabezado, prueba en una hoja aparte
        if (box().childElementCount > 1) { b.remove(); newSheet(); box().append(b); }
        break;
      }
      const rest = b.cloneNode(true);
      let n = rows.length;
      do setRows(b, rows.slice(0, --n)); while (n > 1 && !fits());
      setRows(rest, rows.slice(n));
      rest.classList.add("ps-cont");
      newSheet(); box().append(rest); b = rest;
    }
  }
  if (opt.color === "bn") toGray(doc, win);
  return { sheets: doc.body.childElementCount, size };
}

// ---------- la ventana ----------------------------------------------------
/** @param root  <html>   @param getMode  () => "natal" | "transit" | "syn" */
export function setupPrint({ root, getMode }) {
  const $ = (s) => document.querySelector(s);
  const dlg = $("#printDlg"), list = $("#prdList"), note = $("#prdNote"), view = $("#prdView"), stat = $("#prdPages");
  const inTitle = $("#prdName"), size = $("#prdSize"), sizeOut = $("#prdSizeOut");

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* sin almacenamiento: no se recuerda */ }
  const mode = () => (PARTS[getMode()] ? getMode() : "natal");
  const optOf = (m) => clean(m, saved[m]);
  const remember = (m, opt) => {
    saved[m] = opt;
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* idem */ }
  };
  // el título cambiado vale mientras se siga en la misma carta y vista
  const pageTitle = () => $("#title").textContent;
  let custom = null;                                      // { of: el título de la app, text: el de la hoja }
  const title = () => (custom && custom.of === pageTitle() ? custom.text : pageTitle());

  let shown, back;                                        // los iframes: el de la vista previa y el de Ctrl/Cmd + P (promesas; al estar listos, también en .frame)
  const FRAME_CSS = `html,body{margin:0;overflow:hidden;background:none!important}body{display:flex!important;flex-wrap:wrap;gap:${GAP}px;align-content:flex-start;padding:0!important}
    .psheet{flex:none;box-shadow:0 2px 14px rgba(0,0,0,.35);cursor:default}*{pointer-events:none}`;
  const load = (host, css) => { const p = mount(host, css); p.then((f) => { p.frame = f; }); return p; };

  // ----- la vista previa -----
  let count = 0;
  function fit() {
    const f = shown?.frame;
    if (!f || !dlg.open || !count) return;
    const cs = getComputedStyle(view), W = view.clientWidth - parseFloat(cs.paddingLeft) * 2, H = view.clientHeight - parseFloat(cs.paddingTop) * 2;
    // cuántas por fila: las que dejen las hojas más grandes, con una hoja entera siempre a la vista
    let cols = 1, k = 0;
    for (let c = 1; c <= count; c++) {
      const s = Math.min(1.25, H / PAGE_H, W / (c * PAGE_W + (c - 1) * GAP));
      if (s >= k * .82) { cols = c; k = s; }
    }
    const rows = Math.ceil(count / cols), w = cols * PAGE_W + (cols - 1) * GAP, h = rows * PAGE_H + (rows - 1) * GAP;
    f.style.width = `${w}px`; f.style.height = `${h}px`; f.style.transform = `scale(${k})`;
    f.parentNode.style.width = `${w * k}px`; f.parentNode.style.height = `${h * k}px`;
  }
  let queued = false;
  function paint() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const f = shown?.frame;
      if (!f || !dlg.open) return;
      const m = mode(), opt = optOf(m);
      const made = build(f, root, m, opt, title());
      count = made.sheets; paintSize(made.size, opt);
      stat.textContent = count === 1 ? "1 hoja A4" : `${count} hojas A4`;
      fit();
    });
  }
  new ResizeObserver(fit).observe(view);

  // ----- los controles -----
  function controls() {
    const m = mode(), o = optOf(m);
    list.innerHTML = o.order.map((k) => {
      const t = PARTS[m].find((p) => p[0] === k)[1];
      return `<li data-k="${k}"><button type="button" class="prd-grip" aria-label="Mover ${t}: flechas arriba y abajo" title="Arrastrá para cambiar el orden"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button>` +
        `<label class="prd-sw"><span>${t}</span><input type="checkbox" role="switch" value="${k}"${o.on.includes(k) ? " checked" : ""}></label></li>`;
    }).join("");
    sync();
  }
  function sync() {
    const m = mode(), o = optOf(m), hasWheel = o.on.includes("wheel");
    const s = o.size ?? autoSize(m, o.on);
    size.value = s; size.disabled = !hasWheel;
    paintSize(s, o);
    const both = hasWheel && o.on.includes(TABLE[m]);
    $("#prdSameRow").hidden = !both; $("#prdSame").checked = together(m, o);
    $("#prdSizeBox").classList.toggle("off", !hasWheel);
    dlg.querySelectorAll("[data-opt]").forEach((b) => b.setAttribute("aria-pressed", String(o[b.dataset.opt] === b.dataset.val)));
    dlg.querySelectorAll("[data-flag]").forEach((i) => { i.checked = o[i.dataset.flag]; });
    $("#prdSubLabel").textContent = m === "natal" ? "Datos de nacimiento" : "Fechas y lugares";
    $("#prdUtcRow").hidden = $("#timeNote").hidden;
    $("#prdLegendRow").hidden = !hasWheel;
  }
  /** El tamaño con que sale el mandala (puede ser menos que el elegido, si comparte la hoja con el cuadro). */
  function paintSize(v, o) {
    const cm = v.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    sizeOut.textContent = `${cm} cm${together(mode(), o) && v < (o.size ?? 17) ? " (lo que entra)" : ""}`;
    if (o.size === null) size.value = v;
  }
  const change = (patch) => { const m = mode(); remember(m, { ...optOf(m), ...patch }); note.textContent = ""; sync(); paint(); };

  $("#printBtn").addEventListener("click", async () => {
    note.textContent = "";
    inTitle.value = title();
    controls();
    dlg.showModal();
    dlg.classList.toggle("wait", !shown?.frame);
    if (!shown) shown = load($("#prdStage"), FRAME_CSS);
    const f = await shown;
    dlg.classList.remove("wait");
    refreshColors(f);
    paint();
    // la primera vez, las letras llegan después de medir: se vuelve a repartir con las de verdad
    requestAnimationFrame(() => f.contentDocument.fonts.ready.then(paint));
  });
  /** Los colores a mano (Configuración) pueden haber cambiado desde que se armó el iframe. */
  function refreshColors(f) {
    const d = f.contentDocument, css = $("#userColors")?.textContent ?? "";
    let st = d.getElementById("userColors");
    if (!st && css) { st = d.createElement("style"); st.id = "userColors"; d.head.append(st); }
    if (st && st.textContent !== css) { st.textContent = css; freeze(f.contentWindow); }
  }

  dlg.addEventListener("click", (e) => {
    const b = e.target.closest("[data-preset], [data-opt]");
    if (!b) return;
    if (b.dataset.opt) { change({ [b.dataset.opt]: b.dataset.val }); return; }
    const m = mode(), p = b.dataset.preset;
    change({ on: p === "wheel" ? ["wheel"] : p === "all" ? ids(m) : ["wheel", TABLE[m]], size: null, same: null });
    controls();
  });
  $("#prdClose").addEventListener("click", () => dlg.close());
  $("#prdReset").addEventListener("click", () => {
    const m = mode();
    custom = null; inTitle.value = title();
    remember(m, factory(m)); note.textContent = ""; controls(); paint();
  });
  inTitle.addEventListener("input", () => { custom = { of: pageTitle(), text: inTitle.value.trim() }; paint(); });
  $("#prdSame").addEventListener("change", (e) => change({ same: e.target.checked }));
  size.addEventListener("input", () => change({ size: +size.value }));
  dlg.querySelectorAll("[data-flag]").forEach((i) => i.addEventListener("change", () => change({ [i.dataset.flag]: i.checked })));
  list.addEventListener("change", (e) => {
    const on = [...list.querySelectorAll("input:checked")].map((i) => i.value);
    if (!on.length) { e.target.checked = true; note.textContent = "Tiene que quedar al menos una cosa en la hoja."; return; }
    change({ on });
  });

  // el orden: arrastrando de los puntitos (mouse o dedo) o con las flechas del teclado
  const keepOrder = () => change({ order: [...list.children].map((l) => l.dataset.k) });
  list.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest(".prd-grip");
    if (!grip || e.button) return;
    e.preventDefault(); grip.focus({ preventScroll: true });
    const li = grip.closest("li");
    li.classList.add("drag");
    const move = (ev) => {
      const y = ev.clientY, prev = li.previousElementSibling, next = li.nextElementSibling;
      const mid = (n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; };
      if (prev && y < mid(prev)) { prev.before(li); keepOrder(); } else if (next && y > mid(next)) { next.after(li); keepOrder(); }
    };
    const end = () => { li.classList.remove("drag"); removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  });
  list.addEventListener("keydown", (e) => {
    const grip = e.target.closest(".prd-grip"), li = grip?.closest("li");
    if (!li || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const to = e.key === "ArrowUp" ? li.previousElementSibling : li.nextElementSibling;
    if (!to) return;
    if (e.key === "ArrowUp") to.before(li); else to.after(li);
    grip.focus(); keepOrder();
  });

  $("#printForm").addEventListener("submit", (e) => { e.preventDefault(); if (shown?.frame) window.print(); });

  // ----- imprimir -----
  // Para Ctrl/Cmd + P hace falta tener un iframe listo de antes, porque al avisar el navegador ya no espera.
  const warm = () => { if (!back && !$("#printBtn").hidden) { back = load(Object.assign(document.body.appendChild(document.createElement("div")), { className: "prs-back" }), FRAME_CSS); } };
  addEventListener("keydown", (e) => { if (e.key === "Control" || e.key === "Meta") warm(); });
  $("#printBtn").addEventListener("pointerenter", warm);

  let before;                                             // los atributos de <html> de antes; undefined = no se está imprimiendo
  window.addEventListener("beforeprint", () => {
    if (before !== undefined) return;
    before = Object.fromEntries([...root.attributes].filter((a) => a.name.startsWith("data-")).map((a) => [a.name, a.value]));
    const m = mode(), opt = optOf(m), f = dlg.open ? shown?.frame : back?.frame;
    if (f && !$("#chartPage").hidden && !$("#stage").hidden) {
      if (!dlg.open) refreshColors(f);
      build(f, root, m, opt, title());
      const out = Object.assign(document.createElement("div"), { id: "printSheets" });
      out.innerHTML = f.contentDocument.body.innerHTML;
      document.body.append(out);
      setAttrs(root, rootAttrs(root, opt));
    } else {
      root.dataset.theme = "light";
      root.dataset.print = opt.on.join(" ");
    }
  });
  window.addEventListener("afterprint", () => {
    if (before === undefined) return;
    setAttrs(root, before);
    $("#printSheets")?.remove();
    before = undefined;
  });
}
