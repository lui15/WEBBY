// Fuentes externas de Webby (sin IA):
//  { action: "comparar", site, rivales?: string[] } -> Firecrawl lee tu portada y las de tus rivales y compara qué tiene cada una.
//      Se guarda en webby.snapshots: comparar_<web>. Gasta 1 crédito de Firecrawl por página (plan gratis: 500).
//  { action: "posthog" }                            -> PostHog: embudo, clics de rabia, clics muertos, errores y grabaciones
//      de los últimos 7 días de las 3 webs. Se guarda en webby.snapshots: posthog.
// Secretos: FIRECRAWL_API_KEY · POSTHOG_PERSONAL_KEY, POSTHOG_PROJECT_ID (y POSTHOG_APP_HOST, por defecto https://eu.posthog.com).
// Autorización: sesión del dueño o cabecera x-webby-cron (pg_cron).
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  db: { schema: 'webby' },
  auth: { persistSession: false },
});
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webby-cron',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function quien(req: Request): Promise<'cron' | 'owner' | null> {
  const cron = req.headers.get('x-webby-cron');
  if (cron) {
    const { data } = await admin.rpc('check_cron_secret', { p: cron });
    return data === true ? 'cron' : null;
  }
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return null;
  const { data } = await admin.from('owners').select('user_id').eq('user_id', user.id).maybeSingle();
  return data ? 'owner' : null;
}

type Categoria = 'seo' | 'conversion' | 'contenido' | 'diseno';
interface Mejora { titulo: string; porque: string; tarea: string; categoria: Categoria; prioridad: number }

// ───────────────────────────── Firecrawl ─────────────────────────────

interface Ficha {
  url: string;
  ok: boolean;
  error?: string;
  titulo: string | null;
  descripcion: string | null;
  h1: string | null;
  palabras: number;
  secciones: number;
  fotos: number;
  precios: number;
  precio_desde: number | null;
  resenas: boolean;
  whatsapp: boolean;
  telefono: boolean;
  presupuesto: boolean;
  faq: boolean;
  garantia: boolean;
  urgente: boolean;
  zonas: number;
  enlaces_internos: number;
}

const ZONAS = ['madrid', 'alcobendas', 'getafe', 'leganés', 'leganes', 'móstoles', 'mostoles', 'alcalá', 'alcala', 'fuenlabrada', 'pozuelo',
  'majadahonda', 'las rozas', 'boadilla', 'rivas', 'torrejón', 'torrejon', 'alcorcón', 'alcorcon', 'parla', 'coslada', 'san sebastián de los reyes',
  'tres cantos', 'chamberí', 'chamberi', 'salamanca', 'retiro', 'tetuán', 'tetuan', 'chamartín', 'chamartin', 'moncloa', 'carabanchel', 'vallecas',
  'usera', 'latina', 'hortaleza', 'arganzuela', 'villaverde', 'moratalaz', 'ciudad lineal', 'fuencarral', 'barajas', 'vicálvaro', 'vicalvaro', 'centro'];

