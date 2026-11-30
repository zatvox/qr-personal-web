# Handoff — Plantillas de página pública y mejoras del perfil
**Para:** sesión de código de `Personal-vcard-web`
**De:** Lesly · 2026-11-29
**Repo:** `zatvox/qr-personal-web` · despliegue GitHub Pages
**Stack:** HTML + CSS modular + JS vanilla ES modules + Supabase

---

## Por qué este trabajo

La página pública de hoy (`pages/perfil.html`) tiene **un solo layout**: una columna
centrada de `max-width: 520px`, declarada inline en el `<style>` del propio HTML.

En celular se ve bien. En PC desperdicia el 70 % del ancho, y las capturas del portafolio
quedan de ~240 px: **ilegibles**. El usuario que subió 8 capturas de un ERP no puede mostrarlas.

El sistema ya resolvió este mismo problema en otro lado: **`assets/js/tarjeta-render.js`
tiene 10 layouts** (`clasica`, `lateral`, `franja`, `minimal`, `oscura`, `diagonal`,
`qrfrente`, `centrada`, `banda`, `circulos`) seleccionables desde el dashboard.

**Este handoff replica ese patrón en la página pública.** No es un rediseño: el HTML no cambia
de estructura, cambia la hoja de estilos que se le aplica.

---

## ETAPA 1 — Arreglos rápidos (30 min, hacer primero)

| # | Qué | Dónde |
|---|---|---|
| 1.1 | **Quitar el campo "Sitio web" cuando apunta a la propia página de perfil.** Hoy muestra la URL cruda `zatvox.github.io/qr-personal-web/pages/perfil.html?u=luis-paz` enlazando a sí misma. Si `perfil.sitio_web` resuelve al mismo `pathname` del perfil actual, no renderizar esa fila | `assets/js/perfil.js`, render del bloque Contacto |
| 1.2 | **Lightbox con `src=""`.** `#lightbox-img` nace con src vacío, lo que dispara una petición al propio documento. Quitar el atributo del HTML y asignarlo solo al abrir | `pages/perfil.html`, `assets/js/perfil-portafolio.js` |
| 1.3 | **Avatar sin foto.** Hoy sale un monograma. Correcto, pero asegurar que `#p-avatar` no quede con `src=""`: si no hay avatar, ocultar el `<img>` y mostrar el monograma en un `<div>` | `perfil.js` |
| 1.4 | **Botón de compartir** junto a las acciones del perfil: usa `navigator.share()` si existe; si no, copia la URL al portapapeles y muestra "Enlace copiado". Va al lado de "Guardar contacto" y "WhatsApp" | `pages/perfil.html` + `perfil.js` |

---

## ETAPA 2 — Plantillas de página (el grueso)

### 2.1 Base de datos

```sql
alter table profiles
  add column if not exists tema_plantilla text not null default 'tarjeta';

alter table profiles
  add constraint profiles_tema_plantilla_check
  check (tema_plantilla in ('tarjeta','portafolio','enfoque','catalogo','minimal'));
```

No toca RLS: es una columna más del perfil, con las mismas policies que
`tema_color_primario` y hermanas.

### 2.2 Catálogo de plantillas — módulo compartido

Crear `assets/js/plantillas.js`, siguiendo exactamente el patrón del array `LAYOUTS`
de `tarjeta-render.js`:

```js
export const PLANTILLAS = [
  { id:'tarjeta',    nombre:'Tarjeta',         pro:false,
    para:'Solo quiero que me contacten',
    descripcion:'Columna angosta centrada. La de siempre.' },
  { id:'portafolio', nombre:'Portafolio ancho', pro:false,
    para:'Quiero mostrar mi trabajo',
    descripcion:'Ancho completo en PC, trabajos en rejilla, capturas grandes.' },
  { id:'enfoque',    nombre:'Enfoque único',    pro:true,
    para:'Quiero que hagan UNA cosa',
    descripcion:'Video arriba, credibilidad, prueba y una sola acción.' },
  { id:'catalogo',   nombre:'Catálogo',         pro:true,
    para:'Vendo productos',
    descripcion:'Rejilla de productos con precio y pedido por WhatsApp.' },
  { id:'minimal',    nombre:'Minimal oscura',   pro:true,
    para:'Diseño sobrio',
    descripcion:'Fondo oscuro, tipografía grande, sin tarjetas.' }
];
export const PLANTILLA_DEFECTO = 'tarjeta';
export const esValida = id => PLANTILLAS.some(p => p.id === id);
```

### 2.3 CSS

Crear `assets/css/plantillas/` con un archivo por plantilla:
`tarjeta.css` · `portafolio.css` · `enfoque.css` · `catalogo.css` · `minimal.css`

**Regla dura: cada archivo solo contiene selectores bajo `body[data-plantilla="<id>"]`.**
Así dos plantillas nunca se pisan y se pueden cargar todas sin conflicto.

