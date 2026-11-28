// Fase 7: Competencia, Preguntas y títulos propuestos de una web, con la IA de Webby.
//  { action: "analizar", site }  -> busca en Google quién sale por delante en tus búsquedas principales,
//                                   compara lo que ofrecen ellos y tú, prepara respuestas a preguntas reales
//                                   (con FAQPage) y títulos mejores para páginas con muchas impresiones y pocos clics.
// Se guarda en webby.snapshots: competencia_<web>, preguntas_<web>, titulos_<web>.
// Lo lanza pg_cron cada lunes (una web cada vez) o el dueño desde la app.
import Anthropic from 'npm:@anthropic-ai/sdk@1.9.0';
import { betaTool } from 'npm:@anthropic-ai/sdk@1.9.0/helpers/beta/json-schema';
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  db: { schema: 'webby' }, auth: { persistSession: false },
});
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webby-cron',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

const CONOCIDOS: Record<string, string[]> = { mudanzas: ['Mudanza 24'], obralocal: ['Habitissimo'], armamuebles: [] };
const SERVICIO: Record<string, string> = { armamuebles: 'montaje de muebles a domicilio', mudanzas: 'mudanzas y portes', obralocal: 'reformas (cocinas, baños, pisos)' };
const INICIOS = /^(c[oó]mo|cu[aá]nt[oa]s?|qu[eé]|d[oó]nde|cu[aá]l|por qu[eé]|precio|cuesta|se puede)\b|\?/i;

async function quien(req: Request): Promise<boolean> {
  const cron = req.headers.get('x-webby-cron');
  if (cron) return (await admin.rpc('check_cron_secret', { p: cron })).data === true;
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return false;
  return !!(await admin.from('owners').select('user_id').eq('user_id', user.id).maybeSingle()).data;
}

async function datosWeb(site: string) {
  const desde = new Date(Date.now() - 92 * 86_400_000).toISOString().slice(0, 10);
  const { data: q } = await admin.from('search_queries').select('consulta, impresiones, clics, posicion').eq('site_id', site).gte('fecha', desde).limit(20000);
  const agg = new Map<string, { vieron: number; entraron: number; pos: number }>();
  for (const r of q ?? []) {
    const a = agg.get(r.consulta) ?? { vieron: 0, entraron: 0, pos: 0 };
    a.pos = (a.pos * a.vieron + Number(r.posicion) * r.impresiones) / Math.max(1, a.vieron + r.impresiones);
    a.vieron += r.impresiones; a.entraron += r.clics;
    agg.set(r.consulta, a);
  }
  const lista = [...agg.entries()].map(([consulta, v]) => ({ consulta, ...v, pos: Math.round(v.pos * 10) / 10 })).sort((a, b) => b.vieron - a.vieron);
  const { data: det } = await admin.from('snapshots').select('datos').eq('clave', `detalle_${site}`).maybeSingle();
  const paginas = ((det?.datos as { paginas?: { url: string; clics: number; impresiones: number; posicion: number }[] })?.paginas ?? [])
    .filter((p) => p.impresiones >= 30 && p.clics / p.impresiones < 0.02).slice(0, 6);
  return { top: lista.slice(0, 8), preguntas: lista.filter((x) => INICIOS.test(x.consulta)).slice(0, 10), paginas };
}