function analizarPagina(url: string, md: string, meta: Record<string, unknown>, links: string[]): Ficha {
  const t = md.toLowerCase();
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const precios = [...md.matchAll(/(\d{1,4}(?:[.,]\d{1,2})?)\s?€|€\s?(\d{1,4})/g)].map((m) => Number((m[1] ?? m[2]).replace(',', '.'))).filter((n) => n >= 10 && n < 10000);
  const texto = md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  const h1 = md.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? null;
  return {
    url, ok: true,
    titulo: (meta.title as string) ?? (meta.ogTitle as string) ?? null,
    descripcion: (meta.description as string) ?? null,
    h1,
    palabras: texto.split(/\s+/).filter((w) => /[a-záéíóúñ]/i.test(w)).length,
    secciones: (md.match(/^#{2,3}\s/gm) ?? []).length,
    fotos: (md.match(/!\[/g) ?? []).length,
    precios: precios.length,
    precio_desde: precios.length ? Math.min(...precios) : null,
    resenas: /opini[oó]n|rese[ñn]a|valoraci|estrellas|★|testimoni|clientes satisfechos/.test(t),
    whatsapp: links.some((l) => /wa\.me|whatsapp\.com/.test(l)) || /whatsapp/.test(t),
    telefono: links.some((l) => l.startsWith('tel:')) || /(\+34\s?)?[6789]\d{2}[\s.]?\d{3}[\s.]?\d{3}/.test(md),
    presupuesto: /presupuesto/.test(t),
    faq: /preguntas frecuentes|faq/.test(t),
    garantia: /garant[ií]a|seguro de responsabilidad|asegurad/.test(t),
    urgente: /mismo d[ií]a|urgente|24\s?h|en el d[ií]a|hoy mismo/.test(t),
    zonas: ZONAS.filter((z) => t.includes(z)).length,
    enlaces_internos: links.filter((l) => l.includes(host)).length,
  };
}

async function leerPagina(key: string, url: string): Promise<Ficha> {
  const vacia: Ficha = { url, ok: false, titulo: null, descripcion: null, h1: null, palabras: 0, secciones: 0, fotos: 0, precios: 0, precio_desde: null,
    resenas: false, whatsapp: false, telefono: false, presupuesto: false, faq: false, garantia: false, urgente: false, zonas: 0, enlaces_internos: 0 };
  try {
    const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, formats: ['markdown', 'links'], onlyMainContent: false, location: { country: 'ES', languages: ['es-ES'] }, timeout: 45000 }),
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok || !r.success) {
      const msg = res.status === 402 ? 'Se acabaron los créditos gratis de Firecrawl.' : res.status === 401 ? 'La clave de Firecrawl no es válida.' : (r.error ?? `Firecrawl respondió ${res.status}`);
      return { ...vacia, error: msg };
    }
    return analizarPagina(url, r.data?.markdown ?? '', r.data?.metadata ?? {}, r.data?.links ?? []);
  } catch (e) {
    return { ...vacia, error: (e as Error).message };
  }
}

const ASPECTOS: { clave: keyof Ficha; nombre: string; tipo: 'si' | 'num' }[] = [
  { clave: 'precios', nombre: 'Precios a la vista', tipo: 'num' },
  { clave: 'resenas', nombre: 'Opiniones de clientes', tipo: 'si' },
  { clave: 'whatsapp', nombre: 'WhatsApp', tipo: 'si' },
  { clave: 'telefono', nombre: 'Teléfono visible', tipo: 'si' },
  { clave: 'faq', nombre: 'Preguntas frecuentes', tipo: 'si' },
  { clave: 'garantia', nombre: 'Garantía o seguro', tipo: 'si' },
  { clave: 'urgente', nombre: 'Servicio en el día', tipo: 'si' },
  { clave: 'zonas', nombre: 'Zonas de Madrid nombradas', tipo: 'num' },
  { clave: 'fotos', nombre: 'Fotos', tipo: 'num' },
  { clave: 'palabras', nombre: 'Palabras en la portada', tipo: 'num' },
  { clave: 'secciones', nombre: 'Apartados (títulos H2/H3)', tipo: 'num' },
];

