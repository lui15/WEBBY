import { SiteId } from './models';
import { Sitio, sitio } from './sitios';
import { Detalle, InformeDia, Mejora, Preguntas, Tendencia, Titulos } from './web-extra.service';
import { WebDatos } from './web-data.service';

export type Categoria = 'seo' | 'conversion' | 'contenido' | 'diseno' | 'anuncios';

export interface Recomendacion {
  id: string;
  site: SiteId;
  titulo: string;
  /** El dato que lo justifica, en lenguaje sencillo. */
  porque: string;
  /** Qué tiene que hacer Claude en el proyecto, concreto. */
  tarea: string;
  categoria: Categoria;
  /** De dónde sale: de tus datos (sin IA) o del informe/análisis con IA. */
  origen: 'datos' | 'informe' | 'analisis' | 'rivales' | 'posthog';
  prioridad: number;
}

const PREFIJO: Record<Categoria, string> = { seo: 'seo', conversion: 'conversion', contenido: 'contenido', diseno: 'diseño', anuncios: 'anuncios' };
const NOMBRE_CAT: Record<Categoria, string> = { seo: 'SEO', conversion: 'Más presupuestos', contenido: 'Contenido', diseno: 'Diseño', anuncios: 'Anuncios' };
export const nombreCategoria = (c: Categoria) => NOMBRE_CAT[c];

const ruta = (u: string) => { try { return new URL(u).pathname; } catch { return u; } };

/**
 * Recomendaciones de una web. Las de «datos» salen de cálculos sobre tus números reales (no usan IA);
 * las de «informe» y «analisis» vienen del informe diario y del análisis semanal.
 */
export function recomendaciones(
  site: SiteId,
  d: WebDatos | null,
  det: Detalle | null,
  tend: Tendencia[],
  titulos: Titulos | null,
  preg: Preguntas | null,
  informe: InformeDia | null,
  /** Mejoras de Firecrawl (rivales) y PostHog (qué falla), ya redactadas por el servidor. */
  externas: { rivales?: Mejora[]; posthog?: Mejora[] } = {},
): Recomendacion[] {
  const out: Recomendacion[] = [];
  const add = (r: Omit<Recomendacion, 'id' | 'site'>) => out.push({ ...r, site, id: `${site}-${out.length}-${r.titulo.slice(0, 20)}` });

  // 1. Formulario que se abre y no se envía.
  const ev = d?.eventos ?? {};
  const abiertos = ev['form_open']?.veces ?? 0, enviados = ev['generate_lead']?.veces ?? 0;
  if (abiertos >= 3 && enviados === 0) {
    add({
      titulo: 'El formulario se abre pero nadie lo termina',
      porque: `En 28 días se abrió ${abiertos} veces y se envió 0. Algo frena a la gente a mitad.`,
      tarea: 'Revisa el formulario de presupuesto (componente presupuesto-wizard): pruébalo en móvil, quita los campos que no sean imprescindibles, comprueba que el botón de enviar funciona y que, si falla, se muestra un error claro. Comprueba también que al enviarse dispara el evento generate_lead de Google Analytics.',
      categoria: 'conversion', origen: 'datos', prioridad: 100,
    });
  }
  // 2. Visitas sin ninguna petición de presupuesto.
  if (d && d.actual.sesiones >= 15 && d.actual.presupuestos === 0) {
    add({
      titulo: 'Te visitan pero nadie pide presupuesto',
      porque: `${d.actual.sesiones} visitas en 28 días y 0 presupuestos (formulario, llamada o WhatsApp).`,
      tarea: 'Haz que pedir presupuesto sea más fácil y visible: botón de WhatsApp y de llamar fijos en el móvil, un botón «Pedir presupuesto» arriba en la portada y en cada página de servicio. Comprueba que los clics en llamar y WhatsApp disparan los eventos click_telefono y click_whatsapp de Analytics.',
      categoria: 'conversion', origen: 'datos', prioridad: 90,
    });
  }
  // 3. Búsquedas cerca de la primera página (puestos 5-20).
  for (const q of tend.filter((t) => t.puesto != null && t.puesto >= 5 && t.puesto <= 20).slice(0, 2)) {
    add({
      titulo: `Subir a la primera página con «${q.consulta}»`,
      porque: `Sales en el puesto ${String(q.puesto).replace('.', ',')} y te vieron ${q.vieron} veces en 28 días. Estás cerca: un pequeño cambio puede traer clics.`,
      tarea: `Busca la página de la web que mejor responde a la búsqueda «${q.consulta}» (o créala si no existe). Mejora su título (máx. 60 caracteres) y su descripción para que incluyan esa búsqueda de forma natural, añade un apartado que responda exactamente a lo que busca esa persona en Madrid y enlázala desde la portada o desde la página de servicio relacionada.`,
      categoria: 'seo', origen: 'datos', prioridad: 70 + Math.min(20, q.vieron / 10),
    });
  }
  // 4. Páginas que se ven mucho y se pulsan poco (con título de la IA si lo hay).
  for (const p of (det?.paginas ?? []).filter((x) => x.impresiones >= 30 && x.clics / x.impresiones < 0.02).slice(0, 2)) {
    const t = titulos?.titulos.find((x) => x.url === p.url);
    add({
      titulo: `Mejorar el título de ${ruta(p.url)}`,
      porque: `Salió ${p.impresiones} veces en Google y solo ${p.clics} personas pulsaron (${((p.clics / p.impresiones) * 100).toFixed(1).replace('.', ',')} %).`,
      tarea: t
        ? `Cambia el título (etiqueta title) de la página ${ruta(p.url)} por: «${t.titulo_propuesto}». Ajusta también la meta descripción para que invite a pulsar (precio orientativo o rapidez, sin inventar datos). Motivo: ${t.motivo}`
        : `Reescribe el título (máx. 60 caracteres) y la meta descripción de la página ${ruta(p.url)} para que sean más atractivos en Google: que digan claramente el servicio, Madrid y una ventaja real del negocio, sin inventar datos.`,
      categoria: 'seo', origen: t ? 'analisis' : 'datos', prioridad: 60,
    });
  }
  // 5. Preguntas que no están respondidas en la web.
  for (const q of (preg?.preguntas ?? []).filter((x) => x.en_mi_web === 'no').slice(0, 2)) {
    add({
      titulo: `Responder en la web: «${q.pregunta}»`,
      porque: q.fuente === 'search_console' ? 'Hay gente que te encuentra con esta pregunta y tu web no la responde.' : 'Es una pregunta frecuente en Google sobre tu servicio y tu web no la responde.',
      tarea: `Añade esta pregunta y su respuesta a la sección de preguntas frecuentes de la página más relacionada (créala si no existe), con datos estructurados FAQPage. Respuesta propuesta (revísala y ajústala a los precios reales del negocio):\n\n${q.respuesta}`,
      categoria: 'contenido', origen: 'analisis', prioridad: 50,
    });
  }
  // 6. Propuestas del informe diario (IA).
  const w = informe?.contenido.webs.find((x) => x.id === site);
  for (const p of (w?.propuestas ?? []).slice(0, 3)) {
    add({
      titulo: p.length > 90 ? p.slice(0, 87) + '…' : p,
      porque: 'Propuesta del informe diario, basada en tus datos de las últimas 24 horas.',
      tarea: p,
      categoria: adivinar(p), origen: 'informe', prioridad: 40,
    });
  }
  // 7. Qué falla en la web (PostHog) y qué tienen los rivales que tú no (Firecrawl).
  for (const m of (externas.posthog ?? []).slice(0, 3)) add({ ...m, origen: 'posthog' });
  for (const m of (externas.rivales ?? []).slice(0, 3)) add({ ...m, origen: 'rivales' });
  return out.sort((a, b) => b.prioridad - a.prioridad);
}

