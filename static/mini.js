// La rueda chica de «Última carta abierta» (Inicio): signos, casas, planetas y aspectos, sin números. Sin DOM: devuelve el SVG.
// Usa las clases de la rueda grande (`.wheel .sg-…`, `.asp-…`), así lleva siempre los mismos colores.
import { ELEMENT, discWheel } from "./astro-data.js";
import { SIGN_SVG, glyphAt } from "./glyphs.js";
import { spreadRing } from "./layout.js";

const D = Math.PI / 180, OUT = 97, IN = 79, PL = 66, ASP = 52;
const f = (n) => Math.round(n * 100) / 100;
/** @param pos {lon: {sun…, asc, mc}, cusps?, all: [[a, b, tipo, orbe]]} · @param bodies ids · @param hide tipos de aspecto apagados */
export function miniWheel(pos, bodies, hide = new Set()) {
  const asc = pos.cusps ? pos.lon.asc : 0;
  const pt = (r, lon) => { const a = (lon - asc) * D; return [f(-r * Math.cos(a)), f(r * Math.sin(a))]; };
  const line = (cls, r1, r2, lon) => { const [a, b] = pt(r1, lon), [c, d] = pt(r2, lon); return `<line class="${cls}" x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`; };
  let s = "";
  for (let i = 0; i < 12; i++) {
    const p = [pt(OUT, i * 30), pt(OUT, i * 30 + 30), pt(IN, i * 30 + 30), pt(IN, i * 30)].map((x) => x.join(" "));
    s += `<path class="sg sg-${ELEMENT[i % 4]}" d="M${p[0]}A${OUT} ${OUT} 0 0 0 ${p[1]}L${p[2]}A${IN} ${IN} 0 0 1 ${p[3]}Z"/>${glyphAt(SIGN_SVG[i], ...pt((OUT + IN) / 2, i * 30 + 15), 13.5, "sgn")}`;
  }
  s += `<circle class="ring" r="${OUT}"/><circle class="ring" r="${IN}"/><circle class="ring thin" r="${ASP}"/>`;
  const angs = [asc, pos.lon.mc, asc + 180, pos.lon.mc + 180], near = (x, y) => Math.abs((((x - y + 540) % 360) + 360) % 360 - 180) < 0.5, onAngle = (c) => angs.some((a) => near(c, a));
  if (pos.cusps) pos.cusps.forEach((c, i) => { s += line(`cusp-in${i % 3 || !onAngle(c) ? "" : " axis"}`, ASP, IN, c); });
  if (pos.cusps && pos.lon.mc !== undefined) for (const a of angs) if (!pos.cusps.some((c) => near(c, a))) s += line("cusp-in axis", ASP, IN, a);      // signos enteros: los ángulos caen dentro de una casa
  for (const [a, b, type, orb] of pos.all || pos.asp || []) {
    if (type === "conjunction" || hide.has(type)) continue;
    const [x1, y1] = pt(ASP, pos.lon[a]), [x2, y2] = pt(ASP, pos.lon[b]);
    s += `<line class="asp asp-${type} ${orb < 1 ? "t1" : orb < 3 ? "t2" : "t3"}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  const at = spreadRing(bodies.map((id) => ({ id, lon: pos.lon[id] })), 14);
  for (const id of bodies) s += discWheel(id, ...pt(PL, at[id]), 15.5);
  return `<svg class="wheel mini" viewBox="-99 -99 198 198" aria-hidden="true" focusable="false">${s}</svg>`;
}
