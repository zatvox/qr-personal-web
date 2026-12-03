// ============================================================
// TARJETA IMPRIMIBLE — dibujo de frente y dorso en canvas.
// Todo se dibuja en MILÍMETROS (el canvas se escala), así el mismo
// código sirve para la vista previa (baja resolución) y para el PDF
// (600 dpi). Medidas: 90×50 mm de corte + 3 mm de sangrado.
// Sin dependencias salvo la librería de QR (ver qr.js).
// ============================================================
import { CONFIG } from './config.js';
import { colorTextoLegible, esHexValido, mezclarConBlanco, cargarGoogleFont } from './utils.js';
import { matrizQR } from './qr.js';

export const MEDIDAS = { W: 90, H: 50, SANGRADO: 3 };

export const LAYOUTS = [
  { id: 'clasica',  nombre: 'Clásica',      rubro: 'Corporativo' },
  { id: 'lateral',  nombre: 'Lateral',      rubro: 'Profesionales' },
  { id: 'franja',   nombre: 'Franja',       rubro: 'Comercio y ventas' },
  { id: 'minimal',  nombre: 'Minimal',      rubro: 'Arquitectura y diseño' },
  { id: 'oscura',   nombre: 'Oscura',       rubro: 'Legal y finanzas' },
  { id: 'diagonal', nombre: 'Diagonal',     rubro: 'Transporte y marketing' },
  { id: 'qrfrente', nombre: 'QR al frente', rubro: 'Eventos y digital' },
  { id: 'centrada', nombre: 'Centrada',     rubro: 'Bodas y eventos' },
  { id: 'banda',    nombre: 'Banda',        rubro: 'Contabilidad y servicios' },
  { id: 'circulos', nombre: 'Círculos',     rubro: 'Creativos y educación' },
  { id: 'obra',     nombre: 'Obra',         rubro: 'Construcción e industria' },
  { id: 'inmo',     nombre: 'Inmobiliaria', rubro: 'Bienes raíces' },
  { id: 'cafe',     nombre: 'Rústica',      rubro: 'Gastronomía y café' },
  { id: 'salud',    nombre: 'Bienestar',    rubro: 'Salud y belleza' },
  { id: 'tech',     nombre: 'Tech',         rubro: 'Tecnología' },
];

export const ESCALAS = { pequeno: 0.88, normal: 1, grande: 1.14 };

export const CONFIG_DEFECTO = {
  layout: 'clasica',
  colorP: null, colorS: null,            // null = usar los colores del perfil
  fuenteTitulo: null, fuenteTexto: null, // null = usar las fuentes del perfil
  textoEscala: 'normal',
  qrEscala: 'normal',
  mostrar: { telefono: true, email: true, web: true, direccion: false },
};

/** Mezcla lo guardado con los valores por defecto y los del perfil, validando todo */
export function normalizarConfig(guardada, perfil) {
  const g = guardada && typeof guardada === 'object' ? guardada : {};
  const cfg = {
    layout: LAYOUTS.some(l => l.id === g.layout) ? g.layout : CONFIG_DEFECTO.layout,
    colorP: esHexValido(g.colorP) ? g.colorP : null,
    colorS: esHexValido(g.colorS) ? g.colorS : null,
    fuenteTitulo: CONFIG.FUENTES_DISPONIBLES.includes(g.fuenteTitulo) ? g.fuenteTitulo : null,
    fuenteTexto: CONFIG.FUENTES_DISPONIBLES.includes(g.fuenteTexto) ? g.fuenteTexto : null,
    textoEscala: ESCALAS[g.textoEscala] ? g.textoEscala : 'normal',
    qrEscala: ESCALAS[g.qrEscala] ? g.qrEscala : 'normal',
    mostrar: { ...CONFIG_DEFECTO.mostrar, ...(g.mostrar && typeof g.mostrar === 'object' ? g.mostrar : {}) },
  };
  const p = perfil || {};
  cfg.P = cfg.colorP || (esHexValido(p.tema_color_primario) ? p.tema_color_primario : CONFIG.TEMA_PRIMARIO_DEFECTO);
  cfg.S = cfg.colorS || (esHexValido(p.tema_color_secundario) ? p.tema_color_secundario : CONFIG.TEMA_SECUNDARIO_DEFECTO);
  cfg.tf = cfg.fuenteTitulo || (CONFIG.FUENTES_DISPONIBLES.includes(p.tema_fuente_titulo) ? p.tema_fuente_titulo : CONFIG.FUENTE_TITULO_DEFECTO);
  cfg.tx = cfg.fuenteTexto || (CONFIG.FUENTES_DISPONIBLES.includes(p.tema_fuente_texto) ? p.tema_fuente_texto : CONFIG.FUENTE_TEXTO_DEFECTO);
  return cfg;
}

/** Lo que se guarda en la BD (sin los valores derivados) */
export function configParaGuardar(cfg) {
  return {
    layout: cfg.layout, colorP: cfg.colorP, colorS: cfg.colorS,
    fuenteTitulo: cfg.fuenteTitulo, fuenteTexto: cfg.fuenteTexto,
    textoEscala: cfg.textoEscala, qrEscala: cfg.qrEscala, mostrar: { ...cfg.mostrar },
  };
}

