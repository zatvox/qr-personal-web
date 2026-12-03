// ============================================================
// PERFIL PÚBLICO — render del portafolio con carrusel por trabajo
// Carrusel con scroll-snap nativo (sin librerías): swipe en móvil,
// flechas en escritorio, teclado (← → Inicio Fin) y puntos.
// Los trabajos 'privado' no llegan: la BD (RLS) los oculta al
// visitante y además se piden con soloPublicos: true.
// ============================================================
import { obtenerPortafolio, obtenerSecciones } from './portafolio-data.js';
import { escapeHtml } from './utils.js';

/** Solo http(s): evita enlaces `javascript:` guardados por un usuario malicioso */
function urlSegura(u = '') {
  try {
    const x = new URL(u);
    return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : '';
  } catch {
    return '';
  }
}

/** "S/ 120" o "S/. 1,250.50" dentro del subtítulo → { precio, resto } (para la plantilla catálogo) */
function extraerPrecio(sub = '') {
  const m = String(sub).match(/S\/\.?\s*\d[\d.,]*/i);
  if (!m) return null;
  const resto = String(sub).replace(m[0], '').replace(/^[\s·\-–—|:,]+|[\s·\-–—|:,]+$/g, '');
  return { precio: m[0].replace(/\s+/g, ' ').trim(), resto };
}

/** Link de pedido por WhatsApp (solo catálogo; '' si el perfil no tiene WhatsApp) */
function linkPedido(it, perfil) {
  const n = String(perfil.whatsapp || '').replace(/\D/g, '');
  if (!n) return '';
  return `https://wa.me/${n}?text=${encodeURIComponent(`Hola, quiero pedir: ${it.titulo}`)}`;
}