```css
/* plantillas/portafolio.css */
body[data-plantilla="portafolio"] .perfil-wrap { max-width: 1100px; }
body[data-plantilla="portafolio"] .pf-lista {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: var(--space-lg);
}
body[data-plantilla="portafolio"] .pf-foto { aspect-ratio: 16/10; object-fit: cover; }
@media (max-width: 760px) {
  body[data-plantilla="portafolio"] .perfil-wrap { max-width: 520px; }
  body[data-plantilla="portafolio"] .pf-lista { grid-template-columns: 1fr; }
}
```

**Importante:** sacar el `max-width: 520px` que hoy está inline en el `<style>` de
`pages/perfil.html` y moverlo a `plantillas/tarjeta.css`. Mientras siga inline, gana
siempre y ninguna plantilla podrá ensancharse.

En móvil **todas las plantillas colapsan a una columna**. La plantilla decide el
comportamiento en escritorio, no en celular.

### 2.4 Aplicación en la página pública

En `assets/js/perfil.js`, junto al bloque que ya hace `root.setProperty('--color-primary', …)`:

```js
import { esValida, PLANTILLA_DEFECTO } from './plantillas.js';
const plantilla = esValida(perfil.tema_plantilla) ? perfil.tema_plantilla : PLANTILLA_DEFECTO;
document.body.dataset.plantilla = plantilla;
```

Y en `pages/perfil.html`, cargar las 5 hojas en el `<head>`. Suman pocos KB y evitan
el parpadeo de un `<link>` inyectado por JS.

### 2.5 Selector en el dashboard

En la sección **Diseño** de `pages/dashboard.html`, encima de los selectores de color:

- Rejilla de 5 tarjetitas, una por plantilla, con: nombre, la línea de `para`, y una
  **miniatura SVG o CSS** del layout (rectángulos grises que insinúan la disposición —
  no hace falta renderizar la página real).
- La seleccionada se marca con borde del color primario.
- Las plantillas con `pro: true` muestran un candado y la leyenda
  *"Disponible en el plan Pro"*, con el mismo tratamiento que ya usa el botón
  **"Descargar PDF para imprenta"** de `tarjeta-editor.js`. Reutilizar esa lógica,
  no escribir otra.
- Al cambiar, se guarda en `profiles.tema_plantilla` con el autoguardado existente.

### 2.6 Qué hace cada plantilla

| Plantilla | Escritorio | Portafolio | Notas |
|---|---|---|---|
| **tarjeta** | columna 520 px | lista vertical, 1 col | idéntica a hoy. **No debe cambiar en nada** |
| **portafolio** | 1100 px | rejilla auto-fit 320 px, capturas 16:10 | contacto y horario en 2 columnas |
| **enfoque** | 760 px | oculto salvo 1 destacado | orden: video → bio → 1 trabajo → testimonios → **un solo CTA** repetido abajo. Sin menú ni distracciones |
| **catalogo** | 1100 px | rejilla de productos con precio y botón "Pedir por WhatsApp" | reusa `portfolio_items`; el precio sale del subtítulo si trae formato `S/ nnn` |
| **minimal** | 720 px | lista con foto a sangre | fondo oscuro fijo, sin `.card`, tipografía +20 % |

---

## ETAPA 3 — Pendiente bloqueado

**Enlace del trabajo "Sistema de Gestión Inmobiliaria".** Hoy va sin URL y sin CTA a
propósito, porque `inmobiliaria-system` no tiene login. Cuando lo tenga, basta llenar
`url` y `cta` de ese `portfolio_item`. **No hacer nada de código por esto.**

---

## Criterios de aceptación

1. Un perfil sin `tema_plantilla` (o con valor inválido) se ve **exactamente igual que hoy**.
2. En `portafolio`, a 1440 px de ancho, los trabajos salen en 3 columnas y una captura del
   ERP se lee sin abrir el lightbox.
3. A 390 px de ancho, las 5 plantillas se ven en una sola columna y ninguna produce scroll horizontal.
4. Un usuario del plan gratis no puede guardar `enfoque`, `catalogo` ni `minimal`: la UI lo
   bloquea **y** el guardado lo rechaza. No confiar solo en la UI.
5. El campo "Sitio web" ya no aparece cuando apunta a la propia página.
6. El botón de compartir funciona en Android (hoja nativa) y en PC (copia al portapapeles).
7. Ninguna plantilla rompe la impresión de la tarjeta ni el editor de `tarjeta-editor.js`.

## Orden sugerido

Etapa 1 completa → 2.1 y 2.2 → `tarjeta.css` y `portafolio.css` (que son las gratis y las que
resuelven el problema real) → selector del dashboard → recién ahí las 3 plantillas Pro.

**Entregar funcionando `portafolio` antes de empezar `enfoque`.** Es la que desbloquea al usuario.
