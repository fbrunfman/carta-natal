// «Sol y Luna»: la rueda de los dos para explorar. Se mueve todo (arrastrando o con los controles), se avanza de a horas, días,
// fases o vueltas de la Luna y se buscan momentos del ciclo. Las cuentas están en sol-luna-calc.js.
import { ASPECT, SIGNS, ELEMENT, signHTML, fmtPos, fmtOrb, discWheel, badge } from "./astro-data.js";
import { SIGN_SVG, glyphAt } from "./glyphs.js";
import { moonIcon, moonShade, calendarHTML, phasesHTML, monthTitle, todayIn } from "./moon.js";
import { Sky, CYCLE, SYNODIC, TROPICAL, jdOf, msOf, aspectOf, phaseName, illum, nextReturn, crossings, angles, cuspsAt, houseOf, altitude, dayArc, search, exactNear, around, monthOf } from "./sol-luna-calc.js";
import { norm, angDiff, clamp } from "./cielo3d-geo.js";

const MON = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], WD = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (h) => { const m = Math.round(h * 60) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
const MIN = 1800, MAX = 2400;
// de a cuánto avanza el tiempo; la clave es lo que queda quieto al avanzar así
const FREEZE = [
  ["none", "Hora", "Gira el cielo entero, en sentido horario. La Luna se atrasa muy de a poco respecto de los signos."],
  ["hour", "Día", "Siempre a la misma hora: el Sol casi no se mueve en la rueda y la Luna avanza en sentido antihorario, unos 12° por día."],
  ["phase", "Fase", "Salta a la próxima vez que se repite esta fase: cada 29 días y medio, casi un signo más adelante."],
  ["moon", "Vuelta", "Salta a la próxima vez que la Luna vuelve a este grado: cada 27 días y un tercio, en otra fase."],
];
const SPEED = { none: [1, 3, 6, 12, 24], hour: [2, 5, 10, 20, 40], phase: [1, 2, 4, 8, 12], moon: [1, 2, 4, 8, 12] };
const UNIT = { none: "h por seg", hour: "días por seg", phase: "fases por seg", moon: "vueltas por seg" };
const PLACES = [["Quito", -0.2], ["Buenos Aires", -34.6], ["Ushuaia", -54.8], ["Madrid", 40.4]];

export function createSolLuna(el, api) {
  const sky = new Sky();
  let built = false, place, ms = Date.now(), lat, lon, freeze = "hour", anchor = null, speed = 2, raf = 0, last = 0, acc = 0, trailOn = false, trail = [], hits = [], stripY = null, moved = false, cur = null;
  const $ = (s) => el.querySelector(s);
  const jd = () => jdOf(ms);
  const midnight = (t = ms) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const year = () => new Date(ms).getFullYear();
  const hourOf = () => { const d = new Date(ms); return d.getHours() + d.getMinutes() / 60; };
  const near = (t) => new Date(Math.round(t / 6e4) * 6e4);          // al minuto más cercano, como el resto de la app
  const fecha = (t, y = true) => { const d = near(t); return `${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}${y ? " " + d.getFullYear() : ""}`; };
  const hora = (t) => { const d = near(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const latTxt = (v) => (Math.abs(v) < 0.05 ? "Ecuador" : `${Math.abs(v).toFixed(1).replace(".", ",")}° ${v < 0 ? "Sur" : "Norte"}`);
  const south = () => (Math.abs(lat) < 0.05 ? api.south() : lat < 0);

  // ---------- datos ----------
  const pending = new Map();
  /** Se asegura de tener las posiciones de un rango de años (las pide de a 10). */
  async function need(y0, y1) {
    y0 = clamp(y0, MIN, MAX); y1 = clamp(y1, MIN, MAX);
    const jobs = [];
    for (let y = y0; y <= y1;) {
      if (sky.hasYear(y)) { y++; continue; }
      let n = 1;
      while (n < 10 && y + n <= y1 && !sky.hasYear(y + n)) n++;
      const k = `${y}+${n}`;
      if (!pending.has(k)) pending.set(k, api.load(y, n).then((t) => { if (!sky.hasYear(y)) sky.add(t); }).finally(() => pending.delete(k)));
      jobs.push(pending.get(k));
      y += n;
    }
    await Promise.all(jobs);
  }
  function fail(e) { const b = $("#slErr"); b.hidden = !e; b.textContent = e ? (e instanceof TypeError ? "No se pudo conectar con el servidor. Probá de nuevo en unos segundos." : e.message) : ""; }

  // ---------- pantalla ----------
  function build() {
    built = true;
    place = api.place(); lat = place.lat; lon = place.lon;
    const opt = (v, t) => `<option value="${v}">${t}</option>`;
    el.innerHTML = `
      <header class="head"><h2 id="solLunaTitle">Sol y Luna</h2><p>Mové el tiempo, avanzá de a horas, días o ciclos y buscá momentos</p></header>
      <div id="slErr" class="error" role="alert" hidden></div>
      <div class="sl-grid">
        <div class="sl-main">
          <div class="sl-when"><strong id="slDate"></strong><span id="slHour"></span><button type="button" class="secondary compact" id="slNow">Ahora</button></div>
          <svg class="sl-w" id="slW" viewBox="-22 0 684 640" role="img" aria-label="Rueda del Sol y la Luna"></svg>
          <p class="sl-tip">Arrastrá el Sol para cambiar la hora, la Luna para pasar los días y el zodíaco para recorrer el año.</p>
        </div>
        <div class="sl-side">
          <section class="hbox sl-now" aria-label="Momento del ciclo y aspecto">
            <div class="sl-moon" id="slMoon"></div>
            <div class="sl-n1"><strong id="slPhase"></strong><small id="slAge"></small></div>
            <div class="sl-n2"><strong id="slAsp"></strong><small id="slWhenX"></small></div>
            <svg id="slTrack" viewBox="0 0 424 28" role="slider" tabindex="0" aria-label="Momento del ciclo lunar" aria-valuemin="0" aria-valuemax="360"></svg>
          </section>
          <section class="hbox sl-state" aria-label="Este momento">
            <dl id="slPos"></dl>
            <div class="sl-bars" id="slBars"></div>
            <p id="slVis"></p>
          </section>
          <section class="hbox sl-panel" aria-label="Controles">
            <div class="seg sl-seg sl-tabs" id="slTabs" role="group" aria-label="Qué controles ver"><button type="button" data-t="go">Avanzar</button><button type="button" data-t="move">Mover</button><button type="button" data-t="find">Buscar</button></div>
            <div class="sl-pane" data-p="go">
            <p class="sl-lbl">Avanzar de a</p>
            <div class="seg sl-seg" id="slFreeze" role="group" aria-label="De a cuánto avanza el tiempo">${FREEZE.map(([k, n]) => `<button type="button" data-f="${k}">${n}</button>`).join("")}</div>
            <p class="sl-why" id="slWhy"></p>
            <div class="sl-play"><button type="button" class="secondary" id="slBack" aria-label="Un paso atrás">‹</button><button type="button" class="primary-pill" id="slPlay">Recorrer</button><button type="button" class="secondary" id="slFwd" aria-label="Un paso adelante">›</button>
              <label class="sl-trail"><input type="checkbox" id="slTrail"> Dejar huella</label></div>
            <div class="sl-row"><label for="slSp">Velocidad</label><input type="range" id="slSp" min="0" max="4" step="1"><output id="slSpO"></output></div>
            </div>
            <div class="sl-pane" data-p="move" hidden>
            <div class="sl-row"><label for="slD">Día</label><input type="range" id="slD" min="0" step="1"><output id="slDO"></output></div>
            <div class="sl-row"><label for="slH">Hora</label><input type="range" id="slH" min="0" max="23.75" step="0.25"><output id="slHO"></output></div>
            <div class="sl-row"><label for="slL">Latitud</label><input type="range" id="slL" min="-85" max="85" step="0.1"><output id="slLO"></output></div>
            <div class="sl-chips" id="slPl">${PLACES.map(([n, v]) => `<button type="button" class="secondary" data-l="${v}">${n}</button>`).join("")}</div>
            </div>
      <div class="sl-pane sl-find" data-p="find" hidden>
        <form id="slForm">
          <label>Aspecto<select id="fA">${opt("", "Cualquiera")}${CYCLE.map((a) => opt(a.e, a.name + (a.phase.startsWith("Luna") ? ` (${a.phase.slice(5)})` : ""))).join("")}${opt("now", "La fase de este momento")}</select></label>
          <label>Luna en<select id="fM">${opt("", "Cualquiera")}${SIGNS.map((s, i) => opt(i, s)).join("")}</select></label>
          <label>Sol en<select id="fS">${opt("", "Cualquiera")}${SIGNS.map((s, i) => opt(i, s)).join("")}</select></label>
          <label>Casa de la Luna<select id="fC">${opt("", "Cualquiera")}${Array.from({ length: 12 }, (_, i) => opt(i + 1, `Casa ${i + 1}`)).join("")}</select></label>
          <label>La Luna está<select id="fU">${opt("", "Arriba o abajo")}${opt("1", "Sobre el horizonte")}${opt("0", "Bajo el horizonte")}</select></label>
          <label>Desde la fecha, por<select id="fY">${opt(1, "1 año")}${opt(5, "5 años")}${opt(20, "20 años")}</select></label>
          <button type="submit" class="primary-pill">Buscar</button>
        </form>
        <p id="slN" aria-live="polite"></p>
        <ol id="slHits"></ol>
      </div>
          </section>
        </div>
      </div>
      <section class="hbox sl-year" id="slCal" aria-label="Calendario">
        <div class="sl-calbar">
          <div class="seg" id="slView" role="group" aria-label="Qué calendario ver"><button type="button" data-v="month">Mes</button><button type="button" data-v="year">Año</button></div>
          <div class="stepper mstep" role="group" aria-label="Cambiar de mes o de año"><button type="button" id="slPrev" aria-label="Anterior">‹</button><strong id="slCalT" aria-live="off"></strong><button type="button" id="slNext" aria-label="Siguiente">›</button></div>
        </div>
        <div id="slMonth"></div>
        <div class="sl-scroll" id="slYear"><svg id="slStrip" viewBox="0 0 1100 232" role="img" aria-label="Todos los aspectos exactos del año"></svg></div>
      </section>`;
    $("#slTabs").onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) tab(b.dataset.t); };
    tab("go");
    $("#slSp").value = speed;
    $("#slNow").onclick = () => go(Date.now());
    $("#slFreeze").onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) setFreeze(b.dataset.f); };
    $("#slPlay").onclick = () => (raf ? stop() : play());
    $("#slFwd").onclick = () => { stop(); step(1); };
    $("#slBack").onclick = () => { stop(); step(-1); };
    $("#slSp").oninput = (e) => { speed = +e.target.value; paintFreeze(); };
    $("#slTrail").onchange = (e) => { trailOn = e.target.checked; trail = []; if (trailOn) mark(); draw(); };
    $("#slD").oninput = (e) => { const h = ms - midnight(); go(new Date(year(), 0, 1 + +e.target.value).getTime() + h); };
    $("#slH").oninput = (e) => go(midnight() + e.target.value * 36e5);
    $("#slL").oninput = (e) => { lat = +e.target.value; draw(); };
    $("#slPl").onclick = (e) => { const b = e.target.closest("[data-l]"); if (b) { lat = +b.dataset.l; draw(); } };
    $("#slForm").onsubmit = (e) => { e.preventDefault(); find(); };
    $("#slHits").onclick = (e) => { const b = e.target.closest("[data-j]"); if (b) { go(msOf(+b.dataset.j)); if (innerWidth < 700) $("#slW").scrollIntoView({ block: "center" }); } };
    $("#slStrip").onclick = (e) => { const b = e.target.closest("[data-j]"); if (b) { go(msOf(+b.dataset.j)); reveal(); } };
    $("#slView").onclick = (e) => { const b = e.target.closest("[data-v]"); if (b) setView(b.dataset.v); };
    $("#slPrev").onclick = () => turn(-1);
    $("#slNext").onclick = () => turn(1);
    const pick = (e) => {
      const ph = e.target.closest("[data-j]"), d = e.target.closest("[data-d]");
      if (!ph && !d) return;
      if (e.type === "keydown") { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); }
      if (ph) go(msOf(+ph.dataset.j)); else { const t = new Date(ms); go(new Date(mv.y, mv.m - 1, +d.dataset.d, t.getHours(), t.getMinutes()).getTime()); }
      reveal();
    };
    $("#slMonth").onclick = pick; $("#slMonth").onkeydown = pick;
    drag();
    dragTrack();
    paintFreeze();
  }

  /** La rueda queda siempre a la vista: los controles van en un solo panel, de a una solapa. */
  function tab(t) {
    el.querySelectorAll("#slTabs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.t === t));
    el.querySelectorAll(".sl-pane").forEach((p) => { p.hidden = p.dataset.p !== t; });
    $(".sl-side").dataset.tab = t;
  }
  function paintFreeze() {
    el.querySelectorAll("#slFreeze button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.f === freeze));
    $("#slWhy").textContent = FREEZE.find((f) => f[0] === freeze)[2];
    $("#slSpO").textContent = `${SPEED[freeze][speed]} ${UNIT[freeze]}`;
  }
  function setFreeze(f) { freeze = f; acc = 0; setAnchor(); trail = []; if (trailOn) mark(); paintFreeze(); draw(); }
  function setAnchor() { const q = sky.at(jd()); anchor = q && { e: norm(q.moon - q.sun), m: q.moon }; }
  function mark() { const q = sky.at(jd()); if (q) { trail.push([q.sun, q.moon]); if (trail.length > 400) trail.shift(); } }

  // ---------- el tiempo ----------
  let loading = 0;
  /** Va a un momento. Si cae en años que no están, los pide y recién entonces dibuja. */
  async function go(t, { keep = false } = {}) {
    if (!keep) { stop(); trail = []; }
    const y = new Date(t).getFullYear();
    if (!(y >= MIN + 1 && y <= MAX - 1)) { stop(); return false; }
    if (!sky.has(jdOf(t)) || !sky.hasYear(y)) {
      const my = ++loading;
      try { await need(y - 1, y + 1); fail(null); } catch (e) { fail(e); stop(); return false; }
      if (my !== loading) return false;
    }
    ms = t;
    if (!keep) setAnchor();
    if (trailOn) mark();
    draw();
    return true;
  }
  function stepTime(n) {
    if (freeze === "none") return ms + n * 36e5;
    if (freeze === "hour") { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes(), d.getSeconds()).getTime(); }
    let j = jd();
    for (let i = 0; i < Math.abs(n) && j != null; i++) {
      j = freeze === "phase" ? nextReturn((x) => sky.elong(x), anchor.e, j, Math.sign(n), SYNODIC) : nextReturn((x) => sky.at(x)?.moon ?? null, anchor.m, j, Math.sign(n), TROPICAL);
    }
    return j == null ? null : msOf(j);
  }
  async function step(n) {
    if (freeze === "phase" || freeze === "moon") { const y = year(); try { await need(y - 1, y + 1); } catch (e) { fail(e); stop(); return; } }
    const t = stepTime(n);
    if (t != null) await go(t, { keep: true }); else stop();
  }
  function play() {
    if (!sky.parts.length) return;
    acc = 0; last = performance.now(); $("#slPlay").textContent = "Pausar";
    let busy = false;
    const tick = async (now) => {
      raf = requestAnimationFrame(tick);
      if (busy) { last = now; return; }
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      const v = SPEED[freeze][speed] * dt;
      if (freeze === "none") { busy = true; await go(ms + v * 36e5, { keep: true }); busy = false; return; }
      acc += v;
      const n = Math.floor(acc);
      if (n) { acc -= n; busy = true; await step(n); busy = false; }
    };
    raf = requestAnimationFrame(tick);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (built) $("#slPlay").textContent = "Recorrer"; }

  // ---------- la rueda ----------
  const C = 320, R0 = 292, R1 = 246, RS = 214, RM = 166, RA = 132;
  const xy = (l, r, as) => { const a = ((l - as) * Math.PI) / 180; return [+(C - r * Math.cos(a)).toFixed(2), +(C + r * Math.sin(a)).toFixed(2)]; };
  const seg = (a, b, cls) => `<line class="${cls}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  function moonAt(e, [x, y], d, s = south()) {
    const pic = moonIcon(e, s).startsWith("<span");                  // estilo pergamino: la Luna pintada, con su sombra
    const size = `x="${x - d / 2}" y="${y - d / 2}" width="${d}" height="${d}"`;
    return pic ? `<image href="cielo/planetas/moon.webp" ${size}/>${moonShade(e, s).replace("<svg ", `<svg ${size} `)}`
      : moonIcon(e, s).replace('<svg class="moon"', `<svg class="sl-mi" ${size}`);
  }
  function wheel(q, e, an, cusps, asp) {
    const as = an.asc, P = (l, r) => xy(l, r, as);
    let s = `<circle class="sl-band" cx="${C}" cy="${C}" r="${(R0 + R1) / 2}" stroke-width="${R0 - R1}"/><path class="sl-under" d="M${C - R1} ${C}A${R1} ${R1} 0 0 0 ${C + R1} ${C}Z"/>`;
    for (let i = 0; i < 12; i++) {
      const g = P(i * 30 + 15, (R0 + R1) / 2);
      s += seg(P(i * 30, R1), P(i * 30, R0), "sl-sep") + `<g class="sl-sg" data-el="${ELEMENT[i % 4]}"><title>${SIGNS[i]}</title>${glyphAt(SIGN_SVG[i], g[0], g[1], 27)}</g>`;
    }
    cusps.forEach((c, i) => {
      if (i % 3) s += seg(P(c, RA), P(c, R1), "sl-cusp");
      const m = P(c + norm(cusps[(i + 1) % 12] - c) / 2, RA + 13);
      s += `<text class="sl-hn" x="${m[0]}" y="${m[1]}">${i + 1}</text>`;
    });
    s += `<circle class="sl-in" cx="${C}" cy="${C}" r="${RA}"/>`;
    for (const [l, t, r] of [[as, "ASC", 1], [an.mc, "MC", 1], [as + 180, "DESC", 1], [an.mc + 180, "FC", 1]]) { const p = P(l, R0 + 21); s += seg(P(l, RA), P(l, R1), "sl-axis") + `<text class="sl-ax" x="${p[0]}" y="${p[1]}">${t}</text>`; }
    trail.forEach(([a, b], i) => { const o = (0.25 + 0.6 * (i / trail.length)).toFixed(2), p = P(a, R1 - 7), m = P(b, R1 - 15); s += `<circle class="sl-ts" cx="${p[0]}" cy="${p[1]}" r="3" opacity="${o}"/><circle class="sl-tm" cx="${m[0]}" cy="${m[1]}" r="3" opacity="${o}"/>`; });
    const o = P(q.sun, RA), mp = P(q.moon, RA);
    for (const a of CYCLE) { const p = P(q.sun + a.e, RA); if (a.e) s += seg(o, p, `sl-fan ${a.cls}`); s += `<circle class="sl-dot ${a.cls}" cx="${p[0]}" cy="${p[1]}" r="4"/>`; }
    s += seg(o, mp, `sl-line ${asp ? asp.cls : ""}`) + seg(o, P(q.sun, R1), "sl-ray") + seg(mp, P(q.moon, R1), "sl-ray");
    const sp = P(q.sun, RS);
    return s + `<g class="sl-grab" data-g="sun">${discWheel("sun", sp[0], sp[1], 50)}</g><g class="sl-grab" data-g="moon">${moonAt(e, P(q.moon, RM), 52)}</g>`;
  }

  const dur = (h) => { const m = Math.round(h * 60); return m % 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)} min` : `${m / 60} h`; };
  const sum = (a) => a.reduce((t, [p, q]) => t + q - p, 0);
  /** La parte de los tramos `a` que cae dentro de los tramos `b`. */
  const both = (a, b) => a.flatMap(([p, q]) => b.map(([u, v]) => [Math.max(p, u), Math.min(q, v)]).filter(([x, y]) => y > x));
  const nights = (sun) => { const out = []; let t = 0; for (const [p, q] of sun) { if (p > t) out.push([t, p]); t = q; } if (t < 24) out.push([t, 24]); return out; };
  function dayData(j0) {
    const S = dayArc(sky, "sun", j0, lat, lon), M = dayArc(sky, "moon", j0, lat, lon), N = nights(S.spans), dark = both(M.spans, N), light = both(M.spans, S.spans);
    return { S, M, N, dark, light, now: (ms - midnight()) / 36e5 };
  }
  const times = (r) => (r.spans.length === 0 ? "no sale" : r.rise == null && r.set == null ? "no se pone" : r.rise == null ? `hasta ${hhmm(r.set)}` : r.set == null ? `desde ${hhmm(r.rise)}` : `${hhmm(r.rise)} a ${hhmm(r.set)}`);
  /**
   * El día en el cielo: arriba del horizonte, la altura de cada uno; abajo, las horas que está (la barra es la sombra de su
   * curva). La Luna separa lo que pasa de noche (Sol bajo el horizonte) y de día.
   */
  function bars(j0) {
    const d = dayData(j0), W = 13, H0 = 122, X = (h) => +(4 + h * W).toFixed(1), Y = (a) => +(H0 - Math.max(0, a) * 1.24).toFixed(1);
    const at = (who, h) => altitude(sky, who, j0 + h / 24, lat, lon);
    const pts = (who, p, q) => { const n = Math.max(2, Math.ceil((q - p) * 5)); return Array.from({ length: n + 1 }, (_, i) => { const h = p + ((q - p) * i) / n; return `${X(h)} ${Y(at(who, h))}`; }).join("L"); };
    const area = (who, sp, c) => sp.map(([p, q]) => `<path class="${c}" d="M${X(p)} ${H0}L${pts(who, p, q)}L${X(q)} ${H0}Z"/>`).join("");
    const line = (who, sp, c) => sp.map(([p, q]) => `<path class="ln ${c}" d="M${pts(who, p, q)}"/>`).join("");
    // la barra, con las horas escritas si entran
    const bar = (sp, y, c) => sp.map(([p, q]) => { const t = dur(q - p).replace(" min", ""), w = (q - p) * W; return `<rect class="sl-b ${c}" x="${X(p)}" y="${y}" width="${w.toFixed(1)}" height="18"/>` + (w > t.length * 6.4 + 6 ? `<text class="in ${c}" x="${(X(p) + w / 2).toFixed(1)}" y="${y + 13}">${t}</text>` : ""); }).join("");
    const drop = (sp, y, c) => sp.flatMap(([p, q]) => [p, q]).filter((h) => h > 0 && h < 24).map((h) => `<line class="dr ${c}" x1="${X(h)}" x2="${X(h)}" y1="${H0}" y2="${y}"/>`).join("");
    let g = "";
    for (let h = 0; h <= 24; h++) g += `<line class="${h % 3 ? "hm" : "hM"}" x1="${X(h)}" x2="${X(h)}" y1="176" y2="${h % 3 ? 180 : 183}"/>` + (h % 3 ? "" : `<text class="h" x="${X(h)}" y="196" style="text-anchor:${h === 0 ? "start" : h === 24 ? "end" : "middle"}">${h}</text>`);
    const dot = (who, c) => { const a = at(who, d.now); return a < 0 ? "" : `<circle class="pt ${c}" cx="${X(d.now)}" cy="${Y(a)}" r="5.5"/>`; };
    const row = (n, r) => `<div><dt>${n}</dt><dd><b>${dur(sum(r.spans))}</b><span>${times(r)}</span></dd></div>`, key = (c, n, sp) => `<span><i class="${c}"></i>${n} <b>${dur(sum(sp))}</b></span>`;
    return `<dl class="sl-hrs">${row("Luna", d.M)}${row("Sol", d.S)}</dl>
      <svg viewBox="0 0 320 200" role="img" aria-label="Altura del Sol y la Luna en el día y, debajo, las horas que están sobre el horizonte">${d.N.map(([p, q]) => `<rect class="nt" x="${X(p)}" y="6" width="${(W * (q - p)).toFixed(1)}" height="170"/>`).join("")}${area("sun", d.S.spans, "ar-s")}${area("moon", d.light, "ar-l")}${area("moon", d.dark, "ar-d")}${line("sun", d.S.spans, "s")}${line("moon", d.M.spans, "m")}<line class="hz" x1="4" x2="316" y1="${H0}" y2="${H0}"/>${drop(d.S.spans, 131, "s")}${drop(d.M.spans, 153, "m")}${bar(d.S.spans, 131, "b-sun")}${bar(d.dark, 153, "b-dark")}${bar(d.light, 153, "b-light")}${g}<path class="sl-nowl" d="M${X(d.now)} 6V129M${X(d.now)} 149.5v3M${X(d.now)} 171.5v8"/>${dot("sun", "s")}${dot("moon", "m")}</svg>
      <p class="sl-vis2">${key("k-dark", "De noche", d.dark)}${key("k-light", "De día", d.light)}</p>`;
  }

  // ---------- el calendario: el mes (para ubicar un día) o el año (para ver el ritmo) ----------
  let view = "month", mv = null, mvMs = "", painted = "";
  try { if (localStorage.getItem("carta:slview") === "year") view = "year"; } catch { /* sin almacenamiento */ }
  /** Después de elegir un día o un punto, la rueda tiene que verse. */
  function reveal() { const r = $(".sl-when").getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) scrollTo({ top: Math.max(0, scrollY + r.top - 76), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  function setView(v) { view = v; try { localStorage.setItem("carta:slview", v); } catch { /* sin almacenamiento */ } calendar(); }
  /** ‹ ›: en «Mes» se mira otro mes sin mover la rueda; en «Año» se pasa al mismo día de otro año. */
  async function turn(n) {
    if (view === "year") { const d = new Date(ms); d.setFullYear(d.getFullYear() + n); go(d.getTime()); return; }
    const d = new Date(mv.y, mv.m - 1 + n, 1), y = d.getFullYear();
    if (y <= MIN || y >= MAX) return;
    try { await need(y - 1, y + 1); fail(null); } catch (e) { fail(e); return; }
    mv = { y, m: d.getMonth() + 1 }; calendar();
  }
  function calendar() {
    const d = new Date(ms), key = `${d.getFullYear()}-${d.getMonth() + 1}`;
    if (key !== mvMs) { mvMs = key; mv = { y: d.getFullYear(), m: d.getMonth() + 1 }; }      // si el tiempo cambia de mes, el calendario lo sigue
    el.querySelectorAll("#slView button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === view));
    $("#slMonth").hidden = view !== "month"; $("#slYear").hidden = view !== "year";
    if (view === "year") { $("#slCalT").textContent = d.getFullYear(); strip(); return; }
    const t = monthTitle(mv.y, mv.m), tz = api.tz(), id = `${mv.y}-${mv.m}|${todayIn(tz)}|${api.south()}|${moonIcon(0, true).length}`;
    $("#slCalT").textContent = t.charAt(0).toUpperCase() + t.slice(1);
    if (id !== painted) {
      const data = monthOf(sky, mv.y, mv.m, tz);
      if (!data) return;
      painted = id;
      $("#slMonth").innerHTML = phasesHTML(data, api.south()) + calendarHTML(data, api.south(), todayIn(tz));
      const tap = (n, k, v) => { n.dataset[k] = v; n.tabIndex = 0; };
      el.querySelectorAll("#slMonth .mphases li").forEach((li, i) => { tap(li, "j", data.phases[i].jd); li.setAttribute("role", "button"); });
      el.querySelectorAll("#slMonth td.mday:not(.empty)").forEach((td, i) => tap(td, "d", i + 1));
    }
    const here = mv.y === d.getFullYear() && mv.m === d.getMonth() + 1 ? d.getDate() : 0;
    el.querySelectorAll("#slMonth td[data-d]").forEach((td) => td.classList.toggle("sel", +td.dataset.d === here));
  }

  function strip() {
    const y = year(), a = jdOf(new Date(y, 0, 1).getTime()), b = jdOf(new Date(y + 1, 0, 1).getTime()), X = (j) => 190 + ((j - a) / (b - a)) * 900;
    if (stripY !== y) {
      stripY = y;
      let s = CYCLE.map((c, i) => `${moonAt(c.e, [10, 16 + i * 20], 16, api.south())}<text x="26" y="${20 + i * 20}">${c.name}</text><line class="sl-sl" x1="190" x2="1090" y1="${16 + i * 20}" y2="${16 + i * 20}"/>`).join("");
      let w = `M190 206`;
      for (let k = 0; k <= 730; k++) { const j = a + (k / 730) * (b - a); w += `L${X(j).toFixed(1)} ${(206 - 30 * illum(sky.elong(j))).toFixed(1)}`; }
      s += `<path class="sl-wave" d="${w}L1090 206Z"/><text x="26" y="196">Luz de la Luna</text>`;
      for (let m = 0; m < 12; m++) s += `<text class="m" x="${((X(jdOf(new Date(y, m, 1).getTime())) + X(jdOf(new Date(y, m + 1, 1).getTime()))) / 2).toFixed(1)}" y="224">${MON[m]}</text>`;
      for (const { jd: j, goal } of crossings((x) => sky.elong(x), CYCLE.map((c) => c.e), a, b)) {
        const i = CYCLE.findIndex((c) => c.e === goal), x = X(j).toFixed(1), t = msOf(j);
        s += `<g class="sl-hit" data-j="${j}"><title>${CYCLE[i].name}: ${fecha(t)} ${hora(t)}, Luna en ${SIGNS[Math.floor(sky.at(j).moon / 30)]}</title><circle class="pad" cx="${x}" cy="${16 + i * 20}" r="10"/><circle class="sl-dot ${CYCLE[i].cls}" cx="${x}" cy="${16 + i * 20}" r="5"/></g>`;
      }
      $("#slStrip").innerHTML = s + `<line id="slCur" class="sl-nowl" y1="4" y2="208"/>`;
    }
    const x = X(jd()).toFixed(1); $("#slCur").setAttribute("x1", x); $("#slCur").setAttribute("x2", x);
  }

  /** «hoy 17:34», «mañana 09:10», «ayer 22:05» o la fecha, respecto del momento que se está viendo. */
  function rel(t) { const d = Math.round((midnight(t) - midnight()) / 864e5); return `${d === 0 ? "hoy" : d === 1 ? "mañana" : d === -1 ? "ayer" : fecha(t, false)} ${hora(t)}`; }
  let hold = null;                            // el momento en que el círculo quedó en la punta derecha (fin de un ciclo = inicio del otro)
  /** La franja de al lado de la rueda: en qué punto del ciclo está la Luna y qué aspecto se forma o se deshace. */
  function now(e, asp, j) {
    const born = exactNear(sky, 0, j - e / 12.19), next = around(e)[1];
    $("#slPhase").textContent = phaseName(e);
    $("#slAge").textContent = `${born == null ? "" : `Día ${Math.floor(Math.max(0, j - born)) + 1} del ciclo · `}${Math.round(illum(e) * 100)}\u00a0% iluminada`;
    const a = asp || next, x = exactNear(sky, a.e, j + (asp ? -angDiff(e, a.e) : norm(a.e - e)) / 12.19), t = x == null ? null : msOf(x), off = x == null ? 0 : x - j;
    $("#slAsp").innerHTML = asp ? `<span class="a-ic ${a.cls}">${ASPECT[a.type].icon}</span>${a.name}` : "Entre dos aspectos";
    $("#slWhenX").textContent = asp ? (Math.abs(off) < 1 / 1440 ? "Exacto ahora" : `${off > 0 ? "Se forma" : "Se separa"} · orbe ${fmtOrb(asp.orb)} · ${t == null ? "" : `${off > 0 ? "exacto" : "fue exacto"} ${rel(t)}`}`)
      : `Sigue ${next.name.toLowerCase()}${t == null ? "" : `, ${rel(t)}`}`;
    const full = hold === ms, pos = full ? 360 : e;
    if (full) $("#slAge").textContent = "Termina un ciclo y empieza otro";
    const X = (v) => (12 + v / 0.9).toFixed(1), marks = [...CYCLE, { e: 360, cls: "conj" }];
    $("#slTrack").innerHTML = `<line class="t0" x1="12" x2="412" y1="15" y2="15"/><line class="t1" x1="12" x2="${X(pos)}" y1="15" y2="15"/>` +
      marks.map((m) => `<circle class="sl-dot ${m.cls}" cx="${X(m.e)}" cy="15" r="${asp && (asp.e === 0 ? m.e === (full || e > 180 ? 360 : 0) : m.e === asp.e) ? 9 : 5}"/>`).join("") + `<circle class="t2" cx="${X(pos)}" cy="15" r="9"/>`;
    $("#slTrack").setAttribute("aria-valuenow", Math.round(pos)); $("#slTrack").setAttribute("aria-valuetext", `${phaseName(e)}, a ${Math.floor(e)}° del Sol, ${fecha(ms)}`);
  }

  function draw() {
    const j = jd(), q = sky.at(j);
    if (!q) return;
    const e = norm(q.moon - q.sun), an = angles(j, lat, lon), cusps = cuspsAt(j, lat, lon, api.hsys()), asp = aspectOf(e), d = new Date(ms);
    cur = { q, e, an };
    $("#slW").innerHTML = wheel(q, e, an, cusps, asp);
    $("#slDate").textContent = fecha(ms); $("#slHour").textContent = hora(ms);
    $("#slMoon").innerHTML = moonIcon(e, south());
    now(e, asp, j);
    const up = altitude(sky, "moon", j, lat, lon) >= 0, day = altitude(sky, "sun", j, lat, lon) >= 0;
    $("#slVis").textContent = `La Luna está ${!up ? "bajo el horizonte" : Math.min(e, 360 - e) < 12 ? "arriba, pero no se ve" : day ? "arriba, de día" : "visible en la noche"}`;
    const row = (id, l) => `<div><dt>${badge(id)}</dt><dd><span class="g">${signHTML(Math.floor(l / 30))}</span>${SIGNS[Math.floor(l / 30)]} ${fmtPos(l)}<small>Casa ${houseOf(l, cusps)}</small></dd></div>`;
    $("#slPos").innerHTML = row("sun", q.sun) + row("moon", q.moon);
    $("#slBars").innerHTML = bars(jdOf(midnight()));
    const y0 = new Date(d.getFullYear(), 0, 1), doy = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 864e5);
    $("#slD").max = new Date(d.getFullYear(), 1, 29).getMonth() === 1 ? 365 : 364; $("#slD").value = doy; $("#slDO").textContent = `${d.getDate()} ${MON[d.getMonth()]}`;
    $("#slH").value = Math.floor(hourOf() * 4) / 4; $("#slHO").textContent = hora(ms);
    $("#slL").value = lat; $("#slLO").textContent = latTxt(lat);
    el.querySelectorAll("#slPl button").forEach((b) => b.setAttribute("aria-pressed", Math.abs(b.dataset.l - lat) < 0.06));
    calendar();
  }

  // ---------- arrastrar ----------
  // Sol = hora (una vuelta por día) · Luna = días (12° por día respecto del horizonte) · zodíaco = el año, con la hora quieta
  function drag() {
    const svg = $("#slW");
    let g = null;
    const ang = (ev) => { const b = svg.getBoundingClientRect(), x = ((ev.clientX - b.left) / b.width) * 684 - 22 - C, y = ((ev.clientY - b.top) / b.height) * 640 - C; return { a: (Math.atan2(y, -x) * 180) / Math.PI, r: Math.hypot(x, y) }; };
    svg.addEventListener("pointerdown", (ev) => {
      const hit = ev.target.closest("[data-g]")?.dataset.g, p = ang(ev), what = hit || (p.r > R1 - 4 && p.r < R0 + 6 ? "ring" : null);
      if (!what || !cur) return;
      stop(); trail = []; g = { what, a: p.a, sum: 0, ms }; svg.setPointerCapture(ev.pointerId); svg.dataset.drag = what; ev.preventDefault();
    });
    svg.addEventListener("pointermove", (ev) => {
      if (!g) return;
      const p = ang(ev); g.sum += angDiff(p.a, g.a); g.a = p.a;
      const day = (n) => { const d = new Date(g.ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()).getTime(); };
      go(g.what === "sun" ? g.ms - (g.sum / 15) * 36e5 : g.what === "moon" ? day(Math.round(g.sum / 12.19)) : day(Math.round(-g.sum / 0.9856)));
    });
    const end = () => { g = null; delete svg.dataset.drag; };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
  }

  /**
   * La línea del ciclo: al arrastrar pasan los días del ciclo que se está viendo, siempre a la misma hora (si no, la rueda daría
   * una vuelta entera por día). Al tocar un aspecto, o soltar cerca de uno, va al momento exacto. En la punta derecha el círculo
   * se queda (`hold`), aunque ya sea el ciclo siguiente; si se mantiene el dedo más allá de una punta, los días siguen solos.
   */
  function dragTrack() {
    const svg = $("#slTrack"), OUT = 7;                       // grados más allá de la punta para que siga solo
    let g = null;
    const raw = (ev) => { const b = svg.getBoundingClientRect(); return (((ev.clientX - b.left) / b.width) * 424 - 12) * 0.9; };
    const day = (k) => { const d = new Date(g.ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k, d.getHours(), d.getMinutes()).getTime(); };
    const move = (e) => {
      let k = Math.round(g.born + (g.next - g.born) * (clamp(e, 0, 360) / 360) - g.jd);
      while (jdOf(day(k)) < g.born) k++;
      while (jdOf(day(k)) >= g.next) k--;
      if (k !== g.k) { g.k = k; go(day(k)); }
    };
    const still = () => { clearTimeout(g.timer); g.timer = 0; g.dir = 0; };
    const run = async () => {
      const my = g;
      if (!my || !my.dir) return;
      my.k += my.dir; my.ran = true;
      const ok = await go(day(my.k));
      if (g !== my || !my.dir) return;
      const j = jdOf(ms);
      if (ok && j >= my.next) { my.born = my.next; my.next = exactNear(sky, 0, my.born + SYNODIC); }
      else if (ok && j < my.born) { my.next = my.born; my.born = exactNear(sky, 0, my.next - SYNODIC); }
      if (!ok || my.born == null || my.next == null) { g = null; delete svg.dataset.drag; return; }       // se acabaron los años
      my.timer = setTimeout(run, 110);
    };
    svg.addEventListener("pointerdown", (ev) => {
      if (!cur) return;
      const j = jd(), next = hold === ms ? exactNear(sky, 0, j) : null, born = next != null ? exactNear(sky, 0, next - SYNODIC) : exactNear(sky, 0, j - cur.e / 12.19), nx = next ?? (born == null ? null : exactNear(sky, 0, born + SYNODIC));
      if (born == null || nx == null) return;
      stop(); g = { ms, jd: j, born, next: nx, x: ev.clientX, e: raw(ev), moved: false, k: null, dir: 0, timer: 0, ran: false };
      svg.setPointerCapture(ev.pointerId); svg.dataset.drag = "";
    });
    svg.addEventListener("pointermove", (ev) => {
      if (!g || (!g.moved && Math.abs(ev.clientX - g.x) < 4)) return;
      g.moved = true; g.e = raw(ev);
      const dir = g.e > 360 + OUT ? 1 : g.e < -OUT ? -1 : 0;
      if (dir && dir === g.dir) return;
      still();
      if (!dir) { g.ran = false; move(g.e); return; }
      move(g.e); g.dir = dir; g.timer = setTimeout(run, 380);
    });
    const end = (ev) => {
      if (!g) return;
      const { ran, e, born, next } = g;
      still();
      if (ev.type === "pointerup" && !ran) {
        const x = clamp(e, 0, 360), a = [...CYCLE.map((c) => c.e), 360].find((v) => Math.abs(v - x) <= 6);
        if (a == null) move(x);
        else {
          const t = a === 0 ? born : a === 360 ? next : exactNear(sky, a, born + a / 12.19);
          if (t != null) { const to = Math.round(msOf(t)) + 1000; if (a === 360) hold = to; go(to); }
        }
      }
      g = null; delete svg.dataset.drag;
    };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    svg.addEventListener("keydown", (ev) => {
      const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
      if (!n) return;
      ev.preventDefault(); const d = new Date(ms); go(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()).getTime());
    });
  }

  // ---------- buscar ----------
  async function find() {
    const v = (id) => ($(id).value === "" ? null : +$(id).value), yrs = v("#fY"), a = $("#fA").value, y = year(), out = $("#slN");
    out.textContent = "Buscando…";
    try { await need(y, Math.min(MAX, y + yrs)); } catch (e) { out.textContent = ""; fail(e); return; }
    const goals = a === "" ? CYCLE.map((c) => c.e) : a === "now" ? [cur.e] : [+a], end = new Date(ms); end.setFullYear(y + yrs);
    hits = search(sky, { goals, from: jd() + (a === "now" ? 1 : 0), to: jdOf(end.getTime()), moonSign: v("#fM"), sunSign: v("#fS"), house: v("#fC"), up: v("#fU") == null ? null : !!v("#fU"), lat, lon, sys: api.hsys() });
    const years = yrs === 1 ? "el próximo año" : `los próximos ${yrs} años`;
    out.textContent = hits.length ? `${hits.length} ${hits.length === 1 ? "momento" : "momentos"} en ${years}${hits.length > 120 ? ". Se muestran los primeros 120" : ""}. Tocá uno para verlo en la rueda.` : `Ninguno en ${years}. Probá con más años o con menos condiciones.`;
    $("#slHits").innerHTML = hits.slice(0, 120).map((h) => {
      const t = msOf(h.jd), c = CYCLE.find((x) => x.e === h.goal);
      return `<li><button type="button" data-j="${h.jd}"><span class="sl-hm">${moonIcon(h.goal, south())}</span><span><strong>${fecha(t)} · ${hora(t)}</strong><small>${c ? c.name : phaseName(h.goal)} · Luna en ${SIGNS[Math.floor(h.moon / 30)]}, casa ${h.house}</small></span></button></li>`;
    }).join("");
  }

  return {
    /** `month`: se llega pidiendo el calendario (#luna o #luna/AAAA-M), así que se abre en el mes y se baja hasta ahí. */
    async show({ month = false, y = null, m = null } = {}) {
      if (!built) build();
      stripY = null; painted = "";
      if (month) { view = "month"; mvMs = ""; }
      await go(ms, { keep: !!sky.parts.length });
      if (!anchor) setAnchor();
      if (!month) return;
      if (y > MIN && y < MAX && m >= 1 && m <= 12) { try { await need(y - 1, y + 1); mv = { y, m }; calendar(); } catch (e) { fail(e); } }
      const r = $("#slCal").getBoundingClientRect(); scrollTo({ top: scrollY + r.top - 76 });
    },
    /** Cambió el estilo de la app: se vuelve a dibujar todo. */
    redraw() { if (built && sky.parts.length) { stripY = null; painted = ""; draw(); } },
    stop,
    /** Para las pruebas. */
    state: () => ({ ms, lat, freeze, ...cur }),
  };
}