function adivinar(t: string): Categoria {
  const s = t.toLowerCase();
  if (/anuncio|ads|campa/.test(s)) return 'anuncios';
  if (/formulario|whatsapp|llamar|bot[oó]n|presupuesto/.test(s)) return 'conversion';
  if (/t[ií]tulo|google|posici|seo|descripci/.test(s)) return 'seo';
  if (/dise|color|foto|imagen/.test(s)) return 'diseno';
  return 'contenido';
}

/** El texto que el dueño pega en Claude para que haga el cambio en su proyecto local y lo suba a GitHub. */
export function promptPara(r: Recomendacion): string {
  const s: Sitio = sitio(r.site);
  return `Trabaja en mi web ${s.nombre} (https://${s.dominio}), un negocio de ${s.servicio} en Madrid.
El proyecto está en mi ordenador en: ${s.carpeta}
Es una web Angular; su repositorio es github.com/${s.repo} y se publica sola en Hostinger cuando la rama main cambia.

Lo que quiero:
${r.tarea}

Por qué: ${r.porque}

Cómo hacerlo:
1. Lee README.md y MEJORAS.md (si existen) y sigue el estilo del proyecto.
2. Haz el cambio mínimo y limpio. Textos en español de España para clientes de Madrid. No inventes datos (precios exactos, reseñas, premios, teléfonos).
3. Ejecuta npm run build y corrige los errores hasta que compile.
4. Enséñame qué has cambiado, en lenguaje sencillo, y espera a que te diga que sí.
5. Cuando te diga que sí: haz commit en main con un mensaje que empiece por «${PREFIJO[r.categoria]}: » (así Webby lo mide durante 14 días) y súbelo a GitHub con git push.`;
}

/** Prompt para deshacer un cambio ya publicado. */
export function promptDeshacer(site: SiteId, sha: string, titulo: string): string {
  const s = sitio(site);
  return `En mi web ${s.nombre}, proyecto local ${s.carpeta} (repositorio github.com/${s.repo}), quiero deshacer este cambio:
«${titulo}» (commit ${sha}).

1. Actualiza main con git pull.
2. Ejecuta git revert ${sha} (si hay conflictos, explícame cuáles antes de tocar nada).
3. Ejecuta npm run build y comprueba que compila.
4. Enséñame qué vuelve a quedar como antes y espera a que te diga que sí.
5. Cuando te diga que sí, sube el cambio a GitHub con git push.`;
}
