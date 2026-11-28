// Fase 4: informe diario de las 7:00 (hora de Madrid), de las 7:00 de ayer a las 7:00 de hoy.
// Se guarda en webby.informes_diarios (lo enseña la app) y se envía en PDF por Gmail.
import Anthropic from 'npm:@anthropic-ai/sdk@1.9.0';
import { EVENTOS_SOLICITUD, Site, admin, diasAtras, ga, madrid, madridInstante, pct, sitios } from './comun.ts';
import { leerCentral } from './central.ts';
import { crearPdf } from './pdf.ts';

const DAY = 86_400_000;

export interface WebInforme {
  id: string; nombre: string; dominio: string;
  ga: { visitas: number; visitasAyer: number; visitasMedia7: number; presupuestos: number; presupuestosAyer: number; presupuestosMedia7: number } | null;
  gsc: { dia: string; clics: number; clicsAyer: number; clicsMedia7: number; impresiones: number; impresionesAyer: number; impresionesMedia7: number; posicion: number | null } | null;
  central: { ult24h: number; ult28: number } | null;
  centralMotivo: string | null;
  anuncios: { presupuestoMes: number | null; topeDiario: number | null; modoAuto: boolean; conectado: boolean };
  cambios: { titulo: string; enlace: string | null; categoria: string | null; autor: string | null }[];
  veredictos: { titulo: string; veredicto: string; metrica: string | null; antes: number | null; despues: number | null }[];
  bien: string[]; mal: string[]; hoy: string[]; propuestas: string[];
  errores: string[];
}

export interface Informe {
  fecha: string; desde: string; hasta: string; resumen: string; notaGsc: string; webs: WebInforme[];
}

/** Ejecuta el informe si en Madrid son las 7 (o si se fuerza). */
export async function informeDiario(token: string | null, scopes: string[], forzar: boolean): Promise<Record<string, unknown>> {
  const { data: aj } = await admin.from('ajustes').select('valor').eq('clave', 'informe').maybeSingle();
  const ajustes = (aj?.valor ?? { email: null, hora: 7, activo: true }) as { email: string | null; hora: number; activo: boolean };
  const ahora = madrid();
  if (!forzar && (ahora.hora !== (ajustes.hora ?? 7) || !ajustes.activo)) return { ok: true, saltado: `En Madrid son las ${ahora.hora}:00` };

  const { data: ya } = await admin.from('informes_diarios').select('enviado_at').eq('fecha', ahora.fecha).maybeSingle();
  if (ya?.enviado_at && !forzar) return { ok: true, saltado: 'El informe de hoy ya se envió' };

  const hasta = madridInstante(ahora.fecha, ajustes.hora ?? 7);
  const desde = new Date(hasta.getTime() - DAY);
  const informe = await construir(token, ahora.fecha, desde, hasta);

  let enviado_a: string | null = null, enviado_at: string | null = null, error: string | null = null;
  try {
    if (!ajustes.email) throw new Error('No hay correo configurado para el informe.');
    if (!token) throw new Error('Webby no está conectado con Google.');
    if (!scopes.some((s) => s.includes('gmail.send'))) {
      throw new Error('Falta el permiso de Gmail: vuelve a conectar Google en Webby y acepta «Enviar correo en tu nombre».');
    }
    const pdf = await crearPdf(informe);
    await enviarGmail(token, ajustes.email, `Webby · Informe del ${fechaLarga(ahora.fecha)}`, textoCorreo(informe), pdf, `webby-informe-${ahora.fecha}.pdf`);
    enviado_a = ajustes.email; enviado_at = new Date().toISOString();
  } catch (e) {
    error = (e as Error).message;
  }
  await admin.from('informes_diarios').upsert({
    fecha: ahora.fecha, desde: desde.toISOString(), hasta: hasta.toISOString(), contenido: informe, enviado_a, enviado_at, error,
  });
  return { ok: true, fecha: ahora.fecha, enviado: !!enviado_at, error };
}

