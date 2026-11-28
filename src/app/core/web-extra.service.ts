import { Injectable, inject, signal } from '@angular/core';
import { SiteId } from './models';
import { SupabaseService } from './supabase.service';

/* ---------- Tipos de lo que guarda el servidor (todo real; si no hay, null) ---------- */

export interface Detalle {
  gsc: { desde: string; hasta: string };
  ga: { desde: string; hasta: string };
  paginas?: { url: string; clics: number; impresiones: number; posicion: number; clicsPrev: number; impresionesPrev: number }[];
  dispositivos?: { dispositivo: string; clics: number; impresiones: number; posicion: number; clicsPrev: number; impresionesPrev: number }[];
  canales?: { canal: string; sesiones: number; sesionesPrev: number }[];
  ciudades?: { ciudad: string; sesiones: number }[];
  entradas?: { pagina: string; sesiones: number; presupuestos: number }[];
}

export interface Tendencia {
  consulta: string; vieron: number; entraron: number; puesto: number | null;
  vieron_prev: number; entraron_prev: number; puesto_prev: number | null;
}

export interface Competencia {
  rivales: { nombre: string; url: string; busqueda: string; posicion_rival: number | null; notas: string }[];
  comparativa: { aspecto: string; yo: string; rivales: { nombre: string; tiene: string }[] }[];
  busquedas: { consulta: string; vieron: number; entraron: number; pos: number }[];
}
export interface Preguntas {
  preguntas: { pregunta: string; fuente: string; impresiones: number | null; en_mi_web: string; respuesta: string }[];
  faq_jsonld: unknown;
}
export interface Titulos { titulos: { url: string; titulo_propuesto: string; motivo: string }[] }

export interface InformeDia {
  fecha: string; desde: string; hasta: string; enviado_a: string | null; enviado_at: string | null; error: string | null;
  contenido: {
    resumen: string; notaGsc: string;
    webs: {
      id: SiteId; nombre: string;
      ga: { visitas: number; visitasAyer: number; visitasMedia7: number; presupuestos: number; presupuestosAyer: number; presupuestosMedia7: number } | null;
      gsc: { dia: string; clics: number; clicsAyer: number; clicsMedia7: number; impresiones: number; impresionesAyer: number; impresionesMedia7: number; posicion: number | null } | null;
      central: { ult24h: number; ult28: number } | null; centralMotivo: string | null;
      anuncios: { presupuestoMes: number | null; topeDiario: number | null; modoAuto: boolean; conectado: boolean };
      cambios: { titulo: string; enlace: string | null; categoria: string | null; autor: string | null }[];
      veredictos: { titulo: string; veredicto: string; metrica: string | null; antes: number | null; despues: number | null }[];
      bien: string[]; mal: string[]; hoy: string[]; propuestas: string[]; errores: string[];
    }[];
  };
}

export interface AdsConfig { site_id: SiteId; presupuesto_mes: number | null; tope_diario: number | null; modo_auto: boolean; updated_at: string }
export interface Central { conectado: boolean; motivo?: string; porWeb: Record<string, { ult28: number; prev28: number; ult24h: number; ultima: string | null }> }

interface Snap<T> { datos: T; actualizado: string }

/**
 * Todo lo nuevo de cada web: detalle de Google y Analytics, tendencias, informe diario,
 * anuncios, competencia, preguntas, títulos y Central de Solicitudes.
 * Siempre filtrado por web. Si algo no existe todavía, devuelve null y la vista explica por qué.
 */
@Injectable({ providedIn: 'root' })
export class WebExtraService {
  private readonly sb = inject(SupabaseService);

  readonly detalle = signal<Partial<Record<SiteId, Snap<Detalle> | null>>>({});
  readonly tendencias = signal<Partial<Record<SiteId, Tendencia[]>>>({});
  readonly competencia = signal<Partial<Record<SiteId, Snap<Competencia> | null>>>({});
  readonly preguntas = signal<Partial<Record<SiteId, Snap<Preguntas> | null>>>({});
  readonly titulos = signal<Partial<Record<SiteId, Snap<Titulos> | null>>>({});
  readonly informe = signal<InformeDia | null | undefined>(undefined);
  readonly informes = signal<{ fecha: string; enviado_at: string | null; error: string | null }[]>([]);
  readonly ajustesInforme = signal<{ email: string | null; hora: number; activo: boolean } | null>(null);
  readonly ads = signal<Partial<Record<SiteId, AdsConfig>>>({});
  readonly central = signal<Central | null>(null);
  readonly analizando = signal<SiteId | null>(null);

  private async snap<T>(clave: string): Promise<Snap<T> | null> {
    const { data } = await this.sb.client.from('snapshots').select('datos, actualizado').eq('clave', clave).maybeSingle();
    return data ? { datos: data.datos as T, actualizado: data.actualizado } : null;
  }