function itemHtml(it, perfil = {}) {
  const fotos = it.fotos || [];
  const multi = fotos.length > 1;
  const enlace = urlSegura(it.url_link);
  const px = extraerPrecio(it.subtitulo);
  const pedido = linkPedido(it, perfil);

  const carrusel = fotos.length ? `
    <div class="pf-carrusel${multi ? ' pf-carrusel--multi' : ''}" data-pf-carrusel>
      <div class="pf-track" tabindex="0" role="group" aria-roledescription="carrusel"
           aria-label="Fotos de ${escapeHtml(it.titulo)}">
        ${fotos.map((f, i) => `
          <figure class="pf-slide" aria-label="Foto ${i + 1} de ${fotos.length}">
            <img src="${escapeHtml(f.url)}" alt="${escapeHtml(f.caption || it.titulo)}" loading="lazy" decoding="async" data-pf-img>
            <figcaption class="pf-caption">${escapeHtml(f.caption || '')}</figcaption>
          </figure>`).join('')}
      </div>
      ${multi ? `
        <button type="button" class="pf-nav pf-nav--prev" aria-label="Foto anterior" data-pf-prev>‹</button>
        <button type="button" class="pf-nav pf-nav--next" aria-label="Foto siguiente" data-pf-next>›</button>
        <div class="pf-dots">
          ${fotos.map((_, i) => `<button type="button" class="pf-dot" aria-label="Ir a la foto ${i + 1}" data-pf-dot="${i}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('')}
        </div>` : ''}
    </div>` : '';

  return `
    <article class="pf-item${px ? ' pf-item--con-precio' : ''}">
      ${carrusel}
      <h3 class="pf-item__titulo">${escapeHtml(it.titulo)}</h3>
      ${px ? `<span class="pf-precio">${escapeHtml(px.precio)}</span>` : ''}
      ${it.subtitulo ? `<p class="pf-item__sub">${escapeHtml(it.subtitulo)}</p>` : ''}
      ${px && px.resto ? `<p class="pf-item__sub-resto">${escapeHtml(px.resto)}</p>` : ''}
      ${it.descripcion ? `<p class="pf-item__desc">${escapeHtml(it.descripcion)}</p>` : ''}
      ${enlace ? `<a class="btn btn-perfil-accion pf-cta" href="${escapeHtml(enlace)}" target="_blank" rel="noopener noreferrer">${escapeHtml(it.cta_texto || 'Ver más')}</a>` : ''}
      ${pedido ? `<a class="btn pf-pedir" href="${escapeHtml(pedido)}" target="_blank" rel="noopener noreferrer">💬 Pedir por WhatsApp</a>` : ''}
    </article>`;
}

function activarCarrusel(root, abrirLightbox) {
  const track = root.querySelector('.pf-track');
  const slides = Array.from(root.querySelectorAll('.pf-slide'));
  const dots = Array.from(root.querySelectorAll('[data-pf-dot]'));
  const prev = root.querySelector('[data-pf-prev]');
  const next = root.querySelector('[data-pf-next]');

  root.querySelectorAll('[data-pf-img]').forEach(img => {
    img.addEventListener('click', () => abrirLightbox(img.currentSrc || img.src, img.alt));
  });
  if (slides.length < 2) return;

  const posicion = (i) => slides[i].offsetLeft - track.offsetLeft;
  const indiceActivo = () => {
    let mejor = 0, dist = Infinity;
    slides.forEach((s, i) => {
      const d = Math.abs(posicion(i) - track.scrollLeft);
      if (d < dist) { dist = d; mejor = i; }
    });
    return mejor;
  };
  const ir = (i) => {
    const idx = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: posicion(idx) });
  };
  const pintar = () => {
    const a = indiceActivo();
    dots.forEach((d, i) => (i === a ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    if (prev) prev.disabled = a === 0;
    if (next) next.disabled = a === slides.length - 1;
  };

  let ticking = false;
  track.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { pintar(); ticking = false; });
  }, { passive: true });

  prev?.addEventListener('click', () => ir(indiceActivo() - 1));
  next?.addEventListener('click', () => ir(indiceActivo() + 1));
  dots.forEach(d => d.addEventListener('click', () => ir(Number(d.dataset.pfDot))));
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); ir(indiceActivo() - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); ir(indiceActivo() + 1); }
    else if (e.key === 'Home') { e.preventDefault(); ir(0); }
    else if (e.key === 'End') { e.preventDefault(); ir(slides.length - 1); }
  });
  pintar();
}

/**
 * Pinta el portafolio en #p-portafolio. Si el perfil lo oculta o no hay
 * trabajos públicos, deja el contenedor oculto.
 * `abrirLightbox(src, alt)` viene de perfil.js.
 */
export async function renderPortafolio(perfil, abrirLightbox, { plantilla = 'tarjeta' } = {}) {
  const cont = document.getElementById('p-portafolio');
  if (!cont || perfil.mostrar_portafolio === false) return;

  let [items, secciones] = await Promise.all([
    obtenerPortafolio(perfil.id, { soloPublicos: true }),
    obtenerSecciones(perfil.id).catch(() => null),   // null/[] = sin secciones (o falta la migración 010)
  ]);
  if (!items.length) return;
  // Plantilla "enfoque": un solo trabajo de prueba (el primero), sin grupos
  if (plantilla === 'enfoque') items = items.slice(0, 1);

  const lista = (g) => `<div class="pf-lista">${g.map(i => itemHtml(i, perfil)).join('')}</div>`;
  let cuerpo;
  if (secciones?.length && plantilla !== 'enfoque') {
    // Secciones propias (010): primero los trabajos sin sección, luego cada sección en su orden
    const ids = new Set(secciones.map(x => x.id));
    const sueltos = items.filter(i => !i.seccion_id || !ids.has(i.seccion_id));
    cuerpo = (sueltos.length ? lista(sueltos) : '') + secciones
      .map(sec => [sec.nombre, items.filter(i => i.seccion_id === sec.id)])
      .filter(([, g]) => g.length)
      .map(([nombre, g]) => `<h3 class="pf-grupo-titulo">${escapeHtml(nombre)}</h3>${lista(g)}`).join('');
  } else {
    // Compatibilidad: 2 grupos antiguos por `estado` (si aún no se corrió la migración 010)
    const a = (perfil.portafolio_label_a || '').trim();
    const b = (perfil.portafolio_label_b || '').trim();
    if ((a || b) && plantilla !== 'enfoque') {
      const grupos = [
        [a || 'Funcionales', items.filter(i => i.estado === 'funcional')],
        [b || 'En desarrollo', items.filter(i => i.estado === 'desarrollo')],
      ].filter(([, g]) => g.length);
      cuerpo = grupos.map(([label, g]) => `<h3 class="pf-grupo-titulo">${escapeHtml(label)}</h3>${lista(g)}`).join('');
    } else {
      cuerpo = lista(items);
    }
  }

  cont.innerHTML = `<h2>${escapeHtml(perfil.portafolio_titulo || 'Portafolio')}</h2>${cuerpo}`;
  cont.style.display = 'block';
  cont.querySelectorAll('[data-pf-carrusel]').forEach(root => activarCarrusel(root, abrirLightbox));
}
