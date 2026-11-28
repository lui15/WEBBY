// Motor de Webby.
//  { action: "diario" }                 -> detalle de Search Console y Analytics de cada web + veredictos a 14 días
//  { action: "informe", forzar? }       -> informe diario (solo a las 7:00 de Madrid salvo que se fuerce), PDF y Gmail
//  { action: "central" }                -> resumen de la Central de Solicitudes (dueño)
//  { action: "github_config" }          -> dirección y secreto del webhook de GitHub (dueño)
//  { action: "ads_guardar", ... }       -> presupuesto del mes, tope diario y modo automático de una web (dueño)
// Autorización: sesión del dueño o cabecera x-webby-cron (pg_cron).
import { PlainError, admin, googleToken, json, cors, quien, sitios } from './comun.ts';
import { leerCentral } from './central.ts';
import { detalleWeb } from './detalle.ts';
import { informeDiario } from './informe.ts';
import { calcularVeredictos } from './veredictos.ts';

async function diario() {
  const { token } = await googleToken();
  const problemas = (await Promise.all((await sitios()).map((s) => detalleWeb(token, s)))).flat();
  const veredictos = await calcularVeredictos();
  return json({ ok: true, problemas, veredictos });
}

async function informe(forzar: boolean) {
  let token: string | null = null, scopes: string[] = [];
  try { ({ token, scopes } = await googleToken()); } catch { /* el informe se guarda igual, con el error */ }
  return json(await informeDiario(token, scopes, forzar));
}

async function githubConfig() {
  const { data: secreto } = await admin.rpc('github_webhook_secret', { p_crear: true });
  return json({ ok: true, url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/github-webhook`, secreto });
}

async function adsGuardar(b: Record<string, unknown>) {
  const site = String(b.site ?? '');
  const num = (v: unknown) => (v === null || v === '' || v === undefined ? null : Math.max(0, Math.round(Number(v) * 100) / 100));
  const cambio = { presupuesto_mes: num(b.presupuesto_mes), tope_diario: num(b.tope_diario), modo_auto: !!b.modo_auto };
  if (cambio.tope_diario != null && cambio.presupuesto_mes != null && cambio.tope_diario > cambio.presupuesto_mes) {
    return json({ ok: false, error: 'El tope diario no puede ser mayor que el presupuesto del mes.' });
  }
  const { data: antes } = await admin.from('ads_config').select('*').eq('site_id', site).maybeSingle();
  if (!antes) return json({ ok: false, error: 'Web desconocida.' });
  const { error } = await admin.from('ads_config').update({ ...cambio, updated_at: new Date().toISOString() }).eq('site_id', site);
  if (error) return json({ ok: false, error: error.message });
  const partes: string[] = [];
  if (antes.presupuesto_mes != cambio.presupuesto_mes) partes.push(`presupuesto del mes ${cambio.presupuesto_mes ?? 'sin fijar'} €`);
  if (antes.tope_diario != cambio.tope_diario) partes.push(`tope diario ${cambio.tope_diario ?? 'sin fijar'} €`);
  if (antes.modo_auto !== cambio.modo_auto) partes.push(`modo automático ${cambio.modo_auto ? 'activado' : 'desactivado'}`);
  if (partes.length) {
    await admin.from('actions').insert({
      site_id: site, tipo: 'anuncios', categoria: 'anuncios', titulo: `Anuncios: ${partes.join(', ')}`,
      detalle: 'Cambio hecho por ti en Webby. Los topes se comprueban en el servidor antes de cualquier gasto.', autor: 'Tú (Webby)',
    });
  }
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const rol = await quien(req);
    if (!rol) return json({ ok: false, error: 'No tienes permiso.' }, 401);
    const b = await req.json().catch(() => ({}));
    switch (b.action) {
      case 'diario': return await diario();
      case 'informe': return await informe(rol === 'owner' || !!b.forzar);
    }
    if (rol !== 'owner') return json({ ok: false, error: 'Acción no permitida.' }, 403);
    switch (b.action) {
      case 'central': return json({ ok: true, ...(await leerCentral()) });
      case 'github_config': return await githubConfig();
      case 'ads_guardar': return await adsGuardar(b);
    }
    return json({ ok: false, error: 'Acción desconocida.' }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e instanceof PlainError ? e.message : 'Algo ha fallado en el motor de Webby.' });
  }
});
