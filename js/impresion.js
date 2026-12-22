// Hoja de impresión del Gantt: una tabla con las columnas elegidas y la línea de tiempo a la derecha,
// ajustada al ancho del papel (todo en porcentajes), con el encabezado repetido en cada página.
// app.js prepara las filas; aquí solo se arma el HTML.
import { h } from './util.js';
import { parseISO, addDaysISO, toISO } from './calendario.js';

const DAY = 86400000;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const COLUMNAS_IMPRESION = [
  { k: 'duracion', t: 'Duración', w: 7 },
  { k: 'comienzo', t: 'Comienzo', w: 8 },
  { k: 'fin', t: 'Fin', w: 8 },
  { k: 'pct', t: '%', w: 5 },
  { k: 'recursos', t: 'Recursos', w: 11 },
];

const fecha = iso => new Date(parseISO(iso));
const inicioMes = iso => { const d = fecha(iso); return toISO(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
const sumarMeses = (iso, n) => { const d = fecha(iso); return toISO(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)); };
const inicioTrimestre = iso => { const d = fecha(iso); return toISO(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1)); };
const inicioAnio = iso => toISO(Date.UTC(fecha(iso).getUTCFullYear(), 0, 1));
const lunes = iso => addDaysISO(iso, -((fecha(iso).getUTCDay() + 6) % 7));

// Escala según lo que dura el proyecto: niveles de arriba y de abajo, y cómo redondear los extremos
function escalaPara(dias) {
  const mes = { sig: a => sumarMeses(a, 1), txt: a => `${MESES[fecha(a).getUTCMonth()]} ${fecha(a).getUTCFullYear()}` };
  if (dias <= 24) return {
    arriba: mes, abajo: { sig: a => addDaysISO(a, 1), txt: a => String(+a.slice(8)) },
    ini: a => addDaysISO(a, -1), fin: a => addDaysISO(a, 1),
  };
  if (dias <= 200) return {
    arriba: mes, abajo: { sig: a => addDaysISO(lunes(a), 7), txt: a => String(+a.slice(8)) },
    ini: lunes, fin: a => addDaysISO(lunes(addDaysISO(a, -1)), 7),
  };
  const trimestre = { sig: a => sumarMeses(inicioTrimestre(a), 3), txt: a => `T${Math.floor(fecha(a).getUTCMonth() / 3) + 1} ${fecha(a).getUTCFullYear()}` };
  if (dias <= 1000) return {
    arriba: trimestre, abajo: { sig: a => sumarMeses(a, 1), txt: a => MESES[fecha(a).getUTCMonth()] },
    ini: inicioMes, fin: a => sumarMeses(addDaysISO(a, -1), 1),
  };
  return {
    arriba: { sig: a => toISO(Date.UTC(fecha(a).getUTCFullYear() + 1, 0, 1)), txt: a => String(fecha(a).getUTCFullYear()) },
    abajo: { sig: a => sumarMeses(inicioTrimestre(a), 3), txt: a => `T${Math.floor(fecha(a).getUTCMonth() / 3) + 1}` },
    ini: inicioTrimestre, fin: a => sumarMeses(inicioTrimestre(addDaysISO(a, -1)), 3),
  };
}