async function analizar(site: string) {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json({ ok: false, error: 'Falta la clave de Claude en Supabase.' });
  const { data: s } = await admin.from('sites').select('id, nombre, dominio').eq('id', site).maybeSingle();
  if (!s) return json({ ok: false, error: 'Web desconocida.' });
  const d = await datosWeb(site);

  let guardado = false;
  const guardar = betaTool({
    name: 'guardar_analisis',
    description: 'Guarda el análisis terminado. Llámala una sola vez al final, con todo.',
    inputSchema: {
      type: 'object',
      properties: {
        rivales: { type: 'array', items: { type: 'object', properties: {
          nombre: { type: 'string' }, url: { type: 'string' }, busqueda: { type: 'string' },
          posicion_rival: { type: ['integer', 'null'] }, notas: { type: 'string' },
        }, required: ['nombre', 'url', 'busqueda', 'posicion_rival', 'notas'], additionalProperties: false } },
        comparativa: { type: 'array', items: { type: 'object', properties: {
          aspecto: { type: 'string', enum: ['Precio visible', 'Reseñas en Google', 'Garantía', 'Botón de presupuesto arriba', 'Fotos reales', 'Páginas por barrio o ruta', 'WhatsApp visible', 'Respuesta en menos de 24 h'] },
          yo: { type: 'string', enum: ['si', 'no', 'parcial', 'no_se'] },
          rivales: { type: 'array', items: { type: 'object', properties: { nombre: { type: 'string' }, tiene: { type: 'string', enum: ['si', 'no', 'parcial', 'no_se'] } }, required: ['nombre', 'tiene'], additionalProperties: false } },
        }, required: ['aspecto', 'yo', 'rivales'], additionalProperties: false } },
        preguntas: { type: 'array', items: { type: 'object', properties: {
          pregunta: { type: 'string' }, fuente: { type: 'string', enum: ['search_console', 'google'] },
          impresiones: { type: ['integer', 'null'] }, en_mi_web: { type: 'string', enum: ['si', 'no', 'parcial', 'no_se'] },
          respuesta: { type: 'string', description: 'Respuesta natural de 60-120 palabras, con rangos de precio realistas para Madrid si aplica' },
        }, required: ['pregunta', 'fuente', 'impresiones', 'en_mi_web', 'respuesta'], additionalProperties: false } },
        titulos: { type: 'array', items: { type: 'object', properties: {
          url: { type: 'string' }, titulo_propuesto: { type: 'string', description: 'Máximo 60 caracteres' }, motivo: { type: 'string' },
        }, required: ['url', 'titulo_propuesto', 'motivo'], additionalProperties: false } },
      },
      required: ['rivales', 'comparativa', 'preguntas', 'titulos'], additionalProperties: false,
    },
    run: async (r: { rivales: unknown[]; comparativa: unknown[]; preguntas: { pregunta: string; respuesta: string }[]; titulos: unknown[] }) => {
      const ahora = new Date().toISOString();
      const faq = {
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: r.preguntas.map((p) => ({ '@type': 'Question', name: p.pregunta, acceptedAnswer: { '@type': 'Answer', text: p.respuesta } })),
      };
      await admin.from('snapshots').upsert([
        { clave: `competencia_${site}`, descripcion: `Competencia de ${s.nombre}: quién sale por delante en Google y qué tienen ellos y tú`, datos: { rivales: r.rivales, comparativa: r.comparativa, busquedas: d.top }, actualizado: ahora },
        { clave: `preguntas_${site}`, descripcion: `Preguntas reales sobre ${SERVICIO[site]} y respuestas listas para ${s.nombre}`, datos: { preguntas: r.preguntas, faq_jsonld: faq }, actualizado: ahora },
        { clave: `titulos_${site}`, descripcion: `Títulos propuestos para páginas de ${s.nombre} con muchas impresiones y pocos clics`, datos: { titulos: r.titulos }, actualizado: ahora },
      ]);
      guardado = true;
      return 'Guardado.';
    },
  });

  const client = new Anthropic({ apiKey });
  const final = await client.beta.messages.toolRunner({
    model: 'claude-opus-5-5', max_tokens: 16000, max_iterations: 10,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low' },
    system: `Eres el analista de competencia y contenido de ${s.nombre} (https://${s.dominio}), negocio de ${SERVICIO[site]} en Madrid.
Trabajas para su dueño. Español de España. No inventes: si no puedes comprobar algo, usa "no_se" o null.
Tareas:
1. Para 3-4 de las búsquedas principales de la web, busca en Google (Madrid) y anota qué negocios salen arriba (máximo 5 rivales en total, sin directorios genéricos salvo plataformas como Habitissimo). La posición de la web del dueño ya la tienes en los datos.
2. Abre la web del dueño y la de 2-3 rivales y rellena la comparativa (si/no/parcial/no_se).
3. Preguntas: usa las preguntas reales de Search Console de los datos y añade 3-5 preguntas frecuentes reales que veas en Google sobre ${SERVICIO[site]} en Madrid. Para cada una di si ya está respondida en la web del dueño y escribe una respuesta lista para publicar, natural, con rangos de precio realistas para Madrid cuando tenga sentido (dilos como orientativos).
4. Títulos: para cada página de los datos con muchas impresiones y pocos clics, propone un título de máximo 60 caracteres.
Al terminar llama a guardar_analisis una sola vez. Sé breve en las búsquedas (como mucho 5 búsquedas y 5 páginas abiertas).`,
    tools: [
      guardar,
      { type: 'web_search_20260209', name: 'web_search', max_uses: 5, user_location: { type: 'approximate', city: 'Madrid', country: 'ES', timezone: 'Europe/Madrid' } },
      { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 5 },
    ],
    messages: [{ role: 'user', content: `Datos reales de Search Console (últimos 3 meses):
Búsquedas principales: ${JSON.stringify(d.top)}
Preguntas que ya te encuentran: ${JSON.stringify(d.preguntas)}
Páginas con muchas impresiones y pocos clics: ${JSON.stringify(d.paginas)}
Rivales que el dueño ya conoce: ${CONOCIDOS[site].join(', ') || 'ninguno'}.
Web del dueño: https://${s.dominio}` }],
  } as never).runUntilDone();
  return json({ ok: guardado, error: guardado ? undefined : 'La IA no terminó el análisis. Prueba otra vez.', stop: final.stop_reason });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (!(await quien(req))) return json({ ok: false, error: 'No tienes permiso.' }, 401);
    const b = await req.json().catch(() => ({}));
    if (b.action === 'analizar' && ['armamuebles', 'mudanzas', 'obralocal'].includes(b.site)) return await analizar(b.site);
    return json({ ok: false, error: 'Acción desconocida.' }, 400);
  } catch (e) {
    console.error(e);
    const msg = String((e as Error).message ?? '');
    return json({ ok: false, error: /credit balance/i.test(msg) ? 'Tu cuenta de Claude no tiene saldo. Añade crédito en console.anthropic.com.' : 'No se pudo hacer el análisis ahora.' });
  }
});