function mejorasComparar(yo: Ficha, rivales: Ficha[]): Mejora[] {
  const ok = rivales.filter((r) => r.ok);
  if (!yo.ok || !ok.length) return [];
  const out: Mejora[] = [];
  const cuantos = (f: (r: Ficha) => boolean) => ok.filter(f).length;
  const mitad = Math.max(1, Math.ceil(ok.length / 2));
  const nombres = (f: (r: Ficha) => boolean) => ok.filter(f).map((r) => new URL(r.url).hostname.replace(/^www\./, '')).join(', ');

  if (!yo.precios && cuantos((r) => r.precios > 0) >= mitad) out.push({
    titulo: 'Enseñar precios orientativos como tus rivales',
    porque: `${cuantos((r) => r.precios > 0)} de ${ok.length} rivales muestran precios en su portada (${nombres((r) => r.precios > 0)}); tú no. La gente compara precio antes de pedir presupuesto.`,
    tarea: 'Añade en la portada un bloque de «Precios orientativos» con 3-5 servicios típicos y su precio «desde», usando SOLO los precios reales que ya aparezcan en el proyecto (si no hay, déjalo preparado con un comentario TODO y pregúntame los precios antes de publicar).',
    categoria: 'conversion', prioridad: 85,
  });
  if (!yo.resenas && cuantos((r) => r.resenas) >= mitad) out.push({
    titulo: 'Mostrar opiniones de clientes en la portada',
    porque: `${cuantos((r) => r.resenas)} de ${ok.length} rivales enseñan opiniones (${nombres((r) => r.resenas)}); en tu portada no se ven.`,
    tarea: 'Añade a la portada un apartado de opiniones de clientes con un enlace a las reseñas de la ficha de Google. Usa solo reseñas reales que ya estén en el proyecto; si no hay ninguna, pon solo el botón «Ver opiniones en Google» y no inventes testimonios.',
    categoria: 'conversion', prioridad: 80,
  });
  if (!yo.whatsapp && cuantos((r) => r.whatsapp) >= 1) out.push({
    titulo: 'Botón de WhatsApp visible',
    porque: `Rivales con WhatsApp en la portada: ${nombres((r) => r.whatsapp)}. En la tuya no se detecta.`,
    tarea: 'Añade un botón de WhatsApp fijo abajo a la derecha en móvil y uno en la cabecera, con un mensaje inicial prellenado. Debe disparar el evento click_whatsapp.',
    categoria: 'conversion', prioridad: 78,
  });
  if (!yo.faq && cuantos((r) => r.faq) >= mitad) out.push({
    titulo: 'Añadir preguntas frecuentes a la portada',
    porque: `${cuantos((r) => r.faq)} de ${ok.length} rivales tienen preguntas frecuentes; tú no. Ayuda a salir en Google con respuestas.`,
    tarea: 'Añade a la portada una sección de 5-6 preguntas frecuentes reales del servicio (precio, plazos, zonas, cómo se pide presupuesto) con datos estructurados FAQPage. Usa solo información que ya esté en el proyecto.',
    categoria: 'contenido', prioridad: 60,
  });
  if (!yo.garantia && cuantos((r) => r.garantia) >= mitad) out.push({
    titulo: 'Hablar de garantía o seguro',
    porque: `${cuantos((r) => r.garantia)} de ${ok.length} rivales mencionan garantía o seguro; tu portada no. Da confianza.`,
    tarea: 'Si el negocio ofrece garantía o seguro (búscalo en el proyecto o pregúntame antes), añádelo como ventaja visible junto al botón de pedir presupuesto. No lo inventes.',
    categoria: 'conversion', prioridad: 55,
  });
  if (!yo.urgente && cuantos((r) => r.urgente) >= mitad) out.push({
    titulo: 'Decir si haces servicio en el día',
    porque: `${cuantos((r) => r.urgente)} de ${ok.length} rivales prometen servicio en el día o urgente.`,
    tarea: 'Pregúntame si el negocio ofrece servicio en el día o urgente; si la respuesta es sí, añádelo en la cabecera de la portada y en el título de la página.',
    categoria: 'conversion', prioridad: 45,
  });
  const zonasRiv = Math.max(...ok.map((r) => r.zonas));
  if (zonasRiv >= 5 && yo.zonas < zonasRiv / 2) out.push({
    titulo: 'Nombrar las zonas de Madrid donde trabajas',
    porque: `Tu portada nombra ${yo.zonas} zonas; el rival que más, ${zonasRiv}. Google usa esto para saber dónde trabajas.`,
    tarea: 'Añade en la portada un bloque «Zonas donde trabajamos» con los barrios y municipios de Madrid donde de verdad da servicio el negocio (los que ya figuren en el proyecto), cada uno enlazado a su página de zona si existe.',
    categoria: 'seo', prioridad: 58,
  });
  const palabrasMed = ok.map((r) => r.palabras).sort((a, b) => a - b)[Math.floor(ok.length / 2)];
  if (palabrasMed > 400 && yo.palabras < palabrasMed * 0.5) out.push({
    titulo: 'La portada se queda corta de texto',
    porque: `Tu portada tiene unas ${yo.palabras} palabras; la de un rival típico, unas ${palabrasMed}. Google entiende mejor las páginas con más contenido útil.`,
    tarea: 'Amplía la portada con contenido útil y real: qué incluye el servicio, cómo se trabaja paso a paso, zonas y preguntas frecuentes. Sin relleno y sin inventar datos.',
    categoria: 'contenido', prioridad: 50,
  });
  if (!yo.h1) out.push({
    titulo: 'La portada no tiene un título principal (H1)',
    porque: 'Firecrawl no encontró un encabezado H1 en tu portada.',
    tarea: 'Asegúrate de que la portada tiene exactamente un H1 que diga el servicio y Madrid.',
    categoria: 'seo', prioridad: 65,
  });
  return out;
}