  async cargarWeb(site: SiteId, force = false): Promise<void> {
    if (!force && site in this.detalle()) return;
    const [det, comp, preg, tit, { data: tend }] = await Promise.all([
      this.snap<Detalle>(`detalle_${site}`), this.snap<Competencia>(`competencia_${site}`),
      this.snap<Preguntas>(`preguntas_${site}`), this.snap<Titulos>(`titulos_${site}`),
      this.sb.client.rpc('busquedas_tendencia', { p_site: site, p_dias: 28, p_limit: 300 }),
    ]);
    this.detalle.update((m) => ({ ...m, [site]: det }));
    this.competencia.update((m) => ({ ...m, [site]: comp }));
    this.preguntas.update((m) => ({ ...m, [site]: preg }));
    this.titulos.update((m) => ({ ...m, [site]: tit }));
    this.tendencias.update((m) => ({
      ...m,
      [site]: ((tend ?? []) as Tendencia[]).map((t) => ({
        ...t, vieron: +t.vieron, entraron: +t.entraron, vieron_prev: +t.vieron_prev, entraron_prev: +t.entraron_prev,
        puesto: t.puesto == null ? null : +t.puesto, puesto_prev: t.puesto_prev == null ? null : +t.puesto_prev,
      })),
    }));
  }

  async cargarComun(force = false): Promise<void> {
    if (!force && this.informe() !== undefined) return;
    const [{ data: inf }, { data: lista }, { data: aj }, { data: ads }] = await Promise.all([
      this.sb.client.from('informes_diarios').select('*').order('fecha', { ascending: false }).limit(1).maybeSingle(),
      this.sb.client.from('informes_diarios').select('fecha, enviado_at, error').order('fecha', { ascending: false }).limit(30),
      this.sb.client.from('ajustes').select('valor').eq('clave', 'informe').maybeSingle(),
      this.sb.client.from('ads_config').select('*'),
    ]);
    this.informe.set((inf as InformeDia | null) ?? null);
    this.informes.set(lista ?? []);
    this.ajustesInforme.set((aj?.valor as { email: string | null; hora: number; activo: boolean }) ?? null);
    this.ads.set(Object.fromEntries((ads ?? []).map((a) => [a.site_id, { ...a, presupuesto_mes: num(a.presupuesto_mes), tope_diario: num(a.tope_diario) }])));
    void this.cargarCentral();
  }

  async cargarCentral(): Promise<void> {
    try {
      const r = await this.sb.fn<{ ok: boolean } & Central>('webby-motor', { action: 'central' });
      this.central.set(r.ok ? r : null);
    } catch {
      this.central.set(null);
    }
  }

  async informeDe(fecha: string): Promise<void> {
    const { data } = await this.sb.client.from('informes_diarios').select('*').eq('fecha', fecha).maybeSingle();
    if (data) this.informe.set(data as InformeDia);
  }

  /** Prepara (y envía si hay permiso de Gmail) el informe de hoy ahora mismo. */
  async enviarInformeAhora(): Promise<string | null> {
    try {
      const r = await this.sb.fn<{ ok: boolean; error?: string; enviado?: boolean }>('webby-motor', { action: 'informe' });
      await this.cargarComun(true);
      if (!r.ok) return r.error ?? 'No se pudo preparar el informe.';
      return r.enviado ? null : `Informe preparado, pero no se pudo enviar: ${r.error}`;
    } catch (e) {
      return (e as Error).message;
    }
  }

  async guardarAjustesInforme(v: { email: string; hora: number; activo: boolean }): Promise<string | null> {
    const { error } = await this.sb.client.from('ajustes').upsert({ clave: 'informe', valor: v, updated_at: new Date().toISOString() });
    if (error) return error.message;
    this.ajustesInforme.set(v);
    return null;
  }

  async guardarAds(site: SiteId, v: { presupuesto_mes: number | null; tope_diario: number | null; modo_auto: boolean }): Promise<string | null> {
    try {
      const r = await this.sb.fn<{ ok: boolean; error?: string }>('webby-motor', { action: 'ads_guardar', site, ...v });
      if (!r.ok) return r.error ?? 'No se pudo guardar.';
      await this.cargarComun(true);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }

  async githubConfig(): Promise<{ url: string; secreto: string } | string> {
    try {
      const r = await this.sb.fn<{ ok: boolean; url: string; secreto: string; error?: string }>('webby-motor', { action: 'github_config' });
      return r.ok ? { url: r.url, secreto: r.secreto } : r.error ?? 'No se pudo preparar.';
    } catch (e) {
      return (e as Error).message;
    }
  }

  async deshacer(actionId: string): Promise<string | null> {
    try {
      const r = await this.sb.fn<{ ok: boolean; error?: string }>('desarrollo-pr', { action: 'revertir', id: actionId });
      return r.ok ? null : r.error ?? 'No se pudo pedir el cambio.';
    } catch (e) {
      return (e as Error).message;
    }
  }

  /** Competencia, preguntas y títulos con la IA (tarda 1-2 minutos y gasta unos céntimos). */
  async analizar(site: SiteId): Promise<string | null> {
    this.analizando.set(site);
    try {
      const r = await this.sb.fn<{ ok: boolean; error?: string }>('webby-analisis', { action: 'analizar', site });
      await this.cargarWeb(site, true);
      return r.ok ? null : r.error ?? 'No se pudo analizar.';
    } catch (e) {
      return (e as Error).message;
    } finally {
      this.analizando.set(null);
    }
  }

  limpiar(): void {
    this.detalle.set({}); this.tendencias.set({}); this.competencia.set({}); this.preguntas.set({}); this.titulos.set({});
    this.informe.set(undefined); this.ads.set({}); this.central.set(null);
  }
}

const num = (v: unknown) => (v == null ? null : Number(v));
