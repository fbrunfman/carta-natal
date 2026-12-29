// Zoom y pantalla completa de la rueda. El zoom cambia el viewBox del <svg> (la rueda se redibuja nítida, no se estira
// una imagen) y solo toca la rueda: las tablas y la página quedan como están.
//   · compu: Ctrl o ⌘ + rueda del mouse, o pellizco en el trackpad; acercada, la rueda (o dos dedos en el trackpad)
//     y arrastrar con el mouse la mueven. En pantalla completa la rueda del mouse acerca sola.
//   · celular y tablet: pellizcar con dos dedos; acercada, un dedo la mueve.
//   · botones arriba a la derecha de la rueda: −, %, +, volver a la rueda entera, pantalla completa.
// La pantalla completa deja solo la rueda (con el nombre y los datos) y pide la pantalla completa del navegador si la
// hay (en el iPhone no: ahí ocupa toda la ventana). Se sale con Esc o con el mismo botón.

const MAX = 6, STEP = 1.4;
const IC = {
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M6 12h12M12 6v12"/>',
  fit: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;

/** ctx: { info(): { title, sub } para el encabezado de la pantalla completa } */
export function initZoom(svg, ctx) {
  const fig = svg.parentElement, root = document.documentElement;
  let base = null;            // [x, y, w, h] del viewBox sin zoom (lo pone wheel.js en cada dibujo)
  let k = 1, cx = 0, cy = 0;  // zoom y centro de la vista, en unidades del viewBox
  let key = null, full = false, realFull = false;

  const bar = document.createElement("div");
  bar.className = "wz";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Zoom de la rueda");
  bar.innerHTML =
    `<button type="button" class="wz-z" data-z="out" aria-label="Alejar">${icon("minus")}</button>` +
    `<span class="wz-z wz-pct" aria-live="polite"></span>` +
    `<button type="button" data-z="in" aria-label="Acercar" title="Acercar (también Ctrl o ⌘ + rueda del mouse, o pellizcando)">${icon("plus")}</button>` +
    `<button type="button" class="wz-z" data-z="fit" aria-label="Ver la rueda entera" title="Ver la rueda entera">${icon("fit")}</button>` +
    `<span class="wz-sep" aria-hidden="true"></span>` +
    `<button type="button" data-z="full" aria-label="Pantalla completa" title="Pantalla completa">${icon("full")}</button>`;
  const head = document.createElement("div");
  head.className = "wf-head";
  head.innerHTML = `<strong></strong><span></span>`;
  fig.append(bar, head);

  const readBase = () => {
    const v = (svg.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    return v.length === 4 && v.every(Number.isFinite) ? v : null;
  };
  function clamp() {
    k = Math.min(MAX, Math.max(1, k));
    const w = base[2] / k, h = base[3] / k;
    const x0 = base[0] + w / 2, x1 = base[0] + base[2] - w / 2;
    const y0 = base[1] + h / 2, y1 = base[1] + base[3] - h / 2;
    cx = Math.min(x1, Math.max(x0, cx));
    cy = Math.min(y1, Math.max(y0, cy));
  }
  function paint() {
    if (!base) return;
    clamp();
    const w = base[2] / k, h = base[3] / k;
    svg.setAttribute("viewBox", k === 1 ? base.join(" ") : `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
    const zoomed = k > 1.001;
    svg.classList.toggle("zoomed", zoomed);
    bar.classList.toggle("on", zoomed);
    bar.querySelector(".wz-pct").textContent = `${Math.round(k * 100)} %`;
    bar.querySelector('[data-z="out"]').disabled = !zoomed;
    bar.querySelector('[data-z="in"]').disabled = k >= MAX;
  }
  /** Lleva el zoom a nk dejando quieto el punto (px, py) del viewBox (por ejemplo, el que está bajo el cursor). */
  function zoomAt(nk, px, py) {
    if (!base) return;
    nk = Math.min(MAX, Math.max(1, nk));
    const f = k / nk;
    cx = px + (cx - px) * f;
    cy = py + (cy - py) * f;
    k = nk;
    paint();
  }
  /** Punto del viewBox (con el zoom de ahora) que está en la posición de pantalla (x, y). */
  function toView(x, y) {
    const r = svg.getBoundingClientRect(), w = base[2] / k, h = base[3] / k;
    const s = Math.min(r.width / w, r.height / h);           // preserveAspectRatio: xMidYMid meet
    const ox = r.left + (r.width - w * s) / 2, oy = r.top + (r.height - h * s) / 2;
    return [cx - w / 2 + (x - ox) / s, cy - h / 2 + (y - oy) / s, s];
  }
  const center = () => [cx, cy];

  function place() {
    if (full) { bar.style.right = bar.style.top = ""; return; }      // en pantalla completa va fija arriba a la derecha (style.css)
    const f = fig.getBoundingClientRect(), r = svg.getBoundingClientRect();
    bar.style.right = `${Math.max(0, Math.round(f.right - r.right + 6))}px`;
    bar.style.top = `${Math.round(r.top - f.top + 6)}px`;
  }
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => place()).observe(svg);
  addEventListener("resize", place);

  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !base) return;
    const z = b.dataset.z;
    if (z === "in") zoomAt(k * STEP, ...center());
    else if (z === "out") zoomAt(k / STEP, ...center());
    else if (z === "fit") { k = 1; paint(); }
    else if (z === "full") setFull(!full);
  });

  // ---- mouse y trackpad ---------------------------------------------------------------------------------------
  svg.addEventListener("wheel", (e) => {
    if (!base) return;
    const pinch = e.ctrlKey || e.metaKey;           // el pellizco del trackpad llega como rueda con Ctrl
    if (pinch || full) {
      e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const [px, py] = toView(e.clientX, e.clientY);
      zoomAt(k * Math.exp(-Math.max(-60, Math.min(60, d)) * (pinch ? 0.006 : 0.0025)), px, py);
    } else if (k > 1.001) {                         // acercada: la rueda del mouse (o dos dedos) la mueve
      e.preventDefault();
      const [, , s] = toView(e.clientX, e.clientY);
      cx += e.deltaX / s; cy += e.deltaY / s;
      paint();
    }
  }, { passive: false });

  let drag = null, swallow = false;
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || k <= 1.001 || !base) return;
    drag = { x: e.clientX, y: e.clientY, cx, cy, moved: false, id: e.pointerId };
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) { drag.moved = true; svg.setPointerCapture(e.pointerId); svg.classList.add("panning"); }
    const [, , s] = toView(e.clientX, e.clientY);
    cx = drag.cx - dx / s; cy = drag.cy - dy / s;
    paint();
  });
  const endDrag = () => {
    if (drag?.moved) { swallow = true; setTimeout(() => { swallow = false; }, 0); }
    drag = null;
    svg.classList.remove("panning");
  };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);
  svg.addEventListener("click", (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);

  // ---- dedos ----------------------------------------------------------------------------------------------------
  let touch = null;
  const tdist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const tmid = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  svg.addEventListener("touchstart", (e) => {
    if (!base) return;
    if (e.touches.length === 2) {
      const [mx, my] = tmid(e.touches);
      touch = { pinch: true, d0: tdist(e.touches), k0: k, p: toView(mx, my), moved: true };
      e.preventDefault();
    } else if (e.touches.length === 1 && k > 1.001) {
      const t = e.touches[0];
      touch = { pinch: false, x: t.clientX, y: t.clientY, cx, cy, moved: false };
    }
  }, { passive: false });
  svg.addEventListener("touchmove", (e) => {
    if (!touch) return;
    if (touch.pinch && e.touches.length === 2) {
      e.preventDefault();
      const nk = touch.k0 * tdist(e.touches) / touch.d0;
      // el punto que estaba bajo los dedos queda bajo los dedos
      const [mx, my] = tmid(e.touches);
      k = Math.min(MAX, Math.max(1, nk));
      clamp();
      const [vx, vy] = toView(mx, my);
      cx += touch.p[0] - vx; cy += touch.p[1] - vy;
      paint();
    } else if (!touch.pinch && e.touches.length === 1) {
      const t = e.touches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
      if (!touch.moved && Math.hypot(dx, dy) < 6) return;
      touch.moved = true;
      e.preventDefault();
      const [, , s] = toView(t.clientX, t.clientY);
      cx = touch.cx - dx / s; cy = touch.cy - dy / s;
      paint();
    }
  }, { passive: false });
  svg.addEventListener("touchend", (e) => {
    if (!touch) return;
    if (touch.moved) e.preventDefault();          // un arrastre o un pellizco no es un toque (no abre la ficha)
    if (e.touches.length === 0) touch = null;
    else if (e.touches.length === 1 && touch.pinch) touch = null;
  }, { passive: false });
  // Safari: que el pellizco sobre la rueda no agrande toda la página
  for (const ev of ["gesturestart", "gesturechange"]) svg.addEventListener(ev, (e) => e.preventDefault());

  // ---- pantalla completa -----------------------------------------------------------------------------------------
  function setFull(on) {
    if (on === full) return;
    full = on;
    root.toggleAttribute("data-wfull", on);
    const b = bar.querySelector('[data-z="full"]');
    b.innerHTML = icon(on ? "exit" : "full");
    b.setAttribute("aria-label", on ? "Salir de la pantalla completa (Esc)" : "Pantalla completa");
    b.title = on ? "Salir (Esc)" : "Pantalla completa";
    if (on) {
      const i = ctx.info();
      head.querySelector("strong").textContent = i.title || "";
      head.querySelector("span").textContent = i.sub || "";
      const rq = root.requestFullscreen || root.webkitRequestFullscreen;
      if (rq) {
        try {
          const p = rq.call(root, { navigationUI: "hide" });
          realFull = true;
          p?.catch?.(() => { realFull = false; });
        } catch { realFull = false; }
      }
    } else if (realFull) {
      realFull = false;
      const fe = document.fullscreenElement || document.webkitFullscreenElement;
      if (fe) (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch?.(() => {});
    }
    requestAnimationFrame(place);
  }
  for (const ev of ["fullscreenchange", "webkitfullscreenchange"]) {
    document.addEventListener(ev, () => {
      if (!(document.fullscreenElement || document.webkitFullscreenElement) && full && realFull) { realFull = false; setFull(false); }
    });
  }
  document.addEventListener("keydown", (e) => {
    if (!full || e.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { e.preventDefault(); setFull(false); }
    else if ((e.key === "+" || e.key === "=") && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomAt(k * STEP, ...center()); }
    else if (e.key === "-" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomAt(k / STEP, ...center()); }
    else if (e.key === "0") { e.preventDefault(); k = 1; paint(); }
  });
  addEventListener("hashchange", () => setFull(false));

  // al imprimir sale la rueda entera
  addEventListener("beforeprint", () => { if (base) svg.setAttribute("viewBox", base.join(" ")); });
  addEventListener("afterprint", paint);

  return {
    /** Después de cada dibujo de la rueda: recupera el zoom (otra carta: vuelve a la rueda entera). */
    apply(chartKey) {
      base = readBase();
      if (base) svg.dataset.base = base.join(" ");          // print.js: la hoja siempre lleva la rueda entera
      if (!base) return;
      if (chartKey !== key) { key = chartKey; k = 1; cx = base[0] + base[2] / 2; cy = base[1] + base[3] / 2; }
      paint();
      place();
    },
    exitFull: () => setFull(false),
  };
}
