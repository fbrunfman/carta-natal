// Matriz de aspectos en escalera: cada planeta es un círculo en la diagonal y, a su izquierda, un símbolo
// por cada aspecto que forma con los anteriores. Sin DOM: devuelve HTML (también se puede probar en node).
import { ASPECT, BODY, badge, esc, fmtOrb, orbCode } from "./astro-data.js";

const phaseText = (a) => (a.applying === null || a.applying === undefined ? "" : a.applying ? " · aplicativo" : " · separativo");

/** Texto de un aspecto para el tooltip y la línea de información. */
export function aspectText(a) {
  return `${BODY[a.a].name} ${ASPECT[a.type].name.toLowerCase()} ${BODY[a.b].name} · orbe ${fmtOrb(a.orb)}${phaseText(a)}`;
}

/** Cómo se lee la matriz: va en el botón de información (en pergamino el orbe se escribe distinto y tiene su propio texto). */
export const ORB_LEGEND = `<strong class="orb-tip-h">Cómo leer la matriz</strong>` +
  `<div class="orb-legend"><p>Cada celda muestra el aspecto y su orbe: grados, una letra y minutos.</p>` +
  `<p><strong>A</strong> · aplicativo: se acerca al exacto.<br><strong>S</strong> · separativo: se aleja.</p>` +
  `<p class="orb-tip-ex"><strong>1S28</strong> 1°28′, separativo</p></div>` +
  `<div class="orb-legend2"><p>El número de cada celda es el orbe, en grados y minutos. Si se acerca al exacto (aplicativo) o se aleja (separativo) se ve al pasar el cursor.</p></div>`;

/**
 * @param chart carta natal ({bodies, aspects})
 * @param orbMax orbe máximo en grados
 */
export function stairHTML(chart, orbMax) {
  const ids = chart.bodies.map((b) => b.id);        // el Ascendente y el Medio Cielo no forman aspectos
  const found = new Map();
  for (const a of chart.aspects) {
    if (a.orb > orbMax) continue;
    found.set(`${a.a}|${a.b}`, a);
    found.set(`${a.b}|${a.a}`, a);
  }

  let html = `<div class="stair" style="--n:${ids.length}" role="table" aria-label="Matriz de aspectos">`;
  ids.forEach((row, i) => {
    html += `<div class="srow" role="row">`;
    for (let j = 0; j < i; j++) {
      const a = found.get(`${ids[j]}|${row}`);
      if (!a) { html += `<div class="sc" role="cell"></div>`; continue; }
      const T = ASPECT[a.type];
      const text = esc(aspectText(a));
      html += `<div class="sc hit" role="cell" data-a="${ids[j]}" data-b="${row}" data-t="${a.type}" data-info="${text}" title="${text}">` +
        `<span class="a-ic ${T.cls}">${T.icon}</span><span class="a-or">${orbCode(a.orb, a.applying)}</span><span class="a-or2">${fmtOrb(a.orb)}</span></div>`;
    }
    html += `<div class="sc diag" role="columnheader">${badge(row)}</div></div>`;
  });
  return html + `</div><p class="fine tight" id="stairInfo" aria-live="polite"></p>`;
}