async function comparar(site: string, rivalesPedidos: unknown): Promise<Response> {
  const key = Deno.env.get('FIRECRAWL_API_KEY');
  if (!key) return json({ ok: false, error: 'Falta la clave de Firecrawl. Añádela en Supabase como secreto FIRECRAWL_API_KEY.' });
  const { data: s } = await admin.from('sites').select('id, nombre, dominio').eq('id', site).maybeSingle();
  if (!s) return json({ ok: false, error: 'Web desconocida.' });

  const limpiar = (u: string) => { try { const x = new URL(u.trim().startsWith('http') ? u.trim() : `https://${u.trim()}`); return x.hostname.includes(s.dominio) ? null : `${x.origin}${x.pathname}`; } catch { return null; } };
  let rivales: string[] = Array.isArray(rivalesPedidos) ? rivalesPedidos.map(String).map(limpiar).filter((u): u is string => !!u) : [];
  const claveAj = `rivales_${site}`;
  if (Array.isArray(rivalesPedidos)) {
    await admin.from('ajustes').upsert({ clave: claveAj, valor: { urls: rivales }, updated_at: new Date().toISOString() });
  } else {
    const { data: aj } = await admin.from('ajustes').select('valor').eq('clave', claveAj).maybeSingle();
    rivales = ((aj?.valor as { urls?: string[] })?.urls ?? []);
    if (!rivales.length) {
      const { data: comp } = await admin.from('snapshots').select('datos').eq('clave', `competencia_${site}`).maybeSingle();
      rivales = ((comp?.datos as { rivales?: { url: string }[] })?.rivales ?? []).map((r) => limpiar(r.url)).filter((u): u is string => !!u);
    }
  }
  rivales = [...new Set(rivales)].slice(0, 4);
  if (!rivales.length) return json({ ok: false, error: 'Escribe al menos la web de un rival para comparar.' });

  const [yo, ...ellos] = await Promise.all([leerPagina(key, `https://${s.dominio}/`), ...rivales.map((u) => leerPagina(key, u))]);
  if (!yo.ok) return json({ ok: false, error: yo.error ?? 'No se pudo leer tu web.' });

  const tabla = ASPECTOS.map((a) => ({
    aspecto: a.nombre, tipo: a.tipo,
    yo: yo[a.clave] as number | boolean,
    rivales: ellos.map((r) => (r.ok ? (r[a.clave] as number | boolean) : null)),
  }));
  const datos = { yo, rivales: ellos, tabla, mejoras: mejorasComparar(yo, ellos) };
  await admin.from('snapshots').upsert({ clave: `comparar_${site}`, descripcion: `Portada de ${s.nombre} frente a sus rivales (Firecrawl)`, datos, actualizado: new Date().toISOString() });
  return json({ ok: true, ...datos });
}

// ───────────────────────────── PostHog ─────────────────────────────

