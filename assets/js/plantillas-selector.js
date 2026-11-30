// ============================================================
// SELECTOR DE PLANTILLA (dashboard › Diseño)
// 5 tarjetitas con miniatura SVG. Las Pro muestran candado si el plan
// no lo permite (misma lógica que "Descargar PDF" en tarjeta-editor.js:
// planEfectivoDe + linkQuieroPro). Se autoguarda en profiles.tema_plantilla;
// además la BD rechaza una plantilla Pro en plan Gratis (009).
// ============================================================
import { actualizarPerfil } from './supabase-data.js';
import { escapeHtml } from './utils.js';
import { planEfectivoDe, linkQuieroPro } from './planes.js';
import { PLANTILLAS, PLANTILLA_DEFECTO, esValida } from './plantillas.js';

let userId = null, perfil = null, raiz = null, estadoEl = null;

// Miniaturas: rectángulos que insinúan la disposición (no es la página real)
const L = '#CFCBE8', M = '#E6E3F5', D = '#6355C7';
const MINIATURAS = {
  tarjeta: `<rect width="120" height="22" fill="${D}" opacity=".85"/><rect x="42" y="30" width="36" height="5" rx="2" fill="${L}"/><rect x="38" y="40" width="44" height="14" rx="3" fill="${M}"/><rect x="38" y="58" width="44" height="14" rx="3" fill="${M}"/>`,
  portafolio: `<rect width="120" height="18" fill="${D}" opacity=".85"/><rect x="8" y="24" width="104" height="5" rx="2" fill="${L}"/><rect x="8" y="34" width="32" height="38" rx="3" fill="${M}"/><rect x="44" y="34" width="32" height="38" rx="3" fill="${M}"/><rect x="80" y="34" width="32" height="38" rx="3" fill="${M}"/>`,
  enfoque: `<rect width="120" height="14" fill="${D}" opacity=".85"/><rect x="22" y="20" width="76" height="28" rx="3" fill="${M}"/><rect x="40" y="53" width="40" height="7" rx="3.5" fill="${D}"/><rect x="22" y="64" width="76" height="8" rx="2" fill="${L}"/>`,
  catalogo: `<rect width="120" height="14" fill="${D}" opacity=".85"/><rect x="8" y="20" width="24" height="24" rx="3" fill="${M}"/><rect x="36" y="20" width="24" height="24" rx="3" fill="${M}"/><rect x="64" y="20" width="24" height="24" rx="3" fill="${M}"/><rect x="92" y="20" width="20" height="24" rx="3" fill="${M}"/><rect x="8" y="48" width="16" height="4" rx="2" fill="${D}"/><rect x="36" y="48" width="16" height="4" rx="2" fill="${D}"/><rect x="64" y="48" width="16" height="4" rx="2" fill="${D}"/><rect x="8" y="56" width="24" height="8" rx="3" fill="${L}"/><rect x="36" y="56" width="24" height="8" rx="3" fill="${L}"/><rect x="64" y="56" width="24" height="8" rx="3" fill="${L}"/>`,
  minimal: `<rect width="120" height="76" fill="#17171D"/><rect x="30" y="10" width="40" height="6" rx="2" fill="#fff"/><rect x="30" y="20" width="26" height="4" rx="2" fill="#6B6B7A"/><rect x="0" y="32" width="120" height="22" fill="#2A2A33"/><rect x="30" y="60" width="60" height="4" rx="2" fill="#6B6B7A"/>`,
};

const esPro = () => planEfectivoDe(perfil) === 'pro';
const actual = () => (esValida(perfil?.tema_plantilla) ? perfil.tema_plantilla : PLANTILLA_DEFECTO);

function pintar() {
  const pro = esPro();
  const sel = actual();
  raiz.innerHTML = PLANTILLAS.map(p => {
    const bloqueada = p.pro && !pro;
    return `
    <button type="button" class="pl-card" role="radio" data-id="${p.id}"
            aria-checked="${p.id === sel}" ${bloqueada ? 'data-bloqueada="1" aria-disabled="true"' : ''}>
      <svg viewBox="0 0 120 76" class="pl-card__mini" aria-hidden="true">${MINIATURAS[p.id]}</svg>
      <span class="pl-card__nombre">${escapeHtml(p.nombre)}${bloqueada ? ' 🔒' : ''}</span>
      <span class="pl-card__para">${escapeHtml(p.para)}</span>
      ${bloqueada ? '<span class="pl-card__pro">Disponible en el plan Pro</span>' : ''}
    </button>`;
  }).join('');
}

async function elegir(id) {
  const p = PLANTILLAS.find(x => x.id === id);
  if (!p) return;
  if (p.pro && !esPro()) {
    const link = linkQuieroPro(perfil);
    estadoEl.innerHTML = `La plantilla “${escapeHtml(p.nombre)}” es del plan Pro. ${link ? `<a href="${link}" target="_blank" rel="noopener">Quiero Pro</a>` : ''}`;
    return;
  }
  if (id === actual()) return;
  const anterior = perfil.tema_plantilla;
  perfil = { ...perfil, tema_plantilla: id };
  pintar();
  estadoEl.textContent = 'Guardando…';
  try {
    perfil = await actualizarPerfil(userId, { tema_plantilla: id });
    estadoEl.textContent = 'Plantilla guardada ✓ — ya se ve en tu página pública.';
  } catch (err) {
    console.error(err);
    perfil = { ...perfil, tema_plantilla: anterior };
    estadoEl.textContent = /Pro/.test(err.message || '')
      ? err.message
      : 'No se pudo guardar la plantilla (¿corriste la migración 009?).';
  }
  pintar();
}

export function iniciarSelectorPlantillas({ userId: uid, perfil: p }) {
  userId = uid; perfil = p;
  raiz = document.getElementById('plantillas-selector');
  estadoEl = document.getElementById('plantillas-estado');
  if (!raiz) return;
  raiz.addEventListener('click', (e) => {
    const card = e.target.closest('.pl-card');
    if (card) elegir(card.dataset.id);
  });
  pintar();
}

/** Llamar tras guardar el perfil (puede cambiar el plan) */
export function actualizarPerfilEnPlantillas(p) {
  if (!raiz) return;
  perfil = p;
  pintar();
}
