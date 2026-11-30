// ============================================================
// PLANTILLAS de la página pública (pages/perfil.html)
// Mismo patrón que LAYOUTS en tarjeta-render.js: un catálogo con id,
// nombre y si es Pro. El HTML del perfil no cambia: cada plantilla es
// una hoja de estilos bajo body[data-plantilla="<id>"] (assets/css/plantillas/).
// Los topes reales los fuerza la BD (009_plantillas_pagina.sql).
// ============================================================
import { planEfectivoDe } from './planes.js';

export const PLANTILLAS = [
  { id: 'tarjeta',    nombre: 'Tarjeta',          pro: false,
    para: 'Solo quiero que me contacten',
    descripcion: 'Columna angosta centrada. La de siempre.' },
  { id: 'portafolio', nombre: 'Portafolio ancho', pro: false,
    para: 'Quiero mostrar mi trabajo',
    descripcion: 'Ancho completo en PC, trabajos en rejilla, capturas grandes.' },
  { id: 'enfoque',    nombre: 'Enfoque único',    pro: true,
    para: 'Quiero que hagan UNA cosa',
    descripcion: 'Video arriba, un trabajo de prueba y una sola acción.' },
  { id: 'catalogo',   nombre: 'Catálogo',         pro: true,
    para: 'Vendo productos',
    descripcion: 'Rejilla de productos con precio y pedido por WhatsApp.' },
  { id: 'minimal',    nombre: 'Minimal oscura',   pro: true,
    para: 'Diseño sobrio',
    descripcion: 'Fondo oscuro, tipografía grande, sin tarjetas.' },
];

export const PLANTILLA_DEFECTO = 'tarjeta';
export const esValida = (id) => PLANTILLAS.some(p => p.id === id);
export const esPlantillaPro = (id) => PLANTILLAS.find(p => p.id === id)?.pro === true;

/**
 * Plantilla que de verdad se pinta. Valor inválido → 'tarjeta'.
 * Si era Pro y el plan ya venció, cae a 'portafolio' (la elección guardada
 * no se borra: al renovar vuelve sola).
 */
export function plantillaEfectiva(perfil) {
  const id = esValida(perfil?.tema_plantilla) ? perfil.tema_plantilla : PLANTILLA_DEFECTO;
  if (esPlantillaPro(id) && planEfectivoDe(perfil) !== 'pro') return 'portafolio';
  return id;
}