async function hogql(host: string, id: string, key: string, query: string): Promise<unknown[][]> {
  const res = await fetch(`${host}/api/projects/${id}/query/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
  });
  const r = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'La clave personal de PostHog no es válida o no tiene permiso de lectura.' : (r.detail ?? `PostHog respondió ${res.status}`));
  return (r.results ?? []) as unknown[][];
}

async function posthog(): Promise<Response> {
  const key = Deno.env.get('POSTHOG_PERSONAL_KEY'), id = Deno.env.get('POSTHOG_PROJECT_ID');
  const host = (Deno.env.get('POSTHOG_APP_HOST') ?? 'https://eu.posthog.com').replace(/\/$/, '');
  if (!key || !id) return json({ ok: false, error: 'Faltan los secretos POSTHOG_PERSONAL_KEY y POSTHOG_PROJECT_ID en Supabase.' });
  const { data: sites } = await admin.from('sites').select('id, nombre, dominio').order('id');
  const lista = (sites ?? []) as { id: string; nombre: string; dominio: string }[];
  const sitioDe = (h: unknown) => lista.find((s) => String(h ?? '').replace(/^www\./, '') === s.dominio.replace(/^www\./, ''))?.id ?? null;
  const VENTANA = `timestamp > now() - interval 7 day`;

  try {
    const [tot, clics, errores, paginas, grab] = await Promise.all([
      hogql(host, id, key, `select properties.$host as h,
          countIf(event = '$pageview'), count(distinct properties.$session_id),
          countIf(event = 'form_open'), countIf(event = 'form_step'), countIf(event = 'generate_lead'),
          countIf(event = 'click_whatsapp'), countIf(event = 'click_telefono'),
          countIf(event = '$rageclick'), countIf(event = '$dead_click'), countIf(event = '$exception')
        from events where ${VENTANA} group by h`),
      hogql(host, id, key, `select properties.$host as h, event, properties.$pathname as p,
          coalesce(nullIf(toString(properties.$el_text), ''), arrayStringConcat(elements_chain_texts, ' ')) as t, count() as n
        from events where ${VENTANA} and event in ('$rageclick', '$dead_click')
        group by h, event, p, t order by n desc limit 40`),
      hogql(host, id, key, `select properties.$host as h, coalesce(nullIf(toString(properties.$exception_message), ''), toString(properties.$exception_values)) as m,
          properties.$pathname as p, count() as n, count(distinct properties.$session_id) as s
        from events where ${VENTANA} and event = '$exception'
        group by h, m, p order by n desc limit 30`),
      hogql(host, id, key, `select properties.$host as h, properties.$pathname as p, countIf(event = '$pageview') as v,
          round(avgIf(toFloat(properties.$prev_pageview_max_scroll_percentage), event = '$pageleave') * 100) as sc
        from events where ${VENTANA} and event in ('$pageview', '$pageleave')
        group by h, p having v > 0 order by v desc limit 60`),
      hogql(host, id, key, `select properties.$host as h, properties.$session_id as sid,
          countIf(event = '$rageclick') as rabia, countIf(event = '$exception') as err,
          countIf(event = 'form_open') > 0 and countIf(event = 'generate_lead') = 0 as abandono, min(timestamp) as t
        from events where ${VENTANA} and properties.$session_id is not null
        group by h, sid having rabia > 0 or err > 0 or abandono order by t desc limit 40`),
    ]);

    const porWeb: Record<string, unknown> = {};
    for (const s of lista) {
      const t = tot.find((r) => sitioDe(r[0]) === s.id) ?? [];
      const n = (i: number) => Number(t[i] ?? 0);
      const embudo = { vistas: n(1), sesiones: n(2), form_open: n(3), form_step: n(4), enviados: n(5), whatsapp: n(6), telefono: n(7), rabia: n(8), muertos: n(9), errores: n(10) };
      const misClics = clics.filter((r) => sitioDe(r[0]) === s.id).map((r) => ({ tipo: r[1] === '$rageclick' ? 'rabia' : 'muerto', pagina: String(r[2] ?? '/'), texto: String(r[3] ?? '').slice(0, 80), veces: Number(r[4]) }));
      const misErr = errores.filter((r) => sitioDe(r[0]) === s.id).map((r) => ({ mensaje: String(r[1] ?? 'Error').slice(0, 200), pagina: String(r[2] ?? '/'), veces: Number(r[3]), sesiones: Number(r[4]) }));
      const misPag = paginas.filter((r) => sitioDe(r[0]) === s.id).map((r) => ({ pagina: String(r[1] ?? '/'), vistas: Number(r[2]), scroll: r[3] == null ? null : Number(r[3]) }));
      const misGrab = grab.filter((r) => sitioDe(r[0]) === s.id).slice(0, 8).map((r) => ({
        url: `${host}/project/${id}/replay/${r[1]}`,
        motivo: Number(r[2]) > 0 ? 'Clics de rabia' : Number(r[3]) > 0 ? 'Error en la página' : 'Abrió el formulario y no lo envió',
        fecha: String(r[5]),
      }));

      const mejoras: Mejora[] = [];
      for (const c of misClics.filter((x) => x.veces >= 2).slice(0, 3)) {
        mejoras.push({
          titulo: c.tipo === 'rabia' ? `La gente pulsa varias veces seguidas en ${c.pagina}` : `Clics que no hacen nada en ${c.pagina}`,
          porque: `${c.veces} veces en 7 días${c.texto ? ` sobre «${c.texto}»` : ''}. Suele ser algo que parece un botón y no responde, o que tarda en reaccionar.`,
          tarea: `En la página ${c.pagina}${c.texto ? `, el elemento con el texto «${c.texto}»` : ''} recibe clics ${c.tipo === 'rabia' ? 'repetidos (clics de rabia)' : 'que no producen ninguna acción'}. Revisa si parece pulsable sin serlo, si su enlace o acción funciona en móvil y en escritorio, y corrígelo (que sea un enlace o botón que haga lo esperado, o que deje de parecer pulsable).`,
          categoria: 'diseno', prioridad: 75 + Math.min(15, c.veces),
        });
      }
      for (const e of misErr.slice(0, 2)) {
        mejoras.push({
          titulo: `Error en la web: ${e.mensaje.slice(0, 60)}`,
          porque: `Saltó ${e.veces} veces en ${e.sesiones} visitas en 7 días, en ${e.pagina}. Puede romper botones o el formulario.`,
          tarea: `Hay un error de JavaScript en la página ${e.pagina}: «${e.mensaje}». Reprodúcelo (npm start), encuentra la causa en el código y corrígelo sin cambiar nada más.`,
          categoria: 'conversion', prioridad: 92,
        });
      }
      if (embudo.form_open >= 3 && embudo.enviados < embudo.form_open * 0.3) {
        mejoras.push({
          titulo: 'Se abandona el formulario a mitad',
          porque: `En 7 días: ${embudo.form_open} lo abrieron, ${embudo.form_step} pasaron de paso y ${embudo.enviados} lo enviaron.${misGrab.some((g) => g.motivo.startsWith('Abrió')) ? ' Mira las grabaciones de esas visitas en Webby.' : ''}`,
          tarea: 'El formulario de presupuesto se abandona. Revisa cada paso en un móvil: quita campos no imprescindibles, deja claro cuántos pasos quedan, que los errores digan cómo arreglarlos y que el botón final se vea sin hacer scroll. No cambies los eventos form_open, form_step ni generate_lead.',
          categoria: 'conversion', prioridad: 88,
        });
      }
      for (const p of misPag.filter((x) => x.vistas >= 20 && x.scroll != null && x.scroll < 35).slice(0, 1)) {
        mejoras.push({
          titulo: `En ${p.pagina} casi nadie baja`,
          porque: `${p.vistas} vistas en 7 días y de media solo se ve el ${p.scroll} % de la página. Lo de abajo apenas se lee.`,
          tarea: `En la página ${p.pagina} la gente apenas hace scroll. Sube arriba lo más importante: qué haces, precio orientativo si existe en el proyecto, y el botón de pedir presupuesto/WhatsApp, visibles sin bajar en el móvil.`,
          categoria: 'diseno', prioridad: 62,
        });
      }
      porWeb[s.id] = { embudo, clics: misClics.slice(0, 10), errores: misErr.slice(0, 8), paginas: misPag.slice(0, 10), grabaciones: misGrab, mejoras };
    }
    const datos = { porWeb, ventana_dias: 7, app: `${host}/project/${id}` };
    await admin.from('snapshots').upsert({ clave: 'posthog', descripcion: 'PostHog: embudo, clics de rabia, errores y grabaciones de las 3 webs (7 días)', datos, actualizado: new Date().toISOString() });
    return json({ ok: true, ...datos });
  } catch (e) {
    return json({ ok: false, error: (e as Error).message });
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const rol = await quien(req);
    if (!rol) return json({ ok: false, error: 'No tienes permiso.' }, 401);
    const b = await req.json().catch(() => ({}));
    if (b.action === 'comparar') return await comparar(String(b.site ?? ''), b.rivales);
    if (b.action === 'posthog') return await posthog();
    return json({ ok: false, error: 'Acción desconocida.' }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: 'Algo falló en Webby. Inténtalo otra vez en un momento.' }, 500);
  }
});