async function construir(token: string | null, fecha: string, desde: Date, hasta: Date): Promise<Informe> {
  const webs = await sitios();
  const central = await leerCentral().catch(() => null);
  const { data: ads } = await admin.from('ads_config').select('*');
  const { data: cambios } = await admin.from('actions')
    .select('site_id, titulo, enlace, categoria, autor, tipo').in('tipo', ['commit', 'pull_request', 'anuncios', 'revertido', 'aprobada'])
    .gte('fecha', desde.toISOString()).lt('fecha', hasta.toISOString());
  const { data: veredictos } = await admin.from('actions')
    .select('site_id, titulo, veredicto, metrica, valor_antes, valor_despues')
    .in('veredicto', ['funciono', 'sin_efecto', 'no_funciono']).gte('medir_hasta', diasAtras(6)).lte('medir_hasta', diasAtras(3));
  const { data: metricas } = await admin.from('metrics_daily')
    .select('site_id, fecha, impresiones, clics, posicion_media').gte('fecha', diasAtras(14)).not('impresiones', 'is', null);

  const salida: WebInforme[] = [];
  for (const s of webs) {
    const errores: string[] = [];
    let gaDatos: WebInforme['ga'] = null;
    if (token && s.ga4_property_id) {
      try { gaDatos = await ventanasGa(token, s, hasta); } catch (e) { errores.push('Analytics: ' + (e as Error).message); }
    } else errores.push('Analytics sin conectar');

    const m = (metricas ?? []).filter((r) => r.site_id === s.id).sort((a, b) => a.fecha.localeCompare(b.fecha));
    let gscDatos: WebInforme['gsc'] = null;
    if (m.length) {
      const u = m[m.length - 1], ant = m[m.length - 2], semana = m.slice(-8, -1);
      const media = (k: 'clics' | 'impresiones') => semana.length ? semana.reduce((n, r) => n + (r[k] ?? 0), 0) / semana.length : 0;
      gscDatos = {
        dia: u.fecha, clics: u.clics ?? 0, clicsAyer: ant?.clics ?? 0, clicsMedia7: r1(media('clics')),
        impresiones: u.impresiones ?? 0, impresionesAyer: ant?.impresiones ?? 0, impresionesMedia7: r1(media('impresiones')),
        posicion: u.posicion_media == null ? null : Number(u.posicion_media),
      };
    }
    const a = (ads ?? []).find((x) => x.site_id === s.id);
    salida.push({
      id: s.id, nombre: s.nombre, dominio: s.dominio, ga: gaDatos, gsc: gscDatos,
      central: central?.conectado ? { ult24h: central.porWeb[s.id].ult24h, ult28: central.porWeb[s.id].ult28 } : null,
      centralMotivo: central?.conectado ? null : central?.motivo ?? 'Sin conectar',
      anuncios: { presupuestoMes: a?.presupuesto_mes ?? null, topeDiario: a?.tope_diario ?? null, modoAuto: !!a?.modo_auto, conectado: false },
      cambios: (cambios ?? []).filter((c) => c.site_id === s.id).map((c) => ({ titulo: c.titulo, enlace: c.enlace, categoria: c.categoria, autor: c.autor })),
      veredictos: (veredictos ?? []).filter((v) => v.site_id === s.id).map((v) => ({
        titulo: v.titulo, veredicto: v.veredicto, metrica: v.metrica, antes: v.valor_antes, despues: v.valor_despues,
      })),
      bien: [], mal: [], hoy: [], propuestas: [], errores,
    });
  }

  const notaGsc = salida.find((w) => w.gsc)?.gsc
    ? `Search Console publica los datos con 2-3 días de retraso: se usa su último día disponible (${salida.find((w) => w.gsc)!.gsc!.dia}).`
    : 'Search Console aún no tiene datos.';
  const informe: Informe = { fecha, desde: desde.toISOString(), hasta: hasta.toISOString(), resumen: '', notaGsc, webs: salida };
  await opinarConIa(informe);
  return informe;
}

/** Visitas y presupuestos de 7:00 a 7:00 (ventana 0), la anterior y la media de las 7 anteriores. */
async function ventanasGa(token: string, s: Site, hasta: Date): Promise<NonNullable<WebInforme['ga']>> {
  const cuerpo = (extra: object) => ({
    dateRanges: [{ startDate: '9daysAgo', endDate: 'today' }], dimensions: [{ name: 'dateHour' }], limit: 10000, ...extra,
  });
  const [vis, lea] = await Promise.all([
    ga(token, s.ga4_property_id!, cuerpo({ metrics: [{ name: 'sessions' }] })),
    ga(token, s.ga4_property_id!, cuerpo({
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: EVENTOS_SOLICITUD } } },
    })),
  ]);
  const ventanas = (rep: typeof vis) => {
    const v = new Array(9).fill(0);
    for (const r of rep.rows ?? []) {
      const dh = r.dimensionValues[0].value; // YYYYMMDDHH en la zona horaria de la propiedad (Madrid)
      const t = madridInstante(`${dh.slice(0, 4)}-${dh.slice(4, 6)}-${dh.slice(6, 8)}`, Number(dh.slice(8, 10)));
      const k = Math.floor((hasta.getTime() - t.getTime() - 1) / DAY);
      if (k >= 0 && k < 9) v[k] += Number(r.metricValues[0].value);
    }
    return v;
  };
  const vv = ventanas(vis), vl = ventanas(lea);
  const media = (v: number[]) => r1(v.slice(1, 8).reduce((a, b) => a + b, 0) / 7);
  return {
    visitas: vv[0], visitasAyer: vv[1], visitasMedia7: media(vv),
    presupuestos: vl[0], presupuestosAyer: vl[1], presupuestosMedia7: media(vl),
  };
}

