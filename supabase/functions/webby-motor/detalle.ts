// Fase 2: detalle de Search Console y Analytics de cada web (28 días y los 28 anteriores).
// Se guarda en webby.snapshots con la clave detalle_<web>. Solo lectura de Google.
import { EVENTOS_SOLICITUD, PlainError, Site, admin, diasAtras, ga, gsc } from './comun.ts';

interface Fila { [k: string]: string | number | null }

export async function detalleWeb(token: string, site: Site): Promise<string[]> {
  const problemas: string[] = [];
  const datos: Record<string, unknown> = {};

  // Search Console tarda 2-3 días: el periodo acaba hace 3 días.
  const fin = diasAtras(3), ini = diasAtras(30), finPrev = diasAtras(31), iniPrev = diasAtras(58);
  datos.gsc = { desde: ini, hasta: fin };
  if (site.gsc_property) {
    try {
      const q = (startDate: string, endDate: string, dimensions: string[], rowLimit = 250) =>
        gsc(token, site.gsc_property!, { startDate, endDate, dimensions, rowLimit, dataState: 'all' });
      const [pag, pagPrev, dis, disPrev] = await Promise.all([
        q(ini, fin, ['page']), q(iniPrev, finPrev, ['page']), q(ini, fin, ['device']), q(iniPrev, finPrev, ['device']),
      ]);
      const prev = new Map((pagPrev.rows ?? []).map((r) => [r.keys[0], r]));
      datos.paginas = (pag.rows ?? [])
        .sort((a, b) => b.impressions - a.impressions).slice(0, 40)
        .map((r) => ({
          url: r.keys[0], clics: r.clicks, impresiones: r.impressions, posicion: round(r.position),
          clicsPrev: prev.get(r.keys[0])?.clicks ?? 0, impresionesPrev: prev.get(r.keys[0])?.impressions ?? 0,
        }));
      const dPrev = new Map((disPrev.rows ?? []).map((r) => [r.keys[0], r]));
      datos.dispositivos = (dis.rows ?? []).map((r) => ({
        dispositivo: r.keys[0], clics: r.clicks, impresiones: r.impressions, posicion: round(r.position),
        clicsPrev: dPrev.get(r.keys[0])?.clicks ?? 0, impresionesPrev: dPrev.get(r.keys[0])?.impressions ?? 0,
      }));
    } catch (e) {
      problemas.push(`${site.nombre} (Search Console detalle): ${(e as Error).message}`);
    }
  }

  datos.ga = { desde: diasAtras(28), hasta: diasAtras(1) };
  if (site.ga4_property_id) {
    try {
      const rango = [{ startDate: '28daysAgo', endDate: 'yesterday' }];
      const rangoPrev = [{ startDate: '56daysAgo', endDate: '29daysAgo' }];
      const leadsFiltro = { filter: { fieldName: 'eventName', inListFilter: { values: EVENTOS_SOLICITUD } } };
      const [can, canPrev, ciu, ent, entLeads] = await Promise.all([
        ga(token, site.ga4_property_id, { dateRanges: rango, dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }], limit: 20 }),
        ga(token, site.ga4_property_id, { dateRanges: rangoPrev, dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }], limit: 20 }),
        ga(token, site.ga4_property_id, { dateRanges: rango, dimensions: [{ name: 'city' }], metrics: [{ name: 'sessions' }], limit: 20, orderBys: [{ metric: { metricName: 'sessions' }, desc: true }] }),
        ga(token, site.ga4_property_id, { dateRanges: rango, dimensions: [{ name: 'landingPage' }], metrics: [{ name: 'sessions' }], limit: 30, orderBys: [{ metric: { metricName: 'sessions' }, desc: true }] }),
        ga(token, site.ga4_property_id, { dateRanges: rango, dimensions: [{ name: 'landingPage' }], metrics: [{ name: 'eventCount' }], dimensionFilter: leadsFiltro, limit: 100 }),
      ]);
      const cp = new Map((canPrev.rows ?? []).map((r) => [r.dimensionValues[0].value, Number(r.metricValues[0].value)]));
      datos.canales = (can.rows ?? []).map((r) => ({
        canal: r.dimensionValues[0].value, sesiones: Number(r.metricValues[0].value), sesionesPrev: cp.get(r.dimensionValues[0].value) ?? 0,
      })).sort((a, b) => b.sesiones - a.sesiones);
      datos.ciudades = (ciu.rows ?? []).map((r) => ({ ciudad: r.dimensionValues[0].value, sesiones: Number(r.metricValues[0].value) }));
      const leads = new Map((entLeads.rows ?? []).map((r) => [r.dimensionValues[0].value, Number(r.metricValues[0].value)]));
      datos.entradas = (ent.rows ?? []).map((r) => {
        const pagina = r.dimensionValues[0].value, sesiones = Number(r.metricValues[0].value), presupuestos = leads.get(pagina) ?? 0;
        return { pagina, sesiones, presupuestos } as Fila;
      });
    } catch (e) {
      problemas.push(`${site.nombre} (Analytics detalle): ${(e as Error).message}`);
    }
  }

  const { error } = await admin.from('snapshots').upsert({
    clave: `detalle_${site.id}`,
    descripcion: `Detalle de ${site.nombre}: páginas, dispositivos (Search Console) y canales, ciudades y páginas de entrada (Analytics), 28 días`,
    datos,
    actualizado: new Date().toISOString(),
  });
  if (error) throw new PlainError('No se pudo guardar el detalle: ' + error.message);
  return problemas;
}

const round = (n: number) => Math.round(n * 10) / 10;