/** Datos del perfil que aparecen en la tarjeta */
export function datosDeTarjeta(perfil) {
  const url = `${CONFIG.SITE_BASE_URL}/u/${perfil.slug}`;
  const sinProto = (s) => String(s || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  return {
    nombre: perfil.nombre_completo || 'Tu nombre',
    cargo: [perfil.cargo, perfil.empresa].filter(Boolean).join(' · '),
    telefono: perfil.telefono || '',
    email: perfil.mostrar_email ? (perfil.email_contacto || '') : '',
    web: sinProto(perfil.redes?.web),
    direccion: perfil.direccion || '',
    url: `${url}?s=qr`,          // el QR marca su origen para las estadísticas
    urlCorta: sinProto(url),
  };
}

// ---------- utilidades de color ----------
function luminancia(hex) {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const TINTA = '#1F2430';

// ---------- primitivas de dibujo (todo en mm) ----------
function rect(ctx, x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function circ(ctx, x, y, r, color, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
}
function poly(ctx, pts, color) {
  ctx.fillStyle = color; ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/**
 * Parte `s` en `n` líneas que quepan en maxPx (px del canvas ×10).
 * n=2 → corte equilibrado; n≥3 → voraz. `quebrar` permite cortar palabras
 * largas (URLs); `elipsis` recorta con "…" como último recurso.
 */
function repartir(ctx, s, maxPx, n, o = {}) {
  const w = (t) => ctx.measureText(t).width;
  const tok = [];
  for (const p of s.split(/\s+/).filter(Boolean)) {
    if (!o.quebrar || w(p) <= maxPx) { tok.push({ t: p, pg: false }); continue; }
    // URLs y correos: se cortan primero después de "/" o "@"; solo si una pieza aún no cabe, por letras
    let primero = true;
    for (const pieza of p.split(/(?<=[\/@])/)) {
      let tr = '';
      for (const ch of pieza) {
        if (tr && w(tr + ch) > maxPx) { tok.push({ t: tr, pg: !primero }); primero = false; tr = ''; }
        tr += ch;
      }
      if (tr) { tok.push({ t: tr, pg: !primero }); primero = false; }
    }
  }
  if (!tok.length) return null;
  const unir = (arr) => arr.reduce((r, k, i) => (i ? r + (k.pg ? '' : ' ') + k.t : k.t), '');
  if (n === 2 && !o.elipsis) {
    let mejor = null;
    for (let i = 1; i < tok.length; i++) {
      const A = unir(tok.slice(0, i)), B = unir(tok.slice(i));
      const m = Math.max(w(A), w(B));
      if (!mejor || m < mejor.m) mejor = { L: [A, B], m };
    }
    return mejor && mejor.m <= maxPx ? mejor.L : null;
  }
  const L = []; let cur = '';
  for (const t of tok) {
    const prueba = cur ? cur + (t.pg ? '' : ' ') + t.t : t.t;
    if (cur && w(prueba) > maxPx) { L.push(cur); cur = t.t; } else cur = prueba;
  }
  L.push(cur);
  if (L.length <= n && L.every(l => w(l) <= maxPx)) return L;
  if (!o.elipsis) return null;
  const recortar = (l) => { while (l.length > 1 && w(l + '…') > maxPx) l = l.slice(0, -1); return l.trimEnd() + '…'; };
  const R = L.slice(0, n).map((l, i) => (i === n - 1 && L.length > n) || w(l) > maxPx ? recortar(l) : l);
  return R;
}

/**
 * Decide cómo se dibuja un texto: tamaño y líneas. Prioridad:
 *   1) cabe en una línea  2) se parte en hasta `lines` líneas  3) letra más chica (hasta minF)
 * (con `encoger` se prueba primero achicar en una línea: para teléfonos, correos, URLs).
 * Último recurso: "…" — ya casi nunca llega a ocurrir.
 */
function disponer(ctx, s, o) {
  const base = o.size * 10, fam = `"${o.font}", sans-serif`;
  const maxPx = o.maxW ? o.maxW * 10 : Infinity;
  const lines = o.lines || (o.wrap ? 2 : 1);
  const minF = o.minF || 0.7;
  const fijar = (sz) => { ctx.font = `${o.weight || 400} ${sz}px ${fam}`; };
  const w = (t) => ctx.measureText(t).width;
  const opt = { quebrar: !!o.quebrar };
  const pasos = []; for (let f = 1; f >= minF - 1e-9; f -= 0.06) pasos.push(f);
  const una = (f) => { fijar(base * f); return w(s) <= maxPx ? { L: [s], sz: base * f } : null; };
  const varias = (f) => {
    if (lines < 2) return null;
    fijar(base * f);
    for (let n = 2; n <= lines; n++) { const r = repartir(ctx, s, maxPx, n, opt); if (r) return { L: r, sz: base * f }; }
    return null;
  };
  ctx.save();
  let res = null;
  if (o.encoger) {
    for (const f of pasos) { res = una(f); if (res) break; }
    if (!res) for (const f of pasos) { res = varias(f); if (res) break; }
  } else {
    for (const f of pasos) { res = una(f) || varias(f); if (res) break; }
  }
  if (!res) {
    fijar(base * minF);
    let L;
    if (lines < 2) { L = [s]; while (L[0].length > 1 && w(L[0] + '…') > maxPx) L[0] = L[0].slice(0, -1); L[0] = L[0].trimEnd() + '…'; }
    else L = repartir(ctx, s, maxPx, lines, { ...opt, elipsis: true }) || [s];
    res = { L, sz: base * minF };
  }
  ctx.restore();
  return res;
}

/**
 * Texto en mm (se dibuja a escala ×10 para no trabajar con fuentes diminutas).
 * Los textos largos se parten en varias líneas o bajan de tamaño (ver `disponer`).
 * `up:true` → la ÚLTIMA línea queda en `y` y el texto crece hacia arriba
 * (así el bloque nombre/cargo no se corre aunque el nombre ocupe 2 líneas).
 * Devuelve { n: líneas, lh: interlineado en mm }.
 */
function T(ctx, s, x, y, o) {
  s = String(s ?? '').trim();
  if (!s) return { n: 0, lh: 0 };
  const r = disponer(ctx, s, o);
  const lh = (r.sz / 10) * 1.2, n = r.L.length;
  ctx.save();
  ctx.translate(x, o.up ? y - (n - 1) * lh : y); ctx.scale(0.1, 0.1);
  ctx.font = `${o.weight || 400} ${r.sz}px "${o.font}", sans-serif`;
  ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = o.color; ctx.globalAlpha = o.alpha ?? 1;
  r.L.forEach((l, i) => ctx.fillText(l, 0, i * lh * 10));
  ctx.restore();
  return { n, lh, fin: o.up ? y : y + (n - 1) * lh };   // fin = línea base de la última línea
}

/** QR: caja clara con zona tranquila + módulos oscuros. Siempre oscuro sobre claro (escaneable) */
function QR(ctx, m, x, y, size, radio = 1.4) {
  const n = m.length, quiet = 2, mod = size / (n + quiet * 2);
  ctx.fillStyle = '#FFFFFF'; rrect(ctx, x, y, size, size, radio); ctx.fill();
  ctx.fillStyle = '#111111';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m[r][c]) ctx.fillRect(x + (quiet + c) * mod - 0.004, y + (quiet + r) * mod - 0.004, mod + 0.008, mod + 0.008);
  }
}

/**
 * Lista de contactos anclada al borde inferior (bottom = línea base de la última).
 * Una línea larga (correo, web, dirección) primero se achica un poco y, si aún no cabe,
 * se parte en 2 líneas; las de arriba suben lo necesario para no pisarse.
 * `arriba` = y mínima permitida (debajo del cargo): si no cabe, se achica la lista y,
 * como último recurso, se omiten los datos del final (la dirección, por ejemplo).
 */
function lista(ctx, items, x, bottom, o) {
  const alin = o.align === 'center' || o.align === 'right' ? o.align : 'left';
  const ancho = alin === 'left' ? o.maxW - 2.4 : o.maxW;
  const planear = (f, its) => {
    const size = o.size * f, gap = o.gap * f, recs = [];
    let y = bottom, top = bottom;
    for (let i = its.length - 1; i >= 0; i--) {
      const op = {
        size, font: o.font, color: o.color, alpha: o.alpha, maxW: ancho,
        lines: o.lines || 2, encoger: true, quebrar: true, minF: 0.82, up: true, align: alin === 'left' ? undefined : alin,
      };
      const r = disponer(ctx, String(its[i]).trim(), op);
      const lh = (r.sz / 10) * 1.2, n = r.L.length;
      recs.push({ s: its[i], y, op, n, lh, size });
      top = y - (n - 1) * lh - size * 0.72;
      y -= gap + (n - 1) * lh;
    }
    return { recs, top };
  };
  const intentos = [[1, items.length]];
  if (o.arriba != null) {
    intentos.push([0.92, items.length], [0.84, items.length]);
    for (let n = items.length - 1; n >= 1; n--) intentos.push([0.84, n]);
  }
  let plan = null;
  for (const [f, n] of intentos) {
    plan = planear(f, items.slice(0, n));
    if (o.arriba == null || plan.top >= o.arriba) break;
  }
  plan.recs.forEach(({ s, y, op, n, lh, size }) => {
    T(ctx, s, alin === 'left' ? x + 2.4 : x, y, op);
    if (alin === 'left') circ(ctx, x + 0.6, y - (n - 1) * lh - size * 0.32, 0.55, o.dot || o.color);
  });
}

function iniciales(nombre) {
  return String(nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');
}

// ---------- los 15 diseños ----------
// Cada uno: { frente(L), dorso(L) }. L = { ctx, d, cfg, c, m, k, q, lineas }
// k = escala de texto, q = escala de QR. Zona segura: 4 mm desde el corte.
// Los textos largos se parten o bajan de tamaño solos (ver `disponer`).
const BLEED = [-3, -3, 96, 56];
const clampQR = (s, max) => Math.min(s, max);
const PAPEL = '#F3F0E8', KRAFT = '#F1E6D2', OBRA = '#26272B', NOCHE = '#0E1117';

/** Nombre: crece hacia arriba (la última línea queda en y). enc=true → prefiere achicar a partir */
const nom = (L, x, y, size, color, maxW, extra = {}) =>
  T(L.ctx, L.d.nombre, x, y, { size: size * L.k, font: L.cfg.tf, weight: 700, color, maxW, up: true, lines: 2, minF: 0.62, ...extra });
/** Cargo (puede ser largo: "Desarrollador de sistemas · Empresa…"): crece hacia abajo */
const car = (L, x, y, size, color, maxW, lines = 2, extra = {}) =>
  T(L.ctx, L.d.cargo, x, y, { size: size * L.k, font: L.cfg.tx, weight: 500, color, maxW, lines, ...extra });
/** Dirección web corta del perfil (se achica o parte en 2 líneas, nunca se corta con "…") */
const urlT = (L, x, y, color, maxW, extra = {}) =>
  T(L.ctx, L.d.urlCorta, x, y, { size: 2.4, font: L.cfg.tx, color, maxW, lines: 2, encoger: true, quebrar: true, minF: 0.8, up: true, ...extra });

function rayas(ctx, x, y, w, h, c1, c2) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  rect(ctx, x, y, w, h, c2);
  const paso = 5;
  for (let sx = x - h; sx < x + w + h; sx += paso * 2) {
    poly(ctx, [[sx, y + h], [sx + paso, y + h], [sx + paso + h, y], [sx + h, y]], c1);
  }
  ctx.restore();
}
function casa(ctx, x, y, w, color, lw = 0.35) {
  const h = w * 0.85;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.45); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w, y + h * 0.45); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w * 0.14, y + h * 0.38); ctx.lineTo(x + w * 0.14, y + h);
  ctx.lineTo(x + w * 0.86, y + h); ctx.lineTo(x + w * 0.86, y + h * 0.38); ctx.stroke();
  ctx.beginPath(); ctx.rect(x + w * 0.42, y + h * 0.62, w * 0.16, h * 0.38); ctx.stroke();
  ctx.restore();
}
function marco(ctx, inset, color, lw, alpha = 1, dash = null) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.globalAlpha = alpha;
  if (dash) ctx.setLineDash(dash);
  ctx.strokeRect(inset, inset, 90 - inset * 2, 50 - inset * 2);
  ctx.restore();
}
function elip(ctx, x, y, rx, ry, rot, color, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function rgba(hex, a) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
}
function acentoSobre(hex, bg, min = 3.2) {
  let a = hex;
  for (let t = 0.1; ratio(a, bg) < min && t <= 0.9; t += 0.1) a = mezclarConBlanco(hex, t);
  return a;
}
/** Saturación HSL (0–1): sirve para elegir el color "vivo" de la paleta (no el gris/negro) */
function saturacion(hex) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  return d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
}
/** El más "vivo" de los dos colores de la paleta (para manchas y rayas decorativas) */
const vivoDe = (cfg) => (saturacion(cfg.P) >= saturacion(cfg.S) ? cfg.P : cfg.S);
/** Color de acento legible sobre un fondo oscuro: primario, si no el secundario, si no uno aclarado */
function acentoElegido(cfg, bg, min = 3.2) {
  if (ratio(cfg.P, bg) >= min && saturacion(cfg.P) > 0.2) return cfg.P;
  if (ratio(cfg.S, bg) >= min) return cfg.S;
  if (ratio(cfg.P, bg) >= min) return cfg.P;
  return acentoSobre(vivoDe(cfg), bg, min);
}
function rejilla(ctx, color, paso = 5) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 0.08;
  ctx.beginPath();
  for (let x = 0; x <= 90; x += paso) { ctx.moveTo(x, -3); ctx.lineTo(x, 53); }
  for (let y = 0; y <= 50; y += paso) { ctx.moveTo(-3, y); ctx.lineTo(93, y); }
  ctx.stroke(); ctx.restore();
}
function brillo(ctx, x, y, r, color, a = 0.5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
  ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.rect(...BLEED); ctx.clip(); ctx.fillRect(...BLEED); ctx.restore();
}
function esquinas(ctx, x, y, s, largo, color, lw = 0.45) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(x, y + largo); ctx.lineTo(x, y); ctx.lineTo(x + largo, y);
  ctx.moveTo(x + s - largo, y); ctx.lineTo(x + s, y); ctx.lineTo(x + s, y + largo);
  ctx.moveTo(x + s, y + s - largo); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s - largo, y + s);
  ctx.moveTo(x + largo, y + s); ctx.lineTo(x, y + s); ctx.lineTo(x, y + s - largo);
  ctx.stroke(); ctx.restore();
}