// filas: [{ nombre, nivel, numero, epica, gruesa, hito, inicio, finX (exclusivo), duracion, comienzo, fin, pct, recursos, critica, lbInicio, lbFinX }]
export function hojaImpresion({ titulo, subtitulo, filas, columnas, hoy, verLineaBase, verCritica, fmtCorta }) {
  const conFechas = filas.filter(f => f.inicio);
  const extremos = conFechas.flatMap(f => [f.inicio, f.finX, verLineaBase && f.lbInicio, verLineaBase && f.lbFinX]).filter(Boolean).sort();
  const desde = extremos[0] || hoy, hasta = extremos[extremos.length - 1] || addDaysISO(hoy, 30);
  const esc = escalaPara((parseISO(hasta) - parseISO(desde)) / DAY);
  const t0 = esc.ini(desde), t1 = esc.fin(hasta);
  const total = (parseISO(t1) - parseISO(t0)) / DAY;
  const P = iso => Math.max(0, Math.min(100, (parseISO(iso) - parseISO(t0)) / DAY / total * 100));

  const cortes = nivel => {
    const out = [];
    for (let a = t0; a < t1;) { const b = nivel.sig(a); out.push([a, b < t1 ? b : t1, nivel.txt(a)]); a = b; }
    return out;
  };
  const arriba = cortes(esc.arriba), abajo = cortes(esc.abajo);
  // Si hay muchos tramos, el texto va solo en uno de cada pocos para que no se encime
  const tramos = (lista, cls) => {
    const paso = Math.ceil(lista.length / 24);
    return lista.map(([a, b, txt], i) => h('div', { class: cls, style: `left:${P(a)}%;width:${P(b) - P(a)}%` }, i % paso ? null : h('span', {}, txt)));
  };

  // Líneas verticales de cada fila: las del nivel de abajo si no son demasiadas
  const lineas = (abajo.length <= 70 ? abajo : arriba).slice(1).map(([a]) => P(a));
  const fuertes = new Set(arriba.slice(1).map(([a]) => P(a)));
  const xHoy = hoy >= t0 && hoy < t1 ? P(hoy) : null;

  const anchoTabla = 4 + 28 + columnas.reduce((n, k) => n + COLUMNAS_IMPRESION.find(c => c.k === k).w, 0);
  const colgroup = h('colgroup', {},
    h('col', { style: 'width:4%' }), h('col', { style: 'width:28%' }),
    ...columnas.map(k => h('col', { style: `width:${COLUMNAS_IMPRESION.find(c => c.k === k).w}%` })),
    h('col', { style: `width:${Math.max(20, 100 - anchoTabla)}%` }));

  const thead = h('thead', {}, h('tr', {},
    h('th', { class: 'num' }, 'Id'), h('th', {}, 'Nombre'),
    ...columnas.map(k => h('th', { class: k === 'recursos' ? '' : 'num' }, COLUMNAS_IMPRESION.find(c => c.k === k).t)),
    h('th', { class: 'tiempo' }, h('div', { class: 'escala-imp' },
      h('div', { class: 'nivel' }, tramos(arriba, 'tramo')),
      h('div', { class: 'nivel' }, tramos(abajo, 'tramo'))))));

  const barra = f => {
    const out = [];
    if (verLineaBase && f.lbInicio) {
      out.push(f.lbInicio === f.lbFinX
        ? h('div', { class: 'imp-lb-hito', style: `left:${P(f.lbInicio)}%` })
        : h('div', { class: 'imp-lb', style: `left:${P(f.lbInicio)}%;width:${P(f.lbFinX) - P(f.lbInicio)}%` }));
    }
    if (!f.inicio) return out;
    const izq = P(f.inicio), ancho = P(f.finX) - izq;
    const critica = verCritica && f.critica ? ' critica' : '';
    if (f.hito) out.push(h('div', { class: 'imp-hito' + critica, style: `left:${izq}%` }));
    else if (f.epica) out.push(h('div', { class: (f.gruesa ? 'imp-epica-gruesa' : 'imp-epica') + critica, style: `left:${izq}%;width:${ancho}%` },
      f.pct ? h('div', { class: 'imp-avance', style: `width:${f.pct}%` }) : null));
    else out.push(h('div', { class: 'imp-barra' + critica, style: `left:${izq}%;width:${ancho}%` + (f.color ? `;background:${f.color}` : '') },
      f.pct ? h('div', { class: 'imp-avance', style: `width:${f.pct}%` }) : null));
    // Fecha al lado de la barra cuando hay espacio a la derecha
    const etiqueta = f.hito ? fmtCorta(f.comienzo) : f.epica ? `${fmtCorta(f.comienzo)} – ${fmtCorta(f.fin)}` : '';
    // A la derecha si cabe; si no, a la izquierda; si tampoco, dentro de la barra (nunca encima de la tabla)
    if (etiqueta) {
      const fin = izq + ancho;
      const lugar = fin < 72 ? ['', `left:calc(${fin}% + 6px)`]
        : izq > 24 ? ['', `right:calc(${100 - izq}% + 6px)`]
        : [f.epica && f.gruesa ? ' dentro' : ' debajo', `right:calc(${100 - fin}% + 4px)`];
      out.push(h('span', { class: 'imp-etiqueta' + lugar[0], style: lugar[1] }, etiqueta));
    }
    return out;
  };

  const celda = (f, k) => {
    const v = { duracion: f.duracion, comienzo: f.comienzo ? fmtCorta(f.comienzo) : '', fin: f.fin ? fmtCorta(f.fin) : '', pct: f.epica && !f.inicio ? '' : `${f.pct || 0}%`, recursos: f.recursos || '' }[k];
    return h('td', { class: k === 'recursos' ? 'recursos' : 'num' }, v);
  };

  const tbody = h('tbody', {}, filas.map(f => h('tr', { class: [f.epica && 'epica', f.hito && 'hito', verCritica && f.critica && !f.epica && 'critica'].filter(Boolean).join(' ') },
    h('td', { class: 'num' }, f.numero),
    h('td', { class: 'nombre', style: `padding-left:${2 + (f.nivel - 1) * 4}mm` }, f.nombre || '(sin nombre)'),
    ...columnas.map(k => celda(f, k)),
    h('td', { class: 'tiempo' },
      ...lineas.map(x => h('div', { class: 'imp-linea' + (fuertes.has(x) ? ' fuerte' : ''), style: `left:${x}%` })),
      xHoy != null ? h('div', { class: 'imp-hoy', style: `left:${xHoy}%` }) : null,
      ...barra(f)))));

  const leyenda = h('div', { class: 'imp-leyenda' },
    h('span', {}, h('i', { class: 'imp-barra muestra' }), 'Tarea'),
    verCritica ? h('span', {}, h('i', { class: 'imp-barra critica muestra' }), 'Ruta crítica') : null,
    h('span', {}, h('i', { class: 'imp-epica-gruesa muestra' }), 'Épica'),
    h('span', {}, h('i', { class: 'imp-hito muestra' }), 'Hito'),
    h('span', {}, h('i', { class: 'imp-avance muestra' }), 'Avance'),
    verLineaBase ? h('span', {}, h('i', { class: 'imp-lb muestra' }), 'Línea base') : null,
    xHoy != null ? h('span', {}, h('i', { class: 'imp-hoy muestra' }), 'Hoy') : null);

  return h('div', { id: 'hojaImpresion' },
    h('header', { class: 'imp-cabecera' },
      h('div', {}, h('h1', {}, titulo), h('p', {}, subtitulo)),
      leyenda),
    filas.length ? h('table', { class: 'imp-tabla' }, colgroup, thead, tbody) : h('p', {}, 'No hay filas para imprimir.'));
}