/** La IA de Webby escribe lo que va bien, lo que va mal, lo que toca hoy y propuestas concretas. */
async function opinarConIa(inf: Informe): Promise<void> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) { inf.resumen = 'Resumen automático no disponible: falta la clave de Claude.'; return; }
  const datos = JSON.stringify(inf.webs.map((w) => ({
    web: w.id, nombre: w.nombre, analytics_7a7: w.ga, search_console_ultimo_dia: w.gsc, central: w.central,
    anuncios: w.anuncios, cambios_github_24h: w.cambios, veredictos_14_dias: w.veredictos, problemas: w.errores,
  })));
  const item = { type: 'array', items: { type: 'string' } };
  const schema = {
    type: 'object',
    properties: {
      resumen: { type: 'string', description: 'Dos frases para la portada sobre las tres webs, con cifras' },
      webs: {
        type: 'array',
        items: {
          type: 'object',
          properties: { web: { type: 'string', enum: inf.webs.map((w) => w.id) }, bien: item, mal: item, hoy: item, propuestas: item },
          required: ['web', 'bien', 'mal', 'hoy', 'propuestas'], additionalProperties: false,
        },
      },
    },
    required: ['resumen', 'webs'], additionalProperties: false,
  };
  try {
    const client = new Anthropic({ apiKey });
    const res = await client.beta.messages.create({
      model: 'claude-opus-5-5', max_tokens: 6000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system: `Eres el equipo de Webby. Escribe el informe diario para Luis, dueño de tres negocios de servicios en Madrid
(ArmaMuebles: montaje de muebles; Mudanzas360: mudanzas; ObraLocal Madrid: reformas). Español de España, de tú, frases cortas y sin jerga.
Usa SOLO los datos que te dan; si un dato es null o falta, no lo inventes. Las webs son nuevas: no dramatices cambios de 1 o 2.
Para cada web: «bien» y «mal» (1-3 puntos cada uno, con cifras), «hoy» (1-2 tareas concretas para hoy) y «propuestas» (1-3 cambios concretos).
No escribas frases de relleno.`,
      messages: [{ role: 'user', content: `Fecha: ${inf.fecha}. Datos de las 7:00 de ayer a las 7:00 de hoy:\n${datos}` }],
    } as never);
    const txt = res.content.filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('');
    const r = JSON.parse(txt) as { resumen: string; webs: { web: string; bien: string[]; mal: string[]; hoy: string[]; propuestas: string[] }[] };
    inf.resumen = r.resumen;
    for (const w of r.webs) {
      const t = inf.webs.find((x) => x.id === w.web);
      if (t) Object.assign(t, { bien: w.bien, mal: w.mal, hoy: w.hoy, propuestas: w.propuestas });
    }
  } catch (e) {
    console.error(e);
    inf.resumen = 'No se pudo generar el resumen automático hoy; los datos de abajo son reales.';
  }
}

function textoCorreo(inf: Informe): string {
  const lineas = [`Buenos días, Luis.`, '', inf.resumen, '', ...inf.webs.map((w) =>
    `${w.nombre}: ${w.ga ? `${w.ga.visitas} visitas y ${w.ga.presupuestos} presupuestos (7:00 a 7:00)` : 'Analytics sin datos'}.`),
    '', 'Tienes el informe completo en el PDF adjunto y en Webby: https://webby.armamuebles.es', '', inf.notaGsc];
  return lineas.join('\n');
}

async function enviarGmail(token: string, para: string, asunto: string, texto: string, pdf: Uint8Array, nombre: string): Promise<void> {
  const b64 = (u8: Uint8Array) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  const utf8b64 = (s: string) => b64(new TextEncoder().encode(s));
  const limite = 'webby' + crypto.randomUUID().replace(/-/g, '');
  const adjunto = b64(pdf).replace(/.{76}/g, '$&\r\n');
  const mime = [
    `To: ${para}`,
    `Subject: =?UTF-8?B?${utf8b64(asunto)}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${limite}"`,
    '',
    `--${limite}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    utf8b64(texto).replace(/.{76}/g, '$&\r\n'),
    `--${limite}`,
    `Content-Type: application/pdf; name="${nombre}"`,
    `Content-Disposition: attachment; filename="${nombre}"`,
    'Content-Transfer-Encoding: base64',
    '',
    adjunto,
    `--${limite}--`,
  ].join('\r\n');
  const raw = utf8b64(mime).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    const msg = e?.error?.message ?? res.statusText;
    throw new Error(/has not been used|disabled/i.test(msg) ? 'Falta activar la Gmail API en Google Cloud.' : 'Gmail no aceptó el correo: ' + msg);
  }
}

export function fechaLarga(fecha: string): string {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
}
const r1 = (n: number) => Math.round(n * 10) / 10;
export { pct };