const DISENOS = {
  clasica: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, cfg.P);
      const r = nom(L, 6, 22, 7.2, c.onP, 78);
      const capTop = 22 - (r.n - 1) * r.lh - 7.2 * k * 0.72;
      rect(ctx, 6, Math.max(4.2, capTop - 6.2), 10, 1.1, cfg.S);
      const rc = car(L, 6, 28, 3.5, c.onP, 78, 2, { alpha: 0.9 });
      lista(ctx, lineas, 6, 45.5, { arriba: rc.fin + 3, size: 2.9 * k, gap: 4.2 * k, font: cfg.tx, color: c.onP, dot: c.onP, maxW: 78 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q } = L;
      rect(ctx, ...BLEED, mezclarConBlanco(cfg.P, 0.9));
      const s = clampQR(30 * q, 36), x = (90 - s) / 2, y = (50 - s) / 2 - 3;
      QR(ctx, m, x, y, s);
      urlT(L, 45, y + s + 4.6, c.ink, 78, { align: 'center', up: false, weight: 500, size: 2.6 });
    },
  },

  lateral: {
    frente(L) {
      const { ctx, d, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FFFFFF');
      rect(ctx, -3, -3, 33, 56, cfg.P);
      circ(ctx, 15, 25, 9.5, cfg.S);
      T(ctx, iniciales(d.nombre), 15, 25 + 2.9, { size: 8.4, font: cfg.tf, weight: 700, color: c.onS, align: 'center' });
      nom(L, 35, 17, 5.8, c.ink, 50);
      const rc = car(L, 35, 22.6, 3.1, c.inkP, 50, 3);
      lista(ctx, lineas, 35, 45.5, { arriba: rc.fin + 3, size: 2.7 * k, gap: 4 * k, font: cfg.tx, color: c.ink, dot: c.inkP, maxW: 51 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q, k } = L;
      rect(ctx, ...BLEED, cfg.S);
      const s = clampQR(30 * q, 38);
      QR(ctx, m, 90 - 6 - s, (50 - s) / 2, s);
      const w = 90 - 12 - s - 4;
      T(ctx, 'Escanéame', 6, 21, { size: 6 * k, font: cfg.tf, weight: 700, color: c.onS, maxW: w, up: true, lines: 2 });
      T(ctx, L.d.nombre, 6, 27.5, { size: 3.2 * k, font: cfg.tx, color: c.onS, alpha: 0.85, maxW: w, lines: 2 });
      urlT(L, 6, 45.5, c.onS, w, { alpha: 0.75 });
    },
  },

  franja: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FFFFFF');
      rect(ctx, -3, -3, 96, 20, cfg.P);
      nom(L, 6, 12.4, 5.6, c.onP, 78, { minF: 0.6, encoger: true });
      rect(ctx, 6, 20.6, 8, 0.8, c.inkP);
      const rc = car(L, 6, 26.6, 3.3, c.ink, 78, 2);
      lista(ctx, lineas, 6, 45.5, { arriba: rc.fin + 3, size: 2.8 * k, gap: 4.1 * k, font: cfg.tx, color: c.ink, dot: c.inkP, maxW: 78 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q, k } = L;
      rect(ctx, ...BLEED, cfg.P);
      const s = clampQR(30 * q, 38);
      QR(ctx, m, 6, (50 - s) / 2, s);
      const x = 6 + s + 6, w = 90 - 6 - x;
      nom(L, x, 21, 5, c.onP, w);
      car(L, x, 27, 3, c.onP, w, 3, { alpha: 0.9, weight: 400 });
      urlT(L, x, 45.5, c.onP, w, { alpha: 0.8 });
    },
  },

  minimal: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FAFAF8');
      nom(L, 6, 20, 6.4, c.ink, 78);
      rect(ctx, 6, 23, 12, 0.7, c.inkP);
      const rc = car(L, 6, 28.8, 3.2, c.ink, 78, 2, { alpha: 0.75, weight: 400 });
      lista(ctx, lineas, 6, 45.5, { arriba: rc.fin + 3, size: 2.7 * k, gap: 4 * k, font: cfg.tx, color: c.ink, dot: c.inkP, maxW: 78 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q } = L;
      rect(ctx, ...BLEED, cfg.S);
      const s = clampQR(24 * q, 32), y = (50 - s) / 2 - 2;
      QR(ctx, m, (90 - s) / 2, y, s);
      urlT(L, 45, y + s + 4.6, c.onS, 78, { align: 'center', up: false, alpha: 0.8 });
    },
  },

  oscura: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, cfg.S);
      rect(ctx, -3, -3, 5.5, 56, cfg.P);
      nom(L, 10, 20, 6.6, c.onS, 74);
      const rc = car(L, 10, 26.5, 3.3, c.acento, 74, 2);
      lista(ctx, lineas, 10, 45.5, { arriba: rc.fin + 3, size: 2.8 * k, gap: 4.1 * k, font: cfg.tx, color: c.onS, alpha: 0.92, dot: c.acento, maxW: 74 });
    },
    dorso({ ctx, cfg, c, m, q }) {
      rect(ctx, ...BLEED, cfg.S);
      const s = clampQR(26 * q, 30);
      ctx.strokeStyle = c.acento; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.arc(45, 25, s * 0.74, 0, Math.PI * 2); ctx.stroke();
      QR(ctx, m, (90 - s) / 2, (50 - s) / 2, s);
    },
  },

  diagonal: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FFFFFF');
      poly(ctx, [[-3, -3], [54, -3], [34, 53], [-3, 53]], cfg.P);
      poly(ctx, [[54, -3], [58, -3], [38, 53], [34, 53]], cfg.S);
      nom(L, 6, 20, 5.8, c.onP, 31);
      car(L, 6, 26, 3, c.onP, 31, 3, { alpha: 0.9, weight: 400 });
      lista(ctx, lineas, 84, 45.5, { lines: 3, size: 2.7 * k, gap: 4 * k, font: cfg.tx, color: c.ink, align: 'right', maxW: 36 });
    },
    dorso({ ctx, cfg, m, q }) {
      rect(ctx, ...BLEED, '#FFFFFF');
      poly(ctx, [[93, -3], [56, -3], [76, 53], [93, 53]], cfg.P);
      poly(ctx, [[52, -3], [56, -3], [76, 53], [72, 53]], cfg.S);
      const s = clampQR(30 * q, 36);
      QR(ctx, m, 31 - s / 2, (50 - s) / 2, s);
    },
  },

  qrfrente: {
    frente(L) {
      const { ctx, cfg, c, m, q, k, lineas } = L;
      rect(ctx, ...BLEED, '#FFFFFF');
      const s = clampQR(34 * q, 40);
      rect(ctx, -3, -3, 5 + s + 2.5, 56, mezclarConBlanco(cfg.P, 0.82));
      QR(ctx, m, 5, (50 - s) / 2, s);
      const x = 5 + s + 7, w = 90 - 5 - x;
      nom(L, x, 17, 5, c.ink, w);
      const rc = car(L, x, 22.4, 2.9, c.inkP, w, 3, { weight: 400 });
      lista(ctx, lineas, x, 45.5, { arriba: rc.fin + 3, size: 2.5 * k, gap: 3.8 * k, font: cfg.tx, color: c.ink, dot: c.inkP, maxW: w });
    },
    dorso(L) {
      const { ctx, cfg, c, k } = L;
      rect(ctx, ...BLEED, cfg.P);
      nom(L, 45, 22, 8, c.onP, 78, { align: 'center' });
      const r = car(L, 45, 29.5, 3.6, c.onP, 78, 2, { align: 'center', alpha: 0.9, weight: 400 });
      rect(ctx, 39, 29.5 + (r.n - 1) * r.lh + 4, 12, 1.1, cfg.S);
    },
  },

  centrada: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, cfg.P);
      nom(L, 45, 19.5, 6.8, c.onP, 78, { align: 'center' });
      const r = car(L, 45, 25.5, 3.3, c.onP, 78, 2, { align: 'center', alpha: 0.9 });
      rect(ctx, 40, 25.5 + (r.n - 1) * r.lh + 2.8, 10, 0.9, cfg.S);
      lista(ctx, lineas, 45, 45.5, { arriba: 25.5 + (r.n - 1) * r.lh + 6.5, size: 2.7 * k, gap: 3.9 * k, font: cfg.tx, color: c.onP, align: 'center', maxW: 78 });
    },
    dorso({ ctx, cfg, m, q }) {
      rect(ctx, ...BLEED, '#FFFFFF');
      const s = clampQR(26 * q, 30);
      ctx.strokeStyle = cfg.S; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.arc(45, 25, s * 0.74, 0, Math.PI * 2); ctx.stroke();
      QR(ctx, m, (90 - s) / 2, (50 - s) / 2, s);
    },
  },

  banda: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FFFFFF');
      nom(L, 6, 16, 6.2, c.ink, 78);
      car(L, 6, 22.2, 3.2, c.inkP, 78, 2);
      rect(ctx, -3, 29.5, 96, 24, cfg.P);
      lista(ctx, lineas, 6, 45.5, { arriba: 32.5, size: 2.7 * k, gap: 3.6 * k, font: cfg.tx, color: c.onP, dot: c.onP, maxW: 78 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q, k } = L;
      rect(ctx, ...BLEED, cfg.S);
      const s = clampQR(30 * q, 38);
      QR(ctx, m, 90 - 6 - s, (50 - s) / 2, s);
      const w = 90 - 12 - s - 4;
      T(ctx, 'Guarda mi contacto', 6, 19, { size: 4.6 * k, font: cfg.tf, weight: 700, color: c.onS, maxW: w, up: true, lines: 2 });
      T(ctx, L.d.nombre, 6, 26, { size: 3.2 * k, font: cfg.tx, color: c.onS, alpha: 0.85, maxW: w, lines: 2 });
      urlT(L, 6, 45.5, c.onS, w, { alpha: 0.8 });
    },
  },

  circulos: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FFFFFF');
      ctx.save(); ctx.beginPath(); ctx.rect(...BLEED); ctx.clip();
      circ(ctx, 82, 4, 24, cfg.P);
      circ(ctx, 92, 52, 16, cfg.S);
      ctx.restore();
      nom(L, 6, 19.5, 6, c.ink, 56);
      const rc = car(L, 6, 25.5, 3.2, c.inkP, 56, 2);
      lista(ctx, lineas, 6, 45.5, { arriba: rc.fin + 3, size: 2.7 * k, gap: 4 * k, font: cfg.tx, color: c.ink, dot: c.inkP, maxW: 56 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q, k } = L;
      rect(ctx, ...BLEED, cfg.P);
      ctx.save(); ctx.beginPath(); ctx.rect(...BLEED); ctx.clip();
      circ(ctx, -4, 56, 28, cfg.S);
      circ(ctx, 95, -5, 30, '#FFFFFF', 0.12);
      ctx.restore();
      const s = clampQR(30 * q, 36);
      QR(ctx, m, 90 - 6 - s, (50 - s) / 2, s);
      const w = 90 - 12 - s - 4;
      T(ctx, 'Escanéame', 6, 22, { size: 5.2 * k, font: cfg.tf, weight: 700, color: c.onP, maxW: w, up: true, lines: 2 });
      T(ctx, L.d.nombre, 6, 28, { size: 3.2 * k, font: cfg.tx, color: c.onP, alpha: 0.9, maxW: w, lines: 2 });
    },
  },

  // ----- rubros -----
  // Construcción e industria: rústico, rayas de obra
  obra: {
    frente(L) {
      const { ctx, d, cfg, c, k, lineas } = L;
      const raya = acentoElegido(cfg, OBRA, 2.2);
      rect(ctx, ...BLEED, PAPEL);
      rayas(ctx, -3, -3, 96, 6.5, raya, OBRA);
      rayas(ctx, -3, 47, 96, 6, raya, OBRA);
      T(ctx, d.nombre.toUpperCase(), 6, 18.5, { size: 5.8 * k, font: cfg.tf, weight: 800, color: OBRA, maxW: 78, up: true, lines: 2, minF: 0.62 });
      rect(ctx, 6, 21, 9, 1.2, raya);
      const rc = car(L, 6, 26.2, 3.1, OBRA, 78, 2, { alpha: 0.85 });
      lista(ctx, lineas, 6, 43.6, { arriba: rc.fin + 3, size: 2.7 * k, gap: 3.7 * k, font: cfg.tx, color: OBRA, dot: raya === cfg.P || ratio(raya, PAPEL) < 1.6 ? OBRA : raya, maxW: 78 });
    },
    dorso(L) {
      const { ctx, cfg, m, q, k } = L;
      const raya = acentoElegido(cfg, OBRA, 2.2);
      rect(ctx, ...BLEED, OBRA);
      rayas(ctx, -3, -3, 96, 6.5, raya, '#3A3B41');
      rayas(ctx, -3, 47, 96, 6, raya, '#3A3B41');
      const s = clampQR(26 * q, 30), x = 90 - 7 - s;
      QR(ctx, m, x, (50 - s) / 2, s, 1);
      const w = x - 6 - 5, ac = raya;
      T(ctx, 'ESCANÉAME', 6, 21, { size: 5.2 * k, font: cfg.tf, weight: 800, color: '#FFFFFF', maxW: w, up: true, lines: 2 });
      T(ctx, L.d.nombre, 6, 26.5, { size: 3.1 * k, font: cfg.tx, weight: 500, color: ac, maxW: w, lines: 2 });
      urlT(L, 6, 43.6, '#FFFFFF', w, { alpha: 0.7 });
    },
  },

  // Inmobiliaria: elegante, líneas finas y un ícono de casa
  inmo: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FBF8F2');
      marco(ctx, 3.2, c.inkP, 0.28);
      marco(ctx, 4.1, c.inkP, 0.12);
      casa(ctx, 73, 36.5, 9, c.inkP, 0.38);
      nom(L, 9.5, 20.5, 5.8, c.ink, 70);
      rect(ctx, 9.5, 23, 14, 0.35, c.inkP);
      const rc = car(L, 9.5, 28.2, 3.1, c.ink, 70, 2, { alpha: 0.78, weight: 400 });
      lista(ctx, lineas, 9.5, 43.4, { arriba: rc.fin + 3, size: 2.6 * k, gap: 3.6 * k, font: cfg.tx, color: c.ink, dot: c.inkP, maxW: 62 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q } = L;
      rect(ctx, ...BLEED, cfg.S);
      marco(ctx, 3.2, c.onS, 0.28, 0.7);
      marco(ctx, 4.1, c.onS, 0.12, 0.5);
      const s = clampQR(24 * q, 28), y = (50 - s) / 2 + 1.5;
      casa(ctx, 45 - 3.6, y - 8.2, 7.2, c.onS, 0.34);
      QR(ctx, m, (90 - s) / 2, y, s);
      urlT(L, 45, y + s + 4.4, c.onS, 70, { align: 'center', up: false, alpha: 0.85 });
    },
  },

  // Gastronomía y café: papel kraft, doble borde rústico
  cafe: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, KRAFT);
      marco(ctx, 2.6, c.inkP, 0.5);
      marco(ctx, 3.7, c.inkP, 0.22, 1, [1, 0.7]);
      nom(L, 45, 19.5, 6.2, c.ink, 68, { align: 'center' });
      const y = 22.8;
      rect(ctx, 31, y, 11.5, 0.3, c.inkP); rect(ctx, 47.5, y, 11.5, 0.3, c.inkP);
      poly(ctx, [[45, y - 1.1], [46.1, y + 0.15], [45, y + 1.4], [43.9, y + 0.15]], c.inkP);
      const rc = car(L, 45, 28.2, 3, c.ink, 68, 2, { align: 'center', alpha: 0.85 });
      lista(ctx, lineas, 45, 43.4, { arriba: rc.fin + 3, size: 2.6 * k, gap: 3.6 * k, font: cfg.tx, color: c.ink, align: 'center', maxW: 68 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q } = L;
      rect(ctx, ...BLEED, cfg.P);
      marco(ctx, 2.6, c.onP, 0.5, 0.85);
      marco(ctx, 3.7, c.onP, 0.22, 0.7, [1, 0.7]);
      const s = clampQR(24 * q, 28), cy = 23;
      circ(ctx, 45, cy, s * 0.78, KRAFT);
      ctx.save(); ctx.strokeStyle = cfg.P; ctx.lineWidth = 0.3; ctx.setLineDash([0.9, 0.7]);
      ctx.beginPath(); ctx.arc(45, cy, s * 0.72, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      QR(ctx, m, 45 - s / 2, cy - s / 2, s);
      urlT(L, 45, 45.2, c.onP, 70, { align: 'center', alpha: 0.9 });
    },
  },

  // Salud y belleza: formas orgánicas suaves
  salud: {
    frente(L) {
      const { ctx, cfg, c, k, lineas } = L;
      rect(ctx, ...BLEED, '#FFFFFF');
      ctx.save(); ctx.beginPath(); ctx.rect(...BLEED); ctx.clip();
      elip(ctx, 80, 5, 24, 16, -0.5, mezclarConBlanco(vivoDe(cfg), 0.7));
      elip(ctx, 90, 17, 13, 9, 0.6, mezclarConBlanco(vivoDe(cfg), 0.8));
      elip(ctx, 66, -2, 9, 6, 0.4, mezclarConBlanco(vivoDe(cfg), 0.88));
      elip(ctx, -2, 53, 20, 11, 0.3, mezclarConBlanco(vivoDe(cfg), 0.84));
      elip(ctx, 18, 56, 10, 6, -0.3, mezclarConBlanco(vivoDe(cfg), 0.76));
      ctx.restore();
      nom(L, 7, 20, 5.8, c.ink, 56);
      const rc = car(L, 7, 25.6, 3, c.inkP, 56, 2);
      lista(ctx, lineas, 7, 45.5, { arriba: rc.fin + 3, size: 2.7 * k, gap: 4 * k, font: cfg.tx, color: c.ink, dot: c.inkP, maxW: 62 });
    },
    dorso(L) {
      const { ctx, cfg, c, m, q } = L;
      rect(ctx, ...BLEED, mezclarConBlanco(vivoDe(cfg), 0.92));
      ctx.save(); ctx.beginPath(); ctx.rect(...BLEED); ctx.clip();
      elip(ctx, 8, 6, 26, 15, 0.5, mezclarConBlanco(vivoDe(cfg), 0.68));
      elip(ctx, 86, 46, 26, 14, -0.4, mezclarConBlanco(vivoDe(cfg), 0.74));
      elip(ctx, 92, 4, 9, 7, 0.2, mezclarConBlanco(vivoDe(cfg), 0.82));
      ctx.restore();
      const s = clampQR(24 * q, 26);
      ctx.fillStyle = '#FFFFFF'; rrect(ctx, 45 - (s + 8) / 2, 4.5, s + 8, s + 8, 5); ctx.fill();
      QR(ctx, m, 45 - s / 2, 8.5, s, 2.4);
      T(ctx, 'Agenda tu cita', 45, 8.5 + s + 9.4, { size: 3.1 * L.k, font: cfg.tf, weight: 700, color: c.ink, align: 'center', maxW: 70 });
    },
  },

  // Tecnología: oscuro, rejilla y brillo
  tech: {
    frente(L) {
      const { ctx, cfg, k, lineas } = L;
      const ac = acentoElegido(cfg, NOCHE);
      rect(ctx, ...BLEED, NOCHE);
      brillo(ctx, 84, 4, 34, ac, 0.42);
      rejilla(ctx, 'rgba(255,255,255,0.06)');
      rect(ctx, 4.2, 8, 0.8, 34, ac);
      nom(L, 9, 20, 6.4, '#F5F7FA', 74);
      const rc = car(L, 9, 25.8, 3.1, ac, 74, 2, { weight: 500 });
      lista(ctx, lineas, 9, 45.5, { arriba: rc.fin + 3, size: 2.7 * k, gap: 4 * k, font: cfg.tx, color: '#E5E9F0', alpha: 0.92, dot: ac, maxW: 66 });
      esquinas(ctx, 78, 36, 8, 2.6, ac, 0.4);
    },
    dorso(L) {
      const { ctx, cfg, m, q, k } = L;
      const ac = acentoElegido(cfg, NOCHE);
      rect(ctx, ...BLEED, NOCHE);
      brillo(ctx, 6, 46, 34, ac, 0.38);
      rejilla(ctx, 'rgba(255,255,255,0.06)');
      const s = clampQR(26 * q, 30), x = 90 - 9 - s, y = (50 - s) / 2;
      esquinas(ctx, x - 3, y - 3, s + 6, 3.2, ac, 0.5);
      QR(ctx, m, x, y, s, 0.8);
      const w = x - 6 - 7;
      T(ctx, 'Escanéame', 8, 22, { size: 5.4 * k, font: cfg.tf, weight: 700, color: '#F5F7FA', maxW: w, up: true, lines: 2 });
      T(ctx, L.d.nombre, 8, 27.8, { size: 3 * k, font: cfg.tx, color: ac, maxW: w, lines: 2 });
      urlT(L, 8, 43.5, '#E5E9F0', w, { alpha: 0.75 });
    },
  },
};

