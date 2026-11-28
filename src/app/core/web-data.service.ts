import { Injectable, inject, signal } from '@angular/core';
import { SiteId } from './models';
import { SupabaseService } from './supabase.service';

/** Una fila de métricas diarias de una web (Search Console + Analytics). */
export interface Dia {
  fecha: string;
  impresiones: number | null;
  clics: number | null;
  posicion: number | null;
  usuarios: number | null;
  sesiones: number | null;
  presupuestos: number | null;
}

export interface Totales {
  impresiones: number; clics: number; posicion: number | null; ctr: number | null;
  sesiones: number; usuarios: number; presupuestos: number;
}

export interface Semana { inicio: string; clics: number | null; presupuestos: number | null }

export interface Busqueda { consulta: string; vieron: number; entraron: number; puesto: number; solicitudes: number }

export interface WebDatos {
  dias: Dia[];
  /** Último día con datos de Search Console (llega con 2-3 días de retraso). */
  gscHasta: string | null;
  /** Último día con datos de Analytics. */
  gaHasta: string | null;
  actual: Totales;
  anterior: Totales;
  semanas: Semana[];
  busquedas: Busqueda[];
  eventos: Record<string, { veces: number; clave: number }> | null;
  eventosActualizado: string | null;
}

export const PERIODO = 28;
const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Datos de UNA web. Cada consulta filtra por site_id: nunca se mezclan webs.
 * Solo datos reales de Supabase; si no hay, los campos van vacíos y la vista dice «Sin datos».
 */
@Injectable({ providedIn: 'root' })
export class WebDataService {
  private readonly sb = inject(SupabaseService);
  private readonly cache = signal<Partial<Record<SiteId, WebDatos>>>({});
  readonly error = signal<string | null>(null);
  readonly cargando = signal<SiteId | null>(null);

  datos(site: SiteId): WebDatos | null {
    return this.cache()[site] ?? null;
  }

  async cargar(site: SiteId, force = false): Promise<void> {
    if (!force && this.cache()[site]) return;
    this.cargando.set(site);
    this.error.set(null);
    try {
      const desde = iso(new Date(Date.now() - 100 * DAY));
      const [{ data: m, error }, { data: q }, { data: ev }] = await Promise.all([
        this.sb.client.from('metrics_daily')
          .select('fecha, impresiones, clics, posicion_media, usuarios, sesiones, conversiones')
          .eq('site_id', site).gte('fecha', desde).order('fecha'),
        this.sb.client.rpc('top_queries', { p_site: site, p_days: PERIODO, p_limit: 10 }),
        this.sb.client.from('snapshots').select('datos, actualizado').eq('clave', `ga_eventos_${site}`).maybeSingle(),
      ]);
      if (error) throw error;
      const dias: Dia[] = (m ?? []).map((r) => ({
        fecha: r.fecha, impresiones: r.impresiones, clics: r.clics, posicion: r.posicion_media == null ? null : Number(r.posicion_media),
        usuarios: r.usuarios, sesiones: r.sesiones, presupuestos: r.conversiones,
      }));
      const gscHasta = [...dias].reverse().find((d) => d.impresiones != null)?.fecha ?? null;
      const gaHasta = [...dias].reverse().find((d) => d.sesiones != null)?.fecha ?? null;
      this.cache.update((c) => ({
        ...c,
        [site]: {
          dias, gscHasta, gaHasta,
          actual: totales(dias, gscHasta, gaHasta, 0),
          anterior: totales(dias, gscHasta, gaHasta, PERIODO),
          semanas: semanas(dias),
          busquedas: ((q ?? []) as Busqueda[]).map((x) => ({
            consulta: x.consulta, vieron: +x.vieron, entraron: +x.entraron, puesto: Math.round(+x.puesto), solicitudes: +x.solicitudes,
          })),
          eventos: (ev?.datos as WebDatos['eventos']) ?? null,
          eventosActualizado: ev?.actualizado ?? null,
        },
      }));
    } catch (e) {
      this.error.set('No se pudieron leer los datos: ' + (e as Error).message);
    } finally {
      this.cargando.set(null);
    }
  }

  limpiar(): void {
    this.cache.set({});
  }
}

/** Suma de los PERIODO días que acaban en el último dato de cada fuente, desplazada `atras` días. */
function totales(dias: Dia[], gscHasta: string | null, gaHasta: string | null, atras: number): Totales {
  const rango = (hasta: string | null) => {
    if (!hasta) return () => false;
    const fin = new Date(hasta).getTime() - atras * DAY;
    const ini = fin - (PERIODO - 1) * DAY;
    return (d: Dia) => { const t = new Date(d.fecha).getTime(); return t >= ini && t <= fin; };
  };
  const g = dias.filter(rango(gscHasta));
  const a = dias.filter(rango(gaHasta));
  // Sin ningún dato en el periodo anterior (la web aún no se medía): no se compara.
  if (atras > 0 && !g.some((d) => d.impresiones != null) && !a.some((d) => d.sesiones != null)) {
    return { impresiones: null, clics: null, posicion: null, ctr: null, sesiones: null, usuarios: null, presupuestos: null } as unknown as Totales;
  }
  const sum = (l: Dia[], k: keyof Dia) => l.reduce((n, d) => n + (Number(d[k]) || 0), 0);
  const impresiones = sum(g, 'impresiones');
  const clics = sum(g, 'clics');
  const conPos = g.filter((d) => d.posicion != null && d.impresiones);
  const posicion = conPos.length
    ? conPos.reduce((n, d) => n + d.posicion! * d.impresiones!, 0) / conPos.reduce((n, d) => n + d.impresiones!, 0)
    : null;
  return {
    impresiones, clics, posicion, ctr: impresiones ? (clics / impresiones) * 100 : null,
    sesiones: sum(a, 'sesiones'), usuarios: sum(a, 'usuarios'), presupuestos: sum(a, 'presupuestos'),
  };
}

/** 12 semanas (lunes a domingo) hasta la semana actual. null = esa semana aún no había datos. */
function semanas(dias: Dia[]): Semana[] {
  const hoy = new Date();
  const lunes = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - ((hoy.getDay() + 6) % 7)));
  const out: Semana[] = [];
  for (let i = 11; i >= 0; i--) {
    const ini = new Date(lunes.getTime() - i * 7 * DAY);
    const fin = new Date(ini.getTime() + 6 * DAY);
    const sem = dias.filter((d) => d.fecha >= iso(ini) && d.fecha <= iso(fin));
    const conG = sem.filter((d) => d.clics != null);
    const conA = sem.filter((d) => d.presupuestos != null);
    out.push({
      inicio: iso(ini),
      clics: conG.length ? conG.reduce((n, d) => n + (d.clics ?? 0), 0) : null,
      presupuestos: conA.length ? conA.reduce((n, d) => n + (d.presupuestos ?? 0), 0) : null,
    });
  }
  return out;
}