// ---------- orquestación ----------
async function cargarFuentes(cfg) {
  cargarGoogleFont(cfg.tf); cargarGoogleFont(cfg.tx);
  const esperar = Promise.all([
    document.fonts.load(`700 20px "${cfg.tf}"`), document.fonts.load(`500 20px "${cfg.tf}"`),
    document.fonts.load(`400 20px "${cfg.tx}"`), document.fonts.load(`500 20px "${cfg.tx}"`),
  ]).catch(() => {});
  await Promise.race([esperar, new Promise(r => setTimeout(r, 3500))]);
}

const _cacheQR = new Map();
async function matriz(texto) {
  if (!_cacheQR.has(texto)) _cacheQR.set(texto, await matrizQR(texto));
  return _cacheQR.get(texto);
}

/**
 * Dibuja una cara ('frente' | 'dorso') en el canvas.
 * ppm = píxeles por milímetro (preview ≈ 8; PDF 600 dpi ≈ 23.622).
 * conSangrado=true → canvas de 96×56 mm (para imprenta); false → 90×50 (vista previa).
 */
export async function dibujarCara(canvas, cara, datos, cfg, { ppm = 8, conSangrado = false, fuentesListas = false } = {}) {
  if (!fuentesListas) await cargarFuentes(cfg);
  const m = await matriz(datos.url);
  const sg = conSangrado ? MEDIDAS.SANGRADO : 0;
  canvas.width = Math.round((MEDIDAS.W + sg * 2) * ppm);
  canvas.height = Math.round((MEDIDAS.H + sg * 2) * ppm);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ppm, 0, 0, ppm, sg * ppm, sg * ppm);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-3, -3, 96, 56);

  const onP = colorTextoLegible(cfg.P), onS = colorTextoLegible(cfg.S);
  const ink = ratio(cfg.S, '#FFFFFF') >= 7 ? cfg.S : TINTA;
  const inkP = ratio(cfg.P, '#FFFFFF') >= 4.5 ? cfg.P : ink;
  const acento = ratio(cfg.P, cfg.S) >= 3 ? cfg.P : onS;
  const c = { onP, onS, ink, inkP, acento };

  const lineas = [];
  if (cfg.mostrar.telefono && datos.telefono) lineas.push(datos.telefono);
  if (cfg.mostrar.email && datos.email) lineas.push(datos.email);
  if (cfg.mostrar.web && datos.web) lineas.push(datos.web);
  if (cfg.mostrar.direccion && datos.direccion) lineas.push(datos.direccion);
  const recorte = lineas.slice(0, 4);

  const kTxt = ESCALAS[cfg.textoEscala];
  const L = { ctx, d: datos, cfg, c, m, k: kTxt, q: ESCALAS[cfg.qrEscala], lineas: recorte };
  ctx.save();
  DISENOS[cfg.layout][cara === 'dorso' ? 'dorso' : 'frente'](L);
  ctx.restore();
}

export const _fuentesListas = cargarFuentes;
